"""Deterministic PDF/DOCX ingestion, RapidOCR scanned-PDF extraction, DOCX tables, chunking & verifier."""

from __future__ import annotations

import hashlib
import io
import logging
import re
from collections.abc import Sequence
from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Literal

import pymupdf
from docx import Document as DocxDocument
from pypdf import PdfReader

PARSER_VERSION = "navisure-docintel-2026.2"
PARSER_OCR_VERSION = "navisure-docintel-2026.2-ocr"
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
    bbox_summary: str | None = None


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
    used_ocr: bool = False
    ocr_failed: bool = False


@dataclass(frozen=True, slots=True)
class QuestionChunkMatch:
    chunk_text: str
    page_number: int | None
    section_ref: str | None
    doc_label: str | None
    score: float
    matched_terms: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class QuestionRetrievalOutcome:
    question: str
    selected_chunks: list[QuestionChunkMatch]
    best_score: float
    has_direct_match: bool
    is_empty_extraction: bool
    coverage_status: Literal["evidence_found", "no_direct_evidence", "empty_document"]


@dataclass(frozen=True, slots=True)
class ClaimVerificationOutcome:
    claim_text: str
    verdict: ClaimVerdict
    explanation: str
    supporting_quotes: list[str]
    page_refs: list[str]
    requires_human_review: bool


@lru_cache(maxsize=1)
def _get_rapid_ocr() -> Any:
    from rapidocr_onnxruntime import RapidOCR

    return RapidOCR()


def _ocr_pdf_page_with_status(fitz_page: Any) -> tuple[str, str | None]:
    """Render scanned PDF page to PNG bytes and extract text using RapidOCR with failure status."""
    try:
        pix = fitz_page.get_pixmap(dpi=180)
        png_bytes = pix.tobytes("png")
        ocr = _get_rapid_ocr()
        result, _ = ocr(png_bytes)
        if not result:
            return "", None
        lines = [str(item[1]).strip() for item in result if len(item) >= 2 and str(item[1]).strip()]
        return "\n".join(lines).strip(), None
    except Exception as exc:  # noqa: BLE001
        logging.getLogger(__name__).warning("RapidOCR failed on PDF page: %s", type(exc).__name__)
        return "", f"{type(exc).__name__}"


def _ocr_pdf_page(fitz_page: Any) -> str:
    """Render scanned PDF page to PNG bytes and extract text using RapidOCR."""
    text_out, _err = _ocr_pdf_page_with_status(fitz_page)
    return text_out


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

    if mime_type == "application/pdf" and not raw_bytes.startswith(b"%PDF"):
        raise ValueError("Invalid PDF signature: uploaded bytes do not match PDF magic header.")
    if (
        mime_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        and not raw_bytes.startswith(b"PK\x03\x04")
    ):
        raise ValueError(
            "Invalid DOCX archive signature: uploaded bytes do not match DOCX zip header."
        )


def _chunk_text(text_val: str, max_chars: int = 550, overlap_chars: int = 80) -> list[str]:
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
        added_len = len(w) + (1 if cur else 0)
        if cur and cur_len + added_len > max_chars:
            chunks.append(" ".join(cur))
            if overlap_chars > 0:
                overlap_words: list[str] = []
                overlap_len = 0
                for prev_w in reversed(cur):
                    step = len(prev_w) + (1 if overlap_words else 0)
                    if overlap_len + step > overlap_chars:
                        break
                    overlap_words.append(prev_w)
                    overlap_len += step
                overlap_words.reverse()
                cur = [*overlap_words, w]
                cur_len = sum(len(x) for x in cur) + max(0, len(cur) - 1)
            else:
                cur = [w]
                cur_len = len(w)
        else:
            cur.append(w)
            cur_len += added_len
    if cur:
        chunks.append(" ".join(cur))
    return chunks


def extract_pdf_layout_words_boxes(
    raw_bytes: bytes,
    max_words: int = 220,
) -> tuple[list[str], list[list[int]]]:
    """Extract normalized [0..1000] word bounding boxes from page 1 of a PDF for LayoutLM QA."""
    if not raw_bytes or not raw_bytes.startswith(b"%PDF"):
        return [], []
    fitz_doc = pymupdf.open(stream=raw_bytes, filetype="pdf")
    try:
        if len(fitz_doc) == 0:
            return [], []
        page = fitz_doc[0]
        rect = page.rect
        pw = max(float(rect.width), 1.0)
        ph = max(float(rect.height), 1.0)
        raw_words = page.get_text("words") or []
        words: list[str] = []
        boxes: list[list[int]] = []
        for item in raw_words[:max_words]:
            if len(item) < 5:
                continue
            token = str(item[4]).strip()
            if not token:
                continue
            x0 = min(1000, max(0, int(float(item[0]) / pw * 1000.0)))
            y0 = min(1000, max(0, int(float(item[1]) / ph * 1000.0)))
            x1 = min(1000, max(x0, int(float(item[2]) / pw * 1000.0)))
            y1 = min(1000, max(y0, int(float(item[3]) / ph * 1000.0)))
            words.append(token[:80])
            boxes.append([x0, y0, x1, y1])
        return words, boxes
    except (AttributeError, RuntimeError, TypeError, ValueError):
        return [], []
    finally:
        fitz_doc.close()


def _extract_pdf_page_tables(fitz_page: pymupdf.Page) -> str:
    """Extract structured Markdown table rows from PDF pages when PyMuPDF table finder is available."""
    finder = getattr(fitz_page, "find_tables", None)
    if finder is None:
        return ""
    try:
        table_finder = finder()
        tables = getattr(table_finder, "tables", None) or []
    except (AttributeError, RuntimeError, TypeError, ValueError) as exc:
        logging.getLogger(__name__).debug("PyMuPDF table finder failed: %s", exc)
        return ""

    rendered_tables: list[str] = []
    for t_idx, table in enumerate(tables[:6], start=1):
        try:
            rows = table.extract() or []
        except (AttributeError, RuntimeError, TypeError, ValueError) as exc:
            logging.getLogger(__name__).debug("PyMuPDF table extract failed on table %s: %s", t_idx, exc)
            continue
        cleaned_rows: list[str] = []
        for row in rows[:40]:
            cells = [re.sub(r"\s+", " ", str(cell or "")).strip() for cell in row]
            if any(cells):
                cleaned_rows.append(" | ".join(cells))
        if cleaned_rows:
            rendered_tables.append(f"[Table {t_idx}]\n" + "\n".join(cleaned_rows))
    return "\n\n".join(rendered_tables)


def parse_policy_bytes(file_name: str, mime_type: str, raw_bytes: bytes) -> ParsedPolicyDocument:
    """Validate and extract verbatim sections (PDF text+tables, RapidOCR scanned PDF, DOCX paras+tables)."""
    _validate_upload_bytes(file_name, mime_type, raw_bytes)
    doc_checksum = hashlib.sha256(raw_bytes).hexdigest()
    # tuple: (page_no, heading, text, confidence_override, bbox_summary)
    raw_segments: list[tuple[int | None, str, str, float | None, str | None]] = []
    used_ocr = False
    ocr_failed = False
    ocr_error_pages: list[str] = []

    if mime_type == "application/pdf":
        reader = PdfReader(io.BytesIO(raw_bytes))
        fitz_doc = pymupdf.open(stream=raw_bytes, filetype="pdf")
        try:
            page_count = max(len(reader.pages), len(fitz_doc))
            for p_idx in range(1, page_count + 1):
                pypdf_txt = (reader.pages[p_idx - 1].extract_text() or "").strip() if p_idx <= len(reader.pages) else ""
                fitz_page = fitz_doc[p_idx - 1]
                blocks = fitz_page.get_text("blocks") or []
                fitz_txt = "\n".join(str(b[4]).strip() for b in blocks if len(b) >= 5 and str(b[4]).strip()).strip()
                txt = fitz_txt if len(fitz_txt) >= len(pypdf_txt) else pypdf_txt
                table_md = _extract_pdf_page_tables(fitz_page)
                if table_md and table_md not in txt:
                    txt = f"{txt}\n\n{table_md}".strip() if txt else table_md
                bbox_str: str | None = None
                if blocks:
                    x0 = min(int(b[0]) for b in blocks)
                    y0 = min(int(b[1]) for b in blocks)
                    x1 = max(int(b[2]) for b in blocks)
                    y1 = max(int(b[3]) for b in blocks)
                    bbox_str = f"p{p_idx}:[{x0},{y0},{x1},{y1}]"
                if len(txt) >= 25:
                    raw_segments.append((p_idx, f"Page {p_idx} Clause Extract", txt, None, bbox_str))
                else:
                    ocr_txt, ocr_err = _ocr_pdf_page_with_status(fitz_page)
                    if ocr_txt:
                        used_ocr = True
                        raw_segments.append(
                            (p_idx, f"Page {p_idx} OCR Extract", ocr_txt, 0.74, f"ocr_p{p_idx}")
                        )
                    elif ocr_err:
                        ocr_failed = True
                        ocr_error_pages.append(f"p.{p_idx} ({ocr_err})")
        finally:
            fitz_doc.close()
    else:
        docx_doc = DocxDocument(io.BytesIO(raw_bytes))
        paras = [p.text.strip() for p in docx_doc.paragraphs if p.text.strip()]
        table_rows: list[str] = []
        for t_idx, table in enumerate(docx_doc.tables, start=1):
            for row in table.rows:
                cells = [c.text.strip().replace("\n", " ") for c in row.cells]
                if any(cells):
                    table_rows.append(f"Table {t_idx}: " + " | ".join(cells))
        combined_units = [(f"Paragraph {i}", txt) for i, txt in enumerate(paras, start=1)] + [
            (f"Schedule Table Row {j}", txt) for j, txt in enumerate(table_rows, start=1)
        ]
        page_count = max(1, (len(combined_units) + 9) // 10)
        for idx, (heading, content_txt) in enumerate(combined_units, start=1):
            raw_segments.append((1 + (idx - 1) // 10, heading, content_txt, None, None))

    sections: list[ExtractedSection] = []
    chunks: list[ExtractedChunk] = []
    chunk_counter = 0

    for s_idx, (pg, heading, verbatim, conf_override, bbox_str) in enumerate(raw_segments):
        cat = _classify_category(verbatim)
        ref = f"p.{pg} §{s_idx + 1}" if pg is not None else f"§{s_idx + 1}"
        if bbox_str:
            ref = f"{ref} ({bbox_str})"
        summary = (
            f"Extracted {cat.replace('_', ' ')} clause from {ref}. "
            "Refer to verbatim clause wording as authoritative."
        )
        conf = conf_override if conf_override is not None else (0.86 if len(verbatim) >= 30 else 0.55)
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
                bbox_summary=bbox_str,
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
    if ocr_failed:
        missing_info.append(
            f"OCR engine error on scanned page(s) {', '.join(ocr_error_pages[:6])}; verify scan quality or upload selectable-text PDF."
        )
    if not sections:
        missing_info.append(
            "OCR and PDF parser recovered zero machine-readable clauses — requires manual document verification."
        )
    if "exclusions" not in categories_seen:
        missing_info.append(
            "Explicit exclusions clause not detected; verify original policy schedule."
        )
    if "waiting_period" not in categories_seen:
        missing_info.append("Waiting-period clause not detected; requires human review.")
    if used_ocr:
        missing_info.append("OCR was used on scanned PDF pages; verify critical wording manually.")

    return ParsedPolicyDocument(
        file_name=file_name,
        mime_type=mime_type,
        file_size_bytes=len(raw_bytes),
        checksum=doc_checksum,
        parser_version=PARSER_OCR_VERSION if used_ocr else PARSER_VERSION,
        page_count=max(1, page_count),
        sections=sections,
        chunks=chunks,
        conflicts_detected=[],
        missing_information=missing_info,
        used_ocr=used_ocr,
        ocr_failed=ocr_failed,
    )


def verify_claim_against_chunks(
    claim_text: str,
    chunks: list[tuple[str, int | None, str | None]],
) -> ClaimVerificationOutcome:
    """Verify a customer policy question strictly against verbatim chunks."""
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

    scored: list[tuple[float, str, int | None, str | None]] = []
    for chunk_txt, pg, sref in chunks:
        ch_tokens = set(re.findall(r"[a-z0-9]{3,}", chunk_txt.lower()))
        overlap = len(tokens.intersection(ch_tokens)) / max(1, len(tokens))
        if overlap > 0:
            scored.append((overlap, chunk_txt, pg, sref))

    scored.sort(key=lambda item: -item[0])
    if not scored or scored[0][0] < 0.34:
        return ClaimVerificationOutcome(
            claim_text=claim_text,
            verdict="insufficient_evidence",
            explanation=(
                "Unknown / Requires Human Review: uploaded policy document does not clearly confirm "
                "or establish this claim. Escalate to PolicyLens human reviewer."
            ),
            supporting_quotes=[item[1] for item in scored[:1]],
            page_refs=[item[3] or f"p.{item[2]}" for item in scored[:1] if item[2] or item[3]],
            requires_human_review=True,
        )

    top_quote = scored[0][1]
    quotes = [item[1] for item in scored[:2]]
    refs = [item[3] or f"p.{item[2]}" for item in scored[:2] if item[2] or item[3]]
    low_q = top_quote.lower()

    if any(ex in low_q for ex in ("excluded", "not covered", "shall not pay", "waiting period")):
        return ClaimVerificationOutcome(
            claim_text=claim_text,
            verdict="contradicted",
            explanation=(
                "Policy exclusion or waiting-period condition located in the verbatim excerpt; "
                "claim cannot be treated as unconditionally covered without human verification."
            ),
            supporting_quotes=quotes,
            page_refs=refs,
            requires_human_review=True,
        )

    if scored[0][0] >= 0.50:
        return ClaimVerificationOutcome(
            claim_text=claim_text,
            verdict="supported",
            explanation=(
                "Supported by verbatim extracted policy clauses cited below. "
                "AI explanation is advisory only; policy terms govern."
            ),
            supporting_quotes=quotes,
            page_refs=refs,
            requires_human_review=False,
        )

    return ClaimVerificationOutcome(
        claim_text=claim_text,
        verdict="requires_human_review",
        explanation=(
            "Partial overlap found, but wording is ambiguous or incomplete. "
            "Marked Requires Human Review cleanly."
        ),
        supporting_quotes=quotes,
        page_refs=refs,
        requires_human_review=True,
    )


_QA_STOPWORDS: frozenset[str] = frozenset(
    {
        "about",
        "after",
        "also",
        "an",
        "and",
        "any",
        "are",
        "as",
        "at",
        "be",
        "by",
        "can",
        "clause",
        "clauses",
        "cover",
        "covered",
        "do",
        "does",
        "document",
        "explain",
        "for",
        "from",
        "had",
        "has",
        "have",
        "how",
        "if",
        "in",
        "into",
        "is",
        "it",
        "its",
        "my",
        "no",
        "of",
        "on",
        "or",
        "policy",
        "policyholder",
        "please",
        "provide",
        "should",
        "so",
        "tell",
        "that",
        "the",
        "their",
        "there",
        "these",
        "this",
        "to",
        "under",
        "up",
        "us",
        "was",
        "we",
        "what",
        "when",
        "where",
        "which",
        "who",
        "why",
        "will",
        "with",
        "would",
        "you",
        "your",
    }
)

_CONCEPT_SYNONYM_GROUPS: tuple[tuple[str, ...], ...] = (
    ("free", "freelook", "free-look", "cooling", "cancel", "cancellation", "return", "refund"),
    ("grace", "renewal", "late", "overdue", "due", "lapse", "unpaid"),
    ("revival", "revive", "reinstate", "reinstatement", "lapsed"),
    ("surrender", "paid-up", "paidup", "exit", "discontinue", "terminate", "termination"),
    ("waiting", "suicide", "months", "12", "exclusion", "excluded", "प्रतीक्षा", "बहिष्कार"),
    ("death", "nominee", "beneficiary", "sum", "assured", "lump", "benefit", "मृत्यु", "दावा"),
    ("hospital", "hospitalization", "medical", "illness", "health", "surgery"),
    ("job", "layoff", "redundancy", "unemployment", "resign", "resignation", "employer", "group", "portable", "portability"),
    ("rider", "accidental", "critical", "disability", "waiver", "add-on"),
    ("tax", "gst", "80c", "10d", "deduction", "taxes"),
    ("maturity", "survival", "bonus", "guaranteed"),
    ("loan", "borrowing", "pledge"),
)

_SYNONYM_LOOKUP: dict[str, frozenset[str]] = {}
for _grp in _CONCEPT_SYNONYM_GROUPS:
    _grp_set = frozenset(_grp)
    for _term in _grp:
        _SYNONYM_LOOKUP[_term] = _SYNONYM_LOOKUP.get(_term, frozenset()) | _grp_set


def _normalize_qa_token(tok: str) -> str:
    if tok.isascii() and len(tok) > 4:
        for suf in ("ations", "ation", "ments", "ment", "ness", "ing", "ed", "es"):
            if tok.endswith(suf) and len(tok) - len(suf) >= 3:
                return tok[: -len(suf)]
        if tok.endswith("s") and len(tok) > 4 and not tok.endswith("ss"):
            return tok[:-1]
    return tok


def tokenize_multilingual_query(text_val: str, *, include_synonyms: bool = False) -> set[str]:
    """Extract Unicode tokens (Latin + Indic scripts + numbers) with optional concept synonyms."""
    raw_tokens = re.findall(r"[^\W_]{2,}", text_val.lower(), flags=re.UNICODE)
    base: set[str] = set()
    for tok in raw_tokens:
        if tok in _QA_STOPWORDS:
            continue
        base.add(tok)
        norm = _normalize_qa_token(tok)
        if norm and norm not in _QA_STOPWORDS:
            base.add(norm)
    if not include_synonyms:
        return base
    expanded = set(base)
    for tok in list(base):
        expanded.update(_SYNONYM_LOOKUP.get(tok, ()))
    return expanded


_GENERIC_INSURANCE_TERMS: frozenset[str] = frozenset(
    {
        "term",
        "life",
        "insurance",
        "plan",
        "india",
        "indian",
        "payable",
        "pay",
        "paid",
        "amount",
        "period",
        "year",
        "years",
        "contract",
        "assured",
    }
)


def select_relevant_chunks_for_question(
    question: str,
    chunks: Sequence[
        tuple[str, int | None, str | None] | tuple[str, int | None, str | None, str | None]
    ],
    *,
    top_k: int = 6,
    preserve_input_rank: bool = False,
) -> QuestionRetrievalOutcome:
    """Rank extracted document chunks for conversational Q&A (supports paraphrases, tables & Indic scripts)."""
    if not chunks:
        return QuestionRetrievalOutcome(
            question=question,
            selected_chunks=[],
            best_score=0.0,
            has_direct_match=False,
            is_empty_extraction=True,
            coverage_status="empty_document",
        )

    direct_tokens = tokenize_multilingual_query(question, include_synonyms=False)
    expanded_tokens = tokenize_multilingual_query(question, include_synonyms=True)
    synonym_only = expanded_tokens - direct_tokens
    q_clean = re.sub(r"\s+", " ", question.lower()).strip()

    key_phrases = [
        p
        for p in (
            "free look",
            "free-look",
            "grace period",
            "waiting period",
            "suicide clause",
            "surrender value",
            "sum assured",
            "death benefit",
            "maturity benefit",
            "critical illness",
            "accidental death",
            "paid up",
            "paid-up",
            "active employment",
            "sponsoring employer",
            "job loss",
            "section 80c",
        )
        if p in q_clean
    ]

    scored: list[tuple[float, int, QuestionChunkMatch]] = []
    any_direct_or_syn_hit = False
    any_specific_hit = False
    specific_direct = direct_tokens - _GENERIC_INSURANCE_TERMS
    specific_syn = synonym_only - _GENERIC_INSURANCE_TERMS

    for idx, ch_tuple in enumerate(chunks):
        if len(ch_tuple) == 4:
            chunk_txt, pg, sref, doc_label = ch_tuple
        else:
            chunk_txt, pg, sref = ch_tuple
            doc_label = None

        ch_lower = chunk_txt.lower()
        ch_tokens = tokenize_multilingual_query(chunk_txt, include_synonyms=False)
        direct_hits = direct_tokens & ch_tokens
        syn_hits = synonym_only & ch_tokens

        phrase_bonus = sum(0.45 for p in key_phrases if p in ch_lower)
        spec_hits = (specific_direct & ch_tokens) | (specific_syn & ch_tokens)
        direct_ratio = len(direct_hits) / max(1, len(direct_tokens)) if direct_tokens else 0.0
        syn_ratio = len(syn_hits) / max(1, len(expanded_tokens)) if expanded_tokens else 0.0
        rank_bonus = (0.18 / (idx + 1.0)) if preserve_input_rank else 0.0

        total_score = (direct_ratio * 1.0) + (syn_ratio * 0.45) + phrase_bonus + rank_bonus
        matched_list = tuple(sorted(direct_hits | syn_hits))
        if direct_hits or syn_hits or phrase_bonus > 0:
            any_direct_or_syn_hit = True
        if spec_hits or phrase_bonus > 0 or len(direct_hits) >= 2:
            any_specific_hit = True

        scored.append(
            (
                total_score,
                idx,
                QuestionChunkMatch(
                    chunk_text=chunk_txt,
                    page_number=pg,
                    section_ref=sref,
                    doc_label=doc_label,
                    score=round(total_score, 4),
                    matched_terms=matched_list,
                ),
            )
        )

    scored.sort(key=lambda item: (-item[0], item[1]))

    # In multi-document comparison, ensure fair representation across distinct doc labels
    distinct_docs = [d for d in dict.fromkeys(m.doc_label for _, _, m in scored) if d is not None]
    if len(distinct_docs) > 1 and top_k >= len(distinct_docs):
        per_doc_quota = max(1, top_k // len(distinct_docs))
        picked: list[QuestionChunkMatch] = []
        seen_indices: set[int] = set()
        for d_lbl in distinct_docs:
            count = 0
            for _, orig_idx, m in scored:
                if m.doc_label == d_lbl and orig_idx not in seen_indices:
                    picked.append(m)
                    seen_indices.add(orig_idx)
                    count += 1
                    if count >= per_doc_quota:
                        break
        for _, orig_idx, m in scored:
            if len(picked) >= top_k:
                break
            if orig_idx not in seen_indices:
                picked.append(m)
                seen_indices.add(orig_idx)
        selected = picked[:top_k]
    else:
        selected = [m for _, _, m in scored[:top_k]]

    best_score = selected[0].score if selected else 0.0
    # Prevent multi-word off-topic questions from matching solely via 1 generic umbrella word ("term", "india", etc.)
    if len(direct_tokens) >= 2 and specific_direct:
        has_direct = any_specific_hit
    else:
        has_direct = any_direct_or_syn_hit
    if not direct_tokens and chunks:
        # E.g. pure non-Latin / very short query where vector ranking selected top semantic chunks
        has_direct = preserve_input_rank

    return QuestionRetrievalOutcome(
        question=question,
        selected_chunks=selected,
        best_score=best_score,
        has_direct_match=has_direct,
        is_empty_extraction=False,
        coverage_status="evidence_found" if has_direct else "no_direct_evidence",
    )
