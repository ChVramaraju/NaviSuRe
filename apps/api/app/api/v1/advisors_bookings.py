"""Verified Advisor Discovery & Transactional 409-Guarded Appointments (`ADV-*`)."""

from __future__ import annotations

import base64
import hashlib
import secrets
from datetime import datetime
from typing import Annotated, Literal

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


@router.post("/appointments/book", status_code=status.HTTP_201_CREATED)
async def book_appointment(
    payload: AppointmentBookRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Execute ACID slot lock (`book_advisor_slot`) returning real 409 on race conflicts."""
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
        if sqlstate == "42501":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail=str(orig).splitlines()[0]
            ) from exc
        if sqlstate == "P0002":
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Availability slot not found"
            ) from exc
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
                SELECT id, appointment_code, advisor_id, slot_id, starts_at, ends_at,
                       status::text AS status, connection_status, topic, preferred_language::text AS preferred_language,
                       meeting_mode::text AS meeting_mode
                FROM public.appointments
                ORDER BY starts_at DESC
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


def _validate_kyc_document_bytes(doc_name: str, b64_content: str | None) -> tuple[str, str]:
    if not b64_content:
        ck = hashlib.sha256(doc_name.encode("utf-8")).hexdigest()
        return f"kyc/pending/{ck[:16]}_{doc_name}", ck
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
    return f"kyc/{ck[:16]}_{doc_name}", ck


@router.post("/advisor/onboarding", status_code=status.HTTP_201_CREATED)
async def submit_advisor_onboarding_kyc(
    payload: AdvisorOnboardingPayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Submit advisor credentials and KYC document metadata; enters pending_admin_review only."""
    kyc_path, kyc_ck = _validate_kyc_document_bytes(
        payload.kyc_document_name, payload.kyc_document_b64
    )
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
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Atomically move an active appointment to another open slot on the same verified advisor."""
    appt = (
        (
            await db.execute(
                text(
                    """
                SELECT id, appointment_code, customer_user_id, advisor_id, slot_id, status::text AS status
                FROM public.appointments
                WHERE (id::text = :apid OR appointment_code = :apid)
                  AND customer_user_id = :uid
                """
                ),
                {"apid": appointment_id, "uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    if appt is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")
    if appt["status"] in ("cancelled", "completed"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot reschedule appointment in status '{appt['status']}'.",
        )

    new_slot = (
        (
            await db.execute(
                text(
                    """
                SELECT id, advisor_id, starts_at, ends_at, is_booked
                FROM public.advisor_availability_slots
                WHERE (id::text = :nsid OR slot_code = :nsid)
                """
                ),
                {"nsid": payload.new_slot_id},
            )
        )
        .mappings()
        .first()
    )
    if new_slot is None or str(new_slot["advisor_id"]) != str(appt["advisor_id"]):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Target advisor slot not found"
        )
    if new_slot["is_booked"]:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Target advisor slot is already booked."
        )

    # Atomic slot swap executed under service context AFTER RLS ownership check
    async with open_service_session(settings) as svc_db:
        locked = (
            (
                await svc_db.execute(
                    text(
                        """
                    UPDATE public.advisor_availability_slots
                    SET is_booked = true
                    WHERE id = :new_sid AND is_booked = false
                    RETURNING id
                    """
                    ),
                    {"new_sid": str(new_slot["id"])},
                )
            )
            .mappings()
            .first()
        )
        if locked is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="Target advisor slot already booked."
            )
        await svc_db.execute(
            text("UPDATE public.advisor_availability_slots SET is_booked = false WHERE id = :old_sid"),
            {"old_sid": str(appt["slot_id"])},
        )

    try:
        updated = (
            (
                await db.execute(
                    text(
                        """
                    UPDATE public.appointments
                    SET slot_id = :nsid,
                        starts_at = :st,
                        ends_at = :en,
                        status = 'rescheduled',
                        connection_status = 'reschedule_confirmed'
                    WHERE id = :apid
                    RETURNING id, appointment_code, slot_id, starts_at, ends_at, status::text AS status
                    """
                    ),
                    {
                        "nsid": str(new_slot["id"]),
                        "st": new_slot["starts_at"],
                        "en": new_slot["ends_at"],
                        "apid": str(appt["id"]),
                    },
                )
            )
            .mappings()
            .one()
        )
    except IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Target advisor slot already taken."
        ) from exc

    await db.execute(
        text(
            "INSERT INTO public.appointment_events (appointment_id, actor_user_id, event_type, summary) VALUES (:apid, :uid, 'customer_rescheduled', :rs)"
        ),
        {"apid": str(appt["id"]), "uid": str(principal.user_id), "rs": payload.reason},
    )
    async with open_service_session(settings) as svc_db:
        await svc_db.execute(
            text(
                """
                INSERT INTO public.outbox_events (
                  idempotency_key, aggregate_type, aggregate_id, event_type, channel,
                  template_key, recipient_user_id
                )
                VALUES (
                  :ikey, 'appointment', :apid, 'appointment.rescheduled', 'email',
                  'appointment_rescheduled_v1', :uid
                )
                ON CONFLICT (idempotency_key) DO NOTHING
                """
            ),
            {
                "ikey": f"appt-resch-{appt['id']}-{new_slot['id']}",
                "apid": str(appt["id"]),
                "uid": str(principal.user_id),
            },
        )
    return dict(updated)


@router.post("/appointments/{appointment_id}/cancel")
async def cancel_customer_appointment(
    appointment_id: str,
    payload: AppointmentCancelPayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    appt = (
        (
            await db.execute(
                text(
                    """
                UPDATE public.appointments
                SET status = 'cancelled',
                    connection_status = 'cancelled_by_customer',
                    cancellation_reason = :rs
                WHERE (id::text = :apid OR appointment_code = :apid)
                  AND customer_user_id = :uid
                  AND status IN ('requested', 'confirmed', 'rescheduled')
                RETURNING id, appointment_code, slot_id, status::text AS status
                """
                ),
                {"rs": payload.reason, "apid": appointment_id, "uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    if appt is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Active appointment not found"
        )

    async with open_service_session(settings) as svc_db:
        await svc_db.execute(
            text("UPDATE public.advisor_availability_slots SET is_booked = false WHERE id = :sid"),
            {"sid": str(appt["slot_id"])},
        )
    await db.execute(
        text(
            "INSERT INTO public.appointment_events (appointment_id, actor_user_id, event_type, summary) VALUES (:apid, :uid, 'customer_cancelled', :rs)"
        ),
        {"apid": str(appt["id"]), "uid": str(principal.user_id), "rs": payload.reason},
    )
    return dict(appt)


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
    row = (
        (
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
        )
        .mappings()
        .one()
    )
    return dict(row)
