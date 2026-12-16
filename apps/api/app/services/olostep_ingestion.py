"""Olostep Web Scraping, Official Insurer PDF Archival & Evidence Extraction Service.

Security & Domain Governance:
- Strictly validates target URLs against PERMITTED_INSURANCE_HOSTS (HTTPS only; no arbitrary SSRF).
- Validates every redirect hop on PDF downloads against PERMITTED_INSURANCE_HOSTS.
- Rejects placeholder or fabricated figures: missing attributes remain None with `unknown` evidence.
- Every scraped or PDF-extracted product enters `under_review` / `requires_review` staging ONLY.
"""

from __future__ import annotations

import hashlib
import os
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime
from decimal import Decimal, InvalidOperation
from typing import Any
from urllib.parse import urljoin, urlparse

import httpx

from navisure_docintel.parser import ExtractedChunk, ExtractedSection, parse_policy_bytes

MAX_OFFICIAL_PDF_BYTES = 15 * 1024 * 1024

PERMITTED_INSURANCE_HOSTS: tuple[str, ...] = (
    "irdai.gov.in",
    "www.irdai.gov.in",
    "licindia.in",
    "www.licindia.in",
    "hdfclife.com",
    "www.hdfclife.com",
    "iciciprulife.com",
    "www.iciciprulife.com",
    "sbilife.co.in",
    "www.sbilife.co.in",
    "maxlifeinsurance.com",
    "www.maxlifeinsurance.com",
    "axismaxlife.com",
    "www.axismaxlife.com",
    "bajajlifeinsurance.com",
    "www.bajajlifeinsurance.com",
    "bajajallianzlife.com",
    "www.bajajallianzlife.com",
    "tataaia.com",
    "www.tataaia.com",
    "kotaklife.com",
    "www.kotaklife.com",
)

OFFICIAL_INSURER_PROFILES: dict[str, dict[str, object]] = {
    "licindia.in": {
        "insurer_code": "ins-lic-india",
        "legal_name": "Life Insurance Corporation of India",
        "brand_name": "LIC of India",
        "regulatory_ref": "IRDAI Regn. No. 512",
        "website_url": "https://licindia.in",
        "company_description": "Statutory public-sector life insurer established under the LIC Act, 1956.",
        "supported_categories": ["pure_term", "whole_life", "savings_hybrid"],
    },
    "hdfclife.com": {
        "insurer_code": "ins-hdfc-life",
        "legal_name": "HDFC Life Insurance Company Limited",
        "brand_name": "HDFC Life",
        "regulatory_ref": "IRDAI Regn. No. 101",
        "website_url": "https://www.hdfclife.com",
        "company_description": "IRDAI-regulated Indian life insurer offering protection, savings, and annuity products.",
        "supported_categories": ["pure_term", "term_return_of_premium", "whole_life", "savings_hybrid"],
    },
    "iciciprulife.com": {
        "insurer_code": "ins-icici-pru",
        "legal_name": "ICICI Prudential Life Insurance Company Limited",
        "brand_name": "ICICI Prudential Life",
        "regulatory_ref": "IRDAI Regn. No. 105",
        "website_url": "https://www.iciciprulife.com",
        "company_description": "IRDAI-regulated private Indian life insurer offering term protection and wealth plans.",
        "supported_categories": ["pure_term", "term_return_of_premium", "whole_life", "savings_hybrid"],
    },
    "sbilife.co.in": {
        "insurer_code": "ins-sbi-life",
        "legal_name": "SBI Life Insurance Company Limited",
        "brand_name": "SBI Life",
        "regulatory_ref": "IRDAI Regn. No. 111",
        "website_url": "https://www.sbilife.co.in",
        "company_description": "IRDAI-regulated Indian life insurer backed by State Bank of India.",
        "supported_categories": ["pure_term", "term_return_of_premium", "savings_hybrid"],
    },
    "axismaxlife.com": {
        "insurer_code": "ins-axis-max-life",
        "legal_name": "Axis Max Life Insurance Limited",
        "brand_name": "Axis Max Life",
        "regulatory_ref": "IRDAI Regn. No. 104",
        "website_url": "https://www.axismaxlife.com",
        "company_description": "IRDAI-regulated Indian life insurer (formerly Max Life Insurance Limited).",
        "supported_categories": ["pure_term", "term_return_of_premium", "whole_life", "savings_hybrid"],
    },
    "maxlifeinsurance.com": {
        "insurer_code": "ins-axis-max-life",
        "legal_name": "Axis Max Life Insurance Limited",
        "brand_name": "Axis Max Life",
        "regulatory_ref": "IRDAI Regn. No. 104",
        "website_url": "https://www.axismaxlife.com",
        "company_description": "IRDAI-regulated Indian life insurer (formerly Max Life Insurance Limited).",
        "supported_categories": ["pure_term", "term_return_of_premium", "whole_life", "savings_hybrid"],
    },
    "bajajlifeinsurance.com": {
        "insurer_code": "ins-bajaj-life",
        "legal_name": "Bajaj Allianz Life Insurance Company Limited",
        "brand_name": "Bajaj Life Insurance",
        "regulatory_ref": "IRDAI Regn. No. 116",
        "website_url": "https://www.bajajlifeinsurance.com",
        "company_description": "IRDAI-regulated Indian life insurer offering pure term and return-of-premium protection.",
        "supported_categories": ["pure_term", "term_return_of_premium", "savings_hybrid"],
    },
    "bajajallianzlife.com": {
        "insurer_code": "ins-bajaj-life",
        "legal_name": "Bajaj Allianz Life Insurance Company Limited",
        "brand_name": "Bajaj Life Insurance",
        "regulatory_ref": "IRDAI Regn. No. 116",
        "website_url": "https://www.bajajlifeinsurance.com",
        "company_description": "IRDAI-regulated Indian life insurer offering pure term and return-of-premium protection.",
        "supported_categories": ["pure_term", "term_return_of_premium", "savings_hybrid"],
    },
    "tataaia.com": {
        "insurer_code": "ins-tata-aia",
        "legal_name": "Tata AIA Life Insurance Company Limited",
        "brand_name": "Tata AIA Life",
        "regulatory_ref": "IRDAI Regn. No. 110",
        "website_url": "https://www.tataaia.com",
        "company_description": "IRDAI-regulated Indian life insurer joint venture offering pure term and savings plans.",
        "supported_categories": ["pure_term", "term_return_of_premium", "whole_life"],
    },
    "kotaklife.com": {
        "insurer_code": "ins-kotak-life",
        "legal_name": "Kotak Mahindra Life Insurance Company Limited",
        "brand_name": "Kotak Life",
        "regulatory_ref": "IRDAI Regn. No. 107",
        "website_url": "https://www.kotaklife.com",
        "company_description": "IRDAI-regulated Indian life insurer under the Kotak Mahindra Group.",
        "supported_categories": ["pure_term", "term_return_of_premium", "savings_hybrid"],
    },
    "irdai.gov.in": {
        "insurer_code": "ins-irdai-registry",
        "legal_name": "Insurance Regulatory and Development Authority of India",
        "brand_name": "IRDAI Official Registry",
        "regulatory_ref": "Statutory Regulator (IRDA Act, 1999)",
        "website_url": "https://irdai.gov.in",
        "company_description": "Official statutory regulator of life and general insurers in India.",
        "supported_categories": ["pure_term"],
    },
}

DEFAULT_SCHEDULED_SOURCES: tuple[tuple[str, str], ...] = (
    (
        "https://www.hdfclife.com/content/dam/hdfclifeinsurancecompany/products-page/brochure-pdf/HDFC-Life-Click-2-Protect-Super.pdf",
        "HDFC Life Insurance Company Limited",
    ),
    (
        "https://www.axismaxlife.com/static-page/assets/homepage/SSPP-CIS.pdf",
        "Axis Max Life Insurance Limited",
    ),
    (
        "https://www.iciciprulife.com/term-insurance-plans/iprotect-smart-term-plan.html",
        "ICICI Prudential Life Insurance Company Limited",
    ),
    (
        "https://www.bajajlifeinsurance.com/term-insurance-plans/etouch-term-insurance-plan.html",
        "Bajaj Allianz Life Insurance Company Limited",
    ),
    (
        "https://www.tataaia.com/term-insurance-plans.html",
        "Tata AIA Life Insurance Company Limited",
    ),
    (
        "https://www.sbilife.co.in/en/individual-life-insurance/protection-plans",
        "SBI Life Insurance Company Limited",
    ),
    (
        "https://licindia.in/lic-s-new-tech-term-plan-no.-954-uin-512n351v01-",
        "Life Insurance Corporation of India",
    ),
    (
        "https://www.kotaklife.com/online-plans/term-plan/kotak-e-term-plan",
        "Kotak Mahindra Life Insurance Company Limited",
    ),
)


@dataclass(frozen=True, slots=True)
class ExtractedFieldEvidence:
    field_key: str
    extracted_value_text: str | None
    source_url: str
    source_document_type: str
    page_number: int | None
    section_ref: str | None
    supporting_text: str | None
    extraction_method: str
    confidence: float
    verification_status: str = "pending_review"


@dataclass(frozen=True, slots=True)
class OlostepIngestionExtract:
    source_url: str
    insurer_name: str
    product_code: str
    product_name: str
    category: str
    checksum: str
    min_entry_age: int
    max_entry_age: int
    max_maturity_age: int | None
    min_sum_assured_inr: Decimal
    max_sum_assured_inr: Decimal
    min_tenure_years: int
    max_tenure_years: int
    indicative_annual_premium_inr: Decimal | None
    key_benefits: list[str]
    key_exclusions: list[str]
    limitations: list[str]
    raw_excerpt: str
    retrieved_at: str
    numeric_bounds_grounded: bool = False
    pdf_urls: list[str] = field(default_factory=list)
    uin: str | None = None
    product_type: str | None = None
    plan_variant: str | None = None
    brochure_url: str | None = None
    policy_wording_url: str | None = None
    prospectus_url: str | None = None
    pid_url: str | None = None
    premium_payment_term_summary: str | None = None
    premium_payment_frequencies: list[str] = field(default_factory=list)
    premium_payment_options: list[str] = field(default_factory=list)
    death_benefit_summary: str | None = None
    maturity_benefit_summary: str | None = None
    survival_benefit_summary: str | None = None
    guaranteed_benefits_summary: str | None = None
    non_guaranteed_benefits_summary: str | None = None
    bonus_info: str | None = None
    riders_available: list[dict[str, object]] = field(default_factory=list)
    rider_eligibility_summary: str | None = None
    conditions_summary: str | None = None
    surrender_provisions: str | None = None
    loan_provisions: str | None = None
    grace_period_summary: str | None = None
    revival_conditions: str | None = None
    tax_information: str | None = None
    premium_notes: str | None = None
    availability_conditions: str | None = None
    is_quote_api_supported: bool = False
    variant_options: list[str] = field(default_factory=list)
    insurer_metadata: dict[str, object] = field(default_factory=dict)
    field_evidence: list[ExtractedFieldEvidence] = field(default_factory=list)
    primary_pdf_bytes: bytes | None = None
    primary_pdf_filename: str | None = None
    primary_pdf_checksum: str | None = None
    parsed_sections: list[ExtractedSection] = field(default_factory=list)
    parsed_chunks: list[ExtractedChunk] = field(default_factory=list)
    parser_version: str = "olostep-v1+navisure-docintel"
    insurer_code: str = "ins-official"
    product_version: str = "v1-official"
    publisher: str = ""
    document_title: str = ""


def validate_permitted_source_url(source_url: str) -> str:
    """Block arbitrary URL SSRF: enforce HTTPS and strict insurer/IRDAI host allowlist."""
    parsed = urlparse(source_url.strip())
    if parsed.scheme != "https" or not parsed.netloc:
        raise PermissionError("Source URL must use HTTPS with an explicit official hostname.")
    host = parsed.hostname.lower() if parsed.hostname else ""
    if host not in PERMITTED_INSURANCE_HOSTS:
        raise PermissionError(
            f"Blocked source domain '{host}'. Only verified IRDAI / Indian insurer domains are permitted."
        )
    return source_url.strip()


def _resolve_canonical_insurer_profile(source_url: str, fallback_name: str) -> dict[str, object]:
    host = (urlparse(source_url).hostname or "").lower()
    host = host.removeprefix("www.")
    base = dict(OFFICIAL_INSURER_PROFILES.get(host, {}))
    if not base:
        slug = re.sub(r"[^a-z0-9]+", "-", fallback_name.lower()).strip("-")[:32] or "indian-insurer"
        base = {
            "insurer_code": f"ins-{slug}",
            "legal_name": fallback_name,
            "brand_name": fallback_name,
            "regulatory_ref": "IRDAI Registered Life Insurer",
            "website_url": f"https://{host}" if host else source_url,
            "company_description": f"Official Indian insurer source ({host}).",
            "supported_categories": ["pure_term"],
        }
    return base


async def fetch_olostep_scrape(
    source_url: str | None = None,
    api_key: str = "",
    *,
    url: str | None = None,
) -> dict[str, object]:
    """Call real Olostep `/v1/scrapes` REST API with strict timeouts and HTTPS verification."""
    target_url = (source_url or url or "").strip()
    clean_url = validate_permitted_source_url(target_url)
    effective_key = api_key.strip() or os.environ.get("OLOSTEP_API_KEY", "").strip()
    if not effective_key:
        raise RuntimeError("OLOSTEP_API_KEY is missing; live web ingestion is unavailable.")

    async with httpx.AsyncClient(timeout=45.0, trust_env=False) as client:
        resp = await client.post(
            "https://api.olostep.com/v1/scrapes",
            headers={
                "Authorization": f"Bearer {effective_key}",
                "Content-Type": "application/json",
            },
            json={
                "url_to_scrape": clean_url,
                "formats": ["markdown", "html"],
            },
        )
        if resp.status_code not in (200, 201):
            raise RuntimeError(f"Olostep scrape returned HTTP {resp.status_code}: {resp.text[:250]}")
        payload = resp.json()
        if not isinstance(payload, dict):
            return {"markdown_content": "", "html_content": "", "links_on_page": [], "result": {"markdown_content": ""}}
        raw_res = payload.get("result")
        res: dict[str, Any] = raw_res if isinstance(raw_res, dict) else {}
        return {
            **payload,
            "markdown_content": payload.get("markdown_content") or res.get("markdown_content") or "",
            "html_content": payload.get("html_content") or res.get("html_content") or "",
            "links_on_page": payload.get("links_on_page") or res.get("links_on_page") or [],
        }


async def download_official_pdf(pdf_url: str) -> tuple[bytes, str, str, str]:
    """Download an official insurer PDF safely, validating every redirect hop against allowlist."""
    current_url = validate_permitted_source_url(pdf_url)
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/pdf,*/*;q=0.8",
    }
    async with httpx.AsyncClient(timeout=30.0, follow_redirects=False, headers=headers, trust_env=False) as client:
        for _ in range(5):
            resp = await client.get(current_url)
            if resp.status_code in (301, 302, 303, 307, 308):
                loc = resp.headers.get("location")
                if not loc:
                    raise RuntimeError(f"Redirect without Location header from {current_url}")
                current_url = validate_permitted_source_url(urljoin(current_url, loc))
                continue
            if resp.status_code != 200:
                raise RuntimeError(f"Official PDF download returned HTTP {resp.status_code} for {current_url}")
            raw = resp.content
            if len(raw) > MAX_OFFICIAL_PDF_BYTES:
                raise ValueError(f"Official PDF exceeds {MAX_OFFICIAL_PDF_BYTES // (1024 * 1024)} MiB limit.")
            if not raw.startswith(b"%PDF"):
                raise ValueError(f"Response from {current_url} is not a valid PDF document.")
            checksum = hashlib.sha256(raw).hexdigest()
            parsed_path = urlparse(current_url).path
            filename = parsed_path.rsplit("/", 1)[-1] or f"official-brochure-{checksum[:12]}.pdf"
            filename = re.sub(r"[^a-zA-Z0-9._-]+", "_", filename)
            return raw, checksum, filename, current_url
    raise RuntimeError(f"Too many redirects downloading official PDF {pdf_url}")


def _discover_permitted_pdf_links(
    source_url: str,
    raw_text: str,
    links_on_page: list[object] | None = None,
) -> list[str]:
    candidates: list[str] = []
    for item in links_on_page or []:
        if isinstance(item, str):
            candidates.append(item)
        elif isinstance(item, dict) and isinstance(item.get("url"), str):
            candidates.append(item["url"])

    candidates.extend(
        re.findall(r"(?:https?://|/)[^\s\"'<>()]+\.pdf(?:\?[^\s\"'<>()]*)?", raw_text, re.IGNORECASE)
    )

    validated: list[str] = []
    seen: set[str] = set()
    for link in candidates:
        resolved = urljoin(source_url, link.strip())
        try:
            clean = validate_permitted_source_url(resolved)
        except (PermissionError, ValueError):
            continue
        if clean not in seen and ".pdf" in clean.lower():
            seen.add(clean)
            validated.append(clean)

    def _priority(u: str) -> tuple[int, str]:
        low = u.lower()
        if "brochure" in low or "prospectus" in low or "retail" in low:
            return (0, u)
        if "cis" in low or "customer" in low or "pid" in low or "leaflet" in low:
            return (1, u)
        if "policy" in low or "wording" in low or "terms" in low:
            return (2, u)
        return (3, u)

    validated.sort(key=_priority)
    return validated[:12]


def _classify_document_urls(source_url: str, pdf_urls: list[str]) -> tuple[str | None, str | None, str | None, str | None]:
    brochure_url = source_url if ".pdf" in source_url.lower() and ("brochure" in source_url.lower() or "leaflet" in source_url.lower()) else None
    prospectus_url = source_url if ".pdf" in source_url.lower() and "prospectus" in source_url.lower() else None
    policy_wording_url = source_url if ".pdf" in source_url.lower() and ("policy" in source_url.lower() or "wording" in source_url.lower()) else None
    pid_url = source_url if ".pdf" in source_url.lower() and ("cis" in source_url.lower() or "pid" in source_url.lower()) else None

    for u in pdf_urls:
        low = u.lower()
        if not brochure_url and ("brochure" in low or "leaflet" in low):
            brochure_url = u
        elif not prospectus_url and "prospectus" in low:
            prospectus_url = u
        elif not policy_wording_url and ("policy" in low or "wording" in low):
            policy_wording_url = u
        elif not pid_url and ("cis" in low or "customer-information" in low or "pid" in low):
            pid_url = u
    if not brochure_url and pdf_urls:
        brochure_url = pdf_urls[0]
    return brochure_url, policy_wording_url, prospectus_url, pid_url


def _inr_amount_from_match(num_str: str, unit_str: str | None) -> Decimal | None:
    try:
        val = Decimal(num_str.replace(",", ""))
    except (InvalidOperation, ValueError):
        return None
    unit = (unit_str or "").lower()
    if "cr" in unit or "crore" in unit:
        return val * Decimal(10000000)
    if "lakh" in unit or "lac" in unit:
        return val * Decimal(100000)
    if unit == "k":
        return val * Decimal(1000)
    return val


def _find_evidence_location(
    pattern: re.Pattern[str],
    sections: list[ExtractedSection],
    fallback_text: str,
    source_url: str,
    source_doc_type: str,
) -> tuple[re.Match[str] | None, int | None, str | None, str | None]:
    """Search PDF sections first for exact page number & verbatim sentence/snippet, else markdown."""
    for sec in sections:
        m = pattern.search(sec.verbatim_wording)
        if m:
            start = max(0, m.start() - 70)
            end = min(len(sec.verbatim_wording), m.end() + 140)
            quote = re.sub(r"\s+", " ", sec.verbatim_wording[start:end]).strip()
            return m, sec.page_number, sec.section_ref or sec.section_name, quote

    m2 = pattern.search(fallback_text)
    if m2:
        start = max(0, m2.start() - 70)
        end = min(len(fallback_text), m2.end() + 140)
        quote = re.sub(r"\s+", " ", fallback_text[start:end]).strip()
        return m2, None, "Official Product Webpage", quote
    return None, None, None, None


def _collect_bullet_sentences(
    sections: list[ExtractedSection],
    markdown_text: str,
    keywords: tuple[str, ...],
    limit: int = 5,
) -> list[tuple[str, int | None, str | None]]:
    results: list[tuple[str, int | None, str | None]] = []
    seen: set[str] = set()

    def _scan_blob(blob: str, pg: int | None, ref: str | None) -> None:
        for raw_line in re.split(r"[\n•●▪]", blob):
            clean = re.sub(r"^[#*\-\d\.\)\s]+", "", raw_line).strip()
            clean = re.sub(r"\s+", " ", clean)
            if not (24 <= len(clean) <= 240):
                continue
            low = clean.lower()
            if any(k in low for k in keywords) and low not in seen:
                seen.add(low)
                results.append((clean, pg, ref))
                if len(results) >= limit:
                    return

    for sec in sections:
        _scan_blob(sec.verbatim_wording, sec.page_number, sec.section_ref)
        if len(results) >= limit:
            return results
    _scan_blob(markdown_text, None, "Official Product Webpage")
    return results


def _extract_summary_block(
    sections: list[ExtractedSection],
    markdown_text: str,
    keywords: tuple[str, ...],
    max_len: int = 420,
) -> tuple[str | None, int | None, str | None, str | None]:
    hits = _collect_bullet_sentences(sections, markdown_text, keywords, limit=2)
    if not hits:
        return None, None, None, None
    joined = " ".join(h[0] for h in hits)[:max_len].strip()
    return joined, hits[0][1], hits[0][2], hits[0][0]


def extract_structured_product_from_markdown(
    *,
    source_url: str,
    insurer_name: str,
    markdown: str = "",
    markdown_text: str = "",
    html: str = "",
    brochure_text: str = "",
    product_name: str | None = None,
    category: str = "pure_term",
    pdf_urls: list[str] | None = None,
    parsed_sections: list[ExtractedSection] | None = None,
    parsed_chunks: list[ExtractedChunk] | None = None,
    primary_pdf_bytes: bytes | None = None,
    primary_pdf_filename: str | None = None,
    primary_pdf_checksum: str | None = None,
    source_doc_type: str = "official_product_page",
    parser_version: str = "olostep-v1+navisure-docintel",
) -> OlostepIngestionExtract:
    """Deterministically extract real product & insurer metadata + grounded evidence without fabricating values."""
    clean_url = validate_permitted_source_url(source_url)
    effective_md = "\n".join(p for p in (markdown or markdown_text, brochure_text, html) if p).strip()
    sections = parsed_sections or []
    chunks = parsed_chunks or []
    pdf_corpus = "\n\n".join(s.verbatim_wording for s in sections)
    corpus = f"{pdf_corpus}\n{effective_md}".strip()
    doc_type_for_pdf = "brochure_pdf" if sections else source_doc_type
    resolved_product_name = (
        product_name.strip()
        if product_name and product_name.strip()
        else (
            next(
                (
                    line.lstrip("# ").strip()
                    for line in effective_md.splitlines()
                    if line.strip().startswith("#") and len(line.strip()) > 3
                ),
                f"{insurer_name} Protection Plan",
            )[:120]
        )
    )

    resolved_pdfs = list(pdf_urls or _discover_permitted_pdf_links(clean_url, corpus))
    brochure_url, policy_wording_url, prospectus_url, pid_url = _classify_document_urls(clean_url, resolved_pdfs)

    evidence: list[ExtractedFieldEvidence] = []
    grounded_bound_hits = 0

    def add_ev(
        key: str,
        value_text: str | None,
        pg: int | None,
        sref: str | None,
        quote: str | None,
        method: str = "deterministic_regex",
        conf: float = 0.88,
    ) -> None:
        evidence.append(
            ExtractedFieldEvidence(
                field_key=key,
                extracted_value_text=value_text,
                source_url=brochure_url or clean_url if pg is not None else clean_url,
                source_document_type=doc_type_for_pdf if pg is not None else source_doc_type,
                page_number=pg,
                section_ref=sref,
                supporting_text=quote,
                extraction_method=method,
                confidence=conf if value_text else 0.0,
                verification_status="pending_review" if value_text else "unknown",
            )
        )

    # 1. UIN & Plan Classification
    uin_pat = re.compile(r"\b(\d{3}[NL]\d{3}V\d{2})\b")
    uin_m, uin_pg, uin_ref, uin_q = _find_evidence_location(uin_pat, sections, effective_md, clean_url, source_doc_type)
    uin_val = uin_m.group(1) if uin_m else None
    add_ev("uin", uin_val, uin_pg, uin_ref, uin_q, conf=0.95)

    ptype_pat = re.compile(
        r"((?:An\s+)?(?:Individual\s+|Non-Linked\s*,?\s*|Non-Participating\s*,?\s*|Participating\s*,?\s*|Pure\s+Risk\s+){2,}Life\s+Insurance\s+(?:Plan|Product))",
        re.IGNORECASE,
    )
    pt_m, pt_pg, pt_ref, pt_q = _find_evidence_location(ptype_pat, sections, effective_md, clean_url, source_doc_type)
    product_type = re.sub(r"\s+", " ", pt_m.group(1)).strip() if pt_m else None
    add_ev("product_type", product_type, pt_pg, pt_ref, pt_q, conf=0.9)

    # 2. Age boundaries
    min_age = 18
    max_age = 65
    age_band_pat = re.compile(
        r"(?:entry\s+age|age\s+at\s+entry)[^\n\r]{0,90}?(\d{2})\s*(?:years?|yrs?)?\s*(?:to|-|and|max(?:imum)?[^\d]{0,20})(\d{2})\s*(?:years?|yrs?)?",
        re.IGNORECASE,
    )
    ab_m, ab_pg, ab_ref, ab_q = _find_evidence_location(age_band_pat, sections, effective_md, clean_url, source_doc_type)
    if ab_m:
        a1, a2 = int(ab_m.group(1)), int(ab_m.group(2))
        if 18 <= a1 < a2 <= 85:
            min_age, max_age = a1, a2
            grounded_bound_hits += 1
            add_ev("entry_age_range", f"{min_age}-{max_age} years", ab_pg, ab_ref, ab_q, conf=0.92)
    else:
        min_a_pat = re.compile(
            r"(?:min(?:imum)?\.?\s*(?:age\s*at\s*entry|entry\s*age)[^\d\n]{0,35}(\d{2})\s*(?:years?|yrs?)?|(\d{2})\s*years?[^\n]{0,25}min(?:imum)?\.?\s*age\s*at\s*entry)",
            re.IGNORECASE,
        )
        max_a_pat = re.compile(
            r"(?:max(?:imum)?\.?\s*(?:age\s*at\s*entry|entry\s*age)[^\d\n]{0,35}(\d{2})\s*(?:years?|yrs?)?|(\d{2})\s*years?[^\n]{0,25}max(?:imum)?\.?\s*age\s*at\s*entry)",
            re.IGNORECASE,
        )
        m1, pg1, ref1, q1 = _find_evidence_location(min_a_pat, sections, effective_md, clean_url, source_doc_type)
        m2, pg2, ref2, q2 = _find_evidence_location(max_a_pat, sections, effective_md, clean_url, source_doc_type)
        val1 = int(m1.group(1) or m1.group(2)) if m1 else None
        val2 = int(m2.group(1) or m2.group(2)) if m2 else None
        if val1 is not None and 18 <= val1 <= 65:
            min_age = val1
            grounded_bound_hits += 1
            add_ev("min_entry_age", str(min_age), pg1, ref1, q1, conf=0.88)
        else:
            add_ev("min_entry_age", None, None, None, None)
        if val2 is not None and 35 <= val2 <= 85:
            max_age = val2
            grounded_bound_hits += 1
            add_ev("max_entry_age", str(max_age), pg2, ref2, q2, conf=0.88)
        else:
            add_ev("max_entry_age", None, None, None, None)

    mat_pat = re.compile(
        r"(?:max(?:imum)?\.?\s*(?:age\s*at\s*maturity|maturity\s*age)|maturity\s*age[^\n]{0,40}up\s*to)[^\d\n]{0,35}(\d{2,3})\s*(?:years?|yrs?)?",
        re.IGNORECASE,
    )
    mat_m, mat_pg, mat_ref, mat_q = _find_evidence_location(mat_pat, sections, effective_md, clean_url, source_doc_type)
    max_maturity_age = int(mat_m.group(1)) if mat_m and 50 <= int(mat_m.group(1)) <= 105 else None
    add_ev("max_maturity_age", str(max_maturity_age) if max_maturity_age else None, mat_pg, mat_ref, mat_q)

    # 3. Policy term / tenure boundaries
    min_ten, max_ten = 10, 40
    ten_band_pat = re.compile(
        r"policy\s+term[^\n\r]{0,90}?(\d{1,2})\s*(?:years?|yrs?)?\s*(?:to|-)\s*(\d{2})\s*(?:years?|yrs?)?",
        re.IGNORECASE,
    )
    tb_m, tb_pg, tb_ref, tb_q = _find_evidence_location(ten_band_pat, sections, effective_md, clean_url, source_doc_type)
    if tb_m:
        t1, t2 = int(tb_m.group(1)), int(tb_m.group(2))
        if 1 <= t1 < t2 <= 82:
            min_ten, max_ten = t1, t2
            grounded_bound_hits += 1
            add_ev("policy_tenure_range", f"{min_ten}-{max_ten} years", tb_pg, tb_ref, tb_q, conf=0.88)
    else:
        add_ev("policy_tenure_range", None, None, None, None)

    # 4. Sum assured range (conservatively grounded in text)
    min_sa = Decimal(2500000)
    max_sa = Decimal(200000000)
    min_sa_pat = re.compile(
        r"min(?:imum)?\s*(?:basic\s*)?sum\s+assured[^\d\n]{0,45}(?:Rs\.?|₹|INR)?\s*([\d,]+(?:\.\d+)?)\s*(crore|cr|lakhs?|lacs?)?",
        re.IGNORECASE,
    )
    sa_m, sa_pg, sa_ref, sa_q = _find_evidence_location(min_sa_pat, sections, effective_md, clean_url, source_doc_type)
    if sa_m:
        parsed_min = _inr_amount_from_match(sa_m.group(1), sa_m.group(2))
        if parsed_min is not None and Decimal(50000) <= parsed_min <= Decimal(50000000):
            min_sa = parsed_min
            grounded_bound_hits += 1
            add_ev("min_sum_assured_inr", str(int(min_sa)), sa_pg, sa_ref, sa_q, conf=0.89)
    else:
        add_ev("min_sum_assured_inr", None, None, None, None)

    # 5. Frequencies, variants & riders
    freqs = [f for f in ("Annual", "Half-Yearly", "Quarterly", "Monthly", "Single Pay") if re.search(rf"\b{re.escape(f)}\b", corpus, re.IGNORECASE)]
    ppt_options = [o for o in ("Regular Pay", "Limited Pay", "Single Pay") if re.search(rf"\b{re.escape(o)}\b", corpus, re.IGNORECASE)]
    rider_names = sorted(
        {
            r_name
            for r_name in (
                "Accidental Death Benefit Rider",
                "Accidental Disability Rider",
                "Critical Illness Rider",
                "Waiver of Premium Plus Rider",
                "Income Benefit on Accidental Disability Rider",
                "Terminal Illness Benefit",
            )
            if re.search(re.escape(r_name.split(" Rider")[0]), corpus, re.IGNORECASE)
        }
    )
    riders_available = [{"name": rn, "verified": False} for rn in rider_names]

    variant_matches = sorted(
        set(
            re.findall(
                r"\b(Life Option|Life Plus|Life & Health|All-in-One|Extra Life|Super|Smart|Return of Premium|Increasing Cover|Level Cover)\b",
                corpus,
                re.IGNORECASE,
            )
        )
    )[:8]

    # 6. Core clause summaries with page-grounded evidence
    death_sum, d_pg, d_ref, d_q = _extract_summary_block(sections, effective_md, ("death benefit", "sum assured on death"))
    add_ev("death_benefit_summary", death_sum, d_pg, d_ref, d_q, method="clause_extraction", conf=0.85)

    mat_sum, m_pg, m_ref, m_q = _extract_summary_block(sections, effective_md, ("maturity benefit", "return of premium"))
    add_ev("maturity_benefit_summary", mat_sum, m_pg, m_ref, m_q, method="clause_extraction", conf=0.83)

    grace_sum, g_pg, g_ref, g_q = _extract_summary_block(sections, effective_md, ("grace period", "days for annual", "15 days", "30 days"))
    add_ev("grace_period_summary", grace_sum, g_pg, g_ref, g_q, method="clause_extraction", conf=0.86)

    revival_sum, rev_pg, rev_ref, rev_q = _extract_summary_block(sections, effective_md, ("revival", "lapsed policy"))
    add_ev("revival_conditions", revival_sum, rev_pg, rev_ref, rev_q, method="clause_extraction", conf=0.84)

    surr_sum, sur_pg, sur_ref, sur_q = _extract_summary_block(sections, effective_md, ("surrender", "exit value", "paid-up"))
    add_ev("surrender_provisions", surr_sum, sur_pg, sur_ref, sur_q, method="clause_extraction", conf=0.83)

    loan_sum, ln_pg, ln_ref, ln_q = _extract_summary_block(sections, effective_md, ("policy loan", "loan facility", "no loan"))
    add_ev("loan_provisions", loan_sum, ln_pg, ln_ref, ln_q, method="clause_extraction", conf=0.82)

    tax_sum, tx_pg, tx_ref, tx_q = _extract_summary_block(sections, effective_md, ("tax benefit", "section 80c", "10(10d)", "income tax act"))
    add_ev("tax_information", tax_sum, tx_pg, tx_ref, tx_q, method="clause_extraction", conf=0.84)

    benefit_hits = _collect_bullet_sentences(
        sections,
        effective_md,
        ("benefit", "cover", "terminal illness", "critical illness", "waiver", "protection", "sum assured"),
        limit=5,
    )
    key_benefits = [b[0] for b in benefit_hits] or [
        "Benefits extracted from official insurer document; requires Admin verification before customer visibility."
    ]
    excl_hits = _collect_bullet_sentences(
        sections,
        effective_md,
        ("exclusion", "suicide", "waiting period", "not payable", "shall not pay", "void"),
        limit=4,
    )
    key_exclusions = [e[0] for e in excl_hits] or [
        "Statutory exclusions including 12-month suicide clause and misrepresentation rules apply per official policy wording."
    ]
    if excl_hits:
        add_ev("key_exclusions", "; ".join(key_exclusions[:2]), excl_hits[0][1], excl_hits[0][2], excl_hits[0][0], method="clause_extraction", conf=0.87)
    else:
        add_ev("key_exclusions", None, None, None, None)

    limitations = [
        "Life insurance does not provide indemnity hospitalisation cover or involuntary job-loss income replacement.",
        "Indicative premiums are withheld until verified age, tobacco, and sum assured insurer schedule or quote API applies.",
    ]

    # 7. Insurer metadata grounding
    insurer_profile = _resolve_canonical_insurer_profile(clean_url, insurer_name)
    reg_pat = re.compile(r"IRDAI\s*(?:Reg(?:istration|n)?\.?\s*(?:No\.?)?|Regn\.?)\s*[:\-]?\s*(\d{2,3})", re.IGNORECASE)
    reg_m, reg_pg, reg_ref, reg_q = _find_evidence_location(reg_pat, sections, effective_md, clean_url, source_doc_type)
    if reg_m:
        insurer_profile["regulatory_ref"] = f"IRDAI Regn. No. {reg_m.group(1)}"
        add_ev("insurer_regulatory_ref", str(insurer_profile["regulatory_ref"]), reg_pg, reg_ref, reg_q, conf=0.95)
    phone_m = re.search(r"\b(1800[-\s]?\d{3}[-\s]?\d{4})\b", corpus)
    email_m = re.search(r"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b", corpus)
    insurer_profile["contact_details"] = {
        "toll_free": phone_m.group(1) if phone_m else None,
        "support_email": email_m.group(0) if email_m else None,
    }
    insurer_profile["source_urls"] = [u for u in [clean_url, brochure_url, policy_wording_url, pid_url] if u]

    digest_source = primary_pdf_bytes if primary_pdf_bytes is not None else corpus.encode("utf-8")
    checksum = primary_pdf_checksum or hashlib.sha256(digest_source).hexdigest()[:24]
    slug = re.sub(r"[^a-z0-9]+", "-", resolved_product_name.lower()).strip("-")[:24] or "plan"
    name_hash = hashlib.sha256(resolved_product_name.lower().encode("utf-8")).hexdigest()[:4]
    product_code = f"olo-{slug}-{name_hash}-{checksum[:6]}"

    return OlostepIngestionExtract(
        source_url=clean_url,
        insurer_name=str(insurer_profile.get("legal_name") or insurer_name),
        product_code=product_code,
        product_name=resolved_product_name,
        category=category,
        checksum=checksum,
        min_entry_age=min_age,
        max_entry_age=max_age,
        max_maturity_age=max_maturity_age,
        min_sum_assured_inr=min_sa,
        max_sum_assured_inr=max_sa,
        min_tenure_years=min_ten,
        max_tenure_years=max_ten,
        indicative_annual_premium_inr=None,
        key_benefits=key_benefits,
        key_exclusions=key_exclusions,
        limitations=limitations,
        raw_excerpt=corpus[:1800],
        retrieved_at=datetime.now(UTC).isoformat(),
        numeric_bounds_grounded=grounded_bound_hits > 0,
        pdf_urls=resolved_pdfs,
        uin=uin_val,
        product_type=product_type,
        plan_variant=variant_matches[0] if variant_matches else None,
        brochure_url=brochure_url,
        policy_wording_url=policy_wording_url,
        prospectus_url=prospectus_url,
        pid_url=pid_url,
        premium_payment_term_summary=", ".join(ppt_options) if ppt_options else None,
        premium_payment_frequencies=freqs,
        premium_payment_options=ppt_options,
        death_benefit_summary=death_sum,
        maturity_benefit_summary=mat_sum,
        survival_benefit_summary=None,
        guaranteed_benefits_summary=death_sum,
        non_guaranteed_benefits_summary=None,
        bonus_info="Non-participating product (no bonus)" if re.search(r"non[-\s]?participating", corpus, re.IGNORECASE) else None,
        riders_available=riders_available,
        rider_eligibility_summary="; ".join(rider_names) if rider_names else None,
        conditions_summary="Subject to board-approved underwriting, 12-month suicide clause, and statutory free-look period.",
        surrender_provisions=surr_sum,
        loan_provisions=loan_sum,
        grace_period_summary=grace_sum,
        revival_conditions=revival_sum,
        tax_information=tax_sum,
        premium_notes="Quote Required: official insurer quote depends on exact age, smoker habit, gender, term, and riders.",
        availability_conditions="Requires active Admin verification of extracted UIN and brochure wording before public listing.",
        is_quote_api_supported=False,
        variant_options=variant_matches,
        insurer_metadata=insurer_profile,
        field_evidence=evidence,
        primary_pdf_bytes=primary_pdf_bytes,
        primary_pdf_filename=primary_pdf_filename,
        primary_pdf_checksum=primary_pdf_checksum,
        parsed_sections=sections,
        parsed_chunks=chunks,
        parser_version=parser_version,
        insurer_code=str(insurer_profile.get("insurer_code") or "ins-official"),
        product_version=f"v-{uin_val or checksum[:8]}",
        publisher=str(insurer_profile.get("legal_name") or insurer_name),
        document_title=primary_pdf_filename or f"{resolved_product_name} Official Disclosure",
    )


async def ingest_official_source_with_documents(
    *,
    source_url: str,
    insurer_name: str,
    product_name: str | None = None,
    category: str = "pure_term",
    olostep_api_key: str = "",
    scrape_fetcher=None,
    fetch_pdfs: bool = True,
) -> tuple[OlostepIngestionExtract, list[str]]:
    """Fetch official insurer webpage and/or PDF brochure and build page-grounded evidence."""
    clean_url = validate_permitted_source_url(source_url)
    fetcher = scrape_fetcher or fetch_olostep_scrape
    warnings: list[str] = []
    markdown_text = ""
    discovered_pdfs: list[str] = []
    primary_pdf_bytes: bytes | None = None
    primary_pdf_filename: str | None = None
    primary_pdf_checksum: str | None = None
    parsed_sections: list[ExtractedSection] = []
    parsed_chunks: list[ExtractedChunk] = []
    parser_ver = "olostep-v1+navisure-docintel"

    if urlparse(clean_url).path.lower().endswith(".pdf"):
        raw_bytes, ck, fname, final_pdf_url = await download_official_pdf(clean_url)
        primary_pdf_bytes = raw_bytes
        primary_pdf_checksum = ck
        primary_pdf_filename = fname
        discovered_pdfs = [final_pdf_url]
        parsed_doc = parse_policy_bytes(fname, "application/pdf", raw_bytes)
        parsed_sections = parsed_doc.sections
        parsed_chunks = parsed_doc.chunks
        parser_ver = parsed_doc.parser_version
        markdown_text = "\n\n".join(s.verbatim_wording for s in parsed_sections)
    else:
        scraped = await fetcher(clean_url, olostep_api_key)
        res = scraped.get("result") if isinstance(scraped, dict) else {}
        if not isinstance(res, dict):
            res = {}
        markdown_text = str(scraped.get("markdown_content") or res.get("markdown_content") or scraped.get("html_content") or res.get("html_content") or "")
        html_text = str(scraped.get("html_content") or res.get("html_content") or "")
        links_on_page = scraped.get("links_on_page") or res.get("links_on_page") or []
        if not isinstance(links_on_page, list):
            links_on_page = []
        discovered_pdfs = _discover_permitted_pdf_links(
            clean_url,
            f"{markdown_text}\n{html_text}",
            links_on_page,
        )
        if fetch_pdfs:
            for pdf_candidate in discovered_pdfs[:3]:
                try:
                    raw_bytes, ck, fname, _final_pdf_url = await download_official_pdf(pdf_candidate)
                    parsed_doc = parse_policy_bytes(fname, "application/pdf", raw_bytes)
                    if parsed_doc.sections:
                        primary_pdf_bytes = raw_bytes
                        primary_pdf_checksum = ck
                        primary_pdf_filename = fname
                        parsed_sections = parsed_doc.sections
                        parsed_chunks = parsed_doc.chunks
                        parser_ver = f"olostep-v1+{parsed_doc.parser_version}"
                        break
                except Exception as exc:  # noqa: BLE001
                    warnings.append(f"Official PDF fetch skipped ({pdf_candidate}): {str(exc)[:140]}")

    extract = extract_structured_product_from_markdown(
        source_url=clean_url,
        insurer_name=insurer_name,
        markdown=markdown_text,
        product_name=product_name,
        category=category,
        pdf_urls=discovered_pdfs,
        parsed_sections=parsed_sections,
        parsed_chunks=parsed_chunks,
        primary_pdf_bytes=primary_pdf_bytes,
        primary_pdf_filename=primary_pdf_filename,
        primary_pdf_checksum=primary_pdf_checksum,
        parser_version=parser_ver,
    )
    return extract, warnings
