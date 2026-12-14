"""Admin Olostep Official Insurer Crawl, Change Detection & Publication Review Endpoints (`OPS-002`)."""

from __future__ import annotations

import json
import secrets
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.deps import get_rls_session, require_roles
from app.core.security import AuthenticatedPrincipal
from app.services.olostep_ingestion import (
    DEFAULT_SCHEDULED_SOURCES,
    extract_structured_product_from_markdown,
    fetch_olostep_scrape,
    validate_permitted_source_url,
)

router = APIRouter(prefix="/admin/ingestion", tags=["olostep-ingestion"])


class OlostepCrawlRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    source_url: str = Field(..., min_length=12, max_length=500)
    insurer_name: str = Field(default="IRDAI / Permitted Indian Life Insurer", min_length=3, max_length=140)
    product_name: str | None = Field(default=None, max_length=140)
    category: Literal["pure_term", "term_return_of_premium", "whole_life", "savings_hybrid"] = "pure_term"


class IngestionReviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: Literal["approve_and_publish", "reject_stale"]
    rationale: str = Field(..., min_length=15, max_length=500)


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
                SELECT id, job_code, insurer_id, source_title, source_url, provider,
                       pipeline_stage::text AS pipeline_stage, parser_version, checksum,
                       freshness_status, diff_detected, review_disposition,
                       data_origin::text AS data_origin, created_at, updated_at
                FROM public.ingestion_jobs
                ORDER BY created_at DESC
                LIMIT 50
                """
                )
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.post("/olostep-crawl", status_code=status.HTTP_201_CREATED)
async def run_olostep_ingestion_crawl(
    payload: OlostepCrawlRequest,
    admin_or_ops: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin", "ops"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Crawl permitted public source via Olostep, normalize, detect diffs, and stage under_review."""
    try:
        validate_permitted_source_url(payload.source_url)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc

    try:
        scraped = await fetch_olostep_scrape(api_key=settings.olostep_api_key, url=payload.source_url)
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    extracted = extract_structured_product_from_markdown(
        markdown=str(scraped["markdown_content"]),
        source_url=str(scraped["source_url"]),
        insurer_name=payload.insurer_name,
        product_name=payload.product_name,
        category=payload.category,
        html=str(scraped.get("html_content") or ""),
        brochure_text=str(scraped.get("brochure_text") or ""),
    )

    ins_row = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.insurers (
                  insurer_code, display_name, short_code, category,
                  regulatory_ref, readiness_state, supported_categories,
                  freshness_note, is_synthetic_fixture, data_origin
                )
                VALUES (
                  :icode, :iname, :scode, 'india_readiness_slot',
                  :surl, 'on_hold', ARRAY[CAST(:cat AS public.product_category)],
                  'Olostep extracted source awaiting Admin verification', false, 'live_verified'
                )
                ON CONFLICT (insurer_code) DO UPDATE
                  SET freshness_note = EXCLUDED.freshness_note,
                      updated_at = now()
                RETURNING id
                """
                ),
                {
                    "icode": extracted.insurer_code,
                    "iname": extracted.insurer_name[:120],
                    "scode": extracted.insurer_code.replace("olo-", "").upper()[:10] or "OLO",
                    "surl": extracted.source_url,
                    "cat": extracted.category,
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
                          product_id, product_version, min_entry_age, max_entry_age,
                          min_sum_assured_inr, max_sum_assured_inr, min_tenure_years, max_tenure_years,
                          key_benefits, key_exclusions, limitations, provenance_tier,
                          publisher, source_url, document_title, checksum, review_status, is_current
                        )
                        VALUES (
                          :pid, :pver, :mina, :maxa, :mins, :maxs, :mint, :maxt,
                          :ben, :exc, :lim, 'document_extracted',
                          :pub, :surl, :dtitle, :cksum, 'requires_human_review', true
                        )
                        ON CONFLICT (product_id, product_version) DO UPDATE
                          SET is_current = true
                        RETURNING id
                        """
                    ),
                    {
                        "pid": str(prod_row["id"]),
                        "pver": extracted.product_version,
                        "mina": extracted.min_entry_age,
                        "maxa": extracted.max_entry_age,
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
                  diff_detected, review_disposition, data_origin
                )
                VALUES (
                  :jcode, :iid, CAST(:pid AS uuid), CAST(:pvid AS uuid),
                  :stitle, :surl, 'olostep',
                  'requires_review', 'olostep-v2-norm-1.0', :cksum,
                  CASE WHEN :diff THEN 'stale_review_needed' ELSE 'fresh' END,
                  :diff, 'pending_review', 'live_verified'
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
                    "cksum": extracted.checksum,
                    "diff": diff_detected,
                },
            )
        )
        .mappings()
        .one()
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
              'Olostep Ingestion Crawl Staged', :pcode,
              'Permitted public URL scraped via Olostep; held in under_review pending admin verification.',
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
        "scrape_id": scraped["scrape_id"],
        "product_code": extracted.product_code,
        "publication_state": prod_row["publication_state"],
        "checksum": extracted.checksum,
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
    """Admin-only gate: approve ONLY the exact product & version linked to this ingestion job."""
    job = (
        (
            await db.execute(
                text(
                    "SELECT id, insurer_id, product_id, product_version_id, source_url, checksum FROM public.ingestion_jobs WHERE job_code = :jc OR id::text = :jc"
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

        if target_pvid:
            await db.execute(
                text(
                    """
                    UPDATE public.product_versions
                    SET review_status = 'verified'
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
                    SET review_status = 'verified'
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
                    SET publication_state = 'published_live'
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
    admin_or_ops: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin", "ops"))],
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
    admin_or_ops: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin", "ops"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Execute scheduled Olostep crawl across permitted regulator/insurer targets."""
    results: list[dict[str, object]] = []
    for src_url, ins_name in DEFAULT_SCHEDULED_SOURCES:
        results.append(
            await run_olostep_ingestion_crawl(
                OlostepCrawlRequest(source_url=src_url, insurer_name=ins_name),
                admin_or_ops,
                db,
                settings,
            )
        )
    return {"refreshed": len(results), "jobs": results}
