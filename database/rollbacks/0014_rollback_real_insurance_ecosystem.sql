-- NaviSuRe Rollback 0014: Revert real-world insurance ecosystem columns and product_extraction_evidence table
-- Safe to execute cleanly without touching 0001..0013 customer or synthetic baseline data.

DROP POLICY IF EXISTS p_evidence_admin_delete ON public.product_extraction_evidence;
DROP POLICY IF EXISTS p_evidence_admin_modify ON public.product_extraction_evidence;
DROP POLICY IF EXISTS p_evidence_ops_insert ON public.product_extraction_evidence;
DROP POLICY IF EXISTS p_evidence_read ON public.product_extraction_evidence;

DROP TRIGGER IF EXISTS trg_evidence_admin_verification_guard ON public.product_extraction_evidence;
DROP FUNCTION IF EXISTS public.enforce_evidence_verification_governance();
DROP TRIGGER IF EXISTS trg_product_extraction_evidence_updated_at ON public.product_extraction_evidence;
DROP TABLE IF EXISTS public.product_extraction_evidence CASCADE;

DROP INDEX IF EXISTS ix_ingestion_jobs_uin;
ALTER TABLE public.ingestion_jobs
  DROP COLUMN IF EXISTS conflict_notes,
  DROP COLUMN IF EXISTS duplicate_of_product_id,
  DROP COLUMN IF EXISTS detected_uin,
  DROP COLUMN IF EXISTS archived_pdf_urls,
  DROP COLUMN IF EXISTS archived_document_path,
  DROP COLUMN IF EXISTS extracted_payload_json;

DROP INDEX IF EXISTS ix_product_versions_uin;
ALTER TABLE public.product_versions
  DROP COLUMN IF EXISTS variant_options,
  DROP COLUMN IF EXISTS is_quote_api_supported,
  DROP COLUMN IF EXISTS availability_conditions,
  DROP COLUMN IF EXISTS premium_notes,
  DROP COLUMN IF EXISTS tax_information,
  DROP COLUMN IF EXISTS revival_conditions,
  DROP COLUMN IF EXISTS grace_period_summary,
  DROP COLUMN IF EXISTS loan_provisions,
  DROP COLUMN IF EXISTS surrender_provisions,
  DROP COLUMN IF EXISTS conditions_summary,
  DROP COLUMN IF EXISTS rider_eligibility_summary,
  DROP COLUMN IF EXISTS riders_available,
  DROP COLUMN IF EXISTS bonus_info,
  DROP COLUMN IF EXISTS non_guaranteed_benefits_summary,
  DROP COLUMN IF EXISTS guaranteed_benefits_summary,
  DROP COLUMN IF EXISTS survival_benefit_summary,
  DROP COLUMN IF EXISTS maturity_benefit_summary,
  DROP COLUMN IF EXISTS death_benefit_summary,
  DROP COLUMN IF EXISTS premium_payment_options,
  DROP COLUMN IF EXISTS premium_payment_frequencies,
  DROP COLUMN IF EXISTS premium_payment_term_summary,
  DROP COLUMN IF EXISTS max_maturity_age,
  DROP COLUMN IF EXISTS archived_document_checksum,
  DROP COLUMN IF EXISTS archived_document_path,
  DROP COLUMN IF EXISTS pid_url,
  DROP COLUMN IF EXISTS prospectus_url,
  DROP COLUMN IF EXISTS policy_wording_url,
  DROP COLUMN IF EXISTS brochure_url,
  DROP COLUMN IF EXISTS plan_variant,
  DROP COLUMN IF EXISTS product_type,
  DROP COLUMN IF EXISTS uin;

ALTER TABLE public.insurers
  DROP COLUMN IF EXISTS is_active,
  DROP COLUMN IF EXISTS last_checked_at,
  DROP COLUMN IF EXISTS verified_at,
  DROP COLUMN IF EXISTS source_urls,
  DROP COLUMN IF EXISTS logo_asset_url,
  DROP COLUMN IF EXISTS company_description,
  DROP COLUMN IF EXISTS contact_details,
  DROP COLUMN IF EXISTS customer_service_summary,
  DROP COLUMN IF EXISTS website_url,
  DROP COLUMN IF EXISTS brand_name,
  DROP COLUMN IF EXISTS legal_name;

ALTER TABLE public.insurers
  DROP CONSTRAINT IF EXISTS ck_insurers_category,
  DROP CONSTRAINT IF EXISTS ck_insurers_readiness_state;

UPDATE public.insurers SET category = 'india_readiness_slot' WHERE category = 'official_indian_insurer';
UPDATE public.insurers SET readiness_state = 'live_active' WHERE readiness_state = 'verified_live';

ALTER TABLE public.insurers
  ADD CONSTRAINT insurers_category_check
    CHECK (category IN ('india_readiness_slot', 'synthetic_demo_insurer')),
  ADD CONSTRAINT insurers_readiness_state_check
    CHECK (readiness_state IN ('pending_stage_4_partner_agreement', 'synthetic_preview_active', 'on_hold', 'live_active'));
