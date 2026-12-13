-- NaviSuRe Migration 0008: Notifications, Transactional Outbox, WORM Audit Logs, Model Registry & AI Checkpoints
-- Depends on: 0007_recommendations_advisors_and_appointments.sql

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  email_enabled boolean NOT NULL DEFAULT true,
  in_app_enabled boolean NOT NULL DEFAULT true,
  sms_fallback_enabled boolean NOT NULL DEFAULT false,
  whatsapp_enabled boolean NOT NULL DEFAULT false,
  whatsapp_provider_supported boolean NOT NULL DEFAULT false CHECK (whatsapp_provider_supported = false OR whatsapp_enabled IN (true, false)),
  quiet_hours_start time NOT NULL DEFAULT '22:00'::time,
  quiet_hours_end time NOT NULL DEFAULT '08:00'::time,
  max_per_week integer NOT NULL DEFAULT 7 CHECK (max_per_week BETWEEN 0 AND 21),
  opted_out_all boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_notification_prefs_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (
    category IN ('appointment', 'recommendation', 'financial_intelligence', 'policylens', 'consent', 'advisor_practice')
  ),
  title text NOT NULL,
  summary text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  deep_link_href text,
  deep_link_label text,
  is_critical_security_or_consent boolean NOT NULL DEFAULT false,
  data_origin public.data_origin NOT NULL DEFAULT 'live_verified',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_notifications_user_read ON public.notifications (user_id, is_read, created_at DESC);

-- Transactional Outbox & Signed Webhook Idempotency (`OPS-001`, `OPS-002`)
CREATE TABLE IF NOT EXISTS public.outbox_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text UNIQUE NOT NULL,
  aggregate_type text NOT NULL,
  aggregate_id uuid NOT NULL,
  event_type text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('in_app', 'email', 'sms', 'whatsapp', 'google_calendar')),
  template_key text NOT NULL,
  recipient_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status public.outbox_status NOT NULL DEFAULT 'pending',
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  next_retry_at timestamptz,
  dead_letter_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_outbox_events_updated_at
  BEFORE UPDATE ON public.outbox_events
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS ix_outbox_status_retry ON public.outbox_events (status, next_retry_at);

CREATE TABLE IF NOT EXISTS public.webhook_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  external_event_id text NOT NULL,
  idempotency_key text UNIQUE NOT NULL,
  signature_verified boolean NOT NULL,
  http_status integer,
  payload_hash text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

-- WORM Append-Only Security & Governance Audit Logs (`ADM-19` / `OPS-003`)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  actor_role public.app_role NOT NULL,
  actor_name text NOT NULL,
  category text NOT NULL CHECK (
    category IN (
      'advisor_verification',
      'catalog_publication',
      'eligibility_rule',
      'appointment_mediation',
      'recommendation_audit',
      'ingestion_job',
      'rbac_change',
      'platform_config',
      'consent_policy',
      'privacy_request'
    )
  ),
  action_label text NOT NULL,
  target_resource_id text NOT NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) >= 15),
  confirmation_verified boolean NOT NULL DEFAULT true CHECK (confirmation_verified = true),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_audit_logs_cat_created ON public.audit_logs (category, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_audit_logs_actor_created ON public.audit_logs (actor_role, created_at DESC);

CREATE OR REPLACE FUNCTION public.enforce_worm_audit_logs()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is strictly append-only (WORM contract); % is forbidden.', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_worm ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_worm
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_worm_audit_logs();

-- 6 Mandatory Hugging Face Model Registry & Honest Evaluation Runs (`OPS-003`)
CREATE TABLE IF NOT EXISTS public.model_registry_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id text UNIQUE NOT NULL,
  short_name text NOT NULL,
  purpose text NOT NULL,
  fine_tuning_priority text NOT NULL,
  license_name text NOT NULL,
  revision_pin text NOT NULL,
  dataset_provenance_status text NOT NULL CHECK (
    dataset_provenance_status IN ('synthetic_pipeline_only', 'labelled_dataset_pending', 'verified_held_out')
  ),
  status public.hf_model_status NOT NULL DEFAULT 'not_deployed',
  rollback_gate_ready boolean NOT NULL DEFAULT false,
  notes text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_model_registry_updated_at
  BEFORE UPDATE ON public.model_registry_entries
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.model_evaluation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_entry_id uuid NOT NULL REFERENCES public.model_registry_entries(id) ON DELETE CASCADE,
  locale public.supported_locale NOT NULL,
  eval_scope text NOT NULL CHECK (eval_scope IN ('synthetic_smoke', 'held_out_benchmark')),
  metrics_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_synthetic_only boolean NOT NULL DEFAULT true,
  evaluated_at timestamptz NOT NULL DEFAULT now()
);

-- Single-row Global Governance Config with non-bypassable ML & telephony safety locks
CREATE TABLE IF NOT EXISTS public.global_platform_config (
  config_key text PRIMARY KEY DEFAULT 'default' CHECK (config_key = 'default'),
  voice_calling_locked boolean NOT NULL DEFAULT true,
  whatsapp_otp_and_alerts_locked boolean NOT NULL DEFAULT true,
  ml_ranking_bypass_disabled boolean NOT NULL DEFAULT true CHECK (ml_ranking_bypass_disabled = true),
  maintenance_banner_enabled boolean NOT NULL DEFAULT false,
  maintenance_banner_message text NOT NULL DEFAULT '',
  weekly_notification_cap integer NOT NULL DEFAULT 7 CHECK (weekly_notification_cap BETWEEN 1 AND 21),
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_global_platform_config_updated_at
  BEFORE UPDATE ON public.global_platform_config
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Transactional Atomic Booking Function (Locks slot row + verifies advisor + logs + outbox)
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
SET search_path = public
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

-- Strictly isolated AI conversation threads, messages, LangGraph checkpoints & tool records
CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  persona text NOT NULL CHECK (persona IN ('unified_advisor', 'navisure_ai', 'policylens_ai', 'advisor_ai')),
  policy_document_id uuid REFERENCES public.policy_documents(id) ON DELETE SET NULL,
  locale public.supported_locale NOT NULL DEFAULT 'en',
  title text NOT NULL DEFAULT 'NaviSuRe Session',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_policylens_doc_isolation CHECK (
    persona = 'policylens_ai' OR policy_document_id IS NULL
  )
);

CREATE TRIGGER trg_ai_conversations_updated_at
  BEFORE UPDATE ON public.ai_conversations
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'system_notice')),
  input_mode text NOT NULL DEFAULT 'text' CHECK (input_mode IN ('text', 'voice')),
  content text NOT NULL,
  citations jsonb NOT NULL DEFAULT '[]'::jsonb,
  engine_run_id uuid REFERENCES public.financial_calculation_runs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_checkpoints (
  thread_id text NOT NULL,
  checkpoint_id text NOT NULL,
  owner_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  parent_checkpoint_id text,
  checkpoint_payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (thread_id, checkpoint_id)
);

CREATE TABLE IF NOT EXISTS public.ai_tool_execution_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  owner_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tool_name text NOT NULL,
  idempotency_key text,
  status text NOT NULL CHECK (status IN ('succeeded', 'rejected', 'consent_blocked', 'failed')),
  model_id text,
  latency_ms integer CHECK (latency_ms IS NULL OR latency_ms >= 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
