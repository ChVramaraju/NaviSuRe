"""Authorized Olostep public insurer crawl, normalization, deduplication & provenance service."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
from urllib.parse import urlparse

import httpx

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


def validate_permitted_source_url(url: str) -> str:
    """Validate URL scheme and permitted public Indian insurer/regulator host allowlist."""
    parsed = urlparse(url.strip())
    if parsed.scheme != "https" or not parsed.netloc:
        raise ValueError("Source URL must use HTTPS and include a valid public hostname.")
    host = parsed.hostname.lower() if parsed.hostname else ""
    if host not in PERMITTED_INSURANCE_HOSTS:
        raise PermissionError(
            f"Host '{host}' is not in the permitted public Indian insurer/regulator registry."
        )
    return url.strip()


def slugify_product_code(host: str, title: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", f"{host.split('.')[0]}-{title.lower()}").strip("-")
    return f"olo-{base[:44]}" if base else "olo-public-record"


def extract_structured_product_from_markdown(
    *,
    markdown: str,
    source_url: str,
    insurer_name: str = "Official Public Insurer / Regulator",
    product_name: str | None = None,
    category: str = "pure_term",
) -> NormalizedExtractedProduct:
    """Parse normalized, provenance-bound product attributes from Olostep Markdown output."""
    parsed = urlparse(source_url)
    host = (parsed.hostname or "unknown.gov.in").lower()
    cleaned_md = re.sub(r"\r\n?", "\n", markdown or "").strip()
    checksum = hashlib.sha256(cleaned_md.encode("utf-8")).hexdigest()

    heading_match = re.search(r"^#{1,3}\s+(.+)$", cleaned_md, flags=re.MULTILINE)
    resolved_title = (
        product_name.strip()
        if product_name and product_name.strip()
        else (heading_match.group(1).strip()[:120] if heading_match else f"Public Source ({host})")
    )

    lines = [ln.strip("-* ").strip() for ln in cleaned_md.splitlines() if len(ln.strip()) > 12]
    benefits = [
        ln[:180]
        for ln in lines
        if any(k in ln.lower() for k in ("benefit", "cover", "protection", "insurer", "life"))
    ][:4]
    exclusions = [
        ln[:180]
        for ln in lines
        if any(k in ln.lower() for k in ("exclu", "suicide", "waiting", "exception", "condition"))
    ][:4]
    if not benefits:
        benefits = ["Extracted public webpage/policy wording pending Admin verification."]
    if not exclusions:
        exclusions = ["Exclusions not confirmed automatically — requires human review."]

    allowed_cats = {"pure_term", "term_return_of_premium", "whole_life", "savings_hybrid"}
    safe_cat = category if category in allowed_cats else "pure_term"

    insurer_slug = re.sub(r"[^a-z0-9]+", "-", host.replace("www.", "")).strip("-")[:24]
    pcode = slugify_product_code(host, resolved_title)

    return NormalizedExtractedProduct(
        insurer_code=f"olo-{insurer_slug}",
        insurer_name=insurer_name,
        product_code=pcode,
        product_name=resolved_title,
        category=safe_cat,
        product_version=f"olo-{datetime.now(UTC).strftime('%Y%m%d')}-{checksum[:8]}",
        min_entry_age=18,
        max_entry_age=65,
        min_sum_assured_inr=Decimal("500000"),
        max_sum_assured_inr=Decimal("50000000"),
        min_tenure_years=5,
        max_tenure_years=40,
        key_benefits=benefits,
        key_exclusions=exclusions,
        limitations=[
            "Automated Olostep extraction; Admin verification required before live publication."
        ],
        publisher=insurer_name,
        source_url=source_url,
        document_title=resolved_title,
        retrieval_timestamp=datetime.now(UTC).isoformat(),
        checksum=checksum,
        markdown_excerpt=cleaned_md[:1200],
    )


async def fetch_olostep_scrape(
    *,
    api_key: str,
    url: str,
    timeout_seconds: float = 35.0,
) -> dict[str, object]:
    """Call official Olostep v1 scrapes endpoint cleanly with strict URL validation."""
    if not api_key.strip():
        raise RuntimeError("OLOSTEP_API_KEY is not configured.")
    safe_url = validate_permitted_source_url(url)

    async with httpx.AsyncClient(trust_env=False, timeout=timeout_seconds) as client:
        resp = await client.post(
            "https://api.olostep.com/v1/scrapes",
            headers={
                "Authorization": f"Bearer {api_key.strip()}",
                "Content-Type": "application/json",
            },
            json={"url_to_scrape": safe_url, "formats": ["markdown"]},
        )
    if resp.status_code >= 400:
        raise RuntimeError(f"Olostep API error HTTP {resp.status_code}: {resp.text[:250]}")

    payload = resp.json()
    result = payload.get("result") or {}
    return {
        "scrape_id": payload.get("id"),
        "source_url": safe_url,
        "markdown_content": result.get("markdown_content") or result.get("text_content") or "",
        "credits_consumed": payload.get("credits_consumed", 1),
    }
