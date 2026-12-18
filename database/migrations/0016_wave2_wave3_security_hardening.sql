-- NaviSuRe Migration 0016: Wave 2 & Wave 3 Security Hardening (Non-Destructive, Forward-Only)
-- Depends on: 0001..0015
-- Addresses:
--   F-14a: Restrict outbox_events INSERT strictly to service_role/ops/admin (no customer forgery)
--   F-14a: Appointment column/consent-flag governance trigger (prevents advisor flipping share_* flags,
--          cross-assigning customer/advisor IDs, or customers self-confirming/completing appointments)
--   F-14a: Expanded DPDP erasure in execute_dpdp_account_deletion() covering customer discovery,
--          PolicyLens documents, and AI history while preserving WORM audit logs
--   F-17:  Keep model_registry_entries commercial replacement consistent (idempotent repair)

-- -----------------------------------------------------------------------------
-- 1. F-14a: Prevent customers from forging arbitrary outbox_events rows via PostgREST
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS p_outbox_customer_or_admin_insert ON public.outbox_events;
CREATE POLICY p_outbox_customer_or_admin_insert ON public.outbox_events FOR INSERT WITH CHECK (
  public.navisure_is_service_role()
  OR public.navisure_is_ops_or_admin()
);

-- -----------------------------------------------------------------------------
-- 2. F-14a: Governance trigger on public.appointments protecting ownership,
--    customer sharing consent flags, and server/advisor-controlled statuses.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_appointment_column_governance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := public.navisure_current_user_id();
  v_is_customer boolean := (v_caller IS NOT NULL AND OLD.customer_user_id = v_caller);
BEGIN
  IF public.navisure_is_trusted_service_context() OR public.navisure_is_admin() THEN
    RETURN NEW;
  END IF;

  -- Neither customer nor advisor may reassign ownership or advisor linkage
  IF NEW.customer_user_id IS DISTINCT FROM OLD.customer_user_id
     OR NEW.advisor_id IS DISTINCT FROM OLD.advisor_id THEN
    RAISE EXCEPTION 'Privilege boundary violation: appointment customer_user_id and advisor_id cannot be reassigned.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Only the owning customer (or admin/service_role) may toggle sharing consent flags
  IF NOT v_is_customer AND (
    NEW.share_financial_gap_summary IS DISTINCT FROM OLD.share_financial_gap_summary
    OR NEW.share_horizon_and_dependents IS DISTINCT FROM OLD.share_horizon_and_dependents
    OR NEW.share_shortlisted_plans IS DISTINCT FROM OLD.share_shortlisted_plans
  ) THEN
    RAISE EXCEPTION 'Privilege boundary violation: only the customer may modify appointment data-sharing consent flags.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Customers cannot self-mark appointments as confirmed or completed
  IF v_is_customer
     AND NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IN ('confirmed'::public.appointment_status, 'completed'::public.appointment_status) THEN
    RAISE EXCEPTION 'Privilege boundary violation: customers cannot self-confirm or complete appointments.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_appointment_column_governance() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_appointments_column_governance ON public.appointments;
CREATE TRIGGER trg_appointments_column_governance
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_appointment_column_governance();

-- -----------------------------------------------------------------------------
-- 3. F-14a: Expanded DPDP account deletion helper (preserves WORM audit logs)
-- -----------------------------------------------------------------------------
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

  -- Cancel active customer bookings and release slots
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
        cancellation_reason = p_reason,
        customer_notes = ''
    WHERE id = v_appt.id;
    UPDATE public.advisor_availability_slots SET is_booked = false WHERE id = v_appt.slot_id;
  END LOOP;

  -- Scrub notes on historical appointments and revoke sharing flags
  UPDATE public.appointments
  SET customer_notes = '',
      share_financial_gap_summary = false,
      share_horizon_and_dependents = false,
      share_shortlisted_plans = false
  WHERE customer_user_id = p_user_id;

  -- Revoke all active DPDP consents
  UPDATE public.customer_consents
  SET granted = false, revoked_at = now()
  WHERE user_id = p_user_id AND granted = true;

  -- Erase customer discovery PII and child records
  DELETE FROM public.customer_dependents WHERE user_id = p_user_id;
  DELETE FROM public.customer_income_streams WHERE user_id = p_user_id;
  DELETE FROM public.customer_expense_items WHERE user_id = p_user_id;
  DELETE FROM public.customer_assets WHERE user_id = p_user_id;
  DELETE FROM public.customer_liabilities WHERE user_id = p_user_id;
  DELETE FROM public.customer_goals WHERE user_id = p_user_id;
  DELETE FROM public.customer_existing_covers WHERE user_id = p_user_id;
  DELETE FROM public.customer_discovery_snapshots WHERE user_id = p_user_id;
  DELETE FROM public.customer_profiles WHERE user_id = p_user_id;

  -- Erase customer-owned PolicyLens uploaded documents and derived artifacts
  DELETE FROM public.policy_claim_verifications
  WHERE document_id IN (SELECT id FROM public.policy_documents WHERE owner_user_id = p_user_id);
  DELETE FROM public.evidence_chunks
  WHERE document_id IN (SELECT id FROM public.policy_documents WHERE owner_user_id = p_user_id);
  DELETE FROM public.policy_document_sections
  WHERE document_id IN (SELECT id FROM public.policy_documents WHERE owner_user_id = p_user_id);
  DELETE FROM public.policy_documents WHERE owner_user_id = p_user_id;

  -- Erase customer-owned AI conversations, messages, checkpoints, and tool records
  DELETE FROM public.ai_tool_execution_records WHERE owner_user_id = p_user_id;
  DELETE FROM public.ai_checkpoints WHERE owner_user_id = p_user_id;
  DELETE FROM public.ai_messages
  WHERE conversation_id IN (SELECT id FROM public.ai_conversations WHERE owner_user_id = p_user_id);
  DELETE FROM public.ai_conversations WHERE owner_user_id = p_user_id;

  -- Anonymize core user record while keeping FK integrity for immutable WORM audit logs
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

REVOKE ALL ON FUNCTION public.execute_dpdp_account_deletion(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.execute_dpdp_account_deletion(uuid, text) TO service_role;

-- -----------------------------------------------------------------------------
-- 4. F-17: Idempotently block/remove mislabeled legacy layoutlmv3-base seed row
-- -----------------------------------------------------------------------------
DELETE FROM public.model_registry_entries
WHERE model_id = 'microsoft/layoutlmv3-base'
  AND EXISTS (
    SELECT 1 FROM public.model_registry_entries WHERE model_id = 'impira/layoutlm-document-qa'
  );
