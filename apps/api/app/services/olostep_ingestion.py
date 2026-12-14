"""Authorized Olostep public insurer crawl, brochure PDF extraction, diffing & provenance service."""

from __future__ import annotations

import asyncio
import hashlib
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup

from navisure_docintel import parse_policy_bytes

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
)

DEFAULT_SCHEDULED_SOURCES: tuple[tuple[str, str], ...] = (
    ("https://irdai.gov.in/life-insurers", "Insurance Regulatory and Development Authority of India (IRDAI)"),
)


@dataclass(frozen=True, slots=True)
class NormalizedExtractedProduct:
    insurer_code: str
    insurer_name: str
    product_code: str
    product_name: str
    category: str
    product_version: str
    min_entry_age: int
    max_entry_age: int
    min_sum_assured_inr: Decimal
    max_sum_assured_inr: Decimal
    min_tenure_years: int
    max_tenure_years: int
    key_benefits: list[str]
    key_exclusions: list[str]
    limitations: list[str]
    publisher: str
    source_url: str
    document_title: str
    retrieval_timestamp: str
    checksum: str
    markdown_excerpt: str
    uin: str | None = None
    brochure_pdf_urls: tuple[str, ...] = ()
    numeric_bounds_grounded: bool = False


def validate_permitted_source_url(url: str) -> str:
    """Validate HTTPS scheme and strict hostname allowlist for Indian insurers/IRDAI."""
    parsed = urlparse(url.strip())
    if parsed.scheme != "https" or not parsed.netloc:
        raise ValueError("Source URL must use HTTPS and include a valid public hostname.")
    host = parsed.hostname.lower() if parsed.hostname else ""
    if host not in PERMITTED_INSURANCE_HOSTS:
        raise PermissionError(
            f"Host '{host}' is not in the permitted public Indian insurer/regulator registry."
        )
    return url.strip()


def slugify_product_code(host: str, title_or_path: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", f"{host.split('.')[0]}-{title_or_path.lower()}").strip("-")
    return f"olo-{base[:44]}" if base else "olo-public-record"


def _strip_boilerplate_markdown(markdown: str) -> str:
    """Remove volatile cookie/navigation boilerplate lines before checksum change detection."""
    kept: list[str] = []
    skip_tokens = (
        "cookie policy",
        "accept cookies",
        "skip to main content",
        "last updated on",
        "all rights reserved",
        "privacy notice",
    )
    for raw_ln in re.sub(r"\r\n?", "\n", markdown or "").splitlines():
        ln = raw_ln.strip()
        if not ln:
            continue
        low = ln.lower()
        if any(tok in low for tok in skip_tokens) and len(ln) < 140:
            continue
        kept.append(ln)
    return "\n".join(kept)


def _discover_permitted_pdf_links(base_url: str, markdown: str, html: str = "") -> list[str]:
    candidates: list[str] = []
    for match in re.findall(r"https?://[^\s\)\"'>]+\.pdf(?:\?[^\s\)\"'>]*)?", markdown, flags=re.I):
        candidates.append(match)
    for rel in re.findall(r"\[[^\]]*\]\(([^)]+\.pdf[^)]*)\)", markdown, flags=re.I):
        candidates.append(urljoin(base_url, rel))
    if html:
        soup = BeautifulSoup(html, "html.parser")
        for a in soup.find_all("a", href=True):
            href = str(a["href"]).strip()
            if ".pdf" in href.lower():
                candidates.append(urljoin(base_url, href))
    out: list[str] = []
    seen: set[str] = set()
    for url in candidates:
        try:
            safe = validate_permitted_source_url(url)
            if safe not in seen:
                seen.add(safe)
                out.append(safe)
        except Exception:  # noqa: BLE001
            continue
    return out[:3]


def _extract_numeric_bounds(text_val: str) -> tuple[int, int, int, int, Decimal, Decimal, bool]:
    """Parse explicitly stated entry age, policy term, and sum assured bounds cleanly."""
    grounded = False
    min_age, max_age = 18, 65
    age_match = re.search(
        r"(?:entry\s*age|age\s*at\s*entry)[^\d\n]{0,30}(\d{2})\s*(?:-|to|–|and)\s*(\d{2})\s*(?:yrs|years)?",
        text_val,
        flags=re.I,
    )
    if age_match:
        a1, a2 = int(age_match.group(1)), int(age_match.group(2))
        if 18 <= a1 <= a2 <= 85:
            min_age, max_age = a1, a2
            grounded = True

    min_term, max_term = 5, 40
    term_match = re.search(
        r"(?:policy\s*term|tenure)[^\d\n]{0,30}(\d{1,2})\s*(?:-|to|–|and)\s*(\d{2})\s*(?:yrs|years)",
        text_val,
        flags=re.I,
    )
    if term_match:
        t1, t2 = int(term_match.group(1)), int(term_match.group(2))
        if 1 <= t1 <= t2 <= 60:
            min_term, max_term = t1, t2
            grounded = True

    min_sa, max_sa = Decimal("500000"), Decimal("50000000")
    sa_match = re.search(
        r"(?:minimum\s*sum\s*assured)[^\d\n]{0,25}(?:₹|rs\.?|inr)?\s*([\d,.]+)\s*(lakh|lac|crore|cr)?",
        text_val,
        flags=re.I,
    )
    if sa_match:
        raw_num = Decimal(sa_match.group(1).replace(",", ""))
        unit = (sa_match.group(2) or "").lower()
        mult = Decimal("100000") if unit in ("lakh", "lac") else (Decimal("10000000") if unit in ("crore", "cr") else Decimal("1"))
        val = raw_num * mult
        if Decimal("50000") <= val <= Decimal("500000000"):
            min_sa = val
            grounded = True

    return min_age, max_age, min_term, max_term, min_sa, max_sa, grounded


def extract_structured_product_from_markdown(
    *,
    markdown: str,
    source_url: str,
    insurer_name: str = "Official Public Insurer / Regulator",
    product_name: str | None = None,
    category: str = "pure_term",
    html: str = "",
    brochure_text: str = "",
) -> NormalizedExtractedProduct:
    """Parse normalized, evidence-bound product attributes without inventing unverified claims."""
    parsed = urlparse(source_url)
    host = (parsed.hostname or "unknown.gov.in").lower()
    cleaned_md = _strip_boilerplate_markdown(markdown)
    combined_text = f"{cleaned_md}\n{brochure_text}".strip()
    checksum = hashlib.sha256(combined_text.encode("utf-8")).hexdigest()

    heading_match = re.search(r"^#{1,3}\s+(.+)$", cleaned_md, flags=re.MULTILINE)
    resolved_title = (
        product_name.strip()
        if product_name and product_name.strip()
        else (heading_match.group(1).strip()[:120] if heading_match else f"Public Source ({host})")
    )

    uin_match = re.search(r"\bUIN\s*[:\-]?\s*([0-9A-Z]{8,20})\b", combined_text, flags=re.I)
    uin_val = uin_match.group(1).upper() if uin_match else None

    min_age, max_age, min_term, max_term, min_sa, max_sa, grounded = _extract_numeric_bounds(
        combined_text
    )

    lines = [ln.strip("-* ").strip() for ln in combined_text.splitlines() if len(ln.strip()) > 12]
    benefits = [
        ln[:180]
        for ln in lines
        if any(k in ln.lower() for k in ("benefit", "cover", "protection", "sum assured", "death", "life"))
    ][:4]
    exclusions = [
        ln[:180]
        for ln in lines
        if any(k in ln.lower() for k in ("exclu", "suicide", "waiting period", "not covered", "exception"))
    ][:4]
    if not benefits:
        benefits = ["Source extracted; specific benefit clauses require Admin PDF review."]
    if not exclusions:
        exclusions = ["Exclusions not confirmed automatically — requires human review."]

    limitations = [
        "Automated Olostep extraction; Admin verification required before live publication."
    ]
    if not grounded:
        limitations.append(
            "Entry age / tenure / sum assured defaults used because source page omitted structured tables (Unknown / Requires Human Review)."
        )
    if uin_val:
        limitations.append(f"Detected source regulatory reference UIN: {uin_val}.")

    allowed_cats = {"pure_term", "term_return_of_premium", "whole_life", "savings_hybrid"}
    safe_cat = category if category in allowed_cats else "pure_term"

    insurer_slug = re.sub(r"[^a-z0-9]+", "-", host.replace("www.", "")).strip("-")[:24]
    url_slug = re.sub(r"[^a-z0-9]+", "-", (parsed.path or "").strip("/")).strip("-")
    code_basis = product_name.strip() if (product_name and product_name.strip()) else (url_slug or resolved_title)
    pcode = slugify_product_code(host, code_basis)
    pdf_urls = tuple(_discover_permitted_pdf_links(source_url, cleaned_md, html))

    return NormalizedExtractedProduct(
        insurer_code=f"olo-{insurer_slug}",
        insurer_name=insurer_name,
        product_code=pcode,
        product_name=resolved_title,
        category=safe_cat,
        product_version=f"olo-{datetime.now(UTC).strftime('%Y%m%d')}-{checksum[:8]}",
        min_entry_age=min_age,
        max_entry_age=max_age,
        min_sum_assured_inr=min_sa,
        max_sum_assured_inr=max_sa,
        min_tenure_years=min_term,
        max_tenure_years=max_term,
        key_benefits=benefits,
        key_exclusions=exclusions,
        limitations=limitations,
        publisher=insurer_name,
        source_url=source_url,
        document_title=resolved_title,
        retrieval_timestamp=datetime.now(UTC).isoformat(),
        checksum=checksum,
        markdown_excerpt=combined_text[:1200],
        uin=uin_val,
        brochure_pdf_urls=pdf_urls,
        numeric_bounds_grounded=grounded,
    )


async def _try_fetch_pdf_text(url: str) -> str:
    """Safely download and extract text from a permitted insurer PDF brochure (<=10 MiB)."""
    try:
        async with httpx.AsyncClient(trust_env=False, timeout=20.0, follow_redirects=True) as client:
            resp = await client.get(url)
            if (
                resp.status_code == 200
                and 32 < len(resp.content) <= 10 * 1024 * 1024
                and resp.content.startswith(b"%PDF")
            ):
                parsed = parse_policy_bytes("brochure.pdf", "application/pdf", resp.content)
                return "\n".join(s.verbatim_wording for s in parsed.sections)[:20000]
    except Exception:  # noqa: BLE001
        return ""
    return ""


async def fetch_olostep_scrape(
    *,
    api_key: str,
    url: str,
    timeout_seconds: float = 35.0,
    max_attempts: int = 3,
) -> dict[str, object]:
    """Call official Olostep v1 scrapes endpoint with retries/backoff and brochure PDF parsing."""
    if not api_key.strip():
        raise RuntimeError("OLOSTEP_API_KEY is not configured.")
    safe_url = validate_permitted_source_url(url)

    last_err = "Unknown Olostep failure"
    payload: dict[str, object] = {}
    async with httpx.AsyncClient(trust_env=False, timeout=timeout_seconds) as client:
        for attempt in range(1, max_attempts + 1):
            try:
                resp = await client.post(
                    "https://api.olostep.com/v1/scrapes",
                    headers={
                        "Authorization": f"Bearer {api_key.strip()}",
                        "Content-Type": "application/json",
                    },
                    json={"url_to_scrape": safe_url, "formats": ["markdown", "html"]},
                )
                if resp.status_code < 400:
                    payload = resp.json()
                    break
                last_err = f"Olostep API error HTTP {resp.status_code}: {resp.text[:250]}"
                if 400 <= resp.status_code < 500 and resp.status_code != 429:
                    raise RuntimeError(last_err)
            except (httpx.TimeoutException, httpx.RequestError) as exc:
                last_err = f"Olostep network timeout/error on attempt {attempt}: {exc}"
            if attempt < max_attempts:
                await asyncio.sleep(0.4 * attempt)
        else:
            raise RuntimeError(last_err)

    result_obj = payload.get("result")
    result: dict[str, object] = result_obj if isinstance(result_obj, dict) else {}
    md_content = str(result.get("markdown_content") or result.get("text_content") or "")
    html_content = str(result.get("html_content") or "")

    brochure_text = ""
    if safe_url.lower().endswith(".pdf"):
        brochure_text = await _try_fetch_pdf_text(safe_url)
    else:
        for pdf_url in _discover_permitted_pdf_links(safe_url, md_content, html_content)[:1]:
            brochure_text = await _try_fetch_pdf_text(pdf_url)
            if brochure_text:
                break

    return {
        "scrape_id": payload.get("id"),
        "source_url": safe_url,
        "markdown_content": md_content,
        "html_content": html_content,
        "brochure_text": brochure_text,
        "credits_consumed": payload.get("credits_consumed", 1),
    }
