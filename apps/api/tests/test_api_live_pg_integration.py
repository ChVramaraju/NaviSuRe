"""Live PostgreSQL 18 + FastAPI ASGI Integration Tests (Auth, RLS, Financial Engine, 409 Booking, RBAC)."""

from __future__ import annotations

import asyncio

import httpx

from app.core.config import Settings
from app.main import create_app
from conftest import mint_test_jwt, psql_exec


async def test_api_end_to_end_security_financial_and_concurrency(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    settings, jwt_secret = pg18_test_settings
    app = create_app(settings)
    cust1_id = psql_exec("SELECT md5('navisure:syn-profile-001')::uuid;").stdout.strip()
    cust2_id = psql_exec("SELECT md5('navisure:syn-profile-002')::uuid;").stdout.strip()
    admin_id = psql_exec("SELECT md5('navisure:syn-admin-01')::uuid;").stdout.strip()

    cust1_token = mint_test_jwt(cust1_id, jwt_secret)
    cust2_token = mint_test_jwt(cust2_id, jwt_secret)
    admin_token = mint_test_jwt(admin_id, jwt_secret)

    # Clear prior financial consent for cust1 so we can prove 403 -> grant -> 201 -> revoke -> 403!
    psql_exec(
        f"DELETE FROM public.customer_consents WHERE user_id = '{cust1_id}'::uuid AND purpose = 'financial_analysis';"
    )

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. Health & readiness
        assert (await client.get("/api/v1/health")).status_code == 200
        ready = await client.get("/api/v1/health/ready")
        assert ready.status_code == 200
        assert ready.json()["database"] == "connected"

        # 2. Public catalog accessible without auth
        prods = await client.get("/api/v1/catalog/products")
        assert prods.status_code == 200
        assert len(prods.json()) == 14

        # 3. Unauthenticated blocked 401; spoofed headers cannot escalate customer to admin (403)
        assert (await client.get("/api/v1/auth/me")).status_code == 401
        spoofed = await client.get(
            "/api/v1/admin/customers/scrubbed",
            headers={
                "Authorization": f"Bearer {cust1_token}",
                "X-Role": "admin",
                "X-User-Id": admin_id,
            },
        )
        assert spoofed.status_code == 403

        # 4. Admin can read PII-scrubbed customer directory & 6 HF models
        scrubbed = await client.get(
            "/api/v1/admin/customers/scrubbed",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert scrubbed.status_code == 200
        assert len(scrubbed.json()) == 50

        models = await client.get(
            "/api/v1/admin/models",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert models.status_code == 200
        assert len(models.json()) == 6

        # 5. Onboarding draft + pending AI blocker (422) + snapshot confirm (201)
        draft_res = await client.put(
            "/api/v1/onboarding/profile",
            headers={"Authorization": f"Bearer {cust1_token}"},
            json={
                "age_years": 34,
                "occupation": "Software Architect",
                "employment_status": "salaried",
                "annual_income": {"value": "1800000", "status": "known"},
                "monthly_expenses": {"value": "65000", "status": "known"},
                "annual_premium_budget": {"value": "40000", "status": "known"},
                "completion_percent": 92,
                "missing_fields": ["employer_cover_exact_amount"],
            },
        )
        assert draft_res.status_code == 200

        blocked_confirm = await client.post(
            "/api/v1/onboarding/confirm",
            headers={"Authorization": f"Bearer {cust1_token}"},
            json={"pending_ai_extraction_count": 2},
        )
        assert blocked_confirm.status_code == 422

        ok_confirm = await client.post(
            "/api/v1/onboarding/confirm",
            headers={"Authorization": f"Bearer {cust1_token}"},
            json={"pending_ai_extraction_count": 0},
        )
        assert ok_confirm.status_code == 201

        # 6. Financial calculation requires consent: 403 -> grant -> 201 -> revoke -> 403
        calc_payload = {
            "age_years": 34,
            "retirement_age": 60,
            "preferred_policy_duration_years": 25,
            "dependent_count": 2,
            "financially_supports_dependents": True,
            "annual_income_inr": {"value": "1800000", "status": "known"},
            "monthly_household_expenses_inr": {"value": "65000", "status": "known"},
            "outstanding_liabilities_inr": {"value": "2500000", "status": "known"},
            "liquid_eligible_assets_inr": {"value": "1000000", "status": "known"},
            "illiquid_property_assets_inr": {"value": "9500000", "status": "known"},
            "existing_individual_cover_inr": {"value": "5000000", "status": "known"},
            "existing_employer_cover_inr": {"status": "unknown"},
            "annual_premium_budget_inr": {"value": "40000", "status": "known"},
        }
        no_consent = await client.post(
            "/api/v1/financial-engine/runs",
            headers={"Authorization": f"Bearer {cust1_token}"},
            json=calc_payload,
        )
        assert no_consent.status_code == 403

        grant_fin = await client.put(
            "/api/v1/consents/financial_analysis",
            headers={"Authorization": f"Bearer {cust1_token}"},
            json={"granted": True, "source_surface": "needs_analysis"},
        )
        assert grant_fin.status_code == 200

        calc_ok = await client.post(
            "/api/v1/financial-engine/runs",
            headers={"Authorization": f"Bearer {cust1_token}"},
            json=calc_payload,
        )
        assert calc_ok.status_code == 201
        calc_data = calc_ok.json()
        assert calc_data["calculation"]["illiquid_property_excluded_inr"] == "9500000.00"
        assert "existing_employer_cover_inr" in calc_data["calculation"]["unknown_inputs"]

        # FutureShield hypothetical simulation persisted
        fs_res = await client.post(
            "/api/v1/future-shield/simulate",
            headers={"Authorization": f"Bearer {cust1_token}"},
            json={
                "monthly_income_inr": "150000",
                "monthly_expenses_inr": "65000",
                "monthly_emi_inr": "25000",
                "liquid_savings_inr": "600000",
                "baseline_required_cover_inr": calc_data["calculation"]["net_required_cover_inr"],
                "existing_cover_inr": "5000000",
                "income_shock_percent": "35",
                "expense_increase_percent": "15",
                "tenure_years": 25,
                "proposed_cover_inr": "15000000",
            },
        )
        assert fs_res.status_code == 201
        assert fs_res.json()["simulation"]["is_hypothetical_sensitivity_only"] is True

        # Revoke consent -> immediate 403 on run list
        await client.put(
            "/api/v1/consents/financial_analysis",
            headers={"Authorization": f"Bearer {cust1_token}"},
            json={"granted": False, "source_surface": "settings_privacy"},
        )
        assert (
            await client.get(
                "/api/v1/financial-engine/runs",
                headers={"Authorization": f"Bearer {cust1_token}"},
            )
        ).status_code == 403

        # 7. Suitability recommendation evaluation gated on consent & hard filters
        await client.put(
            "/api/v1/consents/insurance_suitability_matching",
            headers={"Authorization": f"Bearer {cust1_token}"},
            json={"granted": True, "source_surface": "recommendations"},
        )
        # Honest no_match when zero real published insurer plans exist in clean DB
        rec_empty = await client.post(
            "/api/v1/recommendations/evaluate",
            headers={"Authorization": f"Bearer {cust1_token}"},
            json={
                "age_years": 34,
                "annual_income_inr": "1800000",
                "required_cover_inr": "15000000",
                "annual_budget_inr": "40000",
                "preferred_tenure_years": 25,
            },
        )
        assert rec_empty.status_code == 201
        assert rec_empty.json()["outcome_state"] == "no_match"

        # Now seed one verified live non-synthetic insurer + product and verify deterministic match
        psql_exec(
            "DELETE FROM public.recommendation_hard_filter_results WHERE product_id IN (SELECT id FROM public.insurance_products WHERE product_code = 'live-c2p-e2e'); "
            "DELETE FROM public.recommendation_candidates WHERE product_id IN (SELECT id FROM public.insurance_products WHERE product_code = 'live-c2p-e2e'); "
            "DELETE FROM public.product_versions WHERE product_id IN (SELECT id FROM public.insurance_products WHERE product_code = 'live-c2p-e2e'); "
            "DELETE FROM public.insurance_products WHERE product_code = 'live-c2p-e2e'; "
            "DELETE FROM public.insurers WHERE insurer_code = 'live-hdfc-e2e';"
        )
        live_prod_id = live_ins_id = ""
        try:
            ins_res = psql_exec(
                "INSERT INTO public.insurers (insurer_code, display_name, short_code, category, regulatory_ref, readiness_state, freshness_note, is_synthetic_fixture, data_origin) "
                "VALUES ('live-hdfc-e2e', 'HDFC Life Live Test', 'HDFCE2E', 'official_indian_insurer', 'IRDAI Reg 101', 'verified_live', 'Live E2E test record', false, 'live_verified') "
                "RETURNING id;"
            )
            assert ins_res.returncode == 0, ins_res.stderr
            live_ins_id = ins_res.stdout.strip()
            prod_res = psql_exec(
                f"INSERT INTO public.insurance_products (product_code, insurer_id, product_name, category, publication_state, is_synthetic_fixture, data_origin) "
                f"VALUES ('live-c2p-e2e', '{live_ins_id}'::uuid, 'Live Pure Term E2E', 'pure_term', 'draft', false, 'live_verified') "
                f"RETURNING id;"
            )
            assert prod_res.returncode == 0, prod_res.stderr
            live_prod_id = prod_res.stdout.strip()
            pv_res = psql_exec(
                f"INSERT INTO public.product_versions ("
                f"  product_id, product_version, is_current, provenance_tier, review_status, "
                f"  min_entry_age, max_entry_age, min_sum_assured_inr, max_sum_assured_inr, "
                f"  min_tenure_years, max_tenure_years, indicative_annual_premium_inr, "
                f"  publisher, source_url, document_title, checksum"
                f") VALUES ("
                f"  '{live_prod_id}'::uuid, 'v1-live', true, 'officially_verified', 'verified', "
                f"  18, 65, 2500000, 100000000, 10, 40, 18500, "
                f"  'HDFC Life Insurance Co. Ltd.', 'https://www.hdfclife.com/brochure.pdf', 'Click 2 Protect E2E Brochure', repeat('a', 64)"
                f");"
            )
            assert pv_res.returncode == 0, pv_res.stderr
            pub_res = psql_exec(
                f"UPDATE public.insurance_products SET publication_state = 'published_live' WHERE id = '{live_prod_id}'::uuid;"
            )
            assert pub_res.returncode == 0, pub_res.stderr
            rec_res = await client.post(
                "/api/v1/recommendations/evaluate",
                headers={"Authorization": f"Bearer {cust1_token}"},
                json={
                    "age_years": 34,
                    "annual_income_inr": "1800000",
                    "required_cover_inr": "15000000",
                    "annual_budget_inr": "40000",
                    "preferred_tenure_years": 25,
                },
            )
            assert rec_res.status_code == 201
            assert rec_res.json()["outcome_state"] == "matched"
            assert len(rec_res.json()["ranked_candidates"]) > 0

            # 8. Concurrent double-booking check returns 201 once and 409 on second customer
            advisors = (await client.get("/api/v1/advisors")).json()
            adv_id = advisors[0]["id"]
            slots_resp = await client.get(f"/api/v1/advisors/{adv_id}/slots")
            assert slots_resp.status_code == 200, slots_resp.text
            slots = slots_resp.json()
            assert isinstance(slots, list) and len(slots) > 0
            slot_id = slots[0]["id"]

            b1, b2 = await asyncio.gather(
                client.post(
                    "/api/v1/appointments/book",
                    headers={"Authorization": f"Bearer {cust1_token}"},
                    json={"advisor_id": adv_id, "slot_id": slot_id},
                ),
                client.post(
                    "/api/v1/appointments/book",
                    headers={"Authorization": f"Bearer {cust2_token}"},
                    json={"advisor_id": adv_id, "slot_id": slot_id},
                ),
            )
            statuses = sorted([b1.status_code, b2.status_code])
            assert statuses == [201, 409]

            # 9. PolicyLens upload + claim verification + human-review escalation + strict customer isolation
            import io as _io

            from docx import Document as _Docx

            doc = _Docx()
            doc.add_paragraph(
                "Death Benefit: Sum Assured INR 1,50,00,000 payable upon valid life claim."
            )
            doc.add_paragraph(
                "Waiting Period: 12-month initial suicide clause applies from issue date."
            )
            buf = _io.BytesIO()
            doc.save(buf)
            docx_bytes = buf.getvalue()

            mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            no_pl = await client.post(
                "/api/v1/policy-lens/documents",
                headers={"Authorization": f"Bearer {cust1_token}"},
                files={"file": ("policy.docx", docx_bytes, mime)},
            )
            assert no_pl.status_code == 403

            await client.put(
                "/api/v1/consents/policy_document_intelligence",
                headers={"Authorization": f"Bearer {cust1_token}"},
                json={"granted": True, "source_surface": "policy_lens"},
            )
            up_pl = await client.post(
                "/api/v1/policy-lens/documents",
                headers={"Authorization": f"Bearer {cust1_token}"},
                files={"file": ("policy.docx", docx_bytes, mime)},
            )
            assert up_pl.status_code == 201
            doc_id = up_pl.json()["document"]["id"]

            claim_ok = await client.post(
                f"/api/v1/policy-lens/documents/{doc_id}/verify-claim",
                headers={"Authorization": f"Bearer {cust1_token}"},
                json={"claim_text": "Is death benefit sum assured payable upon valid claim?"},
            )
            assert claim_ok.status_code == 201
            assert claim_ok.json()["verification"]["verdict"] == "supported"

            claim_esc = await client.post(
                f"/api/v1/policy-lens/documents/{doc_id}/verify-claim",
                headers={"Authorization": f"Bearer {cust1_token}"},
                json={"claim_text": "Does this cover international scuba evacuation?"},
            )
            assert claim_esc.status_code == 201
            assert claim_esc.json()["requires_human_review"] is True
            assert claim_esc.json()["escalated_review_case_code"] is not None

            # Customer 2 CANNOT read Customer 1 PolicyLens doc
            await client.put(
                "/api/v1/consents/policy_document_intelligence",
                headers={"Authorization": f"Bearer {cust2_token}"},
                json={"granted": True, "source_surface": "policy_lens"},
            )
            cross_pl = await client.post(
                f"/api/v1/policy-lens/documents/{doc_id}/verify-claim",
                headers={"Authorization": f"Bearer {cust2_token}"},
                json={"claim_text": "death benefit"},
            )
            assert cross_pl.status_code == 404

            # 10. LangGraph Supervisor AI Advisor consent gate + isolated PolicyLens Q&A persistence
            await client.put(
                "/api/v1/consents/ai_advisory",
                headers={"Authorization": f"Bearer {cust1_token}"},
                json={"granted": True, "source_surface": "advisor_ai"},
            )
            ai_res = await client.post(
                "/api/v1/ai/advisor/turn",
                headers={"Authorization": f"Bearer {cust1_token}"},
                json={
                    "message": "Does this document mention sum assured death benefit?",
                    "locale": "en",
                    "scope": "policylens",
                    "policy_document_id": doc_id,
                },
            )
            assert ai_res.status_code == 200
            assert ai_res.json()["selected_specialist"] == "policy_auditor"
        finally:
            if live_prod_id and live_ins_id:
                cleanup_live = psql_exec(
                    f"DELETE FROM public.recommendation_hard_filter_results WHERE product_id = '{live_prod_id}'::uuid; "
                    f"DELETE FROM public.recommendation_candidates WHERE product_id = '{live_prod_id}'::uuid; "
                    f"DELETE FROM public.product_versions WHERE product_id = '{live_prod_id}'::uuid; "
                    f"DELETE FROM public.insurance_products WHERE id = '{live_prod_id}'::uuid; "
                    f"DELETE FROM public.insurers WHERE id = '{live_ins_id}'::uuid;"
                )
            else:
                cleanup_live = psql_exec(
                    "DELETE FROM public.recommendation_hard_filter_results WHERE product_id IN (SELECT id FROM public.insurance_products WHERE product_code = 'live-c2p-e2e'); "
                    "DELETE FROM public.recommendation_candidates WHERE product_id IN (SELECT id FROM public.insurance_products WHERE product_code = 'live-c2p-e2e'); "
                    "DELETE FROM public.product_versions WHERE product_id IN (SELECT id FROM public.insurance_products WHERE product_code = 'live-c2p-e2e'); "
                    "DELETE FROM public.insurance_products WHERE product_code = 'live-c2p-e2e'; "
                    "DELETE FROM public.insurers WHERE insurer_code = 'live-hdfc-e2e';"
                )
            assert cleanup_live.returncode == 0, cleanup_live.stderr
