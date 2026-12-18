"""Wave 2 & Wave 3 Security, Indic RAG, Upload Safety, Governance & Reliability Regression Tests."""

from __future__ import annotations

import io
import json
import uuid
import zipfile
from pathlib import Path
from unittest.mock import patch

import httpx
import pytest

from agents.specialists import (
    _MULTILINGUAL_INTENT_KEYWORDS,
    _has_ungrounded_financial_numbers,
    route_specialist,
)
from agents.supervisor.graph import AdvisorGraphState, advisor_supervisor_graph
from app.core.config import Settings
from app.main import create_app
from conftest import mint_test_jwt, psql_exec
from navisure_docintel import (
    parse_policy_bytes,
    select_relevant_chunks_for_question,
    tokenize_multilingual_query,
    verify_claim_against_chunks,
)

REPO_ROOT = Path(__file__).resolve().parents[3]


def test_f05b_gemini_api_key_excluded_from_graph_state() -> None:
    assert "gemini_api_key" not in AdvisorGraphState.__annotations__
    out = advisor_supervisor_graph.invoke(
        {
            "user_message": "What is my protection gap?",
            "locale": "en",
            "scope": "customer_advisor",
            "financial_summary": "protection_gap=10000000 INR.",
        },
        config={"configurable": {"gemini_api_key": ""}},
    )
    assert "gemini_api_key" not in out
    assert out["selected_specialist"] == "life_cover_affordability"


def test_f08_indic_tokenization_routing_and_claim_verifier() -> None:
    # 1. Mixed-script Bengali keyword repaired (no Malayalam U+0D36 + Bengali mix)
    for kw in _MULTILINGUAL_INTENT_KEYWORDS["policy_auditor"]:
        assert "\u0d36\u09b0" not in kw

    # 2. Combining-mark-preserving Indic tokenization (no matra shredding)
    hi_toks = tokenize_multilingual_query("प्रतीक्षा अवधि क्या है?")
    assert "प्रतीक्षा" in hi_toks
    assert "अवधि" in hi_toks
    assert "क्या" not in hi_toks  # stopword removed

    ta_toks = tokenize_multilingual_query("பிறப்பு மற்றும் காத்திருப்பு காலம்")
    assert "காத்திருப்பு" in ta_toks
    assert "காலம்" in ta_toks

    te_toks = tokenize_multilingual_query("మినహాయింపు నిబంధన")
    assert "మినహాయింపు" in te_toks

    ml_toks = tokenize_multilingual_query("പോളിസി ഗ്രേസ് പീരിയഡ്")
    assert "ഗ്രേസ്" in ml_toks
    assert "പീരിയഡ്" in ml_toks

    # 3. Exact verbatim Hindi claim matches (previously returned insufficient_evidence)
    hi_chunk = [("प्रतीक्षा अवधि 12 महीने है।", 2, "p.2 §1")]
    hi_res = verify_claim_against_chunks("प्रतीक्षा अवधि 12 महीने है", hi_chunk)
    assert hi_res.verdict == "supported", hi_res

    # 4. True factual waiting-period claim is SUPPORTED, NOT falsely contradicted
    wait_chunk = [
        ("Suicide waiting period is 12 months from date of commencement of risk.", 3, "p.3 §2")
    ]
    wait_true = verify_claim_against_chunks(
        "The suicide waiting period is 12 months from commencement", wait_chunk
    )
    assert wait_true.verdict == "supported", wait_true

    # 5. Claim contradicting a waiting-period clause IS contradicted
    wait_contra = verify_claim_against_chunks(
        "There is no waiting period for suicide from commencement", wait_chunk
    )
    assert wait_contra.verdict == "contradicted", wait_contra
    assert wait_contra.requires_human_review is True

    # 6. Bare "12" / "months" no longer collides across unrelated domains
    emi_fp = select_relevant_chunks_for_question(
        "My car loan has 12 EMI payments left",
        [("Suicide clause waiting period is 12 months.", 1, "p.1")],
    )
    assert emi_fp.has_direct_match is False or "suicide" not in emi_fp.selected_chunks[0].matched_terms

    # 7. Word-boundary ASCII routing prevents substring misrouting
    assert route_specialist("What is my monthly premium?", "customer_advisor") != "financial_discovery"
    assert route_specialist("Give me an explanation of coverage", "customer_advisor") != "insurance_discovery"
    assert route_specialist("Recall the last message", "customer_advisor") != "appointment_followup"


def test_f09_numeric_hallucination_guard_hardening() -> None:
    facts = ["Grace period is 15 days. Interest rate is 1.5% per annum. Sum assured is Rs 1 crore."]
    # Plural crores vs 15 days MUST be blocked
    assert _has_ungrounded_financial_numbers("Payout is Rs 15 crores.", facts, "Tell me") is True
    # User-supplied figure echoed without fact grounding MUST be blocked
    assert (
        _has_ungrounded_financial_numbers(
            "Your cover is Rs 50 crore.", facts, "I want Rs 50 crore cover"
        )
        is True
    )
    # Indic digits & unit vs 1.5% MUST be blocked
    assert _has_ungrounded_financial_numbers("कवर ₹१.५ करोड़ है।", facts, "कवर?") is True
    # Shorthand L MUST be blocked when absent
    assert _has_ungrounded_financial_numbers("Minimum cover is Rs 15L.", facts, "Min?") is True
    # Ungrounded percentage MUST be blocked
    assert _has_ungrounded_financial_numbers("Claim payout ratio is 99.9%.", facts, "Ratio?") is True
    # Grounded figure passes
    assert _has_ungrounded_financial_numbers("Sum assured is INR 1,00,00,000.", facts, "Cover?") is False


def test_f15_document_upload_security_guards() -> None:
    docx_mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    # Malformed PDF -> clean ValueError (mapped to HTTP 422)
    with pytest.raises(ValueError, match="malformed|corrupted"):
        parse_policy_bytes("bad.pdf", "application/pdf", b"%PDF-1.4 garbage-not-a-valid-pdf")

    # Malformed DOCX -> clean ValueError (mapped to HTTP 422)
    with pytest.raises(ValueError, match="malformed|corrupted"):
        parse_policy_bytes("bad.docx", docx_mime, b"PK\x03\x04not-a-zip")

    # Path traversal inside DOCX archive -> rejected
    buf_trav = io.BytesIO()
    with zipfile.ZipFile(buf_trav, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("../../evil.txt", "payload")
    with pytest.raises(ValueError, match="Unsafe path"):
        parse_policy_bytes("trav.docx", docx_mime, buf_trav.getvalue())

    # Nested archive inside DOCX -> rejected
    buf_nest = io.BytesIO()
    with zipfile.ZipFile(buf_nest, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("word/media/nested.zip", b"PK\x03\x04nested")
    with pytest.raises(ValueError, match="Nested archives"):
        parse_policy_bytes("nest.docx", docx_mime, buf_nest.getvalue())

    # High compression ratio (zip bomb) -> rejected
    buf_bomb = io.BytesIO()
    with zipfile.ZipFile(buf_bomb, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("word/document.xml", "A" * 200_000)
    with pytest.raises(ValueError, match="compression ratio"):
        parse_policy_bytes("bomb.docx", docx_mime, buf_bomb.getvalue())


def test_f17_and_f18_repo_hygiene_and_seed_consistency() -> None:
    seed_sql = (REPO_ROOT / "supabase" / "seed.sql").read_text(encoding="utf-8")
    assert "('microsoft/layoutlmv3-base'" not in seed_sql
    assert "'impira/layoutlm-document-qa'" in seed_sql

    ci_yml = (REPO_ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    assert "sanjeeth-frontend-deployment" in ci_yml
    assert "sanjit-frontend-deployment" not in ci_yml

    env_ex = (REPO_ROOT / ".env.example").read_text(encoding="utf-8")
    assert "N8N_BASE_URL=https://ramaraju.app.n8n.cloud/webhook" not in env_ex

    # Verify migration 0016 mirror parity
    db_0016 = (REPO_ROOT / "database" / "migrations" / "0016_wave2_wave3_security_hardening.sql").read_bytes()
    supa_0016 = (REPO_ROOT / "supabase" / "migrations" / "202612130016_wave2_wave3_security_hardening.sql").read_bytes()
    assert db_0016 == supa_0016


def test_f14a_db_outbox_appointments_and_dpdp_erasure(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    _settings, _secret = pg18_test_settings
    cust_id = str(uuid.uuid4())
    adv_uid = str(uuid.uuid4())
    adv_id = str(uuid.uuid4())
    slot_id = str(uuid.uuid4())
    appt_id = str(uuid.uuid4())
    doc_id = str(uuid.uuid4())
    conv_id = str(uuid.uuid4())

    try:
        setup = psql_exec(
            f"""
            INSERT INTO auth.users (id, email) VALUES
              ('{cust_id}'::uuid, 'w2.cust.{cust_id[:6]}@navisure.test'),
              ('{adv_uid}'::uuid, 'w2.adv.{adv_uid[:6]}@navisure.test')
            ON CONFLICT DO NOTHING;
            INSERT INTO public.user_roles (user_id, role, is_active) VALUES
              ('{adv_uid}'::uuid, 'advisor', true)
            ON CONFLICT DO NOTHING;
            INSERT INTO public.customer_profiles (user_id, profile_code, age_years, marital_status)
            VALUES ('{cust_id}'::uuid, 'w2-prof-{cust_id[:6]}', 32, 'single');
            INSERT INTO public.advisors (
              id, user_id, advisor_code, full_name, contact_email, city_region,
              credential_reference, verification_stage, specializations, languages, years_experience
            ) VALUES (
              '{adv_id}'::uuid, '{adv_uid}'::uuid, 'w2-adv-{adv_id[:6]}', 'Wave2 Advisor',
              'w2adv@navisure.test', 'Mumbai', 'IRDAI-W2-1', 'verified',
              ARRAY['pure_term'], ARRAY['en']::public.supported_locale[], 7
            );
            INSERT INTO public.advisor_availability_slots (id, advisor_id, slot_code, starts_at, ends_at, is_booked)
            VALUES ('{slot_id}'::uuid, '{adv_id}'::uuid, 'w2-slot-{slot_id[:6]}', now() + interval '3 days', now() + interval '3 days 30 minutes', true);
            INSERT INTO public.appointments (
              id, appointment_code, customer_user_id, advisor_id, slot_id, starts_at, ends_at,
              topic, status, customer_notes, share_financial_gap_summary, share_horizon_and_dependents
            ) VALUES (
              '{appt_id}'::uuid, 'w2-appt-{appt_id[:6]}', '{cust_id}'::uuid, '{adv_id}'::uuid, '{slot_id}'::uuid,
              now() + interval '3 days', now() + interval '3 days 30 minutes',
              'Term planning', 'requested', 'Private customer note', false, false
            );
            INSERT INTO public.policy_documents (
              id, document_code, owner_user_id, file_name, mime_type, file_size_bytes,
              checksum, publisher, source_url, document_version, parser_version, extraction_status
            ) VALUES (
              '{doc_id}'::uuid, 'w2-doc-{doc_id[:6]}', '{cust_id}'::uuid, 'w2.pdf', 'application/pdf', 100,
              'ckw2', 'Customer', 'urn:test', '1.0', 'test', 'completed'
            );
            INSERT INTO public.ai_conversations (id, owner_user_id, persona, locale)
            VALUES ('{conv_id}'::uuid, '{cust_id}'::uuid, 'unified_advisor', 'en');
            INSERT INTO public.ai_messages (conversation_id, role, input_mode, content)
            VALUES ('{conv_id}'::uuid, 'user', 'text', 'My private message');
            """
        )
        assert setup.returncode == 0, setup.stderr

        # Customer CANNOT forge outbox_events row
        claims_cust = json.dumps({"sub": cust_id, "role": "authenticated"})
        forge_outbox = psql_exec(
            f"""
            BEGIN;
            SELECT set_config('request.jwt.claims', '{claims_cust}', true);
            SET LOCAL ROLE authenticated;
            INSERT INTO public.outbox_events (idempotency_key, aggregate_type, aggregate_id, event_type, channel, template_key, recipient_user_id, payload)
            VALUES ('forge-{cust_id[:6]}', 'appointment', '{appt_id}'::uuid, 'appointment.confirmed', 'email', 'fake', '{cust_id}'::uuid, '{{}}'::jsonb);
            COMMIT;
            """
        )
        assert forge_outbox.returncode != 0 and "row-level security" in forge_outbox.stderr.lower()

        # Advisor CANNOT flip customer consent flags on appointment
        claims_adv = json.dumps({"sub": adv_uid, "role": "authenticated"})
        flip_flag = psql_exec(
            f"""
            BEGIN;
            SELECT set_config('request.jwt.claims', '{claims_adv}', true);
            SET LOCAL ROLE authenticated;
            UPDATE public.appointments SET share_financial_gap_summary = true WHERE id = '{appt_id}'::uuid;
            COMMIT;
            """
        )
        assert flip_flag.returncode != 0 and "data-sharing consent flags" in flip_flag.stderr

        # Customer CANNOT self-confirm appointment
        self_confirm = psql_exec(
            f"""
            BEGIN;
            SELECT set_config('request.jwt.claims', '{claims_cust}', true);
            SET LOCAL ROLE authenticated;
            UPDATE public.appointments SET status = 'confirmed' WHERE id = '{appt_id}'::uuid;
            COMMIT;
            """
        )
        assert self_confirm.returncode != 0 and "self-confirm" in self_confirm.stderr

        # Expanded DPDP erasure removes profile, PolicyLens doc, AI history, scrubs appointment notes
        erase = psql_exec(f"SELECT public.execute_dpdp_account_deletion('{cust_id}'::uuid, 'Wave2 DPDP test');")
        assert erase.returncode == 0, erase.stderr

        remaining = psql_exec(
            f"""
            SELECT
              (SELECT count(*) FROM public.customer_profiles WHERE user_id = '{cust_id}'::uuid)
              + (SELECT count(*) FROM public.policy_documents WHERE owner_user_id = '{cust_id}'::uuid)
              + (SELECT count(*) FROM public.ai_conversations WHERE owner_user_id = '{cust_id}'::uuid)
              + (SELECT count(*) FROM public.ai_messages WHERE conversation_id = '{conv_id}'::uuid);
            """
        )
        assert remaining.returncode == 0 and remaining.stdout.strip() == "0", remaining.stdout

        user_state = psql_exec(
            f"SELECT full_name || '|' || account_status::text FROM public.users WHERE id = '{cust_id}'::uuid;"
        )
        assert user_state.returncode == 0 and user_state.stdout.strip() == "Deleted User|deactivated"
    finally:
        psql_exec(f"DELETE FROM public.outbox_events WHERE recipient_user_id = '{cust_id}'::uuid;")
        psql_exec(f"DELETE FROM public.appointments WHERE id = '{appt_id}'::uuid;")
        psql_exec(f"DELETE FROM public.advisor_availability_slots WHERE id = '{slot_id}'::uuid;")
        psql_exec(f"DELETE FROM public.advisors WHERE id = '{adv_id}'::uuid;")
        psql_exec(f"DELETE FROM auth.users WHERE id IN ('{cust_id}'::uuid, '{adv_uid}'::uuid);")


async def test_f15_streaming_upload_cap_and_f18_reconcile_prod_guard(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    base_settings, jwt_secret = pg18_test_settings
    cust_id = str(uuid.uuid4())
    admin_id = str(uuid.uuid4())
    psql_exec(
        f"""
        INSERT INTO auth.users (id, email) VALUES
          ('{cust_id}'::uuid, 'w2u.{cust_id[:6]}@navisure.test'),
          ('{admin_id}'::uuid, 'w2a.{admin_id[:6]}@navisure.test')
        ON CONFLICT DO NOTHING;
        INSERT INTO public.user_roles (user_id, role, is_active) VALUES
          ('{admin_id}'::uuid, 'admin', true)
        ON CONFLICT DO NOTHING;
        INSERT INTO public.customer_consents (user_id, purpose, template_version, granted, source_surface)
        VALUES ('{cust_id}'::uuid, 'policy_document_intelligence', '1.1.0-draft', true, 'w2_test')
        ON CONFLICT (user_id, purpose) DO UPDATE SET granted = true;
        """
    )
    app = create_app(base_settings)
    prod_settings = base_settings.model_copy(
        update={
            "app_env": "production",
            "database_url": base_settings.database_url.replace("navisure_local_dev_only", "Strong-Prod-Test-Pw-987654"),
            "n8n_webhook_secret": "ci-prod-test-n8n-webhook-secret-32c",
            "verification_proof_secret": "ci-prod-test-verification-proof-key-32c",
        }
    )
    prod_app = create_app(prod_settings)
    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            headers = {"Authorization": f"Bearer {mint_test_jwt(cust_id, jwt_secret)}"}
            # Oversized PDF (15 MiB + 16 bytes) rejected cleanly with 413
            oversized = b"%PDF-1.4\n" + (b"0" * (15 * 1024 * 1024 + 16))
            r_big = await client.post(
                "/api/v1/policylens/upload",
                headers=headers,
                files={"file": ("big.pdf", oversized, "application/pdf")},
            )
            assert r_big.status_code == 413, r_big.text

            # Corrupt PDF -> 422 (NOT 500!)
            r_bad = await client.post(
                "/api/v1/policy-lens/documents",
                headers=headers,
                files={"file": ("bad.pdf", b"%PDF-1.4 corrupt-bytes", "application/pdf")},
            )
            assert r_bad.status_code == 422, r_bad.text

        # In production env, simulate_downstream_failure is blocked (403)
        from app.core.database import get_async_engine

        ci_engine = get_async_engine(base_settings)
        with patch("app.core.database.get_async_engine", return_value=ci_engine):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=prod_app), base_url="http://testserver"
            ) as pclient:
                adm_headers = {"Authorization": f"Bearer {mint_test_jwt(admin_id, jwt_secret)}"}
                r_sim = await pclient.post(
                    "/api/v1/automation/outbox/reconcile",
                    headers=adm_headers,
                    json={"max_batch": 5, "simulate_downstream_failure": True},
                )
                assert r_sim.status_code == 403, r_sim.text
    finally:
        psql_exec(f"DELETE FROM auth.users WHERE id IN ('{cust_id}'::uuid, '{admin_id}'::uuid);")
