"""End-to-End Frontend Bridge & 11-Journey Acceptance Verification Tests (`apps/api`)."""

from __future__ import annotations

import io
import json
from decimal import Decimal

import httpx
from docx import Document as DocxDocument

from app.core.config import Settings
from app.main import create_app
from conftest import mint_test_jwt, psql_exec


def _make_docx(lines: list[str]) -> bytes:
    doc = DocxDocument()
    for line in lines:
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


async def test_frontend_live_contracts_and_journeys_end_to_end(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    settings, jwt_secret = pg18_test_settings
    app = create_app(settings)
    cust_id = psql_exec("SELECT md5('navisure:syn-profile-005')::uuid;").stdout.strip()
    token = mint_test_jwt(cust_id, jwt_secret)
    headers = {"Authorization": f"Bearer {token}"}

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        # Journey 2 & 10 & 11: Customer profile, bulk consents, privacy export, deletion request
        prof_res = await client.put(
            "/api/v1/customer/profile",
            headers=headers,
            json={
                "fullName": "Frontend Live Bridge Customer",
                "preferredLocale": "te",
                "themePreference": "dark",
                "cityBand": "Hyderabad",
            },
        )
        assert prof_res.status_code == 200
        assert prof_res.json()["status"] == "saved_live"

        consent_res = await client.put(
            "/api/v1/customer/consents",
            headers=headers,
            json={
                "platformAcknowledged": True,
                "consents": [
                    {"purpose": "financial_analysis", "granted": True},
                    {"purpose": "policy_document_intelligence", "granted": True},
                    {
                        "purpose": "voice_calling",
                        "granted": True,
                    },  # Capability-locked! Must stay false!
                ],
            },
        )
        assert consent_res.status_code == 200

        export_res = await client.post("/api/v1/customer/privacy/export", headers=headers)
        assert export_res.status_code == 200
        export_body = export_res.json()
        assert export_body["dataOrigin"] == "live_verified"
        consents_map = {c["purpose"]: c["granted"] for c in export_body["consents"]}
        assert consents_map["financial_analysis"] is True
        assert consents_map["voice_calling"] is False

        del_res = await client.post(
            "/api/v1/customer/privacy/deletion-request",
            headers=headers,
            json={"reason": "Test privacy request workflow"},
        )
        assert del_res.status_code == 201
        assert del_res.json()["status"] == "queued"

        # Journey 3: Frontend confirmation persistence endpoint + pending AI blocker
        bad_conf = await client.post(
            "/api/v1/discovery/profile/confirm",
            headers=headers,
            json={"record": {"age": 35}, "extractions": [{"status": "pending"}]},
        )
        assert bad_conf.status_code == 422

        ok_conf = await client.post(
            "/api/v1/discovery/profile/confirm",
            headers=headers,
            json={
                "record": {"age": 35, "income": 1800000},
                "extractions": [{"status": "accepted"}],
            },
        )
        assert ok_conf.status_code == 201
        assert "snapshotId" in ok_conf.json()

        # Journey 5: Public catalog matching frontend `GET /api/v1/products` shape + challenge audit
        prods = await client.get("/api/v1/products")
        assert prods.status_code == 200
        p_body = prods.json()
        assert p_body["dataOrigin"] == "synthetic_demo"
        assert len(p_body["products"]) == 14
        assert p_body["products"][0]["isSyntheticFixture"] is True

        await client.put(
            "/api/v1/customer/consents",
            headers=headers,
            json={
                "platformAcknowledged": True,
                "consents": [{"purpose": "insurance_suitability_matching", "granted": True}],
            },
        )
        rec = await client.post(
            "/api/v1/recommendations/evaluate",
            headers=headers,
            json={
                "age_years": 35,
                "annual_income_inr": str(Decimal("1800000")),
                "required_cover_inr": str(Decimal("15000000")),
                "annual_budget_inr": str(Decimal("45000")),
                "preferred_tenure_years": 25,
            },
        )
        assert rec.status_code == 201
        run_id = rec.json()["run_id"]
        chal = await client.post(
            f"/api/v1/recommendations/{run_id}/challenge",
            headers=headers,
            json={
                "category": "suitability_clarity",
                "reason": "Verify exclusion tolerance criteria",
            },
        )
        assert chal.status_code == 201

        # Journey 6: PolicyLens frontend upload, schema analysis GET, compare & human review escalation
        mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        doc1 = _make_docx(
            [
                "Death Benefit: Sum Assured INR 2,00,00,000 payable upon valid claim.",
                "Exclusions: 12-month waiting period for suicide clause.",
            ]
        )
        doc2 = _make_docx(
            [
                "Term Rider Benefit: Accidental death top-up cover INR 50,00,000.",
                "Conditions: Grace period 30 days for annual renewal premium.",
            ]
        )
        up1 = await client.post(
            "/api/v1/policylens/upload",
            headers=headers,
            files={"file": ("plan_a.docx", doc1, mime)},
        )
        up2 = await client.post(
            "/api/v1/policylens/upload",
            headers=headers,
            files={"file": ("plan_b.docx", doc2, mime)},
        )
        assert up1.status_code == 201
        assert up2.status_code == 201
        aid1 = up1.json()["analysisId"]
        aid2 = up2.json()["analysisId"]

        analysis_res = await client.get(f"/api/v1/policylens/analyses/{aid1}", headers=headers)
        assert analysis_res.status_code == 200
        a_json = analysis_res.json()
        assert a_json["dataOrigin"] == "live_verified"
        assert len(a_json["sections"]) == 2

        comp = await client.post(
            "/api/v1/policylens/compare",
            headers=headers,
            json={"analysisIds": [aid1, aid2]},
        )
        assert comp.status_code == 200
        assert comp.json()["leftSectionsCount"] == 2

        hrev = await client.post(
            f"/api/v1/policylens/analyses/{aid1}/human-review",
            headers=headers,
            json={"reason": "Clarify suicide clause waiting window wording."},
        )
        assert hrev.status_code == 201
        assert hrev.json()["status"] == "pending_review"

        # Journey 9: Notifications feed & preferences endpoint (WhatsApp stays locked)
        prefs = await client.put(
            "/api/v1/notifications/preferences",
            headers=headers,
            json={
                "emailEnabled": True,
                "inAppEnabled": True,
                "smsFallbackEnabled": False,
                "whatsappEnabled": True,
                "quietHoursStart": "21:30",
                "quietHoursEnd": "07:30",
                "maxPerWeek": 5,
                "optedOutAll": False,
            },
        )
        assert prefs.status_code == 200
        assert prefs.json()["whatsappEnabled"] is False

        feed = await client.get("/api/v1/notifications", headers=headers)
        assert feed.status_code == 200
        assert feed.json()["dataOrigin"] == "live_verified"
        assert feed.json()["preferences"]["max_per_week"] == 5

        # Journey 8: Frontend appointment route alias `/api/v1/appointments`
        advisors = (await client.get("/api/v1/advisors")).json()
        adv_id = advisors[1]["id"]
        slots = (await client.get(f"/api/v1/advisors/{adv_id}/slots")).json()
        appt_res = await client.post(
            "/api/v1/appointments",
            headers=headers,
            json={
                "advisorId": adv_id,
                "slotId": slots[0]["id"],
                "notes": "Discuss Pure Term options",
            },
        )
        assert appt_res.status_code == 201
        assert json.loads(appt_res.content)["status"] == "requested"
