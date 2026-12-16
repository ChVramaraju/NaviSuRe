-- NaviSuRe Deterministic Synthetic Demonstration Fixtures (Phase 1 Seed)
-- Strictly matches SYNTHETIC_DATASET_COUNTS:
--   * 8 canonical consent_templates (D2 Option A)
--   * 10 insurers (5 India readiness slots pending Stage 4 + 5 Synthetic Demo Insurers A-E)
--   * 14 fictional insurance products + current product_versions (pure_term, TROP, whole_life, savings_hybrid)
--   * 3 deterministic eligibility hard rules (ml_bypass_allowed = false)
--   * 15 synthetic advisors (13 verified, 2 pending_admin_review) + 35 open non-overlapping IST slots
--   * 200 PII-scrubbed synthetic customer profiles (syn-profile-001..200) + Aarav detailed F4/F3/PolicyLens demo
--   * 6 mandatory Hugging Face models (all strictly not_deployed)
--   * 2 operator accounts (syn-admin-01 admin, syn-ops-01 ops) + global_platform_config + 2 seed audit logs
-- NEVER represents synthetic fixtures as live production data or real market partnerships.

BEGIN;

-- 1. Canonical 8 ConsentPurpose definitions
INSERT INTO public.consent_templates (purpose, version, required_explicit_grant, capability_locked, capability_lock_reason, dpdp_summary)
VALUES
  ('financial_analysis', '1.0.0-draft', true, false, NULL, 'Allows deterministic Python HLV, Needs Approach, gap & FutureShield sensitivity calculations on your profile.'),
  ('ai_advisory', '1.1.0-draft', true, false, NULL, 'Allows Unified AI Supervisor, NaviSuRe AI discovery explanations, and grounded Q&A without altering calculations.'),
  ('insurance_suitability_matching', '1.0.0-draft', true, false, NULL, 'Allows customer-profile evaluation against documented eligibility & suitability criteria before ranking (D2 Option A).'),
  ('policy_document_intelligence', '1.0.0-draft', true, false, NULL, 'Allows PolicyLens uploaded PDF/DOCX extraction, clause citation, and claim verification (D2 Option A).'),
  ('voice_calling', '1.0.0-draft', true, true, 'Voice AI telephony provider, consent playback, and applicable Indian requirements are not connected yet.', 'Explicit consent & verified telephony gate for AI voice sessions.'),
  ('email_notifications', '1.0.0-draft', true, false, NULL, 'Optional email updates for snapshots, appointment reminders, and consultation notes.'),
  ('sms_notifications', '1.0.0-draft', true, false, NULL, 'Optional SMS fallback alerts pending DLT template verification.'),
  ('whatsapp_notifications', '1.0.0-draft', true, true, 'WhatsApp notifications remain disabled until provider capability, approved templates, and compliance are verified.', 'Explicit opt-in & Meta/BSP template gate.')
ON CONFLICT (purpose) DO UPDATE
  SET version = EXCLUDED.version,
      capability_locked = EXCLUDED.capability_locked,
      capability_lock_reason = EXCLUDED.capability_lock_reason,
      dpdp_summary = EXCLUDED.dpdp_summary;

-- 2. Provision Synthetic Admin (syn-admin-01), Ops (syn-ops-01), 200 Customer Profiles (syn-profile-001..200), 15 Advisors (syn-adv-01..15)
INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES
  (md5('navisure:syn-admin-01')::uuid, 'admin-preview@synthetic-demo.navisure.local', '{"full_name":"Platform Admin (Synthetic Preview)","role":"hacker_attempt_ignored"}'::jsonb),
  (md5('navisure:syn-ops-01')::uuid, 'ops-preview@synthetic-demo.navisure.local', '{"full_name":"Operations Triage Reviewer (Synthetic Preview)"}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- Generate 200 synthetic customer auth users -> auto-provisioned via trigger, then enriched cleanly
INSERT INTO auth.users (id, email, raw_user_meta_data)
SELECT
  md5('navisure:syn-profile-' || lpad(gs::text, 3, '0'))::uuid,
  'syn-profile-' || lpad(gs::text, 3, '0') || '@synthetic-demo.navisure.local',
  jsonb_build_object(
    'full_name',
    CASE WHEN gs = 1 THEN 'Aarav Sharma (Synthetic Demo)' ELSE 'Synthetic Customer #' || lpad(gs::text, 3, '0') END,
    'preferred_locale',
    (ARRAY['en','hi','te','ta','kn','ml','bn','mr','gu'])[1 + ((gs - 1) % 9)]
  )
FROM generate_series(1, 200) AS gs
ON CONFLICT (id) DO NOTHING;

-- Generate 15 synthetic advisor auth users
INSERT INTO auth.users (id, email, raw_user_meta_data)
SELECT
  md5('navisure:syn-adv-' || lpad(gs::text, 2, '0'))::uuid,
  'syn-adv-' || lpad(gs::text, 2, '0') || '@synthetic-demo.navisure.local',
  jsonb_build_object('full_name', 'Synthetic Advisor ' || gs || ' (Demo)')
FROM generate_series(1, 15) AS gs
ON CONFLICT (id) DO NOTHING;

-- Tag synthetic metadata cleanly on public.users
UPDATE public.users
SET external_fixture_code = 'syn-admin-01', city_band = 'Bengaluru', is_synthetic_fixture = true, data_origin = 'synthetic_demo', platform_privacy_acknowledged = true
WHERE id = md5('navisure:syn-admin-01')::uuid;

UPDATE public.users
SET external_fixture_code = 'syn-ops-01', city_band = 'Mumbai', is_synthetic_fixture = true, data_origin = 'synthetic_demo', platform_privacy_acknowledged = true
WHERE id = md5('navisure:syn-ops-01')::uuid;

UPDATE public.users u
SET
  external_fixture_code = 'syn-profile-' || lpad(gs::text, 3, '0'),
  city_band = (ARRAY['Bengaluru','Mumbai','Hyderabad','Chennai','Pune','Ahmedabad','Kochi','Kolkata'])[1 + ((gs - 1) % 8)],
  retirement_age = 60,
  preferred_policy_duration_years = 30,
  is_synthetic_fixture = true,
  data_origin = 'synthetic_demo',
  platform_privacy_acknowledged = true,
  platform_acknowledged_at = now()
FROM generate_series(1, 200) AS gs
WHERE u.id = md5('navisure:syn-profile-' || lpad(gs::text, 3, '0'))::uuid;

UPDATE public.users u
SET
  external_fixture_code = 'syn-adv-' || lpad(gs::text, 2, '0'),
  city_band = (ARRAY['Bengaluru','Mumbai','Hyderabad','Chennai','Pune','Delhi NCR'])[1 + ((gs - 1) % 6)],
  is_synthetic_fixture = true,
  data_origin = 'synthetic_demo',
  platform_privacy_acknowledged = true
FROM generate_series(1, 15) AS gs
WHERE u.id = md5('navisure:syn-adv-' || lpad(gs::text, 2, '0'))::uuid;

-- Promote explicit synthetic admin, ops, and advisor roles cleanly via privileged migration context
INSERT INTO public.user_roles (user_id, role, is_active, assigned_reason)
VALUES
  (md5('navisure:syn-admin-01')::uuid, 'admin'::public.app_role, true, 'Seeded synthetic platform admin'),
  (md5('navisure:syn-ops-01')::uuid, 'ops'::public.app_role, true, 'Seeded synthetic ops reviewer')
ON CONFLICT (user_id, role) DO UPDATE SET is_active = true;

INSERT INTO public.user_roles (user_id, role, is_active, assigned_reason)
SELECT
  md5('navisure:syn-adv-' || lpad(gs::text, 2, '0'))::uuid,
  'advisor'::public.app_role,
  true,
  'Seeded synthetic advisor practice role'
FROM generate_series(1, 15) AS gs
ON CONFLICT (user_id, role) DO UPDATE SET is_active = true;

-- 3. Seed 200 Synthetic Customer Profiles & Consents
INSERT INTO public.customer_profiles (
  user_id, profile_code, age_years, occupation, employment_status,
  marital_status, financially_supports_dependents, financial_support_level, tobacco_use,
  annual_income_inr, annual_income_status, monthly_expenses_inr, monthly_expenses_status,
  annual_premium_budget_inr, annual_premium_budget_status, completion_percent, customer_confirmed,
  is_synthetic_fixture, data_origin
)
SELECT
  md5('navisure:syn-profile-' || lpad(gs::text, 3, '0'))::uuid,
  'syn-profile-' || lpad(gs::text, 3, '0'),
  CASE WHEN gs = 1 THEN 32 ELSE 24 + (gs % 30) END,
  CASE WHEN gs = 1 THEN 'Product Engineer' ELSE 'Salaried Specialist' END,
  'salaried',
  CASE WHEN gs % 4 = 0 THEN 'single' ELSE 'married' END,
  gs % 5 <> 0,
  CASE WHEN gs % 5 = 0 THEN 'none' ELSE 'primary' END,
  false,
  CASE WHEN gs = 1 THEN 1800000 WHEN gs % 5 = 0 THEN NULL ELSE (900000 + gs * 10000) END,
  CASE WHEN gs = 1 THEN 'known'::public.onboarding_field_status WHEN gs % 5 = 0 THEN 'not_provided'::public.onboarding_field_status ELSE 'known'::public.onboarding_field_status END,
  CASE WHEN gs = 1 THEN 68000 WHEN gs % 5 = 0 THEN NULL ELSE 45000 END,
  CASE WHEN gs = 1 THEN 'known'::public.onboarding_field_status WHEN gs % 5 = 0 THEN 'not_provided'::public.onboarding_field_status ELSE 'known'::public.onboarding_field_status END,
  CASE WHEN gs = 1 THEN 36000 WHEN gs % 5 = 0 THEN NULL ELSE 24000 END,
  CASE WHEN gs = 1 THEN 'known'::public.onboarding_field_status WHEN gs % 5 = 0 THEN 'not_provided'::public.onboarding_field_status ELSE 'known'::public.onboarding_field_status END,
  CASE WHEN gs = 1 THEN 85 WHEN gs % 5 = 0 THEN 15 WHEN gs % 3 = 0 THEN 65 ELSE 100 END,
  (gs = 1 OR (gs % 5 <> 0 AND gs % 3 <> 0)),
  true,
  'synthetic_demo'
FROM generate_series(1, 200) AS gs
ON CONFLICT (user_id) DO NOTHING;

-- Seed consents for syn-profile-001 (D2 Option A: suitability & policy_document_intelligence default false until granted)
INSERT INTO public.customer_consents (user_id, purpose, template_version, granted, source_surface, granted_at)
VALUES
  (md5('navisure:syn-profile-001')::uuid, 'financial_analysis', '1.0.0-draft', true, 'seed_synthetic_baseline', now()),
  (md5('navisure:syn-profile-001')::uuid, 'ai_advisory', '1.1.0-draft', true, 'seed_synthetic_baseline', now()),
  (md5('navisure:syn-profile-001')::uuid, 'insurance_suitability_matching', '1.0.0-draft', false, 'seed_synthetic_baseline', NULL),
  (md5('navisure:syn-profile-001')::uuid, 'policy_document_intelligence', '1.0.0-draft', false, 'seed_synthetic_baseline', NULL),
  (md5('navisure:syn-profile-001')::uuid, 'voice_calling', '1.0.0-draft', false, 'seed_synthetic_baseline', NULL),
  (md5('navisure:syn-profile-001')::uuid, 'email_notifications', '1.0.0-draft', true, 'seed_synthetic_baseline', now()),
  (md5('navisure:syn-profile-001')::uuid, 'sms_notifications', '1.0.0-draft', false, 'seed_synthetic_baseline', NULL),
  (md5('navisure:syn-profile-001')::uuid, 'whatsapp_notifications', '1.0.0-draft', false, 'seed_synthetic_baseline', NULL)
ON CONFLICT (user_id, purpose) DO NOTHING;

-- Seed syn-profile-001 Detailed Discovery Snapshot, Calculation Run & FutureShield Scenario
INSERT INTO public.customer_dependents (user_id, relationship, age_years, financially_dependent, education_goal_inr, target_year)
VALUES
  (md5('navisure:syn-profile-001')::uuid, 'spouse', 30, true, NULL, NULL),
  (md5('navisure:syn-profile-001')::uuid, 'child', 4, true, 3500000, 2039);

INSERT INTO public.customer_assets (user_id, category, amount_inr, field_status, is_liquid, eligible_for_cover_offset)
VALUES
  (md5('navisure:syn-profile-001')::uuid, 'fd_debt', 900000, 'known', true, true),
  (md5('navisure:syn-profile-001')::uuid, 'real_estate', 6500000, 'known', false, false);

INSERT INTO public.customer_liabilities (user_id, category, outstanding_inr, outstanding_status, monthly_emi_inr, emi_status, remaining_months)
VALUES
  (md5('navisure:syn-profile-001')::uuid, 'home_loan', 4200000, 'known', 38500, 'known', 180);

INSERT INTO public.customer_existing_covers (user_id, policy_type, is_employer_cover, sum_assured_inr, sum_assured_status, annual_premium_inr, remaining_years, policy_status)
VALUES
  (md5('navisure:syn-profile-001')::uuid, 'term_life', false, 2000000, 'known', 14000, 22, 'active');

INSERT INTO public.customer_discovery_snapshots (id, user_id, snapshot_payload, missing_fields, completion_percent, data_origin)
VALUES (
  md5('navisure:syn-snap-001')::uuid,
  md5('navisure:syn-profile-001')::uuid,
  '{"profileCode":"syn-profile-001","note":"Synthetic Aarav snapshot"}'::jsonb,
  ARRAY['employerCoverPortabilityConfirmation'],
  85,
  'synthetic_demo'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.financial_calculation_runs (
  id, run_code, user_id, profile_snapshot_id, engine_version, computed_by,
  assumption_profile, hlv_recommended_cover_inr, needs_approach_cover_inr,
  net_required_cover_inr, protection_gap_inr, recommended_tenure_years,
  estimated_affordable_premium_inr, affordability_status, data_origin
)
VALUES (
  md5('navisure:syn-calc-001')::uuid,
  'syn-calc-001',
  md5('navisure:syn-profile-001')::uuid,
  md5('navisure:syn-snap-001')::uuid,
  'mock-baseline-0.1.0',
  'mock_deterministic_fixture',
  'baseline',
  21500000, 20400000, 20400000, 18400000, 28, 28500, 'within_budget', 'synthetic_demo'
)
ON CONFLICT (run_code) DO NOTHING;

INSERT INTO public.financial_calculation_breakdowns (
  run_id, income_replacement_inr, liabilities_to_clear_inr,
  education_and_long_term_goals_inr, eligible_liquid_assets_offset_inr, existing_life_cover_offset_inr
)
VALUES (
  md5('navisure:syn-calc-001')::uuid, 15600000, 4200000, 3500000, 900000, 2000000
)
ON CONFLICT (run_id) DO NOTHING;

-- 4. Seed 10 Insurers (5 India Readiness Slots + 5 Synthetic Demo Insurers A-E)
INSERT INTO public.insurers (insurer_code, display_name, short_code, category, regulatory_ref, readiness_state, maintenance_hold, freshness_note, is_synthetic_fixture, data_origin)
VALUES
  ('readiness-hdfc-life', 'HDFC Life Insurance', 'HDFC', 'india_readiness_slot', 'Stage 4 Authorized Feed Pending', 'pending_stage_4_partner_agreement', false, 'Awaiting Stage 4 insurer source verification.', true, 'synthetic_demo'),
  ('readiness-lic-india', 'Life Insurance Corporation of India (LIC)', 'LIC', 'india_readiness_slot', 'Stage 4 Authorized Feed Pending', 'pending_stage_4_partner_agreement', false, 'Awaiting Stage 4 insurer source verification.', true, 'synthetic_demo'),
  ('readiness-icici-pru', 'ICICI Prudential Life Insurance', 'ICICI', 'india_readiness_slot', 'Stage 4 Authorized Feed Pending', 'pending_stage_4_partner_agreement', false, 'Awaiting Stage 4 insurer source verification.', true, 'synthetic_demo'),
  ('readiness-sbi-life', 'SBI Life Insurance', 'SBI', 'india_readiness_slot', 'Stage 4 Authorized Feed Pending', 'pending_stage_4_partner_agreement', false, 'Awaiting Stage 4 insurer source verification.', true, 'synthetic_demo'),
  ('readiness-axis-max', 'Axis Max Life Insurance', 'AXIS', 'india_readiness_slot', 'Stage 4 Authorized Feed Pending', 'pending_stage_4_partner_agreement', false, 'Awaiting Stage 4 insurer source verification.', true, 'synthetic_demo'),
  ('syn-insurer-a', 'Synthetic Insurer A (Demo Only)', 'SYNA', 'synthetic_demo_insurer', 'SYNTHETIC-FIXTURE-01', 'synthetic_preview_active', false, 'Synthetic fixture powering demo catalog.', true, 'synthetic_demo'),
  ('syn-insurer-b', 'Synthetic Insurer B (Demo Only)', 'SYNB', 'synthetic_demo_insurer', 'SYNTHETIC-FIXTURE-02', 'synthetic_preview_active', false, 'Synthetic fixture powering demo catalog.', true, 'synthetic_demo'),
  ('syn-insurer-c', 'Synthetic Insurer C (Demo Only)', 'SYNC', 'synthetic_demo_insurer', 'SYNTHETIC-FIXTURE-03', 'synthetic_preview_active', false, 'Synthetic fixture powering demo catalog.', true, 'synthetic_demo'),
  ('syn-insurer-d', 'Synthetic Insurer D (Demo Only)', 'SYND', 'synthetic_demo_insurer', 'SYNTHETIC-FIXTURE-04', 'synthetic_preview_active', false, 'Synthetic fixture powering demo catalog.', true, 'synthetic_demo'),
  ('syn-insurer-e', 'Synthetic Insurer E (Demo Only)', 'SYNE', 'synthetic_demo_insurer', 'SYNTHETIC-FIXTURE-05', 'synthetic_preview_active', false, 'Synthetic fixture powering demo catalog.', true, 'synthetic_demo')
ON CONFLICT (insurer_code) DO NOTHING;

-- 5. Seed 14 Fictional Insurance Products + Current Provenance-Complete Versions
WITH prod_seed AS (
  SELECT
    gs,
    'syn-prod-' || lpad(gs::text, 2, '0') AS p_code,
    'syn-insurer-' || (ARRAY['a','b','c','d','e'])[1 + ((gs - 1) % 5)] AS i_code,
    (ARRAY['pure_term','term_return_of_premium','whole_life','savings_hybrid'])[1 + ((gs - 1) % 4)]::public.product_category AS cat,
    'NaviDemo Shield Plan ' || gs AS p_name
  FROM generate_series(1, 14) AS gs
)
INSERT INTO public.insurance_products (product_code, insurer_id, product_name, category, publication_state, is_synthetic_fixture, data_origin)
SELECT
  ps.p_code,
  ins.id,
  ps.p_name,
  ps.cat,
  'draft'::public.publication_state,
  true,
  'synthetic_demo'
FROM prod_seed ps
JOIN public.insurers ins ON ins.insurer_code = ps.i_code
ON CONFLICT (product_code) DO NOTHING;

WITH prod_seed AS (
  SELECT
    gs,
    'syn-prod-' || lpad(gs::text, 2, '0') AS p_code,
    'NaviDemo Shield Plan ' || gs AS p_name,
    18 + (gs % 4) AS min_age,
    60 + (gs % 6) AS max_age,
    1000000 * (1 + (gs % 5)) AS min_sa,
    50000000 AS max_sa,
    10 AS min_ten,
    30 + (gs % 3) * 5 AS max_ten,
    11500 + gs * 1450 AS prem
  FROM generate_series(1, 14) AS gs
)
INSERT INTO public.product_versions (
  product_id, product_version, min_entry_age, max_entry_age, min_sum_assured_inr, max_sum_assured_inr,
  min_tenure_years, max_tenure_years, indicative_annual_premium_inr, key_benefits, key_exclusions,
  limitations, provenance_tier, publisher, source_url, document_title, checksum, review_status, is_current
)
SELECT
  p.id,
  '2026.1-synthetic',
  ps.min_age, ps.max_age, ps.min_sa, ps.max_sa, ps.min_ten, ps.max_ten, ps.prem,
  ARRAY['Pure life death benefit clarity (Synthetic Demo)', 'Structured surrender & claim section provenance'],
  ARRAY['Standard disclosure misstatement & suicide clause waiting period apply'],
  ARRAY['Synthetic hackathon fixture only — not an active insurer quote.'],
  'synthetic_demo'::public.provenance_tier,
  'Synthetic Hackathon Fixture Registry',
  'urn:navisure:synthetic:' || ps.p_code,
  ps.p_name || ' Specimen Brochure',
  'syn-sha256-' || lpad(ps.gs::text, 4, '0'),
  'synthetic_fixture',
  true
FROM prod_seed ps
JOIN public.insurance_products p ON p.product_code = ps.p_code
ON CONFLICT (product_id, product_version) DO NOTHING;

-- Publish synthetic demo products cleanly now that current product_versions carry valid 6-field provenance
UPDATE public.insurance_products
SET publication_state = 'published_demo'::public.publication_state
WHERE product_code LIKE 'syn-prod-%' AND publication_state = 'draft';

-- 6. Seed 3 Deterministic Pre-ML Eligibility Rules (`ml_bypass_allowed = false`)
INSERT INTO public.eligibility_rules (rule_code, name, field_key, operator, threshold_summary, min_entry_age, max_entry_age, min_monthly_income_inr, hard_filter_priority, active, version)
VALUES
  ('rule-age-band', 'Statutory Entry Age Band Gate', 'age_years', 'between', 'Age 18-65 yrs · Min Income ₹20,000/mo', 18, 65, 20000, 1, true, '2026.1-det'),
  ('rule-income-ratio', 'Premium-to-Income Affordability Floor', 'annual_income_inr', 'gte', 'Age 18-65 yrs · Min Income ₹25,000/mo', 18, 65, 25000, 2, true, '2026.1-det'),
  ('rule-sum-assured-ceiling', 'Cover Multiple Suitability Ceiling', 'net_required_cover_inr', 'lte', 'Age 21-60 yrs · Max Income Multiple 25x', 21, 60, 30000, 3, true, '2026.1-det')
ON CONFLICT (rule_code) DO NOTHING;

-- 7. Seed 15 Synthetic Advisors (13 verified, 2 pending_admin_review) + 35 Open IST Slots
INSERT INTO public.advisors (
  advisor_code, user_id, full_name, contact_email, city_region, credential_reference,
  verification_stage, checklist_reviewed, last_decision_reason, specializations, languages,
  years_experience, guidance_approach, synthetic_bio, submitted_at, verified_at, is_synthetic_fixture, data_origin
)
SELECT
  'syn-adv-' || lpad(gs::text, 2, '0'),
  md5('navisure:syn-adv-' || lpad(gs::text, 2, '0'))::uuid,
  'Synthetic Advisor ' || gs || ' (Demo)',
  'syn-adv-' || lpad(gs::text, 2, '0') || '@synthetic-demo.navisure.local',
  (ARRAY['Bengaluru','Mumbai','Hyderabad','Chennai','Pune','Delhi NCR'])[1 + ((gs - 1) % 6)],
  CASE WHEN gs <= 13 THEN 'DEMO-REF-SYN-ADV-' || lpad(gs::text, 2, '0') ELSE 'DEMO-PEND-SYN-ADV-' || lpad(gs::text, 2, '0') END,
  CASE WHEN gs <= 13 THEN 'verified'::public.advisor_verification_stage ELSE 'pending_admin_review'::public.advisor_verification_stage END,
  gs <= 13,
  CASE WHEN gs <= 13 THEN 'Verified in initial synthetic seed for Stage F6/F7 demonstration.' ELSE NULL END,
  ARRAY['Term Protection', 'Needs Sizing'],
  ARRAY['en'::public.supported_locale, (ARRAY['hi','te','ta','kn','ml','bn','mr','gu'])[1 + ((gs - 1) % 8)]::public.supported_locale],
  4 + (gs % 12),
  'Prioritizes Needs Approach clarity before rider evaluation.',
  'Synthetic Hackathon Advisor Fixture demonstrating verified IST advisory availability.',
  now() - interval '3 days',
  CASE WHEN gs <= 13 THEN now() - interval '2 days' ELSE NULL END,
  true,
  'synthetic_demo'
FROM generate_series(1, 15) AS gs
ON CONFLICT (advisor_code) DO NOTHING;

-- 35 non-overlapping slots across verified advisors 1..13
INSERT INTO public.advisor_availability_slots (slot_code, advisor_id, starts_at, ends_at, is_booked)
SELECT
  'slot-syn-' || lpad(gs::text, 3, '0'),
  adv.id,
  ('2026-12-20T04:00:00Z'::timestamptz + ((gs - 1) * interval '90 minutes')),
  ('2026-12-20T04:45:00Z'::timestamptz + ((gs - 1) * interval '90 minutes')),
  false
FROM generate_series(1, 35) AS gs
JOIN public.advisors adv ON adv.advisor_code = 'syn-adv-' || lpad((1 + ((gs - 1) % 13))::text, 2, '0')
ON CONFLICT (slot_code) DO NOTHING;

-- 8. Seed 6 Mandatory Hugging Face Models (ALL strictly not_deployed, zero fabricated eval metrics!)
INSERT INTO public.model_registry_entries (model_id, short_name, purpose, fine_tuning_priority, license_name, revision_pin, dataset_provenance_status, status, rollback_gate_ready, notes)
VALUES
  ('sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2', 'paraphrase-multilingual-MiniLM-L12-v2', 'Multilingual semantic embeddings and retrieval', 'Primary fine-tune target (insurance domain)', 'Apache-2.0', 'unpinned-awaiting-stage-5', 'synthetic_pipeline_only', 'not_deployed', false, 'Awaiting Stage 5 real dataset training and held-out multilingual evaluation.'),
  ('BAAI/bge-reranker-base', 'bge-reranker-base', 'Policy and product passage reranking', 'Pretrained benchmark', 'MIT', 'unpinned-awaiting-stage-5', 'labelled_dataset_pending', 'not_deployed', false, 'Pretrained evaluation baseline only; cannot bypass deterministic suitability filters.'),
  ('facebook/bart-large-mnli', 'bart-large-mnli', 'Evidence support, contradiction, and insufficient-evidence classification', 'Pretrained calibrate/evaluate', 'MIT', 'unpinned-awaiting-stage-5', 'labelled_dataset_pending', 'not_deployed', false, 'NLI claim verification model; unsupported claims emit Unknown / Requires Human Review.'),
  ('google/flan-t5-base', 'flan-t5-base', 'Structured text transformation and summarization support', 'Pretrained evaluate', 'Apache-2.0', 'unpinned-awaiting-stage-5', 'labelled_dataset_pending', 'not_deployed', false, 'Structured transformation target; forbidden from performing arithmetic.'),
  ('impira/layoutlm-document-qa', 'layoutlm-document-qa', 'Commercial 2D document layout and structured field extraction', 'Commercial MIT baseline evaluated', 'MIT', 'beed3c4d02d86017ebca5bd0fdf210046b907aa6', 'synthetic_pipeline_only', 'not_deployed', false, 'MIT-licensed commercial document-layout replacement for non-commercial microsoft/layoutlmv3-base (cc-by-nc-sa-4.0 remains blocked).'),
  ('ai4bharat/IndicBERTv2-MLM-only', 'IndicBERTv2-MLM-only', 'Indic-language understanding and intent classification', 'Adapt with labelled Indic data', 'MIT / AI4Bharat', 'unpinned-awaiting-stage-5', 'labelled_dataset_pending', 'not_deployed', false, '9-language Indic intent classification target pending Stage 5 parity evaluation.')
ON CONFLICT (model_id) DO NOTHING;

-- 9. Single-row Global Platform Config & Initial Seed WORM Audit Logs
INSERT INTO public.global_platform_config (
  config_key, voice_calling_locked, whatsapp_otp_and_alerts_locked, ml_ranking_bypass_disabled,
  maintenance_banner_enabled, maintenance_banner_message, weekly_notification_cap
)
VALUES (
  'default',
  true,
  true,
  true,
  false,
  'Scheduled insurer catalog sync window — deterministic advisory continues uninterrupted.',
  7
)
ON CONFLICT (config_key) DO NOTHING;

INSERT INTO public.audit_logs (actor_user_id, actor_role, actor_name, category, action_label, target_resource_id, reason, confirmation_verified)
SELECT
  md5('navisure:syn-admin-01')::uuid, 'admin', 'Platform Admin (Synthetic Preview)', 'eligibility_rule',
  'Seeded Deterministic Hard Filter Rule Baseline', 'rule-age-band',
  'Initialized deterministic statutory age gate (18-65) strictly prior to ML ranking.', true
WHERE NOT EXISTS (SELECT 1 FROM public.audit_logs WHERE target_resource_id = 'rule-age-band');

INSERT INTO public.audit_logs (actor_user_id, actor_role, actor_name, category, action_label, target_resource_id, reason, confirmation_verified)
SELECT
  md5('navisure:syn-ops-01')::uuid, 'ops', 'Operations Triage Reviewer (Synthetic Preview)', 'advisor_verification',
  'Logged Initial Review Note on Pending Advisor Dossier', 'syn-adv-14',
  'Escalated synthetic advisor registration dossier to Platform Admin for final sign-off.', true
WHERE NOT EXISTS (SELECT 1 FROM public.audit_logs WHERE target_resource_id = 'syn-adv-14');

COMMIT;
