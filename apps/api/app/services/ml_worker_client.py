"""Bounded HTTP client to NaviSuRe Local ML Worker (`apps/ml-worker`).

All ML calls are non-blocking enhancements with fail-fast connect timeouts:
- Never replaces deterministic financial arithmetic or hard suitability rules.
- Never relaxes PolicyLens citation/human-review requirements.
- Falls back cleanly to ``None`` when the worker is offline or unreachable (e.g., CI).
"""

from __future__ import annotations

import httpx

_ML_TIMEOUT = httpx.Timeout(timeout=5.0, connect=0.4)


async def classify_intent_via_worker(base_url: str, text: str) -> dict[str, object] | None:
    """Call fine-tuned IndicBERTv2 intent classifier on the local ML worker."""
    root = base_url.strip().rstrip("/")
    if not root or len(text.strip()) < 2:
        return None
    try:
        async with httpx.AsyncClient(trust_env=False, timeout=_ML_TIMEOUT) as client:
            resp = await client.post(f"{root}/v1/classify-intent", json={"text": text[:1000]})
            if resp.status_code == 200:
                data: dict[str, object] = resp.json()
                return data
    except Exception:  # noqa: BLE001
        return None
    return None


async def verify_claim_nli_via_worker(
    base_url: str, premise: str, claim: str
) -> dict[str, object] | None:
    """Call BART-large-MNLI NLI verification endpoint when evidence excerpts are available."""
    root = base_url.strip().rstrip("/")
    if not root or len(premise.strip()) < 5 or len(claim.strip()) < 5:
        return None
    try:
        async with httpx.AsyncClient(trust_env=False, timeout=_ML_TIMEOUT) as client:
            resp = await client.post(
                f"{root}/v1/verify-claim-nli",
                json={"premise": premise[:3000], "claim": claim[:1000]},
            )
            if resp.status_code == 200:
                data: dict[str, object] = resp.json()
                return data
    except Exception:  # noqa: BLE001
        return None
    return None


async def summarize_clause_via_worker(base_url: str, clause_text: str) -> dict[str, object] | None:
    """Call Flan-T5-base plain-language summarization helper on the local ML worker."""
    root = base_url.strip().rstrip("/")
    if not root or len(clause_text.strip()) < 10:
        return None
    try:
        async with httpx.AsyncClient(trust_env=False, timeout=_ML_TIMEOUT) as client:
            resp = await client.post(
                f"{root}/v1/summarize",
                json={"clause_text": clause_text[:3000]},
            )
            if resp.status_code == 200:
                data: dict[str, object] = resp.json()
                return data
    except Exception:  # noqa: BLE001
        return None
    return None
