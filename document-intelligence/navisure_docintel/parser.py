"""Deterministic PDF/DOCX ingestion, section classification, chunking & grounded claim verifier."""

from __future__ import annotations

import hashlib
import io
import re
from dataclasses import dataclass
from typing import Literal

from docx import Document as DocxDocument
from pypdf import PdfReader

PARSER_VERSION = "navisure-docintel-2026.1"
MAX_FILE_BYTES = 15 * 1024 * 1024  # 15 MiB limit matching Storage bucket & shared schema
ALLOWED_MIME_TYPES = (
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
)
ALLOWED_EXTENSIONS = (".pdf", ".docx")

SectionCategory = Literal["benefits", "conditions", "exclusions", "waiting_period", "other"]
ClaimVerdict = Literal[
    "supported", "contradicted", "insufficient_evidence", "requires_human_review"
]


@dataclass(frozen=True, slots=True)
class ExtractedSection:
    section_index: int
    section_name: str
    category: SectionCategory
    verbatim_wording: str
    plain_language_summary: str
    page_number: int | None
    section_ref: str
    extraction_confidence: float


@dataclass(frozen=True, slots=True)
class ExtractedChunk:
    chunk_index: int
    section_index: int
    chunk_text: str
    page_number: int | None
    section_ref: str
    checksum: str


@dataclass(frozen=True, slots=True)
class ParsedPolicyDocument:
    file_name: str
    mime_type: str
    file_size_bytes: int
    checksum: str
    parser_version: str
    page_count: int
    sections: list[ExtractedSection]
    chunks: list[ExtractedChunk]
    conflicts_detected: list[str]
    missing_information: list[str]


@dataclass(frozen=True, slots=True)
class ClaimVerificationOutcome:
    claim_text: str
    verdict: ClaimVerdict
    explanation: str
    supporting_quotes: list[str]
    page_refs: list[str]
    requires_human_review: bool


def _classify_category(text_block: str) -> SectionCategory:
    low = text_block.lower()
    if any(
        k in low for k in ("waiting period", "cooling off", "free-look", "suicide clause", "months")
    ):
        return "waiting_period"
    if any(k in low for k in ("exclusion", "not covered", "shall not pay", "excluded")):
        return "exclusions"
    if any(
        k in low
        for k in ("sum assured", "death benefit", "maturity benefit", "terminal illness", "rider")
    ):
        return "benefits"
    if any(k in low for k in ("condition", "grace period", "revival", "nomination", "disclosure")):
        return "conditions"
    return "other"


def _validate_upload_bytes(file_name: str, mime_type: str, raw_bytes: bytes) -> None:
    if not raw_bytes:
        raise ValueError("Uploaded policy document is empty.")
    if len(raw_bytes) > MAX_FILE_BYTES:
        raise ValueError(f"Document exceeds {MAX_FILE_BYTES // (1024 * 1024)} MiB maximum limit.")
    if mime_type not in ALLOWED_MIME_TYPES:
        raise ValueError(f"Unsupported MIME type '{mime_type}'. Only PDF and DOCX are allowed.")
    low_name = file_name.lower()
    if not any(low_name.endswith(ext) for ext in ALLOWED_EXTENSIONS):
        raise ValueError("Unsupported file extension; upload a .pdf or .docx policy file.")

    # Verify magic bytes rather than trusting extension or HTTP header alone
    if mime_type == "application/pdf" and not raw_bytes.startswith(b"%PDF"):
        raise ValueError("Invalid PDF signature: uploaded bytes do not match PDF magic header.")
    if (
        mime_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        and not raw_bytes.startswith(b"PK\x03\x04")
    ):
        raise ValueError(
            "Invalid DOCX archive signature: uploaded bytes do not match DOCX zip header."
        )


def _chunk_text(text_val: str, max_chars: int = 550) -> list[str]:
    clean = re.sub(r"\s+", " ", text_val).strip()
    if not clean:
        return []
    if len(clean) <= max_chars:
        return [clean]
    words = clean.split(" ")
    chunks: list[str] = []
    cur: list[str] = []
    cur_len = 0
    for w in words:
        if cur and cur_len + len(w) + 1 > max_chars:
            chunks.append(" ".join(cur))
            cur = [w]
            cur_len = len(w)
        else:
            cur.append(w)
            cur_len += len(w) + (1 if cur else 0)
    if cur:
        chunks.append(" ".join(cur))
    return chunks


def parse_policy_bytes(file_name: str, mime_type: str, raw_bytes: bytes) -> ParsedPolicyDocument:
    """Validate and extract verbatim sections + provenance chunks from PDF or DOCX bytes."""
    _validate_upload_bytes(file_name, mime_type, raw_bytes)
    doc_checksum = hashlib.sha256(raw_bytes).hexdigest()
    raw_segments: list[tuple[int | None, str, str]] = []

    if mime_type == "application/pdf":
        reader = PdfReader(io.BytesIO(raw_bytes))
        page_count = len(reader.pages)
        for p_idx, page in enumerate(reader.pages, start=1):
            txt = (page.extract_text() or "").strip()
            if txt:
                raw_segments.append((p_idx, f"Page {p_idx} Clause Extract", txt))
    else:
        docx_doc = DocxDocument(io.BytesIO(raw_bytes))
        paras = [p.text.strip() for p in docx_doc.paragraphs if p.text.strip()]
        page_count = max(1, (len(paras) + 9) // 10)
        for idx, para in enumerate(paras, start=1):
            raw_segments.append((1 + (idx - 1) // 10, f"Paragraph {idx}", para))

    sections: list[ExtractedSection] = []
    chunks: list[ExtractedChunk] = []
    chunk_counter = 0

    for s_idx, (pg, heading, verbatim) in enumerate(raw_segments):
        cat = _classify_category(verbatim)
        ref = f"p.{pg} §{s_idx + 1}" if pg is not None else f"§{s_idx + 1}"
        summary = (
            f"Extracted {cat.replace('_', ' ')} clause from {ref}. "
            "Refer to verbatim clause wording as authoritative."
        )
        conf = 0.86 if len(verbatim) >= 30 else 0.55
        sections.append(
            ExtractedSection(
                section_index=s_idx,
                section_name=heading,
                category=cat,
                verbatim_wording=verbatim,
                plain_language_summary=summary,
                page_number=pg,
                section_ref=ref,
                extraction_confidence=conf,
            )
        )
        for chunk_str in _chunk_text(verbatim):
            chunks.append(
                ExtractedChunk(
                    chunk_index=chunk_counter,
                    section_index=s_idx,
                    chunk_text=chunk_str,
                    page_number=pg,
                    section_ref=ref,
                    checksum=hashlib.sha256(chunk_str.encode("utf-8")).hexdigest()[:16],
                )
            )
            chunk_counter += 1

    missing_info: list[str] = []
    categories_seen = {s.category for s in sections}
    if not sections:
        missing_info.append("No machine-readable text found (scanned PDF may require OCR worker).")
    if "exclusions" not in categories_seen:
        missing_info.append(
            "Explicit exclusions clause not detected; verify original policy schedule."
        )
    if "waiting_period" not in categories_seen:
        missing_info.append("Waiting-period clause not detected; requires human review.")

    return ParsedPolicyDocument(
        file_name=file_name,
        mime_type=mime_type,
        file_size_bytes=len(raw_bytes),
        checksum=doc_checksum,
        parser_version=PARSER_VERSION,
        page_count=max(1, page_count),
        sections=sections,
        chunks=chunks,
        conflicts_detected=[],
        missing_information=missing_info,
    )


def verify_claim_against_chunks(
    claim_text: str,
    chunks: list[tuple[str, int | None, str | None]],
) -> ClaimVerificationOutcome:
    """Verify a customer policy question strictly against verbatim chunks.

    `chunks` contains `(chunk_text, page_number, section_ref)` tuples.
    Never invents policy rights not explicitly evidenced in the chunks.
    """
    tokens = {
        tok
        for tok in re.findall(r"[a-z0-9]{3,}", claim_text.lower())
        if tok not in {"does", "this", "policy", "cover", "what", "when", "with", "that", "have"}
    }
    if not tokens or not chunks:
        return ClaimVerificationOutcome(
            claim_text=claim_text,
            verdict="insufficient_evidence",
            explanation="Unknown / Requires Human Review: insufficient policy text or query terms to substantiate claim.",
            supporting_quotes=[],
            page_refs=[],
            requires_human_review=True,
        )

    scored: list[tuple[float, str, str]] = []
    for c_text, pg, sec_ref in chunks:
        chunk_words = set(re.findall(r"[a-z0-9]{3,}", c_text.lower()))
        overlap = tokens & chunk_words
        if not overlap:
            continue
        score = len(overlap) / len(tokens)
        ref_label = sec_ref or (f"p.{pg}" if pg else "doc")
        scored.append((score, c_text, ref_label))

    scored.sort(key=lambda item: -item[0])
    if not scored or scored[0][0] < 0.34:
        return ClaimVerificationOutcome(
            claim_text=claim_text,
            verdict="insufficient_evidence",
            explanation="Unknown / Requires Human Review: no verbatim policy clause sufficiently substantiates or refutes this claim.",
            supporting_quotes=[s[1][:260] for s in scored[:1]],
            page_refs=[s[2] for s in scored[:1]],
            requires_human_review=True,
        )

    top_quotes = [s[1][:300] for s in scored[:2]]
    top_refs = [s[2] for s in scored[:2]]
    joined = " ".join(top_quotes).lower()

    negative_claim = any(w in claim_text.lower() for w in ("excluded", "not covered", "no waiting"))
    negative_clause = any(
        w in joined for w in ("not covered", "excluded", "shall not pay", "waiting period")
    )
    if negative_clause and not negative_claim:
        return ClaimVerificationOutcome(
            claim_text=claim_text,
            verdict="contradicted",
            explanation=f"Policy clause at {', '.join(top_refs)} indicates an exclusion, condition, or waiting period limiting coverage.",
            supporting_quotes=top_quotes,
            page_refs=top_refs,
            requires_human_review=True,
        )

    if scored[0][0] >= 0.5:
        return ClaimVerificationOutcome(
            claim_text=claim_text,
            verdict="supported",
            explanation=f"Grounded in extracted policy clause(s) at {', '.join(top_refs)}. Review verbatim wording below.",
            supporting_quotes=top_quotes,
            page_refs=top_refs,
            requires_human_review=False,
        )

    return ClaimVerificationOutcome(
        claim_text=claim_text,
        verdict="requires_human_review",
        explanation="Partial keyword overlap found in policy text, but clause ambiguity requires human review.",
        supporting_quotes=top_quotes,
        page_refs=top_refs,
        requires_human_review=True,
    )
