"""PolicyLens Document Upload, Extraction, Evidence Verification & Escalation Endpoints (`POL-001`, `POL-002`)."""

from __future__ import annotations

import json
import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import open_service_session
from app.core.deps import get_current_principal, get_rls_session
from app.core.security import AuthenticatedPrincipal
from app.services.ml_worker_client import (
    embed_texts_via_worker,
    enhance_parsed_policy_sections_via_worker,
    verify_claim_nli_via_worker,
)
from navisure_docintel import parse_policy_bytes, verify_claim_against_chunks

router = APIRouter(prefix="/policy-lens", tags=["policylens"])


class ClaimVerificationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    claim_text: str = Field(..., min_length=5, max_length=600)


async def _require_policylens_consent(db: AsyncSession, user_id: str) -> None:
    granted = (
        await db.execute(
            text(
                "SELECT public.navisure_has_consent(CAST(:uid AS uuid), 'policy_document_intelligence'::public.consent_purpose);"
            ),
            {"uid": user_id},
        )
    ).scalar_one()
    if not granted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Active 'policy_document_intelligence' consent is required to upload or analyze policy documents.",
        )


async def _read_upload_capped(file: UploadFile, max_bytes: int = 15 * 1024 * 1024) -> bytes:
    """Read an uploaded file in bounded chunks so oversized payloads cannot exhaust RAM."""
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=f"Document exceeds {max_bytes // (1024 * 1024)} MiB maximum limit.",
            )
        chunks.append(chunk)
    return b"".join(chunks)


@router.post("/documents", status_code=status.HTTP_201_CREATED)
async def upload_and_parse_policy_document(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
    file: Annotated[UploadFile, File()],
) -> dict[str, object]:
    """Validate PDF/DOCX magic bytes & 15 MiB limit, parse clauses with provenance, and persist under RLS."""
    await _require_policylens_consent(db, str(principal.user_id))
    raw_bytes = await _read_upload_capped(file)
    mime_type = file.content_type or "application/octet-stream"
    file_name = file.filename or "uploaded_policy.pdf"

    try:
        parsed = parse_policy_bytes(file_name, mime_type, raw_bytes)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc

    doc_code = f"doc-{secrets.token_hex(6)}"
    doc_row = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.policy_documents (
                  document_code, owner_user_id, file_name, mime_type, file_size_bytes,
                  checksum, publisher, source_url, document_version, parser_version,
                  extraction_status, conflicts_detected, missing_information, data_origin
                )
                VALUES (
                  :dcode, :uid, :fname, :mime, :fsize,
                  :cksum, 'Customer Uploaded Policy', 'urn:navisure:upload:' || :dcode,
                  'customer-upload-1.0', :pver,
                  CAST(:ext_status AS public.policylens_extraction_status),
                  :conflicts, :missing, 'live_verified'
                )
                RETURNING id, document_code, file_name, checksum, parser_version, extraction_status::text AS extraction_status, created_at
                """
                ),
                {
                    "dcode": doc_code,
                    "uid": str(principal.user_id),
                    "fname": parsed.file_name,
                    "mime": parsed.mime_type,
                    "fsize": parsed.file_size_bytes,
                    "cksum": parsed.checksum,
                    "pver": parsed.parser_version,
                    "ext_status": "completed" if (parsed.sections and not parsed.ocr_failed) else "requires_review",
                    "conflicts": parsed.conflicts_detected,
                    "missing": parsed.missing_information,
                },
            )
        )
        .mappings()
        .one()
    )
    doc_id = str(doc_row["id"])

    ml_summaries, layout_qa_res = await enhance_parsed_policy_sections_via_worker(
        settings.effective_ml_worker_url,
        parsed.mime_type,
        raw_bytes,
        list(parsed.sections),
        hf_token=settings.effective_ml_worker_auth_token,
        mode=settings.ml_worker_mode,
    )
    section_id_by_idx: dict[int, str] = {}
    for sec in parsed.sections:
        sec_summary = ml_summaries.get(sec.section_index, sec.plain_language_summary)
        sec_row = (
            (
                await db.execute(
                    text(
                        """
                    INSERT INTO public.policy_document_sections (
                      document_id, section_index, section_name, category,
                      verbatim_wording, plain_language_summary, page_number,
                      section_ref, parser_version, extraction_confidence, review_status
                    )
                    VALUES (
                      CAST(:did AS uuid), :sidx, :sname, :cat, :verb, :sum, :pg, :sref, :pver, :conf, :rstat
                    )
                    RETURNING id
                    """
                    ),
                    {
                        "did": doc_id,
                        "sidx": sec.section_index,
                        "sname": sec.section_name,
                        "cat": sec.category,
                        "verb": sec.verbatim_wording,
                        "sum": sec_summary,
                        "pg": sec.page_number,
                        "sref": sec.section_ref,
                        "pver": parsed.parser_version,
                        "conf": sec.extraction_confidence,
                        "rstat": "requires_human_review",
                    },
                )
            )
            .mappings()
            .one()
        )
        section_id_by_idx[sec.section_index] = str(sec_row["id"])

    embed_res = (
        await embed_texts_via_worker(
            settings.effective_ml_worker_url,
            [ch.chunk_text for ch in parsed.chunks],
            hf_token=settings.effective_ml_worker_auth_token,
            mode=settings.ml_worker_mode,
        )
        if parsed.chunks and settings.effective_ml_worker_url
        else None
    )
    embeddings = (
        embed_res.get("embeddings")
        if isinstance(embed_res, dict) and isinstance(embed_res.get("embeddings"), list)
        else None
    )
    has_pgvec = bool(
        (await db.execute(text("SELECT public.navisure_has_pgvector()"))).scalar_one()
    )
    for idx, ch in enumerate(parsed.chunks):
        vec_literal: str | None = None
        if has_pgvec and isinstance(embeddings, list) and idx < len(embeddings):
            emb_row = embeddings[idx]
            if isinstance(emb_row, list) and len(emb_row) == 384:
                vec_literal = "[" + ",".join(f"{float(v):.6f}" for v in emb_row) + "]"
        if vec_literal is not None:
            await db.execute(
                text(
                    """
                    INSERT INTO public.evidence_chunks (
                      document_id, section_id, chunk_index, chunk_text,
                      page_number, section_ref, checksum, embedding
                    )
                    VALUES (
                      CAST(:did AS uuid), CAST(:sid AS uuid), :cidx, :ctext,
                      :pg, :sref, :cksum, CAST(:emb AS vector(384))
                    )
                    """
                ),
                {
                    "did": doc_id,
                    "sid": section_id_by_idx[ch.section_index],
                    "cidx": ch.chunk_index,
                    "ctext": ch.chunk_text,
                    "pg": ch.page_number,
                    "sref": ch.section_ref,
                    "cksum": ch.checksum,
                    "emb": vec_literal,
                },
            )
        else:
            await db.execute(
                text(
                    """
                    INSERT INTO public.evidence_chunks (
                      document_id, section_id, chunk_index, chunk_text,
                      page_number, section_ref, checksum
                    )
                    VALUES (
                      CAST(:did AS uuid), CAST(:sid AS uuid), :cidx, :ctext,
                      :pg, :sref, :cksum
                    )
                    """
                ),
                {
                    "did": doc_id,
                    "sid": section_id_by_idx[ch.section_index],
                    "cidx": ch.chunk_index,
                    "ctext": ch.chunk_text,
                    "pg": ch.page_number,
                    "sref": ch.section_ref,
                    "cksum": ch.checksum,
                },
            )

    return {
        "document": dict(doc_row),
        "sections_count": len(parsed.sections),
        "chunks_count": len(parsed.chunks),
        "used_ocr": parsed.used_ocr,
        "ocr_failed": parsed.ocr_failed,
        "embeddings_populated": bool(embeddings),
        "layout_qa_used": bool(layout_qa_res),
        "flan_t5_summarized": bool(ml_summaries),
        "missing_information": parsed.missing_information,
    }


@router.delete("/documents/{doc_id}")
async def delete_my_policy_document(
    doc_id: str,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Delete an owner-uploaded policy document and cascading sections/chunks under RLS."""
    row = (
        (
            await db.execute(
                text(
                    "DELETE FROM public.policy_documents WHERE (id::text = :did OR document_code = :did) AND owner_user_id = :uid RETURNING id, document_code"
                ),
                {"did": doc_id, "uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Policy document not found"
        )
    return {"deleted": True, "document_code": row["document_code"]}


@router.get("/documents")
async def list_my_policy_documents(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> list[dict[str, object]]:
    await _require_policylens_consent(db, str(principal.user_id))
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT id, document_code, file_name, mime_type, file_size_bytes, checksum,
                       parser_version, extraction_status::text AS extraction_status,
                       missing_information, created_at
                FROM public.policy_documents
                WHERE owner_user_id = CAST(:uid AS uuid)
                ORDER BY created_at DESC
                """
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.post("/documents/{doc_id}/verify-claim", status_code=status.HTTP_201_CREATED)
async def verify_policy_claim(
    doc_id: str,
    payload: ClaimVerificationRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Verify claim strictly against extracted document chunks; escalate unresolved claims cleanly."""
    await _require_policylens_consent(db, str(principal.user_id))
    doc = (
        (
            await db.execute(
                text(
                    "SELECT id, file_name FROM public.policy_documents WHERE (id::text = :did OR document_code = :did) AND owner_user_id = CAST(:uid AS uuid)"
                ),
                {"did": doc_id, "uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Policy document not found"
        )

    chunk_rows = (
        (
            await db.execute(
                text(
                    "SELECT chunk_text, page_number, section_ref FROM public.evidence_chunks WHERE document_id = :did ORDER BY chunk_index"
                ),
                {"did": str(doc["id"])},
            )
        )
        .mappings()
        .all()
    )
    chunks = [(r["chunk_text"], r["page_number"], r["section_ref"]) for r in chunk_rows]
    outcome = verify_claim_against_chunks(payload.claim_text, chunks)

    premise_text = " | ".join(outcome.supporting_quotes or [c[0] for c in chunks[:2]])
    ml_nli = await verify_claim_nli_via_worker(
        settings.effective_ml_worker_url,
        premise_text,
        payload.claim_text,
        hf_token=settings.effective_ml_worker_auth_token,
        mode=settings.ml_worker_mode,
    )

    db_verdict = (
        outcome.verdict
        if outcome.verdict in ("supported", "contradicted")
        else "unknown_requires_review"
    )
    req_human_review = outcome.requires_human_review
    if isinstance(ml_nli, dict):
        raw_probs = ml_nli.get("probabilities")
        if isinstance(raw_probs, dict):
            contra_p = float(raw_probs.get("contradiction") or 0.0)
            entail_p = float(raw_probs.get("entailment") or 0.0)
            if contra_p >= 0.55 or ml_nli.get("verdict") == "contradicted":
                db_verdict = "contradicted"
                req_human_review = True
            elif (
                db_verdict == "supported"
                and contra_p > entail_p + 0.10
                and not payload.claim_text.strip().endswith("?")
            ):
                db_verdict = "unknown_requires_review"
                req_human_review = True

    excerpt_text = " | ".join(outcome.supporting_quotes) if outcome.supporting_quotes else None
    cit_meta: dict[str, object] = {"page_refs": outcome.page_refs}
    if ml_nli is not None:
        cit_meta["ml_nli"] = ml_nli

    ver_row = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.policy_claim_verifications (
                  document_id, requested_by, claim_text, verdict,
                  verbatim_policy_excerpt, ai_explanation, requires_human_review, citation_metadata
                )
                VALUES (
                  CAST(:did AS uuid), :uid, :claim, CAST(:verdict AS public.claim_verdict),
                  :excerpt, :expl, :req_rev, CAST(:cit AS jsonb)
                )
                RETURNING id, verdict::text AS verdict, verbatim_policy_excerpt, ai_explanation AS explanation,
                          requires_human_review, citation_metadata, created_at
                """
                ),
                {
                    "did": str(doc["id"]),
                    "uid": str(principal.user_id),
                    "claim": outcome.claim_text,
                    "verdict": db_verdict,
                    "excerpt": excerpt_text,
                    "expl": outcome.explanation,
                    "req_rev": req_human_review,
                    "cit": json.dumps(cit_meta),
                },
            )
        )
        .mappings()
        .one()
    )

    review_case_code: str | None = None
    if req_human_review:
        review_case_code = f"plrev-{secrets.token_hex(5)}"
        cited = ", ".join(outcome.page_refs) if outcome.page_refs else "unverified"
        await db.execute(
            text(
                """
                INSERT INTO public.policylens_human_reviews (
                  review_code, document_id, claim_verification_id, customer_user_id,
                  claim_text, cited_section, verdict_baseline
                )
                VALUES (
                  :ccode, CAST(:did AS uuid), :vid, :uid,
                  :claim, :cited, CAST(:vbase AS public.claim_verdict)
                )
                """
            ),
            {
                "ccode": review_case_code,
                "did": str(doc["id"]),
                "vid": str(ver_row["id"]),
                "uid": str(principal.user_id),
                "claim": payload.claim_text[:240],
                "cited": cited,
                "vbase": db_verdict,
            },
        )
        async with open_service_session(settings) as svc_db:
            await svc_db.execute(
                text(
                    """
                    INSERT INTO public.outbox_events (
                      idempotency_key, aggregate_type, aggregate_id, event_type,
                      channel, template_key, recipient_user_id, status, payload
                    )
                    VALUES (
                      :ikey, 'policylens_review', :vid, 'policylens.escalation_queued',
                      'in_app', 'policylens_human_review_queued', :uid, 'pending',
                      CAST(:pjson AS jsonb)
                    )
                    ON CONFLICT (idempotency_key) DO NOTHING
                    """
                ),
                {
                    "ikey": f"plrev-{review_case_code}",
                    "vid": str(ver_row["id"]),
                    "uid": str(principal.user_id),
                    "pjson": json.dumps({"review_case_code": review_case_code, "verdict": db_verdict}),
                },
            )

    return {
        "verification": dict(ver_row),
        "requires_human_review": req_human_review,
        "escalated_review_case_code": review_case_code,
        "ml_nli": ml_nli,
    }
