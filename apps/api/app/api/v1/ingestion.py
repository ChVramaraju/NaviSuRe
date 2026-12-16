"""Olostep Web Ingestion, Official PDF Archival, Evidence Verification & Admin Publication Gates."""

from __future__ import annotations

import json
import secrets
from decimal import Decimal
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.deps import get_rls_session, require_roles
from app.core.security import AuthenticatedPrincipal
from app.services.olostep_ingestion import (
    DEFAULT_SCHEDULED_SOURCES,
    fetch_olostep_scrape,
    ingest_official_source_with_documents,
    validate_permitted_source_url,
)

router = APIRouter(prefix="/admin/ingestion", tags=["olostep-ingestion"])


class OlostepCrawlRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    source_url: str = Field(..., min_length=12, max_length=500)
    insurer_name: str = Field(default="IRDAI / Permitted Indian Life Insurer", min_length=3, max_length=140)
    product_name: str | None = Field(default=None, max_length=140)
    category: Literal["pure_term", "term_return_of_premium", "whole_life", "savings_hybrid"] = "pure_term"
    fetch_pdfs: bool = True


class IngestionReviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: Literal["approve_and_publish", "reject_stale"]
    rationale: str = Field(..., min_length=15, max_length=500)


class EvidenceVerificationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    verification_status: Literal["verified", "rejected", "conflicting", "unknown"]
    corrected_value: str | None = Field(default=None, max_length=1000)
    reviewer_note: str = Field(..., min_length=8, max_length=500)


async def _upload_archived_pdf_if_live(
    *,
    settings: Settings,
    storage_path: str,
    pdf_bytes: bytes,
) -> bool:
    if "supabase.co" not in settings.supabase_url or not settings.supabase_service_role_key.strip():
        return False
    try:
        async with httpx.AsyncClient(trust_env=False, timeout=25.0) as client:
            resp = await client.post(
                f"{settings.supabase_url.rstrip('/')}/storage/v1/object/policy-documents/{storage_path}",
                headers={
                    "Authorization": f"Bearer {settings.supabase_service_role_key}",
                    "apikey": settings.supabase_service_role_key,
                    "Content-Type": "application/pdf",
                    "x-upsert": "true",
                },
                content=pdf_bytes,
            )
            return resp.status_code in (200, 201)
    except Exception:  # noqa: BLE001
        return False


@router.get("/jobs")
async def list_ingestion_jobs(
    _admin_or_ops: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin", "ops"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> list[dict[str, object]]:
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT j.id, j.job_code, j.insurer_id, j.product_id, j.product_version_id,
                       j.source_title, j.source_url, j.provider,
                       j.pipeline_stage::text AS pipeline_stage, j.parser_version, j.checksum,
                       j.freshness_status, j.diff_detected, j.review_disposition,
                       j.detected_uin, j.archived_document_path, j.archived_pdf_urls,
                       j.duplicate_of_product_id, j.conflict_notes,
                       j.data_origin::text AS data_origin, j.created_at, j.updated_at,
                       ins.display_name AS insurer_name,
                       p.product_code, p.publication_state::text AS publication_state,
                       COUNT(ev.id) FILTER (WHERE ev.verification_status = 'pending_review') AS pending_evidence_count,
                       COUNT(ev.id) FILTER (WHERE ev.verification_status = 'verified') AS verified_evidence_count,
                       COUNT(ev.id) FILTER (WHERE ev.verification_status IN ('rejected', 'conflicting')) AS rejected_evidence_count,
                       COUNT(ev.id) FILTER (WHERE ev.verification_status = 'unknown') AS unknown_evidence_count
                FROM public.ingestion_jobs j
                LEFT JOIN public.insurers ins ON ins.id = j.insurer_id
                LEFT JOIN public.insurance_products p ON p.id = j.product_id
                LEFT JOIN public.product_extraction_evidence ev ON ev.ingestion_job_id = j.id
                GROUP BY j.id, ins.display_name, p.product_code, p.publication_state
                ORDER BY j.created_at DESC
                LIMIT 50
                """
                )
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.get("/jobs/{job_code}/evidence")
async def get_ingestion_job_evidence(
    job_code: str,
    _admin_or_ops: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin", "ops"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Return full staged extraction payload, duplicate UIN warnings, and field-level evidence."""
    job = (
        (
            await db.execute(
                text(
                    """
                SELECT j.id, j.job_code, j.insurer_id, j.product_id, j.product_version_id,
                       j.source_title, j.source_url, j.provider,
                       j.pipeline_stage::text AS pipeline_stage, j.parser_version, j.checksum,
                       j.freshness_status, j.diff_detected, j.review_disposition,
                       j.detected_uin, j.archived_document_path, j.archived_document_path AS archived_path,
                       j.archived_pdf_urls, j.duplicate_of_product_id, j.conflict_notes,
                       j.extracted_payload_json, j.created_at, j.updated_at,
                       ins.display_name AS insurer_name, ins.regulatory_ref AS insurer_regulatory_ref,
                       p.product_code, p.publication_state::text AS publication_state,
                       pv.uin, pv.product_type, pv.plan_variant, pv.brochure_url, pv.policy_wording_url,
                       pv.prospectus_url, pv.pid_url, pv.archived_document_checksum,
                       pv.min_entry_age, pv.max_entry_age, pv.max_maturity_age,
                       pv.min_sum_assured_inr, pv.max_sum_assured_inr,
                       pv.min_tenure_years, pv.max_tenure_years, pv.review_status
                FROM public.ingestion_jobs j
                LEFT JOIN public.insurers ins ON ins.id = j.insurer_id
                LEFT JOIN public.insurance_products p ON p.id = j.product_id
                LEFT JOIN public.product_versions pv ON pv.id = j.product_version_id
                WHERE j.job_code = :jc OR j.id::text = :jc
                """
                ),
                {"jc": job_code},
            )
        )
        .mappings()
        .first()
    )
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ingestion job not found")

    evidence_rows = (
        (
            await db.execute(
                text(
                    """
                SELECT id, field_key, extracted_value_text, source_url, document_name,
                       page_number, section_ref, supporting_text, extraction_method,
                       confidence, verification_status, reviewer_user_id, reviewer_note,
                       verified_at, created_at
                FROM public.product_extraction_evidence
                WHERE ingestion_job_id = :jid
                   OR (product_version_id IS NOT NULL AND product_version_id = CAST(:pvid AS uuid))
                ORDER BY page_number ASC NULLS LAST, field_key ASC
                """
                ),
                {
                    "jid": str(job["id"]),
                    "pvid": str(job["product_version_id"]) if job["product_version_id"] else None,
                },
            )
        )
        .mappings()
        .all()
    )
    return {
        "job": dict(job),
        "evidence": [dict(r) for r in evidence_rows],
        "has_archived_pdf": bool(job["archived_document_path"]),
    }


@router.get("/jobs/{job_code}/document")
async def download_ingestion_job_archived_document(
    job_code: str,
    _admin_or_ops: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin", "ops"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> Response:
    """Stream the archived official PDF document held in Supabase Storage for human Admin review."""
    job = (
        (
            await db.execute(
                text(
                    "SELECT archived_document_path, source_title FROM public.ingestion_jobs WHERE job_code = :jc OR id::text = :jc"
                ),
                {"jc": job_code},
            )
        )
        .mappings()
        .first()
    )
    if job is None or not job["archived_document_path"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Archived official PDF not found for this job")
    if "supabase.co" not in settings.supabase_url or not settings.supabase_service_role_key.strip():
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Supabase Storage unavailable")

    storage_path = str(job["archived_document_path"])
    async with httpx.AsyncClient(trust_env=False, timeout=25.0) as client:
        resp = await client.get(
            f"{settings.supabase_url.rstrip('/')}/storage/v1/object/policy-documents/{storage_path}",
            headers={
                "Authorization": f"Bearer {settings.supabase_service_role_key}",
                "apikey": settings.supabase_service_role_key,
            },
        )
        if resp.status_code != 200:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Unable to fetch archived PDF from storage")
    return Response(
        content=resp.content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{job_code}.pdf"'},
    )


@router.post("/jobs/{job_code}/evidence/{evidence_id}/verify")
async def verify_ingestion_evidence_item(
    job_code: str,
    evidence_id: str,
    payload: EvidenceVerificationRequest,
    admin: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Admin-only verification or correction of an extracted field-level evidence item."""
    row = (
        (
            await db.execute(
                text(
                    """
                SELECT ev.id, ev.ingestion_job_id, ev.product_version_id, ev.field_key, ev.extracted_value_text
                FROM public.product_extraction_evidence ev
                JOIN public.ingestion_jobs j ON j.id = ev.ingestion_job_id
                WHERE (j.job_code = :jc OR j.id::text = :jc) AND ev.id::text = :evid
                """
                ),
                {"jc": job_code, "evid": evidence_id},
            )
        )
        .mappings()
        .first()
    )
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Extraction evidence item not found")

    new_val = payload.corrected_value.strip() if payload.corrected_value is not None and payload.corrected_value.strip() else row["extracted_value_text"]
    updated = (
        (
            await db.execute(
                text(
                    """
                UPDATE public.product_extraction_evidence
                SET verification_status = :vstatus,
                    extracted_value_text = :vtext,
                    reviewer_user_id = :uid,
                    reviewer_note = :rnote,
                    verified_at = now()
                WHERE id = :evid
                RETURNING id, field_key, extracted_value_text, verification_status, reviewer_note, verified_at
                """
                ),
                {
                    "vstatus": payload.verification_status,
                    "vtext": new_val,
                    "uid": str(admin.user_id),
                    "rnote": payload.reviewer_note,
                    "evid": str(row["id"]),
                },
            )
        )
        .mappings()
        .one()
    )

    if payload.corrected_value is not None and payload.corrected_value.strip() and row["product_version_id"] is not None:
        scalar_text_map = {
            "uin": "uin",
            "product_type": "product_type",
            "plan_variant": "plan_variant",
            "death_benefit_summary": "death_benefit_summary",
            "maturity_benefit_summary": "maturity_benefit_summary",
            "grace_period_summary": "grace_period_summary",
            "revival_conditions": "revival_conditions",
            "surrender_provisions": "surrender_provisions",
            "loan_provisions": "loan_provisions",
            "tax_information": "tax_information",
        }
        col = scalar_text_map.get(str(row["field_key"]))
        if col:
            await db.execute(
                text(f"UPDATE public.product_versions SET {col} = :val WHERE id = :pvid"),
                {"val": new_val, "pvid": str(row["product_version_id"])},
            )

    await db.execute(
        text(
            """
            INSERT INTO public.audit_logs (
              actor_user_id, actor_role, actor_name, category, action_label,
              target_resource_id, reason, confirmation_verified
            )
            VALUES (
              :uid, 'admin'::public.app_role, :aname, 'ingestion_job',
              'Admin verified evidence field ' || :fkey || ' -> ' || :vst,
              :jc, :rnote, true
            )
            """
        ),
        {
            "uid": str(admin.user_id),
            "aname": f"admin:{str(admin.user_id)[:8]}",
            "fkey": str(row["field_key"]),
            "vst": payload.verification_status,
            "jc": job_code,
            "rnote": payload.reviewer_note,
        },
    )
    return dict(updated)


@router.post("/olostep-crawl", status_code=status.HTTP_201_CREATED)
async def run_olostep_ingestion_crawl(
    payload: OlostepCrawlRequest,
    admin_or_ops: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Crawl official Indian insurer source & brochure PDFs, archive documents, and stage with field evidence."""
    try:
        validate_permitted_source_url(payload.source_url)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc

    scrape_id: str | None = None

    async def _tracked_fetcher(url: str, api_key: str) -> dict[str, object]:
        nonlocal scrape_id
        data = await fetch_olostep_scrape(url=url, api_key=api_key)
        scrape_id = str(data.get("scrape_id") or data.get("id") or "olostep-v1")
        if "source_url" not in data:
            data["source_url"] = url
        return data

    try:
        extracted, fetch_warnings = await ingest_official_source_with_documents(
            source_url=payload.source_url,
            insurer_name=payload.insurer_name,
            product_name=payload.product_name,
            category=payload.category,
            olostep_api_key=settings.olostep_api_key,
            scrape_fetcher=_tracked_fetcher,
            fetch_pdfs=payload.fetch_pdfs,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    archived_storage_path: str | None = None
    if extracted.primary_pdf_bytes is not None:
        candidate_path = f"catalog/{extracted.product_code}/{extracted.checksum[:16]}.pdf"
        uploaded = await _upload_archived_pdf_if_live(
            settings=settings,
            storage_path=candidate_path,
            pdf_bytes=extracted.primary_pdf_bytes,
        )
        if uploaded:
            archived_storage_path = candidate_path

    meta = extracted.insurer_metadata or {}
    ins_row = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.insurers (
                  insurer_code, display_name, short_code, category,
                  regulatory_ref, readiness_state, supported_categories,
                  freshness_note, is_synthetic_fixture, data_origin,
                  legal_name, brand_name, website_url, company_description,
                  contact_details, source_urls, last_checked_at
                )
                VALUES (
                  :icode, :iname, :scode, 'official_indian_insurer',
                  :regref, 'on_hold', ARRAY[CAST(:cat AS public.product_category)],
                  :fnote, false, 'live_verified',
                  :legal, :brand, :weburl, :compdesc,
                  CAST(:cdetails AS jsonb), :surls, now()
                )
                ON CONFLICT (insurer_code) DO UPDATE
                  SET category = 'official_indian_insurer',
                      regulatory_ref = COALESCE(EXCLUDED.regulatory_ref, public.insurers.regulatory_ref),
                      legal_name = COALESCE(EXCLUDED.legal_name, public.insurers.legal_name),
                      brand_name = COALESCE(EXCLUDED.brand_name, public.insurers.brand_name),
                      website_url = COALESCE(EXCLUDED.website_url, public.insurers.website_url),
                      company_description = COALESCE(EXCLUDED.company_description, public.insurers.company_description),
                      contact_details = EXCLUDED.contact_details,
                      source_urls = EXCLUDED.source_urls,
                      freshness_note = EXCLUDED.freshness_note,
                      last_checked_at = now(),
                      updated_at = now()
                RETURNING id
                """
                ),
                {
                    "icode": extracted.insurer_code,
                    "iname": extracted.insurer_name[:120],
                    "scode": extracted.insurer_code.replace("ins-", "").replace("olo-", "").upper()[:10] or "INS",
                    "regref": str(meta.get("regulatory_ref") or extracted.source_url),
                    "cat": extracted.category,
                    "fnote": f"Staged via Olostep ({extracted.checksum[:12]}); requires Admin verification.",
                    "legal": str(meta.get("legal_name") or extracted.insurer_name),
                    "brand": str(meta.get("brand_name") or extracted.insurer_name),
                    "weburl": str(meta.get("website_url") or extracted.source_url),
                    "compdesc": str(meta.get("company_description") or f"Verified source: {extracted.source_url}"),
                    "cdetails": json.dumps(meta.get("contact_details") or {}),
                    "surls": (
                        list(raw_surls)
                        if isinstance(raw_surls := meta.get("source_urls"), (list, tuple))
                        else [extracted.source_url]
                    ),
                },
            )
        )
        .mappings()
        .one()
    )

    prev_pv = (
        (
            await db.execute(
                text(
                    """
                SELECT pv.checksum
                FROM public.product_versions pv
                JOIN public.insurance_products p ON p.id = pv.product_id
                WHERE p.product_code = :pcode AND pv.is_current = true
                ORDER BY pv.created_at DESC
                LIMIT 1
                """
                ),
                {"pcode": extracted.product_code},
            )
        )
        .mappings()
        .first()
    )
    is_duplicate = prev_pv is not None and prev_pv["checksum"] == extracted.checksum
    diff_detected = prev_pv is not None and prev_pv["checksum"] != extracted.checksum

    duplicate_of_pid: str | None = None
    conflict_notes: list[str] = list(fetch_warnings)
    if extracted.uin:
        uin_dup = (
            (
                await db.execute(
                    text(
                        """
                    SELECT p.id, p.product_code, p.product_name
                    FROM public.product_versions pv
                    JOIN public.insurance_products p ON p.id = pv.product_id
                    WHERE pv.uin = :uin AND p.product_code <> :pcode
                    LIMIT 1
                    """
                    ),
                    {"uin": extracted.uin, "pcode": extracted.product_code},
                )
            )
            .mappings()
            .first()
        )
        if uin_dup is not None:
            duplicate_of_pid = str(uin_dup["id"])
            conflict_notes.append(
                f"Detected existing product '{uin_dup['product_name']}' ({uin_dup['product_code']}) "
                f"with identical UIN {extracted.uin}."
            )

    prod_row = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.insurance_products (
                  product_code, insurer_id, product_name, category,
                  publication_state, is_synthetic_fixture, data_origin
                )
                VALUES (
                  :pcode, :iid, :pname, CAST(:cat AS public.product_category),
                  'under_review', false, 'live_verified'
                )
                ON CONFLICT (product_code) DO UPDATE
                  SET product_name = EXCLUDED.product_name,
                      publication_state = CASE
                        WHEN :diff THEN 'under_review'::public.publication_state
                        ELSE public.insurance_products.publication_state
                      END,
                      last_audited_at = now()
                RETURNING id, publication_state::text AS publication_state
                """
                ),
                {
                    "pcode": extracted.product_code,
                    "iid": str(ins_row["id"]),
                    "pname": extracted.product_name,
                    "cat": extracted.category,
                    "diff": diff_detected,
                },
            )
        )
        .mappings()
        .one()
    )

    pv_id_str: str | None = None
    if not is_duplicate:
        await db.execute(
            text("UPDATE public.product_versions SET is_current = false WHERE product_id = :pid"),
            {"pid": str(prod_row["id"])},
        )
        pv_inserted = (
            (
                await db.execute(
                    text(
                        """
                        INSERT INTO public.product_versions (
                          product_id, product_version, min_entry_age, max_entry_age, max_maturity_age,
                          min_sum_assured_inr, max_sum_assured_inr, min_tenure_years, max_tenure_years,
                          key_benefits, key_exclusions, limitations, provenance_tier,
                          publisher, source_url, document_title, checksum, review_status, is_current,
                          uin, product_type, plan_variant, brochure_url, policy_wording_url,
                          prospectus_url, pid_url, archived_document_path, archived_document_checksum,
                          premium_payment_term_summary, premium_payment_frequencies, premium_payment_options,
                          death_benefit_summary, maturity_benefit_summary, bonus_info,
                          riders_available, rider_eligibility_summary, conditions_summary,
                          surrender_provisions, loan_provisions, grace_period_summary,
                          revival_conditions, tax_information, premium_notes,
                          availability_conditions, is_quote_api_supported, variant_options
                        )
                        VALUES (
                          :pid, :pver, :mina, :maxa, :maxm, :mins, :maxs, :mint, :maxt,
                          :ben, :exc, :lim, 'document_extracted',
                          :pub, :surl, :dtitle, :cksum, 'requires_human_review', true,
                          :uin, :ptype, :pvar, :burl, :pwurl,
                          :prurl, :pidurl, :archpath, :archck,
                          :pptsum, :ppfreqs, :ppopts,
                          :dsum, :msum, :binfo,
                          CAST(:riders AS jsonb), :rsum, :cond,
                          :surr, :loan, :grace,
                          :rev, :tax, :pnotes,
                          :avail, :qsup, CAST(:vopts AS jsonb)
                        )
                        ON CONFLICT (product_id, product_version) DO UPDATE
                          SET is_current = true,
                              uin = COALESCE(EXCLUDED.uin, public.product_versions.uin),
                              brochure_url = COALESCE(EXCLUDED.brochure_url, public.product_versions.brochure_url),
                              archived_document_path = COALESCE(EXCLUDED.archived_document_path, public.product_versions.archived_document_path)
                        RETURNING id
                        """
                    ),
                    {
                        "pid": str(prod_row["id"]),
                        "pver": extracted.product_version,
                        "mina": extracted.min_entry_age,
                        "maxa": extracted.max_entry_age,
                        "maxm": extracted.max_maturity_age,
                        "mins": extracted.min_sum_assured_inr,
                        "maxs": extracted.max_sum_assured_inr,
                        "mint": extracted.min_tenure_years,
                        "maxt": extracted.max_tenure_years,
                        "ben": extracted.key_benefits,
                        "exc": extracted.key_exclusions,
                        "lim": extracted.limitations,
                        "pub": extracted.publisher,
                        "surl": extracted.source_url,
                        "dtitle": extracted.document_title,
                        "cksum": extracted.checksum,
                        "uin": extracted.uin,
                        "ptype": extracted.product_type,
                        "pvar": extracted.plan_variant,
                        "burl": extracted.brochure_url,
                        "pwurl": extracted.policy_wording_url,
                        "prurl": extracted.prospectus_url,
                        "pidurl": extracted.pid_url,
                        "archpath": archived_storage_path,
                        "archck": extracted.primary_pdf_checksum,
                        "pptsum": extracted.premium_payment_term_summary,
                        "ppfreqs": extracted.premium_payment_frequencies,
                        "ppopts": extracted.premium_payment_options,
                        "dsum": extracted.death_benefit_summary,
                        "msum": extracted.maturity_benefit_summary,
                        "binfo": extracted.bonus_info,
                        "riders": json.dumps(extracted.riders_available),
                        "rsum": extracted.rider_eligibility_summary,
                        "cond": extracted.conditions_summary,
                        "surr": extracted.surrender_provisions,
                        "loan": extracted.loan_provisions,
                        "grace": extracted.grace_period_summary,
                        "rev": extracted.revival_conditions,
                        "tax": extracted.tax_information,
                        "pnotes": extracted.premium_notes,
                        "avail": extracted.availability_conditions,
                        "qsup": extracted.is_quote_api_supported,
                        "vopts": json.dumps(extracted.variant_options),
                    },
                )
            )
            .mappings()
            .first()
        )
        if pv_inserted is not None:
            pv_id_str = str(pv_inserted["id"])
    else:
        existing_pv = (
            (
                await db.execute(
                    text(
                        "SELECT id FROM public.product_versions WHERE product_id = :pid AND is_current = true LIMIT 1"
                    ),
                    {"pid": str(prod_row["id"])},
                )
            )
            .mappings()
            .first()
        )
        if existing_pv is not None:
            pv_id_str = str(existing_pv["id"])

    payload_snapshot = {
        "product_code": extracted.product_code,
        "product_name": extracted.product_name,
        "insurer_name": extracted.insurer_name,
        "uin": extracted.uin,
        "product_type": extracted.product_type,
        "min_entry_age": extracted.min_entry_age,
        "max_entry_age": extracted.max_entry_age,
        "max_maturity_age": extracted.max_maturity_age,
        "min_tenure_years": extracted.min_tenure_years,
        "max_tenure_years": extracted.max_tenure_years,
        "min_sum_assured_inr": str(extracted.min_sum_assured_inr),
        "brochure_url": extracted.brochure_url,
        "policy_wording_url": extracted.policy_wording_url,
        "pid_url": extracted.pid_url,
        "pdf_urls": extracted.pdf_urls,
        "variants": extracted.variant_options,
        "riders": extracted.riders_available,
        "is_quote_api_supported": extracted.is_quote_api_supported,
        "raw_excerpt": extracted.raw_excerpt[:1000],
    }

    job_code = f"olo-job-{secrets.token_hex(5)}"
    job_row = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.ingestion_jobs (
                  job_code, insurer_id, product_id, product_version_id,
                  source_title, source_url, provider,
                  pipeline_stage, parser_version, checksum, freshness_status,
                  diff_detected, review_disposition, data_origin,
                  extracted_payload_json, archived_document_path, archived_pdf_urls,
                  detected_uin, duplicate_of_product_id, conflict_notes
                )
                VALUES (
                  :jcode, :iid, CAST(:pid AS uuid), CAST(:pvid AS uuid),
                  :stitle, :surl, 'olostep',
                  'requires_review', :pver, :cksum,
                  CASE WHEN :diff THEN 'stale_review_needed' ELSE 'fresh' END,
                  :diff, 'pending_review', 'live_verified',
                  CAST(:pjson AS jsonb), :archpath, :archurls,
                  :uin, CAST(:dup_pid AS uuid), :cnotes
                )
                RETURNING id, job_code, freshness_status, review_disposition
                """
                ),
                {
                    "jcode": job_code,
                    "iid": str(ins_row["id"]),
                    "pid": str(prod_row["id"]),
                    "pvid": pv_id_str,
                    "stitle": extracted.product_name,
                    "surl": extracted.source_url,
                    "pver": extracted.parser_version[:64],
                    "cksum": extracted.checksum,
                    "diff": diff_detected,
                    "pjson": json.dumps(payload_snapshot),
                    "archpath": archived_storage_path,
                    "archurls": extracted.pdf_urls,
                    "uin": extracted.uin,
                    "dup_pid": duplicate_of_pid,
                    "cnotes": conflict_notes,
                },
            )
        )
        .mappings()
        .one()
    )

    for ev in extracted.field_evidence:
        await db.execute(
            text(
                """
                INSERT INTO public.product_extraction_evidence (
                  ingestion_job_id, product_version_id, field_key, extracted_value_text,
                  source_url, document_name, page_number, section_ref,
                  supporting_text, extraction_method, confidence, verification_status
                )
                VALUES (
                  :jid, CAST(:pvid AS uuid), :fkey, :val,
                  :surl, :dname, :pg, :sref,
                  :stext, :emeth, :conf, :vstat
                )
                """
            ),
            {
                "jid": str(job_row["id"]),
                "pvid": pv_id_str,
                "fkey": ev.field_key,
                "val": ev.extracted_value_text,
                "surl": ev.source_url,
                "dname": extracted.primary_pdf_filename or ev.source_document_type,
                "pg": ev.page_number,
                "sref": ev.section_ref or "Unlocated Section",
                "stext": ev.supporting_text or "Not matched in extracted official source text; marked Unknown for Admin verification.",
                "emeth": ev.extraction_method,
                "conf": Decimal(f"{ev.confidence:.3f}"),
                "vstat": ev.verification_status,
            },
        )

    await db.execute(
        text(
            """
            INSERT INTO public.audit_logs (
              actor_user_id, actor_role, actor_name, category, action_label,
              target_resource_id, reason, confirmation_verified
            )
            VALUES (
              :uid, CAST(:arole AS public.app_role), :aname, 'ingestion_job',
              'Olostep Ingestion Crawl & Document Evidence Staged', :pcode,
              'Official Indian source crawled and archived with field-level evidence; held in under_review pending Admin verification.',
              true
            )
            """
        ),
        {
            "uid": str(admin_or_ops.user_id),
            "arole": admin_or_ops.role,
            "aname": f"{admin_or_ops.role}:{str(admin_or_ops.user_id)[:8]}",
            "pcode": extracted.product_code,
        },
    )

    return {
        "job_id": str(job_row["id"]),
        "job_code": job_row["job_code"],
        "scrape_id": scrape_id or "pdf-direct",
        "product_code": extracted.product_code,
        "publication_state": prod_row["publication_state"],
        "detected_uin": extracted.uin,
        "checksum": extracted.checksum,
        "archived_document_path": archived_storage_path,
        "evidence_count": len(extracted.field_evidence),
        "duplicate_of_product_id": duplicate_of_pid,
        "conflict_notes": conflict_notes,
        "deduplicated": is_duplicate,
        "diff_detected": diff_detected,
        "freshness_status": job_row["freshness_status"],
        "review_disposition": job_row["review_disposition"],
        "data_origin": "live_verified",
    }


@router.post("/jobs/{job_code}/review")
async def review_olostep_ingestion_job(
    job_code: str,
    payload: IngestionReviewRequest,
    admin: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Admin-only gate: approve ONLY after validating evidence status and provenance."""
    job = (
        (
            await db.execute(
                text(
                    """
                    SELECT id, insurer_id, product_id, product_version_id, source_url, checksum, conflict_notes
                    FROM public.ingestion_jobs WHERE job_code = :jc OR id::text = :jc
                    """
                ),
                {"jc": job_code},
            )
        )
        .mappings()
        .first()
    )
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ingestion job not found")

    if payload.action == "approve_and_publish":
        blocked_ev = (
            await db.execute(
                text(
                    """
                    SELECT COUNT(*)
                    FROM public.product_extraction_evidence
                    WHERE ingestion_job_id = :jid AND verification_status IN ('rejected', 'conflicting')
                    """
                ),
                {"jid": str(job["id"])},
            )
        ).scalar_one()
        if int(blocked_ev or 0) > 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Publication blocked: resolve rejected or conflicting extraction evidence fields before publishing.",
            )

        target_pid = str(job["product_id"]) if job["product_id"] else None
        target_pvid = str(job["product_version_id"]) if job["product_version_id"] else None
        if not target_pid:
            matched = (
                (
                    await db.execute(
                        text(
                            "SELECT pv.product_id, pv.id AS pv_id FROM public.product_versions pv WHERE pv.checksum = :ck AND pv.source_url = :surl LIMIT 1"
                        ),
                        {"ck": job["checksum"], "surl": job["source_url"]},
                    )
                )
                .mappings()
                .first()
            )
            if matched is None:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Ingestion job is not linked to a verified product record.",
                )
            target_pid = str(matched["product_id"])
            target_pvid = str(matched["pv_id"])

        await db.execute(
            text(
                """
                UPDATE public.product_extraction_evidence
                SET verification_status = 'verified',
                    reviewer_user_id = :uid,
                    reviewer_note = COALESCE(reviewer_note, :rat),
                    verified_at = now()
                WHERE ingestion_job_id = :jid AND verification_status = 'pending_review'
                """
            ),
            {"uid": str(admin.user_id), "rat": payload.rationale, "jid": str(job["id"])},
        )

        if target_pvid:
            await db.execute(
                text(
                    """
                    UPDATE public.product_versions
                    SET review_status = 'verified',
                        provenance_tier = 'officially_verified',
                        is_current = true
                    WHERE product_id = CAST(:pid AS uuid) AND id = CAST(:pvid AS uuid)
                    """
                ),
                {"pid": target_pid, "pvid": target_pvid},
            )
        else:
            await db.execute(
                text(
                    """
                    UPDATE public.product_versions
                    SET review_status = 'verified',
                        provenance_tier = 'officially_verified'
                    WHERE product_id = CAST(:pid AS uuid) AND is_current = true
                    """
                ),
                {"pid": target_pid},
            )

        prod_row = (
            (
                await db.execute(
                    text(
                        """
                    UPDATE public.insurance_products
                    SET publication_state = 'published_live',
                        last_audited_at = now()
                    WHERE id = CAST(:pid AS uuid) AND is_synthetic_fixture = false
                    RETURNING product_code, publication_state::text AS publication_state
                    """
                    ),
                    {"pid": target_pid},
                )
            )
            .mappings()
            .first()
        )
        if job["insurer_id"] is not None:
            await db.execute(
                text(
                    """
                    UPDATE public.insurers
                    SET readiness_state = 'verified_live',
                        verified_at = now(),
                        freshness_note = 'Admin-verified official Indian insurer profile and product wording.'
                    WHERE id = :iid AND is_synthetic_fixture = false
                    """
                ),
                {"iid": str(job["insurer_id"])},
            )
        disp = "approved_published"
        stage = "completed"
    else:
        prod_row = None
        disp = "rejected_stale"
        stage = "requires_review"

    await db.execute(
        text(
            """
            UPDATE public.ingestion_jobs
            SET review_disposition = :disp, pipeline_stage = CAST(:stg AS public.policylens_extraction_status)
            WHERE id = :jid
            """
        ),
        {"disp": disp, "stg": stage, "jid": str(job["id"])},
    )

    await db.execute(
        text(
            """
            INSERT INTO public.audit_logs (
              actor_user_id, actor_role, actor_name, category, action_label,
              target_resource_id, reason, confirmation_verified
            )
            VALUES (
              :uid, 'admin'::public.app_role, :aname, 'ingestion_job',
              'Admin reviewed ingestion job (' || :disp || ')', :jc, :rat, true
            )
            """
        ),
        {
            "uid": str(admin.user_id),
            "aname": f"admin:{str(admin.user_id)[:8]}",
            "disp": disp,
            "jc": job_code,
            "rat": payload.rationale,
        },
    )
    await db.execute(
        text(
            """
            INSERT INTO public.outbox_events (
              idempotency_key, aggregate_type, aggregate_id, event_type,
              channel, template_key, recipient_user_id, status, payload
            )
            VALUES (
              :ikey, 'ingestion_job', :jid, 'ingestion.job_completed',
              'in_app', 'olostep_ingestion_reviewed', :uid, 'pending',
              CAST(:pjson AS jsonb)
            )
            ON CONFLICT (idempotency_key) DO NOTHING
            """
        ),
        {
            "ikey": f"olostep-rev-{job['id']}-{disp}",
            "jid": str(job["id"]),
            "uid": str(admin.user_id),
            "pjson": json.dumps({"job_code": job_code, "disposition": disp}),
        },
    )

    return {
        "job_code": job_code,
        "review_disposition": disp,
        "published_product": dict(prod_row) if prod_row else None,
    }


@router.post("/jobs/{job_code}/retry")
async def retry_olostep_ingestion_job(
    job_code: str,
    admin_or_ops: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Re-crawl the source URL of an existing Olostep ingestion job."""
    job = (
        (
            await db.execute(
                text(
                    "SELECT source_url, source_title FROM public.ingestion_jobs WHERE job_code = :jc OR id::text = :jc"
                ),
                {"jc": job_code},
            )
        )
        .mappings()
        .first()
    )
    if job is None or not job["source_url"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Retryable Olostep job not found")
    return await run_olostep_ingestion_crawl(
        OlostepCrawlRequest(source_url=str(job["source_url"]), product_name=str(job["source_title"])[:140]),
        admin_or_ops,
        db,
        settings,
    )


@router.post("/schedule-refresh")
async def trigger_scheduled_olostep_refresh(
    admin_or_ops: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Execute scheduled Olostep crawl across permitted regulator/insurer targets."""
    results: list[dict[str, object]] = []
    for src_url, ins_name in DEFAULT_SCHEDULED_SOURCES:
        try:
            results.append(
                await run_olostep_ingestion_crawl(
                    OlostepCrawlRequest(source_url=src_url, insurer_name=ins_name),
                    admin_or_ops,
                    db,
                    settings,
                )
            )
        except HTTPException as exc:
            results.append({"source_url": src_url, "insurer_name": ins_name, "error": exc.detail})
    return {"refreshed": len(results), "jobs": results}
