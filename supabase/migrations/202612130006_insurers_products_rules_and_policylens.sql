-- NaviSuRe Migration 0006: Insurers, Products, Provenance Versions, Hard Rules & PolicyLens
-- Depends on: 0002_identity_auth_and_consent.sql

CREATE TABLE IF NOT EXISTS public.insurers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  insurer_code text UNIQUE NOT NULL,
  display_name text NOT NULL,
  short_code text NOT NULL,
  category text NOT NULL CHECK (category IN ('india_readiness_slot', 'synthetic_demo_insurer')),
  irdai_reg_number text,
  regulatory_ref text NOT NULL,
  readiness_state text NOT NULL CHECK (
    readiness_state IN ('pending_stage_4_partner_agreement', 'synthetic_preview_active', 'on_hold', 'live_active')
  ),
  maintenance_hold boolean NOT NULL DEFAULT false,
  supported_categories public.product_category[] NOT NULL DEFAULT ARRAY['pure_term']::public.product_category[],
  freshness_note text NOT NULL,
  is_synthetic_fixture boolean NOT NULL DEFAULT false,
  data_origin public.data_origin NOT NULL DEFAULT 'synthetic_demo',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_insurers_updated_at
  BEFORE UPDATE ON public.insurers
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.insurance_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_code text UNIQUE NOT NULL,
  insurer_id uuid NOT NULL REFERENCES public.insurers(id) ON DELETE RESTRICT,
  product_name text NOT NULL,
  category public.product_category NOT NULL,
  publication_state public.publication_state NOT NULL DEFAULT 'draft',
  is_synthetic_fixture boolean NOT NULL DEFAULT false,
  data_origin public.data_origin NOT NULL DEFAULT 'synthetic_demo',
  last_audited_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_insurance_products_updated_at
  BEFORE UPDATE ON public.insurance_products
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS ix_products_category_pub ON public.insurance_products (category, publication_state);

CREATE TABLE IF NOT EXISTS public.product_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.insurance_products(id) ON DELETE CASCADE,
  product_version text NOT NULL,
  min_entry_age integer NOT NULL CHECK (min_entry_age BETWEEN 18 AND 75),
  max_entry_age integer NOT NULL CHECK (max_entry_age BETWEEN 18 AND 85),
  min_sum_assured_inr numeric(16, 2) NOT NULL CHECK (min_sum_assured_inr > 0),
  max_sum_assured_inr numeric(16, 2) NOT NULL CHECK (max_sum_assured_inr > 0),
  min_tenure_years integer NOT NULL CHECK (min_tenure_years BETWEEN 1 AND 80),
  max_tenure_years integer NOT NULL CHECK (max_tenure_years BETWEEN 1 AND 80),
  indicative_annual_premium_inr numeric(15, 2) CHECK (indicative_annual_premium_inr IS NULL OR indicative_annual_premium_inr >= 0),
  key_benefits text[] NOT NULL DEFAULT ARRAY[]::text[],
  key_exclusions text[] NOT NULL DEFAULT ARRAY[]::text[],
  limitations text[] NOT NULL DEFAULT ARRAY[]::text[],
  provenance_tier public.provenance_tier NOT NULL DEFAULT 'unknown_not_verified',
  publisher text NOT NULL,
  source_url text NOT NULL,
  document_title text NOT NULL,
  effective_date date,
  retrieval_timestamp timestamptz NOT NULL DEFAULT now(),
  checksum text NOT NULL,
  review_status text NOT NULL CHECK (review_status IN ('verified', 'requires_human_review', 'synthetic_fixture')),
  is_current boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_product_version UNIQUE (product_id, product_version),
  CONSTRAINT ck_age_bounds CHECK (min_entry_age <= max_entry_age),
  CONSTRAINT ck_sum_assured_bounds CHECK (min_sum_assured_inr <= max_sum_assured_inr),
  CONSTRAINT ck_tenure_bounds CHECK (min_tenure_years <= max_tenure_years)
);

-- Enforce strict provenance completeness before allowing publication (`OPS-002` / `ADM-08`)
CREATE OR REPLACE FUNCTION public.enforce_product_publication_provenance()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_pv RECORD;
BEGIN
  IF NEW.publication_state IN ('published_demo', 'published_live') THEN
    SELECT pv.* INTO v_pv
    FROM public.product_versions pv
    WHERE pv.product_id = NEW.id AND pv.is_current = true
    ORDER BY pv.created_at DESC
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Publication blocked: no current product_versions record exists for product %.', NEW.product_code
        USING ERRCODE = 'check_violation';
    END IF;

    IF v_pv.provenance_tier = 'unknown_not_verified'::public.provenance_tier THEN
      RAISE EXCEPTION 'Publication blocked: provenance_tier unknown_not_verified cannot be published (%).', NEW.product_code
        USING ERRCODE = 'check_violation';
    END IF;

    IF v_pv.provenance_tier = 'indicative'::public.provenance_tier THEN
      RAISE EXCEPTION 'Publication blocked: indicative-only items require verified provenance before publication (%).', NEW.product_code
        USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.publication_state = 'published_live' AND (v_pv.provenance_tier = 'synthetic_demo'::public.provenance_tier OR NEW.is_synthetic_fixture = true) THEN
      RAISE EXCEPTION 'Publication blocked: synthetic fixture products cannot transition to published_live (%).', NEW.product_code
        USING ERRCODE = 'check_violation';
    END IF;

    IF char_length(trim(v_pv.publisher)) < 2
       OR char_length(trim(v_pv.source_url)) < 4
       OR char_length(trim(v_pv.checksum)) < 4 THEN
      RAISE EXCEPTION 'Publication blocked: incomplete 6-field provenance metadata (%).', NEW.product_code
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_product_publication_provenance ON public.insurance_products;
CREATE TRIGGER trg_product_publication_provenance
  BEFORE INSERT OR UPDATE OF publication_state ON public.insurance_products
  FOR EACH ROW EXECUTE FUNCTION public.enforce_product_publication_provenance();

-- Auditable deterministic eligibility rules (ml_bypass_allowed permanently false!)
CREATE TABLE IF NOT EXISTS public.eligibility_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_code text UNIQUE NOT NULL,
  name text NOT NULL,
  field_key text NOT NULL,
  operator text NOT NULL CHECK (operator IN ('between', 'gte', 'lte', 'in')),
  threshold_summary text NOT NULL,
  min_entry_age integer NOT NULL CHECK (min_entry_age BETWEEN 18 AND 75),
  max_entry_age integer NOT NULL CHECK (max_entry_age BETWEEN 18 AND 85),
  min_monthly_income_inr numeric(15, 2) NOT NULL DEFAULT 0 CHECK (min_monthly_income_inr >= 0),
  hard_filter_priority integer NOT NULL CHECK (hard_filter_priority >= 1),
  ml_bypass_allowed boolean NOT NULL DEFAULT false CHECK (ml_bypass_allowed = false),
  active boolean NOT NULL DEFAULT true,
  version text NOT NULL,
  modified_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_rule_age_order CHECK (min_entry_age <= max_entry_age)
);

CREATE TRIGGER trg_eligibility_rules_updated_at
  BEFORE UPDATE ON public.eligibility_rules
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- PolicyLens uploaded/catalog policy documents, sections, chunks, claims & human review escalations
CREATE TABLE IF NOT EXISTS public.policy_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_code text UNIQUE NOT NULL,
  owner_user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.insurance_products(id) ON DELETE SET NULL,
  file_name text NOT NULL,
  mime_type text NOT NULL CHECK (
    mime_type IN (
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    )
  ),
  file_size_bytes integer NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 15728640),
  storage_object_path text,
  checksum text NOT NULL,
  publisher text NOT NULL,
  source_url text NOT NULL,
  document_version text NOT NULL,
  effective_date date,
  retrieval_timestamp timestamptz NOT NULL DEFAULT now(),
  parser_version text NOT NULL,
  extraction_status public.policylens_extraction_status NOT NULL DEFAULT 'queued',
  conflicts_detected text[] NOT NULL DEFAULT ARRAY[]::text[],
  missing_information text[] NOT NULL DEFAULT ARRAY[]::text[],
  is_synthetic_fixture boolean NOT NULL DEFAULT false,
  data_origin public.data_origin NOT NULL DEFAULT 'live_verified',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_policy_documents_updated_at
  BEFORE UPDATE ON public.policy_documents
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS ix_policy_documents_owner ON public.policy_documents (owner_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.policy_document_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.policy_documents(id) ON DELETE CASCADE,
  section_index integer NOT NULL CHECK (section_index >= 0),
  section_name text NOT NULL,
  category text NOT NULL CHECK (category IN ('benefits', 'conditions', 'exclusions', 'waiting_period', 'other')),
  verbatim_wording text NOT NULL,
  plain_language_summary text NOT NULL,
  page_number integer CHECK (page_number IS NULL OR page_number >= 1),
  section_ref text,
  parser_version text NOT NULL,
  extraction_confidence numeric(4, 3) CHECK (extraction_confidence IS NULL OR (extraction_confidence BETWEEN 0 AND 1)),
  review_status text NOT NULL DEFAULT 'requires_human_review' CHECK (
    review_status IN ('verified', 'requires_human_review', 'synthetic_fixture')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_doc_section_idx UNIQUE (document_id, section_index)
);

CREATE TABLE IF NOT EXISTS public.evidence_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.policy_documents(id) ON DELETE CASCADE,
  section_id uuid REFERENCES public.policy_document_sections(id) ON DELETE SET NULL,
  chunk_index integer NOT NULL CHECK (chunk_index >= 0),
  chunk_text text NOT NULL,
  page_number integer CHECK (page_number IS NULL OR page_number >= 1),
  section_ref text,
  checksum text NOT NULL,
  embedding_model_id text NOT NULL DEFAULT 'sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_doc_chunk_idx UNIQUE (document_id, chunk_index)
);

-- Conditionally add native pgvector(384) column when pgvector extension is installed;
-- fallback double precision[] preserves SQL portability across non-vector local PG18 tests.
DO $$
BEGIN
  IF public.navisure_has_pgvector() THEN
    ALTER TABLE public.evidence_chunks ADD COLUMN IF NOT EXISTS embedding vector(384);
    CREATE INDEX IF NOT EXISTS ix_evidence_chunks_embedding_hnsw
      ON public.evidence_chunks USING hnsw (embedding vector_cosine_ops);
  ELSE
    ALTER TABLE public.evidence_chunks ADD COLUMN IF NOT EXISTS embedding double precision[];
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.policy_claim_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.policy_documents(id) ON DELETE CASCADE,
  section_id uuid REFERENCES public.policy_document_sections(id) ON DELETE SET NULL,
  requested_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  claim_text text NOT NULL,
  verdict public.claim_verdict NOT NULL,
  verbatim_policy_excerpt text,
  ai_explanation text NOT NULL,
  requires_human_review boolean NOT NULL DEFAULT true,
  citation_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.policylens_human_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_code text UNIQUE NOT NULL,
  document_id uuid NOT NULL REFERENCES public.policy_documents(id) ON DELETE CASCADE,
  claim_verification_id uuid REFERENCES public.policy_claim_verifications(id) ON DELETE SET NULL,
  customer_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  claim_text text NOT NULL,
  cited_section text NOT NULL,
  verdict_baseline public.claim_verdict NOT NULL,
  disposition text NOT NULL DEFAULT 'pending_review' CHECK (
    disposition IN ('pending_review', 'confirmed_unknown', 'verified_clause', 'escalated_legal')
  ),
  reviewer_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewer_note text NOT NULL DEFAULT '',
  data_origin public.data_origin NOT NULL DEFAULT 'live_verified',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_policylens_reviews_updated_at
  BEFORE UPDATE ON public.policylens_human_reviews
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.ingestion_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_code text UNIQUE NOT NULL,
  insurer_id uuid REFERENCES public.insurers(id) ON DELETE SET NULL,
  document_id uuid REFERENCES public.policy_documents(id) ON DELETE SET NULL,
  source_title text NOT NULL,
  pipeline_stage public.policylens_extraction_status NOT NULL DEFAULT 'queued',
  parser_version text NOT NULL,
  checksum text NOT NULL,
  freshness_status text NOT NULL CHECK (
    freshness_status IN ('synthetic_baseline', 'stale_review_needed', 'pending_stage_4_worker', 'fresh')
  ),
  error_detail text,
  data_origin public.data_origin NOT NULL DEFAULT 'synthetic_demo',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_ingestion_jobs_updated_at
  BEFORE UPDATE ON public.ingestion_jobs
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
