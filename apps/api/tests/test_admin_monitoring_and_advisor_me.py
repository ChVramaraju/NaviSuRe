"""Verification tests for Live Admin Platform Monitoring, Model Registry, Outbox, Config & Advisor /me APIs."""

from __future__ import annotations

import httpx

from app.core.config import Settings
from app.main import create_app
from conftest import mint_test_jwt, psql_exec


async def test_admin_platform_monitoring_models_outbox_config_and_advisor_me_rbac(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    base_settings, jwt_secret = pg18_test_settings
    app = create_app(base_settings)

    admin_id = psql_exec("SELECT md5('navisure:syn-admin-01')::uuid;").stdout.strip()
    ops_id = psql_exec("SELECT md5('navisure:syn-ops-01')::uuid;").stdout.strip()
    adv_id = psql_exec("SELECT md5('navisure:syn-adv-01')::uuid;").stdout.strip()
    cust_id = psql_exec("SELECT md5('navisure:syn-profile-001')::uuid;").stdout.strip()

    admin_headers = {"Authorization": f"Bearer {mint_test_jwt(admin_id, jwt_secret)}"}
    ops_headers = {"Authorization": f"Bearer {mint_test_jwt(ops_id, jwt_secret)}"}
    adv_headers = {"Authorization": f"Bearer {mint_test_jwt(adv_id, jwt_secret)}"}
    cust_headers = {"Authorization": f"Bearer {mint_test_jwt(cust_id, jwt_secret)}"}

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. Customer & Advisor denied Admin Monitoring / Outbox / Config
        assert (await client.get("/api/v1/admin/platform/status", headers=cust_headers)).status_code == 403
        assert (await client.get("/api/v1/admin/platform/status", headers=adv_headers)).status_code == 403
        assert (await client.get("/api/v1/admin/outbox", headers=cust_headers)).status_code == 403

        # 2. Admin & Ops can inspect live platform status (truthful DB + compliance gates)
        status_ops = await client.get("/api/v1/admin/platform/status", headers=ops_headers)
        assert status_ops.status_code == 200
        st_body = status_ops.json()
        assert st_body["database_connected"] is True
        assert isinstance(st_body["pgvector_ready"], bool)
        assert st_body["voice_telephony_locked"] is True
        assert st_body["whatsapp_locked"] is True
        service_map = {s["serviceId"]: s for s in st_body["services"]}
        assert service_map["svc-fastapi-auth"]["readinessState"] == "verified_live"
        assert service_map["svc-financial-engine"]["readinessState"] == "verified_live"
        assert service_map["svc-voice-telephony"]["readinessState"] == "pending_compliance_verification"
        assert len(st_body["specialists"]) == 6

        # 3. Models list includes eval_summary for all 6 MIT/Apache commercial models (incl. impira/layoutlm-document-qa)
        models_res = await client.get("/api/v1/admin/models", headers=admin_headers)
        assert models_res.status_code == 200
        models = {m["model_id"]: m for m in models_res.json()}
        assert "impira/layoutlm-document-qa" in models
        assert models["impira/layoutlm-document-qa"]["license_name"].lower() == "mit"
        assert models["impira/layoutlm-document-qa"]["status"] in (
            "healthy",
            "ready",
            "configured",
            "degraded",
            "unavailable",
            "not_deployed",
            "live",
        )
        assert "microsoft/layoutlmv3-base" not in models
        assert models["ai4bharat/IndicBERTv2-MLM-only"]["eval_summary"]

        ops_rb = await client.post(
            "/api/v1/admin/models/BAAI/bge-reranker-base/rollback-gate",
            headers=ops_headers,
            json={"rollback_gate_ready": True, "rationale": "Ops attempting admin mutation"},
        )
        assert ops_rb.status_code == 403

        adm_rb = await client.post(
            "/api/v1/admin/models/BAAI/bge-reranker-base/rollback-gate",
            headers=admin_headers,
            json={"rollback_gate_ready": True, "rationale": "Verified CPU benchmark and rollback plan."},
        )
        assert adm_rb.status_code == 200
        assert adm_rb.json()["rollback_gate_ready"] is True

        # 4. Outbox & Platform Config persistence (preserving compliance locks)
        outbox_res = await client.get("/api/v1/admin/outbox", headers=admin_headers)
        assert outbox_res.status_code == 200
        assert isinstance(outbox_res.json(), list)

        cfg_put = await client.put(
            "/api/v1/admin/platform/config",
            headers=admin_headers,
            json={
                "maintenance_banner_enabled": True,
                "maintenance_banner_message": "Planned insurer rate-table verification window.",
                "weekly_notification_cap": 5,
                "rationale": "Temporary cap tightening during scheduled insurer catalog audit.",
            },
        )
        assert cfg_put.status_code == 200
        assert cfg_put.json()["weekly_notification_cap"] == 5
        assert cfg_put.json()["voice_calling_locked"] is True
        assert cfg_put.json()["whatsapp_otp_and_alerts_locked"] is True

        # 5. Advisor /me and /profile + Customer blocked (403)
        assert (await client.get("/api/v1/advisor/me", headers=cust_headers)).status_code == 403
        adv_me = await client.get("/api/v1/advisor/me", headers=adv_headers)
        assert adv_me.status_code == 200
        assert adv_me.json()["profile"]["verification_stage"] == "verified"

        adv_upd = await client.put(
            "/api/v1/advisor/profile",
            headers=adv_headers,
            json={
                "city_region": "Bengaluru Central",
                "years_experience": 9,
                "guidance_approach": "Structured needs-first consultation with PolicyLens verification.",
                "languages": ["en", "kn", "hi"],
            },
        )
        assert adv_upd.status_code == 200
        assert adv_upd.json()["city_region"] == "Bengaluru Central"
