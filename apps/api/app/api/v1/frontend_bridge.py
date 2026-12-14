"""Live Frontend Adapter Contract Routes (`NEXT_PUBLIC_SERVICE_MODE=live` compatibility)."""

from __future__ import annotations

import json
import secrets
from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated, Any

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.advisors_bookings import AppointmentBookRequest, book_appointment
from app.api.v1.policylens import (
    ClaimVerificationRequest,
    _require_policylens_consent,
    verify_policy_claim,
)
from app.core.config import Settings, get_settings
from app.core.deps import get_current_principal, get_public_session, get_rls_session
from app.core.security import AuthenticatedPrincipal
from navisure_docintel import parse_policy_bytes

router = APIRouter(tags=["frontend-live-contracts"])


class CustomerProfilePayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    fullName: str = Field(..., min_length=2, max_length=120)
    preferredLocale: str = Field(default="en")
    themePreference: str = Field(default="system")
    cityBand: str | None = Field(default=None, max_length=80)


class CustomerConsentItem(BaseModel):
    model_config = ConfigDict(extra="allow")

    purpose: str
    granted: bool


class CustomerConsentsBulkPayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    platformAcknowledged: bool = True
    consents: list[CustomerConsentItem]


class CustomerDeletionPayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    reason: str = Field(default="", max_length=500)


class DiscoveryConfirmPayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    record: dict[str, Any] = Field(default_factory=dict)
    extractions: list[dict[str, Any]] = Field(default_factory=list)
    confirmedAt: str | None = None


class RecommendationChallengePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category: str = Field(..., min_length=2, max_length=64)
    reason: str = Field(..., min_length=5, max_length=500)


class PolicyComparePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    analysisIds: list[str] = Field(..., min_length=2, max_length=2)


class PolicyHumanReviewPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str = Field(..., min_length=8, max_length=500)


class LiveAdvisorBookingPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    advisorId: str
    slotId: str
    notes: str = Field(default="", max_length=500)


@router.put("/customer/profile")
async def put_customer_profile(
    payload: CustomerProfilePayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    loc = (
        payload.preferredLocale
        if payload.preferredLocale in ("en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu")
        else "en"
    )
    theme = (
        payload.themePreference
        if payload.themePreference in ("light", "dark", "system")
        else "system"
    )
    await db.execute(
        text(
            """
            UPDATE public.users
            SET full_name = :fname,
                preferred_locale = CAST(:loc AS public.supported_locale),
                theme_preference = CAST(:thm AS public.theme_preference),
                city_band = COALESCE(:city, city_band)
            WHERE id = :uid
            """
        ),
        {
            "uid": str(principal.user_id),
            "fname": payload.fullName,
            "loc": loc,
            "thm": theme,
            "city": payload.cityBand or payload.model_dump().get("cityAndLocation"),
        },
    )
    extra = payload.model_dump()
    if any(extra.get(k) is not None for k in ("occupation", "employmentStatus")):
        emp_val = extra.get("employmentStatus")
        allowed_emp = ("salaried", "self_employed", "business_owner", "homemaker", "retired", "student", "other")
        safe_emp = emp_val if emp_val in allowed_emp else None
        await db.execute(
            text(
                """
                UPDATE public.customer_profiles
                SET occupation = COALESCE(:occ, occupation),
                    employment_status = COALESCE(:emp, employment_status)
                WHERE user_id = :uid
                """
            ),
            {
                "uid": str(principal.user_id),
                "occ": extra.get("occupation"),
                "emp": safe_emp,
            },
        )
    return {"status": "saved_live", "updatedAt": datetime.now(UTC).isoformat()}


@router.put("/customer/consents")
async def put_customer_consents_bulk(
    payload: CustomerConsentsBulkPayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    for item in payload.consents:
        tmpl = (
            (
                await db.execute(
                    text(
                        "SELECT version, capability_locked FROM public.consent_templates WHERE purpose = CAST(:p AS public.consent_purpose)"
                    ),
                    {"p": item.purpose},
                )
            )
            .mappings()
            .first()
        )
        if tmpl is None:
            continue
        effective_grant = bool(item.granted and not tmpl["capability_locked"])
        await db.execute(
            text(
                """
                INSERT INTO public.customer_consents (
                  user_id, purpose, template_version, granted, source_surface,
                  granted_at, revoked_at
                )
                VALUES (
                  :uid, CAST(:p AS public.consent_purpose), :ver, :g, 'settings_privacy',
                  CASE WHEN :g THEN now() ELSE NULL END,
                  CASE WHEN :g THEN NULL ELSE now() END
                )
                ON CONFLICT (user_id, purpose) DO UPDATE
                  SET granted = EXCLUDED.granted,
                      granted_at = CASE WHEN EXCLUDED.granted THEN now() ELSE customer_consents.granted_at END,
                      revoked_at = CASE WHEN EXCLUDED.granted THEN NULL ELSE now() END
                """
            ),
            {
                "uid": str(principal.user_id),
                "p": item.purpose,
                "ver": tmpl["version"],
                "g": effective_grant,
            },
        )
        await db.execute(
            text(
                """
                INSERT INTO public.customer_consent_events (
                  user_id, purpose, template_version, action, source_surface
                )
                VALUES (:uid, CAST(:p AS public.consent_purpose), :ver, :act, 'settings_privacy')
                """
            ),
            {
                "uid": str(principal.user_id),
                "p": item.purpose,
                "ver": tmpl["version"],
                "act": "granted" if effective_grant else "revoked",
            },
        )
    return {"status": "saved_live", "updatedAt": datetime.now(UTC).isoformat()}


@router.post("/customer/privacy/export")
async def export_customer_privacy_bundle(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    user_row = (
        (
            await db.execute(
                text(
                    "SELECT id, email, full_name, preferred_locale::text AS preferred_locale, theme_preference::text AS theme_preference, city_band FROM public.users WHERE id = :uid"
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    consents = (
        (
            await db.execute(
                text(
                    "SELECT purpose::text AS purpose, granted, template_version, updated_at FROM public.customer_consents WHERE user_id = :uid"
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .all()
    )
    profiles = (
        (
            await db.execute(
                text("SELECT user_id, profile_code, age_years, occupation, employment_status, updated_at FROM public.customer_profiles WHERE user_id = :uid"),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .all()
    )
    dependents = (
        (
            await db.execute(
                text("SELECT id, relationship, age_years, financially_dependent FROM public.customer_dependents WHERE user_id = :uid"),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .all()
    )
    fin_runs = (
        (
            await db.execute(
                text("SELECT id, run_code, assumption_profile, net_required_cover_inr, protection_gap_inr, created_at FROM public.financial_calculation_runs WHERE user_id = :uid ORDER BY created_at DESC LIMIT 20"),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .all()
    )
    policy_docs = (
        (
            await db.execute(
                text("SELECT id, document_code, file_name, checksum, extraction_status::text AS extraction_status, created_at FROM public.policy_documents WHERE owner_user_id = :uid"),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .all()
    )
    appts = (
        (
            await db.execute(
                text("SELECT id, appointment_code, status::text AS status, starts_at, ends_at FROM public.appointments WHERE customer_user_id = :uid"),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .all()
    )
    await db.execute(
        text(
            "INSERT INTO public.privacy_requests (user_id, request_type, status, notes) VALUES (:uid, 'dpdp_export', 'completed', :nt)"
        ),
        {"uid": str(principal.user_id), "nt": "Authenticated customer DPDP privacy export"},
    )
    return {
        "exportedAt": datetime.now(UTC).isoformat(),
        "dataOrigin": "live_verified",
        "disclaimer": "Live authenticated customer DPDP privacy export bundle.",
        "accountProfile": dict(user_row) if user_row else {},
        "platformAcknowledged": True,
        "consents": [dict(c) for c in consents],
        "discoveryProfiles": [dict(p) for p in profiles],
        "dependents": [dict(d) for d in dependents],
        "financialRuns": [dict(f) for f in fin_runs],
        "policyDocuments": [dict(pd) for pd in policy_docs],
        "appointments": [dict(a) for a in appts],
    }


@router.post("/customer/privacy/deletion-request", status_code=status.HTTP_201_CREATED)
async def create_customer_deletion_request(
    payload: CustomerDeletionPayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    del_row = (
        (
            await db.execute(
                text(
                    "INSERT INTO public.privacy_requests (user_id, request_type, status, notes) VALUES (:uid, 'account_deletion', 'requested', :rs) RETURNING id"
                ),
                {"uid": str(principal.user_id), "rs": payload.reason},
            )
        )
        .mappings()
        .one()
    )
    return {"referenceId": str(del_row["id"]), "status": "queued"}


@router.post("/discovery/profile/confirm", status_code=status.HTTP_201_CREATED)
async def confirm_discovery_from_frontend(
    payload: DiscoveryConfirmPayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    pending_count = sum(1 for e in payload.extractions if e.get("status") == "pending")
    if pending_count > 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Pending AI extraction suggestions must be accepted or dismissed before confirmation.",
        )

    await db.execute(
        text(
            """
            INSERT INTO public.customer_profiles (user_id, profile_code, completion_percent, customer_confirmed, confirmed_at, data_origin)
            VALUES (:uid, :pcode, 100, true, now(), 'live_verified')
            ON CONFLICT (user_id) DO UPDATE
              SET customer_confirmed = true, confirmed_at = now()
            """
        ),
        {"uid": str(principal.user_id), "pcode": f"prof-{str(principal.user_id)[:8]}"},
    )
    snap = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.customer_discovery_snapshots (
                  user_id, snapshot_payload, missing_fields, completion_percent, data_origin
                )
                VALUES (:uid, CAST(:rec AS jsonb), ARRAY[]::text[], 100, 'live_verified')
                RETURNING id, created_at
                """
                ),
                {"uid": str(principal.user_id), "rec": json.dumps(payload.record, default=str)},
            )
        )
        .mappings()
        .one()
    )
    return {"snapshotId": str(snap["id"]), "savedAt": snap["created_at"].isoformat()}


@router.get("/products")
async def list_products_for_frontend(
    db: Annotated[AsyncSession, Depends(get_public_session)],
) -> dict[str, object]:
    """Frontend catalog contract endpoint (`GET /api/v1/products`) preserving honest fixture metadata."""
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT
                  p.product_code, p.product_name, p.category::text AS category,
                  p.is_synthetic_fixture, p.data_origin::text AS data_origin,
                  ins.display_name AS insurer_name,
                  pv.product_version, pv.min_entry_age, pv.max_entry_age,
                  pv.min_sum_assured_inr, pv.max_sum_assured_inr,
                  pv.min_tenure_years, pv.max_tenure_years,
                  pv.indicative_annual_premium_inr,
                  pv.key_benefits, pv.key_exclusions, pv.limitations,
                  pv.publisher, pv.source_url, pv.document_title,
                  pv.retrieval_timestamp, pv.checksum, pv.review_status
                FROM public.insurance_products p
                JOIN public.insurers ins ON ins.id = p.insurer_id
                JOIN public.product_versions pv ON pv.product_id = p.id AND pv.is_current = true
                ORDER BY p.product_code
                """
                )
            )
        )
        .mappings()
        .all()
    )
    products = [
        {
            "productId": r["product_code"],
            "insurerName": r["insurer_name"],
            "productName": r["product_name"],
            "category": r["category"],
            "minEntryAge": int(r["min_entry_age"]),
            "maxEntryAge": int(r["max_entry_age"]),
            "minSumAssuredInr": float(Decimal(str(r["min_sum_assured_inr"]))),
            "maxSumAssuredInr": float(Decimal(str(r["max_sum_assured_inr"]))),
            "minTenureYears": int(r["min_tenure_years"]),
            "maxTenureYears": int(r["max_tenure_years"]),
            "indicativeAnnualPremiumInr": (
                float(Decimal(str(r["indicative_annual_premium_inr"])))
                if r["indicative_annual_premium_inr"] is not None
                else None
            ),
            "keyBenefits": list(r["key_benefits"]),
            "keyExclusions": list(r["key_exclusions"]),
            "limitations": list(r["limitations"]),
            "isSyntheticFixture": bool(r["is_synthetic_fixture"]),
            "dataOrigin": r["data_origin"],
            "evidence": {
                "publisher": r["publisher"],
                "sourceUrl": r["source_url"],
                "documentTitle": r["document_title"],
                "productVersion": r["product_version"],
                "retrievalTimestamp": r["retrieval_timestamp"].isoformat(),
                "checksum": r["checksum"],
                "reviewStatus": r["review_status"],
            },
        }
        for r in rows
    ]
    has_synth = any(p["isSyntheticFixture"] for p in products)
    has_real = any(not p["isSyntheticFixture"] for p in products)
    catalog_origin = (
        "mixed" if (has_synth and has_real) else ("live_verified" if has_real else "synthetic_demo")
    )
    return {"dataOrigin": catalog_origin, "products": products}


@router.post("/recommendations/{run_id}/qa")
async def recommendation_plan_qa(
    run_id: str,
    payload: dict[str, Any],
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Evidence-grounded Q&A on a specific product inside a recommendation run."""
    has_ai = (
        await db.execute(
            text(
                "SELECT public.navisure_has_consent(CAST(:uid AS uuid), 'ai_advisory'::public.consent_purpose)"
            ),
            {"uid": str(principal.user_id)},
        )
    ).scalar_one()
    question = str(payload.get("question", "")).strip() or "Explain key suitability & exclusions."
    product_id = str(payload.get("productId", "")).strip() or "syn-prod-01"
    if not has_ai:
        return {
            "turnId": f"qa-{secrets.token_hex(4)}",
            "productId": product_id,
            "question": question,
            "answer": "Grant 'ai_advisory' consent in Privacy Settings to unlock AI explanations.",
            "status": "paused_consent_required",
            "citations": [],
            "underwritingCaveat": "Subject to Insurer Medical & Financial Underwriting",
            "dataOrigin": "live_verified_llm",
            "createdAt": datetime.now(UTC).isoformat(),
        }

    prod = (
        (
            await db.execute(
                text(
                    """
                    SELECT p.product_code, p.product_name, ins.display_name AS insurer_name,
                           pv.source_url, pv.product_version, pv.checksum,
                           pv.key_benefits, pv.key_exclusions
                    FROM public.insurance_products p
                    JOIN public.insurers ins ON ins.id = p.insurer_id
                    JOIN public.product_versions pv ON pv.product_id = p.id AND pv.is_current = true
                    WHERE p.product_code = :pid OR p.id::text = :pid
                    LIMIT 1
                    """
                ),
                {"pid": product_id},
            )
        )
        .mappings()
        .first()
    )
    summary_lines = (
        [
            f"{prod['product_name']} ({prod['insurer_name']}) benefits: {', '.join(prod['key_benefits'] or [])}. "
            f"Exclusions: {', '.join(prod['key_exclusions'] or [])}."
        ]
        if prod
        else None
    )
    from agents.supervisor import advisor_supervisor_graph

    res = advisor_supervisor_graph.invoke(
        {
            "user_message": question,
            "locale": "en",
            "scope": "customer_advisor",
            "eligible_products_summary": summary_lines,
            "gemini_api_key": settings.gemini_api_key,
            "gemini_model": settings.gemini_model,
        }
    )
    citations = (
        [
            {
                "publisher": prod["insurer_name"],
                "sourceUrl": prod["source_url"],
                "documentTitle": f"{prod['product_name']} Summary",
                "productVersion": prod["product_version"],
                "retrievalTimestamp": datetime.now(UTC).isoformat(),
                "checksum": prod["checksum"],
                "reviewStatus": "verified",
            }
        ]
        if prod
        else []
    )
    return {
        "turnId": f"qa-{secrets.token_hex(4)}",
        "productId": product_id,
        "question": question,
        "answer": res["assistant_reply"],
        "status": "answered_with_evidence" if citations else "unknown_requires_review",
        "citations": citations,
        "underwritingCaveat": "Subject to Insurer Medical & Financial Underwriting",
        "dataOrigin": "live_verified_llm",
        "createdAt": datetime.now(UTC).isoformat(),
    }


@router.post("/recommendations/{run_id}/challenge", status_code=status.HTTP_201_CREATED)
async def submit_recommendation_challenge(
    run_id: str,
    payload: RecommendationChallengePayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    run_row = (
        (
            await db.execute(
                text(
                    "SELECT id FROM public.recommendation_runs WHERE id::text = :rid OR run_code = :rid"
                ),
                {"rid": run_id},
            )
        )
        .mappings()
        .first()
    )
    if run_row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Recommendation run not found"
        )

    counts = (
        (
            await db.execute(
                text(
                    """
                SELECT
                  count(*) FILTER (WHERE eligible AND suitable) AS passed_cnt,
                  count(*) FILTER (WHERE NOT (eligible AND suitable)) AS failed_cnt
                FROM public.recommendation_hard_filter_results
                WHERE recommendation_run_id = :rid
                """
                ),
                {"rid": str(run_row["id"])},
            )
        )
        .mappings()
        .one()
    )
    audit_code = f"recaud-{secrets.token_hex(5)}"
    await db.execute(
        text(
            """
            INSERT INTO public.recommendation_audit_findings (
              audit_run_code, recommendation_run_id, customer_user_id,
              challenge_reason, hard_filters_passed_count, hard_filters_failed_count
            )
            VALUES (:acode, :rid, :uid, :reason, :pcnt, :fcnt)
            """
        ),
        {
            "acode": audit_code,
            "rid": str(run_row["id"]),
            "uid": str(principal.user_id),
            "reason": f"[{payload.category}] {payload.reason}",
            "pcnt": counts["passed_cnt"],
            "fcnt": counts["failed_cnt"],
        },
    )
    return {
        "challengeId": audit_code,
        "runId": run_id,
        "status": "queued_for_audit",
        "submittedAt": datetime.now(UTC).isoformat(),
    }


@router.post("/policylens/upload", status_code=status.HTTP_201_CREATED)
async def policylens_frontend_upload(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
    file: Annotated[UploadFile, File()],
) -> dict[str, object]:
    """Upload to Supabase Storage (`policy-documents`) when live + persist sections & chunks under RLS."""
    await _require_policylens_consent(db, str(principal.user_id))
    raw_bytes = await file.read()
    mime_type = file.content_type or "application/octet-stream"
    file_name = file.filename or "policy.pdf"

    try:
        parsed = parse_policy_bytes(file_name, mime_type, raw_bytes)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc

    doc_code = f"doc-{secrets.token_hex(6)}"
    ext = ".docx" if file_name.lower().endswith(".docx") else ".pdf"
    storage_path = f"{principal.user_id}/{doc_code}{ext}"

    # Upload raw binary to private Supabase Storage bucket when cloud service key is configured
    if settings.supabase_service_role_key and "supabase.co" in settings.supabase_url:
        async with httpx.AsyncClient(timeout=20.0) as client:
            st_res = await client.post(
                f"{settings.supabase_url}/storage/v1/object/policy-documents/{storage_path}",
                headers={
                    "apikey": settings.supabase_service_role_key,
                    "Authorization": f"Bearer {settings.supabase_service_role_key}",
                    "Content-Type": mime_type,
                },
                content=raw_bytes,
            )
            if st_res.status_code not in (200, 201):
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="Failed to store policy document in private Supabase Storage.",
                )

    doc_row = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.policy_documents (
                  document_code, owner_user_id, file_name, mime_type, file_size_bytes,
                  storage_object_path, checksum, publisher, source_url, document_version,
                  parser_version, extraction_status, conflicts_detected, missing_information, data_origin
                )
                VALUES (
                  :dcode, :uid, :fname, :mime, :fsize, :spath,
                  :cksum, 'Customer Uploaded Policy', 'urn:navisure:upload:' || :dcode,
                  'customer-upload-1.0', :pver, CAST(:ext_status AS public.policylens_extraction_status),
                  :conflicts, :missing, 'live_verified'
                )
                RETURNING id, document_code, extraction_status::text AS extraction_status
                """
                ),
                {
                    "dcode": doc_code,
                    "uid": str(principal.user_id),
                    "fname": parsed.file_name,
                    "mime": parsed.mime_type,
                    "fsize": parsed.file_size_bytes,
                    "spath": storage_path,
                    "cksum": parsed.checksum,
                    "pver": parsed.parser_version,
                    "ext_status": "completed" if parsed.sections else "requires_review",
                    "conflicts": parsed.conflicts_detected,
                    "missing": parsed.missing_information,
                },
            )
        )
        .mappings()
        .one()
    )
    doc_id = str(doc_row["id"])

    sec_ids: dict[int, str] = {}
    for sec in parsed.sections:
        s_row = (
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
                      CAST(:did AS uuid), :sidx, :sname, :cat, :verb, :sum,
                      :pg, :sref, :pver, :conf, :rstat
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
                        "sum": sec.plain_language_summary,
                        "pg": sec.page_number,
                        "sref": sec.section_ref,
                        "pver": parsed.parser_version,
                        "conf": sec.extraction_confidence,
                        "rstat": "verified"
                        if sec.extraction_confidence >= 0.8
                        else "requires_human_review",
                    },
                )
            )
            .mappings()
            .one()
        )
        sec_ids[sec.section_index] = str(s_row["id"])

    for ch in parsed.chunks:
        await db.execute(
            text(
                """
                INSERT INTO public.evidence_chunks (
                  document_id, section_id, chunk_index, chunk_text, page_number, section_ref, checksum
                )
                VALUES (CAST(:did AS uuid), CAST(:sid AS uuid), :cidx, :ctext, :pg, :sref, :cksum)
                """
            ),
            {
                "did": doc_id,
                "sid": sec_ids[ch.section_index],
                "cidx": ch.chunk_index,
                "ctext": ch.chunk_text,
                "pg": ch.page_number,
                "sref": ch.section_ref,
                "cksum": ch.checksum,
            },
        )

    return {
        "jobId": f"job-{doc_code}",
        "analysisId": doc_id,
        "extractionStatus": doc_row["extraction_status"],
        "dataOrigin": "live_verified",
    }


@router.get("/policylens/analyses")
async def list_policylens_analyses(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> list[dict[str, object]]:
    await _require_policylens_consent(db, str(principal.user_id))
    docs = (
        (
            await db.execute(
                text(
                    "SELECT id FROM public.policy_documents ORDER BY created_at DESC LIMIT 30"
                )
            )
        )
        .mappings()
        .all()
    )
    items: list[dict[str, object]] = []
    for d in docs:
        items.append(await get_policylens_analysis(str(d["id"]), principal, db))
    return items


@router.get("/policylens/analyses/{analysis_id}")
async def get_policylens_analysis(
    analysis_id: str,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    await _require_policylens_consent(db, str(principal.user_id))
    doc = (
        (
            await db.execute(
                text(
                    """
                SELECT id, file_name, extraction_status::text AS extraction_status,
                       publisher, source_url, document_version, retrieval_timestamp,
                       checksum, parser_version, conflicts_detected, missing_information
                FROM public.policy_documents
                WHERE id::text = :aid OR document_code = :aid
                """
                ),
                {"aid": analysis_id},
            )
        )
        .mappings()
        .first()
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Policy analysis not found"
        )

    sec_rows = (
        (
            await db.execute(
                text(
                    """
                SELECT section_name, category, verbatim_wording, plain_language_summary,
                       page_number, section_ref, parser_version, extraction_confidence, review_status
                FROM public.policy_document_sections
                WHERE document_id = :did
                ORDER BY section_index
                """
                ),
                {"did": str(doc["id"])},
            )
        )
        .mappings()
        .all()
    )
    claim_rows = (
        (
            await db.execute(
                text(
                    """
                SELECT id, claim_text, verdict::text AS verdict, verbatim_policy_excerpt,
                       ai_explanation, requires_human_review
                FROM public.policy_claim_verifications
                WHERE document_id = :did
                ORDER BY created_at DESC
                """
                ),
                {"did": str(doc["id"])},
            )
        )
        .mappings()
        .all()
    )
    return {
        "analysisId": str(doc["id"]),
        "fileName": doc["file_name"],
        "extractionStatus": doc["extraction_status"],
        "sections": [
            {
                "sectionName": s["section_name"],
                "category": s["category"],
                "verbatimWording": s["verbatim_wording"],
                "plainLanguageSummary": s["plain_language_summary"],
                "citation": {
                    "publisher": doc["publisher"],
                    "sourceUrl": doc["source_url"],
                    "documentTitle": doc["file_name"],
                    "productVersion": doc["document_version"],
                    "retrievalTimestamp": doc["retrieval_timestamp"].isoformat(),
                    "checksum": doc["checksum"],
                    "pageNumber": s["page_number"],
                    "sectionRef": s["section_ref"],
                    "parserOrOcrVersion": s["parser_version"],
                    "extractionConfidence": float(s["extraction_confidence"])
                    if s["extraction_confidence"] is not None
                    else None,
                    "reviewStatus": "verified"
                    if s["review_status"] == "verified"
                    else "requires_human_review",
                },
            }
            for s in sec_rows
        ],
        "conflictsDetected": list(doc["conflicts_detected"]),
        "missingInformation": list(doc["missing_information"]),
        "claims": [
            {
                "claimId": str(c["id"]),
                "claimText": c["claim_text"],
                "verdict": c["verdict"],
                "verbatimPolicyExcerpt": c["verbatim_policy_excerpt"],
                "aiExplanation": c["ai_explanation"],
                "requiresHumanReview": bool(c["requires_human_review"]),
            }
            for c in claim_rows
        ],
        "dataOrigin": "live_verified",
    }


@router.post("/policylens/analyses/{analysis_id}/verify-claim", status_code=status.HTTP_201_CREATED)
async def policylens_frontend_verify_claim(
    analysis_id: str,
    payload: ClaimVerificationRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    res = await verify_policy_claim(analysis_id, payload, principal, db, settings)
    v: dict[str, Any] = res["verification"]  # type: ignore[assignment]
    return {
        "claimId": str(v["id"]),
        "claimText": payload.claim_text,
        "verdict": v["verdict"],
        "aiExplanation": v["explanation"],
        "requiresHumanReview": bool(res["requires_human_review"]),
    }


@router.post("/policylens/compare")
async def compare_two_policy_documents(
    payload: PolicyComparePayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    left = await get_policylens_analysis(payload.analysisIds[0], principal, db)
    right = await get_policylens_analysis(payload.analysisIds[1], principal, db)
    return {
        "leftAnalysisId": left["analysisId"],
        "rightAnalysisId": right["analysisId"],
        "leftSectionsCount": len(left["sections"]),  # type: ignore[arg-type]
        "rightSectionsCount": len(right["sections"]),  # type: ignore[arg-type]
        "dataOrigin": "live_verified",
    }


@router.post("/policylens/analyses/{analysis_id}/human-review", status_code=status.HTTP_201_CREATED)
async def escalate_policylens_human_review(
    analysis_id: str,
    payload: PolicyHumanReviewPayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    await _require_policylens_consent(db, str(principal.user_id))
    doc = (
        (
            await db.execute(
                text(
                    "SELECT id FROM public.policy_documents WHERE id::text = :aid OR document_code = :aid"
                ),
                {"aid": analysis_id},
            )
        )
        .mappings()
        .first()
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Policy analysis not found"
        )

    code = f"plrev-{secrets.token_hex(5)}"
    await db.execute(
        text(
            """
            INSERT INTO public.policylens_human_reviews (
              review_code, document_id, customer_user_id, claim_text, cited_section, verdict_baseline
            )
            VALUES (:rc, CAST(:did AS uuid), :uid, :reason, 'customer_escalation', 'unknown_requires_review'::public.claim_verdict)
            """
        ),
        {
            "rc": code,
            "did": str(doc["id"]),
            "uid": str(principal.user_id),
            "reason": payload.reason,
        },
    )
    return {"reviewCaseCode": code, "status": "pending_review"}


@router.post("/appointments", status_code=status.HTTP_201_CREATED)
async def create_appointment_frontend_bridge(
    payload: LiveAdvisorBookingPayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    return await book_appointment(
        AppointmentBookRequest(
            advisor_id=payload.advisorId,
            slot_id=payload.slotId,
            customer_notes=payload.notes,
        ),
        principal,
        db,
    )
