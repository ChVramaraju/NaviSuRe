-- NaviSuRe Migration 0017: Fix AUDIT-H2 Consent Oracle in navisure_has_consent()
-- Depends on: 0001..0016
-- Purpose:
--   Prevent arbitrary authenticated callers from querying another user's DPDP
--   consent status via direct PostgREST RPC invocation of public.navisure_has_consent().
--   Authorized callers:
--     1. Trusted service context (service_role / direct backend session)
--     2. Caller checking their own consent (p_user_id = navisure_current_user_id())
--     3. Caller who is the assigned advisor on an appointment with p_user_id
--        (preserves advisor_consented_customer_briefs view & advisor-portal/turn)
--   All other callers receive `false` (constant non-leaking denial; avoids crashing
--   RLS policy evaluation while revealing zero information about victim consent).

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
  SELECT CASE
    WHEN p_user_id IS NULL THEN false
    WHEN NOT (
      public.navisure_is_trusted_service_context()
      OR p_user_id = public.navisure_current_user_id()
      OR (
        public.navisure_current_user_id() IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.appointments ap
          JOIN public.advisors a ON a.id = ap.advisor_id
          WHERE ap.customer_user_id = p_user_id
            AND a.user_id = public.navisure_current_user_id()
        )
      )
    ) THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.customer_consents cc
      WHERE cc.user_id = p_user_id
        AND cc.purpose = p_purpose
        AND cc.granted = true
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.navisure_has_consent(uuid, public.consent_purpose) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.navisure_has_consent(uuid, public.consent_purpose) TO authenticated, service_role;
