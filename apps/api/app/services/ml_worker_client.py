"""Bounded HTTP client to NaviSuRe Local ML Worker (`apps/ml-worker`).

All ML calls are non-blocking enhancements with fail-fast connect timeouts:
- Never replaces deterministic financial arithmetic or hard suitability rules.
- Never relaxes PolicyLens citation/human-review requirements.
- Falls back cleanly to ``None`` when the worker is offline or unreachable (e.g., CI).
"""

from __future__ import annotations

from typing import Any

import httpx

_ML_TIMEOUT = httpx.Timeout(timeout=65.0, connect=1.0)


async def _post_worker_json(base_url: str, path: str, payload: dict[str, object]) -> dict[str, object] | None:
    """Shared fail-fast POST helper to the local ML inference worker."""
    root = base_url.strip().rstrip("/")
    if not root:
        return None
    try:
        async with httpx.AsyncClient(trust_env=False, timeout=_ML_TIMEOUT) as client:
            resp = await client.post(f"{root}{path}", json=payload)
            if resp.status_code == 200:
                data: dict[str, object] = resp.json()
                return data
    except Exception:  # noqa: BLE001
        return None
    return None


async def classify_intent_via_worker(base_url: str, text: str) -> dict[str, object] | None:
    """Call fine-tuned IndicBERTv2 intent classifier on the ML inference worker."""
    if len(text.strip()) < 2:
        return None
    return await _post_worker_json(base_url, "/v1/classify-intent", {"text": text[:1000]})


async def verify_claim_nli_via_worker(
    base_url: str, premise: str, claim: str
) -> dict[str, object] | None:
    """Call BART-large-MNLI NLI verification endpoint when evidence excerpts are available."""
    if len(premise.strip()) < 5 or len(claim.strip()) < 5:
        return None
    return await _post_worker_json(
        base_url,
        "/v1/verify-claim-nli",
        {"premise": premise[:3000], "claim": claim[:1000]},
    )


async def summarize_clause_via_worker(base_url: str, clause_text: str) -> dict[str, object] | None:
    """Call Flan-T5-base plain-language summarization helper on the ML inference worker."""
    if len(clause_text.strip()) < 10:
        return None
    return await _post_worker_json(
        base_url,
        "/v1/summarize",
        {"clause_text": clause_text[:3000]},
    )


async def rerank_passages_via_worker(
    base_url: str, query: str, passages: list[str]
) -> dict[str, object] | None:
    """Call BAAI/bge-reranker-base post-filter ranking ONLY on hard-filter-approved items."""
    if len(query.strip()) < 2 or not passages:
        return None
    return await _post_worker_json(
        base_url,
        "/v1/rerank",
        {"query": query[:1000], "passages": [p[:1500] for p in passages[:32]]},
    )


async def embed_texts_via_worker(base_url: str, texts: list[str]) -> dict[str, object] | None:
    """Call fine-tuned MiniLM 384-d semantic embedding endpoint for pgvector storage/retrieval."""
    clean_texts = [t[:1500] for t in texts[:64] if t and t.strip()]
    if not clean_texts:
        return None
    return await _post_worker_json(base_url, "/v1/embed", {"texts": clean_texts})


async def extract_layout_qa_via_worker(
    base_url: str,
    words: list[str],
    boxes: list[list[int]],
    questions: list[str],
) -> dict[str, object] | None:
    """Call MIT-licensed `impira/layoutlm-document-qa` for 2D bounding-box field extraction."""
    if not words or len(words) != len(boxes) or not questions:
        return None
    return await _post_worker_json(
        base_url,
        "/v1/layout-parse",
        {
            "words": [w[:80] for w in words[:384]],
            "boxes": boxes[:384],
            "questions": [q[:240] for q in questions[:8]],
        },
    )


async def enhance_parsed_policy_sections_via_worker(
    base_url: str,
    mime_type: str,
    raw_bytes: bytes,
    sections: list[object],
) -> tuple[dict[int, str], dict[str, object] | None]:
    """Run LayoutLM-QA + Flan-T5 plain-language enrichment without altering verbatim wording."""
    summaries_by_idx: dict[int, str] = {}
    layout_qa_res: dict[str, object] | None = None
    if not base_url.strip() or not sections:
        return summaries_by_idx, layout_qa_res

    layout_note = ""
    if mime_type == "application/pdf":
        from navisure_docintel import extract_pdf_layout_words_boxes

        words, boxes = extract_pdf_layout_words_boxes(raw_bytes)
        if words and boxes:
            layout_qa_res = await extract_layout_qa_via_worker(
                base_url,
                words,
                boxes,
                [
                    "What is the grace period?",
                    "What is the waiting period?",
                    "What is the sum assured?",
                ],
            )
            raw_answers = layout_qa_res.get("answers") if isinstance(layout_qa_res, dict) else None
            answers: list[Any] = raw_answers if isinstance(raw_answers, list) else []
            extracted_bits = [
                f"{item.get('question')} -> {item.get('answer')}"
                for item in answers
                if isinstance(item, dict)
                and str(item.get("answer") or "").strip()
                and float(item.get("confidence") or 0.0) >= 0.45
            ]
            if extracted_bits:
                layout_note = (
                    " [LayoutLM-QA (MIT, verify against PDF): "
                    + "; ".join(extracted_bits[:3])
                    + "]"
                )

    for idx, sec in enumerate(sections[:3]):
        s_idx = int(getattr(sec, "section_index", idx))
        verb = str(getattr(sec, "verbatim_wording", ""))
        base_sum = str(getattr(sec, "plain_language_summary", ""))
        flan = await summarize_clause_via_worker(base_url, verb)
        ml_sum = str(flan.get("summary") or "").strip() if isinstance(flan, dict) else ""
        updated = (
            f"[Flan-T5 Advisory Summary — policy wording governs] {ml_sum}"
            if ml_sum
            else base_sum
        )
        if idx == 0 and layout_note:
            updated = f"{updated}{layout_note}".strip()
        if updated != base_sum:
            summaries_by_idx[s_idx] = updated

    if not summaries_by_idx and layout_note:
        first_idx = int(getattr(sections[0], "section_index", 0))
        first_base = str(getattr(sections[0], "plain_language_summary", ""))
        summaries_by_idx[first_idx] = f"{first_base}{layout_note}".strip()

    return summaries_by_idx, layout_qa_res
