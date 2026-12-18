"""Phase B Backend Identity Mapping, JIT Provisioning, Authorization & RLS Isolation Tests."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import httpx
import jwt

from app.core.config import Settings
from app.main import create_app
from conftest import psql_exec


def _mint_supabase_jwt(
    *,
    user_id: str,
    email: str,
    jwt_secret: str,
    full_name: str = "Customer One",
    role: str = "authenticated",
    email_verified: bool | None = True,
    provider: str = "google",
    iss: str = "https://gnqvmhqrrsasevomqvci.supabase.co/auth/v1",
) -> str:
    now = datetime.now(UTC)
    payload: dict[str, object] = {
        "sub": user_id,
        "jti": str(uuid.uuid4()),
        "role": role,
        "aud": "authenticated",
        "iss": iss,
        "email": email,
        "user_metadata": {"full_name": full_name, "preferred_locale": "en"},
        "app_metadata": {"provider": provider},
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=1)).timestamp()),
    }
    if email_verified is not None:
        payload["email_verified"] = email_verified
    return jwt.encode(payload, jwt_secret, algorithm="HS256")


async def test_phase_b_jit_provisioning_uuid_stability_collision_and_role_guards(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    base_settings, jwt_secret = pg18_test_settings
    trusted = base_settings.model_copy(
        update={"supabase_url": "https://gnqvmhqrrsasevomqvci.supabase.co"}
    )
    app = create_app(trusted)

    uid_a = str(uuid.uuid4())
    email_a = f"phaseb.usera.{uid_a[:8]}@navisure.test"
    email_a_updated = f"phaseb.usera.new.{uid_a[:8]}@navisure.test"
    uid_collision = str(uuid.uuid4())
    uid_unverified = str(uuid.uuid4())

    # Pre-insert an auth.users row without public.users row (simulates trigger not having run)
    psql_exec(
        f"INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data) "
        f"VALUES ('{uid_a}'::uuid, '{email_a}', '{{\"full_name\":\"PreExisting AuthOnly\"}}'::jsonb, "
        f"'{{\"provider\":\"google\"}}'::jsonb);"
    )
    psql_exec(f"DELETE FROM public.user_roles WHERE user_id = '{uid_a}'::uuid;")
    psql_exec(f"DELETE FROM public.users WHERE id = '{uid_a}'::uuid;")

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. Explicit unverified email claim is rejected (403)
        unverified_token = _mint_supabase_jwt(
            user_id=uid_unverified,
            email=f"unverified.{uid_unverified[:8]}@navisure.test",
            jwt_secret=jwt_secret,
            email_verified=False,
        )
        res_unv = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {unverified_token}"},
        )
        assert res_unv.status_code == 403

        # 2. First-time user with pre-existing auth.users row gets JIT provisioned as customer
        token_a_forged_role = _mint_supabase_jwt(
            user_id=uid_a,
            email=email_a,
            jwt_secret=jwt_secret,
            full_name="Ramaraju Chekuri",
            role="admin",  # Forged non-DB role must NOT elevate privileges
            email_verified=True,
        )
        me_a = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {token_a_forged_role}"},
        )
        assert me_a.status_code == 200
        body_a = me_a.json()
        assert body_a["user_id"] == uid_a
        assert body_a["role"] == "customer"
        assert body_a["full_name"] == "Ramaraju Chekuri"
        assert body_a["has_customer_profile"] is False
        assert body_a["onboarding_completion_percent"] is None

        # Non-privileged customer must be rejected by Admin route
        admin_res = await client.get(
            "/api/v1/admin/ingestion/jobs",
            headers={"Authorization": f"Bearer {token_a_forged_role}"},
        )
        assert admin_res.status_code == 403

        # 3. Email/UUID collision: different UUID presenting the same email is rejected with 409 (no silent merge)
        collision_token = _mint_supabase_jwt(
            user_id=uid_collision,
            email=email_a,
            jwt_secret=jwt_secret,
            full_name="Impostor User",
            email_verified=True,
        )
        res_col = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {collision_token}"},
        )
        assert res_col.status_code == 409

        # 4. Canonical UUID login with updated verified email preserves same UUID and syncs email
        updated_email_token = _mint_supabase_jwt(
            user_id=uid_a,
            email=email_a_updated,
            jwt_secret=jwt_secret,
            full_name="Ramaraju Chekuri",
        )
        me_updated = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {updated_email_token}"},
        )
        assert me_updated.status_code == 200
        assert me_updated.json()["user_id"] == uid_a
        assert me_updated.json()["email"] == email_a_updated

        # 5. Logout revokes JWT jti immediately
        logout_res = await client.post(
            "/api/v1/auth/logout",
            headers={"Authorization": f"Bearer {updated_email_token}"},
        )
        assert logout_res.status_code == 200
        after_logout = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {updated_email_token}"},
        )
        assert after_logout.status_code == 401

    psql_exec(f"DELETE FROM auth.users WHERE id = '{uid_a}'::uuid;")


async def test_phase_b_cross_customer_rls_isolation_and_profile_hydration(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    base_settings, jwt_secret = pg18_test_settings
    trusted = base_settings.model_copy(
        update={"supabase_url": "https://gnqvmhqrrsasevomqvci.supabase.co"}
    )
    app = create_app(trusted)

    uid_a = str(uuid.uuid4())
    uid_b = str(uuid.uuid4())
    token_a = _mint_supabase_jwt(
        user_id=uid_a,
        email=f"cust.a.{uid_a[:8]}@navisure.test",
        jwt_secret=jwt_secret,
        full_name="Customer Alpha",
    )
    token_b = _mint_supabase_jwt(
        user_id=uid_b,
        email=f"cust.b.{uid_b[:8]}@navisure.test",
        jwt_secret=jwt_secret,
        full_name="Customer Beta",
    )

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        # Customer A provisions account, saves consent and discovery profile
        me_a_before = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert me_a_before.status_code == 200
        assert me_a_before.json()["has_customer_profile"] is False

        consent_a = await client.put(
            "/api/v1/consents/financial_analysis",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"granted": True, "source_surface": "post_auth_consent"},
        )
        assert consent_a.status_code == 200

        prof_a = await client.put(
            "/api/v1/onboarding/profile",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "age_years": 34,
                "occupation": "Product Architect",
                "employment_status": "salaried",
                "marital_status": "married",
                "financially_supports_dependents": True,
                "financial_support_level": "primary",
                "tobacco_use": False,
                "annual_income": {"status": "known", "value": 2400000},
                "monthly_expenses": {"status": "known", "value": 90000},
                "annual_premium_budget": {"status": "known", "value": 60000},
                "completion_percent": 65,
                "missing_fields": ["loans"],
            },
        )
        assert prof_a.status_code == 200

        me_a_after = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert me_a_after.status_code == 200
        assert me_a_after.json()["has_customer_profile"] is True
        assert me_a_after.json()["onboarding_completion_percent"] == 65

        # Customer B authenticates independently and must see ZERO of Customer A's profile or consents
        me_b = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {token_b}"},
        )
        assert me_b.status_code == 200
        assert me_b.json()["user_id"] == uid_b
        assert me_b.json()["full_name"] == "Customer Beta"
        assert me_b.json()["has_customer_profile"] is False
        assert me_b.json()["onboarding_completion_percent"] is None

        prof_b = await client.get(
            "/api/v1/onboarding/profile",
            headers={"Authorization": f"Bearer {token_b}"},
        )
        assert prof_b.status_code == 200
        assert prof_b.json()["profile"] is None

        consents_b = await client.get(
            "/api/v1/consents",
            headers={"Authorization": f"Bearer {token_b}"},
        )
        assert consents_b.status_code == 200
        granted_b = [
            item["purpose"] for item in consents_b.json() if item["granted"]
        ]
        assert granted_b == []

        export_b = await client.post(
            "/api/v1/customer/privacy/export",
            headers={"Authorization": f"Bearer {token_b}"},
        )
        assert export_b.status_code == 200
        assert export_b.json()["discoveryProfiles"] == []
        assert export_b.json()["financialRuns"] == []

    psql_exec(f"DELETE FROM auth.users WHERE id IN ('{uid_a}'::uuid, '{uid_b}'::uuid);")


async def test_phase_b_multi_role_admin_and_advisor_redirect_resolution(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    base_settings, jwt_secret = pg18_test_settings
    trusted = base_settings.model_copy(
        update={"supabase_url": "https://gnqvmhqrrsasevomqvci.supabase.co"}
    )
    app = create_app(trusted)

    uid_admin = str(uuid.uuid4())
    uid_advisor = str(uuid.uuid4())
    email_admin = f"multiadmin.{uid_admin[:8]}@navisure.test"
    email_advisor = f"advisoronly.{uid_advisor[:8]}@navisure.test"

    psql_exec(
        f"INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data) VALUES "
        f"('{uid_admin}'::uuid, '{email_admin}', '{{\"full_name\":\"Multi Role Admin\"}}'::jsonb, '{{\"provider\":\"google\"}}'::jsonb), "
        f"('{uid_advisor}'::uuid, '{email_advisor}', '{{\"full_name\":\"Verified Advisor\"}}'::jsonb, '{{\"provider\":\"email\"}}'::jsonb);"
    )
    # Seed initial public.users + customer role via trigger/explicit insert, then grant admin + advisor
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        tok_admin = _mint_supabase_jwt(
            user_id=uid_admin, email=email_admin, jwt_secret=jwt_secret, full_name="Multi Role Admin"
        )
        tok_advisor = _mint_supabase_jwt(
            user_id=uid_advisor, email=email_advisor, jwt_secret=jwt_secret, full_name="Verified Advisor"
        )
        # First JIT provision both as customers
        assert (await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok_admin}"})).status_code == 200
        assert (await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok_advisor}"})).status_code == 200

        # Grant admin role alongside customer role for uid_admin, and advisor role for uid_advisor
        psql_exec(
            f"INSERT INTO public.user_roles (user_id, role, is_active) VALUES "
            f"('{uid_admin}'::uuid, 'admin', true), ('{uid_advisor}'::uuid, 'advisor', true) "
            f"ON CONFLICT DO NOTHING;"
        )

        me_admin = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok_admin}"})
        assert me_admin.status_code == 200
        assert me_admin.json()["role"] == "admin"
        assert me_admin.json()["available_roles"] == ["admin", "customer"]
        assert me_admin.json()["default_redirect"] == "/admin"

        me_advisor = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok_advisor}"})
        assert me_advisor.status_code == 200
        assert me_advisor.json()["role"] == "advisor"
        assert me_advisor.json()["available_roles"] == ["advisor", "customer"]
        assert me_advisor.json()["default_redirect"] == "/advisor/dashboard"

    psql_exec(f"DELETE FROM auth.users WHERE id IN ('{uid_admin}'::uuid, '{uid_advisor}'::uuid);")
