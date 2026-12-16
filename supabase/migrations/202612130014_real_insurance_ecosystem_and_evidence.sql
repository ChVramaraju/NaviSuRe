-- NaviSuRe Migration 0014: Real-World Indian Insurer Profiles, Full Product Attributes & Field-Level Extraction Evidence
-- Depends on: 0001..0013
-- Additive & backward-compatible with existing synthetic fixtures, customer data, and RLS boundaries.

-- 1. Extend public.insurers with official Indian insurer directory, contact, logo, and verification timestamps
DO $$
DECLARE
  v_con text;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
    WHERE c.conrelid = 'public.insurers'::regclass
      AND c.contype = 'c'
      AND a.attname IN ('category', 'readiness_state')
  LOOP
    EXECUTE format('ALTER TABLE public.insurers DROP CONSTRAINT IF EXISTS %I;', v_con);
  END LOOP;
END
$$;

ALTER TABLE public.insurers
  ADD CONSTRAINT ck_insurers_category
    CHECK (category IN ('india_readiness_slot', 'synthetic_demo_insurer', 'official_indian_insurer')),
  ADD CONSTRAINT ck_insurers_readiness_state
    CHECK (
      readiness_state IN (
        'pending_stage_4_partner_agreement',
        'synthetic_preview_active',
        'on_hold',
        'live_active',
        'verified_live'
      )
    );

ALTER TABLE public.insurers
  ADD COLUMN IF NOT EXISTS legal_name text,
  ADD COLUMN IF NOT EXISTS brand_name text,
  ADD COLUMN IF NOT EXISTS website_url text,
  ADD COLUMN IF NOT EXISTS customer_service_summary text,
  ADD COLUMN IF NOT EXISTS contact_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS company_description text,
  ADD COLUMN IF NOT EXISTS logo_asset_url text,
  ADD COLUMN IF NOT EXISTS source_urls text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

-- 2. Extend public.product_versions with genuine Indian policy attributes (nullable where unverified; never fake zero)
ALTER TABLE public.product_versions
  ADD COLUMN IF NOT EXISTS uin text,
  ADD COLUMN IF NOT EXISTS product_type text,
  ADD COLUMN IF NOT EXISTS plan_variant text,
  ADD COLUMN IF NOT EXISTS brochure_url text,
  ADD COLUMN IF NOT EXISTS policy_wording_url text,
  ADD COLUMN IF NOT EXISTS prospectus_url text,
  ADD COLUMN IF NOT EXISTS pid_url text,
  ADD COLUMN IF NOT EXISTS archived_document_path text,
  ADD COLUMN IF NOT EXISTS archived_document_checksum text,
  ADD COLUMN IF NOT EXISTS max_maturity_age integer CHECK (max_maturity_age IS NULL OR (max_maturity_age BETWEEN 18 AND 100)),
  ADD COLUMN IF NOT EXISTS premium_payment_term_summary text,
  ADD COLUMN IF NOT EXISTS premium_payment_frequencies text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS premium_payment_options text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS death_benefit_summary text,
  ADD COLUMN IF NOT EXISTS maturity_benefit_summary text,
  ADD COLUMN IF NOT EXISTS survival_benefit_summary text,
  ADD COLUMN IF NOT EXISTS guaranteed_benefits_summary text,
  ADD COLUMN IF NOT EXISTS non_guaranteed_benefits_summary text,
  ADD COLUMN IF NOT EXISTS bonus_info text,
  ADD COLUMN IF NOT EXISTS riders_available jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS rider_eligibility_summary text,
  ADD COLUMN IF NOT EXISTS conditions_summary text,
  ADD COLUMN IF NOT EXISTS surrender_provisions text,
  ADD COLUMN IF NOT EXISTS loan_provisions text,
  ADD COLUMN IF NOT EXISTS grace_period_summary text,
  ADD COLUMN IF NOT EXISTS revival_conditions text,
  ADD COLUMN IF NOT EXISTS tax_information text,
  ADD COLUMN IF NOT EXISTS premium_notes text,
  ADD COLUMN IF NOT EXISTS availability_conditions text,
  ADD COLUMN IF NOT EXISTS is_quote_api_supported boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS variant_options jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS ix_product_versions_uin
  ON public.product_versions (uin)
  WHERE uin IS NOT NULL;

-- 3. Extend public.ingestion_jobs for staged extracted payloads, archived official brochures, UIN & duplicate detection
ALTER TABLE public.ingestion_jobs
  ADD COLUMN IF NOT EXISTS extracted_payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS archived_document_path text,
  ADD COLUMN IF NOT EXISTS archived_pdf_urls text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS detected_uin text,
  ADD COLUMN IF NOT EXISTS duplicate_of_product_id uuid REFERENCES public.insurance_products(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS conflict_notes text[] NOT NULL DEFAULT ARRAY[]::text[];

CREATE INDEX IF NOT EXISTS ix_ingestion_jobs_uin
  ON public.ingestion_jobs (detected_uin)
  WHERE detected_uin IS NOT NULL;

-- 4. Create field-level evidence tracking table for every extracted official product fact
CREATE TABLE IF NOT EXISTS public.product_extraction_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ingestion_job_id uuid REFERENCES public.ingestion_jobs(id) ON DELETE CASCADE,
  product_version_id uuid REFERENCES public.product_versions(id) ON DELETE CASCADE,
  source_document_id uuid REFERENCES public.policy_documents(id) ON DELETE SET NULL,
  field_key text NOT NULL,
  extracted_value_text text,
  source_url text NOT NULL,
  document_name text NOT NULL,
  page_number integer CHECK (page_number IS NULL OR page_number >= 1),
  section_ref text,
  supporting_text text NOT NULL,
  extraction_method text NOT NULL,
  confidence numeric(4, 3) CHECK (confidence IS NULL OR (confidence BETWEEN 0 AND 1)),
  verification_status text NOT NULL DEFAULT 'pending_review' CHECK (
    verification_status IN ('pending_review', 'verified', 'rejected', 'conflicting', 'unknown')
  ),
  reviewer_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewer_note text NOT NULL DEFAULT '',
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_evidence_parent_present CHECK (
    ingestion_job_id IS NOT NULL OR product_version_id IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS ix_evidence_job_field
  ON public.product_extraction_evidence (ingestion_job_id, field_key);
CREATE INDEX IF NOT EXISTS ix_evidence_version_field
  ON public.product_extraction_evidence (product_version_id, field_key);

DROP TRIGGER IF EXISTS trg_product_extraction_evidence_updated_at ON public.product_extraction_evidence;
CREATE TRIGGER trg_product_extraction_evidence_updated_at
  BEFORE UPDATE ON public.product_extraction_evidence
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Strict Admin governance guard: non-admin/ops cannot mark field-level evidence verified
CREATE OR REPLACE FUNCTION public.enforce_evidence_verification_governance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.verification_status = 'verified' THEN
    IF NOT (public.navisure_is_service_role() OR public.navisure_is_admin()) THEN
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

DROP TRIGGER IF EXISTS trg_evidence_admin_verification_guard ON public.product_extraction_evidence;
CREATE TRIGGER trg_evidence_admin_verification_guard
  BEFORE INSERT OR UPDATE ON public.product_extraction_evidence
  FOR EACH ROW EXECUTE FUNCTION public.enforce_evidence_verification_governance();

ALTER TABLE public.product_extraction_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_extraction_evidence FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_evidence_read ON public.product_extraction_evidence;
CREATE POLICY p_evidence_read ON public.product_extraction_evidence FOR SELECT USING (
  public.navisure_is_service_role()
  OR public.navisure_is_ops_or_admin()
  OR (
    verification_status = 'verified'
    AND EXISTS (
      SELECT 1
      FROM public.product_versions pv
      JOIN public.insurance_products p ON p.id = pv.product_id
      WHERE pv.id = product_version_id
        AND p.publication_state = 'published_live'
        AND p.is_synthetic_fixture = false
    )
  )
);

DROP POLICY IF EXISTS p_evidence_ops_insert ON public.product_extraction_evidence;
CREATE POLICY p_evidence_ops_insert ON public.product_extraction_evidence FOR INSERT WITH CHECK (
  public.navisure_is_service_role()
  OR public.navisure_is_ops_or_admin()
);

DROP POLICY IF EXISTS p_evidence_admin_modify ON public.product_extraction_evidence;
CREATE POLICY p_evidence_admin_modify ON public.product_extraction_evidence FOR UPDATE
  USING (public.navisure_is_service_role() OR public.navisure_is_admin())
  WITH CHECK (public.navisure_is_service_role() OR public.navisure_is_admin());

DROP POLICY IF EXISTS p_evidence_admin_delete ON public.product_extraction_evidence;
CREATE POLICY p_evidence_admin_delete ON public.product_extraction_evidence FOR DELETE USING (
  public.navisure_is_service_role() OR public.navisure_is_admin()
);

GRANT SELECT ON public.product_extraction_evidence TO authenticated, anon;
GRANT INSERT, UPDATE, DELETE ON public.product_extraction_evidence TO authenticated, service_role;
