-- NaviSuRe Rollback Script: Clean Reverse-Order Teardown of Phase 1 Schema Objects
-- Safe for disposable local/CI test databases ONLY. Do NOT execute against production data.

DROP VIEW IF EXISTS public.advisor_consented_customer_briefs CASCADE;
DROP VIEW IF EXISTS public.admin_customer_scrubbed_summaries CASCADE;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

DROP TABLE IF EXISTS public.ai_tool_execution_records CASCADE;
DROP TABLE IF EXISTS public.ai_checkpoints CASCADE;
DROP TABLE IF EXISTS public.ai_messages CASCADE;
DROP TABLE IF EXISTS public.ai_conversations CASCADE;
DROP TABLE IF EXISTS public.global_platform_config CASCADE;
DROP TABLE IF EXISTS public.model_evaluation_runs CASCADE;
DROP TABLE IF EXISTS public.model_registry_entries CASCADE;
DROP TABLE IF EXISTS public.audit_logs CASCADE;
DROP TABLE IF EXISTS public.webhook_deliveries CASCADE;
DROP TABLE IF EXISTS public.outbox_events CASCADE;
DROP TABLE IF EXISTS public.notifications CASCADE;
DROP TABLE IF EXISTS public.notification_preferences CASCADE;

DROP TABLE IF EXISTS public.feedback_items CASCADE;
DROP TABLE IF EXISTS public.advisor_follow_ups CASCADE;
DROP TABLE IF EXISTS public.appointment_events CASCADE;
DROP TABLE IF EXISTS public.appointments CASCADE;
DROP TABLE IF EXISTS public.advisor_availability_slots CASCADE;
DROP TABLE IF EXISTS public.advisors CASCADE;
DROP TABLE IF EXISTS public.recommendation_audit_findings CASCADE;
DROP TABLE IF EXISTS public.recommendation_candidates CASCADE;
DROP TABLE IF EXISTS public.recommendation_hard_filter_results CASCADE;
DROP TABLE IF EXISTS public.recommendation_runs CASCADE;

DROP TABLE IF EXISTS public.product_extraction_evidence CASCADE;
DROP TABLE IF EXISTS public.ingestion_jobs CASCADE;
DROP TABLE IF EXISTS public.policylens_human_reviews CASCADE;
DROP TABLE IF EXISTS public.policy_claim_verifications CASCADE;
DROP TABLE IF EXISTS public.evidence_chunks CASCADE;
DROP TABLE IF EXISTS public.policy_document_sections CASCADE;
DROP TABLE IF EXISTS public.policy_documents CASCADE;
DROP TABLE IF EXISTS public.eligibility_rules CASCADE;
DROP TABLE IF EXISTS public.product_versions CASCADE;
DROP TABLE IF EXISTS public.insurance_products CASCADE;
DROP TABLE IF EXISTS public.insurers CASCADE;

DROP TABLE IF EXISTS public.futureshield_scenario_runs CASCADE;
DROP TABLE IF EXISTS public.financial_scenario_runs CASCADE;
DROP TABLE IF EXISTS public.financial_calculation_breakdowns CASCADE;
DROP TABLE IF EXISTS public.financial_calculation_runs CASCADE;

DROP TABLE IF EXISTS public.customer_discovery_snapshots CASCADE;
DROP TABLE IF EXISTS public.customer_existing_covers CASCADE;
DROP TABLE IF EXISTS public.customer_goals CASCADE;
DROP TABLE IF EXISTS public.customer_liabilities CASCADE;
DROP TABLE IF EXISTS public.customer_assets CASCADE;
DROP TABLE IF EXISTS public.customer_expense_items CASCADE;
DROP TABLE IF EXISTS public.customer_income_streams CASCADE;
DROP TABLE IF EXISTS public.customer_dependents CASCADE;
DROP TABLE IF EXISTS public.customer_profile_field_states CASCADE;
DROP TABLE IF EXISTS public.customer_profiles CASCADE;

DROP TABLE IF EXISTS public.privacy_requests CASCADE;
DROP TABLE IF EXISTS public.customer_consent_events CASCADE;
DROP TABLE IF EXISTS public.customer_consents CASCADE;
DROP TABLE IF EXISTS public.consent_templates CASCADE;
DROP TABLE IF EXISTS public.user_roles CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;

DROP FUNCTION IF EXISTS public.execute_dpdp_account_deletion(uuid, text);
DROP FUNCTION IF EXISTS public.cancel_advisor_appointment(uuid, text, text);
DROP FUNCTION IF EXISTS public.reschedule_advisor_slot(uuid, text, text, text);
DROP FUNCTION IF EXISTS public.book_advisor_slot(uuid, uuid, uuid, text, public.supported_locale, public.appointment_meeting_mode, text, boolean, boolean, boolean);
DROP FUNCTION IF EXISTS public.enforce_advisor_column_governance();
DROP FUNCTION IF EXISTS public.enforce_user_column_governance();
DROP FUNCTION IF EXISTS public.enforce_worm_audit_logs();
DROP FUNCTION IF EXISTS public.enforce_verified_advisor_booking();
DROP FUNCTION IF EXISTS public.enforce_eligible_recommendation_candidate();
DROP FUNCTION IF EXISTS public.enforce_product_publication_provenance();
DROP FUNCTION IF EXISTS public.enforce_user_role_governance();
DROP FUNCTION IF EXISTS public.custom_access_token_hook(jsonb);
DROP FUNCTION IF EXISTS public.handle_new_auth_user();
DROP FUNCTION IF EXISTS public.navisure_has_consent(uuid, public.consent_purpose);
DROP FUNCTION IF EXISTS public.navisure_is_advisor();
DROP FUNCTION IF EXISTS public.navisure_is_ops_or_admin();
DROP FUNCTION IF EXISTS public.navisure_is_admin();
DROP FUNCTION IF EXISTS public.navisure_current_role();
DROP FUNCTION IF EXISTS public.navisure_current_user_id();
DROP FUNCTION IF EXISTS public.navisure_is_service_role();
DROP FUNCTION IF EXISTS public.navisure_jwt_claims();
DROP FUNCTION IF EXISTS public.navisure_has_pgvector();
DROP FUNCTION IF EXISTS public.touch_updated_at();

DROP TYPE IF EXISTS public.outbox_status CASCADE;
DROP TYPE IF EXISTS public.hf_model_status CASCADE;
DROP TYPE IF EXISTS public.claim_verdict CASCADE;
DROP TYPE IF EXISTS public.policylens_extraction_status CASCADE;
DROP TYPE IF EXISTS public.recommendation_outcome_state CASCADE;
DROP TYPE IF EXISTS public.appointment_meeting_mode CASCADE;
DROP TYPE IF EXISTS public.appointment_status CASCADE;
DROP TYPE IF EXISTS public.advisor_verification_stage CASCADE;
DROP TYPE IF EXISTS public.publication_state CASCADE;
DROP TYPE IF EXISTS public.provenance_tier CASCADE;
DROP TYPE IF EXISTS public.product_category CASCADE;
DROP TYPE IF EXISTS public.field_source_kind CASCADE;
DROP TYPE IF EXISTS public.onboarding_field_status CASCADE;
DROP TYPE IF EXISTS public.consent_purpose CASCADE;
DROP TYPE IF EXISTS public.theme_preference CASCADE;
DROP TYPE IF EXISTS public.supported_locale CASCADE;
DROP TYPE IF EXISTS public.data_origin CASCADE;
DROP TYPE IF EXISTS public.account_status CASCADE;
DROP TYPE IF EXISTS public.app_role CASCADE;
