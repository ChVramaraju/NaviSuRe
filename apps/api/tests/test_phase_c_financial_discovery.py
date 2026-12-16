"""Phase C Backend End-to-End Tests: Onboarding Persistence, Financial Engine, RLS & Live Catalog Isolation."""

from __future__ import annotations

import uuid
from decimal import Decimal

import httpx
from test_phase_b_identity_isolation import _mint_supabase_jwt

from app.core.config import Settings
from app.main import create_app
from app.services.olostep_ingestion import (
    _discover_permitted_pdf_links,
    extract_structured_product_from_markdown,
)
from conftest import psql_exec


def _make_sample_onboarding_record(*, user_name: str = "Ramaraju Test") -> dict[str, object]:
    def field(status: str, value: object = None) -> dict[str, object]:
        return {
            "status": status,
            "value": value,
            "source": "guided_text",
            "updatedAt": "2026-12-15T05:00:00Z",
        }

    return {
        "personal": {
            "fullName": field("known", user_name),
            "ageYears": field("known", 32),
            "cityAndLocation": field("known", "Hyderabad"),
            "occupation": field("known", "Software Architect"),
            "employmentType": field("known", "salaried"),
            "incomeSource": field("known", "Salary"),
        },
        "family": {
            "maritalStatus": field("known", "married"),
            "dependentCount": field("known", 1),
            "financiallySupportsDependents": field("known", True),
            "financialSupportLevel": field("known", "primary"),
        },
        "responsibilities": {
            "approximateMonthlyIncomeInr": field("known", 150000),
            "incomeFrequency": field("known", "monthly"),
            "approximateMonthlyExpensesInr": field("known", 65000),
            "hasExistingLoans": field("known", True),
            "loanType": field("known", "home_loan"),
            "outstandingLoanBalanceInr": field("known", 4200000),
            "monthlyEmiInr": field("known", 42000),
            "futureResponsibilitiesSummary": field("known", "Child education"),
        },
        "protection": {
            "hasIndividualLifeInsurance": field("known", True),
            "hasEmployerLifeInsurance": field("unknown"),
            "approximateCoverageAmountInr": field("known", 2500000),
            "existingPolicyCount": field("known", 1),
        },
    }


def _valid_fin_payload() -> dict[str, object]:
    return {
        "age_years": 32,
        "retirement_age": 60,
        "preferred_policy_duration_years": 25,
        "dependent_count": 1,
        "financially_supports_dependents": True,
        "annual_income_inr": {"value": "1800000", "status": "known"},
        "monthly_household_expenses_inr": {"value": "65000", "status": "known"},
        "outstanding_liabilities_inr": {"value": "4200000", "status": "known"},
        "monthly_emi_inr": {"value": "42000", "status": "known"},
        "future_goals_target_inr": {"value": "2000000", "status": "known"},
        "liquid_eligible_assets_inr": {"value": "500000", "status": "known"},
        "illiquid_property_assets_inr": {"value": "9500000", "status": "known"},
        "existing_individual_cover_inr": {"value": "2500000", "status": "known"},
        "existing_employer_cover_inr": {"value": None, "status": "unknown"},
        "annual_premium_budget_inr": {"value": None, "status": "not_provided"},
        "assumption_profile": "baseline",
        "include_employer_group_cover": True,
        "acknowledges_non_health_job_loss_boundary": True,
    }


async def test_phase_c_onboarding_confirm_financial_engine_and_rls_isolation(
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
        email=f"phasec.a.{uid_a[:8]}@navisure.test",
        jwt_secret=jwt_secret,
        full_name="PhaseC UserA",
    )
    token_b = _mint_supabase_jwt(
        user_id=uid_b,
        email=f"phasec.b.{uid_b[:8]}@navisure.test",
        jwt_secret=jwt_secret,
        full_name="PhaseC UserB",
    )

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. Authenticate both users via JIT /auth/me
        assert (
            await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token_a}"})
        ).status_code == 200
        assert (
            await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token_b}"})
        ).status_code == 200

        # 2. Financial engine rejects without financial_analysis consent (403)
        blocked_fin = await client.post(
            "/api/v1/financial-engine/runs",
            headers={"Authorization": f"Bearer {token_a}"},
            json=_valid_fin_payload(),
        )
        assert blocked_fin.status_code == 403

        # 3. Grant financial_analysis consent for User A
        grant_fin = await client.put(
            "/api/v1/consents/financial_analysis",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"granted": True, "source_surface": "post_auth_consent"},
        )
        assert grant_fin.status_code == 200

        # 4. Confirm onboarding via /api/v1/discovery/profile/confirm -> check GET /api/v1/onboarding/profile
        confirm_res = await client.post(
            "/api/v1/discovery/profile/confirm",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "profileCode": "balanced-family-builder",
                "record": _make_sample_onboarding_record(user_name="Ramaraju Real"),
                "confirmedAt": "2026-12-15T05:10:00Z",
            },
        )
        assert confirm_res.status_code in (200, 201)
        conf_body = confirm_res.json()
        assert conf_body["completionPercent"] > 70

        prof_res = await client.get(
            "/api/v1/onboarding/profile",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert prof_res.status_code == 200
        prof = prof_res.json()["profile"]
        assert prof is not None
        assert prof["age_years"] == 32
        assert Decimal(str(prof["annual_income_inr"])) == Decimal("1800000")
        assert Decimal(str(prof["monthly_expenses_inr"])) == Decimal("65000")
        assert prof["snapshot_payload"]["protection"]["hasEmployerLifeInsurance"]["status"] == "unknown"
        assert prof["snapshot_payload"]["personal"]["fullName"]["value"] == "Ramaraju Real"

        # 5. Run deterministic financial calculation WITHOUT budget -> budget_not_provided preserved!
        run_res = await client.post(
            "/api/v1/financial-engine/runs",
            headers={"Authorization": f"Bearer {token_a}"},
            json=_valid_fin_payload(),
        )
        assert run_res.status_code in (200, 201)
        run_body = run_res.json()
        run_id = run_body["run_id"]
        calc = run_body["calculation"]
        assert calc["affordability_band"] == "budget_not_provided"
        assert Decimal(calc["illiquid_property_excluded_inr"]) == Decimal("9500000.00")
        assert Decimal(calc["hlv_cover_inr"]) > Decimal("0")
        assert Decimal(calc["needs_approach_cover_inr"]) > Decimal("0")
        assert Decimal(calc["protection_gap_inr"]) > Decimal("0")

        # 6. GET /api/v1/financial-engine/runs returns full breakdowns & preserves budget_not_provided
        list_runs = await client.get(
            "/api/v1/financial-engine/runs",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert list_runs.status_code == 200
        runs_data = list_runs.json()
        assert len(runs_data) == 1
        assert runs_data[0]["id"] == run_id
        assert runs_data[0]["affordability_status"] == "budget_not_provided"
        assert Decimal(str(runs_data[0]["income_replacement_inr"])) == Decimal(calc["hlv_cover_inr"])

        # 7. Scenario compare + persistence + GET history
        scen_res = await client.post(
            "/api/v1/financial-engine/scenarios/compare",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "baseline_net_required_cover_inr": calc["net_required_cover_inr"],
                "baseline_gap_inr": calc["protection_gap_inr"],
                "age_years": 32,
                "annual_premium_budget_inr": {"value": "28000", "status": "known"},
                "tenures_years": [10, 20, 30],
                "assumption_profile": "baseline",
                "coverage_focus": "balanced_needs",
            },
        )
        assert scen_res.status_code in (200, 201)
        scen_history = await client.get(
            "/api/v1/financial-engine/scenarios",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert scen_history.status_code == 200
        assert len(scen_history.json()) == 1

        # 8. FutureShield simulation + persistence + GET history
        fs_res = await client.post(
            "/api/v1/future-shield/simulate",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "monthly_income_inr": "150000",
                "monthly_expenses_inr": "65000",
                "monthly_emi_inr": "42000",
                "liquid_savings_inr": "500000",
                "baseline_required_cover_inr": calc["net_required_cover_inr"],
                "existing_cover_inr": "2500000",
                "income_shock_percent": "25",
                "expense_increase_percent": "0",
                "tenure_years": 25,
                "proposed_cover_inr": calc["protection_gap_inr"],
                "age_years": 32,
            },
        )
        assert fs_res.status_code in (200, 201)
        assert fs_res.json()["simulation"]["is_hypothetical_sensitivity_only"] is True
        fs_hist = await client.get(
            "/api/v1/future-shield/runs",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert fs_hist.status_code == 200
        assert len(fs_hist.json()) == 1

        # 9. Cross-customer RLS isolation: grant User B financial_analysis consent too, then confirm User B sees 0 of User A's rows!
        grant_b = await client.put(
            "/api/v1/consents/financial_analysis",
            headers={"Authorization": f"Bearer {token_b}"},
            json={"granted": True, "source_surface": "post_auth_consent"},
        )
        assert grant_b.status_code == 200
        b_runs = await client.get(
            "/api/v1/financial-engine/runs", headers={"Authorization": f"Bearer {token_b}"}
        )
        assert b_runs.status_code == 200 and b_runs.json() == []
        b_scen = await client.get(
            "/api/v1/financial-engine/scenarios", headers={"Authorization": f"Bearer {token_b}"}
        )
        assert b_scen.status_code == 200 and b_scen.json() == []
        b_fs = await client.get(
            "/api/v1/future-shield/runs", headers={"Authorization": f"Bearer {token_b}"}
        )
        assert b_fs.status_code == 200 and b_fs.json() == []
        b_prof = await client.get(
            "/api/v1/onboarding/profile", headers={"Authorization": f"Bearer {token_b}"}
        )
        assert b_prof.status_code == 200 and b_prof.json()["profile"] is None

    psql_exec(f"DELETE FROM auth.users WHERE id IN ('{uid_a}'::uuid, '{uid_b}'::uuid);")


async def test_phase_c_live_catalog_synthetic_isolation_and_olostep_brochure_extraction(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    base_settings, jwt_secret = pg18_test_settings
    trusted = base_settings.model_copy(
        update={"supabase_url": "https://gnqvmhqrrsasevomqvci.supabase.co"}
    )
    app = create_app(trusted)

    uid_cust = str(uuid.uuid4())
    cust_token = _mint_supabase_jwt(
        user_id=uid_cust,
        email=f"phasec.cat.{uid_cust[:8]}@navisure.test",
        jwt_secret=jwt_secret,
        full_name="Catalog Tester",
    )

    # 1. Seed 1 synthetic demo product AND 1 official non-synthetic verified product in PG18
    ins_synth_id = str(uuid.uuid4())
    ins_real_id = str(uuid.uuid4())
    prod_synth_id = str(uuid.uuid4())
    prod_real_id = str(uuid.uuid4())
    ver_synth_id = str(uuid.uuid4())
    ver_real_id = str(uuid.uuid4())

    seed_res = psql_exec(
        f"""
        INSERT INTO public.insurers
          (id, insurer_code, display_name, short_code, category, regulatory_ref, readiness_state, freshness_note, is_synthetic_fixture, data_origin)
        VALUES
          ('{ins_synth_id}'::uuid, 'syn-test-ins', 'NaviDemo Shield Assurance', 'NAVSYN', 'synthetic_demo_insurer', 'SYN-DEMO', 'synthetic_preview_active', 'Synthetic test fixture', true, 'synthetic_demo'),
          ('{ins_real_id}'::uuid, 'hdfc-life-test', 'HDFC Life Insurance Co Ltd', 'HDFCL', 'india_readiness_slot', 'IRDAI Reg 101', 'live_active', 'Official public insurer record', false, 'live_verified');

        INSERT INTO public.insurance_products
          (id, product_code, insurer_id, product_name, category, publication_state, is_synthetic_fixture, data_origin)
        VALUES
          ('{prod_synth_id}'::uuid, 'syn-prod-99', '{ins_synth_id}'::uuid, 'NaviDemo Synthetic Pure Term', 'pure_term', 'draft', true, 'synthetic_demo'),
          ('{prod_real_id}'::uuid, 'hdfc-c2p-super-test', '{ins_real_id}'::uuid, 'HDFC Life Click 2 Protect Super', 'pure_term', 'draft', false, 'live_verified');

        INSERT INTO public.product_versions
          (id, product_id, product_version, min_entry_age, max_entry_age, min_sum_assured_inr, max_sum_assured_inr, min_tenure_years, max_tenure_years,
           indicative_annual_premium_inr, key_benefits, key_exclusions, limitations, provenance_tier, publisher, source_url, document_title, checksum, review_status, is_current)
        VALUES
          ('{ver_synth_id}'::uuid, '{prod_synth_id}'::uuid, 'v1-syn', 18, 65, 5000000, 100000000, 10, 40, 15000,
           ARRAY['Synthetic demo benefit'], ARRAY['Synthetic demo exclusion'], ARRAY['Synthetic'],
           'synthetic_demo', 'NaviDemo', 'https://example.invalid/syn', 'Synthetic Spec', 'aaaa1111', 'synthetic_fixture', true),
          ('{ver_real_id}'::uuid, '{prod_real_id}'::uuid, 'olo-20261215-c2p', 18, 65, 5000000, 200000000, 5, 40, NULL,
           ARRAY['Death benefit option subject to plan variant'], ARRAY['12-month suicide clause per IRDAI norms'], ARRAY['Quote API not integrated; exact premium requires insurer quote'],
           'officially_verified', 'HDFC Life', 'https://www.hdfclife.com/term-insurance-plans/click-2-protect-super', 'HDFC Click 2 Protect Super Brochure', 'bbbb2222', 'verified', true);

        UPDATE public.insurance_products SET publication_state = 'published_demo' WHERE id = '{prod_synth_id}'::uuid;
        UPDATE public.insurance_products SET publication_state = 'published_live' WHERE id = '{prod_real_id}'::uuid;
        """
    )
    assert seed_res.returncode == 0, seed_res.stderr

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        assert (
            await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {cust_token}"})
        ).status_code == 200

        # 2. Default GET /api/v1/products strictly hides synthetic fixtures
        live_cat = await client.get("/api/v1/products")
        assert live_cat.status_code == 200
        live_codes = [p["productId"] for p in live_cat.json()["products"]]
        assert "hdfc-c2p-super-test" in live_codes
        assert "syn-prod-99" not in live_codes

        # 3. Recommendations require insurance_suitability_matching consent
        blocked_rec = await client.post(
            "/api/v1/recommendations/evaluate",
            headers={"Authorization": f"Bearer {cust_token}"},
            json={
                "age_years": 32,
                "annual_income_inr": "1800000",
                "required_cover_inr": "20000000",
            },
        )
        assert blocked_rec.status_code == 403

        # Grant consent
        grant_suit = await client.put(
            "/api/v1/consents/insurance_suitability_matching",
            headers={"Authorization": f"Bearer {cust_token}"},
            json={"granted": True, "source_surface": "post_auth_consent"},
        )
        assert grant_suit.status_code == 200

        # 4. Evaluate recommendations: returns ONLY real published_live verified plans + handles NULL indicative premium safely
        rec_res = await client.post(
            "/api/v1/recommendations/evaluate",
            headers={"Authorization": f"Bearer {cust_token}"},
            json={
                "age_years": 32,
                "annual_income_inr": "1800000",
                "required_cover_inr": "20000000",
                "preferred_tenure_years": 25,
                "annual_budget_inr": "30000",
            },
        )
        assert rec_res.status_code in (200, 201)
        rec_body = rec_res.json()
        assert rec_body["outcome_state"] == "matched"
        assert [c["product_code"] for c in rec_body["ranked_candidates"]] == ["hdfc-c2p-super-test"]
        assert all(f["product_code"] != "syn-prod-99" for f in rec_body["hard_filter_results"])

        latest_rec = await client.get(
            "/api/v1/recommendations/runs/latest",
            headers={"Authorization": f"Bearer {cust_token}"},
        )
        assert latest_rec.status_code == 200
        assert latest_rec.json()["run"]["outcome_state"] == "matched"
        assert [c["product_code"] for c in latest_rec.json()["run"]["ranked_candidates"]] == ["hdfc-c2p-super-test"]

    # 5. Verify Olostep PDF prioritization picks brochure/prospectus over rider PDF and grounds extracted bounds
    pdfs = _discover_permitted_pdf_links(
        "https://www.hdfclife.com/term-insurance-plans/click-2-protect-super",
        "[Rider](https://www.hdfclife.com/content/dam/hdfclife/rider.pdf) [Brochure](https://www.hdfclife.com/content/dam/hdfclife/click-2-protect-super-brochure.pdf)",
    )
    assert pdfs[0].endswith("click-2-protect-super-brochure.pdf")

    parsed = extract_structured_product_from_markdown(
        markdown="# Max Life Smart Secure Plus\nUIN: 104N118V13\nMinimum Entry Age 18 years\nMaximum Entry Age 60 years\nPolicy Term 5 to 40 years\nMinimum Sum Assured Rs. 50 Lakh",
        source_url="https://www.maxlifeinsurance.com/term-insurance-plans/smart-secure-plus-plan",
        insurer_name="Axis Max Life Insurance",
    )
    assert parsed.uin == "104N118V13"
    assert parsed.numeric_bounds_grounded is True
    assert parsed.min_entry_age == 18 and parsed.max_entry_age == 60
    assert parsed.min_sum_assured_inr == Decimal("5000000")

    cleanup_res = psql_exec(
        f"""
        DELETE FROM public.recommendation_candidates WHERE product_id IN ('{prod_synth_id}'::uuid, '{prod_real_id}'::uuid);
        DELETE FROM public.recommendation_runs WHERE user_id = '{uid_cust}'::uuid;
        DELETE FROM public.financial_calculation_runs WHERE user_id = '{uid_cust}'::uuid;
        DELETE FROM public.product_versions WHERE product_id IN ('{prod_synth_id}'::uuid, '{prod_real_id}'::uuid);
        DELETE FROM public.insurance_products WHERE id IN ('{prod_synth_id}'::uuid, '{prod_real_id}'::uuid);
        DELETE FROM public.insurers WHERE id IN ('{ins_synth_id}'::uuid, '{ins_real_id}'::uuid);
        DELETE FROM auth.users WHERE id = '{uid_cust}'::uuid;
        """
    )
    assert cleanup_res.returncode == 0, cleanup_res.stderr
