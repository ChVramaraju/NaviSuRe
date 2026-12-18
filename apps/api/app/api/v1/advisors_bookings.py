"""Verified Advisor Discovery & Transactional 409-Guarded Appointments (`ADV-*`)."""

from __future__ import annotations

import base64
import hashlib
import json
import re
import secrets
from datetime import datetime
from pathlib import Path
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, ProgrammingError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import open_service_session
from app.core.deps import get_current_principal, get_public_session, get_rls_session, require_roles
from app.core.security import AuthenticatedPrincipal

router = APIRouter(tags=["advisors-and-appointments"])


class AppointmentBookRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    advisor_id: str
    slot_id: str
    topic: str = Field(default="Life protection planning session", min_length=3, max_length=200)
    preferred_language: Literal["en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"] = "en"
    meeting_mode: Literal[
        "video_preview",
        "phone_preview",
        "in_person_preview",
        "video_live",
        "phone_live",
        "in_person_live",
    ] = "video_preview"
    customer_notes: str = Field(default="", max_length=500)
    share_financial_gap_summary: bool = False
    share_horizon_and_dependents: bool = False
    share_shortlisted_plans: bool = False


@router.get("/advisors")
async def list_verified_advisors(
    db: Annotated[AsyncSession, Depends(get_public_session)],
) -> list[dict[str, object]]:
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT id, advisor_code, full_name, city_region, verification_stage::text AS verification_stage,
                       specializations, languages, years_experience, guidance_approach,
                       synthetic_bio, is_synthetic_fixture
                FROM public.advisors
                ORDER BY advisor_code
                """
                )
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.get("/advisors/{advisor_id}/slots")
async def list_advisor_open_slots(
    advisor_id: str,
    db: Annotated[AsyncSession, Depends(get_public_session)],
) -> list[dict[str, object]]:
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT s.id, s.slot_code, s.starts_at, s.ends_at, s.is_booked
                FROM public.advisor_availability_slots s
                WHERE (s.advisor_id::text = :aid OR s.advisor_id = (SELECT id FROM public.advisors WHERE advisor_code = :aid))
                  AND s.is_booked = false
                ORDER BY s.starts_at
                """
                ),
                {"aid": advisor_id},
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


async def _book_slot_transactional_fallback(
    principal: AuthenticatedPrincipal,
    payload: AppointmentBookRequest,
    settings: Settings,
) -> dict[str, object]:
    """Atomic slot reservation fallback when Supabase `book_advisor_slot` hits extensions search_path."""
    async with open_service_session(settings) as svc_db:
        adv_row = (
            await svc_db.execute(
                text(
                    "SELECT verification_stage::text AS stage FROM public.advisors WHERE id = CAST(:aid AS uuid)"
                ),
                {"aid": payload.advisor_id},
            )
        ).mappings().first()
        if adv_row is None or adv_row["stage"] != "verified":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Advisor is not verified for public booking.",
            )

        slot_row = (
            await svc_db.execute(
                text(
                    """
                    SELECT id, starts_at, ends_at, is_booked
                    FROM public.advisor_availability_slots
                    WHERE id = CAST(:sid AS uuid) AND advisor_id = CAST(:aid AS uuid)
                    FOR UPDATE
                    """
                ),
                {"sid": payload.slot_id, "aid": payload.advisor_id},
            )
        ).mappings().first()
        if slot_row is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Availability slot does not exist for advisor.",
            )
        if bool(slot_row["is_booked"]):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Selected advisor slot was just booked by another customer.",
            )

        appt_code = f"appt-{secrets.token_hex(6)}"
        appt_id = str(
            (
                await svc_db.execute(
                    text(
                        """
                        INSERT INTO public.appointments (
                          appointment_code, customer_user_id, advisor_id, slot_id,
                          starts_at, ends_at, status, connection_status, meeting_mode,
                          topic, preferred_language, customer_notes,
                          share_financial_gap_summary, share_horizon_and_dependents,
                          share_shortlisted_plans, data_origin
                        )
                        VALUES (
                          :acode, CAST(:uid AS uuid), CAST(:aid AS uuid), CAST(:sid AS uuid),
                          :s_at, :e_at, 'requested'::public.appointment_status, 'request_submitted',
                          CAST(:mode AS public.appointment_meeting_mode),
                          :topic, CAST(:lang AS public.supported_locale), :notes,
                          :sh_gap, :sh_hor, :sh_short, 'live_verified'
                        )
                        RETURNING id
                        """
                    ),
                    {
                        "acode": appt_code,
                        "uid": str(principal.user_id),
                        "aid": payload.advisor_id,
                        "sid": payload.slot_id,
                        "s_at": slot_row["starts_at"],
                        "e_at": slot_row["ends_at"],
                        "mode": payload.meeting_mode,
                        "topic": payload.topic,
                        "lang": payload.preferred_language,
                        "notes": payload.customer_notes,
                        "sh_gap": payload.share_financial_gap_summary,
                        "sh_hor": payload.share_horizon_and_dependents,
                        "sh_short": payload.share_shortlisted_plans,
                    },
                )
            ).scalar_one()
        )
        await svc_db.execute(
            text(
                "UPDATE public.advisor_availability_slots SET is_booked = true WHERE id = CAST(:sid AS uuid)"
            ),
            {"sid": payload.slot_id},
        )
        await svc_db.execute(
            text(
                """
                INSERT INTO public.appointment_events (appointment_id, actor_user_id, event_type, summary)
                VALUES (CAST(:apid AS uuid), CAST(:uid AS uuid), 'requested', 'Customer requested advisor slot cleanly.')
                """
            ),
            {"apid": appt_id, "uid": str(principal.user_id)},
        )
        await svc_db.execute(
            text(
                """
                INSERT INTO public.outbox_events (
                  idempotency_key, aggregate_type, aggregate_id, event_type,
                  channel, template_key, recipient_user_id, status, payload
                )
                VALUES (
                  :ikey, 'appointment', CAST(:apid AS uuid), 'appointment.requested',
                  'in_app', 'appointment_requested_ist', CAST(:uid AS uuid), 'pending',
                  CAST(:pjson AS jsonb)
                )
                ON CONFLICT (idempotency_key) DO NOTHING
                """
            ),
            {
                "ikey": f"appt-req-{appt_id}",
                "apid": appt_id,
                "uid": str(principal.user_id),
                "pjson": json.dumps({"appointment_code": appt_code, "slot_id": payload.slot_id}),
            },
        )
        row = (
            (
                await svc_db.execute(
                    text(
                        """
                    SELECT id, appointment_code, advisor_id, slot_id, starts_at, ends_at,
                           status::text AS status, meeting_mode::text AS meeting_mode, topic
                    FROM public.appointments
                    WHERE id = CAST(:apid AS uuid)
                    """
                    ),
                    {"apid": appt_id},
                )
            )
            .mappings()
            .one()
        )
        return dict(row)


@router.post("/appointments/book", status_code=status.HTTP_201_CREATED)
async def book_appointment(
    payload: AppointmentBookRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Execute ACID slot lock (`book_advisor_slot`) returning real 409 on race conflicts."""
    appt_id: object | None = None
    try:
        appt_id = (
            await db.execute(
                text(
                    """
                    SELECT public.book_advisor_slot(
                      CAST(:uid AS uuid),
                      CAST(:aid AS uuid),
                      CAST(:sid AS uuid),
                      :topic,
                      CAST(:lang AS public.supported_locale),
                      CAST(:mode AS public.appointment_meeting_mode),
                      :notes,
                      :sh_gap,
                      :sh_hor,
                      :sh_short
                    );
                    """
                ),
                {
                    "uid": str(principal.user_id),
                    "aid": payload.advisor_id,
                    "sid": payload.slot_id,
                    "topic": payload.topic,
                    "lang": payload.preferred_language,
                    "mode": payload.meeting_mode,
                    "notes": payload.customer_notes,
                    "sh_gap": payload.share_financial_gap_summary,
                    "sh_hor": payload.share_horizon_and_dependents,
                    "sh_short": payload.share_shortlisted_plans,
                },
            )
        ).scalar_one()
    except IntegrityError as exc:
        orig = exc.orig
        sqlstate = getattr(orig, "sqlstate", None) or getattr(
            getattr(orig, "__cause__", None), "sqlstate", None
        )
        if sqlstate == "23505":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Selected advisor slot was just booked by another customer.",
            ) from exc
        if sqlstate == "23514":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=str(orig).splitlines()[0],
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid booking parameters"
        ) from exc
    except (ProgrammingError, Exception) as exc:  # noqa: BLE001
        orig = getattr(exc, "orig", exc)
        sqlstate = getattr(orig, "sqlstate", None) or getattr(
            getattr(orig, "__cause__", None), "sqlstate", None
        )
        if sqlstate == "42883" or "gen_random_bytes" in str(orig):
            await db.rollback()
            return await _book_slot_transactional_fallback(principal, payload, get_settings())
        elif sqlstate == "42501":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail=str(orig).splitlines()[0]
            ) from exc
        elif sqlstate == "P0002":
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Availability slot not found"
            ) from exc
        else:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(orig).splitlines()[0]
            ) from exc

    row = (
        (
            await db.execute(
                text(
                    """
                SELECT id, appointment_code, advisor_id, slot_id, starts_at, ends_at,
                       status::text AS status, meeting_mode::text AS meeting_mode, topic
                FROM public.appointments
                WHERE id = :apid
                """
                ),
                {"apid": str(appt_id)},
            )
        )
        .mappings()
        .one()
    )
    return dict(row)


@router.get("/appointments")
async def list_my_appointments(
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> list[dict[str, object]]:
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT a.id, a.appointment_code, a.advisor_id, adv.advisor_code,
                       adv.full_name AS advisor_name, a.slot_id, a.starts_at, a.ends_at,
                       a.status::text AS status, a.connection_status, a.topic,
                       a.preferred_language::text AS preferred_language,
                       a.meeting_mode::text AS meeting_mode, a.customer_notes,
                       a.cancellation_reason, a.share_financial_gap_summary,
                       a.share_horizon_and_dependents, a.share_shortlisted_plans
                FROM public.appointments a
                JOIN public.advisors adv ON adv.id = a.advisor_id
                ORDER BY a.starts_at DESC
                """
                )
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.get("/appointments/{appointment_id}/brief")
async def get_advisor_consented_brief(
    appointment_id: str,
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Reads consent-enforced `advisor_consented_customer_briefs` security-barrier view."""
    row = (
        (
            await db.execute(
                text(
                    """
                SELECT appointment_id, appointment_code, customer_code, customer_display_name,
                       scheduled_starts_at, scheduled_ends_at, topic, preferred_language::text AS preferred_language,
                       meeting_mode::text AS meeting_mode, shared_financial_gap_summary,
                       shared_horizon_and_dependents, shared_shortlisted_plan_codes,
                       policylens_access_status, raw_ai_history_status
                FROM public.advisor_consented_customer_briefs
                WHERE appointment_id::text = :apid OR appointment_code = :apid
                """
                ),
                {"apid": appointment_id},
            )
        )
        .mappings()
        .first()
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Consented brief not accessible"
        )
    return dict(row)


class AdvisorOnboardingPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: str = Field(..., min_length=2, max_length=120)
    city_region: str = Field(..., min_length=2, max_length=120)
    credential_reference: str = Field(..., min_length=4, max_length=120)
    specializations: list[str] = Field(..., min_length=1, max_length=10)
    languages: list[Literal["en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"]] = Field(
        default=["en"]
    )
    years_experience: int = Field(..., ge=0, le=70)
    guidance_approach: str = Field(..., min_length=10, max_length=600)
    kyc_document_name: str = Field(..., min_length=3, max_length=160)
    kyc_document_b64: str | None = Field(default=None, max_length=4000000)


class AdvisorSlotCreatePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    starts_at: datetime
    ends_at: datetime


class AppointmentReschedulePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    new_slot_id: str
    reason: str = Field(default="Requested schedule adjustment", min_length=5, max_length=300)


class AppointmentCancelPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str = Field(..., min_length=5, max_length=300)


class AdvisorAppointmentDecisionPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["confirm", "decline", "complete"]
    note: str = Field(default="", max_length=400)


class AdvisorFollowUpPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    appointment_id: str
    summary_note: str = Field(..., min_length=10, max_length=2000)
    next_steps: list[str] = Field(default_factory=list, max_length=10)
    share_follow_up_with_customer: bool = False


def _sanitize_kyc_filename(doc_name: str) -> str:
    base = Path(doc_name.replace("\\", "/")).name
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._")
    return cleaned or "kyc_document.pdf"


def _validate_kyc_document_bytes(
    doc_name: str, b64_content: str | None
) -> tuple[str, str, bytes | None]:
    safe_name = _sanitize_kyc_filename(doc_name)
    if not b64_content:
        ck = hashlib.sha256(safe_name.encode("utf-8")).hexdigest()
        return f"kyc/pending/{ck[:16]}_{safe_name}", ck, None
    try:
        raw = base64.b64decode(b64_content, validate=True)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Invalid base64 encoding for KYC document.",
        ) from exc
    if not raw or len(raw) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="KYC document must be between 1 byte and 5 MB.",
        )
    valid_magic = (
        raw.startswith(b"%PDF-")
        or raw.startswith(b"PK\x03\x04")
        or raw.startswith(b"\x89PNG\r\n\x1a\n")
        or raw.startswith(b"\xff\xd8\xff")
    )
    if not valid_magic:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="KYC document content must match PDF, DOCX, PNG, or JPEG file signatures.",
        )
    ck = hashlib.sha256(raw).hexdigest()
    return f"kyc/{ck[:16]}_{safe_name}", ck, raw


async def _delete_storage_object_safe(settings: Settings, object_path: str) -> None:
    """Best-effort compensating deletion for an object uploaded by the current request."""
    if not object_path or "supabase.co" not in settings.supabase_url or not settings.supabase_service_role_key.strip():
        return
    try:
        async with httpx.AsyncClient(trust_env=False, timeout=10.0) as client:
            await client.delete(
                f"{settings.supabase_url.rstrip('/')}/storage/v1/object/policy-documents/{object_path}",
                headers={
                    "Authorization": f"Bearer {settings.supabase_service_role_key}",
                    "apikey": settings.supabase_service_role_key,
                },
            )
    except Exception as cleanup_exc:  # noqa: BLE001
        import logging as _logging

        _logging.getLogger(__name__).warning(
            "Compensating KYC storage cleanup failed (%s).", type(cleanup_exc).__name__
        )


@router.post("/advisor/onboarding", status_code=status.HTTP_201_CREATED)
async def submit_advisor_onboarding_kyc(
    payload: AdvisorOnboardingPayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Submit advisor credentials and KYC document; stores binary in private Storage when configured."""
    kyc_path, kyc_ck, raw_bytes = _validate_kyc_document_bytes(
        payload.kyc_document_name, payload.kyc_document_b64
    )
    if kyc_path is not None:
        kyc_path = f"kyc/{principal.user_id}/{kyc_path.removeprefix('kyc/')}"
    uploaded_kyc_path: str | None = None
    if (
        raw_bytes is not None
        and kyc_path is not None
        and "supabase.co" in settings.supabase_url
        and settings.supabase_service_role_key.strip()
    ):
        try:
            async with httpx.AsyncClient(trust_env=False, timeout=15.0) as client:
                st_res = await client.post(
                    f"{settings.supabase_url.rstrip('/')}/storage/v1/object/policy-documents/{kyc_path}",
                    headers={
                        "Authorization": f"Bearer {settings.supabase_service_role_key}",
                        "apikey": settings.supabase_service_role_key,
                        "Content-Type": "application/octet-stream",
                        "x-upsert": "true",
                    },
                    content=raw_bytes,
                )
                if st_res.status_code not in (200, 201):
                    raise HTTPException(
                        status_code=status.HTTP_502_BAD_GATEWAY,
                        detail="Failed to store advisor KYC document in private storage.",
                    )
                uploaded_kyc_path = kyc_path
        except HTTPException:
            raise
        except Exception as exc:  # noqa: BLE001
            import logging as _logging

            _logging.getLogger(__name__).warning(
                "Advisor KYC storage upload failed (%s).", type(exc).__name__
            )
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Private storage is temporarily unavailable for KYC upload.",
            ) from exc
    try:
        existing = (
            (
                await db.execute(
                    text("SELECT id, advisor_code, verification_stage::text AS verification_stage FROM public.advisors WHERE user_id = :uid"),
                    {"uid": str(principal.user_id)},
                )
            )
            .mappings()
            .first()
        )

        if existing is None:
            adv_code = f"adv-live-{secrets.token_hex(4)}"
            row = (
                (
                    await db.execute(
                        text(
                            """
                        INSERT INTO public.advisors (
                          advisor_code, user_id, full_name, contact_email, city_region,
                          credential_reference, verification_stage, checklist_reviewed,
                          specializations, languages, years_experience, guidance_approach,
                          kyc_document_name, kyc_document_path, kyc_document_checksum,
                          kyc_review_status, submitted_at, is_synthetic_fixture, data_origin
                        )
                        VALUES (
                          :acode, :uid, :fname, :email, :city, :cred,
                          'pending_admin_review', false,
                          :specs, CAST(:langs AS public.supported_locale[]), :yrs, :app,
                          :kname, :kpath, :kck,
                          'submitted_pending_review', now(), false, 'live_verified'
                        )
                        RETURNING id, advisor_code, verification_stage::text AS verification_stage,
                                  kyc_review_status, checklist_reviewed
                        """
                        ),
                        {
                            "acode": adv_code,
                            "uid": str(principal.user_id),
                            "fname": payload.full_name,
                            "email": principal.email or f"{principal.user_id}@navisure.local",
                            "city": payload.city_region,
                            "cred": payload.credential_reference,
                            "specs": payload.specializations,
                            "langs": payload.languages,
                            "yrs": payload.years_experience,
                            "app": payload.guidance_approach,
                            "kname": payload.kyc_document_name,
                            "kpath": kyc_path,
                            "kck": kyc_ck,
                        },
                    )
                )
                .mappings()
                .one()
            )
        else:
            existing_stage = str(existing["verification_stage"])
            # Downgrade verified advisors through service context so column governance keeps
            # blocking arbitrary self-transitions while preventing post-verification KYC swaps.
            if existing_stage == "verified":
                async with open_service_session(settings) as svc_db:
                    row = (
                        (
                            await svc_db.execute(
                                text(
                                    """
                                UPDATE public.advisors
                                SET full_name = :fname,
                                    city_region = :city,
                                    credential_reference = :cred,
                                    specializations = :specs,
                                    languages = CAST(:langs AS public.supported_locale[]),
                                    years_experience = :yrs,
                                    guidance_approach = :app,
                                    kyc_document_name = :kname,
                                    kyc_document_path = :kpath,
                                    kyc_document_checksum = :kck,
                                    kyc_review_status = 'submitted_pending_review',
                                    verification_stage = 'pending_admin_review',
                                    checklist_reviewed = false,
                                    submitted_at = COALESCE(submitted_at, now())
                                WHERE id = :aid AND user_id = :uid
                                RETURNING id, advisor_code, verification_stage::text AS verification_stage,
                                          kyc_review_status, checklist_reviewed
                                """
                                ),
                                {
                                    "aid": str(existing["id"]),
                                    "uid": str(principal.user_id),
                                    "fname": payload.full_name,
                                    "city": payload.city_region,
                                    "cred": payload.credential_reference,
                                    "specs": payload.specializations,
                                    "langs": payload.languages,
                                    "yrs": payload.years_experience,
                                    "app": payload.guidance_approach,
                                    "kname": payload.kyc_document_name,
                                    "kpath": kyc_path,
                                    "kck": kyc_ck,
                                },
                            )
                        )
                        .mappings()
                        .one()
                    )
            else:
                row = (
                    (
                        await db.execute(
                            text(
                                """
                            UPDATE public.advisors
                            SET full_name = :fname,
                                city_region = :city,
                                credential_reference = :cred,
                                specializations = :specs,
                                languages = CAST(:langs AS public.supported_locale[]),
                                years_experience = :yrs,
                                guidance_approach = :app,
                                kyc_document_name = :kname,
                                kyc_document_path = :kpath,
                                kyc_document_checksum = :kck,
                                kyc_review_status = 'submitted_pending_review',
                                submitted_at = COALESCE(submitted_at, now())
                            WHERE id = :aid
                            RETURNING id, advisor_code, verification_stage::text AS verification_stage,
                                      kyc_review_status, checklist_reviewed
                            """
                            ),
                            {
                                "aid": str(existing["id"]),
                                "fname": payload.full_name,
                                "city": payload.city_region,
                                "cred": payload.credential_reference,
                                "specs": payload.specializations,
                                "langs": payload.languages,
                                "yrs": payload.years_experience,
                                "app": payload.guidance_approach,
                                "kname": payload.kyc_document_name,
                                "kpath": kyc_path,
                                "kck": kyc_ck,
                            },
                        )
                    )
                    .mappings()
                    .one()
                )
    except Exception:
        if uploaded_kyc_path is not None:
            await _delete_storage_object_safe(settings, uploaded_kyc_path)
        raise
    return dict(row)


@router.post("/advisor/slots", status_code=status.HTTP_201_CREATED)
async def create_advisor_availability_slot(
    payload: AdvisorSlotCreatePayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(require_roles("advisor", "admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Create non-overlapping availability slot; blocked until advisor is Admin-verified."""
    adv = (
        (
            await db.execute(
                text(
                    "SELECT id, verification_stage::text AS verification_stage FROM public.advisors WHERE user_id = :uid"
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    if adv is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Advisor profile not found"
        )
    if adv["verification_stage"] != "verified":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Advisor verification_stage '{adv['verification_stage']}' cannot publish live availability slots.",
        )

    scode = f"slot-{secrets.token_hex(5)}"
    try:
        slot = (
            (
                await db.execute(
                    text(
                        """
                    INSERT INTO public.advisor_availability_slots (slot_code, advisor_id, starts_at, ends_at)
                    VALUES (:sc, :aid, :st, :en)
                    RETURNING id, slot_code, starts_at, ends_at, is_booked
                    """
                    ),
                    {
                        "sc": scode,
                        "aid": str(adv["id"]),
                        "st": payload.starts_at,
                        "en": payload.ends_at,
                    },
                )
            )
            .mappings()
            .one()
        )
    except IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Availability window overlaps an existing advisor slot or violates time ordering.",
        ) from exc
    return dict(slot)


@router.get("/advisor/appointments")
async def list_advisor_assigned_appointments(
    principal: Annotated[AuthenticatedPrincipal, Depends(require_roles("advisor", "admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> list[dict[str, object]]:
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT a.id, a.appointment_code, a.advisor_id, a.slot_id, a.starts_at, a.ends_at,
                       a.status::text AS status, a.connection_status, a.topic
                FROM public.appointments a
                JOIN public.advisors adv ON adv.id = a.advisor_id
                WHERE adv.user_id = :uid
                ORDER BY a.starts_at DESC
                """
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.post("/advisor/appointments/{appointment_id}/decision")
async def decide_advisor_appointment(
    appointment_id: str,
    payload: AdvisorAppointmentDecisionPayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(require_roles("advisor", "admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    adv = (
        (
            await db.execute(
                text(
                    "SELECT id, verification_stage::text AS verification_stage FROM public.advisors WHERE user_id = :uid"
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    if adv is None or adv["verification_stage"] != "verified":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only verified advisors may manage assigned appointments.",
        )

    new_status = {
        "confirm": "confirmed",
        "decline": "cancelled",
        "complete": "completed",
    }[payload.decision]
    conn_status = {
        "confirm": "advisor_confirmed",
        "decline": "advisor_declined",
        "complete": "completed",
    }[payload.decision]

    row = (
        (
            await db.execute(
                text(
                    """
                UPDATE public.appointments
                SET status = CAST(:st AS public.appointment_status),
                    connection_status = :cs,
                    cancellation_reason = CASE WHEN :dec = 'decline' THEN :nt ELSE cancellation_reason END
                WHERE (id::text = :apid OR appointment_code = :apid) AND advisor_id = :aid
                RETURNING id, appointment_code, slot_id, status::text AS status, connection_status
                """
                ),
                {
                    "st": new_status,
                    "cs": conn_status,
                    "dec": payload.decision,
                    "nt": payload.note,
                    "apid": appointment_id,
                    "aid": str(adv["id"]),
                },
            )
        )
        .mappings()
        .first()
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Assigned appointment not found"
        )

    if payload.decision == "decline":
        await db.execute(
            text("UPDATE public.advisor_availability_slots SET is_booked = false WHERE id = :sid"),
            {"sid": str(row["slot_id"])},
        )

    await db.execute(
        text(
            """
            INSERT INTO public.appointment_events (appointment_id, actor_user_id, event_type, summary)
            VALUES (:apid, :uid, :ev, :sum)
            """
        ),
        {
            "apid": str(row["id"]),
            "uid": str(principal.user_id),
            "ev": f"advisor_{payload.decision}",
            "sum": payload.note or f"Advisor executed {payload.decision}",
        },
    )
    return dict(row)


@router.patch("/appointments/{appointment_id}/reschedule")
async def reschedule_customer_appointment(
    appointment_id: str,
    payload: AppointmentReschedulePayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Atomically reschedule appointment and swap slots in ONE PostgreSQL ACID transaction."""
    try:
        res = (
            (
                await db.execute(
                    text(
                        "SELECT public.reschedule_advisor_slot(:uid, :apid, :nsid, :rs) AS payload"
                    ),
                    {
                        "uid": str(principal.user_id),
                        "apid": appointment_id,
                        "nsid": payload.new_slot_id,
                        "rs": payload.reason,
                    },
                )
            )
            .mappings()
            .one()
        )
    except (IntegrityError, ProgrammingError) as exc:
        orig = getattr(exc, "orig", exc)
        sqlstate = getattr(orig, "sqlstate", None) or getattr(
            getattr(orig, "__cause__", None), "sqlstate", None
        )
        msg = str(orig).lower()
        if sqlstate == "23505" or sqlstate == "23514" or "already booked" in msg:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail=str(orig).splitlines()[0]
            ) from exc
        if sqlstate == "P0002" or "not found" in msg:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail=str(orig).splitlines()[0]
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Reschedule failed"
        ) from exc
    data: dict[str, object] = dict(res["payload"])
    return data


@router.post("/appointments/{appointment_id}/cancel")
async def cancel_customer_appointment(
    appointment_id: str,
    payload: AppointmentCancelPayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Atomically cancel an active appointment and release its slot in ONE transaction."""
    try:
        res = (
            (
                await db.execute(
                    text("SELECT public.cancel_advisor_appointment(:uid, :apid, :rs) AS payload"),
                    {
                        "uid": str(principal.user_id),
                        "apid": appointment_id,
                        "rs": payload.reason,
                    },
                )
            )
            .mappings()
            .one()
        )
    except (IntegrityError, ProgrammingError) as exc:
        orig = getattr(exc, "orig", exc)
        sqlstate = getattr(orig, "sqlstate", None) or getattr(
            getattr(orig, "__cause__", None), "sqlstate", None
        )
        if sqlstate == "P0002" or "not found" in str(orig).lower():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Active appointment not found"
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Cancellation failed"
        ) from exc
    data: dict[str, object] = dict(res["payload"])
    return data


@router.post("/advisor/follow-ups", status_code=status.HTTP_201_CREATED)
async def create_advisor_follow_up(
    payload: AdvisorFollowUpPayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(require_roles("advisor", "admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    appt = (
        (
            await db.execute(
                text(
                    """
                SELECT a.id, a.customer_user_id, a.advisor_id
                FROM public.appointments a
                JOIN public.advisors adv ON adv.id = a.advisor_id
                WHERE (a.id::text = :apid OR a.appointment_code = :apid)
                  AND adv.user_id = :uid
                """
                ),
                {"apid": payload.appointment_id, "uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    if appt is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Assigned appointment not found"
        )

    fcode = f"fu-{secrets.token_hex(5)}"
    action_txt = "; ".join(payload.next_steps) if payload.next_steps else "Review action items"
    await db.execute(
        text(
            """
            INSERT INTO public.advisor_follow_ups (
              follow_up_code, appointment_id, advisor_id, customer_user_id,
              due_at, consultation_outcome, summary_text, recommended_customer_action,
              customer_visible_draft, share_follow_up_with_customer, delivery_status
            )
            VALUES (
              :fc, :apid, :aid, :cuid,
              now() + interval '3 days', 'guidance_completed', :note, :act,
              CASE WHEN :sh THEN :note ELSE '' END,
              :sh,
              CASE WHEN :sh THEN 'queued_live_outbox' ELSE 'private_note_only' END
            )
            RETURNING id, follow_up_code, share_follow_up_with_customer, delivery_status, created_at
            """
        ),
        {
            "fc": fcode,
            "apid": str(appt["id"]),
            "aid": str(appt["advisor_id"]),
            "cuid": str(appt["customer_user_id"]),
            "note": payload.summary_note,
            "act": action_txt,
            "sh": payload.share_follow_up_with_customer,
        },
    )
    return {"created": True, "follow_up_code": fcode}


@router.get("/advisor/me")
async def get_advisor_me_workspace(
    principal: Annotated[AuthenticatedPrincipal, Depends(require_roles("advisor", "admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Return authoritative live profile, open slots, appointments & follow-ups for signed-in advisor."""
    adv = (
        (
            await db.execute(
                text(
                    """
                SELECT id, advisor_code, full_name, contact_email, city_region,
                       credential_reference, verification_stage::text AS verification_stage,
                       checklist_reviewed, kyc_review_status, specializations, languages,
                       years_experience, guidance_approach, last_decision_reason,
                       is_synthetic_fixture, submitted_at, verified_at, updated_at
                FROM public.advisors
                WHERE user_id = :uid
                LIMIT 1
                """
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    if adv is None:
        return {
            "profile": None,
            "slots": [],
            "appointments": [],
            "follow_ups": [],
        }
    aid = str(adv["id"])
    slots = (
        (
            await db.execute(
                text(
                    """
                SELECT id, slot_code, advisor_id, starts_at, ends_at, is_booked
                FROM public.advisor_availability_slots
                WHERE advisor_id = :aid
                ORDER BY starts_at ASC
                """
                ),
                {"aid": aid},
            )
        )
        .mappings()
        .all()
    )
    appts = (
        (
            await db.execute(
                text(
                    """
                SELECT a.id, a.appointment_code, a.advisor_id, a.slot_id,
                       a.starts_at, a.ends_at, a.status::text AS status,
                       a.connection_status, a.topic,
                       a.preferred_language::text AS preferred_language,
                       a.meeting_mode::text AS meeting_mode,
                       a.share_financial_gap_summary, a.share_horizon_and_dependents,
                       a.share_shortlisted_plans
                FROM public.appointments a
                WHERE a.advisor_id = :aid
                ORDER BY a.starts_at DESC
                """
                ),
                {"aid": aid},
            )
        )
        .mappings()
        .all()
    )
    follow_ups = (
        (
            await db.execute(
                text(
                    """
                SELECT id, follow_up_code, appointment_id, due_at,
                       consultation_outcome, summary_text, recommended_customer_action,
                       share_follow_up_with_customer, delivery_status, created_at
                FROM public.advisor_follow_ups
                WHERE advisor_id = :aid
                ORDER BY created_at DESC
                LIMIT 50
                """
                ),
                {"aid": aid},
            )
        )
        .mappings()
        .all()
    )
    return {
        "profile": dict(adv),
        "slots": [dict(s) for s in slots],
        "appointments": [dict(a) for a in appts],
        "follow_ups": [dict(f) for f in follow_ups],
    }


class AdvisorProfileUpdatePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    city_region: str = Field(..., min_length=2, max_length=120)
    years_experience: int = Field(..., ge=0, le=60)
    guidance_approach: str = Field(..., min_length=10, max_length=800)
    languages: list[Literal["en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"]] = Field(
        default=["en"]
    )


@router.put("/advisor/profile")
async def update_advisor_me_profile(
    payload: AdvisorProfileUpdatePayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(require_roles("advisor", "admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    row = (
        (
            await db.execute(
                text(
                    """
                UPDATE public.advisors
                SET city_region = :city,
                    years_experience = :exp,
                    guidance_approach = :approach,
                    languages = CAST(:langs AS public.supported_locale[]),
                    updated_at = now()
                WHERE user_id = :uid
                RETURNING id, advisor_code, full_name, city_region,
                          years_experience, guidance_approach, languages,
                          verification_stage::text AS verification_stage
                """
                ),
                {
                    "city": payload.city_region.strip(),
                    "exp": payload.years_experience,
                    "approach": payload.guidance_approach.strip(),
                    "langs": payload.languages,
                    "uid": str(principal.user_id),
                },
            )
        )
        .mappings()
        .first()
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Advisor profile not found"
        )
    return dict(row)
