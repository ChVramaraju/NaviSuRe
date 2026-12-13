-- NaviSuRe Migration 0009: Least-Privilege Roles, Row-Level Security (RLS) & Privacy-Minimized Views
-- Depends on: 0003_auth_hooks_and_security_helpers.sql .. 0008_operations_audit_ml_and_ai.sql

-- Ensure Supabase runtime roles exist if running on standalone PostgreSQL 18 test clusters
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
GRANT SELECT ON public.insurers, public.insurance_products, public.product_versions, public.eligibility_rules, public.consent_templates, public.advisors, public.advisor_availability_slots TO anon;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.book_advisor_slot(uuid, uuid, uuid, text, public.supported_locale, public.appointment_meeting_mode, text, boolean, boolean, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.book_advisor_slot(uuid, uuid, uuid, text, public.supported_locale, public.appointment_meeting_mode, text, boolean, boolean, boolean) TO authenticated, service_role;

-- Enable AND Force RLS across every domain table so views/queries cannot silently bypass isolation
DO $$
DECLARE
  tbl text;
  rls_tables text[] := ARRAY[
    'users',
    'user_roles',
    'consent_templates',
    'customer_consents',
    'customer_consent_events',
    'privacy_requests',
    'customer_profiles',
    'customer_profile_field_states',
    'customer_dependents',
    'customer_income_streams',
    'customer_expense_items',
    'customer_assets',
    'customer_liabilities',
    'customer_goals',
    'customer_existing_covers',
    'customer_discovery_snapshots',
    'financial_calculation_runs',
    'financial_calculation_breakdowns',
    'financial_scenario_runs',
    'futureshield_scenario_runs',
    'insurers',
    'insurance_products',
    'product_versions',
    'eligibility_rules',
    'policy_documents',
    'policy_document_sections',
    'evidence_chunks',
    'policy_claim_verifications',
    'policylens_human_reviews',
    'ingestion_jobs',
    'recommendation_runs',
    'recommendation_hard_filter_results',
    'recommendation_candidates',
    'recommendation_audit_findings',
    'advisors',
    'advisor_availability_slots',
    'appointments',
    'appointment_events',
    'advisor_follow_ups',
    'feedback_items',
    'notification_preferences',
    'notifications',
    'outbox_events',
    'webhook_deliveries',
    'audit_logs',
    'model_registry_entries',
    'model_evaluation_runs',
    'global_platform_config',
    'ai_conversations',
    'ai_messages',
    'ai_checkpoints',
    'ai_tool_execution_records'
  ];
BEGIN
  FOREACH tbl IN ARRAY rls_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END
$$;

-- =============================================================================
-- 1. IDENTITY, ROLES & CONSENT POLICIES
-- =============================================================================

-- Column-level privilege guard triggers (avoids recursive RLS subqueries and blocks self-escalation)
CREATE OR REPLACE FUNCTION public.enforce_user_column_governance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (public.navisure_is_service_role() OR public.navisure_is_admin()) THEN
    IF NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.suspension_reason IS DISTINCT FROM OLD.suspension_reason
       OR NEW.verified_methods IS DISTINCT FROM OLD.verified_methods
       OR NEW.is_synthetic_fixture IS DISTINCT FROM OLD.is_synthetic_fixture
       OR NEW.data_origin IS DISTINCT FROM OLD.data_origin THEN
      RAISE EXCEPTION 'Privilege boundary violation: only admin or service_role may modify account_status or verification metadata.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_column_governance ON public.users;
CREATE TRIGGER trg_users_column_governance
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.enforce_user_column_governance();

CREATE OR REPLACE FUNCTION public.enforce_advisor_column_governance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (public.navisure_is_service_role() OR public.navisure_is_admin()) THEN
    IF NEW.verification_stage IS DISTINCT FROM OLD.verification_stage
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
       OR NEW.last_decision_reason IS DISTINCT FROM OLD.last_decision_reason
       OR NEW.is_synthetic_fixture IS DISTINCT FROM OLD.is_synthetic_fixture THEN
      RAISE EXCEPTION 'Privilege boundary violation: advisors cannot self-verify or alter verification_stage (`OPS-002`).'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NOT public.navisure_is_ops_or_admin() AND NEW.checklist_reviewed IS DISTINCT FROM OLD.checklist_reviewed THEN
      RAISE EXCEPTION 'Privilege boundary violation: only ops or admin may toggle credential checklist review.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_advisors_column_governance ON public.advisors;
CREATE TRIGGER trg_advisors_column_governance
  BEFORE UPDATE ON public.advisors
  FOR EACH ROW EXECUTE FUNCTION public.enforce_advisor_column_governance();

CREATE POLICY p_users_select ON public.users FOR SELECT USING (
  public.navisure_is_service_role()
  OR id = public.navisure_current_user_id()
);

CREATE POLICY p_users_update_self ON public.users FOR UPDATE
  USING (public.navisure_is_service_role() OR id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR id = public.navisure_current_user_id());

CREATE POLICY p_users_admin_manage ON public.users FOR UPDATE
  USING (public.navisure_is_admin())
  WITH CHECK (public.navisure_is_admin());

-- user_roles: strictly server/admin managed (ZERO self-assignment or privilege escalation!)
CREATE POLICY p_user_roles_read ON public.user_roles FOR SELECT USING (
  public.navisure_is_service_role()
  OR user_id = public.navisure_current_user_id()
  OR public.navisure_is_ops_or_admin()
);

CREATE POLICY p_user_roles_admin_write ON public.user_roles FOR ALL
  USING (public.navisure_is_service_role() OR public.navisure_is_admin())
  WITH CHECK (public.navisure_is_service_role() OR public.navisure_is_admin());

CREATE POLICY p_consent_templates_read ON public.consent_templates FOR SELECT USING (true);
CREATE POLICY p_consent_templates_admin_write ON public.consent_templates FOR ALL
  USING (public.navisure_is_service_role() OR public.navisure_is_admin())
  WITH CHECK (public.navisure_is_service_role() OR public.navisure_is_admin());

-- Personal consents strictly owner-only (Admin/Ops CANNOT silently grant or toggle customer consents!)
CREATE POLICY p_customer_consents_owner ON public.customer_consents FOR ALL
  USING (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id());

CREATE POLICY p_consent_events_owner ON public.customer_consent_events FOR SELECT USING (
  public.navisure_is_service_role() OR user_id = public.navisure_current_user_id()
);
CREATE POLICY p_consent_events_insert ON public.customer_consent_events FOR INSERT WITH CHECK (
  public.navisure_is_service_role() OR user_id = public.navisure_current_user_id()
);

CREATE POLICY p_privacy_requests_owner_or_ops ON public.privacy_requests FOR SELECT USING (
  public.navisure_is_service_role() OR user_id = public.navisure_current_user_id() OR public.navisure_is_ops_or_admin()
);
CREATE POLICY p_privacy_requests_owner_write ON public.privacy_requests FOR INSERT WITH CHECK (
  public.navisure_is_service_role() OR user_id = public.navisure_current_user_id()
);
CREATE POLICY p_privacy_requests_owner_update ON public.privacy_requests FOR UPDATE
  USING (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id() OR public.navisure_is_admin())
  WITH CHECK (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id() OR public.navisure_is_admin());

-- =============================================================================
-- 2. CUSTOMER DISCOVERY & FINANCIAL ENGINE ISOLATION (Strictly Customer Owner)
-- Advisors, Ops, and Admin cannot browse raw customer income/assets/dependents directly!
-- =============================================================================

CREATE POLICY p_cust_profiles_owner ON public.customer_profiles FOR ALL
  USING (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id());

CREATE POLICY p_cust_fields_owner ON public.customer_profile_field_states FOR ALL
  USING (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id());

CREATE POLICY p_cust_dependents_owner ON public.customer_dependents FOR ALL
  USING (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id());

CREATE POLICY p_cust_income_owner ON public.customer_income_streams FOR ALL
  USING (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id());

CREATE POLICY p_cust_expenses_owner ON public.customer_expense_items FOR ALL
  USING (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id());

CREATE POLICY p_cust_assets_owner ON public.customer_assets FOR ALL
  USING (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id());

CREATE POLICY p_cust_liabilities_owner ON public.customer_liabilities FOR ALL
  USING (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id());

CREATE POLICY p_cust_goals_owner ON public.customer_goals FOR ALL
  USING (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id());

CREATE POLICY p_cust_covers_owner ON public.customer_existing_covers FOR ALL
  USING (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id());

CREATE POLICY p_cust_snapshots_owner ON public.customer_discovery_snapshots FOR ALL
  USING (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id());

-- Financial Engine & FutureShield runs require financial_analysis consent for active read/create
CREATE POLICY p_calc_runs_owner ON public.financial_calculation_runs FOR SELECT USING (
  public.navisure_is_service_role()
  OR (user_id = public.navisure_current_user_id() AND public.navisure_has_consent(user_id, 'financial_analysis'))
);
CREATE POLICY p_calc_runs_write ON public.financial_calculation_runs FOR INSERT WITH CHECK (
  public.navisure_is_service_role()
  OR (user_id = public.navisure_current_user_id() AND public.navisure_has_consent(user_id, 'financial_analysis'))
);

CREATE POLICY p_calc_breakdowns_owner ON public.financial_calculation_breakdowns FOR SELECT USING (
  public.navisure_is_service_role()
  OR EXISTS (
    SELECT 1 FROM public.financial_calculation_runs r
    WHERE r.id = run_id AND r.user_id = public.navisure_current_user_id()
      AND public.navisure_has_consent(r.user_id, 'financial_analysis')
  )
);

CREATE POLICY p_scenarios_owner ON public.financial_scenario_runs FOR ALL
  USING (public.navisure_is_service_role() OR (user_id = public.navisure_current_user_id() AND public.navisure_has_consent(user_id, 'financial_analysis')))
  WITH CHECK (public.navisure_is_service_role() OR (user_id = public.navisure_current_user_id() AND public.navisure_has_consent(user_id, 'financial_analysis')));

CREATE POLICY p_futureshield_owner ON public.futureshield_scenario_runs FOR ALL
  USING (public.navisure_is_service_role() OR (user_id = public.navisure_current_user_id() AND public.navisure_has_consent(user_id, 'financial_analysis')))
  WITH CHECK (public.navisure_is_service_role() OR (user_id = public.navisure_current_user_id() AND public.navisure_has_consent(user_id, 'financial_analysis')));

-- =============================================================================
-- 3. INSURERS, PRODUCTS, HARD RULES & POLICYLENS
-- =============================================================================

CREATE POLICY p_insurers_read ON public.insurers FOR SELECT USING (true);
CREATE POLICY p_insurers_admin ON public.insurers FOR ALL
  USING (public.navisure_is_service_role() OR public.navisure_is_admin())
  WITH CHECK (public.navisure_is_service_role() OR public.navisure_is_admin());

CREATE POLICY p_products_public_or_admin ON public.insurance_products FOR SELECT USING (
  public.navisure_is_service_role()
  OR public.navisure_is_ops_or_admin()
  OR publication_state IN ('published_demo', 'published_live')
);
CREATE POLICY p_products_admin_write ON public.insurance_products FOR ALL
  USING (public.navisure_is_service_role() OR public.navisure_is_admin())
  WITH CHECK (public.navisure_is_service_role() OR public.navisure_is_admin());

CREATE POLICY p_product_versions_read ON public.product_versions FOR SELECT USING (
  public.navisure_is_service_role()
  OR public.navisure_is_ops_or_admin()
  OR EXISTS (
    SELECT 1 FROM public.insurance_products p
    WHERE p.id = product_id AND p.publication_state IN ('published_demo', 'published_live')
  )
);
CREATE POLICY p_product_versions_admin_write ON public.product_versions FOR ALL
  USING (public.navisure_is_service_role() OR public.navisure_is_admin())
  WITH CHECK (public.navisure_is_service_role() OR public.navisure_is_admin());

CREATE POLICY p_rules_read ON public.eligibility_rules FOR SELECT USING (true);
CREATE POLICY p_rules_admin_write ON public.eligibility_rules FOR ALL
  USING (public.navisure_is_service_role() OR public.navisure_is_admin())
  WITH CHECK (public.navisure_is_service_role() OR public.navisure_is_admin());

-- PolicyLens customer documents strictly isolated to owner (Advisors & Admin CANNOT inspect raw uploaded customer PDFs!)
-- Public catalog brochures (owner_user_id IS NULL) are readable cleanly; customer docs require owner_user_id + policy_document_intelligence consent!
CREATE POLICY p_policy_docs_read ON public.policy_documents FOR SELECT USING (
  public.navisure_is_service_role()
  OR owner_user_id IS NULL
  OR (owner_user_id = public.navisure_current_user_id() AND public.navisure_has_consent(owner_user_id, 'policy_document_intelligence'))
);
CREATE POLICY p_policy_docs_write ON public.policy_documents FOR ALL
  USING (public.navisure_is_service_role() OR (owner_user_id = public.navisure_current_user_id() AND public.navisure_has_consent(owner_user_id, 'policy_document_intelligence')))
  WITH CHECK (public.navisure_is_service_role() OR (owner_user_id = public.navisure_current_user_id() AND public.navisure_has_consent(owner_user_id, 'policy_document_intelligence')));

CREATE POLICY p_policy_sections_read ON public.policy_document_sections FOR SELECT USING (
  public.navisure_is_service_role()
  OR EXISTS (
    SELECT 1 FROM public.policy_documents d
    WHERE d.id = document_id AND (
      d.owner_user_id IS NULL
      OR (d.owner_user_id = public.navisure_current_user_id() AND public.navisure_has_consent(d.owner_user_id, 'policy_document_intelligence'))
    )
  )
);

CREATE POLICY p_evidence_chunks_read ON public.evidence_chunks FOR SELECT USING (
  public.navisure_is_service_role()
  OR EXISTS (
    SELECT 1 FROM public.policy_documents d
    WHERE d.id = document_id AND (
      d.owner_user_id IS NULL
      OR (d.owner_user_id = public.navisure_current_user_id() AND public.navisure_has_consent(d.owner_user_id, 'policy_document_intelligence'))
    )
  )
);

CREATE POLICY p_claim_verifications_owner ON public.policy_claim_verifications FOR SELECT USING (
  public.navisure_is_service_role()
  OR requested_by = public.navisure_current_user_id()
  OR EXISTS (SELECT 1 FROM public.policy_documents d WHERE d.id = document_id AND d.owner_user_id = public.navisure_current_user_id())
);

-- PolicyLens Human Review Escalations (Ops/Admin see escalated claim snippet ONLY, never raw files)
CREATE POLICY p_policylens_reviews_rw ON public.policylens_human_reviews FOR SELECT USING (
  public.navisure_is_service_role() OR customer_user_id = public.navisure_current_user_id() OR public.navisure_is_ops_or_admin()
);
CREATE POLICY p_policylens_reviews_insert ON public.policylens_human_reviews FOR INSERT WITH CHECK (
  public.navisure_is_service_role() OR customer_user_id = public.navisure_current_user_id()
);
CREATE POLICY p_policylens_reviews_triage ON public.policylens_human_reviews FOR UPDATE
  USING (public.navisure_is_service_role() OR public.navisure_is_ops_or_admin())
  WITH CHECK (public.navisure_is_service_role() OR public.navisure_is_ops_or_admin());

CREATE POLICY p_ingestion_jobs_ops ON public.ingestion_jobs FOR SELECT USING (
  public.navisure_is_service_role() OR public.navisure_is_ops_or_admin()
);
CREATE POLICY p_ingestion_jobs_write ON public.ingestion_jobs FOR UPDATE
  USING (public.navisure_is_service_role() OR public.navisure_is_ops_or_admin())
  WITH CHECK (public.navisure_is_service_role() OR public.navisure_is_ops_or_admin());

-- =============================================================================
-- 4. RECOMMENDATIONS, ADVISORS & BOOKING ISOLATION
-- =============================================================================

CREATE POLICY p_rec_runs_owner ON public.recommendation_runs FOR ALL
  USING (public.navisure_is_service_role() OR (user_id = public.navisure_current_user_id() AND public.navisure_has_consent(user_id, 'insurance_suitability_matching')))
  WITH CHECK (public.navisure_is_service_role() OR (user_id = public.navisure_current_user_id() AND public.navisure_has_consent(user_id, 'insurance_suitability_matching')));

CREATE POLICY p_rec_filter_owner ON public.recommendation_hard_filter_results FOR SELECT USING (
  public.navisure_is_service_role() OR EXISTS (
    SELECT 1 FROM public.recommendation_runs rr WHERE rr.id = recommendation_run_id AND rr.user_id = public.navisure_current_user_id()
  )
);

CREATE POLICY p_rec_candidates_owner ON public.recommendation_candidates FOR SELECT USING (
  public.navisure_is_service_role() OR EXISTS (
    SELECT 1 FROM public.recommendation_runs rr WHERE rr.id = recommendation_run_id AND rr.user_id = public.navisure_current_user_id()
  )
);

CREATE POLICY p_rec_audits_rw ON public.recommendation_audit_findings FOR SELECT USING (
  public.navisure_is_service_role() OR customer_user_id = public.navisure_current_user_id() OR public.navisure_is_ops_or_admin()
);
CREATE POLICY p_rec_audits_update ON public.recommendation_audit_findings FOR UPDATE
  USING (public.navisure_is_service_role() OR public.navisure_is_ops_or_admin())
  WITH CHECK (public.navisure_is_service_role() OR public.navisure_is_ops_or_admin());

CREATE POLICY p_advisors_read ON public.advisors FOR SELECT USING (
  public.navisure_is_service_role()
  OR public.navisure_is_ops_or_admin()
  OR user_id = public.navisure_current_user_id()
  OR verification_stage = 'verified'::public.advisor_verification_stage
);
-- Advisors can update practice profile text/languages only; column governance trigger blocks self-verification!
CREATE POLICY p_advisors_self_update ON public.advisors FOR UPDATE
  USING (user_id = public.navisure_current_user_id())
  WITH CHECK (user_id = public.navisure_current_user_id());
CREATE POLICY p_advisors_ops_checklist ON public.advisors FOR UPDATE
  USING (public.navisure_is_ops_or_admin())
  WITH CHECK (public.navisure_is_ops_or_admin());
CREATE POLICY p_advisors_admin_manage ON public.advisors FOR ALL
  USING (public.navisure_is_service_role() OR public.navisure_is_admin())
  WITH CHECK (public.navisure_is_service_role() OR public.navisure_is_admin());

CREATE POLICY p_slots_read ON public.advisor_availability_slots FOR SELECT USING (
  public.navisure_is_service_role()
  OR public.navisure_is_ops_or_admin()
  OR EXISTS (
    SELECT 1 FROM public.advisors a
    WHERE a.id = advisor_id AND (a.user_id = public.navisure_current_user_id() OR a.verification_stage = 'verified')
  )
);
CREATE POLICY p_slots_advisor_write ON public.advisor_availability_slots FOR ALL
  USING (public.navisure_is_service_role() OR EXISTS (
    SELECT 1 FROM public.advisors a WHERE a.id = advisor_id AND a.user_id = public.navisure_current_user_id()
  ))
  WITH CHECK (public.navisure_is_service_role() OR EXISTS (
    SELECT 1 FROM public.advisors a WHERE a.id = advisor_id AND a.user_id = public.navisure_current_user_id()
  ));

CREATE POLICY p_appointments_read ON public.appointments FOR SELECT USING (
  public.navisure_is_service_role()
  OR public.navisure_is_ops_or_admin()
  OR customer_user_id = public.navisure_current_user_id()
  OR EXISTS (SELECT 1 FROM public.advisors a WHERE a.id = advisor_id AND a.user_id = public.navisure_current_user_id())
);
CREATE POLICY p_appointments_customer_insert ON public.appointments FOR INSERT WITH CHECK (
  public.navisure_is_service_role() OR customer_user_id = public.navisure_current_user_id()
);
CREATE POLICY p_appointments_update ON public.appointments FOR UPDATE USING (
  public.navisure_is_service_role()
  OR public.navisure_is_ops_or_admin()
  OR customer_user_id = public.navisure_current_user_id()
  OR EXISTS (SELECT 1 FROM public.advisors a WHERE a.id = advisor_id AND a.user_id = public.navisure_current_user_id())
) WITH CHECK (
  public.navisure_is_service_role()
  OR public.navisure_is_ops_or_admin()
  OR customer_user_id = public.navisure_current_user_id()
  OR EXISTS (SELECT 1 FROM public.advisors a WHERE a.id = advisor_id AND a.user_id = public.navisure_current_user_id())
);

CREATE POLICY p_appt_events_read ON public.appointment_events FOR SELECT USING (
  public.navisure_is_service_role()
  OR EXISTS (
    SELECT 1 FROM public.appointments ap
    WHERE ap.id = appointment_id AND (
      ap.customer_user_id = public.navisure_current_user_id()
      OR public.navisure_is_ops_or_admin()
      OR EXISTS (SELECT 1 FROM public.advisors a WHERE a.id = ap.advisor_id AND a.user_id = public.navisure_current_user_id())
    )
  )
);

CREATE POLICY p_follow_ups_read ON public.advisor_follow_ups FOR SELECT USING (
  public.navisure_is_service_role()
  OR EXISTS (SELECT 1 FROM public.advisors a WHERE a.id = advisor_id AND a.user_id = public.navisure_current_user_id())
  OR (customer_user_id = public.navisure_current_user_id() AND share_follow_up_with_customer = true)
);
CREATE POLICY p_follow_ups_advisor_write ON public.advisor_follow_ups FOR ALL
  USING (public.navisure_is_service_role() OR EXISTS (SELECT 1 FROM public.advisors a WHERE a.id = advisor_id AND a.user_id = public.navisure_current_user_id()))
  WITH CHECK (public.navisure_is_service_role() OR EXISTS (SELECT 1 FROM public.advisors a WHERE a.id = advisor_id AND a.user_id = public.navisure_current_user_id()));

CREATE POLICY p_feedback_read ON public.feedback_items FOR SELECT USING (
  public.navisure_is_service_role() OR submitter_user_id = public.navisure_current_user_id() OR public.navisure_is_ops_or_admin()
);
CREATE POLICY p_feedback_insert ON public.feedback_items FOR INSERT WITH CHECK (
  public.navisure_is_service_role() OR submitter_user_id = public.navisure_current_user_id()
);
CREATE POLICY p_feedback_triage ON public.feedback_items FOR UPDATE
  USING (public.navisure_is_service_role() OR public.navisure_is_ops_or_admin())
  WITH CHECK (public.navisure_is_service_role() OR public.navisure_is_ops_or_admin());

-- =============================================================================
-- 5. NOTIFICATIONS, OUTBOX, WORM AUDIT, MODEL REGISTRY & AI ISOLATION
-- =============================================================================

CREATE POLICY p_notif_prefs_owner ON public.notification_preferences FOR ALL
  USING (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id());

CREATE POLICY p_notifications_owner ON public.notifications FOR ALL
  USING (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR user_id = public.navisure_current_user_id());

CREATE POLICY p_outbox_ops_read ON public.outbox_events FOR SELECT USING (
  public.navisure_is_service_role() OR public.navisure_is_ops_or_admin()
);
CREATE POLICY p_webhooks_service ON public.webhook_deliveries FOR ALL
  USING (public.navisure_is_service_role() OR public.navisure_is_admin())
  WITH CHECK (public.navisure_is_service_role());

-- Audit Logs: Read for Ops/Admin, Append for Ops/Admin/Service, Zero Update/Delete everywhere!
CREATE POLICY p_audit_read ON public.audit_logs FOR SELECT USING (
  public.navisure_is_service_role() OR public.navisure_is_ops_or_admin()
);
CREATE POLICY p_audit_append ON public.audit_logs FOR INSERT WITH CHECK (
  public.navisure_is_service_role() OR public.navisure_is_ops_or_admin()
);

CREATE POLICY p_models_read ON public.model_registry_entries FOR SELECT USING (
  public.navisure_is_service_role() OR public.navisure_is_ops_or_admin()
);
CREATE POLICY p_models_admin_write ON public.model_registry_entries FOR UPDATE
  USING (public.navisure_is_service_role() OR public.navisure_is_admin())
  WITH CHECK (public.navisure_is_service_role() OR public.navisure_is_admin());

CREATE POLICY p_model_evals_read ON public.model_evaluation_runs FOR SELECT USING (
  public.navisure_is_service_role() OR public.navisure_is_ops_or_admin()
);

CREATE POLICY p_global_cfg_read ON public.global_platform_config FOR SELECT USING (true);
CREATE POLICY p_global_cfg_admin ON public.global_platform_config FOR UPDATE
  USING (public.navisure_is_service_role() OR public.navisure_is_admin())
  WITH CHECK (public.navisure_is_service_role() OR public.navisure_is_admin());

-- AI Conversations / Checkpoints strictly isolated to thread owner
CREATE POLICY p_ai_conv_owner ON public.ai_conversations FOR ALL
  USING (public.navisure_is_service_role() OR owner_user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR owner_user_id = public.navisure_current_user_id());

CREATE POLICY p_ai_msg_owner ON public.ai_messages FOR ALL
  USING (public.navisure_is_service_role() OR EXISTS (
    SELECT 1 FROM public.ai_conversations c WHERE c.id = conversation_id AND c.owner_user_id = public.navisure_current_user_id()
  ))
  WITH CHECK (public.navisure_is_service_role() OR EXISTS (
    SELECT 1 FROM public.ai_conversations c WHERE c.id = conversation_id AND c.owner_user_id = public.navisure_current_user_id()
  ));

CREATE POLICY p_ai_ckpt_owner ON public.ai_checkpoints FOR ALL
  USING (public.navisure_is_service_role() OR owner_user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR owner_user_id = public.navisure_current_user_id());

CREATE POLICY p_ai_tools_owner ON public.ai_tool_execution_records FOR ALL
  USING (public.navisure_is_service_role() OR owner_user_id = public.navisure_current_user_id())
  WITH CHECK (public.navisure_is_service_role() OR owner_user_id = public.navisure_current_user_id());

-- =============================================================================
-- 6. SECURITY-BARRIER PRIVACY-MINIMIZED PROJECTION VIEWS
-- =============================================================================

-- Safe Admin/Ops scrubbed customer directory view (never leaks raw income, PolicyLens docs, or AI chats)
CREATE OR REPLACE VIEW public.admin_customer_scrubbed_summaries
WITH (security_barrier = true)
AS
SELECT
  cp.profile_code AS customer_id,
  'Customer #' || right(cp.profile_code, 3) || CASE WHEN cp.is_synthetic_fixture THEN ' (PII Scrubbed · Demo)' ELSE ' (PII Scrubbed)' END AS masked_alias,
  COALESCE(u.city_band, 'Unspecified') AS city_band,
  CASE
    WHEN cp.customer_confirmed OR cp.completion_percent = 100 THEN 'complete'
    WHEN cp.completion_percent > 0 THEN 'in_progress'
    ELSE 'not_started'
  END AS onboarding_status,
  cp.completion_percent,
  (SELECT count(*)::integer FROM public.customer_consents cc WHERE cc.user_id = cp.user_id AND cc.granted = true) AS granted_consent_count,
  EXISTS (SELECT 1 FROM public.financial_calculation_runs f WHERE f.user_id = cp.user_id) AS has_calculation_run,
  EXISTS (SELECT 1 FROM public.appointments a WHERE a.customer_user_id = cp.user_id AND a.status IN ('requested','confirmed','rescheduled','completed')) AS has_booked_appointment,
  cp.is_synthetic_fixture,
  cp.data_origin
FROM public.customer_profiles cp
JOIN public.users u ON u.id = cp.user_id
WHERE public.navisure_is_service_role() OR public.navisure_is_ops_or_admin();

-- Consent-enforced Advisor Brief view (drops redacted fields immediately when customer unchecks sharing OR revokes consent!)
CREATE OR REPLACE VIEW public.advisor_consented_customer_briefs
WITH (security_barrier = true)
AS
SELECT
  ap.id AS appointment_id,
  ap.appointment_code,
  cp.profile_code AS customer_code,
  u.full_name AS customer_display_name,
  ap.advisor_id,
  ap.starts_at AS scheduled_starts_at,
  ap.ends_at AS scheduled_ends_at,
  ap.topic,
  ap.preferred_language,
  ap.meeting_mode,
  ap.customer_notes,
  CASE
    WHEN ap.share_financial_gap_summary
      AND public.navisure_has_consent(ap.customer_user_id, 'financial_analysis')
    THEN ap.shared_gap_snapshot_text
    ELSE NULL
  END AS shared_financial_gap_summary,
  CASE
    WHEN ap.share_horizon_and_dependents
      AND public.navisure_has_consent(ap.customer_user_id, 'financial_analysis')
    THEN ap.shared_horizon_snapshot_text
    ELSE NULL
  END AS shared_horizon_and_dependents,
  CASE
    WHEN ap.share_shortlisted_plans
      AND public.navisure_has_consent(ap.customer_user_id, 'insurance_suitability_matching')
    THEN ap.shortlisted_product_ids
    ELSE ARRAY[]::text[]
  END AS shared_shortlisted_plan_codes,
  'isolated_strict_rls'::text AS policylens_access_status,
  'private_to_customer'::text AS raw_ai_history_status
FROM public.appointments ap
JOIN public.users u ON u.id = ap.customer_user_id
JOIN public.customer_profiles cp ON cp.user_id = ap.customer_user_id
WHERE (
  public.navisure_is_service_role()
  OR public.navisure_is_admin()
  OR EXISTS (
    SELECT 1 FROM public.advisors adv
    WHERE adv.id = ap.advisor_id AND adv.user_id = public.navisure_current_user_id()
  )
);

GRANT SELECT ON public.admin_customer_scrubbed_summaries, public.advisor_consented_customer_briefs TO authenticated, service_role;
