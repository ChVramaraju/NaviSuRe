-- NaviSuRe Migration 0007: Recommendations, Advisors, Overlap-Guarded Slots, Bookings & Feedback
-- Depends on: 0005_financial_engine_and_futureshield.sql, 0006_insurers_products_rules_and_policylens.sql

CREATE TABLE IF NOT EXISTS public.recommendation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_code text UNIQUE NOT NULL,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  calculation_run_id uuid REFERENCES public.financial_calculation_runs(id) ON DELETE SET NULL,
  outcome_state public.recommendation_outcome_state NOT NULL,
  missing_information_reasons text[] NOT NULL DEFAULT ARRAY[]::text[],
  hard_filters_executed_first boolean NOT NULL DEFAULT true CHECK (hard_filters_executed_first = true),
  data_origin public.data_origin NOT NULL DEFAULT 'live_verified',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_rec_runs_user_created ON public.recommendation_runs (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.recommendation_hard_filter_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recommendation_run_id uuid NOT NULL REFERENCES public.recommendation_runs(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.insurance_products(id) ON DELETE RESTRICT,
  eligible boolean NOT NULL,
  suitable boolean NOT NULL,
  reasons text[] NOT NULL DEFAULT ARRAY[]::text[],
  CONSTRAINT uq_rec_filter_product UNIQUE (recommendation_run_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.recommendation_candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recommendation_run_id uuid NOT NULL REFERENCES public.recommendation_runs(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.insurance_products(id) ON DELETE RESTRICT,
  rank_position integer NOT NULL CHECK (rank_position >= 1),
  suitability_summary text NOT NULL,
  why_recommended text[] NOT NULL DEFAULT ARRAY[]::text[],
  exclusions_to_note text[] NOT NULL DEFAULT ARRAY[]::text[],
  uncertainty_notices text[] NOT NULL DEFAULT ARRAY[]::text[],
  CONSTRAINT uq_rec_candidate_rank UNIQUE (recommendation_run_id, rank_position),
  CONSTRAINT fk_candidate_passed_hard_filter FOREIGN KEY (recommendation_run_id, product_id)
    REFERENCES public.recommendation_hard_filter_results(recommendation_run_id, product_id)
    ON DELETE CASCADE
);

-- Enforce that ML-ranked recommendation_candidates CANNOT contain ineligible or unsuitable products!
CREATE OR REPLACE FUNCTION public.enforce_eligible_recommendation_candidate()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_eligible boolean;
  v_suitable boolean;
BEGIN
  SELECT eligible, suitable INTO v_eligible, v_suitable
  FROM public.recommendation_hard_filter_results
  WHERE recommendation_run_id = NEW.recommendation_run_id
    AND product_id = NEW.product_id;

  IF NOT FOUND OR v_eligible IS NOT TRUE OR v_suitable IS NOT TRUE THEN
    RAISE EXCEPTION 'Suitability gate violation: ineligible/unsuitable product % cannot be ranked as recommendation.', NEW.product_id
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_eligible_candidate ON public.recommendation_candidates;
CREATE TRIGGER trg_enforce_eligible_candidate
  BEFORE INSERT OR UPDATE ON public.recommendation_candidates
  FOR EACH ROW EXECUTE FUNCTION public.enforce_eligible_recommendation_candidate();

CREATE TABLE IF NOT EXISTS public.recommendation_audit_findings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  audit_run_code text UNIQUE NOT NULL,
  recommendation_run_id uuid NOT NULL REFERENCES public.recommendation_runs(id) ON DELETE CASCADE,
  customer_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  challenge_reason text NOT NULL,
  hard_filters_passed_count integer NOT NULL CHECK (hard_filters_passed_count >= 0),
  hard_filters_failed_count integer NOT NULL CHECK (hard_filters_failed_count >= 0),
  disposition text NOT NULL DEFAULT 'pending_audit' CHECK (
    disposition IN ('pending_audit', 'confirmed_deterministic', 'rule_review_escalated', 'flagged_unknown')
  ),
  reviewer_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewer_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_rec_audit_updated_at
  BEFORE UPDATE ON public.recommendation_audit_findings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Advisors & Verification Lifecycle (`ADV-002`, `OPS-002`)
CREATE TABLE IF NOT EXISTS public.advisors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advisor_code text UNIQUE NOT NULL,
  user_id uuid UNIQUE REFERENCES public.users(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  contact_email citext NOT NULL,
  city_region text NOT NULL,
  credential_reference text NOT NULL,
  verification_stage public.advisor_verification_stage NOT NULL DEFAULT 'draft',
  checklist_reviewed boolean NOT NULL DEFAULT false,
  last_decision_reason text,
  specializations text[] NOT NULL DEFAULT ARRAY[]::text[],
  languages public.supported_locale[] NOT NULL DEFAULT ARRAY['en']::public.supported_locale[],
  years_experience integer NOT NULL CHECK (years_experience BETWEEN 0 AND 70),
  guidance_approach text NOT NULL DEFAULT '',
  synthetic_bio text NOT NULL DEFAULT '',
  submitted_at timestamptz,
  verified_at timestamptz,
  is_synthetic_fixture boolean NOT NULL DEFAULT false,
  data_origin public.data_origin NOT NULL DEFAULT 'synthetic_demo',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_advisors_updated_at
  BEFORE UPDATE ON public.advisors
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS ix_advisors_verification_stage ON public.advisors (verification_stage);

-- Non-overlapping IST/UTC advisor availability windows enforced in PostgreSQL via btree_gist!
CREATE TABLE IF NOT EXISTS public.advisor_availability_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_code text UNIQUE NOT NULL,
  advisor_id uuid NOT NULL REFERENCES public.advisors(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  is_booked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_slot_window CHECK (ends_at > starts_at),
  CONSTRAINT excl_no_overlapping_advisor_slots EXCLUDE USING gist (
    advisor_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  )
);

CREATE TRIGGER trg_advisor_slots_updated_at
  BEFORE UPDATE ON public.advisor_availability_slots
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS ix_advisor_slots_open ON public.advisor_availability_slots (advisor_id, is_booked, starts_at);

-- Transactional appointments + strict single active booking per slot + verified advisor guard
CREATE TABLE IF NOT EXISTS public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_code text UNIQUE NOT NULL,
  customer_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  advisor_id uuid NOT NULL REFERENCES public.advisors(id) ON DELETE RESTRICT,
  slot_id uuid NOT NULL REFERENCES public.advisor_availability_slots(id) ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status public.appointment_status NOT NULL DEFAULT 'requested',
  connection_status text NOT NULL DEFAULT 'request_submitted',
  meeting_mode public.appointment_meeting_mode NOT NULL DEFAULT 'video_preview',
  topic text NOT NULL DEFAULT 'Life protection planning session',
  preferred_language public.supported_locale NOT NULL DEFAULT 'en',
  customer_notes text NOT NULL DEFAULT '',
  -- Explicit customer sharing flags (advisor portal brief redacts unshared items!)
  share_financial_gap_summary boolean NOT NULL DEFAULT false,
  share_horizon_and_dependents boolean NOT NULL DEFAULT false,
  share_shortlisted_plans boolean NOT NULL DEFAULT false,
  shortlisted_product_ids text[] NOT NULL DEFAULT ARRAY[]::text[],
  shared_gap_snapshot_text text,
  shared_horizon_snapshot_text text,
  conflict_state text NOT NULL DEFAULT 'none' CHECK (
    conflict_state IN ('none', 'slot_409_contention', 'advisor_suspended_reassignment')
  ),
  cancellation_reason text,
  reminder_enabled boolean NOT NULL DEFAULT true,
  is_synthetic_fixture boolean NOT NULL DEFAULT false,
  data_origin public.data_origin NOT NULL DEFAULT 'live_verified',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_appointments_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Partial unique index enforces zero double booking at database transaction boundary (SQLSTATE 23505 -> HTTP 409)
CREATE UNIQUE INDEX IF NOT EXISTS ux_active_slot_booking
  ON public.appointments (slot_id)
  WHERE status IN ('requested', 'confirmed', 'rescheduled');

CREATE INDEX IF NOT EXISTS ix_appointments_customer ON public.appointments (customer_user_id, starts_at DESC);
CREATE INDEX IF NOT EXISTS ix_appointments_advisor ON public.appointments (advisor_id, starts_at DESC);

-- Prevent booking unverified/pending/suspended advisors (`ADV-002` / `OPS-002`)
CREATE OR REPLACE FUNCTION public.enforce_verified_advisor_booking()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_stage public.advisor_verification_stage;
BEGIN
  IF NEW.status IN ('requested', 'confirmed', 'rescheduled') AND (TG_OP = 'INSERT' OR NEW.advisor_id IS DISTINCT FROM OLD.advisor_id) THEN
    SELECT verification_stage INTO v_stage
    FROM public.advisors
    WHERE id = NEW.advisor_id;

    IF NOT FOUND OR v_stage <> 'verified'::public.advisor_verification_stage THEN
      RAISE EXCEPTION 'Advisor % is not verified (`%`); public booking acceptance is locked.', NEW.advisor_id, COALESCE(v_stage::text, 'missing')
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_verified_advisor_booking ON public.appointments;
CREATE TRIGGER trg_enforce_verified_advisor_booking
  BEFORE INSERT OR UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_verified_advisor_booking();

CREATE TABLE IF NOT EXISTS public.appointment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.advisor_follow_ups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  follow_up_code text UNIQUE NOT NULL,
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  advisor_id uuid NOT NULL REFERENCES public.advisors(id) ON DELETE CASCADE,
  customer_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  due_at timestamptz NOT NULL,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed')),
  consultation_outcome text NOT NULL CHECK (
    consultation_outcome IN ('guidance_completed', 'follow_up_needed', 'refer_to_needs_recheck', 'policy_review_pending')
  ),
  summary_text text NOT NULL,
  recommended_customer_action text NOT NULL,
  private_internal_note text NOT NULL DEFAULT '',
  customer_visible_draft text NOT NULL DEFAULT '',
  share_follow_up_with_customer boolean NOT NULL DEFAULT false,
  delivery_status text NOT NULL DEFAULT 'private_note_only' CHECK (
    delivery_status IN ('private_note_only', 'draft_not_sent_local_preview', 'queued_live_outbox')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_advisor_followups_updated_at
  BEFORE UPDATE ON public.advisor_follow_ups
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.feedback_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feedback_code text UNIQUE NOT NULL,
  source_portal text NOT NULL CHECK (source_portal IN ('customer', 'advisor')),
  submitter_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('ux', 'suitability_clarity', 'scheduling', 'language_parity')),
  summary text NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'acknowledged', 'resolved')),
  triage_note text NOT NULL DEFAULT '',
  data_origin public.data_origin NOT NULL DEFAULT 'synthetic_demo',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_feedback_items_updated_at
  BEFORE UPDATE ON public.feedback_items
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
