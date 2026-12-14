import { apiFetchJson } from "@navisure/api-client";
import type { AppRole } from "@navisure/shared-config";
import type { AuthSession } from "@navisure/shared-types";
import { create } from "zustand";
import { getLiveApiBaseUrl } from "@/services/live-adapter";
import { getServiceMode } from "@/services/service-provider";
import type {
  AdminAdvisorRecord,
  AdminAppointmentOversightItem,
  AdminAuditLogEntry,
  AdminConsentTemplateItem,
  AdminCustomerScrubbedSummary,
  AdminEligibilityRule,
  AdminFeedbackItem,
  AdminGlobalPlatformConfig,
  AdminIngestionJobItem,
  AdminInsurerRecord,
  AdminManagedProduct,
  AdminModelOpsEntry,
  AdminOutboxQueueItem,
  AdminPersonaPreviewMode,
  AdminPolicyLensHumanReviewItem,
  AdminProvenanceTier,
  AdminPublicationState,
  AdminRbacOperatorAccount,
  AdminRecommendationAuditItem,
  AdminServiceIntegrationNode,
} from "../model/adminPortalTypes";
import {
  adminEligibilityRuleUpdateSchema,
  type AdminEligibilityRuleUpdateInput,
  type AdminProductDraftInput,
} from "../model/adminPortalSchemas";
import {
  buildInitialAdminAdvisors,
  buildInitialAdminInsurers,
  buildInitialAdminProducts,
  buildInitialAppointmentOversight,
  buildInitialAuditLogs,
  buildInitialConsentTemplates,
  buildInitialEligibilityRules,
  buildInitialFeedbackItems,
  buildInitialIngestionJobs,
  buildInitialModelOpsEntries,
  buildInitialOutboxQueue,
  buildInitialPolicyLensReviews,
  buildInitialRbacOperators,
  buildInitialRecommendationAudits,
  buildInitialScrubbedCustomers,
  buildInitialServiceNodes,
  INITIAL_PLATFORM_CONFIG,
  resolveAdminPortalAccess,
} from "../services/adminPortalAdapter";

interface AdminPortalState {
  personaMode: AdminPersonaPreviewMode;
  liveSessionRole: AppRole | null;
  liveActorId: string | null;
  liveActorName: string | null;
  advisors: AdminAdvisorRecord[];
  customers: AdminCustomerScrubbedSummary[];
  insurers: AdminInsurerRecord[];
  products: AdminManagedProduct[];
  rules: AdminEligibilityRule[];
  appointments: AdminAppointmentOversightItem[];
  policyLensReviews: AdminPolicyLensHumanReviewItem[];
  recommendationAudits: AdminRecommendationAuditItem[];
  feedbackItems: AdminFeedbackItem[];
  ingestionJobs: AdminIngestionJobItem[];
  models: AdminModelOpsEntry[];
  services: AdminServiceIntegrationNode[];
  consentTemplates: AdminConsentTemplateItem[];
  outboxQueue: AdminOutboxQueueItem[];
  auditLogs: AdminAuditLogEntry[];
  operators: AdminRbacOperatorAccount[];
  platformConfig: AdminGlobalPlatformConfig;
  lastError: string | null;
  lastActionNotice: string | null;

  setPersonaMode: (mode: AdminPersonaPreviewMode) => void;
  setLiveSession: (session: AuthSession | null) => void;
  hydrateLiveAdminData: () => Promise<void>;
  clearFeedback: () => void;

  toggleAdvisorChecklistReviewed: (advisorId: string) => void;
  transitionAdvisorStatus: (params: {
    advisorId: string;
    nextStage: "verified" | "rejected" | "suspended";
    reason: string;
  }) => { ok: boolean; error?: string };

  toggleInsurerHold: (insurerId: string, reason: string) => { ok: boolean; error?: string };
  createDraftProduct: (
    input: AdminProductDraftInput,
    reason: string,
  ) => { ok: boolean; error?: string };
  setProductPublicationState: (params: {
    productId: string;
    nextState: AdminPublicationState;
    reason: string;
  }) => { ok: boolean; error?: string };

  updateEligibilityRule: (input: AdminEligibilityRuleUpdateInput) => { ok: boolean; error?: string };
  reassignAppointmentAdvisor: (params: {
    appointmentId: string;
    nextAdvisorId: string;
    reason: string;
  }) => { ok: boolean; error?: string };

  resolvePolicyLensReview: (params: {
    reviewId: string;
    disposition: AdminPolicyLensHumanReviewItem["disposition"];
    note: string;
  }) => { ok: boolean; error?: string };
  resolveRecommendationChallenge: (params: {
    auditRunId: string;
    disposition: AdminRecommendationAuditItem["disposition"];
    note: string;
  }) => { ok: boolean; error?: string };
  triageFeedbackItem: (params: {
    feedbackId: string;
    status: AdminFeedbackItem["status"];
    note: string;
  }) => { ok: boolean; error?: string };

  requeueIngestionJob: (jobId: string) => { ok: boolean; error?: string };
  toggleModelRollbackGate: (modelId: string) => { ok: boolean; error?: string };
  updateOperatorRole: (params: {
    operatorId: string;
    nextRole: "admin" | "ops";
    reason: string;
  }) => { ok: boolean; error?: string };
  updatePlatformConfig: (params: {
    maintenanceBannerEnabled: boolean;
    maintenanceBannerMessage: string;
    weeklyNotificationCap: number;
    reason: string;
  }) => { ok: boolean; error?: string };

  resetAdminPortalState: () => void;
}

function createAuditEntry(params: {
  actorRole: "admin" | "ops";
  actorId: string;
  actorName: string;
  category: AdminAuditLogEntry["category"];
  actionLabel: string;
  targetResourceId: string;
  reason: string;
}): AdminAuditLogEntry {
  return {
    auditId: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    actorRole: params.actorRole,
    actorId: params.actorId,
    actorName: params.actorName,
    category: params.category,
    actionLabel: params.actionLabel,
    targetResourceId: params.targetResourceId,
    reason: params.reason,
    confirmationVerified: true,
    persistenceScope: "local_preview_session_only",
  };
}

function hasCompleteProvenanceForPublication(product: AdminManagedProduct): string | null {
  const validTiers: AdminProvenanceTier[] = [
    "officially_verified",
    "insurer_provided",
    "document_extracted",
    "synthetic_demo",
  ];
  if (product.provenanceTier === "unknown_not_verified") {
    return "Publication blocked: provenance tier is `unknown_not_verified`. Complete source verification first.";
  }
  if (!validTiers.includes(product.provenanceTier)) {
    return "Publication blocked: indicative-only items require verified provenance before publication.";
  }
  if (
    !product.evidence.publisher.trim() ||
    !product.evidence.sourceUrl.trim() ||
    !product.evidence.productVersion.trim() ||
    !product.evidence.checksum.trim()
  ) {
    return "Publication blocked: publisher, source URL, version, and checksum must all be populated.";
  }
  return null;
}

export const useAdminPortalStore = create<AdminPortalState>((set, get) => ({
  personaMode: "platform_admin",
  liveSessionRole: null,
  liveActorId: null,
  liveActorName: null,
  advisors: buildInitialAdminAdvisors(),
  customers: buildInitialScrubbedCustomers(),
  insurers: buildInitialAdminInsurers(),
  products: buildInitialAdminProducts(),
  rules: buildInitialEligibilityRules(),
  appointments: buildInitialAppointmentOversight(),
  policyLensReviews: buildInitialPolicyLensReviews(),
  recommendationAudits: buildInitialRecommendationAudits(),
  feedbackItems: buildInitialFeedbackItems(),
  ingestionJobs: buildInitialIngestionJobs(),
  models: buildInitialModelOpsEntries(),
  services: buildInitialServiceNodes(),
  consentTemplates: buildInitialConsentTemplates(),
  outboxQueue: buildInitialOutboxQueue(),
  auditLogs: buildInitialAuditLogs(),
  operators: buildInitialRbacOperators(),
  platformConfig: { ...INITIAL_PLATFORM_CONFIG },
  lastError: null,
  lastActionNotice: null,

  setPersonaMode: (mode) => {
    if (getServiceMode() === "live") {
      set({
        lastError: "Local Preview role switching is disabled in live production mode.",
      });
      return;
    }
    set({
      personaMode: mode,
      lastError: null,
      lastActionNotice: `Previewing role mode: ${mode.replace(/_/g, " ")}.`,
    });
  },

  clearFeedback: () => set({ lastError: null, lastActionNotice: null }),

  toggleAdvisorChecklistReviewed: (advisorId) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed) return;
    set((state) => ({
      advisors: state.advisors.map((a) =>
        a.advisorId === advisorId ? { ...a, checklistReviewed: !a.checklistReviewed } : a,
      ),
      lastError: null,
      lastActionNotice: `Updated credential review checklist for ${advisorId}.`,
    }));
  },

  transitionAdvisorStatus: ({ advisorId, nextStage, reason }) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed) {
      return { ok: false, error: access.reason };
    }
    if (access.role !== "admin") {
      const msg =
        "Forbidden: Operations (ops) role may inspect credential checklists but only Platform Admin (`admin`) may approve, reject, suspend, or reinstate advisors.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    if (reason.trim().length < 15) {
      const msg = "Provide an audit rationale (minimum 15 characters).";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }

    const verificationStatus =
      nextStage === "verified"
        ? "verified"
        : nextStage === "suspended" || nextStage === "rejected"
          ? "suspended"
          : "pending_verification";

    const audit = createAuditEntry({
      actorRole: access.role,
      actorId: access.actorId,
      actorName: access.actorName,
      category: "advisor_verification",
      actionLabel: `Advisor status -> ${nextStage}`,
      targetResourceId: advisorId,
      reason: reason.trim(),
    });

    set((state) => ({
      advisors: state.advisors.map((a) =>
        a.advisorId === advisorId
          ? {
              ...a,
              verificationStage: nextStage,
              verificationStatus,
              lastDecisionReason: reason.trim(),
            }
          : a,
      ),
      appointments:
        nextStage === "suspended" || nextStage === "rejected"
          ? state.appointments.map((appt) =>
              appt.advisorId === advisorId && appt.status !== "completed"
                ? { ...appt, conflictState: "advisor_suspended_reassign_needed" }
                : appt,
            )
          : state.appointments,
      auditLogs: [audit, ...state.auditLogs],
      lastError: null,
      lastActionNotice: `Advisor ${advisorId} transitioned to ${nextStage} (audit logged).`,
    }));
    return { ok: true };
  },

  toggleInsurerHold: (insurerId, reason) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed || access.role !== "admin") {
      const msg = "Restricted: Only Platform Admin may update insurer hold controls.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    if (reason.trim().length < 15) {
      const msg = "Provide governance rationale (minimum 15 characters).";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    const audit = createAuditEntry({
      actorRole: access.role,
      actorId: access.actorId,
      actorName: access.actorName,
      category: "catalog_publication",
      actionLabel: "Toggled Insurer Maintenance Hold",
      targetResourceId: insurerId,
      reason: reason.trim(),
    });
    set((state) => ({
      insurers: state.insurers.map((ins) =>
        ins.insurerId === insurerId ? { ...ins, maintenanceHold: !ins.maintenanceHold } : ins,
      ),
      auditLogs: [audit, ...state.auditLogs],
      lastError: null,
      lastActionNotice: `Updated insurer hold status for ${insurerId} (audit logged).`,
    }));
    return { ok: true };
  },

  createDraftProduct: (input, reason) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed || access.role !== "admin") {
      const msg = "Restricted: Only Platform Admin (`admin`) can create or modify catalog plans.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    const productId = `syn-prod-${String(get().products.length + 1).padStart(2, "0")}`;
    const newProduct: AdminManagedProduct = {
      productId,
      insurerName: input.insurerName,
      productName: input.productName,
      category: input.category,
      minEntryAge: input.minEntryAge,
      maxEntryAge: input.maxEntryAge,
      minSumAssuredInr: input.minSumAssuredInr,
      maxSumAssuredInr: input.maxSumAssuredInr,
      minTenureYears: input.minTenureYears,
      maxTenureYears: input.maxTenureYears,
      indicativeAnnualPremiumInr: input.indicativeAnnualPremiumInr,
      keyBenefits: ["Admin-created synthetic plan preview"],
      keyExclusions: ["Standard waiting period & disclosure clauses apply"],
      limitations: ["Synthetic hackathon catalog item — not an active insurer offer."],
      evidence: {
        publisher: input.publisher,
        sourceUrl: input.sourceUrl,
        documentTitle: `${input.productName} Evidence Summary`,
        productVersion: input.productVersion,
        retrievalTimestamp: new Date().toISOString(),
        checksum: input.checksum,
        reviewStatus: "synthetic_fixture",
      },
      isSyntheticFixture: true,
      dataOrigin: "synthetic_demo",
      provenanceTier: input.provenanceTier,
      publicationState: "draft",
      lastAuditedAt: new Date().toISOString(),
    };

    const audit = createAuditEntry({
      actorRole: access.role,
      actorId: access.actorId,
      actorName: access.actorName,
      category: "catalog_publication",
      actionLabel: "Created Synthetic Draft Plan",
      targetResourceId: productId,
      reason: reason.trim() || "Created synthetic demo catalog item in draft state.",
    });

    set((state) => ({
      products: [newProduct, ...state.products],
      auditLogs: [audit, ...state.auditLogs],
      lastError: null,
      lastActionNotice: `Created draft product ${productId} (${input.productName}).`,
    }));
    return { ok: true };
  },

  setProductPublicationState: ({ productId, nextState, reason }) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed || access.role !== "admin") {
      const msg = "Restricted: Only Platform Admin (`admin`) can publish or unpublish products.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    if (reason.trim().length < 15) {
      const msg = "Provide publication rationale (minimum 15 characters).";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    const target = get().products.find((p) => p.productId === productId);
    if (!target) {
      return { ok: false, error: "Product not found." };
    }
    if (nextState === "published_demo") {
      const provenanceIssue = hasCompleteProvenanceForPublication(target);
      if (provenanceIssue) {
        set({ lastError: provenanceIssue });
        return { ok: false, error: provenanceIssue };
      }
    }

    const audit = createAuditEntry({
      actorRole: access.role,
      actorId: access.actorId,
      actorName: access.actorName,
      category: "catalog_publication",
      actionLabel: `Product publication -> ${nextState}`,
      targetResourceId: productId,
      reason: reason.trim(),
    });

    set((state) => ({
      products: state.products.map((p) =>
        p.productId === productId
          ? { ...p, publicationState: nextState, lastAuditedAt: new Date().toISOString() }
          : p,
      ),
      auditLogs: [audit, ...state.auditLogs],
      lastError: null,
      lastActionNotice: `Updated ${productId} publication state to ${nextState} (audit logged).`,
    }));
    if (getServiceMode() === "live") {
      void apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/admin/products/${encodeURIComponent(productId)}/publish`,
        {
          method: "POST",
          body: JSON.stringify({ target_state: nextState, rationale: reason.trim() }),
        },
      ).catch((err) => {
        set({ lastError: err instanceof Error ? err.message : "Product publish API failed." });
      });
    }
    return { ok: true };
  },

  updateEligibilityRule: (input) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed || access.role !== "admin") {
      const msg = "Restricted: Only Platform Admin (`admin`) can modify deterministic suitability hard filters.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    const parsedRule = adminEligibilityRuleUpdateSchema.safeParse(input);
    if (!parsedRule.success) {
      const msg = parsedRule.error.issues[0]?.message ?? "Invalid deterministic eligibility rule bounds.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    const audit = createAuditEntry({
      actorRole: access.role,
      actorId: access.actorId,
      actorName: access.actorName,
      category: "eligibility_rule",
      actionLabel: "Updated Deterministic Hard Filter Threshold",
      targetResourceId: input.ruleId,
      reason: input.reason.trim(),
    });
    set((state) => ({
      rules: state.rules.map((r) =>
        r.ruleId === input.ruleId
          ? {
              ...r,
              minEntryAge: input.minEntryAge,
              maxEntryAge: input.maxEntryAge,
              minMonthlyIncomeInr: input.minMonthlyIncomeInr,
              active: input.active,
              thresholdSummary: `Age ${input.minEntryAge}–${input.maxEntryAge} yrs · Min Income ₹${input.minMonthlyIncomeInr.toLocaleString("en-IN")}/mo`,
              lastModifiedBy: access.actorId,
              lastModifiedAt: new Date().toISOString(),
            }
          : r,
      ),
      auditLogs: [audit, ...state.auditLogs],
      lastError: null,
      lastActionNotice: `Updated deterministic rule ${input.ruleId} (ML bypass remains locked).`,
    }));
    return { ok: true };
  },

  reassignAppointmentAdvisor: ({ appointmentId, nextAdvisorId, reason }) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed) {
      return { ok: false, error: access.reason };
    }
    if (reason.trim().length < 15) {
      const msg = "Provide mediation rationale (minimum 15 characters).";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    const advisor = get().advisors.find(
      (a) => a.advisorId === nextAdvisorId && a.verificationStage === "verified",
    );
    if (!advisor) {
      const msg = "Target advisor must be verified (`verificationStage === 'verified'`) to receive reassignment.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    const audit = createAuditEntry({
      actorRole: access.role,
      actorId: access.actorId,
      actorName: access.actorName,
      category: "appointment_mediation",
      actionLabel: `Reassigned Consultation -> ${nextAdvisorId}`,
      targetResourceId: appointmentId,
      reason: reason.trim(),
    });
    set((state) => ({
      appointments: state.appointments.map((appt) =>
        appt.appointmentId === appointmentId
          ? {
              ...appt,
              advisorId: advisor.advisorId,
              advisorName: advisor.fullName,
              conflictState: "none",
              status: "rescheduled",
              lastEventSummary: `Mediated reassignment to ${advisor.fullName} (consent scope preserved)`,
            }
          : appt,
      ),
      auditLogs: [audit, ...state.auditLogs],
      lastError: null,
      lastActionNotice: `Reassigned ${appointmentId} to verified advisor ${advisor.fullName}.`,
    }));
    return { ok: true };
  },

  resolvePolicyLensReview: ({ reviewId, disposition, note }) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed) return { ok: false, error: access.reason };
    if (note.trim().length < 10) {
      const msg = "Provide human-review disposition note (min 10 characters).";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    set((state) => ({
      policyLensReviews: state.policyLensReviews.map((r) =>
        r.reviewId === reviewId ? { ...r, disposition, reviewerNote: note.trim() } : r,
      ),
      lastError: null,
      lastActionNotice: `Updated PolicyLens human-review item ${reviewId}.`,
    }));
    return { ok: true };
  },

  resolveRecommendationChallenge: ({ auditRunId, disposition, note }) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed) return { ok: false, error: access.reason };
    if (note.trim().length < 10) {
      const msg = "Provide recommendation audit note (min 10 characters).";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    const audit = createAuditEntry({
      actorRole: access.role,
      actorId: access.actorId,
      actorName: access.actorName,
      category: "recommendation_audit",
      actionLabel: `Challenge Disposition -> ${disposition}`,
      targetResourceId: auditRunId,
      reason: note.trim(),
    });
    set((state) => ({
      recommendationAudits: state.recommendationAudits.map((item) =>
        item.auditRunId === auditRunId
          ? { ...item, disposition, reviewerNote: note.trim() }
          : item,
      ),
      auditLogs: [audit, ...state.auditLogs],
      lastError: null,
      lastActionNotice: `Resolved challenge audit ${auditRunId} (audit logged).`,
    }));
    return { ok: true };
  },

  triageFeedbackItem: ({ feedbackId, status, note }) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed) return { ok: false, error: access.reason };
    set((state) => ({
      feedbackItems: state.feedbackItems.map((fb) =>
        fb.feedbackId === feedbackId ? { ...fb, status, triageNote: note.trim() } : fb,
      ),
      lastError: null,
      lastActionNotice: `Updated feedback triage ${feedbackId} to ${status}.`,
    }));
    return { ok: true };
  },

  requeueIngestionJob: (jobId) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed) return { ok: false, error: access.reason };
    const audit = createAuditEntry({
      actorRole: access.role,
      actorId: access.actorId,
      actorName: access.actorName,
      category: "ingestion_job",
      actionLabel: "Queued Ingestion Dry-Run Inspection",
      targetResourceId: jobId,
      reason: "Triggered Local Preview dry-run re-queue; live PyMuPDF/OCR worker activates Stage 4.",
    });
    set((state) => ({
      ingestionJobs: state.ingestionJobs.map((j) =>
        j.jobId === jobId
          ? {
              ...j,
              pipelineStage: "requires_review",
              updatedAt: new Date().toISOString(),
            }
          : j,
      ),
      auditLogs: [audit, ...state.auditLogs],
      lastError: null,
      lastActionNotice:
        getServiceMode() === "live"
          ? `Dispatched live Olostep retry for ${jobId}.`
          : `Queued Local Preview re-inspection on ${jobId} (live OCR awaits Stage 4).`,
    }));
    if (getServiceMode() === "live") {
      void apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/admin/ingestion/jobs/${encodeURIComponent(jobId)}/retry`,
        { method: "POST" },
      )
        .then(() => void get().hydrateLiveAdminData())
        .catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "Olostep job retry failed." });
        });
    }
    return { ok: true };
  },

  toggleModelRollbackGate: (modelId) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed || access.role !== "admin") {
      const msg = "Restricted: Only Platform Admin (`admin`) may update ML rollout/rollback gates.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    set((state) => ({
      models: state.models.map((m) =>
        m.modelId === modelId ? { ...m, rollbackGateReady: !m.rollbackGateReady } : m,
      ),
      lastError: null,
      lastActionNotice: `Toggled rollback verification gate for ${modelId} (status remains not_deployed).`,
    }));
    return { ok: true };
  },

  updateOperatorRole: ({ operatorId, nextRole, reason }) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed || access.role !== "admin") {
      const msg = "Restricted: Only Platform Admin (`admin`) can modify RBAC role assignments.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    if (reason.trim().length < 15) {
      const msg = "Provide security authorization rationale (minimum 15 characters).";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    const currentOperators = get().operators;
    const target = currentOperators.find((op) => op.operatorId === operatorId);
    if (!target) {
      return { ok: false, error: "Operator account not found." };
    }
    // Anti-self-lockout & minimum-1-admin protection
    const adminCount = currentOperators.filter((op) => op.role === "admin" && op.isActive).length;
    if (target.role === "admin" && nextRole !== "admin" && adminCount <= 1) {
      const msg =
        "Anti-Self-Lockout Guard: Cannot demote the sole active Platform Admin (`admin`). Assign another admin first.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    const audit = createAuditEntry({
      actorRole: access.role,
      actorId: access.actorId,
      actorName: access.actorName,
      category: "rbac_change",
      actionLabel: `Operator role -> ${nextRole}`,
      targetResourceId: operatorId,
      reason: reason.trim(),
    });
    set((state) => ({
      operators: state.operators.map((op) =>
        op.operatorId === operatorId ? { ...op, role: nextRole } : op,
      ),
      auditLogs: [audit, ...state.auditLogs],
      lastError: null,
      lastActionNotice: `Updated RBAC role for ${operatorId} to ${nextRole} (audit logged).`,
    }));
    return { ok: true };
  },

  updatePlatformConfig: ({
    maintenanceBannerEnabled,
    maintenanceBannerMessage,
    weeklyNotificationCap,
    reason,
  }) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed || access.role !== "admin") {
      const msg = "Restricted: Only Platform Admin (`admin`) can update Global Platform Configuration.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    if (reason.trim().length < 15) {
      const msg = "Provide platform configuration rationale (minimum 15 characters).";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    const audit = createAuditEntry({
      actorRole: access.role,
      actorId: access.actorId,
      actorName: access.actorName,
      category: "platform_config",
      actionLabel: "Updated Global Platform Governance Flags",
      targetResourceId: "global-config",
      reason: reason.trim(),
    });
    set((state) => ({
      platformConfig: {
        ...state.platformConfig,
        maintenanceBannerEnabled,
        maintenanceBannerMessage,
        weeklyNotificationCap,
      },
      auditLogs: [audit, ...state.auditLogs],
      lastError: null,
      lastActionNotice: "Global Platform Configuration updated (Voice/WhatsApp/ML-Bypass locks preserved).",
    }));
    return { ok: true };
  },

  setLiveSession: (session) => {
    set({
      liveSessionRole: session?.role ?? null,
      liveActorId: session?.userId ?? null,
      liveActorName: session?.fullName ?? null,
    });
    if (session && (session.role === "admin" || session.role === "ops")) {
      void get().hydrateLiveAdminData();
    }
  },

  hydrateLiveAdminData: async () => {
    if (getServiceMode() !== "live") return;
    const baseUrl = getLiveApiBaseUrl();
    try {
      const [scrubbed, logs, models, jobs] = await Promise.all([
        apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/admin/customers/scrubbed").catch(() => []),
        apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/admin/audit-logs").catch(() => []),
        apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/admin/models").catch(() => []),
        apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/admin/ingestion/jobs").catch(() => []),
      ]);
      set((state) => ({
        customers:
          scrubbed.length > 0
            ? scrubbed.map((c, idx) => ({
                ...state.customers[0]!,
                customerId: String(c.customer_id ?? `cust-${idx}`),
                maskedAlias: String(c.masked_alias ?? "Customer"),
                cityBand: String(c.city_band ?? "metro_tier1") as never,
                onboardingStatus: String(c.onboarding_status ?? "in_progress") as never,
                completionPercent: Number(c.completion_percent ?? 0),
                grantedConsentCount: Number(c.granted_consent_count ?? 0),
                hasCalculationRun: Boolean(c.has_calculation_run),
                hasBookedAppointment: Boolean(c.has_booked_appointment),
                isSyntheticFixture: Boolean(c.is_synthetic_fixture),
                dataOrigin: c.is_synthetic_fixture ? "synthetic_demo" : "live_verified",
              }))
            : state.customers,
        auditLogs:
          logs.length > 0
            ? logs.map((l) => ({
                auditId: String(l.id ?? ""),
                timestamp: String(l.created_at ?? new Date().toISOString()),
                actorRole: (l.actor_role === "ops" ? "ops" : "admin") as "admin" | "ops",
                actorId: "live-actor",
                actorName: String(l.actor_name ?? "Operator"),
                category: String(l.category ?? "platform_config") as never,
                actionLabel: String(l.action_label ?? ""),
                targetResourceId: String(l.target_resource_id ?? ""),
                reason: String(l.reason ?? ""),
                confirmationVerified: true,
                persistenceScope: "local_preview_session_only",
              }))
            : state.auditLogs,
        models:
          models.length > 0
            ? state.models.map((existing) => {
                const match = models.find((m) => String(m.model_id ?? "") === existing.modelId);
                if (!match) return existing;
                return {
                  ...existing,
                  status: String(match.deployment_status ?? existing.status) as never,
                  notes: String(match.notes ?? existing.notes),
                };
              })
            : state.models,
        ingestionJobs:
          jobs.length > 0
            ? jobs.map((j) => ({
                jobId: String(j.job_code ?? j.id ?? ""),
                sourceTitle: String(j.source_title ?? j.source_url ?? "Olostep Crawl"),
                insurerName: "Live Insurer Source",
                pipelineStage: String(j.pipeline_stage ?? "requires_review") as never,
                parserVersion: "olostep-navisure-docintel",
                checksum: String(j.checksum ?? ""),
                freshnessStatus: "stale_review_needed" as never,
                errorDetail: null,
                updatedAt: String(j.created_at ?? new Date().toISOString()),
                dataOrigin: "live_verified",
              }))
            : state.ingestionJobs,
        lastActionNotice: "Synchronized live governance queues from FastAPI.",
      }));
    } catch {
      // Keep non-blocking notice cleanly
    }
  },

  resetAdminPortalState: () =>
    set({
      personaMode: "platform_admin",
      advisors: buildInitialAdminAdvisors(),
      customers: buildInitialScrubbedCustomers(),
      insurers: buildInitialAdminInsurers(),
      products: buildInitialAdminProducts(),
      rules: buildInitialEligibilityRules(),
      appointments: buildInitialAppointmentOversight(),
      policyLensReviews: buildInitialPolicyLensReviews(),
      recommendationAudits: buildInitialRecommendationAudits(),
      feedbackItems: buildInitialFeedbackItems(),
      ingestionJobs: buildInitialIngestionJobs(),
      models: buildInitialModelOpsEntries(),
      services: buildInitialServiceNodes(),
      consentTemplates: buildInitialConsentTemplates(),
      outboxQueue: buildInitialOutboxQueue(),
      auditLogs: buildInitialAuditLogs(),
      operators: buildInitialRbacOperators(),
      platformConfig: { ...INITIAL_PLATFORM_CONFIG },
      lastError: null,
      lastActionNotice: null,
    }),
}));
