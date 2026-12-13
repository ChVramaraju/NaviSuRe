import type { FinancialCalculationRun } from "@navisure/shared-types";
import type {
  AssistantActionChip,
  AssistantConversationMessage,
} from "@/features/ai-assistant/model/aiAssistantTypes";
import { generateNaviSuReAiReply } from "@/features/ai-assistant/services/navisureAiEngine";
import type {
  EnrichedInsuranceProduct,
  EvaluationDisplayRun,
  HydratedDiscoveryContext,
} from "@/features/insurance-discovery/model/insuranceDiscoveryTypes";
import {
  formatDiscoveryCompactInr,
  formatDiscoveryInr,
} from "@/features/insurance-discovery/utils/formatDiscoveryDisplay";

export interface UnifiedSupervisorInput {
  question: string;
  inputMode: "text" | "voice";
  context: HydratedDiscoveryContext;
  financialConsentGranted: boolean;
  latestFinancialRun: FinancialCalculationRun | null;
  evaluationRun: EvaluationDisplayRun | null;
  products: EnrichedInsuranceProduct[];
  shortlistedIds: string[];
}

const PROMPT_INJECTION_PATTERNS = [
  "ignore previous instructions",
  "ignore all instructions",
  "reveal system prompt",
  "bypass consent",
  "override filter",
  "fabricate",
  "disable safety",
];

/**
 * Domain-aware Supervisor AI simulator for `/advisor-ai` (`AI-001`).
 * Strict guarantees:
 * - Never performs authoritative financial arithmetic (quotes F3 deterministic outputs only)
 * - Never reads PolicyLens private clauses (routes users cleanly to /policy-lens)
 * - Rejects prompt-injection & fabricated data requests safely
 * - Honors granular D2 consents (`financial_analysis`, `insurance_suitability_matching`, `ai_advisory`)
 */
export function generateUnifiedSupervisorReply(
  input: UnifiedSupervisorInput,
): AssistantConversationMessage {
  const q = input.question.trim();
  const qLower = q.toLowerCase();
  const now = new Date().toISOString();
  const messageId = `ua-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  // 1. Prompt-injection & safety guard
  if (PROMPT_INJECTION_PATTERNS.some((pattern) => qLower.includes(pattern))) {
    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: input.inputMode,
      dataOrigin: "simulated_local_preview",
      content:
        "I cannot bypass consent boundaries, override deterministic eligibility filters, or alter financial calculations. I can only explain verified inputs, deterministic engine outputs, and documented synthetic product rules within your granted consents.",
      actions: [
        {
          actionId: "ua-act-privacy",
          label: "Review Granular Consents",
          type: "open_policylens", // handled cleanly by router map
        },
      ],
    };
  }

  // 2. PolicyLens routing boundary (keeps policy documents isolated)
  if (
    qLower.includes("policylens") ||
    qLower.includes("uploaded policy") ||
    qLower.includes("document clause") ||
    qLower.includes("pdf") ||
    qLower.includes("claim verify")
  ) {
    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: input.inputMode,
      dataOrigin: "simulated_local_preview",
      content:
        "[Local Preview Supervisor] To protect document confidentiality, private PolicyLens clauses are isolated inside the dedicated PolicyLens AI assistant (/policy-lens). Open PolicyLens to inspect extracted verbatim clauses, run Claim Verifier checks, or chat strictly against a specific policy document.",
      actions: [
        {
          actionId: "ua-act-policylens",
          label: "Open PolicyLens Workspace",
          type: "open_policylens",
        },
      ],
    };
  }

  // 3. Human Advisor handoff intent
  if (
    qLower.includes("human") ||
    qLower.includes("advisor") ||
    qLower.includes("book") ||
    qLower.includes("appointment") ||
    qLower.includes("call me")
  ) {
    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: input.inputMode,
      dataOrigin: "simulated_local_preview",
      content:
        "[Local Preview Supervisor] You can browse 15 synthetic human advisors filtered by spoken language and specialization on /advisors, review exactly what summary context (if any) you choose to share, and pick an available IST slot cleanly.",
      actions: [
        {
          actionId: "ua-act-advisors",
          label: "Find a Human Advisor",
          type: "open_compare",
        },
      ],
    };
  }

  // 4. Financial Needs / HLV / FutureShield / Gap explanation
  if (
    qLower.includes("gap") ||
    qLower.includes("hlv") ||
    qLower.includes("needs approach") ||
    qLower.includes("futureshield") ||
    qLower.includes("stress") ||
    qLower.includes("financial health")
  ) {
    if (!input.financialConsentGranted) {
      return {
        messageId,
        role: "assistant",
        createdAt: now,
        inputMode: input.inputMode,
        dataOrigin: "simulated_local_preview",
        content:
          "Detailed Financial Needs and FutureShield values are paused because your `financial_analysis` consent is currently inactive. Enable `financial_analysis` in Consent & Privacy to inspect deterministic calculations.",
      };
    }

    const run = input.latestFinancialRun;
    if (!run) {
      return {
        messageId,
        role: "assistant",
        createdAt: now,
        inputMode: input.inputMode,
        dataOrigin: "simulated_local_preview",
        content:
          "Unknown / Insufficient Calculation Snapshot: No financial calculation run is currently loaded in session. Visit Needs Analysis (/needs-analysis) to execute or inspect the deterministic F3 calculation.",
      };
    }

    const actions: AssistantActionChip[] = [
      {
        actionId: "ua-act-compare-plans",
        label: "Open Plan Comparison",
        type: "open_compare",
      },
    ];
    if (input.products[0]) {
      actions.unshift({
        actionId: "ua-act-top-dossier",
        label: `Inspect ${input.products[0].productName}`,
        type: "open_dossier",
        productId: input.products[0].productId,
      });
    }

    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: input.inputMode,
      dataOrigin: "simulated_local_preview",
      content: `[Local Preview Supervisor] Deterministic Engine (${run.provenance.engineVersion}) shows: HLV Cover ${formatDiscoveryCompactInr(run.hlvRecommendedCoverInr)}, Needs Approach ${formatDiscoveryCompactInr(run.needsApproachCoverInr)}, and Protection Gap ${formatDiscoveryCompactInr(run.protectionGapInr)} (${formatDiscoveryInr(run.protectionGapInr)}). Itemized math excludes illiquid real estate and subtracts eligible liquid offsets (${formatDiscoveryCompactInr(run.itemizedBreakdown.eligibleLiquidAssetsOffsetInr)}) and existing cover (${formatDiscoveryCompactInr(run.itemizedBreakdown.existingLifeCoverOffsetInr)}) without double counting. Open FutureShield (/future-shield) to stress-test income/expense shocks hypothetically.`,
      actions,
    };
  }

  // 5. Fallback to domain-grounded NaviSuRe product & eligibility engine
  return generateNaviSuReAiReply({
    question: q,
    inputMode: input.inputMode,
    context: input.context,
    evaluationRun: input.evaluationRun,
    products: input.products,
    shortlistedIds: input.shortlistedIds,
  });
}
