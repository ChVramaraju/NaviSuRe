"""Deterministic PDF/DOCX ingestion, RapidOCR scanned-PDF extraction, DOCX tables, chunking & verifier."""

from __future__ import annotations

import hashlib
import io
import logging
import re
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


def _ocr_pdf_page(fitz_page: Any) -> str:
    """Render scanned PDF page to PNG bytes and extract text using RapidOCR."""
    try:
        pix = fitz_page.get_pixmap(dpi=180)
        png_bytes = pix.tobytes("png")
        ocr = _get_rapid_ocr()
        result, _ = ocr(png_bytes)
        if not result:
            return ""
        lines = [str(item[1]).strip() for item in result if len(item) >= 2 and str(item[1]).strip()]
        return "\n".join(lines).strip()
    except Exception:  # noqa: BLE001
        return ""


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
                    ocr_txt = _ocr_pdf_page(fitz_page)
                    if ocr_txt:
                        used_ocr = True
                        raw_segments.append(
                            (p_idx, f"Page {p_idx} OCR Extract", ocr_txt, 0.74, f"ocr_p{p_idx}")
                        )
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
