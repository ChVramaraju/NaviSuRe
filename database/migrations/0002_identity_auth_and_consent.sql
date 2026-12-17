-- NaviSuRe Migration 0002: Identity, Roles, Authentication Profiles & Granular Consent Ledger
-- Depends on: 0001_extensions_and_enums.sql

-- Note: In Supabase cloud/CLI, `auth.users` already exists natively.
-- Disposable standalone PostgreSQL test runs create an `auth.users` table fixture beforehand.

CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  external_fixture_code text UNIQUE,
  email citext UNIQUE NOT NULL,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 120),
  city_band text,
  preferred_locale public.supported_locale NOT NULL DEFAULT 'en',
  theme_preference public.theme_preference NOT NULL DEFAULT 'system',
  account_status public.account_status NOT NULL DEFAULT 'active',
  suspension_reason text,
  verified_methods text[] NOT NULL DEFAULT ARRAY[]::text[]
    CHECK (verified_methods <@ ARRAY['email_password', 'email_otp', 'mobile_otp', 'google_oauth']::text[]),
  platform_privacy_acknowledged boolean NOT NULL DEFAULT false,
  platform_acknowledged_at timestamptz,
  retirement_age integer CHECK (retirement_age IS NULL OR (retirement_age BETWEEN 40 AND 85)),
  preferred_policy_duration_years integer CHECK (
    preferred_policy_duration_years IS NULL OR (preferred_policy_duration_years BETWEEN 5 AND 50)
  ),
  is_synthetic_fixture boolean NOT NULL DEFAULT false,
  data_origin public.data_origin NOT NULL DEFAULT 'live_verified',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS ix_users_status_locale ON public.users (account_status, preferred_locale);
CREATE INDEX IF NOT EXISTS ix_users_synthetic ON public.users (is_synthetic_fixture) WHERE is_synthetic_fixture = true;

-- Server-owned authoritative role assignments (never trust client-writable metadata!)
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'customer',
  is_active boolean NOT NULL DEFAULT true,
  assigned_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  assigned_reason text NOT NULL DEFAULT 'Initial customer provisioning',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_user_role UNIQUE (user_id, role)
);

CREATE TRIGGER trg_user_roles_updated_at
  BEFORE UPDATE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS ix_user_roles_user_active ON public.user_roles (user_id, is_active);
CREATE INDEX IF NOT EXISTS ix_user_roles_admin_active ON public.user_roles (role, is_active) WHERE role = 'admin' AND is_active = true;

-- Canonical 8 ConsentPurpose definitions & versioning
CREATE TABLE IF NOT EXISTS public.consent_templates (
  purpose public.consent_purpose PRIMARY KEY,
  version text NOT NULL,
  required_explicit_grant boolean NOT NULL DEFAULT true,
  capability_locked boolean NOT NULL DEFAULT false,
  capability_lock_reason text,
  dpdp_summary text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_consent_templates_updated_at
  BEFORE UPDATE ON public.consent_templates
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Customer per-purpose current consent state
CREATE TABLE IF NOT EXISTS public.customer_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  purpose public.consent_purpose NOT NULL REFERENCES public.consent_templates(purpose),
  template_version text NOT NULL,
  granted boolean NOT NULL DEFAULT false,
  source_surface text NOT NULL DEFAULT 'onboarding_consent',
  granted_at timestamptz,
  revoked_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_customer_consent_purpose UNIQUE (user_id, purpose)
);

CREATE TRIGGER trg_customer_consents_updated_at
  BEFORE UPDATE ON public.customer_consents
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS ix_customer_consents_user_granted ON public.customer_consents (user_id, purpose, granted);

-- Append-only consent change history (SEC-003 DPDP ledger)
CREATE TABLE IF NOT EXISTS public.customer_consent_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  purpose public.consent_purpose NOT NULL REFERENCES public.consent_templates(purpose),
  action text NOT NULL CHECK (action IN ('granted', 'revoked', 'version_acknowledged')),
  template_version text NOT NULL,
  source_surface text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_consent_events_user_created ON public.customer_consent_events (user_id, created_at DESC);

-- DPDP Data Export & Account Deletion Requests (SEC-003 / OPS-003)
CREATE TABLE IF NOT EXISTS public.privacy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  request_type text NOT NULL CHECK (request_type IN ('dpdp_export', 'account_deletion')),
  status text NOT NULL CHECK (status IN ('requested', 'in_review', 'completed', 'withdrawn', 'rejected')),
  confirmation_phrase_verified boolean NOT NULL DEFAULT false,
  sla_due_at timestamptz NOT NULL DEFAULT (now() + interval '15 days'),
  resolved_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_privacy_requests_updated_at
  BEFORE UPDATE ON public.privacy_requests
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS ix_privacy_requests_user_status ON public.privacy_requests (user_id, status);
