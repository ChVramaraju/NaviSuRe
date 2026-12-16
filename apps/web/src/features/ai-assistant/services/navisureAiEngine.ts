import {
  formatDiscoveryCompactInr,
  formatDiscoveryInr,
} from "@/features/insurance-discovery/utils/formatDiscoveryDisplay";
import type {
  EnrichedInsuranceProduct,
  EvaluationDisplayRun,
  HydratedDiscoveryContext,
} from "@/features/insurance-discovery/model/insuranceDiscoveryTypes";
import { STANDARD_UNDERWRITING_CAVEAT } from "@/features/insurance-discovery/model/evaluateDiscoveryEligibility";
import type {
  AssistantActionChip,
  AssistantConversationMessage,
} from "../model/aiAssistantTypes";

export interface NaviSuReAiTurnParams {
  question: string;
  inputMode: "text" | "voice";
  context: HydratedDiscoveryContext;
  evaluationRun: EvaluationDisplayRun | null;
  products: EnrichedInsuranceProduct[];
  shortlistedIds: string[];
  selectedProductId?: string | null;
  comparisonMode?: boolean;
}

/**
 * Multi-turn contextual simulator for **NaviSuRe AI — Your Personal Insurance Guide**.
 * Strictly grounded in hydrated F4/F3 context, deterministic filter audit, and the 14
 * synthetic demo plans. Never overrides deterministic eligibility decisions, never claims
 * live insurer partnerships (HDFC Life / LIC / SBI etc.), and never reads PolicyLens documents.
 */
export function generateNaviSuReAiReply(
  params: NaviSuReAiTurnParams,
): AssistantConversationMessage {
  const q = params.question.trim();
  const qLower = q.toLowerCase();
  const now = new Date().toISOString();
  const messageId = `nsr-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const recs = params.evaluationRun?.recommendations ?? [];
  const selectedRec =
    (params.selectedProductId
      ? recs.find((r) => r.product.productId === params.selectedProductId)
      : undefined) ?? recs[0];
  const selectedCatalogProduct =
    (params.selectedProductId
      ? params.products.find((p) => p.productId === params.selectedProductId)
      : undefined) ?? selectedRec?.product ?? params.products[0];

  const actions: AssistantActionChip[] = [];

  // 1. Named real Indian insurer query -> honest Local Preview disclosure (zero fake terms)
  if (
    qLower.includes("hdfc") ||
    qLower.includes("lic") ||
    qLower.includes("icici") ||
    qLower.includes("sbi life") ||
    qLower.includes("axis max") ||
    qLower.includes("max life")
  ) {
    if (selectedRec) {
      actions.push({
        actionId: `act-dossier-${selectedRec.product.productId}`,
        label: `Inspect ${selectedRec.product.productName}`,
        type: "open_dossier",
        productId: selectedRec.product.productId,
      });
    }
    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: params.inputMode,
      dataOrigin: "simulated_local_preview",
      content:
        `[Local Preview Simulation] Real insurer contracts for HDFC Life, LIC of India, ICICI Prudential, SBI Life, and Axis Max Life are prepared at the schema boundary (pending Stage 4 IRDAI/insurer integration), so live quotes or claim histories are NOT loaded yet. In this preview environment, I cannot verify or invent terms for external insurer policies.${selectedRec ? ` Your top synthetic eligible benchmark is ${selectedRec.product.productName} (${formatDiscoveryInr(selectedRec.product.overlay.indicativeAnnualPremiumInr)}/yr indicative, pure term).` : ""}`,
      actions,
    };
  }

  // 2. Job loss or hospitalization misconception -> hard domain boundary
  if (
    qLower.includes("lose my job") ||
    qLower.includes("job loss") ||
    qLower.includes("layoff") ||
    qLower.includes("hospital") ||
    qLower.includes("medical bill")
  ) {
    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: params.inputMode,
      dataOrigin: "simulated_local_preview",
      content:
        "[Local Preview Simulation] Life insurance (pure term, TROP, or whole life) covers financial consequences of death during the policy term — it does NOT substitute for health hospitalization reimbursement or involuntary job-loss income replacement. Check FutureShield (/future-shield) to stress-test temporary income shocks separately.",
    };
  }

  // 3. Income-based coverage sizing question (e.g., "I earn ₹8 lakh annually...")
  const lakhMatch = qLower.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lac|l\b)/);
  if (
    (qLower.includes("earn") || qLower.includes("salary") || qLower.includes("income")) &&
    (qLower.includes("coverage") || qLower.includes("cover") || qLower.includes("consider"))
  ) {
    const parsedIncomeInr = lakhMatch ? Math.round(Number(lakhMatch[1]) * 100_000) : null;
    const referenceIncome = parsedIncomeInr ?? params.context.annualIncomeInr;
    const baselineCoverBand = referenceIncome
      ? `${formatDiscoveryCompactInr(referenceIncome * 10)} – ${formatDiscoveryCompactInr(referenceIncome * 15)}`
      : "10×–15× annual income adjusted for debts & offsets";

    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: params.inputMode,
      dataOrigin: "simulated_local_preview",
      content: `[Local Preview Simulation] Rather than using an arbitrary guess, NaviSuRe delegates authoritative Human Life Value and Needs sizing to the Python Financial Engine (/needs-analysis). As a general rule of thumb before offsetting debts, education goals, and liquid cash, an annual income around ${referenceIncome ? formatDiscoveryInr(referenceIncome) : "₹8,00,000"} often aligns with a ${baselineCoverBand} protection corridor (${params.context.targetCoverGapInr ? `your hydrated F3 gap is ${formatDiscoveryCompactInr(params.context.targetCoverGapInr)}` : "run F3 Needs Analysis to size net liabilities cleanly"}).`,
    };
  }

  // 4. Lower-premium / affordability inquiry
  if (
    qLower.includes("affordable") ||
    qLower.includes("cheaper") ||
    qLower.includes("lower premium") ||
    qLower.includes("lower-premium") ||
    qLower.includes("expensive") ||
    qLower.includes("cost")
  ) {
    const sortedByPremium = [...(recs.length > 0 ? recs.map((r) => r.product) : params.products)].sort(
      (a, b) =>
        (a.overlay.indicativeAnnualPremiumInr ?? Number.MAX_SAFE_INTEGER) -
        (b.overlay.indicativeAnnualPremiumInr ?? Number.MAX_SAFE_INTEGER),
    );
    const leanest = sortedByPremium[0];
    const priciest = sortedByPremium[sortedByPremium.length - 1];

    if (params.comparisonMode && params.shortlistedIds.length >= 2) {
      const picked = params.shortlistedIds
        .map((id) => params.products.find((p) => p.productId === id))
        .filter((p): p is EnrichedInsuranceProduct => Boolean(p))
        .sort(
          (a, b) =>
            (a.overlay.indicativeAnnualPremiumInr ?? Number.MAX_SAFE_INTEGER) -
            (b.overlay.indicativeAnnualPremiumInr ?? Number.MAX_SAFE_INTEGER),
        );
      const low = picked[0];
      const high = picked[picked.length - 1];
      if (
        low &&
        high &&
        low.productId !== high.productId &&
        high.overlay.indicativeAnnualPremiumInr !== null &&
        low.overlay.indicativeAnnualPremiumInr !== null
      ) {
        const diff =
          high.overlay.indicativeAnnualPremiumInr - low.overlay.indicativeAnnualPremiumInr;
        return {
          messageId,
          role: "assistant",
          createdAt: now,
          inputMode: params.inputMode,
          dataOrigin: "simulated_local_preview",
          content: `[Local Preview Simulation] Between your compared plans, ${high.productName} is ₹${diff.toLocaleString("en-IN")}/yr higher (indicative ${formatDiscoveryInr(high.overlay.indicativeAnnualPremiumInr)}/yr vs. ${formatDiscoveryInr(low.overlay.indicativeAnnualPremiumInr)}/yr on ${low.productName}). Differences stem from category mechanics (${high.category.replaceAll("_", " ")} vs. ${low.category.replaceAll("_", " ")}) and max cover ceilings (${formatDiscoveryCompactInr(high.maxSumAssuredInr)} vs. ${formatDiscoveryCompactInr(low.maxSumAssuredInr)}).`,
        };
      }
    }

    if (leanest) {
      const shortlisted = params.shortlistedIds.includes(leanest.productId);
      actions.push({
        actionId: `act-shortlist-${leanest.productId}`,
        label: shortlisted
          ? `Remove ${leanest.productName} from Shortlist`
          : `Shortlist ${leanest.productName}`,
        type: shortlisted ? "remove_shortlist" : "shortlist_plan",
        productId: leanest.productId,
      });
      actions.push({
        actionId: `act-dossier-${leanest.productId}`,
        label: `Open ${leanest.productName} Dossier`,
        type: "open_dossier",
        productId: leanest.productId,
      });
    }

    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: params.inputMode,
      dataOrigin: "simulated_local_preview",
      content: `[Local Preview Simulation] ${leanest ? `Among ${recs.length > 0 ? "your eligible matches" : "the synthetic catalogue"}, ${leanest.productName} carries the lowest indicative annual outlay at ${formatDiscoveryInr(leanest.overlay.indicativeAnnualPremiumInr)}/yr (max cover ${formatDiscoveryCompactInr(leanest.maxSumAssuredInr)}).` : ""} ${priciest && leanest && priciest.productId !== leanest.productId ? `By contrast, ${priciest.productName} runs around ${formatDiscoveryInr(priciest.overlay.indicativeAnnualPremiumInr)}/yr.` : ""} ${params.context.statedAnnualBudgetInr ? `Stated budget: ${formatDiscoveryInr(params.context.statedAnnualBudgetInr)}/yr.` : "Note: Budget was not verified in session."}`,
      actions,
    };
  }

  // 5. Which two plans to shortlist / comparison guidance
  if (
    qLower.includes("shortlist") ||
    qLower.includes("which two") ||
    qLower.includes("longer policy term") ||
    qLower.includes("difference")
  ) {
    const first = recs[0]?.product ?? params.products[0];
    const second =
      recs.find((r) => r.product.productId !== first?.productId)?.product ?? params.products[2];

    if (first) {
      actions.push({
        actionId: `act-sl-1-${first.productId}`,
        label: params.shortlistedIds.includes(first.productId)
          ? `${first.productName} Shortlisted`
          : `+ Shortlist ${first.productName}`,
        type: "shortlist_plan",
        productId: first.productId,
      });
    }
    if (second) {
      actions.push({
        actionId: `act-sl-2-${second.productId}`,
        label: params.shortlistedIds.includes(second.productId)
          ? `${second.productName} Shortlisted`
          : `+ Shortlist ${second.productName}`,
        type: "shortlist_plan",
        productId: second.productId,
      });
    }
    actions.push({
      actionId: "act-open-compare",
      label: "Open Side-by-Side Comparison",
      type: "open_compare",
    });

    if (params.comparisonMode && params.shortlistedIds.length >= 2) {
      const compared = params.shortlistedIds
        .map((id) => params.products.find((p) => p.productId === id))
        .filter((p): p is EnrichedInsuranceProduct => Boolean(p));
      const longest = [...compared].sort((a, b) => b.maxTenureYears - a.maxTenureYears)[0];
      const unverified = compared.filter(
        (p) => p.overlay.missingVerificationFields.length > 0,
      );

      return {
        messageId,
        role: "assistant",
        createdAt: now,
        inputMode: params.inputMode,
        dataOrigin: "simulated_local_preview",
        content: `[Local Preview Simulation] Comparing ${compared.map((p) => p.productName).join(" vs. ")}: ${longest ? `${longest.productName} supports up to ${longest.maxTenureYears} years of tenure.` : ""} ${unverified.length > 0 ? `Evidence gap alert: ${unverified.map((u) => u.productName).join(", ")} carry Unknown / Not Verified fields (${unverified[0]?.overlay.missingVerificationFields.join(", ")}).` : "Review differences in waiting period, surrender rules, and cover caps carefully before final selection."}`,
        actions,
      };
    }

    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: params.inputMode,
      dataOrigin: "simulated_local_preview",
      content: `[Local Preview Simulation] A helpful comparison pairs two distinct pure-term structures that passed deterministic checks: ${first?.productName ?? "Plan 1"} (balanced outlay & up to ${formatDiscoveryCompactInr(first?.maxSumAssuredInr)} cover) alongside ${second?.productName ?? "Plan 3"} (higher ${formatDiscoveryCompactInr(second?.maxSumAssuredInr)} cap or monthly stagger options). Use the buttons below to shortlist and compare them directly.`,
      actions,
    };
  }

  // 6. Why not recommended / exclusions / filtered out plans
  if (
    qLower.includes("not recommended") ||
    qLower.includes("excluded") ||
    qLower.includes("filtered") ||
    qLower.includes("exclusion")
  ) {
    const excluded = params.evaluationRun?.nonRecommendedSummary ?? [];
    const sampleExcluded = excluded
      .slice(0, 3)
      .map((item) => `${item.productName} (${item.reason})`)
      .join("; ");

    if (selectedCatalogProduct) {
      actions.push({
        actionId: `act-dossier-${selectedCatalogProduct.productId}`,
        label: `Inspect Exclusions in ${selectedCatalogProduct.productName}`,
        type: "open_dossier",
        productId: selectedCatalogProduct.productId,
      });
    }

    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: params.inputMode,
      dataOrigin: "simulated_local_preview",
      content: `[Local Preview Simulation] ${excluded.length > 0 ? `${excluded.length} plans failed deterministic rules before factor scoring — for example: ${sampleExcluded}.` : "Key standard exclusions include first-year suicide clauses and undisclosed pre-existing medical history."} Remember: deterministic filtering never overrides AI, and final eligibility remains ${STANDARD_UNDERWRITING_CAVEAT}`,
      actions,
    };
  }

  // 7. Existing policy wording -> route cleanly to isolated PolicyLens AI without cross-exposing PII
  if (
    qLower.includes("my policy") ||
    qLower.includes("uploaded document") ||
    qLower.includes("clause") ||
    qLower.includes("policylens")
  ) {
    actions.push({
      actionId: "act-goto-policylens",
      label: "Open Dedicated PolicyLens AI",
      type: "open_policylens",
    });
    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: params.inputMode,
      dataOrigin: "simulated_local_preview",
      content:
        "[Local Preview Simulation] Uploaded personal policy wording and clauses are handled strictly inside NaviSuRe's isolated PolicyLens AI workspace (requiring dedicated policy_document_intelligence consent). Use the shortcut below to inspect your policy with verbatim clause citations.",
      actions,
    };
  }

  // 8. Default / Why recommended / What suits my family / What should I verify before purchase
  if (selectedRec) {
    actions.push({
      actionId: `act-dossier-${selectedRec.product.productId}`,
      label: `Inspect ${selectedRec.product.productName} Dossier`,
      type: "open_dossier",
      productId: selectedRec.product.productId,
    });
    actions.push({
      actionId: "act-compare",
      label: `Compare Shortlist (${params.shortlistedIds.length})`,
      type: "open_compare",
    });

    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: params.inputMode,
      dataOrigin: "simulated_local_preview",
      content: `[Local Preview Simulation] Based on your hydrated inputs (Age ${params.context.customerAge ?? "Unknown"}, Gap ${formatDiscoveryCompactInr(params.context.targetCoverGapInr)}, Horizon ${params.context.preferredHorizonYears ?? "Unknown"} yrs), ${recs.length} synthetic plans passed deterministic eligibility and suitability rules BEFORE ranking. Top match ${selectedRec.product.productName} scored ${selectedRec.compositeFitScore}/100 (${selectedRec.tradeOffSummary}) Before applying anywhere, verify: (1) unverified CSR/solvency metadata marked Unknown, (2) whether existing employer group cover stops on resignation, and (3) insurer medical/financial underwriting requirements.`,
      actions,
    };
  }

  return {
    messageId,
    role: "assistant",
    createdAt: now,
    inputMode: params.inputMode,
    dataOrigin: "simulated_local_preview",
    content:
      "[Local Preview Simulation] I can help explain eligibility criteria, compare product trade-offs, suggest a lower-premium option, explain exclusions, or build your comparison shortlist. Note that no live suitability ranking is active yet for the current query — check your hydrated profile or consent gate above.",
    actions: [
      {
        actionId: "act-compare",
        label: `Open Comparison (${params.shortlistedIds.length})`,
        type: "open_compare",
      },
    ],
  };
}
