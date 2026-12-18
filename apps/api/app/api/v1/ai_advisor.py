"""Unified LangGraph Supervisor AI Advisor & Isolated PolicyLens Q&A Endpoints."""

from __future__ import annotations

import json
import secrets
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from agents.supervisor import advisor_supervisor_graph
from app.core.config import Settings, get_settings
from app.core.deps import get_current_principal, get_rls_session, require_roles
from app.core.security import AuthenticatedPrincipal
from app.services.ml_worker_client import (
    classify_intent_via_worker,
    embed_texts_via_worker,
    rerank_passages_via_worker,
)
from app.services.multilingual_voice_intel import (
    extract_onboarding_turn_structured,
    get_localized_message,
    resolve_conversation_language,
    synthesize_isolated_advisor_reply,
)
from navisure_docintel import select_relevant_chunks_for_question

router = APIRouter(prefix="/ai", tags=["ai-advisor"])


class AdvisorTurnRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: str = Field(..., min_length=2, max_length=2000)
    locale: Literal["en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"] = "en"
    input_mode: Literal["text", "voice"] = "text"
    auto_detect_language: bool = True
    detected_speech_locale: str | None = Field(default=None, max_length=16)
    stt_confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    scope: Literal["customer_advisor", "policylens"] = "customer_advisor"
    policy_document_id: str | None = None
    secondary_policy_document_id: str | None = None
    conversation_id: str | None = None


class OnboardingExtractTurnRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    transcript: str = Field(..., min_length=2, max_length=2000)
    locale: Literal["en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"] = "en"
    input_mode: Literal["text", "voice"] = "voice"
    auto_detect_language: bool = True
    detected_speech_locale: str | None = Field(default=None, max_length=16)
    stt_confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    active_category: Literal["personal", "family", "responsibilities", "protection"] = "personal"
    existing_record: dict[str, Any] = Field(default_factory=dict)


class AdvisorPortalTurnRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prompt: str = Field(..., min_length=2, max_length=1500)
    locale: Literal["en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"] = "en"
    input_mode: Literal["text", "voice"] = "text"
    auto_detect_language: bool = True
    detected_speech_locale: str | None = Field(default=None, max_length=16)
    stt_confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    appointment_id: str | None = None


@router.post("/advisor/turn")
async def advisor_conversation_turn(
    payload: AdvisorTurnRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Execute Supervisor-routed AI advisor turn with consent, doc isolation, checkpoint & tool audit."""
    has_ai_consent = (
        await db.execute(
            text(
                "SELECT public.navisure_has_consent(CAST(:uid AS uuid), 'ai_advisory'::public.consent_purpose);"
            ),
            {"uid": str(principal.user_id)},
        )
    ).scalar_one()
    if not has_ai_consent:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=get_localized_message("consent_ai_advisory_required", payload.locale),
        )

    conv_id = payload.conversation_id
    prev_conv_locale: str | None = None
    conversation_history: list[tuple[str, str]] = []
    if conv_id:
        existing_conv = (
            await db.execute(
                text(
                    """
                    SELECT id, persona, policy_document_id::text AS policy_document_id, locale::text AS locale
                    FROM public.ai_conversations
                    WHERE id = CAST(:cid AS uuid)
                    """
                ),
                {"cid": conv_id},
            )
        ).mappings().first()
        if not existing_conv:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found or not accessible.",
            )
        if payload.scope == "policylens":
            if (
                existing_conv.get("persona") != "policylens_ai"
                or str(existing_conv.get("policy_document_id") or "")
                != str(payload.policy_document_id or "")
            ):
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Conversation does not belong to the active PolicyLens document.",
                )
        elif existing_conv.get("policy_document_id") is not None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="PolicyLens conversation cannot be reused in customer advisor scope.",
            )
        prev_conv_locale = str(existing_conv["locale"]) if existing_conv.get("locale") else None

    lang_res = resolve_conversation_language(
        user_message=payload.message,
        ui_locale=payload.locale,
        conversation_locale=prev_conv_locale,
        detected_speech_locale=payload.detected_speech_locale,
        stt_confidence=payload.stt_confidence,
        input_mode=payload.input_mode,
        auto_detect_language=payload.auto_detect_language,
    )
    effective_locale = lang_res.resolved_locale
    language_switched = lang_res.language_switched

    policy_chunks: list[
        tuple[str, int | None, str | None] | tuple[str, int | None, str | None, str | None]
    ] = []
    retrieval_method = "none"
    primary_extraction_status: str | None = None
    if payload.scope == "policylens":
        if not payload.policy_document_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="policy_document_id is strictly required when scope is 'policylens'.",
            )
        has_pl_consent = (
            await db.execute(
                text(
                    "SELECT public.navisure_has_consent(CAST(:uid AS uuid), 'policy_document_intelligence'::public.consent_purpose);"
                ),
                {"uid": str(principal.user_id)},
            )
        ).scalar_one()
        if not has_pl_consent:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=get_localized_message("consent_policylens_required", effective_locale),
            )
        doc_ids_to_check = [payload.policy_document_id]
        if payload.secondary_policy_document_id and payload.secondary_policy_document_id != payload.policy_document_id:
            doc_ids_to_check.append(payload.secondary_policy_document_id)
        doc_names_by_id: dict[str, str] = {}
        for idx_d, did in enumerate(doc_ids_to_check):
            try:
                doc_meta = (
                    await db.execute(
                        text(
                            "SELECT id, file_name, extraction_status::text AS extraction_status "
                            "FROM public.policy_documents WHERE id = CAST(:did AS uuid)"
                        ),
                        {"did": did},
                    )
                ).mappings().first()
            except Exception as exc:  # noqa: BLE001
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Invalid policy document identifier format.",
                ) from exc
            if not doc_meta:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Policy document not found or not accessible under your account.",
                )
            doc_names_by_id[did] = str(doc_meta["file_name"])
            if idx_d == 0:
                primary_extraction_status = str(doc_meta["extraction_status"])

        did2 = doc_ids_to_check[1] if len(doc_ids_to_check) > 1 else None
        has_pgvec = bool(
            (await db.execute(text("SELECT public.navisure_has_pgvector()"))).scalar_one()
        )
        qvec_literal: str | None = None
        if has_pgvec and settings.effective_ml_worker_url:
            embed_res = await embed_texts_via_worker(
                settings.effective_ml_worker_url,
                [payload.message],
                hf_token=settings.effective_ml_worker_auth_token,
                mode=settings.ml_worker_mode,
            )
            embs = embed_res.get("embeddings") if isinstance(embed_res, dict) else None
            if isinstance(embs, list) and embs and isinstance(embs[0], list) and len(embs[0]) == 384:
                qvec_literal = "[" + ",".join(f"{float(v):.6f}" for v in embs[0]) + "]"

        per_doc_limit = 10 if did2 is not None else 16
        tagged_candidates: list[tuple[str, int | None, str | None, str | None]] = []
        used_vector = False
        used_lexical = False

        for cur_did in doc_ids_to_check:
            cur_name = doc_names_by_id.get(cur_did)
            vec_rows: list[Any] = []
            if qvec_literal is not None:
                raw_vec_rows = (
                    (
                        await db.execute(
                            text(
                                """
                                SELECT chunk_text, page_number, section_ref,
                                       (embedding IS NOT NULL) AS has_emb
                                FROM public.evidence_chunks
                                WHERE document_id = CAST(:did AS uuid)
                                ORDER BY
                                  CASE
                                    WHEN embedding IS NOT NULL THEN (embedding <=> CAST(:qvec AS vector(384)))
                                    ELSE 2.0
                                  END ASC,
                                  chunk_index ASC
                                LIMIT :lim
                                """
                            ),
                            {"did": cur_did, "qvec": qvec_literal, "lim": per_doc_limit},
                        )
                    )
                    .mappings()
                    .all()
                )
                if raw_vec_rows and any(bool(r["has_emb"]) for r in raw_vec_rows):
                    vec_rows = list(raw_vec_rows)
                    used_vector = True

            if vec_rows:
                for r in vec_rows:
                    tagged_candidates.append(
                        (str(r["chunk_text"]), r["page_number"], r["section_ref"], cur_name)
                    )
            else:
                all_doc_rows = (
                    (
                        await db.execute(
                            text(
                                """
                                SELECT chunk_text, page_number, section_ref
                                FROM public.evidence_chunks
                                WHERE document_id = CAST(:did AS uuid)
                                ORDER BY chunk_index ASC
                                LIMIT 400
                                """
                            ),
                            {"did": cur_did},
                        )
                    )
                    .mappings()
                    .all()
                )
                if all_doc_rows:
                    used_lexical = True
                    doc_tagged = [
                        (str(r["chunk_text"]), r["page_number"], r["section_ref"], cur_name)
                        for r in all_doc_rows
                    ]
                    lex_outcome = select_relevant_chunks_for_question(
                        payload.message,
                        doc_tagged,
                        top_k=per_doc_limit,
                        preserve_input_rank=False,
                    )
                    for m in lex_outcome.selected_chunks:
                        tagged_candidates.append(
                            (m.chunk_text, m.page_number, m.section_ref, m.doc_label)
                        )

        if used_vector and used_lexical:
            retrieval_method = "hybrid_pgvector_and_lexical"
        elif used_vector:
            retrieval_method = "pgvector_cosine"
        elif tagged_candidates:
            retrieval_method = "lexical_full_doc_fallback"
        else:
            retrieval_method = "empty_document"

        if settings.effective_ml_worker_url and len(tagged_candidates) >= 2:
            rerank_res = await rerank_passages_via_worker(
                settings.effective_ml_worker_url,
                payload.message,
                [c[0] for c in tagged_candidates],
                hf_token=settings.effective_ml_worker_auth_token,
                mode=settings.ml_worker_mode,
            )
            ranked_items = rerank_res.get("ranked") if isinstance(rerank_res, dict) else None
            if isinstance(ranked_items, list) and ranked_items:
                reranked_idx = [
                    int(item["index"])
                    for item in ranked_items
                    if isinstance(item, dict)
                    and isinstance(item.get("index"), int)
                    and 0 <= int(item["index"]) < len(tagged_candidates)
                ]
                seen_r = set(reranked_idx)
                ordered_indices = reranked_idx + [
                    i for i in range(len(tagged_candidates)) if i not in seen_r
                ]
                tagged_candidates = [tagged_candidates[i] for i in ordered_indices]
                retrieval_method = f"{retrieval_method}+bge_rerank"

        policy_chunks = [
            (
                txt,
                pg,
                f"{d_name} · {sref}" if (did2 is not None and d_name and sref) else (sref or d_name),
                d_name,
            )
            for txt, pg, sref, d_name in tagged_candidates
        ]

    latest_calc = (
        (
            await db.execute(
                text(
                    """
                SELECT net_required_cover_inr, protection_gap_inr, engine_version
                FROM public.financial_calculation_runs
                ORDER BY created_at DESC LIMIT 1
                """
                )
            )
        )
        .mappings()
        .first()
    )
    fin_summary = (
        f"Latest deterministic run ({latest_calc['engine_version']}): "
        f"net_required_cover={latest_calc['net_required_cover_inr']} INR, "
        f"protection_gap={latest_calc['protection_gap_inr']} INR."
        if latest_calc
        else None
    )

    cust_age_row = (
        (
            await db.execute(
                text(
                    "SELECT age_years FROM public.customer_profiles WHERE user_id = CAST(:uid AS uuid) LIMIT 1"
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    cust_age = int(cust_age_row["age_years"]) if (cust_age_row and cust_age_row["age_years"] is not None) else None
    product_rows = (
        (
            await db.execute(
                text(
                    """
                    SELECT p.product_code, p.product_name, ins.display_name AS insurer_name,
                           p.category::text AS category, p.data_origin::text AS data_origin,
                           pv.min_entry_age, pv.max_entry_age, pv.max_sum_assured_inr,
                           pv.min_tenure_years, pv.max_tenure_years,
                           pv.death_benefit_summary, pv.grace_period_summary,
                           pv.surrender_provisions, pv.key_exclusions
                    FROM public.insurance_products p
                    JOIN public.insurers ins ON ins.id = p.insurer_id
                    JOIN public.product_versions pv ON pv.product_id = p.id AND pv.is_current = true
                    WHERE pv.review_status = 'verified'
                      AND (
                        :allow_synth = true
                        OR (p.is_synthetic_fixture = false AND p.publication_state = 'published_live')
                      )
                      AND (
                        CAST(:cage AS integer) IS NULL
                        OR (
                          (pv.min_entry_age IS NULL OR pv.min_entry_age <= CAST(:cage AS integer))
                          AND (pv.max_entry_age IS NULL OR pv.max_entry_age >= CAST(:cage AS integer))
                        )
                      )
                    ORDER BY p.is_synthetic_fixture ASC, p.product_name ASC
                    LIMIT 8
                    """
                ),
                {"allow_synth": not settings.is_non_dev_env, "cage": cust_age},
            )
        )
        .mappings()
        .all()
    )
    eligible_products_summary = [
        (
            f"{r['product_name']} ({r['insurer_name']}, {r['category']}, origin={r['data_origin']}, "
            f"age {r['min_entry_age']}-{r['max_entry_age']}, tenure {r['min_tenure_years']}-{r['max_tenure_years']} yrs, "
            f"max cover INR {r['max_sum_assured_inr']}). "
            + (f"Death benefit: {r['death_benefit_summary']}. " if r.get("death_benefit_summary") else "")
            + (f"Grace period: {r['grace_period_summary']}. " if r.get("grace_period_summary") else "")
            + (f"Surrender: {r['surrender_provisions']}. " if r.get("surrender_provisions") else "")
            + (
                f"Exclusions: {', '.join(list(r['key_exclusions'])[:3])}."
                if r.get("key_exclusions")
                else ""
            )
        ).strip()
        for r in product_rows
    ] or None

    persona = "policylens_ai" if payload.scope == "policylens" else "unified_advisor"
    if conv_id:
        if prev_conv_locale != effective_locale:
            await db.execute(
                text(
                    "UPDATE public.ai_conversations SET locale = CAST(:loc AS public.supported_locale) WHERE id = CAST(:cid AS uuid)"
                ),
                {"loc": effective_locale, "cid": conv_id},
            )
        hist_rows = (
            (
                await db.execute(
                    text(
                        """
                        SELECT role, content
                        FROM public.ai_messages
                        WHERE conversation_id = CAST(:cid AS uuid)
                        ORDER BY created_at DESC
                        LIMIT 6
                        """
                    ),
                    {"cid": conv_id},
                )
            )
            .mappings()
            .all()
        )
        conversation_history = [(str(r["role"]), str(r["content"])) for r in reversed(hist_rows)]
    else:
        conv_row = (
            (
                await db.execute(
                    text(
                        """
                    INSERT INTO public.ai_conversations (
                      owner_user_id, persona, policy_document_id, locale, title
                    )
                    VALUES (
                      :uid, :persona, CAST(:doc_id AS uuid), CAST(:loc AS public.supported_locale), :title
                    )
                    RETURNING id
                    """
                    ),
                    {
                        "uid": str(principal.user_id),
                        "persona": persona,
                        "doc_id": payload.policy_document_id
                        if payload.scope == "policylens"
                        else None,
                        "loc": effective_locale,
                        "title": payload.message[:80],
                    },
                )
            )
            .mappings()
            .one()
        )
        conv_id = str(conv_row["id"])

    if lang_res.needs_clarification and lang_res.clarification_message:
        ckpt_id = f"ckpt-{secrets.token_hex(6)}"
        await db.execute(
            text(
                "INSERT INTO public.ai_messages (conversation_id, role, input_mode, content) VALUES (CAST(:cid AS uuid), 'user', :imode, :txt)"
            ),
            {"cid": conv_id, "imode": payload.input_mode, "txt": payload.message},
        )
        await db.execute(
            text(
                "INSERT INTO public.ai_messages (conversation_id, role, input_mode, content) VALUES (CAST(:cid AS uuid), 'assistant', :imode, :txt)"
            ),
            {"cid": conv_id, "imode": payload.input_mode, "txt": lang_res.clarification_message},
        )
        return {
            "conversation_id": conv_id,
            "checkpoint_id": ckpt_id,
            "scope": payload.scope,
            "locale": effective_locale,
            "response_locale": effective_locale,
            "language_switched": language_switched,
            "language_resolution_level": lang_res.resolution_level,
            "language_resolution_reason": lang_res.reason,
            "needs_clarification": True,
            "input_mode": payload.input_mode,
            "selected_specialist": "language_clarifier",
            "tool_name": "clarify_spoken_language",
            "provider_used": "multilingual_language_resolver",
            "requires_human_review": False,
            "assistant_reply": lang_res.clarification_message,
            "ml_intent": None,
            "retrieval_method": retrieval_method,
            "retrieved_chunk_count": len(policy_chunks),
        }

    ml_intent = await classify_intent_via_worker(
        settings.effective_ml_worker_url,
        payload.message,
        hf_token=settings.effective_ml_worker_auth_token,
        mode=settings.ml_worker_mode,
    )
    raw_conf = ml_intent.get("confidence", 0.0) if isinstance(ml_intent, dict) else 0.0
    ml_conf = float(raw_conf) if isinstance(raw_conf, int | float | str) else 0.0
    graph_state = advisor_supervisor_graph.invoke(
        {
            "user_message": payload.message,
            "locale": effective_locale,
            "scope": payload.scope,
            "policy_document_id": payload.policy_document_id,
            "policy_chunks": policy_chunks,
            "retrieval_method": retrieval_method,
            "doc_extraction_status": primary_extraction_status,
            "financial_summary": fin_summary,
            "eligible_products_summary": eligible_products_summary,
            "conversation_history": conversation_history,
            "ml_intent_hint": str(ml_intent["intent"]) if ml_intent else None,
            "ml_intent_confidence": ml_conf,
        },
        config={
            "configurable": {
                "gemini_api_key": settings.gemini_api_key,
                "gemini_model": settings.gemini_model,
            }
        },
    )

    await db.execute(
        text(
            "INSERT INTO public.ai_messages (conversation_id, role, input_mode, content) VALUES (CAST(:cid AS uuid), 'user', :imode, :txt)"
        ),
        {
            "cid": conv_id,
            "imode": payload.input_mode,
            "txt": payload.message,
        },
    )
    await db.execute(
        text(
            "INSERT INTO public.ai_messages (conversation_id, role, input_mode, content) VALUES (CAST(:cid AS uuid), 'assistant', :imode, :txt)"
        ),
        {
            "cid": conv_id,
            "imode": payload.input_mode,
            "txt": graph_state["assistant_reply"],
        },
    )
    ckpt_id = f"ckpt-{secrets.token_hex(6)}"
    await db.execute(
        text(
            """
            INSERT INTO public.ai_checkpoints (thread_id, checkpoint_id, owner_user_id, checkpoint_payload)
            VALUES (:cid, :ckid, :uid, CAST(:sjson AS jsonb))
            """
        ),
        {
            "cid": conv_id,
            "uid": str(principal.user_id),
            "ckid": ckpt_id,
            "sjson": json.dumps(
                {
                    "specialist": graph_state["selected_specialist"],
                    "tool_name": graph_state["tool_name"],
                    "requires_human_review": bool(graph_state.get("requires_human_review", False)),
                }
            ),
        },
    )
    await db.execute(
        text(
            """
            INSERT INTO public.ai_tool_execution_records (
              conversation_id, owner_user_id, tool_name, status, model_id, metadata
            )
            VALUES (CAST(:cid AS uuid), :uid, :tname, :ostat, :mid, CAST(:sjson AS jsonb))
            """
        ),
        {
            "cid": conv_id,
            "uid": str(principal.user_id),
            "tname": graph_state["tool_name"],
            "ostat": "rejected" if graph_state.get("blocked_injection") else "succeeded",
            "mid": graph_state["provider_used"],
            "sjson": json.dumps(
                {
                    "specialist": graph_state["selected_specialist"],
                    "ml_intent": ml_intent,
                }
            ),
        },
    )

    return {
        "conversation_id": conv_id,
        "checkpoint_id": ckpt_id,
        "scope": payload.scope,
        "locale": effective_locale,
        "response_locale": effective_locale,
        "language_switched": language_switched,
        "language_resolution_level": lang_res.resolution_level,
        "language_resolution_reason": lang_res.reason,
        "needs_clarification": False,
        "input_mode": payload.input_mode,
        "selected_specialist": graph_state["selected_specialist"],
        "tool_name": graph_state["tool_name"],
        "provider_used": graph_state["provider_used"],
        "requires_human_review": bool(graph_state.get("requires_human_review", False)),
        "assistant_reply": graph_state["assistant_reply"],
        "ml_intent": ml_intent,
        "retrieval_method": retrieval_method,
        "retrieval_degraded": retrieval_method in {"lexical_full_doc_fallback", "empty_document"},
        "retrieved_chunk_count": len(policy_chunks),
    }


@router.post("/onboarding/extract-turn")
async def onboarding_extract_turn(
    payload: OnboardingExtractTurnRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Extract structured onboarding candidates in 9 languages requiring explicit user confirmation."""
    has_ai_consent = (
        await db.execute(
            text(
                "SELECT public.navisure_has_consent(CAST(:uid AS uuid), 'ai_advisory'::public.consent_purpose);"
            ),
            {"uid": str(principal.user_id)},
        )
    ).scalar_one()
    if not has_ai_consent:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=get_localized_message("consent_ai_advisory_required", payload.locale),
        )

    lang_res = resolve_conversation_language(
        user_message=payload.transcript,
        ui_locale=payload.locale,
        detected_speech_locale=payload.detected_speech_locale,
        stt_confidence=payload.stt_confidence,
        input_mode=payload.input_mode,
        auto_detect_language=payload.auto_detect_language,
    )
    out = extract_onboarding_turn_structured(
        transcript=payload.transcript,
        locale=lang_res.resolved_locale,
        active_category=payload.active_category,
        existing_record=payload.existing_record,
        gemini_api_key=settings.gemini_api_key,
        gemini_model=settings.gemini_model,
    )
    out["response_locale"] = lang_res.resolved_locale
    out["language_switched"] = lang_res.language_switched
    return out


@router.post("/advisor-portal/turn")
async def advisor_portal_scoped_turn(
    payload: AdvisorPortalTurnRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(require_roles("advisor", "admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Advisor consultation prep turn strictly isolated to consented appointment briefs."""
    adv_row = (
        (
            await db.execute(
                text("SELECT id, full_name FROM public.advisors WHERE user_id = :uid LIMIT 1"),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    if adv_row is None and principal.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Advisor profile not linked to authenticated account.",
        )

    scoped_brief: dict[str, object] = {
        "appointment_id": None,
        "customer_display_name": "General Advisory Practice",
        "topic": "Consultation Preparation Guidelines",
        "shared_financial_gap_summary": None,
        "shared_horizon_and_dependents": None,
        "shared_shortlisted_plans": None,
    }
    if payload.appointment_id:
        if adv_row is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the assigned advisor may access appointment-scoped customer briefs.",
            )
        appt = (
            (
                await db.execute(
                    text(
                        """
                        SELECT a.id, a.appointment_code, a.topic, a.share_financial_gap_summary,
                               a.share_horizon_and_dependents, a.share_shortlisted_plans,
                               a.customer_notes, COALESCE(u.full_name, 'Client') AS customer_name,
                               public.navisure_has_consent(a.customer_user_id, 'insurance_suitability_matching'::public.consent_purpose) AS has_sharing_consent
                        FROM public.appointments a
                        LEFT JOIN public.users u ON u.id = a.customer_user_id
                        WHERE (a.id::text = :apid OR a.appointment_code = :apid)
                          AND a.advisor_id = CAST(:aid AS uuid)
                        LIMIT 1
                        """
                    ),
                    {"apid": payload.appointment_id, "aid": str(adv_row["id"])},
                )
            )
            .mappings()
            .first()
        )
        if appt is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Assigned appointment not found or not accessible to this advisor.",
            )
        active_share = bool(appt["has_sharing_consent"])
        # Never expose unconsented fields, revoked-consent notes, or private AI/PolicyLens records
        scoped_brief = {
            "appointment_id": str(appt["id"]),
            "customer_display_name": str(appt["customer_name"]).split(" ")[0] + ".",
            "topic": str(appt["topic"]),
            "shared_financial_gap_summary": (
                "Customer authorized sharing deterministic financial gap notes for this slot."
                if (active_share and appt["share_financial_gap_summary"])
                else None
            ),
            "shared_horizon_and_dependents": (
                f"Horizon/dependents sharing authorized. Notes: {str(appt['customer_notes'] or '')[:140]}"
                if (active_share and appt["share_horizon_and_dependents"])
                else None
            ),
            "shared_shortlisted_plans": (
                "Customer authorized sharing shortlisted product selection."
                if (active_share and appt["share_shortlisted_plans"])
                else None
            ),
        }

    lang_res = resolve_conversation_language(
        user_message=payload.prompt,
        ui_locale=payload.locale,
        detected_speech_locale=payload.detected_speech_locale,
        stt_confidence=payload.stt_confidence,
        input_mode=payload.input_mode,
        auto_detect_language=payload.auto_detect_language,
    )
    reply, provider_used = synthesize_isolated_advisor_reply(
        prompt_text=payload.prompt,
        locale=lang_res.resolved_locale,
        scoped_brief=scoped_brief,
        gemini_api_key=settings.gemini_api_key,
        gemini_model=settings.gemini_model,
    )
    return {
        "scoped_appointment_id": scoped_brief["appointment_id"],
        "locale": lang_res.resolved_locale,
        "response_locale": lang_res.resolved_locale,
        "language_switched": lang_res.language_switched,
        "input_mode": payload.input_mode,
        "provider_used": provider_used,
        "isolation_verified": True,
        "assistant_reply": reply,
    }
