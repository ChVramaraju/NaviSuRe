"""Stage 2 & Stage 3 Verification: Official PDF Evidence Extraction, Duplicate UIN Guard & Admin Live Governance."""

from __future__ import annotations

from unittest.mock import patch

import httpx
import pymupdf

from app.core.config import Settings
from app.main import create_app
from conftest import mint_test_jwt, psql_exec


def _build_official_brochure_pdf_bytes() -> bytes:
    doc = pymupdf.open()
    p1 = doc.new_page()
    p1.insert_text(
        (50, 60),
        "HDFC Life Click 2 Protect Super\n"
        "A Non-Linked, Non-Participating, Individual, Pure Risk Life Insurance Plan\n"
        "UIN: 101N145V08\n"
        "IRDAI Regn. No. 101\n"
        "Minimum Entry Age: 18 years   Maximum Entry Age: 65 years\n"
        "Maximum Maturity Age: 85 years   Policy Term: 10 to 40 years\n"
        "Minimum Basic Sum Assured: Rs. 25,00,000\n"
        "Death Benefit: Sum Assured on Death payable to the nominee upon death during the policy term.\n"
        "Grace Period: 30 days for annual, half-yearly and quarterly modes; 15 days for monthly mode.\n"
        "Exclusions: 12-month suicide clause applies from date of commencement of risk.\n",
    )
    return doc.tobytes()


async def test_stage2_and_stage3_evidence_governance_and_admin_rbac(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    base_settings, jwt_secret = pg18_test_settings
    settings = base_settings.model_copy(update={"supabase_service_role_key": ""})
    app = create_app(settings)

    admin_id = psql_exec("SELECT md5('navisure:syn-admin-01')::uuid;").stdout.strip()
    ops_id = psql_exec("SELECT md5('navisure:syn-ops-01')::uuid;").stdout.strip()
    cust_id = psql_exec("SELECT md5('navisure:syn-profile-001')::uuid;").stdout.strip()

    admin_headers = {"Authorization": f"Bearer {mint_test_jwt(admin_id, jwt_secret)}"}
    ops_headers = {"Authorization": f"Bearer {mint_test_jwt(ops_id, jwt_secret)}"}
    cust_headers = {"Authorization": f"Bearer {mint_test_jwt(cust_id, jwt_secret)}"}

    pdf_bytes = _build_official_brochure_pdf_bytes()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        # Ops cannot initiate catalog-mutating crawl directly per RLS; Admin stages into under_review
        with patch(
            "app.services.olostep_ingestion.download_official_pdf",
            return_value=(
                pdf_bytes,
                "abc123def456abc123def456abc123def456",
                "HDFC-Life-Click-2-Protect-Super.pdf",
                "https://www.hdfclife.com/content/dam/hdfclifeinsurancecompany/products-page/brochure-pdf/HDFC-Life-Click-2-Protect-Super.pdf",
            ),
        ):
            ops_crawl = await client.post(
                "/api/v1/admin/ingestion/olostep-crawl",
                headers=ops_headers,
                json={
                    "source_url": "https://www.hdfclife.com/content/dam/hdfclifeinsurancecompany/products-page/brochure-pdf/HDFC-Life-Click-2-Protect-Super.pdf",
                    "insurer_name": "HDFC Life Insurance Company Limited",
                    "product_name": "HDFC Life Click 2 Protect Super Stage2",
                    "category": "pure_term",
                },
            )
            assert ops_crawl.status_code == 403

            crawl_res = await client.post(
                "/api/v1/admin/ingestion/olostep-crawl",
                headers=admin_headers,
                json={
                    "source_url": "https://www.hdfclife.com/content/dam/hdfclifeinsurancecompany/products-page/brochure-pdf/HDFC-Life-Click-2-Protect-Super.pdf",
                    "insurer_name": "HDFC Life Insurance Company Limited",
                    "product_name": "HDFC Life Click 2 Protect Super Stage2",
                    "category": "pure_term",
                },
            )
            assert crawl_res.status_code == 201, crawl_res.text
            cdata = crawl_res.json()
            assert cdata["publication_state"] == "under_review"
            assert cdata["detected_uin"] == "101N145V08"
            assert cdata["evidence_count"] >= 6

            # Duplicate UIN crawl triggers conflict detection
            dup_res = await client.post(
                "/api/v1/admin/ingestion/olostep-crawl",
                headers=admin_headers,
                json={
                    "source_url": "https://www.hdfclife.com/content/dam/hdfclifeinsurancecompany/products-page/brochure-pdf/HDFC-Life-Click-2-Protect-Super.pdf",
                    "insurer_name": "HDFC Life Insurance Company Limited",
                    "product_name": "HDFC Life Click 2 Protect Super Variant Copy",
                    "category": "pure_term",
                },
            )
            assert dup_res.status_code == 201, dup_res.text
            assert dup_res.json()["duplicate_of_product_id"] is not None
            assert dup_res.json()["conflict_notes"]

        job_code = cdata["job_code"]
        dup_job_code = dup_res.json()["job_code"]

        # 2. Verify Customer gets 403 on Admin endpoints; Ops can read evidence but cannot verify/publish
        assert (await client.get(f"/api/v1/admin/ingestion/jobs/{job_code}/evidence", headers=cust_headers)).status_code == 403
        ev_res = await client.get(f"/api/v1/admin/ingestion/jobs/{job_code}/evidence", headers=ops_headers)
        assert ev_res.status_code == 200
        ev_items = ev_res.json()["evidence"]
        uin_item = next(e for e in ev_items if e["field_key"] == "uin")
        assert uin_item["page_number"] == 1
        assert uin_item["extracted_value_text"] == "101N145V08"

        # Ops cannot verify evidence or update rules
        ops_verify = await client.post(
            f"/api/v1/admin/ingestion/jobs/{job_code}/evidence/{uin_item['id']}/verify",
            headers=ops_headers,
            json={"verification_status": "verified", "reviewer_note": "Ops attempt blocked"},
        )
        assert ops_verify.status_code == 403

        # 3. Admin flagging evidence as rejected blocks approve_and_publish with HTTP 422
        flag_res = await client.post(
            f"/api/v1/admin/ingestion/jobs/{job_code}/evidence/{uin_item['id']}/verify",
            headers=admin_headers,
            json={"verification_status": "rejected", "reviewer_note": "Mismatch flagged during Admin review."},
        )
        assert flag_res.status_code == 200

        blocked_pub = await client.post(
            f"/api/v1/admin/ingestion/jobs/{job_code}/review",
            headers=admin_headers,
            json={"action": "approve_and_publish", "rationale": "Attempting publish with rejected evidence present."},
        )
        assert blocked_pub.status_code == 422

        # 4. Admin verifies UIN evidence and successfully publishes live product + marks insurer verified_live
        verify_res = await client.post(
            f"/api/v1/admin/ingestion/jobs/{job_code}/evidence/{uin_item['id']}/verify",
            headers=admin_headers,
            json={
                "verification_status": "verified",
                "corrected_value": "101N145V08",
                "reviewer_note": "Verified UIN 101N145V08 directly from HDFC official brochure page 1.",
            },
        )
        assert verify_res.status_code == 200

        pub_res = await client.post(
            f"/api/v1/admin/ingestion/jobs/{job_code}/review",
            headers=admin_headers,
            json={
                "action": "approve_and_publish",
                "rationale": "Admin inspected page 1 official brochure evidence and approved live publication.",
            },
        )
        assert pub_res.status_code == 200, pub_res.text
        assert pub_res.json()["published_product"]["publication_state"] == "published_live"

        # 5. Admin Insurer Hold + Rules persistence endpoints work end-to-end
        ins_list = await client.get("/api/v1/admin/insurers", headers=admin_headers)
        assert ins_list.status_code == 200
        hdfc_ins = next(i for i in ins_list.json() if i["insurer_code"] == "ins-hdfc-life")
        assert hdfc_ins["category"] == "official_indian_insurer"

        hold_res = await client.post(
            "/api/v1/admin/insurers/ins-hdfc-life/hold",
            headers=admin_headers,
            json={"maintenance_hold": True, "rationale": "Temporary brochure refresh verification hold test."},
        )
        assert hold_res.status_code == 200 and hold_res.json()["maintenance_hold"] is True

        rules_list = await client.get("/api/v1/admin/rules", headers=admin_headers)
        assert rules_list.status_code == 200
        if rules_list.json():
            rcode = rules_list.json()[0]["rule_code"]
            r_upd = await client.post(
                f"/api/v1/admin/rules/{rcode}",
                headers=admin_headers,
                json={
                    "min_entry_age": 18,
                    "max_entry_age": 65,
                    "min_monthly_income_inr": "0",
                    "active": True,
                    "rationale": "Confirmed statutory age filter bounds after brochure audit.",
                },
            )
            assert r_upd.status_code == 200

        # 6. Stage 4 Frontend Bridge: /api/v1/insurers + /api/v1/products return published real-world attributes + evidence
        ins_bridge = await client.get("/api/v1/insurers")
        assert ins_bridge.status_code == 200
        ins_items = ins_bridge.json()["insurers"]
        assert any(i["insurerId"] == "ins-hdfc-life" and i["publishedProductCount"] >= 1 for i in ins_items)

        prod_bridge = await client.get("/api/v1/products")
        assert prod_bridge.status_code == 200
        prods = prod_bridge.json()["products"]
        hdfc_prod = next(p for p in prods if p["uin"] == "101N145V08")
        assert hdfc_prod["isSyntheticFixture"] is False
        assert hdfc_prod["indicativeAnnualPremiumInr"] is None
        assert hdfc_prod["brochureUrl"]
        assert len(hdfc_prod["fieldEvidence"]) >= 6

        # 7. Stage 7 Frontend Bridge: PolicyLens upload -> get analysis -> verify-claim -> ai advisor turn
        for p_purpose in ("policy_document_intelligence", "ai_advisory"):
            await client.put(
                f"/api/v1/consents/{p_purpose}",
                headers=cust_headers,
                json={"granted": True, "source_surface": "post_auth_consent"},
            )
        import io
        up_res = await client.post(
            "/api/v1/policylens/upload",
            headers=cust_headers,
            files={"file": ("hdfc-brochure-test.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
        )
        assert up_res.status_code == 201, up_res.text
        aid = up_res.json()["analysisId"]

        ana_res = await client.get(f"/api/v1/policylens/analyses/{aid}", headers=cust_headers)
        assert ana_res.status_code == 200
        assert ana_res.json()["dataOrigin"] == "unverified_upload"

        vc_res = await client.post(
            f"/api/v1/policylens/analyses/{aid}/verify-claim",
            headers=cust_headers,
            json={"claim_text": "Suicide clause applies for 12 months from commencement."},
        )
        assert vc_res.status_code == 201, vc_res.text
        assert vc_res.json()["verdict"] in ("supported", "contradicted", "unknown_requires_review")
        assert "verbatimPolicyExcerpt" in vc_res.json()

        doc_url_res = await client.get(
            f"/api/v1/policylens/analyses/{aid}/document-url",
            headers=cust_headers,
        )
        assert doc_url_res.status_code == 200, doc_url_res.text
        assert "signedUrl" in doc_url_res.json()

        # Non-owner cannot obtain another customer's signed PolicyLens URL
        non_owner_url = await client.get(
            f"/api/v1/policylens/analyses/{aid}/document-url",
            headers=ops_headers,
        )
        assert non_owner_url.status_code in (403, 404)

        ai_pl_res = await client.post(
            "/api/v1/ai/advisor/turn",
            headers=cust_headers,
            json={
                "message": "What is the suicide waiting period in this policy?",
                "locale": "en",
                "scope": "policylens",
                "policy_document_id": aid,
            },
        )
        assert ai_pl_res.status_code == 200, ai_pl_res.text
        assert ai_pl_res.json()["retrieved_chunk_count"] >= 1
        assert ai_pl_res.json()["retrieval_method"] in (
            "pgvector_cosine",
            "lexical_full_doc_fallback",
            "hybrid_pgvector_and_lexical",
        )

        # Isolate shared session test fixture state for subsequent integration tests
        cleanup_res = psql_exec(
            f"""
            DELETE FROM public.ai_tool_execution_records WHERE owner_user_id = '{cust_id}'::uuid;
            DELETE FROM public.ai_checkpoints WHERE owner_user_id = '{cust_id}'::uuid;
            DELETE FROM public.ai_messages WHERE conversation_id IN (SELECT id FROM public.ai_conversations WHERE owner_user_id = '{cust_id}'::uuid);
            DELETE FROM public.ai_conversations WHERE owner_user_id = '{cust_id}'::uuid;
            DELETE FROM public.policy_claim_verifications WHERE document_id = '{aid}'::uuid;
            DELETE FROM public.evidence_chunks WHERE document_id = '{aid}'::uuid;
            DELETE FROM public.policy_document_sections WHERE document_id = '{aid}'::uuid;
            DELETE FROM public.policy_documents WHERE id = '{aid}'::uuid;
            DELETE FROM public.product_extraction_evidence WHERE product_version_id IN (
                SELECT pv.id FROM public.product_versions pv
                JOIN public.insurance_products p ON p.id = pv.product_id
                WHERE p.product_code LIKE 'olo-hdfc-%'
            );
            DELETE FROM public.ingestion_jobs WHERE job_code IN ('{job_code}', '{dup_job_code}');
            DELETE FROM public.product_versions WHERE product_id IN (SELECT id FROM public.insurance_products WHERE product_code LIKE 'olo-hdfc-%');
            DELETE FROM public.insurance_products WHERE product_code LIKE 'olo-hdfc-%';
            DELETE FROM public.insurers WHERE insurer_code = 'ins-hdfc-life';
            """
        )
        assert cleanup_res.returncode == 0, cleanup_res.stderr

        empty_prods = await client.get("/api/v1/products")
        assert empty_prods.status_code == 200
        assert empty_prods.json()["products"] == []
        assert empty_prods.json()["dataOrigin"] == "live_verified"
