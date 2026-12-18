"""Targeted regression tests for final independent audit findings: H2, H3, H4, M2, M3, L1."""

from __future__ import annotations

import io
import json
import uuid
from pathlib import Path
from unittest.mock import MagicMock, patch

import httpx
import pytest
from fastapi import HTTPException

from agents.specialists import _has_ungrounded_financial_numbers
from app.core.config import Settings
from app.core.database import dispose_all_engines
from app.core.security import AuthenticatedPrincipal
from app.main import create_app
from app.services.auth_registration import _signing_secret
from conftest import mint_test_jwt, psql_exec
from navisure_docintel import verify_claim_against_chunks

REPO_ROOT = Path(__file__).resolve().parents[3]


def _make_minimal_pdf() -> bytes:
    """Minimal valid single-page PDF without optional external deps."""
    stream = (
        b"BT /F1 12 Tf 72 720 Td "
        b"(Death Benefit: Sum Assured INR 1,00,00,000 payable upon valid life claim.) Tj "
        b"0 -20 Td (Waiting Period: 12 months initial suicide clause from commencement.) Tj ET\n"
    )
    objs = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >>\nendobj\n",
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        f"5 0 obj\n<< /Length {len(stream)} >>\nstream\n".encode() + stream + b"endstream\nendobj\n",
    ]
    buf = io.BytesIO()
    buf.write(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objs:
        offsets.append(buf.tell())
        buf.write(obj)
    xref = buf.tell()
    buf.write(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode())
    for off in offsets[1:]:
        buf.write(f"{off:010d} 00000 n \n".encode())
    buf.write(
        f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    )
    return buf.getvalue()


def test_audit_h3_and_l1_claim_verifier_numeric_and_unconditional_checks() -> None:
    wait_clause = [
        ("Suicide waiting period is 12 months from date of commencement of risk.", 3, "p.3 §1")
    ]
    # Wrong duration must NOT be marked supported
    wrong_dur = verify_claim_against_chunks(
        "The suicide waiting period is 6 months from commencement.", wait_clause
    )
    assert wrong_dur.verdict == "contradicted", wrong_dur
    assert wrong_dur.requires_human_review is True

    # Unconditional phrase "covered immediately" must NOT be marked supported
    imm_cov = verify_claim_against_chunks(
        "Suicide is covered immediately from commencement.", wait_clause
    )
    assert imm_cov.verdict == "contradicted", imm_cov
    assert imm_cov.requires_human_review is True

    # Accurate waiting-period claim remains supported
    exact_ok = verify_claim_against_chunks(
        "The suicide waiting period is 12 months from commencement.", wait_clause
    )
    assert exact_ok.verdict == "supported", exact_ok

    # Verify mixed-script Telugu typo at parser.py is gone while valid Telugu remains
    parser_src = (REPO_ROOT / "document-intelligence" / "navisure_docintel" / "parser.py").read_text(
        encoding="utf-8"
    )
    assert "\u0bae\u0c3f\u0c28\u0c39\u0c3e\u0c2f\u0c3f\u0c02\u0c2a\u0c41" not in parser_src
    assert "\u0c2e\u0c3f\u0c28\u0c39\u0c3e\u0c2f\u0c3f\u0c02\u0c2a\u0c41" in parser_src


def test_audit_h4_numeric_hallucination_guard_all_four_repros() -> None:
    facts = ["Grace period is 15 days. Interest rate is 1.5% per annum. Sum assured is Rs 1 crore."]
    # 1. Bengali digits & unit
    assert _has_ungrounded_financial_numbers("কভার ₹১৫ লাখ।", facts, "কভার?") is True
    # 2. Spelled-out English amount
    assert _has_ungrounded_financial_numbers("Payout is fifty crore rupees.", facts, "Payout?") is True
    # 3. Duration unit mismatch ("15 days" MUST NOT justify "Rs 15")
    assert _has_ungrounded_financial_numbers("Penalty is Rs 15.", facts, "Penalty?") is True
    # 4. Shorthand k suffix
    assert _has_ungrounded_financial_numbers("Premium is Rs 50k.", facts, "Premium?") is True
    # Grounded equivalents still pass
    assert _has_ungrounded_financial_numbers("Sum assured is INR 1,00,00,000.", facts, "Cover?") is False
    assert _has_ungrounded_financial_numbers("Payout is one crore rupees.", facts, "Cover?") is False
    assert _has_ungrounded_financial_numbers("Interest rate is 1.5% per annum.", facts, "Rate?") is False
    assert _has_ungrounded_financial_numbers("Bonus is Rs 1000k.", ["Bonus is Rs 10 lakh."], "Bonus?") is False


def test_audit_m3_dedicated_verification_proof_secret() -> None:
    # Missing verification_proof_secret in production fails closed at startup AND runtime
    with pytest.raises(RuntimeError, match="VERIFICATION_PROOF_SECRET"):
        Settings(
            app_env="production",
            supabase_jwt_secret="strong-jwt-secret-1234567890abcdef",
            verification_proof_secret="",
            n8n_webhook_secret="strong-n8n-secret-1234567890abcdef",
            database_url="postgresql+asyncpg://app:strong-pw@db.example.com:5432/navisure",
        ).validate_production_secrets()

    # Reusing SUPABASE_JWT_SECRET as VERIFICATION_PROOF_SECRET is rejected
    with pytest.raises(RuntimeError, match="VERIFICATION_PROOF_SECRET"):
        Settings(
            app_env="production",
            supabase_jwt_secret="same-secret-value-1234567890abcdef",
            verification_proof_secret="same-secret-value-1234567890abcdef",
            n8n_webhook_secret="strong-n8n-secret-1234567890abcdef",
            database_url="postgresql+asyncpg://app:strong-pw@db.example.com:5432/navisure",
        ).validate_production_secrets()

    same_cfg = Settings(
        app_env="production",
        supabase_jwt_secret="same-secret-value-1234567890abcdef",
        verification_proof_secret="same-secret-value-1234567890abcdef",
        n8n_webhook_secret="strong-n8n-secret-1234567890abcdef",
        database_url="postgresql+asyncpg://app:strong-pw@db.example.com:5432/navisure",
    )
    with pytest.raises(HTTPException) as exc:
        _signing_secret(same_cfg)
    assert exc.value.status_code == 503

    distinct_cfg = Settings(
        app_env="production",
        supabase_jwt_secret="strong-jwt-secret-1234567890abcdef",
        verification_proof_secret="separate-proof-key-9876543210fedcba",
        n8n_webhook_secret="strong-n8n-secret-1234567890abcdef",
        database_url="postgresql+asyncpg://app:strong-pw@db.example.com:5432/navisure",
    )
    distinct_cfg.validate_production_secrets()
    assert _signing_secret(distinct_cfg) == "separate-proof-key-9876543210fedcba"


def test_audit_h2_navisure_has_consent_oracle_closed(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    _settings, _secret = pg18_test_settings
    # Migration 0017 mirror parity check
    db_0017 = (REPO_ROOT / "database" / "migrations" / "0017_fix_consent_oracle.sql").read_bytes()
    supa_0017 = (REPO_ROOT / "supabase" / "migrations" / "202612130017_fix_consent_oracle.sql").read_bytes()
    assert db_0017 == supa_0017

    victim = str(uuid.uuid4())
    attacker = str(uuid.uuid4())
    adv_uid = str(uuid.uuid4())
    adv_id = str(uuid.uuid4())
    slot_id = str(uuid.uuid4())
    appt_id = str(uuid.uuid4())

    try:
        setup = psql_exec(
            f"""
            INSERT INTO auth.users (id, email) VALUES
              ('{victim}'::uuid, 'h2.v.{victim[:6]}@navisure.test'),
              ('{attacker}'::uuid, 'h2.a.{attacker[:6]}@navisure.test'),
              ('{adv_uid}'::uuid, 'h2.adv.{adv_uid[:6]}@navisure.test')
            ON CONFLICT DO NOTHING;
            INSERT INTO public.user_roles (user_id, role, is_active) VALUES
              ('{adv_uid}'::uuid, 'advisor', true)
            ON CONFLICT DO NOTHING;
            INSERT INTO public.customer_consents (user_id, purpose, template_version, granted, source_surface)
            VALUES ('{victim}'::uuid, 'ai_advisory', '1.1.0-draft', true, 'h2_test')
            ON CONFLICT (user_id, purpose) DO UPDATE SET granted = true;
            INSERT INTO public.advisors (
              id, user_id, advisor_code, full_name, contact_email, city_region,
              credential_reference, verification_stage, specializations, languages, years_experience
            ) VALUES (
              '{adv_id}'::uuid, '{adv_uid}'::uuid, 'h2-adv-{adv_id[:6]}', 'H2 Advisor',
              'h2adv@navisure.test', 'Delhi', 'IRDAI-H2-1', 'verified',
              ARRAY['pure_term'], ARRAY['en']::public.supported_locale[], 6
            );
            INSERT INTO public.advisor_availability_slots (id, advisor_id, slot_code, starts_at, ends_at, is_booked)
            VALUES ('{slot_id}'::uuid, '{adv_id}'::uuid, 'h2-slot-{slot_id[:6]}', now() + interval '4 days', now() + interval '4 days 30 minutes', true);
            INSERT INTO public.appointments (
              id, appointment_code, customer_user_id, advisor_id, slot_id, starts_at, ends_at,
              topic, status
            ) VALUES (
              '{appt_id}'::uuid, 'h2-appt-{appt_id[:6]}', '{victim}'::uuid, '{adv_id}'::uuid, '{slot_id}'::uuid,
              now() + interval '4 days', now() + interval '4 days 30 minutes',
              'H2 check', 'confirmed'
            );
            """
        )
        assert setup.returncode == 0, setup.stderr

        # 1. Victim querying OWN consent -> true
        claims_v = json.dumps({"sub": victim, "role": "authenticated"})
        own = psql_exec(
            f"""
            BEGIN;
            SELECT set_config('request.jwt.claims', '{claims_v}', true);
            SET LOCAL ROLE authenticated;
            SELECT public.navisure_has_consent('{victim}'::uuid, 'ai_advisory'::public.consent_purpose)::text;
            COMMIT;
            """
        )
        assert own.returncode == 0 and own.stdout.strip() == "true", own.stderr + own.stdout

        # 2. Unrelated authenticated attacker querying VICTIM consent -> false (NO oracle leak!)
        claims_a = json.dumps({"sub": attacker, "role": "authenticated"})
        cross = psql_exec(
            f"""
            BEGIN;
            SELECT set_config('request.jwt.claims', '{claims_a}', true);
            SET LOCAL ROLE authenticated;
            SELECT public.navisure_has_consent('{victim}'::uuid, 'ai_advisory'::public.consent_purpose)::text;
            COMMIT;
            """
        )
        assert cross.returncode == 0 and cross.stdout.strip() == "false", cross.stderr + cross.stdout

        # 3. Assigned advisor querying victim's consent -> true
        claims_adv = json.dumps({"sub": adv_uid, "role": "authenticated"})
        adv_chk = psql_exec(
            f"""
            BEGIN;
            SELECT set_config('request.jwt.claims', '{claims_adv}', true);
            SET LOCAL ROLE authenticated;
            SELECT public.navisure_has_consent('{victim}'::uuid, 'ai_advisory'::public.consent_purpose)::text;
            COMMIT;
            """
        )
        assert adv_chk.returncode == 0 and adv_chk.stdout.strip() == "true", adv_chk.stderr + adv_chk.stdout

        # 4. Assigned advisor querying unrelated attacker's consent -> false
        adv_other = psql_exec(
            f"""
            BEGIN;
            SELECT set_config('request.jwt.claims', '{claims_adv}', true);
            SET LOCAL ROLE authenticated;
            SELECT public.navisure_has_consent('{attacker}'::uuid, 'ai_advisory'::public.consent_purpose)::text;
            COMMIT;
            """
        )
        assert adv_other.returncode == 0 and adv_other.stdout.strip() == "false", adv_other.stderr + adv_other.stdout

        # 5. Service context querying victim's consent -> true
        svc_chk = psql_exec(
            f"SELECT public.navisure_has_consent('{victim}'::uuid, 'ai_advisory'::public.consent_purpose)::text;"
        )
        assert svc_chk.returncode == 0 and svc_chk.stdout.strip() == "true", svc_chk.stderr + svc_chk.stdout

        # 6. anon denied EXECUTE
        anon_chk = psql_exec(
            f"""
            BEGIN;
            SELECT set_config('request.jwt.claims', '{{"role":"anon"}}', true);
            SET LOCAL ROLE anon;
            SELECT public.navisure_has_consent('{victim}'::uuid, 'ai_advisory'::public.consent_purpose)::text;
            COMMIT;
            """
        )
        assert anon_chk.returncode != 0 and "permission denied" in anon_chk.stderr.lower()
    finally:
        psql_exec(f"DELETE FROM public.appointments WHERE id = '{appt_id}'::uuid;")
        psql_exec(f"DELETE FROM public.advisor_availability_slots WHERE id = '{slot_id}'::uuid;")
        psql_exec(f"DELETE FROM public.advisors WHERE id = '{adv_id}'::uuid;")
        psql_exec(f"DELETE FROM auth.users WHERE id IN ('{victim}'::uuid, '{attacker}'::uuid, '{adv_uid}'::uuid);")


async def test_audit_m2_policylens_storage_cleanup_on_db_failure(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    base_settings, jwt_secret = pg18_test_settings
    cloud_settings = base_settings.model_copy(
        update={
            "supabase_url": "https://test-proj.supabase.co",
            "supabase_service_role_key": "fake-service-role-key-for-mock-test",
        }
    )
    app = create_app(cloud_settings)
    uid = str(uuid.uuid4())
    # Force DB insert failure right after Storage upload by mocking get_rls_session
    from app.core.deps import get_current_principal, get_rls_session

    fake_principal = AuthenticatedPrincipal(
        user_id=uuid.UUID(uid),
        role="customer",
        account_status="active",
        email="m2@navisure.test",
        jwt_subject=uid,
    )

    uploaded_urls: list[str] = []
    deleted_urls: list[str] = []
    delete_raises = {"val": False}
    upload_status = {"val": 201}

    class _FakeAsyncClient:
        def __init__(self, *args: object, **kwargs: object) -> None:
            pass

        async def __aenter__(self) -> _FakeAsyncClient:
            return self

        async def __aexit__(self, *args: object) -> None:
            pass

        async def post(self, url: str, **kwargs: object) -> MagicMock:
            uploaded_urls.append(url)
            resp = MagicMock()
            resp.status_code = upload_status["val"]
            return resp

        async def delete(self, url: str, **kwargs: object) -> MagicMock:
            deleted_urls.append(url)
            if delete_raises["val"]:
                raise RuntimeError("Storage delete network timeout")
            resp = MagicMock()
            resp.status_code = 200
            return resp

    class _FailingDb:
        async def execute(self, stmt: object, params: object = None) -> MagicMock:
            sql = str(stmt)
            if "navisure_has_consent" in sql:
                res = MagicMock()
                res.scalar_one.return_value = True
                return res
            raise RuntimeError("simulated DB insert failure")

    app.dependency_overrides[get_current_principal] = lambda: fake_principal

    async def _override_db():  # type: ignore[no-untyped-def]
        yield _FailingDb()

    app.dependency_overrides[get_rls_session] = _override_db

    pdf_bytes = _make_minimal_pdf()
    headers = {"Authorization": f"Bearer {mint_test_jwt(uid, jwt_secret)}"}

    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app, raise_app_exceptions=False),
            base_url="http://testserver",
        ) as client:
            with patch("app.api.v1.frontend_bridge.httpx.AsyncClient", _FakeAsyncClient):
                # Case 1: Upload succeeds, DB fails -> exact uploaded URL deleted, original 500 preserved
                r1 = await client.post(
                    "/api/v1/policylens/upload",
                    headers=headers,
                    files={"file": ("m2.pdf", pdf_bytes, "application/pdf")},
                )
                assert r1.status_code == 500
                assert len(uploaded_urls) == 1
                assert deleted_urls == uploaded_urls  # ONLY the exact uploaded object!

                # Case 2: Storage cleanup itself fails -> original DB failure still surfaces (never masked)
                uploaded_urls.clear()
                deleted_urls.clear()
                delete_raises["val"] = True
                r2 = await client.post(
                    "/api/v1/policylens/upload",
                    headers=headers,
                    files={"file": ("m2.pdf", pdf_bytes, "application/pdf")},
                )
                assert r2.status_code == 500
                assert len(deleted_urls) == 1

                # Case 3: Upload fails before DB insert -> NO compensating DELETE executed
                uploaded_urls.clear()
                deleted_urls.clear()
                delete_raises["val"] = False
                upload_status["val"] = 500
                r3 = await client.post(
                    "/api/v1/policylens/upload",
                    headers=headers,
                    files={"file": ("m2.pdf", pdf_bytes, "application/pdf")},
                )
                assert r3.status_code == 502
                assert deleted_urls == []
    finally:
        app.dependency_overrides.clear()
        await dispose_all_engines()
