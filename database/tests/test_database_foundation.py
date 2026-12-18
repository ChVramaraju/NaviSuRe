"""Automated Phase 1 Database & Auth Verification Suite against Disposable PostgreSQL 18.

Runs migrations 0001..0009, Supabase parity checks, deterministic seeds, Auth
provisioning & anti-escalation guards, anti-self-lockout, domain CHECK invariants,
concurrent double-booking prevention, comprehensive RLS & consent redaction across
anon/customer/advisor/ops/admin roles, WORM audit enforcement, rollback teardown,
and pg_dump / pg_restore recovery against an ephemeral local PostgreSQL 18 cluster.
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
MIGRATIONS_DIR = ROOT / "database" / "migrations"
SUPABASE_MIGRATIONS_DIR = ROOT / "supabase" / "migrations"
SEED_FILE = ROOT / "database" / "seeds" / "001_synthetic_fixtures.sql"
ROLLBACK_FILE = ROOT / "database" / "rollbacks" / "down_all.sql"
RLS_CHECK_SQL = ROOT / "database" / "policies" / "rls_verification_queries.sql"

TEST_PORT = 55432

AUTH_LOCAL_SHIM_SQL = """
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  raw_app_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
"""


def run_psql(
    sql: str | None = None,
    *,
    file_path: Path | None = None,
    dbname: str = "navisure_test",
    tuples_only: bool = True,
) -> subprocess.CompletedProcess[str]:
    psql_exe = PG_BIN / "psql.exe"
    cmd = [
        str(psql_exe),
        "-X",
        "-w",
        "-h",
        "127.0.0.1",
        "-p",
        str(TEST_PORT),
        "-U",
        "pgadmin",
        "-d",
        dbname,
        "-v",
        "ON_ERROR_STOP=1",
    ]
    if tuples_only:
        cmd.extend(["-q", "-t", "-A"])
    if file_path is not None:
        cmd.extend(["-f", str(file_path)])
        input_data = None
    else:
        cmd.extend(["-f", "-"])
        input_data = sql
    return subprocess.run(cmd, input=input_data, text=True, capture_output=True, encoding="utf-8")


def as_jwt_session(user_id: str | None, db_role: str = "authenticated") -> str:
    if user_id is None:
        claims = json.dumps({"role": "anon"})
    else:
        claims = json.dumps({"sub": user_id, "role": db_role})
    escaped = claims.replace("'", "''")
    return f"SET LOCAL request.jwt.claims = '{escaped}'; SET LOCAL ROLE {db_role};"


class TestDatabaseFoundation(unittest.TestCase):
    temp_dir: tempfile.TemporaryDirectory[str]
    pgdata: Path

    @classmethod
    def setUpClass(cls) -> None:
        if not (PG_BIN / "initdb.exe").exists():
            raise unittest.SkipTest("PostgreSQL 18 binaries not found.")
        cls.temp_dir = tempfile.TemporaryDirectory(prefix="navisure_pg18_test_")
        cls.pgdata = Path(cls.temp_dir.name) / "pgdata"

        init_res = subprocess.run(
            [
                str(PG_BIN / "initdb.exe"),
                "-D",
                str(cls.pgdata),
                "-U",
                "pgadmin",
                "-A",
                "trust",
                "--encoding=UTF8",
                "--locale=C",
            ],
            text=True,
            capture_output=True,
            check=True,
        )
        cls.pg_log = Path(cls.temp_dir.name) / "postgres.log"
        try:
            subprocess.run(
                [
                    str(PG_BIN / "pg_ctl.exe"),
                    "-D",
                    str(cls.pgdata),
                    "-l",
                    str(cls.pg_log),
                    "-o",
                    f"-p {TEST_PORT} -h 127.0.0.1",
                    "start",
                ],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=True,
            )
            subprocess.run(
                [
                    str(PG_BIN / "createdb.exe"),
                    "-h",
                    "127.0.0.1",
                    "-p",
                    str(TEST_PORT),
                    "-U",
                    "pgadmin",
                    "navisure_test",
                ],
                check=True,
                capture_output=True,
            )
            r = run_psql(AUTH_LOCAL_SHIM_SQL)
            if r.returncode != 0:
                raise RuntimeError(f"Failed auth shim setup: {r.stderr}")

            for mig in sorted(MIGRATIONS_DIR.glob("0*.sql")):
                res = run_psql(file_path=mig)
                if res.returncode != 0:
                    raise RuntimeError(f"Migration {mig.name} failed:\n{res.stderr}")

            seed_res = run_psql(file_path=SEED_FILE)
            if seed_res.returncode != 0:
                raise RuntimeError(f"Seed failed:\n{seed_res.stderr}")
        except Exception:
            cls.tearDownClass()
            raise

    @classmethod
    def tearDownClass(cls) -> None:
        if hasattr(cls, "pgdata") and cls.pgdata.exists():
            subprocess.run(
                [str(PG_BIN / "pg_ctl.exe"), "-D", str(cls.pgdata), "-m", "immediate", "stop"],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        if hasattr(cls, "temp_dir"):
            cls.temp_dir.cleanup()

    def test_01_supabase_migration_parity_and_seed_counts(self) -> None:
        db_migs = sorted(MIGRATIONS_DIR.glob("0*.sql"))
        sb_migs = sorted(SUPABASE_MIGRATIONS_DIR.glob("202612130*.sql"))
        self.assertEqual(len(db_migs), 17)
        self.assertEqual(len(sb_migs), 17)
        for dm, sm in zip(db_migs, sb_migs, strict=True):
            self.assertEqual(
                hashlib.sha256(dm.read_bytes()).hexdigest(),
                hashlib.sha256(sm.read_bytes()).hexdigest(),
                f"Hash drift between {dm.name} and {sm.name}",
            )

        # Idempotent re-run of seed
        res_repeat = run_psql(file_path=SEED_FILE)
        self.assertEqual(res_repeat.returncode, 0, res_repeat.stderr)

        counts_sql = """
        SELECT json_build_object(
          'consent_templates', (SELECT count(*) FROM public.consent_templates),
          'insurers', (SELECT count(*) FROM public.insurers),
          'products', (SELECT count(*) FROM public.insurance_products),
          'rules', (SELECT count(*) FROM public.eligibility_rules),
          'advisors', (SELECT count(*) FROM public.advisors),
          'verified_advisors', (SELECT count(*) FROM public.advisors WHERE verification_stage = 'verified'),
          'pending_advisors', (SELECT count(*) FROM public.advisors WHERE verification_stage = 'pending_admin_review'),
          'slots', (SELECT count(*) FROM public.advisor_availability_slots),
          'customers', (SELECT count(*) FROM public.customer_profiles),
          'models', (SELECT count(*) FROM public.model_registry_entries),
          'models_not_deployed', (SELECT count(*) FROM public.model_registry_entries WHERE status = 'not_deployed')
        );
        """
        r = run_psql(counts_sql)
        self.assertEqual(r.returncode, 0, r.stderr)
        counts = json.loads(r.stdout.strip())
        self.assertEqual(counts["consent_templates"], 8)
        self.assertEqual(counts["insurers"], 10)
        self.assertEqual(counts["products"], 14)
        self.assertEqual(counts["rules"], 3)
        self.assertEqual(counts["advisors"], 15)
        self.assertEqual(counts["verified_advisors"], 13)
        self.assertEqual(counts["pending_advisors"], 2)
        self.assertEqual(counts["slots"], 35)
        self.assertEqual(counts["customers"], 200)
        self.assertEqual(counts["models"], 6)
        self.assertEqual(counts["models_not_deployed"], 6)
        lic_res = run_psql(
            "SELECT license_name FROM public.model_registry_entries WHERE model_id = 'impira/layoutlm-document-qa';"
        )
        self.assertEqual(lic_res.stdout.strip(), "MIT")
        anon_cfg = run_psql(
            "BEGIN; SET LOCAL ROLE anon; SELECT voice_calling_locked FROM public.global_platform_config WHERE config_key = 'default'; COMMIT;"
        )
        self.assertEqual(anon_cfg.returncode, 0, anon_cfg.stderr)
        self.assertEqual(anon_cfg.stdout.strip().splitlines()[0], "t")

    def test_02_rls_enabled_and_forced_on_every_table(self) -> None:
        r = run_psql(file_path=RLS_CHECK_SQL, tuples_only=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        rows = [line.split("|") for line in r.stdout.strip().splitlines() if line.strip()]
        self.assertGreaterEqual(len(rows), 50)
        for table_name, rls_on, force_rls, policy_count in rows:
            self.assertEqual(rls_on, "t", f"RLS disabled on {table_name}")
            self.assertEqual(force_rls, "t", f"FORCE RLS disabled on {table_name}")
            self.assertGreater(int(policy_count), 0, f"No policies on {table_name}")

    def test_03_auth_provisioning_anti_escalation_and_anti_lockout(self) -> None:
        # 1. Signup ignores forged role='admin' in raw_user_meta_data and provisions customer only
        signup_sql = """
        INSERT INTO auth.users (id, email, raw_user_meta_data)
        VALUES (
          '11111111-1111-4111-8111-111111111111'::uuid,
          'forged-signup@example.com',
          '{"role": "admin", "full_name": "Evil Tester", "preferred_locale": "hi"}'::jsonb
        )
        ON CONFLICT (id) DO NOTHING;

        SELECT role::text FROM public.user_roles
        WHERE user_id = '11111111-1111-4111-8111-111111111111'::uuid;
        """
        r = run_psql(signup_sql)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(r.stdout.strip().splitlines()[-1], "customer")

        # 2. Custom access token hook emits server-owned navisure_role = customer
        hook_res = run_psql(
            "SELECT public.custom_access_token_hook('{\"user_id\":\"11111111-1111-4111-8111-111111111111\",\"claims\":{}}'::jsonb)->'claims'->'app_metadata'->>'navisure_role';"
        )
        self.assertEqual(hook_res.returncode, 0, hook_res.stderr)
        self.assertEqual(hook_res.stdout.strip(), "customer")

        # 3. Authenticated customer CANNOT self-insert admin into public.user_roles
        esc_sql = f"""
        BEGIN;
        {as_jwt_session('11111111-1111-4111-8111-111111111111')}
        INSERT INTO public.user_roles (user_id, role) VALUES ('11111111-1111-4111-8111-111111111111'::uuid, 'admin');
        COMMIT;
        """
        esc_res = run_psql(esc_sql)
        self.assertNotEqual(esc_res.returncode, 0)
        self.assertIn("row-level security policy", esc_res.stderr)

        # 4. Authenticated user CANNOT mutate own account_status
        acct_sql = f"""
        BEGIN;
        {as_jwt_session('11111111-1111-4111-8111-111111111111')}
        UPDATE public.users SET account_status = 'pending_verification' WHERE id = '11111111-1111-4111-8111-111111111111'::uuid;
        COMMIT;
        """
        acct_res = run_psql(acct_sql)
        self.assertNotEqual(acct_res.returncode, 0)
        self.assertIn("Privilege boundary violation", acct_res.stderr)

        # 5. Anti-Self-Lockout Guard blocks demoting the last remaining active admin
        lockout_sql = """
        UPDATE public.user_roles
        SET is_active = false
        WHERE user_id = md5('navisure:syn-admin-01')::uuid AND role = 'admin';
        """
        lockout_res = run_psql(lockout_sql)
        self.assertNotEqual(lockout_res.returncode, 0)
        self.assertIn("Anti-Self-Lockout Guard", lockout_res.stderr)

    def test_04_financial_and_catalog_domain_invariants(self) -> None:
        # 1. Unknown != 0 enforcement
        bad_unknown = run_psql(
            """
            UPDATE public.customer_profiles
            SET annual_income_status = 'unknown', annual_income_inr = 0
            WHERE profile_code = 'syn-profile-001';
            """
        )
        self.assertNotEqual(bad_unknown.returncode, 0)

        # 2. Real estate cannot be marked liquid / cover-offset
        bad_asset = run_psql(
            """
            INSERT INTO public.customer_assets (user_id, category, amount_inr, field_status, is_liquid, eligible_for_cover_offset)
            VALUES (md5('navisure:syn-profile-001')::uuid, 'real_estate', 5000000, 'known', true, true);
            """
        )
        self.assertNotEqual(bad_asset.returncode, 0)

        # 3. FutureShield hypothetical flag cannot be set false
        bad_fs = run_psql(
            """
            INSERT INTO public.futureshield_scenario_runs (
              scenario_code, user_id, income_shock_percent, expense_increase_percent,
              tenure_years, proposed_cover_inr, baseline_shortfall_inr, stressed_shortfall_inr,
              monthly_surplus_before_inr, monthly_surplus_after_inr, premium_affordability_flag,
              is_hypothetical_sensitivity_only, engine_version
            )
            VALUES (
              'bad-fs-01', md5('navisure:syn-profile-001')::uuid, 20, 10, 20, 10000000,
              0, 100000, 40000, 25000, 'strained_in_scenario', false, '0.1.0'
            );
            """
        )
        self.assertNotEqual(bad_fs.returncode, 0)

        # 4. Product with unknown_not_verified CANNOT be published (atomic transaction leaves no draft residue)
        bad_pub = run_psql(
            """
            BEGIN;
            WITH p AS (
              INSERT INTO public.insurance_products (product_code, insurer_id, product_name, category, publication_state)
              SELECT 'syn-prod-unverified', id, 'Unverified Plan', 'pure_term', 'draft'
              FROM public.insurers WHERE insurer_code = 'syn-insurer-a'
              RETURNING id
            )
            INSERT INTO public.product_versions (
              product_id, product_version, min_entry_age, max_entry_age, min_sum_assured_inr, max_sum_assured_inr,
              min_tenure_years, max_tenure_years, provenance_tier, publisher, source_url, document_title, checksum, review_status
            )
            SELECT id, '0.1', 18, 60, 1000000, 10000000, 10, 30, 'unknown_not_verified', 'Draft', 'urn:draft', 'Draft', 'hash1234', 'requires_human_review'
            FROM p;
            UPDATE public.insurance_products SET publication_state = 'published_demo' WHERE product_code = 'syn-prod-unverified';
            COMMIT;
            """
        )
        self.assertNotEqual(bad_pub.returncode, 0)
        self.assertIn("unknown_not_verified", bad_pub.stderr)

        # 5. Eligibility rules: inverted age & ml_bypass_allowed=true rejected
        bad_rule = run_psql(
            """
            INSERT INTO public.eligibility_rules (rule_code, name, field_key, operator, threshold_summary, min_entry_age, max_entry_age, hard_filter_priority, ml_bypass_allowed, version)
            VALUES ('bad-rule', 'Bad', 'age_years', 'between', 'bad', 65, 30, 9, false, '1');
            """
        )
        self.assertNotEqual(bad_rule.returncode, 0)

    def test_05_transactional_concurrent_booking_and_advisor_verification_guard(self) -> None:
        # 1. Overlapping slot rejected by GIST exclusion constraint
        overlap_res = run_psql(
            """
            INSERT INTO public.advisor_availability_slots (slot_code, advisor_id, starts_at, ends_at)
            SELECT 'slot-overlap-err', id, '2026-12-20T04:15:00Z'::timestamptz, '2026-12-20T05:00:00Z'::timestamptz
            FROM public.advisors WHERE advisor_code = 'syn-adv-01';
            """
        )
        self.assertNotEqual(overlap_res.returncode, 0)
        self.assertIn("excl_no_overlapping_advisor_slots", overlap_res.stderr)

        # 2. Pending advisor syn-adv-14 CANNOT accept bookings
        unverified_res = run_psql(
            """
            WITH sl AS (
              INSERT INTO public.advisor_availability_slots (slot_code, advisor_id, starts_at, ends_at)
              SELECT 'slot-pending-adv', id, '2026-12-28T06:00:00Z'::timestamptz, '2026-12-28T06:45:00Z'::timestamptz
              FROM public.advisors WHERE advisor_code = 'syn-adv-14'
              RETURNING id, advisor_id
            )
            SELECT public.book_advisor_slot(md5('navisure:syn-profile-001')::uuid, advisor_id, id) FROM sl;
            """
        )
        self.assertNotEqual(unverified_res.returncode, 0)
        self.assertIn("not verified", unverified_res.stderr)

        # 3. Concurrency race: 5 parallel threads try booking slot-syn-001 simultaneously -> ONLY 1 wins!
        ids_res = run_psql(
            "SELECT a.id || '|' || s.id FROM public.advisor_availability_slots s JOIN public.advisors a ON a.id = s.advisor_id WHERE s.slot_code = 'slot-syn-001';"
        )
        adv_id, slot_id = ids_res.stdout.strip().split("|")
        results: list[int] = []
        lock = threading.Lock()

        def try_book(idx: int) -> None:
            cust_code = f"syn-profile-{idx + 2:03d}"
            r = run_psql(
                f"SELECT public.book_advisor_slot(md5('navisure:{cust_code}')::uuid, '{adv_id}'::uuid, '{slot_id}'::uuid);"
            )
            with lock:
                results.append(r.returncode)

        threads = [threading.Thread(target=try_book, args=(i,)) for i in range(5)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        self.assertEqual(results.count(0), 1, f"Expected exactly 1 booking win, got {results}")
        self.assertEqual(sum(1 for rc in results if rc != 0), 4)

    def test_06_rls_isolation_consent_redaction_and_worm_audit(self) -> None:
        # Prepare a consented booking + PolicyLens document + AI conversation for syn-profile-001
        prep = run_psql(
            """
            WITH sl AS (
              SELECT s.id AS slot_id, s.advisor_id FROM public.advisor_availability_slots s WHERE s.slot_code = 'slot-syn-002'
            )
            INSERT INTO public.appointments (
              appointment_code, customer_user_id, advisor_id, slot_id, starts_at, ends_at,
              share_financial_gap_summary, share_horizon_and_dependents, share_shortlisted_plans,
              shared_gap_snapshot_text, shared_horizon_snapshot_text, shortlisted_product_ids
            )
            SELECT
              'appt-rls-test', md5('navisure:syn-profile-001')::uuid, advisor_id, slot_id,
              '2026-12-20T05:30:00Z'::timestamptz, '2026-12-20T06:15:00Z'::timestamptz,
              true, false, false, 'Gap: INR 1.84 Cr', 'Horizon: 28 yrs (should be redacted)', ARRAY['syn-prod-01']
            FROM sl
            ON CONFLICT (appointment_code) DO NOTHING;

            INSERT INTO public.customer_consents (user_id, purpose, template_version, granted, source_surface)
            VALUES (md5('navisure:syn-profile-001')::uuid, 'policy_document_intelligence', '1.0.0-draft', true, 'rls_test')
            ON CONFLICT (user_id, purpose) DO UPDATE SET granted = true;

            INSERT INTO public.policy_documents (
              document_code, owner_user_id, file_name, mime_type, file_size_bytes,
              checksum, publisher, source_url, document_version, parser_version
            )
            VALUES (
              'doc-aarav-private', md5('navisure:syn-profile-001')::uuid, 'aarav-secret-policy.pdf',
              'application/pdf', 204800, 'sha-private-001', 'Customer Upload', 'storage://policy-documents/aarav.pdf',
              '1.0', 'pymupdf-test'
            )
            ON CONFLICT (document_code) DO NOTHING;

            INSERT INTO public.ai_conversations (owner_user_id, persona, title)
            VALUES (md5('navisure:syn-profile-001')::uuid, 'unified_advisor', 'Private Financial Questions');
            """
        )
        self.assertEqual(prep.returncode, 0, prep.stderr)

        # 1. Anon user sees published demo products & verified advisors, and is denied private tables at both grant & RLS layers
        anon_check = run_psql(
            f"""
            BEGIN;
            {as_jwt_session(None, 'anon')}
            SELECT json_build_object(
              'pub_products', (SELECT count(*) FROM public.insurance_products),
              'verified_advisors', (SELECT count(*) FROM public.advisors)
            );
            COMMIT;
            """
        )
        self.assertEqual(anon_check.returncode, 0, anon_check.stderr)
        anon_counts = json.loads(anon_check.stdout.strip())
        self.assertEqual(anon_counts["pub_products"], 14)
        self.assertEqual(anon_counts["verified_advisors"], 13)

        for priv_table in ("users", "financial_calculation_runs", "audit_logs"):
            denied = run_psql(
                f"""
                BEGIN;
                {as_jwt_session(None, 'anon')}
                SELECT count(*) FROM public.{priv_table};
                COMMIT;
                """
            )
            self.assertNotEqual(denied.returncode, 0)
            self.assertIn("permission denied", denied.stderr)

        # 2. Customer 2 CANNOT read Customer 1 financial calculations, PolicyLens docs, or AI chats
        c2_id = run_psql("SELECT md5('navisure:syn-profile-002')::uuid;").stdout.strip()
        c2_check = run_psql(
            f"""
            BEGIN;
            {as_jwt_session(c2_id)}
            SELECT json_build_object(
              'cust1_profiles', (SELECT count(*) FROM public.customer_profiles WHERE profile_code = 'syn-profile-001'),
              'calc_runs', (SELECT count(*) FROM public.financial_calculation_runs),
              'policy_docs', (SELECT count(*) FROM public.policy_documents),
              'ai_convs', (SELECT count(*) FROM public.ai_conversations),
              'scrubbed_admin_view', (SELECT count(*) FROM public.admin_customer_scrubbed_summaries)
            );
            COMMIT;
            """
        )
        self.assertEqual(c2_check.returncode, 0, c2_check.stderr)
        c2_counts = json.loads(c2_check.stdout.strip())
        self.assertEqual(sum(c2_counts.values()), 0)

        # 3. Assigned verified Advisor sees ONLY consented brief fields & 0 private Customer discovery/PolicyLens/AI
        adv2_uid = run_psql(
            "SELECT a.user_id || '|' || a.id FROM public.appointments ap JOIN public.advisors a ON a.id = ap.advisor_id WHERE ap.appointment_code = 'appt-rls-test';"
        ).stdout.strip().split("|")[0]
        adv_check = run_psql(
            f"""
            BEGIN;
            {as_jwt_session(adv2_uid)}
            SELECT json_build_object(
              'brief_gap', (SELECT shared_financial_gap_summary FROM public.advisor_consented_customer_briefs WHERE appointment_code = 'appt-rls-test'),
              'brief_horizon', (SELECT shared_horizon_and_dependents FROM public.advisor_consented_customer_briefs WHERE appointment_code = 'appt-rls-test'),
              'cust_profiles', (SELECT count(*) FROM public.customer_profiles),
              'policy_docs', (SELECT count(*) FROM public.policy_documents),
              'ai_convs', (SELECT count(*) FROM public.ai_conversations)
            );
            COMMIT;
            """
        )
        self.assertEqual(adv_check.returncode, 0, adv_check.stderr)
        adv_data = json.loads(adv_check.stdout.strip())
        self.assertEqual(adv_data["brief_gap"], "Gap: INR 1.84 Cr")
        self.assertIsNone(adv_data["brief_horizon"])
        self.assertEqual(adv_data["cust_profiles"], 0)
        self.assertEqual(adv_data["policy_docs"], 0)
        self.assertEqual(adv_data["ai_convs"], 0)

        # 4. Customer revokes financial_analysis consent -> Advisor brief redacts financial gap immediately!
        c1_id = run_psql("SELECT md5('navisure:syn-profile-001')::uuid;").stdout.strip()
        revoke_res = run_psql(
            f"""
            BEGIN;
            {as_jwt_session(c1_id)}
            UPDATE public.customer_consents SET granted = false WHERE purpose = 'financial_analysis';
            COMMIT;
            """
        )
        self.assertEqual(revoke_res.returncode, 0, revoke_res.stderr)

        adv_after_revoke = run_psql(
            f"""
            BEGIN;
            {as_jwt_session(adv2_uid)}
            SELECT COALESCE((SELECT shared_financial_gap_summary FROM public.advisor_consented_customer_briefs WHERE appointment_code = 'appt-rls-test'), 'REDACTED');
            COMMIT;
            """
        )
        self.assertEqual(adv_after_revoke.stdout.strip(), "REDACTED")

        # 5. Ops can toggle checklist_reviewed + read 200 scrubbed summaries, BLOCKED from advisor verification_stage
        ops_id = run_psql("SELECT md5('navisure:syn-ops-01')::uuid;").stdout.strip()
        ops_ok = run_psql(
            f"""
            BEGIN;
            {as_jwt_session(ops_id)}
            UPDATE public.advisors SET checklist_reviewed = true WHERE advisor_code = 'syn-adv-14';
            SELECT count(*) FROM public.admin_customer_scrubbed_summaries;
            COMMIT;
            """
        )
        self.assertEqual(ops_ok.returncode, 0, ops_ok.stderr)
        self.assertEqual(ops_ok.stdout.strip().splitlines()[-1], "200")

        ops_blocked = run_psql(
            f"""
            BEGIN;
            {as_jwt_session(ops_id)}
            UPDATE public.advisors SET verification_stage = 'verified' WHERE advisor_code = 'syn-adv-14';
            COMMIT;
            """
        )
        self.assertNotEqual(ops_blocked.returncode, 0)

        # 6. Admin cannot silently alter customer consent, and CANNOT delete/update audit_logs (WORM)
        admin_id = run_psql("SELECT md5('navisure:syn-admin-01')::uuid;").stdout.strip()
        admin_consent_blocked = run_psql(
            f"""
            BEGIN;
            {as_jwt_session(admin_id)}
            UPDATE public.customer_consents SET granted = true WHERE user_id = '{c1_id}'::uuid AND purpose = 'financial_analysis';
            COMMIT;
            """
        )
        self.assertEqual(admin_consent_blocked.returncode, 0)  # 0 rows matched under RLS!
        c1_still_false = run_psql(
            f"SELECT granted FROM public.customer_consents WHERE user_id = '{c1_id}'::uuid AND purpose = 'financial_analysis';"
        )
        self.assertEqual(c1_still_false.stdout.strip(), "f")

        worm_delete = run_psql("DELETE FROM public.audit_logs;")
        self.assertNotEqual(worm_delete.returncode, 0)
        self.assertIn("WORM", worm_delete.stderr)

    def test_07_backup_restore_and_clean_rollback(self) -> None:
        dump_file = Path(self.temp_dir.name) / "navisure_backup.dump"
        dump_res = subprocess.run(
            [
                str(PG_BIN / "pg_dump.exe"),
                "-h",
                "127.0.0.1",
                "-p",
                str(TEST_PORT),
                "-U",
                "pgadmin",
                "-Fc",
                "-f",
                str(dump_file),
                "navisure_test",
            ],
            capture_output=True,
            text=True,
        )
        self.assertEqual(dump_res.returncode, 0, dump_res.stderr)

        subprocess.run(
            [
                str(PG_BIN / "createdb.exe"),
                "-h",
                "127.0.0.1",
                "-p",
                str(TEST_PORT),
                "-U",
                "pgadmin",
                "navisure_restored",
            ],
            check=True,
            capture_output=True,
        )
        restore_res = subprocess.run(
            [
                str(PG_BIN / "pg_restore.exe"),
                "-h",
                "127.0.0.1",
                "-p",
                str(TEST_PORT),
                "-U",
                "pgadmin",
                "-d",
                "navisure_restored",
                "--no-owner",
                str(dump_file),
            ],
            capture_output=True,
            text=True,
        )
        self.assertEqual(restore_res.returncode, 0, restore_res.stderr)
        restored_counts = run_psql(
            "SELECT (SELECT count(*) FROM public.insurance_products) || '|' || (SELECT count(*) FROM public.customer_profiles);",
            dbname="navisure_restored",
        )
        self.assertEqual(restored_counts.stdout.strip(), "14|200")

        # Execute rollback down_all.sql -> 0 tables left -> re-apply migrations cleanly
        down_res = run_psql(file_path=ROLLBACK_FILE, dbname="navisure_restored")
        self.assertEqual(down_res.returncode, 0, down_res.stderr)
        leftover = run_psql(
            "SELECT count(*) FROM pg_tables WHERE schemaname = 'public';",
            dbname="navisure_restored",
        )
        self.assertEqual(leftover.stdout.strip(), "0")

        for mig in sorted(MIGRATIONS_DIR.glob("0*.sql")):
            up_res = run_psql(file_path=mig, dbname="navisure_restored")
            self.assertEqual(up_res.returncode, 0, f"Re-migrate failed on {mig.name}: {up_res.stderr}")

    def test_09_migration_0014_real_insurance_evidence_rls_and_rollback(self) -> None:
        uid_ops = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1"
        uid_adm = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1"
        uid_cust = "cccccccc-cccc-4ccc-8ccc-ccccccccccc1"

        setup_users = f"""
        INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
          ('{uid_ops}'::uuid, 'ops.mig14@navisure.test', '{{"full_name":"Ops M14"}}'::jsonb),
          ('{uid_adm}'::uuid, 'adm.mig14@navisure.test', '{{"full_name":"Adm M14"}}'::jsonb),
          ('{uid_cust}'::uuid, 'cust.mig14@navisure.test', '{{"full_name":"Cust M14"}}'::jsonb)
        ON CONFLICT (id) DO NOTHING;
        INSERT INTO public.user_roles (user_id, role) VALUES
          ('{uid_ops}'::uuid, 'ops'::public.app_role),
          ('{uid_adm}'::uuid, 'admin'::public.app_role)
        ON CONFLICT (user_id, role) DO NOTHING;
        """
        r_u = run_psql(setup_users)
        self.assertEqual(r_u.returncode, 0, r_u.stderr)

        seed_0014 = """
        INSERT INTO public.insurers (
          insurer_code, display_name, legal_name, brand_name, short_code, category,
          irdai_reg_number, regulatory_ref, readiness_state, freshness_note, website_url,
          customer_service_summary, is_synthetic_fixture, data_origin
        ) VALUES (
          'hdfc-life-m14', 'HDFC Life Insurance Co. Ltd.', 'HDFC Life Insurance Company Limited',
          'HDFC Life', 'HDFCL', 'official_indian_insurer', '101', 'IRDAI Reg. No. 101',
          'verified_live', 'Verified against official public insurer source',
          'https://www.hdfclife.com', '1800-266-9777', false, 'live_verified'
        ) RETURNING id;
        """
        ins_res = run_psql(seed_0014)
        self.assertEqual(ins_res.returncode, 0, ins_res.stderr)
        ins_id = ins_res.stdout.strip()

        prod_res = run_psql(
            f"""
            INSERT INTO public.insurance_products (
              product_code, insurer_id, product_name, category, publication_state, is_synthetic_fixture, data_origin
            ) VALUES (
              'hdfc-c2p-m14', '{ins_id}'::uuid, 'HDFC Life Click 2 Protect Super', 'pure_term', 'draft', false, 'live_verified'
            ) RETURNING id;
            """
        )
        self.assertEqual(prod_res.returncode, 0, prod_res.stderr)
        prod_id = prod_res.stdout.strip()

        ver_res = run_psql(
            f"""
            INSERT INTO public.product_versions (
              product_id, product_version, uin, product_type, plan_variant,
              brochure_url, min_entry_age, max_entry_age, max_maturity_age,
              min_sum_assured_inr, max_sum_assured_inr, min_tenure_years, max_tenure_years,
              death_benefit_summary, riders_available, provenance_tier, publisher, source_url,
              document_title, checksum, review_status, is_current
            ) VALUES (
              '{prod_id}'::uuid, 'v-2026-m14', '101N145V08', 'Non-Linked Non-Participating Pure Risk',
              'Life Option', 'https://www.hdfclife.com/brochure.pdf', 18, 65, 85,
              5000000, 200000000, 5, 40, 'Sum Assured on Death per selected option',
              '[{{"name":"Accidental Death Benefit"}}]'::jsonb, 'officially_verified',
              'HDFC Life', 'https://www.hdfclife.com/term-insurance-plans/click-2-protect-super',
              'Click 2 Protect Super Brochure', 'sha256-m14-test', 'verified', true
            ) RETURNING id;
            """
        )
        self.assertEqual(ver_res.returncode, 0, ver_res.stderr)
        ver_id = ver_res.stdout.strip()

        # Ops may insert staged pending_review evidence, but MUST NOT set verification_status='verified'
        ops_insert_ok = run_psql(
            f"""
            BEGIN;
            {as_jwt_session(uid_ops)}
            INSERT INTO public.product_extraction_evidence (
              product_version_id, field_key, extracted_value_text, source_url,
              document_name, page_number, supporting_text, extraction_method, confidence
            ) VALUES (
              '{ver_id}'::uuid, 'uin', '101N145V08',
              'https://www.hdfclife.com/brochure.pdf', 'brochure.pdf', 1,
              'UIN: 101N145V08', 'pymupdf_text', 0.990
            );
            COMMIT;
            """
        )
        self.assertEqual(ops_insert_ok.returncode, 0, ops_insert_ok.stderr)

        ops_verify_blocked = run_psql(
            f"""
            BEGIN;
            {as_jwt_session(uid_ops)}
            INSERT INTO public.product_extraction_evidence (
              product_version_id, field_key, extracted_value_text, source_url,
              document_name, page_number, supporting_text, extraction_method, verification_status
            ) VALUES (
              '{ver_id}'::uuid, 'min_entry_age', '18',
              'https://www.hdfclife.com/brochure.pdf', 'brochure.pdf', 2,
              'Min entry age 18 years', 'pymupdf_text', 'verified'
            );
            COMMIT;
            """
        )
        self.assertNotEqual(ops_verify_blocked.returncode, 0)

        # Customer must see 0 unverified / draft evidence rows
        cust_before = run_psql(
            f"BEGIN; {as_jwt_session(uid_cust)} SELECT count(*) FROM public.product_extraction_evidence WHERE product_version_id = '{ver_id}'::uuid; COMMIT;"
        )
        self.assertEqual(cust_before.stdout.strip(), "0")

        # Admin verifies evidence and publishes product_live -> Customer sees verified evidence
        adm_pub = run_psql(
            f"""
            BEGIN;
            {as_jwt_session(uid_adm)}
            UPDATE public.product_extraction_evidence SET verification_status = 'verified' WHERE product_version_id = '{ver_id}'::uuid;
            UPDATE public.insurance_products SET publication_state = 'published_live' WHERE id = '{prod_id}'::uuid;
            COMMIT;
            """
        )
        self.assertEqual(adm_pub.returncode, 0, adm_pub.stderr)

        cust_after = run_psql(
            f"BEGIN; {as_jwt_session(uid_cust)} SELECT count(*) FROM public.product_extraction_evidence WHERE product_version_id = '{ver_id}'::uuid; COMMIT;"
        )
        self.assertEqual(cust_after.stdout.strip(), "1")

        # Test clean isolated 0014 rollback + re-apply without dropping seed data on navisure_test
        rb_path = ROOT / "database" / "rollbacks" / "0014_rollback_real_insurance_ecosystem.sql"
        rb_res = run_psql(file_path=rb_path)
        self.assertEqual(rb_res.returncode, 0, rb_res.stderr)
        rem_tbl = run_psql(
            "SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tablename = 'product_extraction_evidence';"
        )
        self.assertEqual(rem_tbl.stdout.strip(), "0")
        re_up = run_psql(file_path=MIGRATIONS_DIR / "0014_real_insurance_ecosystem_and_evidence.sql")
        self.assertEqual(re_up.returncode, 0, re_up.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
