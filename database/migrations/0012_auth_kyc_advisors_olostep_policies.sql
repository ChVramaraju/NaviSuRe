-- NaviSuRe Migration 0012: Advisor KYC Governance, Self-Onboarding RLS, Ingestion Diff Provenance & Outbox/Audit Policies

ALTER TABLE public.advisors
  ADD COLUMN IF NOT EXISTS kyc_document_name text,
  ADD COLUMN IF NOT EXISTS kyc_document_path text,
  ADD COLUMN IF NOT EXISTS kyc_document_checksum text,
  ADD COLUMN IF NOT EXISTS kyc_review_status text NOT NULL DEFAULT 'not_submitted'
    CHECK (kyc_review_status IN ('not_submitted', 'submitted_pending_review', 'verified', 'rejected'));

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
    IF NEW.kyc_review_status = 'verified' AND OLD.kyc_review_status IS DISTINCT FROM 'verified' THEN
      RAISE EXCEPTION 'Privilege boundary violation: advisors cannot self-verify KYC documents.'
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

DROP POLICY IF EXISTS p_advisors_self_insert ON public.advisors;
CREATE POLICY p_advisors_self_insert ON public.advisors FOR INSERT WITH CHECK (
  public.navisure_is_service_role()
  OR public.navisure_is_admin()
  OR (
    user_id = public.navisure_current_user_id()
    AND verification_stage IN ('draft'::public.advisor_verification_stage, 'pending_admin_review'::public.advisor_verification_stage)
    AND checklist_reviewed = false
    AND kyc_review_status IN ('not_submitted', 'submitted_pending_review')
    AND verified_at IS NULL
    AND is_synthetic_fixture = false
  )
);

-- Allow authorized participants cleanly appending appointment_events (reschedule/cancel/accept)
DROP POLICY IF EXISTS p_appt_events_insert ON public.appointment_events;
CREATE POLICY p_appt_events_insert ON public.appointment_events FOR INSERT WITH CHECK (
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

-- Extend ingestion_jobs for Olostep live web discovery, staleness diff detection & Admin triage
ALTER TABLE public.ingestion_jobs
  ADD COLUMN IF NOT EXISTS source_url text,
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS diff_detected boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS review_disposition text NOT NULL DEFAULT 'pending_review'
    CHECK (review_disposition IN ('pending_review', 'approved_published', 'rejected_stale'));

DROP POLICY IF EXISTS p_ingestion_jobs_admin_insert ON public.ingestion_jobs;
CREATE POLICY p_ingestion_jobs_admin_insert ON public.ingestion_jobs FOR INSERT WITH CHECK (
  public.navisure_is_service_role() OR public.navisure_is_ops_or_admin()
);

DROP POLICY IF EXISTS p_model_evals_admin_write ON public.model_evaluation_runs;
CREATE POLICY p_model_evals_admin_write ON public.model_evaluation_runs FOR INSERT WITH CHECK (
  public.navisure_is_service_role() OR public.navisure_is_admin()
);

DROP POLICY IF EXISTS p_outbox_customer_or_admin_insert ON public.outbox_events;
CREATE POLICY p_outbox_customer_or_admin_insert ON public.outbox_events FOR INSERT WITH CHECK (
  public.navisure_is_service_role()
  OR public.navisure_is_ops_or_admin()
  OR recipient_user_id = public.navisure_current_user_id()
);
