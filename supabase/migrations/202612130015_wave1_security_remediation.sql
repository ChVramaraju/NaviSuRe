-- NaviSuRe Migration 0015: Wave 1 P0 Security Remediation (Non-Destructive, Forward-Only)
-- Depends on: 0001..0014
-- Addresses:
--   F-01: Supabase Cloud SECURITY DEFINER trigger bypass (navisure_is_trusted_service_context)
--   F-02: IDOR caller-UID checks in appointment RPCs (+ extensions search_path for pgcrypto)
--   F-03: Restrict anon SELECT on public.advisors to safe public columns only (no email/KYC PII)
--   F-14a: Revoke public/anon execution on custom_access_token_hook and anon on navisure_has_consent
--   NEW-03: Allow admin SELECT on public.users so p_users_admin_manage UPDATE works under RLS

-- -----------------------------------------------------------------------------
-- 1. F-01: Trusted service-context helper safe inside SECURITY DEFINER triggers
--    Unlike navisure_is_service_role(), this NEVER trusts `current_user = 'postgres'`
--    when a JWT claim is present (`authenticated` / `anon` via PostgREST or RLS).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.navisure_is_trusted_service_context()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT (
    COALESCE(public.navisure_jwt_claims() ->> 'role', '') = 'service_role'
    OR (
      current_user = 'service_role'
      AND COALESCE(public.navisure_jwt_claims() ->> 'role', '') NOT IN ('authenticated', 'anon')
    )
    OR (
      COALESCE(public.navisure_jwt_claims() ->> 'role', '') = ''
      AND session_user IN ('service_role', 'postgres', 'supabase_admin', 'pgadmin', 'navisure_app')
    )
  );
$$;

REVOKE ALL ON FUNCTION public.navisure_is_trusted_service_context() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.navisure_is_trusted_service_context() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enforce_user_column_governance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (public.navisure_is_trusted_service_context() OR public.navisure_is_admin()) THEN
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

CREATE OR REPLACE FUNCTION public.enforce_advisor_column_governance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (public.navisure_is_trusted_service_context() OR public.navisure_is_admin()) THEN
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

CREATE OR REPLACE FUNCTION public.enforce_evidence_verification_governance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.verification_status = 'verified' THEN
    IF NOT (public.navisure_is_trusted_service_context() OR public.navisure_is_admin()) THEN
      RAISE EXCEPTION 'Privilege boundary violation: only platform admin may verify extracted product evidence.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.verified_at IS NULL THEN
      NEW.verified_at := now();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. F-02: Enforce caller ownership inside all 3 SECURITY DEFINER booking RPCs
--    and include `extensions` in search_path so pgcrypto resolves on Supabase.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.book_advisor_slot(
  p_customer_user_id uuid,
  p_advisor_id uuid,
  p_slot_id uuid,
  p_topic text DEFAULT 'Life protection planning session',
  p_preferred_language public.supported_locale DEFAULT 'en',
  p_meeting_mode public.appointment_meeting_mode DEFAULT 'video_preview',
  p_customer_notes text DEFAULT '',
  p_share_gap boolean DEFAULT false,
  p_share_horizon boolean DEFAULT false,
  p_share_shortlist boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_slot RECORD;
  v_adv_stage public.advisor_verification_stage;
  v_appt_id uuid;
  v_appt_code text;
BEGIN
  IF p_customer_user_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated customer user required.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT public.navisure_is_trusted_service_context()
     AND p_customer_user_id IS DISTINCT FROM public.navisure_current_user_id() THEN
    RAISE EXCEPTION 'Privilege boundary violation: caller cannot book appointments for another customer.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT verification_stage INTO v_adv_stage
  FROM public.advisors
  WHERE id = p_advisor_id;

  IF NOT FOUND OR v_adv_stage <> 'verified'::public.advisor_verification_stage THEN
    RAISE EXCEPTION 'Advisor is not verified for public booking.' USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_slot
  FROM public.advisor_availability_slots
  WHERE id = p_slot_id AND advisor_id = p_advisor_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Availability slot does not exist for advisor.' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_slot.is_booked THEN
    RAISE EXCEPTION 'Slot already booked (409 Conflict).' USING ERRCODE = 'unique_violation';
  END IF;

  v_appt_code := 'appt-' || encode(gen_random_bytes(6), 'hex');

  INSERT INTO public.appointments (
    appointment_code,
    customer_user_id,
    advisor_id,
    slot_id,
    starts_at,
    ends_at,
    status,
    connection_status,
    meeting_mode,
    topic,
    preferred_language,
    customer_notes,
    share_financial_gap_summary,
    share_horizon_and_dependents,
    share_shortlisted_plans,
    data_origin
  )
  VALUES (
    v_appt_code,
    p_customer_user_id,
    p_advisor_id,
    p_slot_id,
    v_slot.starts_at,
    v_slot.ends_at,
    'requested',
    'request_submitted',
    p_meeting_mode,
    p_topic,
    p_preferred_language,
    COALESCE(p_customer_notes, ''),
    p_share_gap,
    p_share_horizon,
    p_share_shortlist,
    'live_verified'
  )
  RETURNING id INTO v_appt_id;

  UPDATE public.advisor_availability_slots
  SET is_booked = true
  WHERE id = p_slot_id;

  INSERT INTO public.appointment_events (appointment_id, actor_user_id, event_type, summary)
  VALUES (v_appt_id, p_customer_user_id, 'requested', 'Customer requested advisor slot cleanly.');

  INSERT INTO public.outbox_events (
    idempotency_key,
    aggregate_type,
    aggregate_id,
    event_type,
    channel,
    template_key,
    recipient_user_id,
    status,
    payload
  )
  VALUES (
    'appt-req-' || v_appt_id::text,
    'appointment',
    v_appt_id,
    'appointment.requested',
    'in_app',
    'appointment_requested_ist',
    p_customer_user_id,
    'pending',
    jsonb_build_object('appointment_code', v_appt_code, 'slot_id', p_slot_id)
  );

  RETURN v_appt_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.reschedule_advisor_slot(
  p_customer_user_id uuid,
  p_appointment_id text,
  p_new_slot_id text,
  p_reason text DEFAULT 'Customer rescheduled session'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_appt RECORD;
  v_new_slot RECORD;
BEGIN
  IF p_customer_user_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated customer user required.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT public.navisure_is_trusted_service_context()
     AND p_customer_user_id IS DISTINCT FROM public.navisure_current_user_id() THEN
    RAISE EXCEPTION 'Privilege boundary violation: caller cannot reschedule appointments for another customer.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_appt
  FROM public.appointments
  WHERE (id::text = p_appointment_id OR appointment_code = p_appointment_id)
    AND customer_user_id = p_customer_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appointment not found.' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_appt.status IN ('cancelled', 'completed') THEN
    RAISE EXCEPTION 'Cannot reschedule appointment in status %.', v_appt.status
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_new_slot
  FROM public.advisor_availability_slots
  WHERE (id::text = p_new_slot_id OR slot_code = p_new_slot_id)
    AND advisor_id = v_appt.advisor_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target advisor slot not found.' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_new_slot.is_booked THEN
    RAISE EXCEPTION 'Target advisor slot is already booked.' USING ERRCODE = 'unique_violation';
  END IF;

  PERFORM id FROM public.advisor_availability_slots WHERE id = v_appt.slot_id FOR UPDATE;
  UPDATE public.advisor_availability_slots SET is_booked = false WHERE id = v_appt.slot_id;
  UPDATE public.advisor_availability_slots SET is_booked = true WHERE id = v_new_slot.id;

  UPDATE public.appointments
  SET
    slot_id = v_new_slot.id,
    starts_at = v_new_slot.starts_at,
    ends_at = v_new_slot.ends_at,
    status = 'rescheduled',
    connection_status = 'reschedule_confirmed'
  WHERE id = v_appt.id;

  INSERT INTO public.appointment_events (appointment_id, actor_user_id, event_type, summary)
  VALUES (v_appt.id, p_customer_user_id, 'customer_rescheduled', COALESCE(NULLIF(trim(p_reason), ''), 'Customer rescheduled session'));

  INSERT INTO public.outbox_events (
    idempotency_key, aggregate_type, aggregate_id, event_type, channel,
    template_key, recipient_user_id, payload
  )
  VALUES (
    'appt-resch-' || v_appt.id::text || '-' || v_new_slot.id::text,
    'appointment',
    v_appt.id,
    'appointment.rescheduled',
    'email',
    'appointment_rescheduled_v1',
    p_customer_user_id,
    jsonb_build_object(
      'appointment_code', v_appt.appointment_code,
      'starts_at', v_new_slot.starts_at,
      'ends_at', v_new_slot.ends_at
    )
  )
  ON CONFLICT (idempotency_key) DO NOTHING;

  RETURN jsonb_build_object(
    'id', v_appt.id::text,
    'appointment_code', v_appt.appointment_code,
    'slot_id', v_new_slot.id::text,
    'starts_at', v_new_slot.starts_at,
    'ends_at', v_new_slot.ends_at,
    'status', 'rescheduled'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_advisor_appointment(
  p_customer_user_id uuid,
  p_appointment_id text,
  p_reason text DEFAULT 'Customer cancelled session'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_appt RECORD;
BEGIN
  IF p_customer_user_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated customer user required.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT public.navisure_is_trusted_service_context()
     AND p_customer_user_id IS DISTINCT FROM public.navisure_current_user_id() THEN
    RAISE EXCEPTION 'Privilege boundary violation: caller cannot cancel appointments for another customer.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_appt
  FROM public.appointments
  WHERE (id::text = p_appointment_id OR appointment_code = p_appointment_id)
    AND customer_user_id = p_customer_user_id
    AND status IN ('requested', 'confirmed', 'rescheduled')
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active appointment not found.' USING ERRCODE = 'no_data_found';
  END IF;

  UPDATE public.appointments
  SET
    status = 'cancelled',
    connection_status = 'cancelled_by_customer',
    cancellation_reason = COALESCE(NULLIF(trim(p_reason), ''), 'Customer cancelled session')
  WHERE id = v_appt.id;

  UPDATE public.advisor_availability_slots
  SET is_booked = false
  WHERE id = v_appt.slot_id;

  INSERT INTO public.appointment_events (appointment_id, actor_user_id, event_type, summary)
  VALUES (v_appt.id, p_customer_user_id, 'customer_cancelled', COALESCE(NULLIF(trim(p_reason), ''), 'Customer cancelled session'));

  INSERT INTO public.outbox_events (
    idempotency_key, aggregate_type, aggregate_id, event_type, channel,
    template_key, recipient_user_id, payload
  )
  VALUES (
    'appt-cancel-' || v_appt.id::text,
    'appointment',
    v_appt.id,
    'appointment.cancelled',
    'email',
    'appointment_cancelled_v1',
    p_customer_user_id,
    jsonb_build_object('appointment_code', v_appt.appointment_code)
  )
  ON CONFLICT (idempotency_key) DO NOTHING;

  RETURN jsonb_build_object(
    'id', v_appt.id::text,
    'appointment_code', v_appt.appointment_code,
    'slot_id', v_appt.slot_id::text,
    'status', 'cancelled'
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. F-03: Restrict anon SELECT on public.advisors to public directory columns
--    Blocks unauthenticated access to contact_email, user_id, credential_reference,
--    last_decision_reason, and KYC document metadata while preserving /advisors
--    and p_slots_read via navisure_advisor_slot_visible().
-- -----------------------------------------------------------------------------
REVOKE SELECT ON public.advisors FROM anon;
GRANT SELECT (
  id,
  advisor_code,
  full_name,
  city_region,
  verification_stage,
  specializations,
  languages,
  years_experience,
  guidance_approach,
  synthetic_bio,
  is_synthetic_fixture
) ON public.advisors TO anon;

-- Narrowly scoped SECURITY DEFINER helper so p_slots_read can evaluate whether
-- an advisor's slots are visible (verified advisor or caller's own advisor row)
-- without granting anon SELECT on public.advisors.user_id, KYC, or contact PII.
CREATE OR REPLACE FUNCTION public.navisure_advisor_slot_visible(p_advisor_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_advisor_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.advisors a
    WHERE a.id = p_advisor_id
      AND (
        a.verification_stage = 'verified'::public.advisor_verification_stage
        OR (
          public.navisure_current_user_id() IS NOT NULL
          AND a.user_id = public.navisure_current_user_id()
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.navisure_advisor_slot_visible(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.navisure_advisor_slot_visible(uuid) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS p_slots_read ON public.advisor_availability_slots;
CREATE POLICY p_slots_read ON public.advisor_availability_slots FOR SELECT USING (
  public.navisure_is_service_role()
  OR public.navisure_is_ops_or_admin()
  OR public.navisure_advisor_slot_visible(advisor_id)
);

-- Scope p_slots_advisor_write to authenticated/service_role so anon SELECTs
-- never evaluate its EXISTS subquery against restricted public.advisors.user_id.
DROP POLICY IF EXISTS p_slots_advisor_write ON public.advisor_availability_slots;
CREATE POLICY p_slots_advisor_write ON public.advisor_availability_slots FOR ALL
  TO authenticated, service_role
  USING (public.navisure_is_service_role() OR EXISTS (
    SELECT 1 FROM public.advisors a WHERE a.id = advisor_id AND a.user_id = public.navisure_current_user_id()
  ))
  WITH CHECK (public.navisure_is_service_role() OR EXISTS (
    SELECT 1 FROM public.advisors a WHERE a.id = advisor_id AND a.user_id = public.navisure_current_user_id()
  ));

-- -----------------------------------------------------------------------------
-- 4. Lock down SECURITY DEFINER oracle/hook RPCs
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.custom_access_token_hook(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) TO service_role;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin') THEN
    GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) TO supabase_auth_admin;
  END IF;
END
$$;

REVOKE ALL ON FUNCTION public.navisure_has_consent(uuid, public.consent_purpose) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.navisure_has_consent(uuid, public.consent_purpose) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. NEW-03: Enable admin SELECT on public.users so p_users_admin_manage works
--    (Without SELECT visibility, PostgreSQL silently matches 0 rows on UPDATE.)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS p_users_select ON public.users;
CREATE POLICY p_users_select ON public.users FOR SELECT USING (
  public.navisure_is_service_role()
  OR public.navisure_is_admin()
  OR id = public.navisure_current_user_id()
);
