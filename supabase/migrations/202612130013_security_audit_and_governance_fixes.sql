-- NaviSuRe Migration 0013: Audit Remediation — Anon Capabilities, Budget Status, Seed License, Scoped Ingestion & Atomic Booking/DPDP RPCs
-- Depends on: 0001..0012

-- 1. Allow anonymous pre-auth clients to read public platform capability flags
GRANT SELECT ON public.global_platform_config TO anon;

-- 2. Allow authentic 'budget_not_provided' status without coercing to 'stretched'
ALTER TABLE public.financial_calculation_runs
  DROP CONSTRAINT IF EXISTS financial_calculation_runs_affordability_status_check;

ALTER TABLE public.financial_calculation_runs
  ADD CONSTRAINT financial_calculation_runs_affordability_status_check
  CHECK (affordability_status IN ('within_budget', 'stretched', 'exceeds_budget', 'budget_not_provided'));

-- 3. Correct LayoutLMv3 non-commercial license metadata in existing registries
UPDATE public.model_registry_entries
SET
  license_name = 'cc-by-nc-sa-4.0',
  notes = 'NON-COMMERCIAL LICENSE (cc-by-nc-sa-4.0) — blocked from commercial fine-tuning or serving (HTTP 403).'
WHERE model_id = 'microsoft/layoutlmv3-base';

-- 4. Track exact ingested product and version on Olostep ingestion_jobs so publish is scoped per-product
ALTER TABLE public.ingestion_jobs
  ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES public.insurance_products(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS product_version_id uuid REFERENCES public.product_versions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS ix_ingestion_jobs_product ON public.ingestion_jobs (product_id, product_version_id);

-- 5. Atomic single-transaction appointment reschedule & slot swap RPC
CREATE OR REPLACE FUNCTION public.reschedule_advisor_slot(
  p_customer_user_id uuid,
  p_appointment_id text,
  p_new_slot_id text,
  p_reason text DEFAULT 'Customer rescheduled session'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_appt RECORD;
  v_new_slot RECORD;
BEGIN
  IF p_customer_user_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated customer user required.' USING ERRCODE = 'insufficient_privilege';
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

  -- Release previous slot row cleanly inside this same ACID transaction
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

-- 6. Atomic single-transaction appointment cancellation & slot release RPC
CREATE OR REPLACE FUNCTION public.cancel_advisor_appointment(
  p_customer_user_id uuid,
  p_appointment_id text,
  p_reason text DEFAULT 'Customer cancelled session'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_appt RECORD;
BEGIN
  IF p_customer_user_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated customer user required.' USING ERRCODE = 'insufficient_privilege';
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

-- 7. Genuine DPDP account deletion fulfillment helper (cancels bookings, revokes consents, anonymizes user)
CREATE OR REPLACE FUNCTION public.execute_dpdp_account_deletion(
  p_user_id uuid,
  p_reason text DEFAULT 'DPDP erasure fulfilled cleanly'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_appt RECORD;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Target user UUID required.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  FOR v_appt IN
    SELECT id, slot_id
    FROM public.appointments
    WHERE customer_user_id = p_user_id
      AND status IN ('requested', 'confirmed', 'rescheduled')
    FOR UPDATE
  LOOP
    UPDATE public.appointments
    SET status = 'cancelled',
        connection_status = 'cancelled_by_dpdp_deletion',
        cancellation_reason = p_reason
    WHERE id = v_appt.id;
    UPDATE public.advisor_availability_slots SET is_booked = false WHERE id = v_appt.slot_id;
  END LOOP;

  UPDATE public.customer_consents
  SET granted = false, revoked_at = now()
  WHERE user_id = p_user_id AND granted = true;

  UPDATE public.users
  SET
    full_name = 'Deleted User',
    email = 'deleted-' || p_user_id::text || '@redacted.navisure.local',
    city_band = '',
    account_status = 'deactivated'
  WHERE id = p_user_id;

  UPDATE public.privacy_requests
  SET status = 'completed', resolved_at = now(), notes = COALESCE(NULLIF(notes, ''), p_reason)
  WHERE user_id = p_user_id AND request_type = 'account_deletion' AND status = 'requested';

  INSERT INTO public.outbox_events (
    idempotency_key, aggregate_type, aggregate_id, event_type, channel,
    template_key, recipient_user_id, payload
  )
  VALUES (
    'dpdp-del-' || p_user_id::text,
    'privacy_request',
    p_user_id,
    'consent.revoked',
    'in_app',
    'dpdp_erasure_completed_v1',
    p_user_id,
    jsonb_build_object('workflow_key', 'consent_revoked', 'erased_user_id', p_user_id::text)
  )
  ON CONFLICT (idempotency_key) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.reschedule_advisor_slot(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reschedule_advisor_slot(uuid, text, text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.cancel_advisor_appointment(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_advisor_appointment(uuid, text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.execute_dpdp_account_deletion(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.execute_dpdp_account_deletion(uuid, text) TO service_role;
