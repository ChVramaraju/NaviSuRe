"""Verified Advisor Discovery & Transactional 409-Guarded Appointments (`ADV-*`)."""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, ProgrammingError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_principal, get_public_session, get_rls_session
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
