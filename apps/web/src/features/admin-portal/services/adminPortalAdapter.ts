import { MANDATORY_HF_MODELS, SUPPORTED_LOCALES, type AppRole, type SupportedLocale } from "@navisure/shared-config";
import type { ConsentPurpose } from "@navisure/shared-types";
import {
  MOCK_AUTH_CAPABILITIES,
  MOCK_CONSENTS,
  MOCK_MODEL_HEALTH,
  MOCK_POLICYLENS_ANALYSES,
  MOCK_VOICE_STATUS,
  SYNTHETIC_ADVISORS,
  SYNTHETIC_PRODUCTS,
} from "@/services/mock-data";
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
  AdminPortalAccessDecision,
  AdminRbacOperatorAccount,
  AdminRecommendationAuditItem,
  AdminServiceIntegrationNode,
} from "../model/adminPortalTypes";

export function isAdminPersonaPreviewEnabled(serviceMode: "mock" | "live"): boolean {
  return serviceMode !== "live";
}

export function resolveAdminPortalAccess(options: {
  serviceMode: "mock" | "live";
  personaMode: AdminPersonaPreviewMode;
  liveSessionRole?: AppRole | null;
  liveActorId?: string | null;
  liveActorName?: string | null;
}): AdminPortalAccessDecision {
  if (options.serviceMode === "live") {
    if (!options.liveSessionRole) {
      return {
        allowed: false,
        status: 401,
        blockedRole: "anonymous",
        reason:
          "Live authentication session missing. Sign in with a verified admin or ops account via Stage 2 FastAPI/Supabase auth.",
      };
    }
    if (options.liveSessionRole !== "admin" && options.liveSessionRole !== "ops") {
      return {
        allowed: false,
        status: 403,
        blockedRole: options.liveSessionRole,
        reason: `HTTP 403 Forbidden: Role '${options.liveSessionRole}' is blocked from Admin Governance routes.`,
      };
    }
    return {
      allowed: true,
      mode: "live",
      actorId: options.liveActorId ?? "live-admin",
      actorName: options.liveActorName ?? "Verified Operator",
      role: options.liveSessionRole,
    };
  }

  if (options.personaMode === "unauthorized_customer") {
    return {
      allowed: false,
      status: 403,
      blockedRole: "customer",
      reason:
        "HTTP 403 Forbidden — Customer accounts cannot access Admin governance queues, model registry, or RBAC controls.",
    };
  }

  if (options.personaMode === "unauthorized_advisor") {
    return {
      allowed: false,
      status: 403,
      blockedRole: "advisor",
      reason:
        "HTTP 403 Forbidden — Advisor accounts cannot access Admin verification approvals, rule governance, or platform configuration.",
    };
  }

  if (options.personaMode === "ops_reviewer") {
    return {
      allowed: true,
      mode: "mock",
      actorId: "syn-ops-01",
      actorName: "Ops Reviewer (Local Preview)",
      role: "ops",
    };
  }

  return {
    allowed: true,
    mode: "mock",
    actorId: "syn-admin-01",
    actorName: "Platform Admin (Local Preview)",
    role: "admin",
  };
}

export function buildInitialAdminAdvisors(): AdminAdvisorRecord[] {
  const cities = ["Bengaluru", "Mumbai", "Hyderabad", "Chennai", "Pune", "Delhi NCR"];
  return SYNTHETIC_ADVISORS.map((adv, index) => {
    const cityRegion = cities[index % cities.length]!;
    const verificationStage =
      adv.verificationStatus === "verified" ? "verified" : "pending_admin_review";
    return {
      ...adv,
      cityRegion,
      contactEmail: `${adv.advisorId}@synthetic-demo.navisure.local`,
      credentialReference:
        adv.verificationStatus === "verified"
          ? `DEMO-REF-${adv.advisorId.toUpperCase()}`
          : `DEMO-PEND-${adv.advisorId.toUpperCase()}`,
      submittedAt:
        adv.verificationStatus === "verified"
          ? "2026-12-09T11:30:00+05:30"
          : "2026-12-12T15:10:00+05:30",
      guidanceApproach:
        index % 2 === 0
          ? "Prioritizes transparent Needs Approach sizing before rider structure."
          : "Reviews existing loans and employer portability disclosures methodically.",
      syntheticBio: `Synthetic Hackathon Advisor Fixture (${cityRegion}). Demonstrates human-in-the-loop guidance with ${adv.yearsExperience} simulated years.`,
      verificationStage,
      checklistReviewed: adv.verificationStatus === "verified",
      lastDecisionReason:
        adv.verificationStatus === "verified"
          ? "Verified in initial synthetic seed for Stage F6/F7 demonstration."
          : null,
      openSlotCount: adv.verificationStatus === "verified" ? 2 + (index % 3) : 0,
      bookedSlotCount: index === 0 ? 1 : 0,
    };
  });
}

export function buildInitialScrubbedCustomers(): AdminCustomerScrubbedSummary[] {
  const cities = ["Bengaluru", "Mumbai", "Hyderabad", "Chennai", "Pune", "Ahmedabad", "Kochi", "Kolkata"];
  return Array.from({ length: 200 }, (_, idx) => {
    const num = idx + 1;
    const status = num % 5 === 0 ? "not_started" : num % 3 === 0 ? "in_progress" : "complete";
    return {
      customerId: `syn-profile-${String(num).padStart(3, "0")}`,
      maskedAlias: `Customer #${String(num).padStart(3, "0")} (PII Scrubbed · Demo)`,
      cityBand: cities[idx % cities.length]!,
      onboardingStatus: status,
      completionPercent: status === "complete" ? 100 : status === "in_progress" ? 65 : 15,
      grantedConsentCount: 3 + (idx % 6),
      hasCalculationRun: status === "complete" || num % 2 === 0,
      hasBookedAppointment: num <= 12,
      supportNoteStatus: num === 2 ? "open_triage" : num % 17 === 0 ? "resolved" : "none",
      dataOrigin: "synthetic_demo",
    };
  });
}

export function buildInitialAdminInsurers(): AdminInsurerRecord[] {
  return [
    {
      insurerId: "readiness-hdfc-life",
      displayName: "HDFC Life Insurance Co. Ltd.",
      category: "india_readiness_slot",
      regulatoryRef: "Stage 4 Authorized API / Ingestion Pending",
      readinessState: "pending_stage_4_partner_agreement",
      maintenanceHold: false,
      supportedCategories: ["pure_term", "term_return_of_premium"],
      freshnessNote: "Placeholder integration slot only — no live brochure ingestion active.",
      dataOrigin: "synthetic_demo",
    },
    {
      insurerId: "readiness-lic",
      displayName: "Life Insurance Corporation of India (LIC)",
      category: "india_readiness_slot",
      regulatoryRef: "Stage 4 Official Wording Ingestion Pending",
      readinessState: "pending_stage_4_partner_agreement",
      maintenanceHold: false,
      supportedCategories: ["pure_term", "whole_life"],
      freshnessNote: "Placeholder integration slot only — requires official brochure checksum.",
      dataOrigin: "synthetic_demo",
    },
    {
      insurerId: "readiness-icici-pru",
      displayName: "ICICI Prudential Life Insurance",
      category: "india_readiness_slot",
      regulatoryRef: "Stage 4 Authorized Feed Pending",
      readinessState: "pending_stage_4_partner_agreement",
      maintenanceHold: false,
      supportedCategories: ["pure_term"],
      freshnessNote: "Awaiting insurer source verification.",
      dataOrigin: "synthetic_demo",
    },
    {
      insurerId: "readiness-sbi-life",
      displayName: "SBI Life Insurance",
      category: "india_readiness_slot",
      regulatoryRef: "Stage 4 Authorized Feed Pending",
      readinessState: "pending_stage_4_partner_agreement",
      maintenanceHold: false,
      supportedCategories: ["pure_term", "savings_hybrid"],
      freshnessNote: "Awaiting insurer source verification.",
      dataOrigin: "synthetic_demo",
    },
    {
      insurerId: "readiness-axis-max",
      displayName: "Axis Max Life Insurance",
      category: "india_readiness_slot",
      regulatoryRef: "Stage 4 Authorized Feed Pending",
      readinessState: "pending_stage_4_partner_agreement",
      maintenanceHold: false,
      supportedCategories: ["pure_term", "term_return_of_premium"],
      freshnessNote: "Awaiting insurer source verification.",
      dataOrigin: "synthetic_demo",
    },
    ...["A", "B", "C", "D", "E"].map((letter, idx) => ({
      insurerId: `syn-insurer-${letter.toLowerCase()}`,
      displayName: `Synthetic Insurer ${letter} (Demo Only)`,
      category: "synthetic_demo_insurer" as const,
      regulatoryRef: `SYNTHETIC-FIXTURE-0${idx + 1}`,
      readinessState: "synthetic_preview_active" as const,
      maintenanceHold: false,
      supportedCategories: ["pure_term", "term_return_of_premium", "whole_life", "savings_hybrid"],
      freshnessNote: "Synthetic demonstration insurer powering 14 demo plans in Local Preview.",
      dataOrigin: "synthetic_demo" as const,
    })),
  ];
}

export function buildInitialAdminProducts(): AdminManagedProduct[] {
  return SYNTHETIC_PRODUCTS.map((p, index) => ({
    ...p,
    provenanceTier: index === 13 ? "unknown_not_verified" : "synthetic_demo",
    publicationState: index < 12 ? "published_demo" : index === 12 ? "under_review" : "draft",
    lastAuditedAt: "2026-12-13T09:00:00+05:30",
  }));
}

export function buildInitialEligibilityRules(): AdminEligibilityRule[] {
  return [
    {
      ruleId: "rule-age-band",
      name: "Entry Age Statutory Hard Filter",
      fieldKey: "applicant.ageYears",
      operator: "between",
      thresholdSummary: "18 to 65 years inclusive prior to ML ranking",
      minEntryAge: 18,
      maxEntryAge: 65,
      minMonthlyIncomeInr: 0,
      hardFilterPriority: 1,
      active: true,
      version: "v1.0-deterministic",
      lastModifiedBy: "syn-admin-01",
      lastModifiedAt: "2026-12-10T10:00:00+05:30",
    },
    {
      ruleId: "rule-pure-term-income",
      name: "Income & Affordability Ceiling Guard",
      fieldKey: "financial.annualPremiumBudgetInr",
      operator: "gte",
      thresholdSummary: "Minimum ₹25,000 monthly verified/declared cashflow for > ₹1 Cr term",
      minEntryAge: 21,
      maxEntryAge: 60,
      minMonthlyIncomeInr: 25_000,
      hardFilterPriority: 2,
      active: true,
      version: "v1.2-deterministic",
      lastModifiedBy: "syn-admin-01",
      lastModifiedAt: "2026-12-11T11:30:00+05:30",
    },
    {
      ruleId: "rule-trop-disclosure",
      name: "Return-of-Premium & Savings Hybrid Warning Gate",
      fieldKey: "protection.primaryGoal",
      operator: "in",
      thresholdSummary: "Disallow Savings Hybrid top-rank when pure protection gap exceeds 50%",
      minEntryAge: 18,
      maxEntryAge: 60,
      minMonthlyIncomeInr: 40_000,
      hardFilterPriority: 3,
      active: true,
      version: "v1.1-deterministic",
      lastModifiedBy: "syn-admin-01",
      lastModifiedAt: "2026-12-12T16:15:00+05:30",
    },
  ];
}

export function buildInitialAppointmentOversight(): AdminAppointmentOversightItem[] {
  return [
    {
      appointmentId: "syn-adv-appt-101",
      customerAlias: "Customer syn-profile-001 (PII Minimized)",
      advisorId: "syn-adv-01",
      advisorName: "Synthetic Advisor 1 (Demo)",
      startsAt: "2026-12-13T17:00:00+05:30",
      endsAt: "2026-12-13T17:30:00+05:30",
      status: "confirmed",
      conflictState: "none",
      lastEventSummary: "Confirmed IST consultation (brief details remain advisor-scoped)",
      dataOrigin: "synthetic_demo",
    },
    {
      appointmentId: "syn-adv-appt-103",
      customerAlias: "Customer syn-profile-042 (PII Minimized)",
      advisorId: "syn-adv-01",
      advisorName: "Synthetic Advisor 1 (Demo)",
      startsAt: "2026-12-15T15:00:00+05:30",
      endsAt: "2026-12-15T15:30:00+05:30",
      status: "requested",
      conflictState: "conflict_409_detected",
      lastEventSummary: "Simulated HTTP 409 contention event detected; awaiting alternative resolution",
      dataOrigin: "synthetic_demo",
    },
  ];
}

export function buildInitialPolicyLensReviews(): AdminPolicyLensHumanReviewItem[] {
  const baseClaim = MOCK_POLICYLENS_ANALYSES[0]?.claims[0];
  return [
    {
      reviewId: "pol-rev-01",
      analysisId: MOCK_POLICYLENS_ANALYSES[0]?.analysisId ?? "syn-policy-001",
      documentLabel: MOCK_POLICYLENS_ANALYSES[0]?.fileName ?? "synthetic-term-policy-sample.pdf",
      claimText: baseClaim?.claimText ?? "Does this synthetic policy cover involuntary job loss?",
      citedSection: "Clause 2.1 (Synthetic Sample) — Scope of Death Benefit",
      verdict: "unknown_requires_review",
      disposition: "pending_review",
      reviewerNote: "",
      dataOrigin: "mock_adapter",
    },
    {
      reviewId: "pol-rev-02",
      analysisId: "syn-policy-002",
      documentLabel: "synthetic-trop-brochure-excerpt.pdf",
      claimText: "Are critical illness hospitalization expenses reimbursed independently?",
      citedSection: "Section 4.3 — Rider Exclusion Summary (Synthetic Fixture)",
      verdict: "contradicted",
      disposition: "confirmed_unknown",
      reviewerNote: "Life insurance rider wording does not substitute indemnity health cover.",
      dataOrigin: "synthetic_demo",
    },
  ];
}

export function buildInitialRecommendationAudits(): AdminRecommendationAuditItem[] {
  return [
    {
      auditRunId: "syn-rec-001",
      customerAlias: "Customer syn-profile-001",
      outcomeState: "challenged",
      hardFiltersPassedCount: 9,
      hardFiltersFailedCount: 5,
      challengeReason:
        "Customer asked why Savings Hybrid Plan 14 scored below Pure Term Plan 1 despite higher maturity payout.",
      disposition: "open_challenge",
      reviewerNote: "",
      dataOrigin: "mock_adapter",
    },
    {
      auditRunId: "syn-rec-002",
      customerAlias: "Customer syn-profile-019",
      outcomeState: "insufficient_information",
      hardFiltersPassedCount: 0,
      hardFiltersFailedCount: 0,
      challengeReason: "Triggered honest Insufficient Information state due to missing income & DOB.",
      disposition: "confirmed_deterministic",
      reviewerNote: "Verified rule engine halted before ML ranking cleanly.",
      dataOrigin: "synthetic_demo",
    },
  ];
}

export function buildInitialFeedbackItems(): AdminFeedbackItem[] {
  return [
    {
      feedbackId: "fb-01",
      sourcePortal: "customer",
      senderAlias: "Customer syn-profile-014",
      category: "suitability_clarity",
      summary: "Liked seeing exact reason why employer group cover is not counted permanently.",
      status: "new",
      triageNote: "",
      createdAt: "2026-12-13T08:40:00+05:30",
      dataOrigin: "synthetic_demo",
    },
    {
      feedbackId: "fb-02",
      sourcePortal: "advisor",
      senderAlias: "Synthetic Advisor 1 (Demo)",
      category: "language_parity",
      summary: "Requested Telugu summary template parity preview during evening IST sessions.",
      status: "acknowledged",
      triageNote: "Covered in Stage F6 9-language catalog parity.",
      createdAt: "2026-12-13T10:15:00+05:30",
      dataOrigin: "synthetic_demo",
    },
  ];
}

export function buildInitialIngestionJobs(): AdminIngestionJobItem[] {
  return [
    {
      jobId: "ing-job-101",
      sourceTitle: "Synthetic Pure Term Brochure #01",
      insurerName: "Synthetic Insurer A (Demo Only)",
      pipelineStage: "completed",
      parserVersion: "mock-f0-pymupdf-sim",
      checksum: "syn-sha256-0001",
      freshnessStatus: "synthetic_baseline",
      errorDetail: null,
      updatedAt: "2026-12-12T18:00:00+05:30",
      dataOrigin: "synthetic_demo",
    },
    {
      jobId: "ing-job-102",
      sourceTitle: "Official Insurer Brochure Registry (Stage 4 Pending)",
      insurerName: "HDFC Life / LIC Readiness Slot",
      pipelineStage: "requires_review",
      parserVersion: "stage-4-worker-offline",
      checksum: "pending-official-checksum",
      freshnessStatus: "pending_stage_4_worker",
      errorDetail: "Live PyMuPDF / Tesseract / LayoutLMv3 document worker not connected in mock mode.",
      updatedAt: "2026-12-13T09:00:00+05:30",
      dataOrigin: "mock_adapter",
    },
    {
      jobId: "ing-job-103",
      sourceTitle: "Synthetic Savings Hybrid Excerpt #14",
      insurerName: "Synthetic Insurer D (Demo Only)",
      pipelineStage: "failed",
      parserVersion: "mock-f0-pymupdf-sim",
      checksum: "syn-sha256-0014",
      freshnessStatus: "stale_review_needed",
      errorDetail: "Simulated OCR table ambiguity detected — waiting-period schedule flagged Unknown.",
      updatedAt: "2026-12-13T09:30:00+05:30",
      dataOrigin: "synthetic_demo",
    },
  ];
}

export function buildInitialModelOpsEntries(): AdminModelOpsEntry[] {
  const baseEvalMap = SUPPORTED_LOCALES.reduce(
    (acc, code) => ({ ...acc, [code]: "not_evaluated" as const }),
    {} as Record<SupportedLocale, "not_evaluated" | "synthetic_smoke">,
  );

  return MOCK_MODEL_HEALTH.map((entry, idx) => {
    const spec = MANDATORY_HF_MODELS[idx]!;
    return {
      ...entry,
      shortName: entry.modelId.split("/")[1] ?? entry.modelId,
      revisionPin: "unpinned-awaiting-stage-5",
      licenseName: idx === 5 ? "MIT / AI4Bharat License (Verify Card)" : "Apache-2.0 / MIT (Verify Card)",
      fineTuningPriority: spec.priority,
      datasetProvenanceStatus: "synthetic_pipeline_only",
      evalSliceReadiness: { ...baseEvalMap },
      rollbackGateReady: false,
    };
  });
}

export function buildInitialServiceNodes(): AdminServiceIntegrationNode[] {
  return [
    {
      serviceId: "svc-fastapi-auth",
      name: "FastAPI Core & Stage 2 Supabase Auth / RLS",
      layer: "backend",
      readinessState: "local_preview_mock",
      detail: "Client contracts ready; PostgreSQL RLS & server JWT verification activate in Stage 2/F8.",
      stageOwner: "ramaraju-backend / nikhil-database",
    },
    {
      serviceId: "svc-financial-engine",
      name: "Deterministic Python Financial Engine (HLV / Needs / FutureShield)",
      layer: "backend",
      readinessState: "local_preview_mock",
      detail: "Zero browser financial arithmetic; synthetic demonstration baseline fixtures only.",
      stageOwner: "Stage 3 (ramaraju-backend)",
    },
    {
      serviceId: "svc-langgraph",
      name: "LangGraph Supervisor & 6 Specialist Agents",
      layer: "ai_ml",
      readinessState: "local_preview_mock",
      detail: "Customer Unified AI & isolated Advisor AI run deterministic Local Preview rules.",
      stageOwner: "Stage 7 (sanju-ml-agents-automation)",
    },
    {
      serviceId: "svc-hf-worker",
      name: "ML Inference Worker (6 Mandatory Hugging Face Models)",
      layer: "ai_ml",
      readinessState: "not_connected",
      detail: "All 6 HF models remain strictly `not_deployed` with zero fabricated metrics.",
      stageOwner: "Stage 5 (sanju-ml-agents-automation)",
    },
    {
      serviceId: "svc-voice-telephony",
      name: "Outbound/Inbound Telephony & Voice Compliance Adapter",
      layer: "automation_voice",
      readinessState: MOCK_VOICE_STATUS.providerConfigured
        ? "local_preview_mock"
        : "pending_compliance_verification",
      detail: MOCK_VOICE_STATUS.statusMessage,
      stageOwner: "Stage 9 (apps/voice-service)",
    },
    {
      serviceId: "svc-whatsapp-outbox",
      name: "WhatsApp / SMTP / SMS & n8n Transactional Outbox",
      layer: "automation_voice",
      readinessState: MOCK_AUTH_CAPABILITIES.whatsappOtp.enabled
        ? "local_preview_mock"
        : "pending_compliance_verification",
      detail: MOCK_AUTH_CAPABILITIES.whatsappOtp.reason,
      stageOwner: "Stage 9 (n8n / ARQ)",
    },
  ];
}

export function buildInitialConsentTemplates(): AdminConsentTemplateItem[] {
  return MOCK_CONSENTS.map((c, idx) => ({
    purpose: c.purpose as ConsentPurpose,
    policyVersion: c.version,
    requiredExplicitGrant: c.purpose !== "financial_analysis",
    syntheticGrantPercent:
      c.purpose === "voice_calling" || c.purpose === "whatsapp_notifications" ? 0 : 42 + ((idx * 13) % 45),
    dpdpSummary: c.explanation,
  }));
}

export function buildInitialOutboxQueue(): AdminOutboxQueueItem[] {
  return [
    {
      outboxId: "outbox-01",
      channel: "in_app",
      templateKey: "advisor_verification_submitted",
      recipientAlias: "Synthetic Advisor 14 (Demo)",
      deliveryState: "local_preview_held",
      createdAt: "2026-12-13T09:10:00+05:30",
    },
    {
      outboxId: "outbox-02",
      channel: "whatsapp",
      templateKey: "appointment_reminder_ist",
      recipientAlias: "Customer syn-profile-001",
      deliveryState: "provider_locked_stage_9",
      createdAt: "2026-12-13T10:25:00+05:30",
    },
  ];
}

export function buildInitialAuditLogs(): AdminAuditLogEntry[] {
  return [
    {
      auditId: "aud-seed-001",
      timestamp: "2026-12-13T08:00:00+05:30",
      actorRole: "admin",
      actorId: "syn-admin-01",
      actorName: "Platform Admin (Local Preview)",
      category: "eligibility_rule",
      actionLabel: "Seeded Deterministic Hard Filter Rule Baseline",
      targetResourceId: "rule-age-band",
      reason: "Initialized deterministic statutory age gate (18-65) prior to ML ranking.",
      confirmationVerified: true,
      persistenceScope: "local_preview_session_only",
    },
    {
      auditId: "aud-seed-002",
      timestamp: "2026-12-13T09:15:00+05:30",
      actorRole: "ops",
      actorId: "syn-ops-01",
      actorName: "Ops Reviewer (Local Preview)",
      category: "advisor_verification",
      actionLabel: "Logged Initial Review Note on Pending Advisor Dossier",
      targetResourceId: "syn-adv-14",
      reason: "Escalated synthetic advisor registration dossier to Platform Admin for final sign-off.",
      confirmationVerified: true,
      persistenceScope: "local_preview_session_only",
    },
  ];
}

export function buildInitialRbacOperators(): AdminRbacOperatorAccount[] {
  return [
    {
      operatorId: "syn-admin-01",
      displayName: "Platform Admin (Local Preview)",
      email: "admin-preview@synthetic-demo.navisure.local",
      role: "admin",
      isActive: true,
      lastActiveAt: "2026-12-13T12:00:00+05:30",
    },
    {
      operatorId: "syn-ops-01",
      displayName: "Operations Triage Reviewer (Local Preview)",
      email: "ops-preview@synthetic-demo.navisure.local",
      role: "ops",
      isActive: true,
      lastActiveAt: "2026-12-13T11:45:00+05:30",
    },
  ];
}

export const INITIAL_PLATFORM_CONFIG: AdminGlobalPlatformConfig = {
  serviceModeLabel: "Local Preview (Mock Adapter)",
  voiceCallingLocked: !MOCK_VOICE_STATUS.complianceVerified,
  whatsappOtpAndAlertsLocked: !MOCK_AUTH_CAPABILITIES.whatsappOtp.enabled,
  mlRankingBypassDisabled: true,
  maintenanceBannerEnabled: false,
  maintenanceBannerMessage:
    "Scheduled insurer data synchronization maintenance window — deterministic advisory continues uninterrupted.",
  weeklyNotificationCap: 7,
};
