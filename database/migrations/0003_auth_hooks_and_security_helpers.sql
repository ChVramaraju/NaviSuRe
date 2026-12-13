-- NaviSuRe Migration 0003: Auth Provisioning, JWT Claim Helpers, Anti-Self-Escalation & Anti-Self-Lockout
-- Depends on: 0002_identity_auth_and_consent.sql

-- Safely parse PostgREST / Supabase JWT claims JSON
CREATE OR REPLACE FUNCTION public.navisure_jwt_claims()
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claims', true), '')::jsonb,
    '{}'::jsonb
  );
$$;

-- Returns true only when executing under PostgreSQL service_role / superuser migration context
CREATE OR REPLACE FUNCTION public.navisure_is_service_role()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT (
    current_user IN ('service_role', 'postgres', 'supabase_admin')
    OR COALESCE(public.navisure_jwt_claims() ->> 'role', '') = 'service_role'
  );
$$;

-- Resolve authenticated user UUID strictly from verified JWT `sub` claim (never client request payloads)
CREATE OR REPLACE FUNCTION public.navisure_current_user_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_sub text;
  v_uid uuid;
BEGIN
  v_sub := NULLIF(public.navisure_jwt_claims() ->> 'sub', '');
  IF v_sub IS NULL THEN
    RETURN NULL;
  END IF;
  BEGIN
    v_uid := v_sub::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN NULL;
  END;

  IF NOT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = v_uid AND u.account_status <> 'deactivated'
  ) THEN
    RETURN NULL;
  END IF;

  RETURN v_uid;
END;
$$;

-- Resolve authoritative highest-privilege active role from server-owned public.user_roles table
CREATE OR REPLACE FUNCTION public.navisure_current_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.role
  FROM public.user_roles r
  JOIN public.users u ON u.id = r.user_id
  WHERE r.user_id = public.navisure_current_user_id()
    AND r.is_active = true
    AND u.account_status IN ('active', 'pending_verification')
  ORDER BY CASE r.role
    WHEN 'admin' THEN 1
    WHEN 'ops' THEN 2
    WHEN 'advisor' THEN 3
    WHEN 'customer' THEN 4
  END
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.navisure_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT public.navisure_current_role() = 'admin'::public.app_role;
$$;

CREATE OR REPLACE FUNCTION public.navisure_is_ops_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT public.navisure_current_role() IN ('admin'::public.app_role, 'ops'::public.app_role);
$$;

CREATE OR REPLACE FUNCTION public.navisure_is_advisor()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT public.navisure_current_role() = 'advisor'::public.app_role;
$$;

-- Consent evaluation helper: returns true iff explicit consent is active for user + purpose
CREATE OR REPLACE FUNCTION public.navisure_has_consent(
  p_user_id uuid,
  p_purpose public.consent_purpose
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.customer_consents cc
    WHERE cc.user_id = p_user_id
      AND cc.purpose = p_purpose
      AND cc.granted = true
  );
$$;

-- Provisioning trigger on Supabase auth.users creation:
-- ALWAYS assigns least-privilege 'customer' role, ignoring any client-supplied role in raw_user_meta_data.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_full_name text;
  v_locale public.supported_locale := 'en';
  v_raw_locale text;
BEGIN
  v_full_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    split_part(COALESCE(NEW.email, 'customer@navisure.local'), '@', 1)
  );
  IF char_length(v_full_name) < 2 THEN
    v_full_name := 'NaviSuRe User';
  END IF;

  v_raw_locale := COALESCE(NEW.raw_user_meta_data ->> 'preferred_locale', 'en');
  IF v_raw_locale IN ('en', 'hi', 'te', 'ta', 'kn', 'ml', 'bn', 'mr', 'gu') THEN
    v_locale := v_raw_locale::public.supported_locale;
  END IF;

  INSERT INTO public.users (id, email, full_name, preferred_locale, data_origin)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, NEW.id::text || '@unknown.local'),
    left(v_full_name, 120),
    v_locale,
    'live_verified'
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email;

  -- Strictly force default customer role; privileged roles (`admin`, `ops`, verified `advisor`)
  -- require explicit admin/service_role provisioning after verification.
  INSERT INTO public.user_roles (user_id, role, is_active, assigned_reason)
  VALUES (NEW.id, 'customer'::public.app_role, true, 'Auth signup default customer provisioning')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Supabase Auth Custom Access Token Hook (injects server-authoritative claims into app_metadata)
CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claims jsonb;
  v_uid uuid;
  v_role public.app_role;
  v_status public.account_status;
BEGIN
  v_uid := (event ->> 'user_id')::uuid;
  v_claims := COALESCE(event -> 'claims', '{}'::jsonb);

  SELECT u.account_status INTO v_status FROM public.users u WHERE u.id = v_uid;
  SELECT r.role INTO v_role
  FROM public.user_roles r
  WHERE r.user_id = v_uid AND r.is_active = true
  ORDER BY CASE r.role WHEN 'admin' THEN 1 WHEN 'ops' THEN 2 WHEN 'advisor' THEN 3 WHEN 'customer' THEN 4 END
  LIMIT 1;

  v_claims := jsonb_set(
    v_claims,
    '{app_metadata}',
    COALESCE(v_claims -> 'app_metadata', '{}'::jsonb) || jsonb_build_object(
      'navisure_role', COALESCE(v_role::text, 'customer'),
      'account_status', COALESCE(v_status::text, 'pending_verification')
    )
  );

  RETURN jsonb_set(event, '{claims}', v_claims);
END;
$$;

-- Anti-Self-Lockout Guard on public.user_roles (blocks deactivating/demoting final active admin)
CREATE OR REPLACE FUNCTION public.enforce_user_role_governance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_remaining_admins integer;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.role = 'admin'::public.app_role AND OLD.is_active = true THEN
    IF TG_OP = 'DELETE' OR NEW.role <> 'admin'::public.app_role OR NEW.is_active = false THEN
      SELECT count(*) INTO v_remaining_admins
      FROM public.user_roles ur
      WHERE ur.role = 'admin'::public.app_role
        AND ur.is_active = true
        AND ur.id <> OLD.id;

      IF v_remaining_admins < 1 THEN
        RAISE EXCEPTION 'Anti-Self-Lockout Guard: cannot demote or remove the last active admin role (%).', OLD.user_id
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_roles_governance ON public.user_roles;
CREATE TRIGGER trg_user_roles_governance
  BEFORE UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_user_role_governance();
