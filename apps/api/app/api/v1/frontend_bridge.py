"""Live Frontend Adapter Contract Routes (`NEXT_PUBLIC_SERVICE_MODE=live` compatibility)."""

from __future__ import annotations

import json
import secrets
from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated, Any

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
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
from app.core.database import open_service_session
from app.core.deps import get_current_principal, get_public_session, get_rls_session
from app.core.security import AuthenticatedPrincipal
from app.domain.recommendations.rules_engine import (
    sanitize_brochure_copy as _sanitize_str,
)
from app.domain.recommendations.rules_engine import (
    sanitize_brochure_list as _sanitize_list,
)
from app.services.ml_worker_client import (
    embed_texts_via_worker,
    enhance_parsed_policy_sections_via_worker,
)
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
        allowed_emp = ("salaried", "self_employed", "business", "homemaker", "retired", "other")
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


class CustomerPreferencesPatchPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    preferredLocale: str = Field(..., min_length=2, max_length=16)
    themePreference: str | None = Field(default=None)


@router.patch("/customer/preferences")
async def patch_customer_preferences(
    payload: CustomerPreferencesPatchPayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Persist verified user locale/theme preference into `public.users` across sessions."""
    allowed_locales = ("en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu")
    clean_loc = payload.preferredLocale.strip().lower().split("-", 1)[0]
    if clean_loc not in allowed_locales:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Unsupported preferredLocale.",
        )
    if payload.themePreference is not None:
        if payload.themePreference not in ("light", "dark", "system"):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Unsupported themePreference.",
            )
        await db.execute(
            text(
                """
                UPDATE public.users
                SET preferred_locale = CAST(:loc AS public.supported_locale),
                    theme_preference = CAST(:thm AS public.theme_preference)
                WHERE id = :uid
                """
            ),
            {"uid": str(principal.user_id), "loc": clean_loc, "thm": payload.themePreference},
        )
    else:
        await db.execute(
            text(
                """
                UPDATE public.users
                SET preferred_locale = CAST(:loc AS public.supported_locale)
                WHERE id = :uid
                """
            ),
            {"uid": str(principal.user_id), "loc": clean_loc},
        )
    return {
        "status": "saved_live",
        "preferredLocale": clean_loc,
        "updatedAt": datetime.now(UTC).isoformat(),
    }


@router.put("/customer/consents")
async def put_customer_consents_bulk(
    payload: CustomerConsentsBulkPayload,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    revoked_purposes: list[str] = []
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
                      template_version = EXCLUDED.template_version,
                      source_surface = EXCLUDED.source_surface,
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
        if not effective_grant:
            revoked_purposes.append(item.purpose)
    if revoked_purposes:
        # Insert server-authored consent.revoked outbox events via service context
        # since 0016 restricts direct customer INSERT on public.outbox_events.
        async with open_service_session(settings) as svc_db:
            for purpose in revoked_purposes:
                await svc_db.execute(
                    text(
                        """
                        INSERT INTO public.outbox_events (
                          idempotency_key, aggregate_type, aggregate_id, event_type, channel,
                          template_key, recipient_user_id, payload
                        )
                        VALUES (
                          :ikey, 'consent', :uid, 'consent.revoked', 'in_app',
                          'consent_revoked_v1', :uid, CAST(:payload AS jsonb)
                        )
                        ON CONFLICT (idempotency_key) DO NOTHING
                        """
                    ),
                    {
                        "ikey": f"consent-rev-{principal.user_id}-{purpose}-{secrets.token_hex(4)}",
                        "uid": str(principal.user_id),
                        "payload": json.dumps(
                            {"purpose": purpose, "source_surface": "settings_privacy"}
                        ),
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

    def _sub_dict(src: dict[str, Any], key: str) -> dict[str, Any]:
        val = src.get(key)
        return val if isinstance(val, dict) else {}

    rec: dict[str, Any] = payload.record if isinstance(payload.record, dict) else {}
    personal: dict[str, Any] = _sub_dict(rec, "personal")
    family: dict[str, Any] = _sub_dict(rec, "family")
    resp: dict[str, Any] = _sub_dict(rec, "responsibilities")
    prot: dict[str, Any] = _sub_dict(rec, "protection")

    def _f(cat: dict[str, Any], key: str) -> tuple[str, Any]:
        node = cat.get(key)
        if not isinstance(node, dict):
            return ("not_provided", None)
        st = str(node.get("status") or "not_provided")
        val = node.get("value")
        return (st, val)

    def _db_status(raw_status: str) -> str:
        if raw_status in ("explicit_zero", "zero"):
            return "zero"
        if raw_status in ("known", "unknown", "not_provided", "not_applicable", "awaiting_clarification"):
            return raw_status
        return "not_provided"

    # Count actual addressed fields across categories A–D without inventing missing values
    all_groups = (personal, family, resp, prot)
    total_fields = sum(len(g) for g in all_groups) or 26
    addressed_fields = 0
    missing_fields: list[str] = []
    for grp_name, grp in (("personal", personal), ("family", family), ("responsibilities", resp), ("protection", prot)):
        for fk, fnode in grp.items():
            st = str(fnode.get("status") or "not_provided") if isinstance(fnode, dict) else "not_provided"
            if st != "not_provided":
                addressed_fields += 1
            else:
                missing_fields.append(f"{grp_name}.{fk}")
    comp_pct = max(0, min(100, round((addressed_fields / total_fields) * 100)))

    fname_st, fname_val = _f(personal, "fullName")
    city_st, city_val = _f(personal, "cityAndLocation")
    if (fname_st == "known" and isinstance(fname_val, str) and len(fname_val.strip()) >= 2) or (
        city_st == "known" and isinstance(city_val, str) and city_val.strip()
    ):
        await db.execute(
            text(
                """
                UPDATE public.users
                SET full_name = COALESCE(:fname, full_name),
                    city_band = COALESCE(:city, city_band)
                WHERE id = :uid
                """
            ),
            {
                "uid": str(principal.user_id),
                "fname": fname_val.strip()[:120] if fname_st == "known" and isinstance(fname_val, str) and len(fname_val.strip()) >= 2 else None,
                "city": city_val.strip()[:80] if city_st == "known" and isinstance(city_val, str) and city_val.strip() else None,
            },
        )

    age_st, age_val = _f(personal, "ageYears")
    safe_age: int | None = None
    if age_st == "known" and isinstance(age_val, (int, float)) and 18 <= int(age_val) <= 85:
        safe_age = int(age_val)

    occ_st, occ_val = _f(personal, "occupation")
    safe_occ = occ_val.strip()[:120] if occ_st == "known" and isinstance(occ_val, str) and occ_val.strip() else None

    emp_st, emp_val = _f(personal, "employmentType")
    safe_emp = (
        emp_val
        if emp_st == "known" and emp_val in ("salaried", "self_employed", "business", "homemaker", "retired", "other")
        else None
    )

    inc_src_st, inc_src_val = _f(personal, "incomeSource")
    safe_inc_src = inc_src_val.strip()[:120] if inc_src_st == "known" and isinstance(inc_src_val, str) and inc_src_val.strip() else None

    mar_st, mar_val = _f(family, "maritalStatus")
    safe_mar = (
        mar_val
        if mar_st == "known" and mar_val in ("single", "married", "widowed", "separated", "prefer_not_say")
        else None
    )

    sup_st, sup_val = _f(family, "financiallySupportsDependents")
    safe_sup = bool(sup_val) if sup_st == "known" and isinstance(sup_val, bool) else None

    slvl_st, slvl_val = _f(family, "financialSupportLevel")
    safe_slvl = slvl_val if slvl_st == "known" and slvl_val in ("primary", "partial", "none") else None

    inc_st_raw, inc_val_raw = _f(resp, "approximateMonthlyIncomeInr")
    freq_st, freq_val = _f(resp, "incomeFrequency")
    inc_db_st = _db_status(inc_st_raw)
    if inc_db_st == "known" and isinstance(inc_val_raw, (int, float)) and Decimal(str(inc_val_raw)) >= 0:
        factor = Decimal(1) if (freq_st == "known" and freq_val == "annual") else Decimal(12)
        inc_db_val: Decimal | None = Decimal(str(inc_val_raw)) * factor
    elif inc_db_st == "zero":
        inc_db_val = Decimal(0)
    else:
        inc_db_st = inc_db_st if inc_db_st != "known" else "not_provided"
        inc_db_val = None

    exp_st_raw, exp_val_raw = _f(resp, "approximateMonthlyExpensesInr")
    exp_db_st = _db_status(exp_st_raw)
    if exp_db_st == "known" and isinstance(exp_val_raw, (int, float)) and Decimal(str(exp_val_raw)) >= 0:
        exp_db_val: Decimal | None = Decimal(str(exp_val_raw))
    elif exp_db_st == "zero":
        exp_db_val = Decimal(0)
    else:
        exp_db_st = exp_db_st if exp_db_st != "known" else "not_provided"
        exp_db_val = None

    await db.execute(
        text(
            """
            INSERT INTO public.customer_profiles (
              user_id, profile_code, age_years, occupation, employment_status, income_source,
              marital_status, financially_supports_dependents, financial_support_level,
              annual_income_inr, annual_income_status,
              monthly_expenses_inr, monthly_expenses_status,
              completion_percent, missing_fields, customer_confirmed, confirmed_at, data_origin
            )
            VALUES (
              :uid, :pcode, :age, :occ, :emp, :isrc,
              :mar, :sup, :slvl,
              :inc, CAST(:inc_s AS public.onboarding_field_status),
              :exp, CAST(:exp_s AS public.onboarding_field_status),
              :comp, :missing, true, now(), 'live_verified'
            )
            ON CONFLICT (user_id) DO UPDATE
              SET age_years = COALESCE(EXCLUDED.age_years, public.customer_profiles.age_years),
                  occupation = COALESCE(EXCLUDED.occupation, public.customer_profiles.occupation),
                  employment_status = COALESCE(EXCLUDED.employment_status, public.customer_profiles.employment_status),
                  income_source = COALESCE(EXCLUDED.income_source, public.customer_profiles.income_source),
                  marital_status = COALESCE(EXCLUDED.marital_status, public.customer_profiles.marital_status),
                  financially_supports_dependents = COALESCE(EXCLUDED.financially_supports_dependents, public.customer_profiles.financially_supports_dependents),
                  financial_support_level = COALESCE(EXCLUDED.financial_support_level, public.customer_profiles.financial_support_level),
                  annual_income_inr = CASE WHEN EXCLUDED.annual_income_status <> 'not_provided' THEN EXCLUDED.annual_income_inr ELSE public.customer_profiles.annual_income_inr END,
                  annual_income_status = CASE WHEN EXCLUDED.annual_income_status <> 'not_provided' THEN EXCLUDED.annual_income_status ELSE public.customer_profiles.annual_income_status END,
                  monthly_expenses_inr = CASE WHEN EXCLUDED.monthly_expenses_status <> 'not_provided' THEN EXCLUDED.monthly_expenses_inr ELSE public.customer_profiles.monthly_expenses_inr END,
                  monthly_expenses_status = CASE WHEN EXCLUDED.monthly_expenses_status <> 'not_provided' THEN EXCLUDED.monthly_expenses_status ELSE public.customer_profiles.monthly_expenses_status END,
                  completion_percent = EXCLUDED.completion_percent,
                  missing_fields = EXCLUDED.missing_fields,
                  customer_confirmed = true,
                  confirmed_at = now()
            """
        ),
        {
            "uid": str(principal.user_id),
            "pcode": f"prof-{str(principal.user_id)[:8]}",
            "age": safe_age,
            "occ": safe_occ,
            "emp": safe_emp,
            "isrc": safe_inc_src,
            "mar": safe_mar,
            "sup": safe_sup,
            "slvl": safe_slvl,
            "inc": inc_db_val,
            "inc_s": inc_db_st,
            "exp": exp_db_val,
            "exp_s": exp_db_st,
            "comp": comp_pct,
            "missing": missing_fields,
        },
    )
    snap = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.customer_discovery_snapshots (
                  user_id, snapshot_payload, missing_fields, completion_percent, data_origin
                )
                VALUES (:uid, CAST(:rec AS jsonb), :missing, :comp, 'live_verified')
                RETURNING id, created_at
                """
                ),
                {
                    "uid": str(principal.user_id),
                    "rec": json.dumps(payload.record, default=str),
                    "missing": missing_fields,
                    "comp": comp_pct,
                },
            )
        )
        .mappings()
        .one()
    )
    return {
        "snapshotId": str(snap["id"]),
        "savedAt": snap["created_at"].isoformat(),
        "completionPercent": comp_pct,
    }


@router.get("/insurers")
async def list_insurers_for_frontend(
    db: Annotated[AsyncSession, Depends(get_public_session)],
    settings: Annotated[Settings, Depends(get_settings)],
    include_synthetic: bool = False,
) -> dict[str, object]:
    """Frontend official Indian insurers directory (`GET /api/v1/insurers`)."""
    where_clause = (
        "1=1"
        if include_synthetic
        else "ins.is_synthetic_fixture = false"
    )
    rows = (
        (
            await db.execute(
                text(
                    f"""
                SELECT
                  ins.insurer_code, ins.display_name, ins.legal_name, ins.brand_name,
                  ins.short_code, ins.category, ins.regulatory_ref, ins.readiness_state,
                  ins.maintenance_hold, ins.supported_categories::text[] AS supported_categories,
                  ins.freshness_note, ins.website_url, ins.company_description,
                  ins.customer_service_summary, ins.contact_details, ins.logo_asset_url,
                  ins.source_urls, ins.verified_at, ins.last_checked_at,
                  ins.is_synthetic_fixture, ins.data_origin::text AS data_origin,
                  COUNT(p.id) FILTER (WHERE p.publication_state = 'published_live' AND p.is_synthetic_fixture = false) AS published_product_count
                FROM public.insurers ins
                LEFT JOIN public.insurance_products p ON p.insurer_id = ins.id
                WHERE {where_clause}
                GROUP BY ins.id
                ORDER BY ins.is_synthetic_fixture ASC,
                         CASE ins.category WHEN 'official_indian_insurer' THEN 1 WHEN 'india_readiness_slot' THEN 2 ELSE 3 END,
                         ins.display_name ASC
                """
                )
            )
        )
        .mappings()
        .all()
    )
    # Safe integer-only aggregate for under_review counts (RLS hides unverified product rows from anon)
    under_review_by_code: dict[str, int] = {}
    async with open_service_session(settings) as svc_db:
        ur_rows = (
            await svc_db.execute(
                text(
                    """
                    SELECT ins.insurer_code, COUNT(p.id) AS cnt
                    FROM public.insurers ins
                    JOIN public.insurance_products p ON p.insurer_id = ins.id
                    WHERE ins.is_synthetic_fixture = false
                      AND p.is_synthetic_fixture = false
                      AND p.publication_state = 'under_review'
                    GROUP BY ins.insurer_code
                    """
                )
            )
        ).mappings().all()
        for ur in ur_rows:
            under_review_by_code[str(ur["insurer_code"])] = int(ur["cnt"] or 0)

    insurers = [
        {
            "insurerId": r["insurer_code"],
            "displayName": r["display_name"],
            "legalName": r["legal_name"] or r["display_name"],
            "brandName": r["brand_name"] or r["display_name"],
            "shortCode": r["short_code"],
            "category": r["category"],
            "regulatoryRef": r["regulatory_ref"],
            "readinessState": r["readiness_state"],
            "maintenanceHold": bool(r["maintenance_hold"]),
            "supportedCategories": list(r["supported_categories"] or []),
            "freshnessNote": r["freshness_note"],
            "websiteUrl": r["website_url"],
            "companyDescription": r["company_description"],
            "customerServiceSummary": r["customer_service_summary"],
            "contactDetails": dict(r["contact_details"] or {}) if isinstance(r["contact_details"], dict) else {},
            "logoAssetUrl": r["logo_asset_url"],
            "sourceUrls": list(r["source_urls"] or []),
            "verifiedAt": r["verified_at"].isoformat() if r["verified_at"] else None,
            "lastCheckedAt": r["last_checked_at"].isoformat() if r["last_checked_at"] else None,
            "isSyntheticFixture": bool(r["is_synthetic_fixture"]),
            "dataOrigin": r["data_origin"],
            "publishedProductCount": int(r["published_product_count"] or 0),
            "underReviewProductCount": under_review_by_code.get(str(r["insurer_code"]), 0),
        }
        for r in rows
    ]
    return {"insurers": insurers}


@router.get("/products")
async def list_products_for_frontend(
    db: Annotated[AsyncSession, Depends(get_public_session)],
    include_synthetic: bool = False,
) -> dict[str, object]:
    """Frontend catalog contract endpoint (`GET /api/v1/products`).

    By default, live mode exposes strictly verified real insurer products (`is_synthetic_fixture = false`
    and `publication_state = 'published_live'`). Synthetic demo products never masquerade as live offers.
    """
    where_clause = (
        "p.publication_state IN ('published_demo', 'published_live')"
        if include_synthetic
        else "p.is_synthetic_fixture = false AND p.publication_state = 'published_live' AND pv.review_status = 'verified'"
    )
    rows = (
        (
            await db.execute(
                text(
                    f"""
                SELECT
                  p.product_code, p.product_name, p.category::text AS category,
                  p.is_synthetic_fixture, p.data_origin::text AS data_origin,
                  ins.insurer_code, ins.display_name AS insurer_name,
                  pv.id AS pv_id, pv.product_version, pv.min_entry_age, pv.max_entry_age, pv.max_maturity_age,
                  pv.min_sum_assured_inr, pv.max_sum_assured_inr,
                  pv.min_tenure_years, pv.max_tenure_years,
                  pv.indicative_annual_premium_inr,
                  pv.key_benefits, pv.key_exclusions, pv.limitations,
                  pv.publisher, pv.source_url, pv.document_title,
                  pv.retrieval_timestamp, pv.checksum, pv.review_status,
                  pv.uin, pv.product_type, pv.plan_variant,
                  pv.brochure_url, pv.policy_wording_url, pv.prospectus_url, pv.pid_url,
                  pv.archived_document_path, pv.premium_payment_term_summary,
                  pv.premium_payment_frequencies, pv.premium_payment_options,
                  pv.death_benefit_summary, pv.maturity_benefit_summary, pv.survival_benefit_summary,
                  pv.guaranteed_benefits_summary, pv.non_guaranteed_benefits_summary, pv.bonus_info,
                  pv.riders_available, pv.rider_eligibility_summary, pv.conditions_summary,
                  pv.surrender_provisions, pv.loan_provisions, pv.grace_period_summary,
                  pv.revival_conditions, pv.tax_information, pv.premium_notes,
                  pv.availability_conditions, pv.is_quote_api_supported, pv.variant_options
                FROM public.insurance_products p
                JOIN public.insurers ins ON ins.id = p.insurer_id
                JOIN public.product_versions pv ON pv.product_id = p.id AND pv.is_current = true
                WHERE {where_clause}
                ORDER BY p.is_synthetic_fixture ASC, p.product_code ASC
                """
                )
            )
        )
        .mappings()
        .all()
    )
    pv_ids = [str(r["pv_id"]) for r in rows if r["pv_id"]]
    evidence_by_pv: dict[str, list[dict[str, object]]] = {}
    if pv_ids:
        ev_rows = (
            (
                await db.execute(
                    text(
                        """
                    SELECT product_version_id, field_key, extracted_value_text, source_url,
                           document_name, page_number, section_ref, supporting_text,
                           extraction_method, confidence, verification_status, verified_at
                    FROM public.product_extraction_evidence
                    WHERE product_version_id::text = ANY(:pvids)
                    ORDER BY page_number ASC NULLS LAST, field_key ASC
                    """
                    ),
                    {"pvids": pv_ids},
                )
            )
            .mappings()
            .all()
        )
        for ev in ev_rows:
            evidence_by_pv.setdefault(str(ev["product_version_id"]), []).append(
                {
                    "fieldKey": ev["field_key"],
                    "extractedValueText": _sanitize_str(ev["extracted_value_text"]),
                    "sourceUrl": ev["source_url"],
                    "documentName": ev["document_name"],
                    "pageNumber": ev["page_number"],
                    "sectionRef": ev["section_ref"],
                    "supportingText": _sanitize_str(ev["supporting_text"]),
                    "extractionMethod": ev["extraction_method"],
                    "confidence": float(ev["confidence"]) if ev["confidence"] is not None else None,
                    "verificationStatus": ev["verification_status"],
                    "verifiedAt": ev["verified_at"].isoformat() if ev["verified_at"] else None,
                }
            )

    products = [
        {
            "productId": r["product_code"],
            "insurerId": r["insurer_code"],
            "insurerName": r["insurer_name"],
            "productName": r["product_name"],
            "category": r["category"],
            "minEntryAge": int(r["min_entry_age"]),
            "maxEntryAge": int(r["max_entry_age"]),
            "maxMaturityAge": int(r["max_maturity_age"]) if r["max_maturity_age"] is not None else None,
            "minSumAssuredInr": float(Decimal(str(r["min_sum_assured_inr"]))),
            "maxSumAssuredInr": float(Decimal(str(r["max_sum_assured_inr"]))),
            "minTenureYears": int(r["min_tenure_years"]),
            "maxTenureYears": int(r["max_tenure_years"]),
            "indicativeAnnualPremiumInr": (
                float(Decimal(str(r["indicative_annual_premium_inr"])))
                if r["indicative_annual_premium_inr"] is not None
                else None
            ),
            "keyBenefits": _sanitize_list(r["key_benefits"]),
            "keyExclusions": _sanitize_list(r["key_exclusions"]),
            "limitations": _sanitize_list(r["limitations"]),
            "isSyntheticFixture": bool(r["is_synthetic_fixture"]),
            "dataOrigin": r["data_origin"],
            "uin": r["uin"],
            "productType": r["product_type"],
            "planVariant": r["plan_variant"],
            "brochureUrl": r["brochure_url"],
            "policyWordingUrl": r["policy_wording_url"],
            "prospectusUrl": r["prospectus_url"],
            "pidUrl": r["pid_url"],
            "archivedDocumentPath": r["archived_document_path"],
            "premiumPaymentTermSummary": r["premium_payment_term_summary"],
            "premiumPaymentFrequencies": list(r["premium_payment_frequencies"] or []),
            "premiumPaymentOptions": list(r["premium_payment_options"] or []),
            "deathBenefitSummary": _sanitize_str(r["death_benefit_summary"]),
            "maturityBenefitSummary": _sanitize_str(r["maturity_benefit_summary"]),
            "survivalBenefitSummary": _sanitize_str(r["survival_benefit_summary"]),
            "guaranteedBenefitsSummary": _sanitize_str(r["guaranteed_benefits_summary"]),
            "nonGuaranteedBenefitsSummary": _sanitize_str(r["non_guaranteed_benefits_summary"]),
            "bonusInfo": _sanitize_str(r["bonus_info"]),
            "ridersAvailable": list(r["riders_available"] or []) if isinstance(r["riders_available"], list) else [],
            "riderEligibilitySummary": _sanitize_str(r["rider_eligibility_summary"]),
            "conditionsSummary": _sanitize_str(r["conditions_summary"]),
            "surrenderProvisions": _sanitize_str(r["surrender_provisions"]),
            "loanProvisions": _sanitize_str(r["loan_provisions"]),
            "gracePeriodSummary": _sanitize_str(r["grace_period_summary"]),
            "revivalConditions": _sanitize_str(r["revival_conditions"]),
            "taxInformation": _sanitize_str(r["tax_information"]),
            "premiumNotes": _sanitize_str(r["premium_notes"]),
            "availabilityConditions": _sanitize_str(r["availability_conditions"]),
            "isQuoteApiSupported": bool(r["is_quote_api_supported"]),
            "variantOptions": list(r["variant_options"] or []) if isinstance(r["variant_options"], list) else [],
            "fieldEvidence": evidence_by_pv.get(str(r["pv_id"]), []),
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
        "mixed"
        if (has_synth and has_real)
        else ("live_verified" if (has_real or not include_synthetic) else "synthetic_demo")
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
    product_id = str(payload.get("productId", "")).strip()
    if not product_id:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="productId is required for recommendation Q&A.",
        )
    if run_id != "latest":
        owned_run = (
            await db.execute(
                text(
                    """
                    SELECT id FROM public.recommendation_runs
                    WHERE (id::text = :rid OR run_code = :rid)
                      AND user_id = CAST(:uid AS uuid)
                    LIMIT 1
                    """
                ),
                {"rid": run_id, "uid": str(principal.user_id)},
            )
        ).first()
        if owned_run is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Recommendation run not found for this user.",
            )
    if not has_ai:
        return {
            "turnId": f"qa-{secrets.token_hex(4)}",
            "productId": product_id,
            "question": question,
            "answer": "Grant 'ai_advisory' consent in Privacy Settings to unlock AI explanations.",
            "status": "paused_consent_required",
            "citations": [],
            "underwritingCaveat": "Subject to Insurer Medical & Financial Underwriting",
            "dataOrigin": "paused_consent_required",
            "createdAt": datetime.now(UTC).isoformat(),
        }

    prod = (
        (
            await db.execute(
                text(
                    """
                    SELECT p.product_code, p.product_name, p.is_synthetic_fixture, ins.display_name AS insurer_name,
                           pv.id AS pv_id, pv.source_url, pv.product_version, pv.checksum,
                           pv.uin, pv.product_type, pv.min_entry_age, pv.max_entry_age,
                           pv.min_sum_assured_inr, pv.max_sum_assured_inr,
                           pv.min_tenure_years, pv.max_tenure_years,
                           pv.indicative_annual_premium_inr,
                           pv.death_benefit_summary, pv.maturity_benefit_summary, pv.survival_benefit_summary,
                           pv.conditions_summary, pv.surrender_provisions, pv.loan_provisions,
                           pv.grace_period_summary, pv.revival_conditions, pv.tax_information,
                           pv.rider_eligibility_summary, pv.premium_notes,
                           pv.key_benefits, pv.key_exclusions, pv.limitations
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
        f"Customer F3 run ({latest_calc['engine_version']}): net_required_cover={latest_calc['net_required_cover_inr']} INR, protection_gap={latest_calc['protection_gap_inr']} INR."
        if latest_calc
        else None
    )

    clean_benefits = _sanitize_list(prod["key_benefits"] or []) if prod else []
    clean_exclusions = _sanitize_list(prod["key_exclusions"] or []) if prod else []
    clean_limits = _sanitize_list(prod["limitations"] or []) if prod else []

    summary_lines: list[str] | None = None
    if prod:
        pname = f"{prod['product_name']} ({prod['insurer_name']})"
        summary_lines = [
            f"{pname} eligibility & term parameters: Entry age {prod['min_entry_age']}–{prod['max_entry_age']} yrs, "
            f"Sum Assured INR {prod['min_sum_assured_inr']}–{prod['max_sum_assured_inr']}, "
            f"Policy Term {prod['min_tenure_years']}–{prod['max_tenure_years']} yrs"
            + (f", UIN {prod['uin']}." if prod.get("uin") else "."),
        ]
        if clean_benefits or prod.get("death_benefit_summary"):
            summary_lines.append(
                f"{pname} death & key benefits: "
                + (_sanitize_str(prod.get("death_benefit_summary")) or "")
                + (" " + "; ".join(clean_benefits) if clean_benefits else "")
            )
        if clean_exclusions:
            summary_lines.append(
                f"{pname} key exclusions & suicide/waiting rules: {'; '.join(clean_exclusions)}."
            )
        if prod.get("surrender_provisions") or prod.get("loan_provisions"):
            summary_lines.append(
                f"{pname} surrender & loan rules: "
                + (_sanitize_str(prod.get("surrender_provisions")) or "See brochure.")
                + (f" Loan: {_sanitize_str(prod.get('loan_provisions'))}" if prod.get("loan_provisions") else "")
            )
        if prod.get("grace_period_summary") or prod.get("revival_conditions") or prod.get("conditions_summary"):
            summary_lines.append(
                f"{pname} grace period, revival & free-look/conditions: "
                + " ".join(
                    p
                    for p in (
                        _sanitize_str(prod.get("grace_period_summary")),
                        _sanitize_str(prod.get("revival_conditions")),
                        _sanitize_str(prod.get("conditions_summary")),
                    )
                    if p
                )
            )
        if prod.get("rider_eligibility_summary") or prod.get("tax_information"):
            summary_lines.append(
                f"{pname} riders & tax provisions: "
                + " ".join(
                    p
                    for p in (
                        _sanitize_str(prod.get("rider_eligibility_summary")),
                        _sanitize_str(prod.get("tax_information")),
                    )
                    if p
                )
            )
        if clean_limits or prod.get("indicative_annual_premium_inr") is None:
            prem_note = (
                "Indicative annual premium is unverified (verified insurer quote required)."
                if prod.get("indicative_annual_premium_inr") is None
                else f"Indicative annual premium INR {prod['indicative_annual_premium_inr']}."
            )
            summary_lines.append(
                f"{pname} unverified disclosures & limitations (CSR / Solvency / Quote): {prem_note} "
                + ("; ".join(clean_limits) if clean_limits else "")
            )

        ev_rows = (
            (
                await db.execute(
                    text(
                        """
                        SELECT field_key, extracted_value_text, supporting_text, page_number, section_ref
                        FROM public.product_extraction_evidence
                        WHERE product_version_id = CAST(:pvid AS uuid)
                          AND verification_status = 'verified'
                        ORDER BY page_number ASC NULLS LAST
                        LIMIT 8
                        """
                    ),
                    {"pvid": str(prod["pv_id"])},
                )
            )
            .mappings()
            .all()
        )
        for ev in ev_rows:
            if ev.get("supporting_text"):
                summary_lines.append(
                    f"{pname} verified evidence ({ev['field_key']}, "
                    f"{ev.get('section_ref') or 'brochure'}, p.{ev.get('page_number') or '?'}): "
                    f"{_sanitize_str(ev['supporting_text'])}"
                )

    from agents.supervisor import advisor_supervisor_graph

    res = advisor_supervisor_graph.invoke(
        {
            "user_message": question,
            "locale": "en",
            "scope": "customer_advisor",
            "financial_summary": fin_summary,
            "eligible_products_summary": summary_lines,
            "gemini_api_key": settings.gemini_api_key,
            "gemini_model": settings.gemini_model,
        }
    )
    is_synth = (
        bool(prod.get("is_synthetic_fixture")) or str(prod.get("data_origin", "")) == "synthetic_demo"
        if prod
        else False
    )
    has_verified_ev = bool(prod and ev_rows and not is_synth)
    provider_used = str(res.get("provider_used") or "")
    qa_data_origin = (
        "synthetic_demo"
        if is_synth
        else (
            "live_verified_llm"
            if provider_used.startswith("gemini:")
            else "deterministic_grounded_fallback"
        )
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
                "reviewStatus": "verified" if has_verified_ev else "requires_human_review",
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
        "status": (
            "unknown_requires_review"
            if (not citations or bool(res.get("requires_human_review")))
            else "answered_with_evidence"
        ),
        "citations": citations,
        "underwritingCaveat": "Subject to Insurer Medical & Financial Underwriting",
        "dataOrigin": qa_data_origin,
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
    chunks: list[bytes] = []
    total_read = 0
    max_upload = 15 * 1024 * 1024
    while True:
        part = await file.read(1024 * 1024)
        if not part:
            break
        total_read += len(part)
        if total_read > max_upload:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail="Document exceeds 15 MiB maximum limit.",
            )
        chunks.append(part)
    raw_bytes = b"".join(chunks)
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

    uploaded_storage_path: str | None = None
    # Upload raw binary to private Supabase Storage bucket when cloud service key is configured
    if settings.supabase_service_role_key and "supabase.co" in settings.supabase_url:
        async with httpx.AsyncClient(trust_env=False, timeout=20.0) as client:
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
            uploaded_storage_path = storage_path

    async def _cleanup_uploaded_policy_object(obj_path: str) -> None:
        try:
            async with httpx.AsyncClient(trust_env=False, timeout=10.0) as client:
                await client.delete(
                    f"{settings.supabase_url}/storage/v1/object/policy-documents/{obj_path}",
                    headers={
                        "apikey": settings.supabase_service_role_key,
                        "Authorization": f"Bearer {settings.supabase_service_role_key}",
                    },
                )
        except Exception as cleanup_exc:  # noqa: BLE001
            import logging as _logging

            _logging.getLogger(__name__).warning(
                "Compensating PolicyLens storage cleanup failed (%s).", type(cleanup_exc).__name__
            )

    try:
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
        sec_ids: dict[int, str] = {}
        for sec in parsed.sections:
            sec_summary = ml_summaries.get(sec.section_index, sec.plain_language_summary)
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
            sec_ids[sec.section_index] = str(s_row["id"])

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
                          document_id, section_id, chunk_index, chunk_text, page_number, section_ref, checksum, embedding
                        )
                        VALUES (
                          CAST(:did AS uuid), CAST(:sid AS uuid), :cidx, :ctext, :pg, :sref, :cksum, CAST(:emb AS vector(384))
                        )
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
                        "emb": vec_literal,
                    },
                )
            else:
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
    except Exception:
        if uploaded_storage_path is not None:
            await _cleanup_uploaded_policy_object(uploaded_storage_path)
        raise

    return {
        "jobId": f"job-{doc_code}",
        "analysisId": doc_id,
        "extractionStatus": doc_row["extraction_status"],
        "ocrFailed": parsed.ocr_failed,
        "layoutQaUsed": bool(layout_qa_res),
        "flanT5Summarized": bool(ml_summaries),
        "dataOrigin": "unverified_upload" if doc_row["extraction_status"] == "completed" else "requires_review",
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
                    """
                    SELECT id, file_name, extraction_status::text AS extraction_status,
                           publisher, source_url, document_version, retrieval_timestamp,
                           checksum, parser_version, conflicts_detected, missing_information
                    FROM public.policy_documents
                    WHERE owner_user_id = CAST(:uid AS uuid)
                    ORDER BY created_at DESC
                    LIMIT 30
                    """
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .all()
    )
    if not docs:
        return []

    doc_ids = [str(d["id"]) for d in docs]
    sec_rows = (
        (
            await db.execute(
                text(
                    """
                    SELECT document_id::text AS document_id, section_name, category,
                           verbatim_wording, plain_language_summary, page_number,
                           section_ref, parser_version, extraction_confidence, review_status
                    FROM public.policy_document_sections
                    WHERE document_id::text = ANY(:dids)
                    ORDER BY section_index
                    """
                ),
                {"dids": doc_ids},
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
                    SELECT document_id::text AS document_id, id, claim_text,
                           verdict::text AS verdict, verbatim_policy_excerpt,
                           ai_explanation, requires_human_review
                    FROM public.policy_claim_verifications
                    WHERE document_id::text = ANY(:dids)
                    ORDER BY created_at DESC
                    """
                ),
                {"dids": doc_ids},
            )
        )
        .mappings()
        .all()
    )
    secs_by_doc: dict[str, list[Any]] = {}
    for s in sec_rows:
        secs_by_doc.setdefault(str(s["document_id"]), []).append(s)
    claims_by_doc: dict[str, list[Any]] = {}
    for c in claim_rows:
        claims_by_doc.setdefault(str(c["document_id"]), []).append(c)

    items: list[dict[str, object]] = []
    for doc in docs:
        did = str(doc["id"])
        items.append(
            {
                "analysisId": did,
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
                    for s in secs_by_doc.get(did, [])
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
                    for c in claims_by_doc.get(did, [])
                ],
                "dataOrigin": (
                    "live_verified"
                    if (
                        doc["extraction_status"] == "completed"
                        and bool(secs_by_doc.get(did))
                        and all(s["review_status"] == "verified" for s in secs_by_doc.get(did, []))
                    )
                    else ("unverified_upload" if doc["extraction_status"] == "completed" else "requires_review")
                ),
            }
        )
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
                WHERE (id::text = :aid OR document_code = :aid)
                  AND owner_user_id = CAST(:uid AS uuid)
                """
                ),
                {"aid": analysis_id, "uid": str(principal.user_id)},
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
        "dataOrigin": (
            "live_verified"
            if (
                doc["extraction_status"] == "completed"
                and bool(sec_rows)
                and all(s["review_status"] == "verified" for s in sec_rows)
            )
            else ("unverified_upload" if doc["extraction_status"] == "completed" else "requires_review")
        ),
    }


@router.get("/policylens/analyses/{analysis_id}/document-url")
async def get_policylens_signed_document_url(
    analysis_id: str,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Generate an owner-scoped short-lived signed Supabase Storage URL (or auth fallback) for PolicyLens."""
    await _require_policylens_consent(db, str(principal.user_id))
    doc = (
        (
            await db.execute(
                text(
                    """
                    SELECT id, file_name, mime_type, storage_object_path, owner_user_id
                    FROM public.policy_documents
                    WHERE (id::text = :aid OR document_code = :aid)
                      AND owner_user_id = :uid
                    """
                ),
                {"aid": analysis_id, "uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Policy document not found or not accessible under your account.",
        )

    storage_path = str(doc["storage_object_path"] or "").strip()
    if (
        storage_path
        and "supabase.co" in settings.supabase_url
        and settings.supabase_service_role_key.strip()
    ):
        supa_base = settings.supabase_url.rstrip("/")
        async with httpx.AsyncClient(trust_env=False, timeout=15.0) as client:
            sign_res = await client.post(
                f"{supa_base}/storage/v1/object/sign/policy-documents/{storage_path}",
                headers={
                    "apikey": settings.supabase_service_role_key,
                    "Authorization": f"Bearer {settings.supabase_service_role_key}",
                    "Content-Type": "application/json",
                },
                json={"expiresIn": 120},
            )
            if sign_res.status_code == 200:
                sign_payload = sign_res.json()
                raw_signed = sign_payload.get("signedURL") or sign_payload.get("signedUrl")
                if isinstance(raw_signed, str) and raw_signed:
                    full_signed_url = (
                        raw_signed
                        if raw_signed.startswith("http")
                        else f"{supa_base}/storage/v1{raw_signed if raw_signed.startswith('/') else '/' + raw_signed}"
                    )
                    return {
                        "signedUrl": full_signed_url,
                        "expiresInSeconds": 120,
                        "fileName": doc["file_name"],
                        "mimeType": doc["mime_type"],
                        "storageMode": "supabase_signed_url",
                    }

    return {
        "signedUrl": f"/api/v1/policylens/analyses/{doc['id']}/document",
        "expiresInSeconds": None,
        "fileName": doc["file_name"],
        "mimeType": doc["mime_type"],
        "storageMode": "authenticated_proxy",
    }


@router.get("/policylens/analyses/{analysis_id}/document")
async def download_policylens_owner_document(
    analysis_id: str,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> Response:
    """Owner-scoped private Storage stream fallback for PolicyLens documents."""
    await _require_policylens_consent(db, str(principal.user_id))
    doc = (
        (
            await db.execute(
                text(
                    """
                    SELECT id, file_name, mime_type, storage_object_path
                    FROM public.policy_documents
                    WHERE (id::text = :aid OR document_code = :aid)
                      AND owner_user_id = :uid
                    """
                ),
                {"aid": analysis_id, "uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    if doc is None or not doc["storage_object_path"]:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Archived policy file not found for this document.",
        )
    if "supabase.co" not in settings.supabase_url or not settings.supabase_service_role_key.strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Private Supabase Storage is unavailable in this environment.",
        )
    storage_path = str(doc["storage_object_path"])
    async with httpx.AsyncClient(trust_env=False, timeout=25.0) as client:
        resp = await client.get(
            f"{settings.supabase_url.rstrip('/')}/storage/v1/object/policy-documents/{storage_path}",
            headers={
                "apikey": settings.supabase_service_role_key,
                "Authorization": f"Bearer {settings.supabase_service_role_key}",
            },
        )
        if resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Unable to retrieve policy document from private storage.",
            )
    return Response(
        content=resp.content,
        media_type=str(doc["mime_type"] or "application/pdf"),
        headers={"Content-Disposition": f'inline; filename="{doc["file_name"]}"'},
    )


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
        "verbatimPolicyExcerpt": v.get("verbatim_policy_excerpt") or "",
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
                    "SELECT id FROM public.policy_documents WHERE (id::text = :aid OR document_code = :aid) AND owner_user_id = CAST(:uid AS uuid)"
                ),
                {"aid": analysis_id, "uid": str(principal.user_id)},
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
