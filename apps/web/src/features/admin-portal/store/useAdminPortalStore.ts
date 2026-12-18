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
  AdminChannelReadinessEntry,
  AdminConsentTemplateItem,
  AdminCustomerScrubbedSummary,
  AdminEligibilityRule,
  AdminFeedbackItem,
  AdminGlobalPlatformConfig,
  AdminExtractionEvidenceItem,
  AdminIngestionJobItem,
  AdminInsurerRecord,
  AdminManagedProduct,
  AdminModelOpsEntry,
  AdminOutboxQueueItem,
  AdminPersonaPreviewMode,
  AdminPolicyLensHumanReviewItem,
  AdminPrivacyRequestItem,
  AdminProvenanceTier,
  AdminPublicationState,
  AdminRbacOperatorAccount,
  AdminRecommendationAuditItem,
  AdminServiceIntegrationNode,
  AdminSpecialistRuntimeItem,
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
  specialists: AdminSpecialistRuntimeItem[];
  livePlatformProbe: {
    mlWorkerReachable: boolean;
    mlWorkerStatus?: string;
    mlWorkerProvider?: string;
    zerogpuQuota?: {
      dailyLimitSeconds: number;
      usedSeconds: number;
      remainingSeconds: number;
      exhausted: boolean;
      resetAt: string | null;
      lastExhaustedReason: string | null;
    } | null;
    n8nReachable: boolean;
    redisReachable: boolean;
    olostepConfigured: boolean;
    geminiConfigured: boolean;
    sarvamConfigured: boolean;
    resendConfigured: boolean;
    voiceTelephonyLocked: boolean;
    whatsappLocked: boolean;
    outboxPending: number;
    outboxDispatched: number;
  } | null;
  consentTemplates: AdminConsentTemplateItem[];
  outboxQueue: AdminOutboxQueueItem[];
  auditLogs: AdminAuditLogEntry[];
  operators: AdminRbacOperatorAccount[];
  privacyRequests: AdminPrivacyRequestItem[];
  channelReadiness: Record<string, AdminChannelReadinessEntry>;
  activeJobEvidence: Record<
    string,
    { job: Record<string, unknown>; evidence: AdminExtractionEvidenceItem[]; hasArchivedPdf: boolean }
  >;
  platformConfig: AdminGlobalPlatformConfig;
  liveHydrating: boolean;
  liveHydrated: boolean;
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
  runOlostepCrawl: (params: {
    sourceUrl: string;
    insurerName: string;
    productName?: string;
    category: "pure_term" | "term_return_of_premium" | "whole_life" | "savings_hybrid";
  }) => Promise<{ ok: boolean; jobCode?: string; error?: string }>;
  reviewIngestionJob: (params: {
    jobCode: string;
    action: "approve_and_publish" | "reject_stale";
    rationale: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  loadIngestionJobEvidence: (jobCode: string) => Promise<{ ok: boolean; error?: string }>;
  verifyIngestionEvidenceItem: (params: {
    jobCode: string;
    evidenceId: string;
    verificationStatus: "verified" | "rejected" | "conflicting" | "unknown";
    correctedValue?: string;
    reviewerNote: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  scheduleIngestionRefresh: () => Promise<{ ok: boolean; error?: string }>;
  sendTestCommunicationEmail: (params: {
    toEmail: string;
    subject: string;
    bodyText: string;
  }) => Promise<{ ok: boolean; externalId?: string; error?: string }>;
  executePrivacyDeletion: (params: {
    requestId: string;
    rationale: string;
  }) => Promise<{ ok: boolean; error?: string }>;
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

const isLiveModeInit = getServiceMode() === "live";
let _adminHydrateInFlight: Promise<void> | null = null;

export const useAdminPortalStore = create<AdminPortalState>((set, get) => ({
  personaMode: "platform_admin",
  liveSessionRole: null,
  liveActorId: null,
  liveActorName: null,
  advisors: isLiveModeInit ? [] : buildInitialAdminAdvisors(),
  customers: isLiveModeInit ? [] : buildInitialScrubbedCustomers(),
  insurers: isLiveModeInit ? [] : buildInitialAdminInsurers(),
  products: isLiveModeInit ? [] : buildInitialAdminProducts(),
  rules: isLiveModeInit ? [] : buildInitialEligibilityRules(),
  appointments: isLiveModeInit ? [] : buildInitialAppointmentOversight(),
  policyLensReviews: isLiveModeInit ? [] : buildInitialPolicyLensReviews(),
  recommendationAudits: isLiveModeInit ? [] : buildInitialRecommendationAudits(),
  feedbackItems: isLiveModeInit ? [] : buildInitialFeedbackItems(),
  ingestionJobs: isLiveModeInit ? [] : buildInitialIngestionJobs(),
  models: isLiveModeInit ? [] : buildInitialModelOpsEntries(),
  services: isLiveModeInit ? [] : buildInitialServiceNodes(),
  specialists: [],
  livePlatformProbe: null,
  consentTemplates: isLiveModeInit ? [] : buildInitialConsentTemplates(),
  outboxQueue: isLiveModeInit ? [] : buildInitialOutboxQueue(),
  auditLogs: isLiveModeInit ? [] : buildInitialAuditLogs(),
  operators: isLiveModeInit ? [] : buildInitialRbacOperators(),
  privacyRequests: [],
  channelReadiness: {},
  activeJobEvidence: {},
  platformConfig: { ...INITIAL_PLATFORM_CONFIG },
  liveHydrating: isLiveModeInit,
  liveHydrated: !isLiveModeInit,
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
    const target = get().advisors.find((a) => a.advisorId === advisorId);
    const nextReviewed = target ? !target.checklistReviewed : true;
    set((state) => ({
      advisors: state.advisors.map((a) =>
        a.advisorId === advisorId ? { ...a, checklistReviewed: nextReviewed } : a,
      ),
      lastError: null,
      lastActionNotice: `Updated credential review checklist for ${advisorId}.`,
    }));
    if (getServiceMode() === "live") {
      void apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/admin/advisors/${encodeURIComponent(advisorId)}/ops-checklist`,
        {
          method: "POST",
          body: JSON.stringify({
            checklist_reviewed: nextReviewed,
            rationale: `Admin/Ops toggled checklist reviewed state to ${nextReviewed}.`,
          }),
        },
      )
        .then(() => void get().hydrateLiveAdminData())
        .catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "Ops checklist update failed." });
        });
    }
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
    if (getServiceMode() === "live") {
      void apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/admin/advisors/${encodeURIComponent(advisorId)}/decision`,
        {
          method: "POST",
          body: JSON.stringify({ decision: nextStage, rationale: reason.trim() }),
        },
      )
        .then(() => void get().hydrateLiveAdminData())
        .catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "Advisor decision API failed." });
        });
    }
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
    const targetInsurer = get().insurers.find((ins) => ins.insurerId === insurerId);
    const nextHold = !(targetInsurer?.maintenanceHold ?? false);
    set((state) => ({
      insurers: state.insurers.map((ins) =>
        ins.insurerId === insurerId ? { ...ins, maintenanceHold: nextHold } : ins,
      ),
      auditLogs: [audit, ...state.auditLogs],
      lastError: null,
      lastActionNotice: `Updated insurer hold status for ${insurerId} (audit logged).`,
    }));
    if (getServiceMode() === "live") {
      void apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/admin/insurers/${encodeURIComponent(insurerId)}/hold`,
        {
          method: "POST",
          body: JSON.stringify({ maintenance_hold: nextHold, rationale: reason.trim() }),
        },
      )
        .then(() => void get().hydrateLiveAdminData())
        .catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "Insurer hold API failed." });
        });
    }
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
      const targetState =
        nextState === "published_demo"
          ? "published_live"
          : nextState === "unpublished"
            ? "paused"
            : nextState;
      void apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/admin/products/${encodeURIComponent(productId)}/state`,
        {
          method: "POST",
          body: JSON.stringify({ publication_state: targetState, rationale: reason.trim() }),
        },
      )
        .then(() => void get().hydrateLiveAdminData())
        .catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "Product state update API failed." });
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
    if (getServiceMode() === "live") {
      void apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/admin/rules/${encodeURIComponent(input.ruleId)}`,
        {
          method: "POST",
          body: JSON.stringify({
            min_entry_age: input.minEntryAge,
            max_entry_age: input.maxEntryAge,
            min_monthly_income_inr: input.minMonthlyIncomeInr,
            active: input.active,
            rationale: input.reason.trim(),
          }),
        },
      )
        .then(() => void get().hydrateLiveAdminData())
        .catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "Eligibility rule update API failed." });
        });
    }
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
    if (getServiceMode() === "live") {
      const apiDisp =
        disposition === "escalated_insurer_check"
          ? "escalated_legal"
          : disposition === "resolved"
            ? "verified_clause"
            : disposition;
      void apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/admin/policylens/reviews/${encodeURIComponent(reviewId)}`,
        {
          method: "POST",
          body: JSON.stringify({ disposition: apiDisp, reviewer_note: note.trim() }),
        },
      )
        .then(() => void get().hydrateLiveAdminData())
        .catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "PolicyLens review API failed." });
        });
    }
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

  runOlostepCrawl: async ({ sourceUrl, insurerName, productName, category }) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed) return { ok: false, error: access.reason };
    if (getServiceMode() !== "live") {
      return {
        ok: false,
        error: "Live Olostep crawling runs only in NEXT_PUBLIC_SERVICE_MODE=live with OLOSTEP_API_KEY.",
      };
    }
    try {
      const res = await apiFetchJson<{ job_code?: string; product_code?: string }>(
        { baseUrl: getLiveApiBaseUrl() },
        "/api/v1/admin/ingestion/olostep-crawl",
        {
          method: "POST",
          body: JSON.stringify({
            source_url: sourceUrl,
            insurer_name: insurerName,
            product_name: productName || undefined,
            category,
          }),
        },
      );
      await get().hydrateLiveAdminData();
      set({
        lastError: null,
        lastActionNotice: `Olostep crawl queued ${res.job_code ?? "job"} (${res.product_code ?? "draft"}) awaiting Admin verification.`,
      });
      return { ok: true, jobCode: res.job_code };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Olostep crawl failed.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
  },

  reviewIngestionJob: async ({ jobCode, action, rationale }) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed || access.role !== "admin") {
      const msg = "Restricted: Only Platform Admin (`admin`) can approve and publish crawled products.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    if (rationale.trim().length < 15) {
      const msg = "Provide publication rationale (minimum 15 characters).";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    if (getServiceMode() !== "live") {
      set((state) => ({
        ingestionJobs: state.ingestionJobs.map((j) =>
          j.jobId === jobCode
            ? { ...j, pipelineStage: action === "approve_and_publish" ? "completed" : "requires_review" }
            : j,
        ),
        lastActionNotice: `Local Preview disposition recorded for ${jobCode}.`,
      }));
      return { ok: true };
    }
    try {
      await apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/admin/ingestion/jobs/${encodeURIComponent(jobCode)}/review`,
        {
          method: "POST",
          body: JSON.stringify({ action, rationale: rationale.trim() }),
        },
      );
      await get().hydrateLiveAdminData();
      set({
        lastError: null,
        lastActionNotice: `Ingestion job ${jobCode} -> ${action} persisted cleanly.`,
      });
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Ingestion review failed.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
  },

  loadIngestionJobEvidence: async (jobCode) => {
    if (getServiceMode() !== "live") return { ok: true };
    try {
      const res = await apiFetchJson<{
        job: Record<string, unknown>;
        evidence: Array<Record<string, unknown>>;
        has_archived_pdf?: boolean;
      }>({ baseUrl: getLiveApiBaseUrl() }, `/api/v1/admin/ingestion/jobs/${encodeURIComponent(jobCode)}/evidence`);
      const mapped: AdminExtractionEvidenceItem[] = (res.evidence ?? []).map((ev) => ({
        id: String(ev.id ?? ""),
        fieldKey: String(ev.field_key ?? ""),
        extractedValueText: ev.extracted_value_text ? String(ev.extracted_value_text) : null,
        sourceUrl: String(ev.source_url ?? ""),
        documentName: String(ev.document_name ?? "official_source"),
        pageNumber: ev.page_number != null ? Number(ev.page_number) : null,
        sectionRef: ev.section_ref ? String(ev.section_ref) : null,
        supportingText: ev.supporting_text ? String(ev.supporting_text) : null,
        extractionMethod: String(ev.extraction_method ?? "deterministic"),
        confidence: Number(ev.confidence ?? 0),
        verificationStatus: String(ev.verification_status ?? "pending_review") as AdminExtractionEvidenceItem["verificationStatus"],
        reviewerNote: ev.reviewer_note ? String(ev.reviewer_note) : null,
        verifiedAt: ev.verified_at ? String(ev.verified_at) : null,
      }));
      set((state) => ({
        activeJobEvidence: {
          ...state.activeJobEvidence,
          [jobCode]: {
            job: res.job ?? {},
            evidence: mapped,
            hasArchivedPdf: Boolean(res.has_archived_pdf),
          },
        },
        lastError: null,
      }));
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load field evidence.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
  },

  verifyIngestionEvidenceItem: async ({
    jobCode,
    evidenceId,
    verificationStatus,
    correctedValue,
    reviewerNote,
  }) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed || access.role !== "admin") {
      return { ok: false, error: "Restricted: Only Platform Admin (`admin`) can verify field evidence." };
    }
    if (getServiceMode() !== "live") return { ok: true };
    try {
      await apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/admin/ingestion/jobs/${encodeURIComponent(jobCode)}/evidence/${encodeURIComponent(evidenceId)}/verify`,
        {
          method: "POST",
          body: JSON.stringify({
            verification_status: verificationStatus,
            corrected_value: correctedValue?.trim() || undefined,
            reviewer_note: reviewerNote.trim(),
          }),
        },
      );
      await Promise.all([get().loadIngestionJobEvidence(jobCode), get().hydrateLiveAdminData()]);
      set({ lastError: null, lastActionNotice: `Saved ${verificationStatus} decision on evidence item.` });
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to verify evidence item.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
  },

  scheduleIngestionRefresh: async () => {
    if (getServiceMode() !== "live") {
      set({ lastActionNotice: "Scheduled refresh triggers live ARQ + Olostep jobs in live mode." });
      return { ok: true };
    }
    try {
      const res = await apiFetchJson<{ refreshed?: number; checked_sources?: number }>(
        { baseUrl: getLiveApiBaseUrl() },
        "/api/v1/admin/ingestion/schedule-refresh",
        { method: "POST" },
      );
      await get().hydrateLiveAdminData();
      const count = res.refreshed ?? res.checked_sources ?? 0;
      set({
        lastError: null,
        lastActionNotice: `Scheduled refresh inspected ${count} permitted public source(s).`,
      });
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Scheduled refresh failed.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
  },

  sendTestCommunicationEmail: async ({ toEmail, subject, bodyText }) => {
    if (getServiceMode() !== "live") {
      return { ok: false, error: "Transactional email dispatch runs in live mode only." };
    }
    try {
      const res = await apiFetchJson<{ external_id?: string }>(
        { baseUrl: getLiveApiBaseUrl() },
        "/api/v1/admin/communications/send-test-email",
        {
          method: "POST",
          body: JSON.stringify({ to_email: toEmail, subject, body_text: bodyText }),
        },
      );
      set({
        lastError: null,
        lastActionNotice: `Test email accepted by Resend (${res.external_id ?? "queued"}).`,
      });
      return { ok: true, externalId: res.external_id };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Test email dispatch failed.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
  },

  executePrivacyDeletion: async ({ requestId, rationale }) => {
    const access = resolveAdminPortalAccess({
      serviceMode: getServiceMode(),
      personaMode: get().personaMode,
      liveSessionRole: get().liveSessionRole,
      liveActorId: get().liveActorId,
      liveActorName: get().liveActorName,
    });
    if (!access.allowed || access.role !== "admin") {
      const msg = "Restricted: Only Platform Admin (`admin`) can execute DPDP erasure.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    if (rationale.trim().length < 15) {
      return { ok: false, error: "Provide deletion execution rationale (min 15 characters)." };
    }
    if (getServiceMode() !== "live") {
      return { ok: false, error: "Live DPDP deletion executes against PostgreSQL in live mode." };
    }
    try {
      await apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/admin/privacy-requests/${encodeURIComponent(requestId)}/execute-deletion`,
        { method: "POST" },
      );
      await get().hydrateLiveAdminData();
      set({
        lastError: null,
        lastActionNotice: `Executed DPDP erasure request ${requestId}.`,
      });
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "DPDP deletion failed.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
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
    const target = get().models.find((m) => m.modelId === modelId);
    const nextReady = target ? !target.rollbackGateReady : true;
    set((state) => ({
      models: state.models.map((m) =>
        m.modelId === modelId ? { ...m, rollbackGateReady: nextReady } : m,
      ),
      lastError: null,
      lastActionNotice: `Updated rollback verification gate for ${modelId} (${nextReady ? "Armed" : "Disarmed"}).`,
    }));
    if (getServiceMode() === "live") {
      void apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/admin/models/${encodeURIComponent(modelId)}/rollback-gate`,
        {
          method: "POST",
          body: JSON.stringify({
            rollback_gate_ready: nextReady,
            rationale: `Admin toggled rollback gate for ${modelId} to ${nextReady}.`,
          }),
        },
      )
        .then(() => void get().hydrateLiveAdminData())
        .catch((err) => {
          set({
            lastError: err instanceof Error ? err.message : "Failed to persist rollback gate.",
          });
        });
    }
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
    if (getServiceMode() === "live") {
      void apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/admin/users/${encodeURIComponent(operatorId)}/role`,
        {
          method: "POST",
          body: JSON.stringify({ role: nextRole, active: true, rationale: reason.trim() }),
        },
      )
        .then(() => void get().hydrateLiveAdminData())
        .catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "RBAC role update API failed." });
        });
    }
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
    if (getServiceMode() === "live") {
      void apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        "/api/v1/admin/platform/config",
        {
          method: "PUT",
          body: JSON.stringify({
            maintenance_banner_enabled: maintenanceBannerEnabled,
            maintenance_banner_message: maintenanceBannerMessage,
            weekly_notification_cap: weeklyNotificationCap,
            rationale: reason.trim(),
          }),
        },
      )
        .then(() => void get().hydrateLiveAdminData())
        .catch((err) => {
          set({
            lastError: err instanceof Error ? err.message : "Platform config API update failed.",
          });
        });
    }
    return { ok: true };
  },

  setLiveSession: (session) => {
    const prevActorId = get().liveActorId;
    const isAdminOrOps = Boolean(session && (session.role === "admin" || session.role === "ops"));
    set({
      liveSessionRole: session?.role ?? null,
      liveActorId: session?.userId ?? null,
      liveActorName: session?.fullName ?? null,
      ...(session === null ? { liveHydrated: false, liveHydrating: false } : {}),
    });
    if (isAdminOrOps && (prevActorId !== session?.userId || !get().liveHydrated)) {
      void get().hydrateLiveAdminData();
    }
  },

  hydrateLiveAdminData: async () => {
    if (getServiceMode() !== "live") return;
    if (_adminHydrateInFlight) return _adminHydrateInFlight;
    const baseUrl = getLiveApiBaseUrl();
    set({ liveHydrating: true });
    _adminHydrateInFlight = (async () => {
      try {
        // Two bounded waves keep Supabase Supavisor session pool usage well under 15 connections.
        const [
          scrubbed,
          logs,
          models,
          jobs,
          advisorsLive,
          productsLive,
          insurersLive,
        ] = await Promise.all([
          apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/admin/customers/scrubbed").catch(() => null),
          apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/admin/audit-logs").catch(() => null),
          apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/admin/models").catch(() => null),
          apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/admin/ingestion/jobs").catch(() => null),
          apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/admin/advisors").catch(() => null),
          apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/admin/products").catch(() => null),
          apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/admin/insurers").catch(() => null),
        ]);
        const [
          rulesLive,
          policylensReviewsLive,
          readiness,
          privacyReqs,
          platformStatus,
          outboxLive,
          platformConfigLive,
        ] = await Promise.all([
          apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/admin/rules").catch(() => null),
          apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/admin/policylens/reviews").catch(() => null),
          apiFetchJson<Record<string, AdminChannelReadinessEntry>>(
            { baseUrl },
            "/api/v1/admin/communications/readiness",
          ).catch(() => ({})),
          apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/privacy-requests").catch(() => null),
          apiFetchJson<Record<string, unknown>>({ baseUrl }, "/api/v1/admin/platform/status").catch(() => null),
          apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/admin/outbox").catch(() => null),
          apiFetchJson<Record<string, unknown>>({ baseUrl }, "/api/v1/admin/platform/config").catch(() => null),
        ]);
      set((state) => ({
        insurers:
          insurersLive !== null
            ? insurersLive.map((ins, idx) => ({
                insurerId: String(ins.insurer_code ?? ins.id ?? `ins-${idx}`),
                displayName: String(ins.display_name ?? "Insurer"),
                legalName: ins.legal_name ? String(ins.legal_name) : null,
                brandName: ins.brand_name ? String(ins.brand_name) : null,
                category: String(ins.category ?? "india_readiness_slot") as AdminInsurerRecord["category"],
                regulatoryRef: String(ins.regulatory_ref ?? "IRDAI Registered"),
                readinessState: String(ins.readiness_state ?? "on_hold") as AdminInsurerRecord["readinessState"],
                maintenanceHold: Boolean(ins.maintenance_hold),
                supportedCategories: Array.isArray(ins.supported_categories)
                  ? (ins.supported_categories as string[])
                  : ["pure_term"],
                freshnessNote: String(ins.freshness_note ?? ""),
                websiteUrl: ins.website_url ? String(ins.website_url) : null,
                companyDescription: ins.company_description ? String(ins.company_description) : null,
                verifiedAt: ins.verified_at ? String(ins.verified_at) : null,
                dataOrigin: ins.is_synthetic_fixture ? "synthetic_demo" : "live_verified",
              }))
            : state.insurers,
        rules:
          rulesLive !== null
            ? rulesLive.map((r, idx) => ({
                ruleId: String(r.rule_code ?? r.id ?? `rule-${idx}`),
                name: String(r.name ?? "Suitability Hard Filter"),
                fieldKey: String(r.field_key ?? "applicant.ageYears"),
                operator: String(r.operator ?? "between") as AdminEligibilityRule["operator"],
                thresholdSummary: String(r.threshold_summary ?? ""),
                minEntryAge: Number(r.min_entry_age ?? 18),
                maxEntryAge: Number(r.max_entry_age ?? 65),
                minMonthlyIncomeInr: Number(r.min_monthly_income_inr ?? 0),
                hardFilterPriority: Number(r.hard_filter_priority ?? idx + 1),
                active: Boolean(r.active),
                version: String(r.version ?? "v1.0-deterministic"),
                lastModifiedBy: String(r.modified_by ?? "system"),
                lastModifiedAt: String(r.updated_at ?? new Date().toISOString()),
              }))
            : state.rules,
        policyLensReviews:
          policylensReviewsLive !== null
            ? policylensReviewsLive.map((rv, idx) => ({
                reviewId: String(rv.review_code ?? rv.id ?? `rev-${idx}`),
                analysisId: String(rv.document_id ?? ""),
                documentLabel: String(rv.document_label ?? "Policy Document"),
                claimText: String(rv.claim_text ?? ""),
                citedSection: String(rv.cited_section ?? ""),
                verdict: String(rv.verdict_baseline ?? "unknown_requires_review") as AdminPolicyLensHumanReviewItem["verdict"],
                disposition: String(rv.disposition ?? "pending_review") as AdminPolicyLensHumanReviewItem["disposition"],
                reviewerNote: String(rv.reviewer_note ?? ""),
                dataOrigin: rv.data_origin === "live_verified" ? "live_verified" : "synthetic_demo",
              }))
            : state.policyLensReviews,
        advisors:
          advisorsLive !== null
            ? advisorsLive.map((a, idx) => {
                const existing = state.advisors.find(
                  (e) => e.advisorId === String(a.advisor_code ?? a.id ?? ""),
                );
                const stage = String(a.verification_stage ?? "pending_admin_review") as never;
                return {
                  advisorId: String(a.advisor_code ?? a.id ?? `adv-${idx}`),
                  fullName: String(a.full_name ?? "Advisor"),
                  verificationStatus:
                    stage === "verified"
                      ? "verified"
                      : stage === "suspended" || stage === "rejected"
                        ? "suspended"
                        : "pending_verification",
                  specializations: Array.isArray(a.specializations)
                    ? (a.specializations as never)
                    : ["pure_term"],
                  languages: Array.isArray(a.languages) ? (a.languages as never) : ["en"],
                  yearsExperience: Number(a.years_experience ?? 0),
                  isSyntheticFixture: Boolean(a.is_synthetic_fixture),
                  dataOrigin: a.is_synthetic_fixture ? "synthetic_demo" : "live_verified",
                  cityRegion: String(a.city_region ?? "India"),
                  contactEmail: String(a.contact_email ?? ""),
                  credentialReference: String(a.credential_reference ?? ""),
                  submittedAt: String(a.updated_at ?? new Date().toISOString()),
                  guidanceApproach: String(a.guidance_approach ?? ""),
                  syntheticBio: existing?.syntheticBio ?? "",
                  verificationStage: stage,
                  checklistReviewed: Boolean(a.checklist_reviewed),
                  lastDecisionReason: a.last_decision_reason ? String(a.last_decision_reason) : null,
                  openSlotCount: existing?.openSlotCount ?? 0,
                  bookedSlotCount: existing?.bookedSlotCount ?? 0,
                };
              })
            : state.advisors,
        products:
          productsLive !== null
            ? productsLive.map((p, idx) => {
                const existing = state.products.find(
                  (e) => e.productId === String(p.product_code ?? ""),
                );
                const fallbackEvidence = {
                  publisher: "Official Insurer",
                  sourceUrl: "",
                  documentTitle: String(p.product_name ?? "Policy Brochure"),
                  productVersion: "v1",
                  retrievalTimestamp: new Date().toISOString(),
                  checksum: "",
                  reviewStatus: "requires_human_review" as const,
                };
                return {
                  productId: String(p.product_code ?? p.id ?? `prod-${idx}`),
                  insurerName: String(p.insurer_name ?? existing?.insurerName ?? "Insurer"),
                  insurerCode: p.insurer_code ? String(p.insurer_code) : existing?.insurerCode,
                  productName: String(p.product_name ?? existing?.productName ?? "Product"),
                  category: String(p.category ?? existing?.category ?? "pure_term") as never,
                  isSyntheticFixture: Boolean(p.is_synthetic_fixture),
                  dataOrigin: p.is_synthetic_fixture ? ("synthetic_demo" as const) : ("live_verified" as const),
                  provenanceTier: String(p.provenance_tier ?? existing?.provenanceTier ?? "document_extracted") as AdminProvenanceTier,
                  publicationState: String(p.publication_state ?? "draft") as AdminPublicationState,
                  minEntryAge: Number(p.min_entry_age ?? existing?.minEntryAge ?? 18),
                  maxEntryAge: Number(p.max_entry_age ?? existing?.maxEntryAge ?? 65),
                  minSumAssuredInr: Number(p.min_sum_assured_inr ?? existing?.minSumAssuredInr ?? 0),
                  maxSumAssuredInr: Number(p.max_sum_assured_inr ?? existing?.maxSumAssuredInr ?? 0),
                  minTenureYears: Number(p.min_tenure_years ?? existing?.minTenureYears ?? 5),
                  maxTenureYears: Number(p.max_tenure_years ?? existing?.maxTenureYears ?? 40),
                  keyBenefits: Array.isArray(p.key_benefits)
                    ? (p.key_benefits as string[])
                    : (existing?.keyBenefits ?? []),
                  keyExclusions: Array.isArray(p.key_exclusions)
                    ? (p.key_exclusions as string[])
                    : (existing?.keyExclusions ?? []),
                  limitations: Array.isArray(p.limitations)
                    ? (p.limitations as string[])
                    : (existing?.limitations ?? []),
                  lastAuditedAt: String(p.last_audited_at ?? new Date().toISOString()),
                  evidence: {
                    ...(existing?.evidence ?? fallbackEvidence),
                    publisher: String(p.publisher ?? existing?.evidence.publisher ?? "Insurer"),
                    sourceUrl: String(p.source_url ?? existing?.evidence.sourceUrl ?? ""),
                    productVersion: String(p.product_version ?? "v1"),
                    checksum: String(p.checksum ?? ""),
                    reviewStatus: String(p.review_status ?? "requires_human_review") as never,
                  },
                };
              })
            : state.products,
        privacyRequests: (privacyReqs ?? []).map((r) => ({
          requestId: String(r.id ?? ""),
          requestCode: String(r.request_code ?? r.id ?? ""),
          requestType: String(r.request_type ?? ""),
          status: String(r.status ?? "requested"),
          reason: String(r.reason ?? r.notes ?? ""),
          createdAt: String(r.created_at ?? ""),
        })),
        channelReadiness: readiness,
        customers:
          scrubbed !== null
            ? scrubbed.map((c, idx) => ({
                customerId: String(c.customer_id ?? `cust-${idx}`),
                maskedAlias: String(c.masked_alias ?? "Customer"),
                cityBand: String(c.city_band ?? "metro_tier1"),
                onboardingStatus: String(c.onboarding_status ?? "in_progress") as AdminCustomerScrubbedSummary["onboardingStatus"],
                completionPercent: Number(c.completion_percent ?? 0),
                grantedConsentCount: Number(c.granted_consent_count ?? 0),
                hasCalculationRun: Boolean(c.has_calculation_run),
                hasBookedAppointment: Boolean(c.has_booked_appointment),
                supportNoteStatus: String(c.support_note_status ?? "none") as AdminCustomerScrubbedSummary["supportNoteStatus"],
                dataOrigin: c.is_synthetic_fixture ? ("synthetic_demo" as const) : ("live_verified" as const),
              }))
            : state.customers,
        auditLogs:
          logs !== null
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
                persistenceScope: "live_postgresql_worm_audit",
              }))
            : state.auditLogs,
        models:
          models !== null && models.length > 0
            ? (state.models.length > 0 ? state.models : buildInitialModelOpsEntries()).map((existing) => {
                const match = models.find((m) => String(m.model_id ?? "") === existing.modelId);
                if (!match) return existing;
                const runtimeStatus = String(
                  match.status ?? match.deployment_status ?? existing.status,
                ) as AdminModelOpsEntry["status"];
                const evalSummary = match.eval_summary ? String(match.eval_summary) : null;
                const evalSliceReadiness = { ...existing.evalSliceReadiness };
                const activeEvalStatus =
                  runtimeStatus === "healthy" || runtimeStatus === "ready" || runtimeStatus === "live";
                if (existing.modelId === "ai4bharat/IndicBERTv2-MLM-only" && evalSummary) {
                  for (const loc of Object.keys(evalSliceReadiness) as Array<keyof typeof evalSliceReadiness>) {
                    evalSliceReadiness[loc] = "synthetic_smoke";
                  }
                } else if (evalSummary && activeEvalStatus) {
                  evalSliceReadiness.en = "synthetic_smoke";
                }
                const rawQuota = match.zerogpu_quota as Record<string, unknown> | undefined;
                return {
                  ...existing,
                  status: runtimeStatus,
                  revisionPin: String(match.revision_pin ?? existing.revisionPin),
                  licenseName: String(match.license_name ?? existing.licenseName),
                  fineTuningPriority: String(
                    match.fine_tuning_priority ?? existing.fineTuningPriority,
                  ),
                  datasetProvenanceStatus: String(
                    match.dataset_provenance_status ?? existing.datasetProvenanceStatus,
                  ) as AdminModelOpsEntry["datasetProvenanceStatus"],
                  rollbackGateReady: Boolean(match.rollback_gate_ready),
                  evalSummary,
                  workerReachable: Boolean(match.worker_reachable),
                  residentInMemory: Boolean(match.resident_in_memory),
                  computeTier: match.compute_tier === "zero_gpu" ? "zero_gpu" : "cpu",
                  runtimeProvider: match.runtime_provider ? String(match.runtime_provider) : undefined,
                  checkpointProvenance: match.checkpoint_provenance
                    ? String(match.checkpoint_provenance)
                    : null,
                  lastHealthcheckAt: match.last_healthcheck_at
                    ? String(match.last_healthcheck_at)
                    : null,
                  lastInferenceAt: match.last_inference_at
                    ? String(match.last_inference_at)
                    : null,
                  lastLatencyMs:
                    typeof match.last_latency_ms === "number" ? match.last_latency_ms : null,
                  lastError: match.last_error ? String(match.last_error) : null,
                  zerogpuQuota: rawQuota
                    ? {
                        dailyLimitSeconds: Number(rawQuota.daily_limit_seconds ?? 300),
                        usedSeconds: Number(rawQuota.used_seconds ?? 0),
                        remainingSeconds: Number(rawQuota.remaining_seconds ?? 300),
                        exhausted: Boolean(rawQuota.exhausted),
                        resetAt: rawQuota.reset_at ? String(rawQuota.reset_at) : null,
                        lastExhaustedReason: rawQuota.last_exhausted_reason
                          ? String(rawQuota.last_exhausted_reason)
                          : null,
                      }
                    : null,
                  evalSliceReadiness,
                  notes: String(match.notes ?? existing.notes),
                };
              })
            : state.models,
        services:
          platformStatus && Array.isArray(platformStatus.services)
            ? (platformStatus.services as AdminServiceIntegrationNode[])
            : state.services,
        specialists:
          platformStatus && Array.isArray(platformStatus.specialists)
            ? (platformStatus.specialists as AdminSpecialistRuntimeItem[])
            : state.specialists,
        livePlatformProbe: platformStatus
          ? {
              mlWorkerReachable: Boolean(platformStatus.ml_worker_reachable),
              mlWorkerStatus: platformStatus.ml_worker_status
                ? String(platformStatus.ml_worker_status)
                : undefined,
              mlWorkerProvider: platformStatus.ml_worker_provider
                ? String(platformStatus.ml_worker_provider)
                : undefined,
              zerogpuQuota:
                platformStatus.zerogpu_quota && typeof platformStatus.zerogpu_quota === "object"
                  ? {
                      dailyLimitSeconds: Number(
                        (platformStatus.zerogpu_quota as Record<string, unknown>)
                          .daily_limit_seconds ?? 300,
                      ),
                      usedSeconds: Number(
                        (platformStatus.zerogpu_quota as Record<string, unknown>).used_seconds ?? 0,
                      ),
                      remainingSeconds: Number(
                        (platformStatus.zerogpu_quota as Record<string, unknown>)
                          .remaining_seconds ?? 300,
                      ),
                      exhausted: Boolean(
                        (platformStatus.zerogpu_quota as Record<string, unknown>).exhausted,
                      ),
                      resetAt: (platformStatus.zerogpu_quota as Record<string, unknown>).reset_at
                        ? String(
                            (platformStatus.zerogpu_quota as Record<string, unknown>).reset_at,
                          )
                        : null,
                      lastExhaustedReason: (
                        platformStatus.zerogpu_quota as Record<string, unknown>
                      ).last_exhausted_reason
                        ? String(
                            (platformStatus.zerogpu_quota as Record<string, unknown>)
                              .last_exhausted_reason,
                          )
                        : null,
                    }
                  : null,
              n8nReachable: Boolean(platformStatus.n8n_reachable),
              redisReachable: Boolean(platformStatus.redis_reachable),
              olostepConfigured: Boolean(platformStatus.olostep_configured),
              geminiConfigured: Boolean(platformStatus.gemini_configured),
              sarvamConfigured: Boolean(platformStatus.sarvam_configured),
              resendConfigured: Boolean(platformStatus.resend_configured),
              voiceTelephonyLocked: Boolean(platformStatus.voice_telephony_locked ?? true),
              whatsappLocked: Boolean(platformStatus.whatsapp_locked ?? true),
              outboxPending: Number(
                (platformStatus.outbox_counts as Record<string, unknown> | undefined)?.pending ?? 0,
              ),
              outboxDispatched: Number(
                (platformStatus.outbox_counts as Record<string, unknown> | undefined)?.dispatched ?? 0,
              ),
            }
          : state.livePlatformProbe,
        outboxQueue:
          outboxLive !== null
            ? outboxLive.map((o) => ({
                outboxId: String(o.outbox_id ?? ""),
                channel: String(o.channel ?? "in_app") as AdminOutboxQueueItem["channel"],
                templateKey: String(o.template_key ?? o.event_type ?? ""),
                recipientAlias: String(o.recipient_alias ?? "system"),
                deliveryState: String(o.status ?? "pending") as AdminOutboxQueueItem["deliveryState"],
                createdAt: String(o.created_at ?? new Date().toISOString()),
              }))
            : state.outboxQueue,
        platformConfig: platformConfigLive
          ? {
              serviceModeLabel: "Live Production",
              voiceCallingLocked: Boolean(platformConfigLive.voice_calling_locked ?? true),
              whatsappOtpAndAlertsLocked: Boolean(
                platformConfigLive.whatsapp_otp_and_alerts_locked ?? true,
              ),
              mlRankingBypassDisabled: true,
              maintenanceBannerEnabled: Boolean(platformConfigLive.maintenance_banner_enabled),
              maintenanceBannerMessage: String(
                platformConfigLive.maintenance_banner_message ??
                  state.platformConfig.maintenanceBannerMessage,
              ),
              weeklyNotificationCap: Number(
                platformConfigLive.weekly_notification_cap ??
                  state.platformConfig.weeklyNotificationCap,
              ),
            }
          : state.platformConfig,
        ingestionJobs:
          jobs !== null
            ? jobs.map((j) => ({
                jobId: String(j.job_code ?? j.id ?? ""),
                sourceTitle: String(j.source_title ?? j.source_url ?? "Olostep Crawl"),
                sourceUrl: j.source_url ? String(j.source_url) : undefined,
                insurerName: String(j.insurer_name ?? "Official Insurer Source"),
                pipelineStage: String(j.pipeline_stage ?? "requires_review") as never,
                parserVersion: String(j.parser_version ?? "olostep-navisure-docintel"),
                checksum: String(j.checksum ?? ""),
                freshnessStatus: String(j.freshness_status ?? "fresh") as AdminIngestionJobItem["freshnessStatus"],
                errorDetail: Array.isArray(j.conflict_notes)
                  ? (j.conflict_notes as string[]).join(" | ")
                  : j.conflict_notes
                    ? String(j.conflict_notes)
                    : null,
                detectedUin: j.detected_uin ? String(j.detected_uin) : null,
                archivedDocumentPath: j.archived_document_path ? String(j.archived_document_path) : null,
                archivedPdfUrls: Array.isArray(j.archived_pdf_urls) ? (j.archived_pdf_urls as string[]) : [],
                duplicateOfProductId: j.duplicate_of_product_id ? String(j.duplicate_of_product_id) : null,
                conflictNotes: Array.isArray(j.conflict_notes)
                  ? (j.conflict_notes as string[]).join(" | ")
                  : j.conflict_notes
                    ? String(j.conflict_notes)
                    : null,
                pendingEvidenceCount: Number(j.pending_evidence_count ?? 0),
                verifiedEvidenceCount: Number(j.verified_evidence_count ?? 0),
                rejectedEvidenceCount: Number(j.rejected_evidence_count ?? 0),
                unknownEvidenceCount: Number(j.unknown_evidence_count ?? 0),
                reviewDisposition: j.review_disposition ? String(j.review_disposition) : null,
                updatedAt: String(j.updated_at ?? j.created_at ?? new Date().toISOString()),
                dataOrigin: "live_verified",
              }))
            : state.ingestionJobs,
        lastActionNotice:
          [
            scrubbed,
            logs,
            models,
            jobs,
            advisorsLive,
            productsLive,
            insurersLive,
            rulesLive,
            policylensReviewsLive,
            privacyReqs,
            platformStatus,
            outboxLive,
            platformConfigLive,
          ].some((v) => v === null)
            ? "Partially synchronized live governance queues (one or more feeds unavailable)."
            : "Synchronized live governance queues from FastAPI.",
        lastError:
          [
            scrubbed,
            logs,
            models,
            jobs,
            advisorsLive,
            productsLive,
            insurersLive,
            rulesLive,
            policylensReviewsLive,
            privacyReqs,
            platformStatus,
            outboxLive,
            platformConfigLive,
          ].every((v) => v === null)
            ? "Unable to load live governance queues from FastAPI."
            : null,
      }));
      } catch {
        // Keep non-blocking notice cleanly
      } finally {
        _adminHydrateInFlight = null;
        set({ liveHydrating: false, liveHydrated: true });
      }
    })();
    return _adminHydrateInFlight;
  },

  resetAdminPortalState: () => {
    const live = getServiceMode() === "live";
    set({
      personaMode: "platform_admin",
      advisors: live ? [] : buildInitialAdminAdvisors(),
      customers: live ? [] : buildInitialScrubbedCustomers(),
      insurers: live ? [] : buildInitialAdminInsurers(),
      products: live ? [] : buildInitialAdminProducts(),
      rules: live ? [] : buildInitialEligibilityRules(),
      appointments: live ? [] : buildInitialAppointmentOversight(),
      policyLensReviews: live ? [] : buildInitialPolicyLensReviews(),
      recommendationAudits: live ? [] : buildInitialRecommendationAudits(),
      feedbackItems: live ? [] : buildInitialFeedbackItems(),
      ingestionJobs: live ? [] : buildInitialIngestionJobs(),
      models: live ? [] : buildInitialModelOpsEntries(),
      services: live ? [] : buildInitialServiceNodes(),
      consentTemplates: live ? [] : buildInitialConsentTemplates(),
      outboxQueue: live ? [] : buildInitialOutboxQueue(),
      auditLogs: live ? [] : buildInitialAuditLogs(),
      operators: live ? [] : buildInitialRbacOperators(),
      privacyRequests: [],
      channelReadiness: {},
      platformConfig: { ...INITIAL_PLATFORM_CONFIG },
      lastError: null,
      lastActionNotice: null,
    });
  },
}));
