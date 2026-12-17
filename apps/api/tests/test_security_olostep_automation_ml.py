"""Negative security, Advisor KYC/Admin governance, Olostep ingestion & Automation tests."""

from __future__ import annotations

import base64
from datetime import UTC, datetime, timedelta
from unittest.mock import patch

import httpx
import jwt
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.services.ml_worker_client import (
    classify_intent_via_worker,
    summarize_clause_via_worker,
    verify_claim_nli_via_worker,
)
from app.services.olostep_ingestion import (
    extract_structured_product_from_markdown,
    validate_permitted_source_url,
)
from automation.workers.outbox_processor import (
    dispatch_signed_n8n_webhook,
    sign_webhook_payload,
)
from tests.conftest import mint_test_jwt, psql_exec


def _seed_test_user(user_id: str, email: str, full_name: str, role: str = "customer") -> None:
    sql = f"""
    INSERT INTO auth.users (id, email)
    VALUES ('{user_id}', '{email}')
    ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.users (id, email, full_name, preferred_locale, data_origin)
    VALUES ('{user_id}', '{email}', '{full_name}', 'en', 'live_verified')
    ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.user_roles (user_id, role, is_active, assigned_reason)
    VALUES ('{user_id}', '{role}'::public.app_role, true, 'Pytest governance setup')
    ON CONFLICT (user_id, role) DO UPDATE SET is_active = true;
    """
    r = psql_exec(sql)
    assert r.returncode == 0, r.stderr


def test_negative_security_advisor_kyc_and_admin_governance(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    settings, jwt_secret = pg18_test_settings
    cust_id = "c1111111-1111-1111-1111-111111111111"
    adv_uid = "a2222222-2222-2222-2222-222222222222"
    ops_uid = "b3333333-3333-3333-3333-333333333333"
    adm_uid = "d4444444-4444-4444-4444-444444444444"

    _seed_test_user(cust_id, "sec-cust@navisure.test", "Sec Customer", "customer")
    _seed_test_user(adv_uid, "sec-adv@navisure.test", "Sec Advisor", "customer")
    _seed_test_user(ops_uid, "sec-ops@navisure.test", "Sec Ops", "ops")
    _seed_test_user(adm_uid, "sec-adm@navisure.test", "Sec Admin", "admin")

    cust_jwt = mint_test_jwt(cust_id, jwt_secret)
    adv_jwt = mint_test_jwt(adv_uid, jwt_secret)
    ops_jwt = mint_test_jwt(ops_uid, jwt_secret)
    adm_jwt = mint_test_jwt(adm_uid, jwt_secret)

    expired_jwt = jwt.encode(
        {
            "sub": cust_id,
            "role": "authenticated",
            "exp": int((datetime.now(UTC) - timedelta(minutes=5)).timestamp()),
        },
        jwt_secret,
        algorithm="HS256",
    )
    forged_jwt = jwt.encode(
        {"sub": adm_uid, "role": "authenticated"},
        "wrong-forged-secret",
        algorithm="HS256",
    )

    app = create_app(settings)
    with TestClient(app) as client:
        # 1. Expired & forged JWTs rejected
        assert (
            client.get(
                "/api/v1/auth/me", headers={"Authorization": f"Bearer {expired_jwt}"}
            ).status_code
            == 401
        )
        assert (
            client.get(
                "/api/v1/auth/me", headers={"Authorization": f"Bearer {forged_jwt}"}
            ).status_code
            == 401
        )

        # 2. Pre-consent signup OTP blocked & Google OAuth locked cleanly
        assert (
            client.post(
                "/api/v1/auth/otp/send",
                json={"email": "new@navisure.test", "flow": "signup", "consent_accepted": False},
            ).status_code
            == 403
        )
        assert client.get("/api/v1/auth/google/start").status_code == 423

        # 3. Spoofed X-Role header cannot bypass RBAC
        assert (
            client.get(
                "/api/v1/admin/customers/scrubbed",
                headers={"Authorization": f"Bearer {cust_jwt}", "X-Role": "admin"},
            ).status_code
            == 403
        )

        # 4. Advisor onboarding + KYC upload stays pending_admin_review
        pdf_b64 = base64.b64encode(b"%PDF-1.4 NaviSuRe IRDAI License KYC Specimen").decode("ascii")
        onb = client.post(
            "/api/v1/advisor/onboarding",
            headers={"Authorization": f"Bearer {adv_jwt}"},
            json={
                "full_name": "Kiran Advisor",
                "city_region": "Hyderabad",
                "credential_reference": "IRDAI-IND-998811",
                "specializations": ["pure_term"],
                "languages": ["en", "te"],
                "years_experience": 7,
                "guidance_approach": "Clear deterministic protection gap reviews without pushy sales.",
                "kyc_document_name": "irdai_cert.pdf",
                "kyc_document_b64": pdf_b64,
            },
        )
        assert onb.status_code == 201, onb.text
        adv_data = onb.json()
        assert adv_data["verification_stage"] == "pending_admin_review"
        assert adv_data["kyc_review_status"] == "submitted_pending_review"
        adv_code = adv_data["advisor_code"]

        # 5. Ops cannot verify advisor or change RBAC; Ops CAN review checklist
        assert (
            client.post(
                f"/api/v1/admin/advisors/{adv_code}/decision",
                headers={"Authorization": f"Bearer {ops_jwt}"},
                json={"decision": "verified", "rationale": "Ops attempting unauthorized final approval"},
            ).status_code
            == 403
        )
        assert (
            client.post(
                f"/api/v1/admin/advisors/{adv_code}/ops-checklist",
                headers={"Authorization": f"Bearer {ops_jwt}"},
                json={"checklist_reviewed": True, "rationale": "Verified KYC license PDF format and issuer code."},
            ).status_code
            == 200
        )

        # 6. Admin verifies advisor -> advisor can now publish slots & book/reschedule/cancel
        verify_res = client.post(
            f"/api/v1/admin/advisors/{adv_code}/decision",
            headers={"Authorization": f"Bearer {adm_jwt}"},
            json={"decision": "verified", "rationale": "Verified KYC document and IRDAI registration ID cleanly."},
        )
        assert verify_res.status_code == 200, verify_res.text
        assert verify_res.json()["verification_stage"] == "verified"

        now_base = datetime.now(UTC) + timedelta(days=3)
        slot1 = client.post(
            "/api/v1/advisor/slots",
            headers={"Authorization": f"Bearer {adv_jwt}"},
            json={
                "starts_at": now_base.isoformat(),
                "ends_at": (now_base + timedelta(minutes=30)).isoformat(),
            },
        )
        slot2 = client.post(
            "/api/v1/advisor/slots",
            headers={"Authorization": f"Bearer {adv_jwt}"},
            json={
                "starts_at": (now_base + timedelta(hours=1)).isoformat(),
                "ends_at": (now_base + timedelta(hours=1, minutes=30)).isoformat(),
            },
        )
        assert slot1.status_code == 201 and slot2.status_code == 201

        # 7. Anti-self-lockout guard blocks demoting the final remaining admin
        demote = client.post(
            f"/api/v1/admin/users/{adm_uid}/role",
            headers={"Authorization": f"Bearer {adm_jwt}"},
            json={"role": "admin", "active": False, "rationale": "Attempting to demote last remaining administrator"},
        )
        assert demote.status_code == 409, demote.text

        # 8. Booking -> Reschedule -> Follow-up -> Cancel
        bk = client.post(
            "/api/v1/appointments/book",
            headers={"Authorization": f"Bearer {cust_jwt}"},
            json={
                "advisor_id": adv_data["id"],
                "slot_id": slot1.json()["id"],
                "topic": "Need gap review with verified advisor",
            },
        )
        assert bk.status_code == 201, bk.text
        apid = bk.json()["id"]

        resch = client.patch(
            f"/api/v1/appointments/{apid}/reschedule",
            headers={"Authorization": f"Bearer {cust_jwt}"},
            json={"new_slot_id": slot2.json()["id"], "reason": "Moving meeting forward one hour"},
        )
        assert resch.status_code == 200 and resch.json()["status"] == "rescheduled"

        fu = client.post(
            "/api/v1/advisor/follow-ups",
            headers={"Authorization": f"Bearer {adv_jwt}"},
            json={
                "appointment_id": apid,
                "summary_note": "Reviewed coverage gap assumptions without altering deterministic output.",
                "next_steps": ["Confirm liquid assets", "Review term tenure"],
                "share_follow_up_with_customer": True,
            },
        )
        assert fu.status_code == 201

        cancel = client.post(
            f"/api/v1/appointments/{apid}/cancel",
            headers={"Authorization": f"Bearer {cust_jwt}"},
            json={"reason": "Customer requested cancellation after follow-up."},
        )
        assert cancel.status_code == 200 and cancel.json()["status"] == "cancelled"


def test_olostep_ingestion_review_and_n8n_hmac_idempotency(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    settings, jwt_secret = pg18_test_settings
    adm_uid = "d4444444-4444-4444-4444-444444444444"
    _seed_test_user(adm_uid, "sec-adm@navisure.test", "Sec Admin", "admin")
    adm_jwt = mint_test_jwt(adm_uid, jwt_secret)

    # URL allowlist rejects disallowed hosts cleanly
    try:
        validate_permitted_source_url("https://untrusted-example.com/policy")
        raise AssertionError("Expected PermissionError for untrusted host")
    except PermissionError:
        pass

    norm = extract_structured_product_from_markdown(
        markdown="# Sample Term Protection Guide\n- Covers pure term life death benefit.\n- Excludes 12-month suicide period.",
        source_url="https://irdai.gov.in/life-insurers",
        insurer_name="IRDAI Registry Specimen",
    )
    assert norm.product_code.startswith("olo-")

    app = create_app(settings)
    with TestClient(app) as client:
        with patch(
            "app.api.v1.ingestion.fetch_olostep_scrape",
            return_value={
                "scrape_id": "scrape_test_001",
                "source_url": "https://irdai.gov.in/life-insurers",
                "markdown_content": "# Official Public Term Guide\n- Life protection cover.\n- Excludes undisclosed non-disclosure.",
                "credits_consumed": 1,
            },
        ):
            crawl = client.post(
                "/api/v1/admin/ingestion/olostep-crawl",
                headers={"Authorization": f"Bearer {adm_jwt}"},
                json={"source_url": "https://irdai.gov.in/life-insurers"},
            )
            assert crawl.status_code == 201, crawl.text
            cdata = crawl.json()
            assert cdata["publication_state"] == "under_review"
            assert cdata["review_disposition"] == "pending_review"

            pub = client.post(
                f"/api/v1/admin/ingestion/jobs/{cdata['job_code']}/review",
                headers={"Authorization": f"Bearer {adm_jwt}"},
                json={
                    "action": "approve_and_publish",
                    "rationale": "Admin validated official IRDAI public reference text and provenance.",
                },
            )
            assert pub.status_code == 200, pub.text
            assert pub.json()["review_disposition"] == "approved_published"
            assert pub.json()["published_product"]["publication_state"] == "published_live"

        # HMAC & n8n idempotency verification
        ev_payload = {
            "event_id": "evt-hmac-check-001",
            "workflow_key": "appointment_booked",
            "outbox_event_id": None,
            "aggregate_type": "appointment",
            "summary": "Verified HMAC webhook integration",
        }
        # Bad signature -> 401
        bad = client.post(
            "/api/v1/automation/n8n-event",
            json=ev_payload,
            headers={"X-NaviSuRe-Signature": "deadbeef"},
        )
        assert bad.status_code == 401

        sig = sign_webhook_payload("navisure-local-n8n-hmac-dev-key", ev_payload)
        first = client.post(
            "/api/v1/automation/n8n-event",
            json=ev_payload,
            headers={"X-NaviSuRe-Signature": sig},
        )
        assert first.status_code == 200 and first.json()["duplicate"] is False

        replay = client.post(
            "/api/v1/automation/n8n-event",
            json=ev_payload,
            headers={"X-NaviSuRe-Signature": sig},
        )
        assert replay.status_code == 200 and replay.json()["duplicate"] is True

        # Comms readiness check
        ready = client.get(
            "/api/v1/admin/communications/readiness",
            headers={"Authorization": f"Bearer {adm_jwt}"},
        )
        assert ready.status_code == 200
        assert ready.json()["sms_otp"]["locked"] is True
        assert ready.json()["whatsapp_business"]["locked"] is True
        assert ready.json()["google_oauth"]["locked"] is True
        assert ready.json()["indian_telephony_voice"]["locked"] is True
        assert callable(dispatch_signed_n8n_webhook)

    cl = psql_exec(
        "DELETE FROM public.recommendation_hard_filter_results WHERE product_id IN (SELECT id FROM public.insurance_products WHERE is_synthetic_fixture = false);"
        "DELETE FROM public.recommendation_candidates WHERE product_id IN (SELECT id FROM public.insurance_products WHERE is_synthetic_fixture = false);"
        "DELETE FROM public.product_extraction_evidence WHERE product_version_id IN (SELECT pv.id FROM public.product_versions pv JOIN public.insurance_products p ON p.id = pv.product_id WHERE p.is_synthetic_fixture = false);"
        "DELETE FROM public.ingestion_jobs WHERE product_id IN (SELECT id FROM public.insurance_products WHERE is_synthetic_fixture = false) OR job_code = 'olo-test-001';"
        "DELETE FROM public.product_versions WHERE product_id IN (SELECT id FROM public.insurance_products WHERE is_synthetic_fixture = false);"
        "DELETE FROM public.insurance_products WHERE is_synthetic_fixture = false;"
        "DELETE FROM public.insurers WHERE is_synthetic_fixture = false;"
    )
    assert cl.returncode == 0, cl.stderr


async def test_ml_worker_client_integration_and_graceful_fallback() -> None:
    """Verify ML worker HTTP client parses live predictions and falls back safely when offline."""
    offline = await classify_intent_via_worker("http://127.0.0.1:59999", "Need term life cover")
    assert offline is None

    def _mock_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/v1/classify-intent":
            return httpx.Response(
                200,
                json={"model_id": "ai4bharat/IndicBERTv2-MLM-only", "intent": "policy_auditor", "confidence": 0.42},
            )
        if request.url.path == "/v1/verify-claim-nli":
            return httpx.Response(
                200,
                json={"model_id": "facebook/bart-large-mnli", "verdict": "unknown_requires_review", "probabilities": {"entailment": 0.01}},
            )
        return httpx.Response(
            200,
            json={"model_id": "google/flan-t5-base", "summary": "Plain summary."},
        )

    transport = httpx.MockTransport(_mock_handler)
    real_async_client = httpx.AsyncClient

    def _patched_client(*args: object, **kwargs: object) -> httpx.AsyncClient:
        kwargs["transport"] = transport
        kwargs.pop("trust_env", None)
        return real_async_client(**kwargs)  # type: ignore[arg-type]

    with patch("app.services.ml_worker_client.httpx.AsyncClient", side_effect=_patched_client):
        intent = await classify_intent_via_worker("http://ml-worker:58002", "Check exclusions in my policy")
        nli = await verify_claim_nli_via_worker(
            "http://ml-worker:58002",
            "Suicide excluded first year.",
            "Covered in month 6.",
        )
        summary = await summarize_clause_via_worker(
            "http://ml-worker:58002",
            "Pure term plans pay death benefits to nominees.",
        )
    assert intent is not None and intent["intent"] == "policy_auditor"
    assert nli is not None and nli["verdict"] == "unknown_requires_review"
    assert summary is not None and summary["summary"] == "Plain summary."
