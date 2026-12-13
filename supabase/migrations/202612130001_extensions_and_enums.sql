-- NaviSuRe Migration 0001: Extensions & Canonical Domain Enums
-- Owner: Nikhil (Database Workstream)
-- Compatibility: Supabase PostgreSQL 15-18+ & Standard PostgreSQL 18

CREATE SCHEMA IF NOT EXISTS extensions;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- pgvector is native in Supabase PostgreSQL; local non-pgvector Windows PG18 test instances
-- detect availability cleanly via navisure_has_pgvector().
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
    CREATE EXTENSION IF NOT EXISTS vector;
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.navisure_has_pgvector()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector');
$$;

-- Canonical application roles matching packages/shared-config/src/index.ts (APP_ROLES)
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('customer', 'advisor', 'admin', 'ops');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.account_status AS ENUM (
    'active',
    'suspended',
    'pending_verification',
    'deletion_requested',
    'deactivated'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.data_origin AS ENUM ('synthetic_demo', 'mock_adapter', 'live_verified');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.supported_locale AS ENUM ('en', 'hi', 'te', 'ta', 'kn', 'ml', 'bn', 'mr', 'gu');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.theme_preference AS ENUM ('light', 'dark', 'system');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.consent_purpose AS ENUM (
    'financial_analysis',
    'ai_advisory',
    'insurance_suitability_matching',
    'policy_document_intelligence',
    'voice_calling',
    'email_notifications',
    'sms_notifications',
    'whatsapp_notifications'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.onboarding_field_status AS ENUM (
    'known',
    'zero',
    'unknown',
    'not_provided',
    'not_applicable',
    'awaiting_clarification'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.field_source_kind AS ENUM ('manual', 'ai_extracted', 'none');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.product_category AS ENUM (
    'pure_term',
    'term_return_of_premium',
    'whole_life',
    'savings_hybrid'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.provenance_tier AS ENUM (
    'officially_verified',
    'insurer_provided',
    'document_extracted',
    'indicative',
    'unknown_not_verified',
    'synthetic_demo'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.publication_state AS ENUM (
    'draft',
    'under_review',
    'published_demo',
    'published_live',
    'unpublished'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.advisor_verification_stage AS ENUM (
    'draft',
    'pending_admin_review',
    'verified',
    'rejected',
    'suspended'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.appointment_status AS ENUM (
    'requested',
    'confirmed',
    'rescheduled',
    'cancelled',
    'completed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.appointment_meeting_mode AS ENUM (
    'video_preview',
    'phone_preview',
    'in_person_preview',
    'video_live',
    'phone_live',
    'in_person_live'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.recommendation_outcome_state AS ENUM (
    'matched',
    'no_match',
    'insufficient_information'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.policylens_extraction_status AS ENUM (
    'queued',
    'extracting',
    'layout_analyzing',
    'completed',
    'failed',
    'requires_review'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.claim_verdict AS ENUM (
    'supported',
    'contradicted',
    'unknown_requires_review'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.hf_model_status AS ENUM (
    'not_deployed',
    'pretrained_evaluated',
    'fine_tuned_evaluated',
    'live'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.outbox_status AS ENUM (
    'pending',
    'processing',
    'dispatched',
    'dead_letter',
    'held_compliance_locked'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
