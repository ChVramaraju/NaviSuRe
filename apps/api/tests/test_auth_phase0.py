"""Phase 0 Authentication, Google OAuth, JIT Provisioning & Pre-Consent Registration Tests."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import patch

import httpx
import jwt

from app.core.config import Settings
from app.main import create_app
from app.services.comms_providers import CommunicationDeliveryResult
from conftest import psql_exec


async def test_phase0_google_oauth_capabilities_and_start_url(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    base_settings, _ = pg18_test_settings
    configured = base_settings.model_copy(
        update={
            "google_oauth_client_id": "955643594694-testclient.apps.googleusercontent.com",
            "supabase_url": "https://gnqvmhqrrsasevomqvci.supabase.co",
        }
    )
    app = create_app(configured)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        caps = await client.get("/api/v1/auth/capabilities")
        assert caps.status_code == 200
        assert caps.json()["google_oauth"] is True

        ok_start = await client.get(
            "/api/v1/auth/google/start",
            params={"redirect_to": "http://localhost:3000/auth/callback"},
        )
        assert ok_start.status_code == 200
        assert "provider=google" in ok_start.json()["authorize_url"]
        assert "auth%2Fcallback" in ok_start.json()["authorize_url"]

        bad_origin = await client.get(
            "/api/v1/auth/google/start",
            params={"redirect_to": "https://evil.example/steal"},
        )
        assert bad_origin.status_code == 400


async def test_phase0_pre_consent_registration_enforces_proof_and_consent(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    base_settings, jwt_secret = pg18_test_settings
    app = create_app(base_settings)
    transport = httpx.ASGITransport(app=app)

    test_email = f"phase0.reg.{uuid.uuid4().hex[:8]}@navisure.test"
    sent_codes: list[str] = []

    async def fake_resend(*, html_body: str, **kwargs: object) -> CommunicationDeliveryResult:
        import re

        m = re.search(r">(\d{6})<", html_body)
        if m:
            sent_codes.append(m.group(1))
        return CommunicationDeliveryResult(
            channel="email",
            delivered=True,
            status="dispatched",
            provider="resend",
            external_id="re_test_123",
        )

    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        # Duplicate existing synthetic customer email rejected cleanly (409)
        dup_email = psql_exec("SELECT email FROM public.users LIMIT 1;").stdout.strip()
        dup = await client.post(
            "/api/v1/auth/register/challenge",
            json={"full_name": "Existing User", "email": dup_email, "preferred_locale": "en"},
        )
        assert dup.status_code == 409

        with patch("app.services.auth_registration.dispatch_resend_email", side_effect=fake_resend):
            chal = await client.post(
                "/api/v1/auth/register/challenge",
                json={"full_name": "Ananya Iyer", "email": test_email, "preferred_locale": "en"},
            )
            assert chal.status_code == 200
            assert chal.json()["otp_dispatched"] is True
            assert len(sent_codes) == 1

            # Zero accounts created in PostgreSQL prior to verification & consent
            user_count = psql_exec(
                f"SELECT count(*) FROM public.users WHERE lower(email) = lower('{test_email}');"
            ).stdout.strip()
            assert user_count == "0"

            # Cooldown blocks immediate resend
            cooldown = await client.post(
                "/api/v1/auth/register/challenge",
                json={"full_name": "Ananya Iyer", "email": test_email, "preferred_locale": "en"},
            )
            assert cooldown.status_code == 429

        # Wrong OTP rejected (400)
        wrong = await client.post(
            "/api/v1/auth/register/verify",
            json={"email": test_email, "code": "000000" if sent_codes[0] != "000000" else "999999"},
        )
        assert wrong.status_code == 400

        # Valid OTP returns verification proof while still creating 0 accounts
        verified = await client.post(
            "/api/v1/auth/register/verify",
            json={"email": test_email, "code": sent_codes[0]},
        )
        assert verified.status_code == 200
        proof = verified.json()["verification_proof"]
        assert verified.json()["verified"] is True

        # Missing consent rejected 403
        no_consent = await client.post(
            "/api/v1/auth/register/complete",
            json={
                "full_name": "Ananya Iyer",
                "email": test_email,
                "password": "StrongPassword123",
                "preferred_locale": "en",
                "verification_proof": proof,
                "consent_accepted": False,
            },
        )
        assert no_consent.status_code == 403

        # Tampered proof rejected 401
        bad_proof = await client.post(
            "/api/v1/auth/register/complete",
            json={
                "full_name": "Ananya Iyer",
                "email": test_email,
                "password": "StrongPassword123",
                "preferred_locale": "en",
                "verification_proof": "tampered.jwt.tokenvalue123456",
                "consent_accepted": True,
            },
        )
        assert bad_proof.status_code == 401

        # Unused dummy check on secret usage
        assert len(jwt_secret) >= 16


async def test_phase0_jit_provisioning_for_trusted_supabase_issuer(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    base_settings, jwt_secret = pg18_test_settings
    trusted_settings = base_settings.model_copy(
        update={"supabase_url": "https://gnqvmhqrrsasevomqvci.supabase.co"}
    )
    app = create_app(trusted_settings)
    new_uid = str(uuid.uuid4())
    now = datetime.now(UTC)

    trusted_jwt = jwt.encode(
        {
            "sub": new_uid,
            "role": "admin",  # Ignored: DB trigger always enforces 'customer'
            "aud": "authenticated",
            "iss": "https://gnqvmhqrrsasevomqvci.supabase.co/auth/v1",
            "email": f"oauth.{new_uid[:8]}@navisure.test",
            "email_verified": True,
            "user_metadata": {"full_name": "Rohan GoogleUser", "preferred_locale": "en"},
            "app_metadata": {"provider": "google"},
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(hours=1)).timestamp()),
        },
        jwt_secret,
        algorithm="HS256",
    )

    untrusted_uid = str(uuid.uuid4())
    untrusted_jwt = jwt.encode(
        {
            "sub": untrusted_uid,
            "role": "authenticated",
            "aud": "authenticated",
            "iss": "https://untrusted.example/auth/v1",
            "email": "spoof@navisure.test",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(hours=1)).timestamp()),
        },
        jwt_secret,
        algorithm="HS256",
    )

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        untrusted = await client.get(
            "/api/v1/auth/me", headers={"Authorization": f"Bearer {untrusted_jwt}"}
        )
        assert untrusted.status_code == 401

        me = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {trusted_jwt}"})
        assert me.status_code == 200
        body = me.json()
        assert body["user_id"] == new_uid
        assert body["role"] == "customer"

    stored_name = psql_exec(
        f"SELECT full_name FROM public.users WHERE id = '{new_uid}'::uuid;"
    ).stdout.strip()
    assert stored_name == "Rohan GoogleUser"

    # Cleanup test user
    psql_exec(f"DELETE FROM auth.users WHERE id = '{new_uid}'::uuid;")


async def test_phase1_auth_security_otp_recovery_refresh_revocation_and_account_linking(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    """Verify invalid credentials, suspended account block, OTP cooldown/attempts, recovery, refresh, logout revocation & Google linking."""
    base_settings, jwt_secret = pg18_test_settings
    trusted = base_settings.model_copy(
        update={
            "supabase_url": "https://gnqvmhqrrsasevomqvci.supabase.co",
            "resend_api_key": "re_test_key_local",
            "supabase_service_role_key": "srk_test_local",
        }
    )
    app = create_app(trusted)
    uid = str(uuid.uuid4())
    email = f"phase1.sec.{uid[:8]}@navisure.test"
    now = datetime.now(UTC)

    # Seed user with email_password
    psql_exec(
        f"INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data) VALUES "
        f"('{uid}'::uuid, '{email}', '{{\"full_name\":\"Priya Nair\"}}'::jsonb, '{{\"provider\":\"email\"}}'::jsonb);"
    )

    class _FakeResp:
        def __init__(self, status_code: int, payload: dict[str, object] | None = None, text_val: str = ""):
            self.status_code = status_code
            self._payload = payload or {}
            self.text = text_val
            self.content = b"{}" if payload is not None else b""

        def json(self) -> dict[str, object]:
            return self._payload

    dispatched_subjects: list[str] = []

    async def fake_resend_dispatch(*, subject: str, **kwargs: object) -> CommunicationDeliveryResult:
        dispatched_subjects.append(subject)
        return CommunicationDeliveryResult(
            channel="email",
            delivered=True,
            status="dispatched",
            provider="resend",
            external_id="re_phase1_mock",
        )

    orig_post = httpx.AsyncClient.post

    async def fake_httpx_post(self: object, url: str, **kwargs: object) -> object:
        url_str = str(url)
        if "gnqvmhqrrsasevomqvci.supabase.co" not in url_str:
            return await orig_post(self, url, **kwargs)  # type: ignore[arg-type]
        if "token?grant_type=password" in url_str:
            body = kwargs.get("json") or {}
            if isinstance(body, dict) and body.get("password") == "WrongPass123":
                return _FakeResp(400, {"error": "invalid_grant"})
            return _FakeResp(
                200,
                {
                    "access_token": "tok-access-1",
                    "refresh_token": "tok-refresh-1",
                    "expires_in": 3600,
                    "user": {"id": uid, "email": email},
                },
            )
        if "token?grant_type=refresh_token" in url_str:
            body = kwargs.get("json") or {}
            if isinstance(body, dict) and body.get("refresh_token") == "expired-refresh":
                return _FakeResp(400, {"error": "invalid_grant"})
            return _FakeResp(
                200,
                {"access_token": "tok-access-2", "refresh_token": "tok-refresh-2", "expires_in": 3600},
            )
        if "/auth/v1/admin/generate_link" in url_str:
            body = kwargs.get("json") or {}
            link_type = body.get("type") if isinstance(body, dict) else "magiclink"
            return _FakeResp(
                200,
                {
                    "properties": {
                        "email_otp": "654321",
                        "action_link": f"https://gnqvmhqrrsasevomqvci.supabase.co/auth/v1/verify?type={link_type}",
                    }
                },
            )
        if "/auth/v1/logout" in url_str:
            return _FakeResp(204, {})
        return _FakeResp(200, {})

    orig_put = httpx.AsyncClient.put

    async def fake_httpx_put(self: object, url: str, **kwargs: object) -> object:
        url_str = str(url)
        if "gnqvmhqrrsasevomqvci.supabase.co" not in url_str:
            return await orig_put(self, url, **kwargs)  # type: ignore[arg-type]
        if "/auth/v1/user" in url_str:
            headers = kwargs.get("headers") or {}
            if isinstance(headers, dict) and "expired" in str(headers.get("Authorization", "")):
                return _FakeResp(401, {"error": "expired"})
            return _FakeResp(200, {"id": uid, "email": email, "user_metadata": {"full_name": "Priya Nair"}})
        return _FakeResp(200, {})

    user_jwt = jwt.encode(
        {
            "sub": uid,
            "role": "authenticated",
            "aud": "authenticated",
            "iss": "https://gnqvmhqrrsasevomqvci.supabase.co/auth/v1",
            "email": email,
            "app_metadata": {"provider": "google"},
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(hours=1)).timestamp()),
        },
        jwt_secret,
        algorithm="HS256",
    )

    transport = httpx.ASGITransport(app=app)
    with (
        patch("httpx.AsyncClient.post", new=fake_httpx_post),
        patch("httpx.AsyncClient.put", new=fake_httpx_put),
        patch("app.services.auth_emails.dispatch_resend_email", side_effect=fake_resend_dispatch),
    ):
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            # 1. Invalid password rejected (401); valid password succeeds (200)
            bad_login = await client.post(
                "/api/v1/auth/login",
                json={"email": email, "password": "WrongPass123"},
            )
            assert bad_login.status_code == 401

            ok_login = await client.post(
                "/api/v1/auth/login",
                json={"email": email, "password": "ValidPassword123"},
            )
            assert ok_login.status_code == 200
            assert ok_login.json()["access_token"] == "tok-access-1"

            # 2. Login OTP generates Supabase OTP + dispatches Resend + enforces 30s cooldown (429)
            otp1 = await client.post(
                "/api/v1/auth/otp/send",
                json={"email": email, "flow": "login", "consent_accepted": True},
            )
            assert otp1.status_code == 200
            assert otp1.json()["provider"] == "resend"

            otp_cd = await client.post(
                "/api/v1/auth/otp/resend",
                json={"email": email, "flow": "login", "consent_accepted": True},
            )
            assert otp_cd.status_code == 429

            # 3. Password recovery dispatches Resend recovery email + enforces cooldown (429)
            rec1 = await client.post(
                "/api/v1/auth/recover",
                json={"email": email, "redirect_to": "http://localhost:3000/reset-password"},
            )
            assert rec1.status_code == 200
            assert rec1.json()["accepted"] is True

            rec_cd = await client.post(
                "/api/v1/auth/recover",
                json={"email": email, "redirect_to": "http://localhost:3000/reset-password"},
            )
            assert rec_cd.status_code == 429

            # 4. Expired recovery token rejected (401); valid reset revokes token & sends alert email
            bad_reset = await client.post(
                "/api/v1/auth/reset-password",
                headers={"Authorization": "Bearer expired-token-123"},
                json={"new_password": "NewSecurePassword99"},
            )
            assert bad_reset.status_code == 401

            reset_ok = await client.post(
                "/api/v1/auth/reset-password",
                headers={"Authorization": f"Bearer {user_jwt}"},
                json={"new_password": "NewSecurePassword99"},
            )
            assert reset_ok.status_code == 200
            assert reset_ok.json()["session_revoked"] is True

            # Reusing revoked recovery/session JWT immediately fails 401
            reused = await client.get(
                "/api/v1/auth/me",
                headers={"Authorization": f"Bearer {user_jwt}"},
            )
            assert reused.status_code == 401

            # 5. Refresh token rotation & expired refresh rejection
            ref_ok = await client.post("/api/v1/auth/refresh", json={"refresh_token": "tok-refresh-1"})
            assert ref_ok.status_code == 200
            assert ref_ok.json()["access_token"] == "tok-access-2"
            ref_bad = await client.post("/api/v1/auth/refresh", json={"refresh_token": "expired-refresh"})
            assert ref_bad.status_code == 401

            # 6. Google OAuth sign-in on linked user (new session token with unique jti) appends google_oauth
            fresh_jwt = jwt.encode(
                {
                    "sub": uid,
                    "role": "authenticated",
                    "aud": "authenticated",
                    "iss": "https://gnqvmhqrrsasevomqvci.supabase.co/auth/v1",
                    "email": email,
                    "email_verified": True,
                    "app_metadata": {"provider": "google"},
                    "jti": str(uuid.uuid4()),
                    "iat": int(now.timestamp()) + 1,
                    "exp": int((now + timedelta(hours=1)).timestamp()) + 1,
                },
                jwt_secret,
                algorithm="HS256",
            )
            linked_me = await client.get(
                "/api/v1/auth/me",
                headers={"Authorization": f"Bearer {fresh_jwt}"},
            )
            assert linked_me.status_code == 200
            methods = psql_exec(
                f"SELECT array_to_string(verified_methods, ',') FROM public.users WHERE id = '{uid}'::uuid;"
            ).stdout.strip()
            assert "google_oauth" in methods

            # 7. Suspended account blocked (403) across login & /auth/me
            psql_exec(f"UPDATE public.users SET account_status = 'suspended' WHERE id = '{uid}'::uuid;")
            susp_login = await client.post(
                "/api/v1/auth/login",
                json={"email": email, "password": "ValidPassword123"},
            )
            assert susp_login.status_code == 403
            susp_me = await client.get(
                "/api/v1/auth/me",
                headers={"Authorization": f"Bearer {fresh_jwt}"},
            )
            assert susp_me.status_code == 403

    assert len(dispatched_subjects) == 3  # login OTP + password recovery + password updated
    psql_exec(f"DELETE FROM auth.users WHERE id = '{uid}'::uuid;")


async def test_branded_auth_email_templates_and_custom_domain_config() -> None:
    """Verify branded auth templates include NaviSuRe palette, mobile viewport, warning, and support contact."""
    from app.services.auth_emails import (
        send_auth_security_notification_email,
        send_login_otp_email,
        send_password_recovery_email,
        send_registration_otp_email,
    )
    from app.services.comms_providers import (
        CommunicationDeliveryResult,
        evaluate_external_channel_readiness,
    )

    captured: list[dict[str, object]] = []

    async def fake_dispatcher(**kwargs: object) -> CommunicationDeliveryResult:
        captured.append(dict(kwargs))
        return CommunicationDeliveryResult(
            channel="email",
            delivered=True,
            status="dispatched",
            provider="resend",
            external_id="re_tpl_test",
        )

    custom_settings = Settings(
        resend_api_key="re_test_key_local",
        resend_from_email="NaviSuRe <no-reply@syntraxapp.xyz>",
        support_email="support@syntraxapp.xyz",
    )
    sandbox_settings = Settings(
        resend_api_key="re_test_key_local",
        resend_from_email="NaviSuRe <onboarding@resend.dev>",
    )

    assert evaluate_external_channel_readiness(custom_settings)["email_resend"]["scope"] == "custom_domain_configured"
    assert evaluate_external_channel_readiness(sandbox_settings)["email_resend"]["scope"] == "sandbox_restricted"

    await send_registration_otp_email(
        settings=custom_settings,
        to_email="new.user@example.com",
        full_name="Ananya Rao",
        otp_code="482910",
        expires_minutes=10,
        dispatcher=fake_dispatcher,
    )
    await send_login_otp_email(
        settings=custom_settings,
        to_email="member@example.com",
        otp_code="739104",
        action_link="https://syntraxapp.xyz/auth/callback?token=demo",
        expires_minutes=10,
        dispatcher=fake_dispatcher,
    )
    await send_password_recovery_email(
        settings=custom_settings,
        to_email="member@example.com",
        action_link="https://syntraxapp.xyz/reset-password?token=demo",
        otp_code="918273",
        dispatcher=fake_dispatcher,
    )
    await send_auth_security_notification_email(
        settings=custom_settings,
        to_email="member@example.com",
        event_type="password_changed",
        full_name="Ananya Rao",
        dispatcher=fake_dispatcher,
    )

    assert len(captured) == 4
    for msg in captured:
        html_body = str(msg["html_body"])
        assert 'name="viewport"' in html_body
        assert "#713B4A" in html_body  # Deep Burgundy
        assert "#F7F1EB" in html_body  # Warm Ivory
        assert "#D8B991" in html_body  # Champagne Gold
        assert "support@syntraxapp.xyz" in html_body
        assert "Never share" in html_body
        assert msg["reply_to"] == "support@syntraxapp.xyz"
    assert "482910" in str(captured[0]["html_body"])
    assert "739104" in str(captured[1]["html_body"])
    assert "918273" in str(captured[2]["html_body"])
