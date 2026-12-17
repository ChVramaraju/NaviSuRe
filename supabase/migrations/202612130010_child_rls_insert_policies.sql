-- NaviSuRe Migration 0010: Child-Table INSERT RLS Policies for API Endpoints
-- Depends on: 0009_rls_policies.sql

CREATE POLICY p_calc_breakdowns_insert ON public.financial_calculation_breakdowns
  FOR INSERT
  WITH CHECK (
    public.navisure_is_service_role()
    OR EXISTS (
      SELECT 1 FROM public.financial_calculation_runs r
      WHERE r.id = run_id
        AND r.user_id = public.navisure_current_user_id()
        AND public.navisure_has_consent(r.user_id, 'financial_analysis')
    )
  );

CREATE POLICY p_rec_filter_insert ON public.recommendation_hard_filter_results
  FOR INSERT
  WITH CHECK (
    public.navisure_is_service_role()
    OR EXISTS (
      SELECT 1 FROM public.recommendation_runs rr
      WHERE rr.id = recommendation_run_id
        AND rr.user_id = public.navisure_current_user_id()
        AND public.navisure_has_consent(rr.user_id, 'insurance_suitability_matching')
    )
  );

CREATE POLICY p_rec_candidates_insert ON public.recommendation_candidates
  FOR INSERT
  WITH CHECK (
    public.navisure_is_service_role()
    OR EXISTS (
      SELECT 1 FROM public.recommendation_runs rr
      WHERE rr.id = recommendation_run_id
        AND rr.user_id = public.navisure_current_user_id()
        AND public.navisure_has_consent(rr.user_id, 'insurance_suitability_matching')
    )
  );

CREATE POLICY p_policy_sections_owner_write ON public.policy_document_sections
  FOR INSERT
  WITH CHECK (
    public.navisure_is_service_role()
    OR EXISTS (
      SELECT 1 FROM public.policy_documents d
      WHERE d.id = document_id
        AND d.owner_user_id = public.navisure_current_user_id()
        AND public.navisure_has_consent(d.owner_user_id, 'policy_document_intelligence')
    )
  );

CREATE POLICY p_evidence_chunks_owner_write ON public.evidence_chunks
  FOR INSERT
  WITH CHECK (
    public.navisure_is_service_role()
    OR EXISTS (
      SELECT 1 FROM public.policy_documents d
      WHERE d.id = document_id
        AND d.owner_user_id = public.navisure_current_user_id()
        AND public.navisure_has_consent(d.owner_user_id, 'policy_document_intelligence')
    )
  );

CREATE POLICY p_claim_verifications_insert ON public.policy_claim_verifications
  FOR INSERT
  WITH CHECK (
    public.navisure_is_service_role()
    OR (
      requested_by = public.navisure_current_user_id()
      AND EXISTS (
        SELECT 1 FROM public.policy_documents d
        WHERE d.id = document_id
          AND (
            d.owner_user_id IS NULL
            OR (
              d.owner_user_id = public.navisure_current_user_id()
              AND public.navisure_has_consent(d.owner_user_id, 'policy_document_intelligence')
            )
          )
      )
    )
  );
