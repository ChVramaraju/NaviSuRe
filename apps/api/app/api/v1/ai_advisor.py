"""Unified LangGraph Supervisor AI Advisor & Isolated PolicyLens Q&A Endpoints."""

from __future__ import annotations

import json
import secrets
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from agents.supervisor import advisor_supervisor_graph
from app.core.config import Settings, get_settings
from app.core.deps import get_current_principal, get_rls_session
from app.core.security import AuthenticatedPrincipal
from app.services.ml_worker_client import classify_intent_via_worker

router = APIRouter(prefix="/ai", tags=["ai-advisor"])


class AdvisorTurnRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: str = Field(..., min_length=2, max_length=2000)
    locale: Literal["en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"] = "en"
    scope: Literal["customer_advisor", "policylens"] = "customer_advisor"
    policy_document_id: str | None = None
    conversation_id: str | None = None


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
            detail="Active 'ai_advisory' consent is required for AI advisory assistance.",
        )

    policy_chunks: list[tuple[str, int | None, str | None]] = []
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
                detail="Active 'policy_document_intelligence' consent is required for PolicyLens AI.",
            )
        doc_meta = (
            (
                await db.execute(
                    text(
                        "SELECT id FROM public.policy_documents WHERE id = CAST(:did AS uuid)"
                    ),
                    {"did": payload.policy_document_id},
                )
            )
            .mappings()
            .first()
        )
        if not doc_meta:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Policy document not found or not accessible under your account.",
            )
        doc_rows = (
            (
                await db.execute(
                    text(
                        "SELECT chunk_text, page_number, section_ref FROM public.evidence_chunks WHERE document_id = CAST(:did AS uuid) ORDER BY chunk_index"
                    ),
                    {"did": payload.policy_document_id},
                )
            )
            .mappings()
            .all()
        )
        policy_chunks = [(r["chunk_text"], r["page_number"], r["section_ref"]) for r in doc_rows]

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

    product_rows = (
        (
            await db.execute(
                text(
                    """
                    SELECT p.product_code, p.product_name, ins.display_name AS insurer_name,
                           p.category::text AS category, p.data_origin::text AS data_origin,
                           pv.min_entry_age, pv.max_entry_age, pv.max_sum_assured_inr
                    FROM public.insurance_products p
                    JOIN public.insurers ins ON ins.id = p.insurer_id
                    JOIN public.product_versions pv ON pv.product_id = p.id AND pv.is_current = true
                    ORDER BY p.is_synthetic_fixture DESC, p.product_name ASC
                    LIMIT 6
                    """
                )
            )
        )
        .mappings()
        .all()
    )
    eligible_products_summary = [
        f"{r['product_name']} ({r['insurer_name']}, {r['category']}, origin={r['data_origin']}, "
        f"age {r['min_entry_age']}-{r['max_entry_age']}, max cover INR {r['max_sum_assured_inr']})"
        for r in product_rows
    ] or None

    persona = "policylens_ai" if payload.scope == "policylens" else "unified_advisor"
    conv_id = payload.conversation_id
    conversation_history: list[tuple[str, str]] = []
    if conv_id:
        existing_conv = (
            await db.execute(
                text("SELECT id FROM public.ai_conversations WHERE id = CAST(:cid AS uuid)"),
                {"cid": conv_id},
            )
        ).first()
        if not existing_conv:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found or not accessible.",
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
                        "loc": payload.locale,
                        "title": payload.message[:80],
                    },
                )
            )
            .mappings()
            .one()
        )
        conv_id = str(conv_row["id"])

    ml_intent = await classify_intent_via_worker(settings.ml_worker_url, payload.message)
    raw_conf = ml_intent.get("confidence", 0.0) if isinstance(ml_intent, dict) else 0.0
    ml_conf = float(raw_conf) if isinstance(raw_conf, int | float | str) else 0.0
    graph_state = advisor_supervisor_graph.invoke(
        {
            "user_message": payload.message,
            "locale": payload.locale,
            "scope": payload.scope,
            "policy_document_id": payload.policy_document_id,
            "policy_chunks": policy_chunks,
            "financial_summary": fin_summary,
            "eligible_products_summary": eligible_products_summary,
            "conversation_history": conversation_history,
            "ml_intent_hint": str(ml_intent["intent"]) if ml_intent else None,
            "ml_intent_confidence": ml_conf,
            "gemini_api_key": settings.gemini_api_key,
            "gemini_model": settings.gemini_model,
        }
    )

    await db.execute(
        text(
            "INSERT INTO public.ai_messages (conversation_id, role, input_mode, content) VALUES (CAST(:cid AS uuid), 'user', 'text', :txt)"
        ),
        {
            "cid": conv_id,
            "txt": payload.message,
        },
    )
    await db.execute(
        text(
            "INSERT INTO public.ai_messages (conversation_id, role, input_mode, content) VALUES (CAST(:cid AS uuid), 'assistant', 'text', :txt)"
        ),
        {
            "cid": conv_id,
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
        "selected_specialist": graph_state["selected_specialist"],
        "tool_name": graph_state["tool_name"],
        "provider_used": graph_state["provider_used"],
        "requires_human_review": bool(graph_state.get("requires_human_review", False)),
        "assistant_reply": graph_state["assistant_reply"],
        "ml_intent": ml_intent,
    }
