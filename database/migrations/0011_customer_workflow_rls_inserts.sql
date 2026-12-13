-- NaviSuRe Migration 0011: Authenticated Customer RLS Insert Policies for Challenges & PolicyLens Persistence

DROP POLICY IF EXISTS p_rec_audits_insert ON public.recommendation_audit_findings;
CREATE POLICY p_rec_audits_insert ON public.recommendation_audit_findings FOR INSERT WITH CHECK (
  public.navisure_is_service_role()
  OR public.navisure_is_ops_or_admin()
  OR (
    customer_user_id = public.navisure_current_user_id()
    AND EXISTS (
      SELECT 1 FROM public.recommendation_runs rr
      WHERE rr.id = recommendation_run_id
        AND rr.user_id = public.navisure_current_user_id()
    )
  )
);

DROP POLICY IF EXISTS p_policy_sections_write ON public.policy_document_sections;
CREATE POLICY p_policy_sections_write ON public.policy_document_sections FOR INSERT WITH CHECK (
  public.navisure_is_service_role()
  OR EXISTS (
    SELECT 1 FROM public.policy_documents d
    WHERE d.id = document_id
      AND d.owner_user_id = public.navisure_current_user_id()
      AND public.navisure_has_consent(d.owner_user_id, 'policy_document_intelligence')
  )
);

DROP POLICY IF EXISTS p_evidence_chunks_write ON public.evidence_chunks;
CREATE POLICY p_evidence_chunks_write ON public.evidence_chunks FOR INSERT WITH CHECK (
  public.navisure_is_service_role()
  OR EXISTS (
    SELECT 1 FROM public.policy_documents d
    WHERE d.id = document_id
      AND d.owner_user_id = public.navisure_current_user_id()
      AND public.navisure_has_consent(d.owner_user_id, 'policy_document_intelligence')
  )
);

DROP POLICY IF EXISTS p_claim_verifications_write ON public.policy_claim_verifications;
CREATE POLICY p_claim_verifications_write ON public.policy_claim_verifications FOR INSERT WITH CHECK (
  public.navisure_is_service_role()
  OR (
    requested_by = public.navisure_current_user_id()
    AND EXISTS (
      SELECT 1 FROM public.policy_documents d
      WHERE d.id = document_id
        AND d.owner_user_id = public.navisure_current_user_id()
        AND public.navisure_has_consent(d.owner_user_id, 'policy_document_intelligence')
    )
  )
);
