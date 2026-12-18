import type { ConsentRecord } from "@navisure/shared-types";
import type { CustomerAccountProfileInput } from "@/features/customer/model/customerSettingsSchemas";
import type {
  FinancialCalculationDisplayRun,
  HydratedCustomerEngineDraft,
} from "@/features/financial-intelligence/model/financialIntelligenceTypes";
import type { SharedOnboardingRecord } from "@/features/onboarding/model/onboardingState";
import { MOCK_CALCULATION_RUN, MOCK_DISCOVERY_PROFILE } from "@/services/mock-data";
import type {
  CatalogFilterState,
  ComparisonMatrixCell,
  ComparisonMatrixFieldKey,
  ComparisonMatrixResult,
  ComparisonMatrixRow,
  DeterministicEligibilityAuditRow,
  DeterministicRuleCheck,
  DiscoveryAccessMode,
  DiscoveryConsentGuardSummary,
  EnrichedInsuranceProduct,
  EnrichedRecommendationCandidate,
  EvaluationDisplayRun,
  HydratedDiscoveryContext,
  RecommendationQaTurn,
  SuitabilityFactorContribution,
} from "./insuranceDiscoveryTypes";

export const STANDARD_UNDERWRITING_CAVEAT =
  "Subject to Insurer Medical & Financial Underwriting. Synthetic product rules reflect documented limits only — undisclosed health history, BMI, occupation risk, and income proof are assessed by the insurer.";

function hasConsentGranted(consents: ConsentRecord[], purpose: ConsentRecord["purpose"]): boolean {
  const match = consents.find((item) => item.purpose === purpose);
  return Boolean(match?.granted);
}

/**
 * Decision D2 (Option A) Consent Guard:
 * Evaluates personalized insurance suitability matching separately from AI explanation/Q&A
 * and PolicyLens document intelligence. Missing records NEVER silently default to true.
 */
export function evaluateDiscoveryConsentGuards(
  consents: ConsentRecord[],
): DiscoveryConsentGuardSummary {
  const suitabilityGranted = hasConsentGranted(consents, "insurance_suitability_matching");
  const aiAdvisoryGranted = hasConsentGranted(consents, "ai_advisory");

  const missingPurposes: DiscoveryConsentGuardSummary["missingPurposes"] = [];
  const blockedReasons: string[] = [];

  if (!suitabilityGranted) {
    missingPurposes.push("insurance_suitability_matching");
    blockedReasons.push(
      "Grant 'Personalized Insurance Eligibility & Suitability Matching' consent in Consent & Privacy before evaluating personalized product recommendations.",
    );
  }
  if (!aiAdvisoryGranted) {
    blockedReasons.push(
      "AI-assisted recommendation explanations and per-recommendation Q&A are paused until 'Unified Conversational AI Explanations' (ai_advisory) consent is enabled.",
    );
  }

  return {
    suitabilityGranted,
    aiAdvisoryGranted,
    personalizedRecommendationsAllowed: suitabilityGranted,
    aiExplanationsAndQaAllowed: suitabilityGranted && aiAdvisoryGranted,
    missingPurposes,
    blockedReasons,
  };
}

/**
 * Decision D1 Strict Privacy Boundary:
 * In `anonymous_public` mode, NEVER read or return any customer profile, F4 onboarding, F2-C account,
 * or F3 calculation numbers. Customer-specific hydration is strictly gated behind `authenticated_customer`.
 */
export function hydrateDiscoveryContext(params: {
  isAuthenticatedSession: boolean;
  requestedMode: DiscoveryAccessMode;
  consents: ConsentRecord[];
  onboardingRecord?: SharedOnboardingRecord;
  accountProfile?: CustomerAccountProfileInput;
  engineDraft?: HydratedCustomerEngineDraft | null;
  activeCalculationRun?: FinancialCalculationDisplayRun | null;
  serviceMode?: "mock" | "live";
}): HydratedDiscoveryContext {
  const effectiveMode: DiscoveryAccessMode =
    params.isAuthenticatedSession && params.requestedMode === "authenticated_customer"
      ? "authenticated_customer"
      : "anonymous_public";

  if (effectiveMode === "anonymous_public") {
    return {
      mode: "anonymous_public",
      isAuthenticatedSession: params.isAuthenticatedSession,
      suitabilityConsentGranted: false,
      aiAdvisoryConsentGranted: false,
      profileSource: "public_anonymous",
      customerAge: null,
      annualIncomeInr: null,
      targetCoverGapInr: null,
      needsApproachCoverInr: null,
      hlvRecommendedCoverInr: null,
      statedAnnualBudgetInr: null,
      statedBudgetStatus: "not_provided",
      preferredHorizonYears: null,
      retirementAge: null,
      dependentsCount: null,
      hasExistingEmployerGroupCover: null,
      missingRequiredFields: [],
      notices: [
        "Anonymous public catalog browsing active — zero customer profile or financial calculation inputs are accessed or shared.",
      ],
    };
  }

  const guards = evaluateDiscoveryConsentGuards(params.consents);
  const isLiveMode = params.serviceMode === "live";

  const activeRun = params.activeCalculationRun ?? null;
  const hasRealPersonalizedF3 = Boolean(activeRun?.isAuthoritativeLiveResult);
  const effectiveRun = activeRun ?? (isLiveMode ? null : MOCK_CALCULATION_RUN);
  const usingBaselineProfileFallback =
    !isLiveMode &&
    params.onboardingRecord === undefined &&
    params.engineDraft === undefined &&
    !hasRealPersonalizedF3;

  const onboardingAge =
    params.onboardingRecord?.personal.ageYears.status === "known" &&
    typeof params.onboardingRecord.personal.ageYears.value === "number"
      ? params.onboardingRecord.personal.ageYears.value
      : null;
  const draftAge =
    params.engineDraft?.reusedFromF4AndF2C.ageYears.status === "known"
      ? params.engineDraft.reusedFromF4AndF2C.ageYears.value
      : null;
  const customerAge =
    draftAge ??
    onboardingAge ??
    (usingBaselineProfileFallback ? MOCK_DISCOVERY_PROFILE.ageYears : null);

  const draftIncome =
    params.engineDraft?.reusedFromF4AndF2C.monthlyIncomeInr.status === "known" &&
    typeof params.engineDraft.reusedFromF4AndF2C.monthlyIncomeInr.value === "number"
      ? params.engineDraft.reusedFromF4AndF2C.monthlyIncomeInr.value * 12
      : null;
  const onboardingIncome =
    params.onboardingRecord?.responsibilities.approximateMonthlyIncomeInr.status === "known" &&
    typeof params.onboardingRecord.responsibilities.approximateMonthlyIncomeInr.value === "number"
      ? params.onboardingRecord.responsibilities.approximateMonthlyIncomeInr.value * 12
      : null;
  const annualIncomeInr =
    draftIncome ??
    onboardingIncome ??
    (usingBaselineProfileFallback ? MOCK_DISCOVERY_PROFILE.annualIncomeInr : null);

  const targetCoverGapInr = effectiveRun ? effectiveRun.protectionGapInr : null;
  const needsApproachCoverInr = effectiveRun ? effectiveRun.needsApproachCoverInr : null;
  const hlvRecommendedCoverInr = effectiveRun ? effectiveRun.hlvRecommendedCoverInr : null;

  const supplementalBudget = params.engineDraft?.supplemental.annualPremiumBudget;
  let statedAnnualBudgetInr: number | null = null;
  let statedBudgetStatus: HydratedDiscoveryContext["statedBudgetStatus"] = "not_provided";

  if (supplementalBudget) {
    statedBudgetStatus = supplementalBudget.status;
    if (supplementalBudget.status === "known" || supplementalBudget.status === "zero") {
      statedAnnualBudgetInr = supplementalBudget.value;
    }
  } else if (effectiveRun && typeof effectiveRun.estimatedAffordablePremiumInr === "number") {
    statedAnnualBudgetInr = effectiveRun.estimatedAffordablePremiumInr;
    statedBudgetStatus = "known";
  }

  const retirementAge =
    params.engineDraft?.reusedFromF4AndF2C.retirementAge ??
    params.accountProfile?.retirementAge ??
    (usingBaselineProfileFallback ? MOCK_DISCOVERY_PROFILE.retirementAge : null);
  const horizonFromAccount =
    params.engineDraft?.reusedFromF4AndF2C.preferredPolicyDurationYears ??
    params.accountProfile?.preferredPolicyDurationYears ??
    (usingBaselineProfileFallback ? MOCK_DISCOVERY_PROFILE.preferredPolicyDurationYears : null) ??
    (customerAge !== null && retirementAge !== null && retirementAge > customerAge
      ? retirementAge - customerAge
      : null);

  const dependentsCount =
    params.onboardingRecord?.family.dependentCount.status === "known" &&
    typeof params.onboardingRecord.family.dependentCount.value === "number"
      ? params.onboardingRecord.family.dependentCount.value
      : params.engineDraft?.reusedFromF4AndF2C.dependentCount.status === "known"
        ? params.engineDraft.reusedFromF4AndF2C.dependentCount.value
        : usingBaselineProfileFallback
          ? MOCK_DISCOVERY_PROFILE.dependents.length
          : null;

  const hasExistingEmployerGroupCover =
    params.onboardingRecord?.protection.hasEmployerLifeInsurance.status === "known"
      ? Boolean(params.onboardingRecord.protection.hasEmployerLifeInsurance.value)
      : params.engineDraft?.reusedFromF4AndF2C.hasEmployerLifeInsurance.status === "known"
        ? Boolean(params.engineDraft.reusedFromF4AndF2C.hasEmployerLifeInsurance.value)
        : usingBaselineProfileFallback
          ? MOCK_DISCOVERY_PROFILE.existingCovers.some((c) => c.policyType === "group_term")
          : null;

  const missingRequiredFields: string[] = [];
  if (customerAge === null) missingRequiredFields.push("customer_age");
  if (targetCoverGapInr === null) missingRequiredFields.push("protection_gap_cover");
  if (horizonFromAccount === null) missingRequiredFields.push("preferred_horizon_years");

  const notices: string[] = [];
  if (!hasRealPersonalizedF3) {
    notices.push(
      isLiveMode
        ? "No completed live Financial Needs Analysis run found yet. Run Needs Analysis first so recommendations evaluate against your real protection gap."
        : "Using Synthetic Demo Financial Baseline (syn-profile-001) where personal F3 calculation has not yet been re-computed in session.",
    );
  }
  if (statedBudgetStatus === "unknown" || statedBudgetStatus === "not_provided") {
    notices.push(
      "Annual premium budget is Unknown / Not Provided — products will not be invented to fit an assumed zero budget.",
    );
  }
  if (hasExistingEmployerGroupCover) {
    notices.push(
      "Existing employer group insurance may lapse on job change and is treated separately from portable individual term cover.",
    );
  }

  return {
    mode: "authenticated_customer",
    isAuthenticatedSession: params.isAuthenticatedSession,
    suitabilityConsentGranted: guards.suitabilityGranted,
    aiAdvisoryConsentGranted: guards.aiAdvisoryGranted,
    profileSource:
      missingRequiredFields.length > 0
        ? "insufficient_customer_profile"
        : hasRealPersonalizedF3
          ? "onboarding_and_f3"
          : "f3_synthetic_baseline",
    customerAge,
    annualIncomeInr,
    targetCoverGapInr,
    needsApproachCoverInr,
    hlvRecommendedCoverInr,
    statedAnnualBudgetInr,
    statedBudgetStatus,
    preferredHorizonYears: horizonFromAccount,
    retirementAge,
    dependentsCount,
    hasExistingEmployerGroupCover,
    missingRequiredFields,
    notices,
  };
}

function formatInrCompact(amount: number): string {
  if (amount >= 10_000_000) {
    return `₹${(amount / 10_000_000).toFixed(2)} Cr`;
  }
  if (amount >= 100_000) {
    return `₹${(amount / 100_000).toFixed(2)} L`;
  }
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function applyCatalogFiltersAndSort(
  products: EnrichedInsuranceProduct[],
  filters: CatalogFilterState,
  auditByProductId?: Map<string, DeterministicEligibilityAuditRow>,
  rankByProductId?: Map<string, number>,
): EnrichedInsuranceProduct[] {
  const q = filters.query.trim().toLowerCase();

  const filtered = products.filter((product) => {
    if (q) {
      const haystack = [
        product.productName,
        product.insurerName,
        product.uin ?? "",
        product.productType ?? "",
        product.overlay.suitabilityTagline,
        product.category.replaceAll("_", " "),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (filters.categories.length > 0 && !filters.categories.includes(product.category)) {
      return false;
    }

    if (filters.insurerIds.length > 0) {
      const effectiveInsurerKey =
        product.insurerCode ?? product.overlay.insurerMeta?.insurerId ?? product.insurerName;
      if (
        !filters.insurerIds.includes(effectiveInsurerKey) &&
        !filters.insurerIds.includes(product.insurerName)
      ) {
        return false;
      }
    }

    if (
      filters.maxIndicativeAnnualPremiumInr !== null &&
      product.overlay.indicativeAnnualPremiumInr !== null &&
      product.overlay.indicativeAnnualPremiumInr > filters.maxIndicativeAnnualPremiumInr
    ) {
      return false;
    }

    if (
      filters.minSumAssuredInr !== null &&
      product.maxSumAssuredInr < filters.minSumAssuredInr
    ) {
      return false;
    }

    if (filters.minTenureYears !== null && product.maxTenureYears < filters.minTenureYears) {
      return false;
    }

    if (filters.maxTenureYears !== null && product.minTenureYears > filters.maxTenureYears) {
      return false;
    }

    if (!filters.includeFilteredOutInCustomerMode && auditByProductId) {
      const audit = auditByProductId.get(product.productId);
      if (audit && audit.verdict === "filtered_out") {
        return false;
      }
    }

    return true;
  });

  const sorted = [...filtered];
  switch (filters.sortBy) {
    case "premium_asc":
      sorted.sort(
        (a, b) =>
          (a.overlay.indicativeAnnualPremiumInr ?? Number.MAX_SAFE_INTEGER) -
          (b.overlay.indicativeAnnualPremiumInr ?? Number.MAX_SAFE_INTEGER),
      );
      break;
    case "premium_desc":
      sorted.sort(
        (a, b) =>
          (b.overlay.indicativeAnnualPremiumInr ?? -1) -
          (a.overlay.indicativeAnnualPremiumInr ?? -1),
      );
      break;
    case "cover_desc":
      sorted.sort((a, b) => b.maxSumAssuredInr - a.maxSumAssuredInr);
      break;
    case "suitability_rank":
      sorted.sort((a, b) => {
        const rankA = rankByProductId?.get(a.productId) ?? Number.MAX_SAFE_INTEGER;
        const rankB = rankByProductId?.get(b.productId) ?? Number.MAX_SAFE_INTEGER;
        if (rankA !== rankB) return rankA - rankB;
        return (
          (a.overlay.indicativeAnnualPremiumInr ?? Number.MAX_SAFE_INTEGER) -
          (b.overlay.indicativeAnnualPremiumInr ?? Number.MAX_SAFE_INTEGER)
        );
      });
      break;
    case "featured_order":
    default:
      break;
  }

  return sorted;
}

const COMPARISON_FIELD_LABELS: Array<{ key: ComparisonMatrixFieldKey; label: string }> = [
  { key: "uin", label: "IRDAI UIN / Product Classification" },
  { key: "category", label: "Plan Category" },
  { key: "insurer", label: "Insurer (Verified / Label)" },
  { key: "entry_age_band", label: "Documented Entry & Maturity Age" },
  { key: "sum_assured_band", label: "Sum Assured Range" },
  { key: "tenure_band", label: "Policy Tenure Band" },
  { key: "premium_payment_options", label: "Premium Payment Options & Frequencies" },
  { key: "indicative_annual_premium", label: "Indicative Annual Premium" },
  { key: "death_benefit_summary", label: "Death Benefit Structure" },
  { key: "maturity_benefit_summary", label: "Maturity / Survival Benefits" },
  { key: "claim_settlement_ratio", label: "Claim Settlement Ratio" },
  { key: "solvency_ratio", label: "Solvency Ratio" },
  { key: "waiting_period", label: "Waiting / Suicide Period" },
  { key: "grace_revival_terms", label: "Grace Period & Revival Conditions" },
  { key: "rider_options", label: "Documented Rider Options" },
  { key: "surrender_paid_up", label: "Surrender / Paid-Up Terms" },
  { key: "loan_tax_terms", label: "Policy Loan & Tax Information" },
  { key: "key_exclusions", label: "Key Exclusions" },
  { key: "underwriting_notice", label: "Underwriting Requirement" },
  { key: "evidence_review_status", label: "Evidence Provenance Status" },
];

function extractComparisonCell(
  product: EnrichedInsuranceProduct,
  key: ComparisonMatrixFieldKey,
): ComparisonMatrixCell {
  const status: ComparisonMatrixCell["status"] = product.isSyntheticFixture
    ? "synthetic_demo"
    : "verified";
  const provenanceRef = `${product.evidence.documentTitle} · ${product.evidence.sectionRef ?? "Section 1"}`;

  switch (key) {
    case "uin":
      return product.uin
        ? {
            valueDisplay: product.productType
              ? `${product.uin} · ${product.productType}`
              : product.uin,
            status,
            provenanceRef,
          }
        : { valueDisplay: "Unknown / Not Verified", status: "unknown_not_verified", provenanceRef };
    case "category":
      return {
        valueDisplay: product.category.replaceAll("_", " "),
        status,
        provenanceRef,
      };
    case "insurer":
      return { valueDisplay: product.insurerName, status, provenanceRef };
    case "entry_age_band":
      return {
        valueDisplay: product.maxMaturityAge
          ? `${product.minEntryAge}–${product.maxEntryAge} yrs (Maturity up to ${product.maxMaturityAge} yrs)`
          : `${product.minEntryAge}–${product.maxEntryAge} yrs`,
        status,
        provenanceRef,
      };
    case "sum_assured_band":
      return {
        valueDisplay: `${formatInrCompact(product.minSumAssuredInr)} – ${formatInrCompact(product.maxSumAssuredInr)}`,
        status,
        provenanceRef,
      };
    case "tenure_band":
      return {
        valueDisplay: `${product.minTenureYears}–${product.maxTenureYears} yrs`,
        status,
        provenanceRef,
      };
    case "premium_payment_options": {
      const opts = [
        ...(product.premiumPaymentOptions ?? []),
        ...(product.premiumPaymentFrequencies ?? []),
      ];
      return opts.length > 0 || product.premiumPaymentTermSummary
        ? {
            valueDisplay:
              opts.length > 0 ? opts.join(" · ") : (product.premiumPaymentTermSummary ?? ""),
            status,
            provenanceRef,
          }
        : { valueDisplay: "See official brochure PPT table", status: "unknown_not_verified", provenanceRef };
    }
    case "indicative_annual_premium":
      return product.overlay.indicativeAnnualPremiumInr !== null
        ? {
            valueDisplay: `₹${product.overlay.indicativeAnnualPremiumInr.toLocaleString("en-IN")}/yr`,
            status,
            provenanceRef,
          }
        : {
            valueDisplay: "Quote Required (Official Insurer Schedule)",
            status: "unknown_not_verified",
            provenanceRef,
          };
    case "death_benefit_summary":
      return product.deathBenefitSummary
        ? { valueDisplay: product.deathBenefitSummary, status, provenanceRef }
        : { valueDisplay: product.keyBenefits[0] ?? "See policy wording", status, provenanceRef };
    case "maturity_benefit_summary":
      return product.maturityBenefitSummary
        ? { valueDisplay: product.maturityBenefitSummary, status, provenanceRef }
        : {
            valueDisplay:
              product.category === "pure_term"
                ? "Nil (Pure Term Plan unless Return of Premium opted)"
                : "Unknown / Refer official brochure",
            status: product.category === "pure_term" ? status : "unknown_not_verified",
            provenanceRef,
          };
    case "claim_settlement_ratio":
      return product.overlay.claimSettlementRatioPercent === null
        ? { valueDisplay: "Unknown / Not Verified", status: "unknown_not_verified", provenanceRef }
        : {
            valueDisplay: `${product.overlay.claimSettlementRatioPercent.toFixed(1)}% (Synthetic)`,
            status,
            provenanceRef,
          };
    case "solvency_ratio":
      return product.overlay.solvencyRatioNote === null
        ? { valueDisplay: "Unknown / Not Verified", status: "unknown_not_verified", provenanceRef }
        : { valueDisplay: product.overlay.solvencyRatioNote, status, provenanceRef };
    case "waiting_period":
      return { valueDisplay: product.overlay.waitingPeriodSummary, status, provenanceRef };
    case "grace_revival_terms": {
      const grace = [product.gracePeriodSummary, product.revivalConditions].filter(Boolean).join(" · ");
      return grace
        ? { valueDisplay: grace, status, provenanceRef }
        : { valueDisplay: "Unknown / Not Verified", status: "unknown_not_verified", provenanceRef };
    }
    case "rider_options":
      return { valueDisplay: product.overlay.riderOptionsSummary, status, provenanceRef };
    case "surrender_paid_up":
      return product.overlay.surrenderOrPaidUpNote === null
        ? { valueDisplay: "Unknown / Not Verified", status: "unknown_not_verified", provenanceRef }
        : { valueDisplay: product.overlay.surrenderOrPaidUpNote, status, provenanceRef };
    case "loan_tax_terms": {
      const lt = [product.loanProvisions, product.taxInformation].filter(Boolean).join(" · ");
      return lt
        ? { valueDisplay: lt, status, provenanceRef }
        : { valueDisplay: "Unknown / Refer official policy document", status: "unknown_not_verified", provenanceRef };
    }
    case "key_exclusions":
      return {
        valueDisplay: product.overlay.exclusionsToNote.join("; "),
        status,
        provenanceRef,
      };
    case "underwriting_notice":
      return {
        valueDisplay: "Subject to Insurer Medical & Financial Underwriting",
        status,
        provenanceRef,
      };
    case "evidence_review_status":
      return {
        valueDisplay:
          product.evidence.reviewStatus === "synthetic_fixture"
            ? "Synthetic Demo Fixture (Non-Binding)"
            : product.evidence.reviewStatus,
        status,
        provenanceRef,
      };
  }
}

export function buildComparisonMatrix(
  selectedProducts: EnrichedInsuranceProduct[],
): ComparisonMatrixResult {
  const rows: ComparisonMatrixRow[] = COMPARISON_FIELD_LABELS.map(({ key, label }) => {
    const cells: Record<string, ComparisonMatrixCell> = {};
    const distinctValues = new Set<string>();
    for (const product of selectedProducts) {
      const cell = extractComparisonCell(product, key);
      cells[product.productId] = cell;
      distinctValues.add(cell.valueDisplay);
    }

    return {
      key,
      label,
      cells,
      hasMaterialDifference: distinctValues.size > 1,
    };
  });

  const hasSynthetic = selectedProducts.some((p) => p.isSyntheticFixture);
  const distinctCategories = new Set(selectedProducts.map((p) => p.category));
  const mixedCategoryNotice =
    distinctCategories.size > 1
      ? " Category Equivalence Notice: you are comparing across different structural plan types (e.g., Pure Term vs. Return of Premium / Savings Hybrid) — maturity payout and premium mechanics differ fundamentally."
      : "";
  return {
    productIds: selectedProducts.map((p) => p.productId),
    rows,
    caveatBanner:
      (hasSynthetic
        ? "Synthetic Demo Comparison — fields marked 'Unknown / Not Verified' remain unverified in the mock registry rather than assumed."
        : "Verified Catalog Comparison — always review the official policy document prior to purchase.") +
      mixedCategoryNotice,
    dataOrigin: hasSynthetic ? "synthetic_demo" : "live_verified",
  };
}

/**
 * Decision D4 Deterministic Hard-Filter & Ranking Pipeline (Local Preview Simulation):
 * Evaluates strictly documented eligibility/suitability rules BEFORE factor scoring.
 * Never invents medical, BMI, occupational hazard, or hidden insurer underwriting rules.
 */
export function evaluateCatalogEligibilityAndSuitability(params: {
  products: EnrichedInsuranceProduct[];
  context: HydratedDiscoveryContext;
  aiAdvisoryGranted: boolean;
}): EvaluationDisplayRun {
  const { products, context, aiAdvisoryGranted } = params;
  const nowIso = new Date().toISOString();

  if (context.mode === "anonymous_public") {
    return {
      runId: "local-preview-public-blocked",
      evaluationMode: "anonymous_public",
      outcomeState: "insufficient_information",
      missingInformationReasons: [
        "Anonymous public browsing does not evaluate personalized eligibility or recommendations.",
      ],
      hardFilterAudit: [],
      recommendations: [],
      nonRecommendedSummary: [],
      underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
      engineVersion: "0.4.0-ins-f4a-mock",
      computedBy: "mock_local_preview_filter",
      aiExplanationSource: "paused",
      dataOrigin: "mock_adapter",
      createdAt: nowIso,
      isLocalPreviewSimulation: true,
    };
  }

  if (
    context.customerAge === null ||
    context.targetCoverGapInr === null ||
    context.preferredHorizonYears === null
  ) {
    return {
      runId: `local-preview-insufficient-${Date.now()}`,
      evaluationMode: "authenticated_customer",
      outcomeState: "insufficient_information",
      missingInformationReasons: [
        ...context.missingRequiredFields.map((field) => {
          if (field === "customer_age") {
            return "Customer entry age is missing or Unknown — cannot apply deterministic entry-age band checks.";
          }
          if (field === "protection_gap_cover") {
            return "Deterministic protection gap estimate is missing — complete or load F3 Financial Needs Analysis first.";
          }
          return "Preferred coverage horizon / retirement age is missing — cannot validate documented policy tenure range.";
        }),
      ],
      hardFilterAudit: products.map((product) => ({
        productId: product.productId,
        productName: product.productName,
        eligible: false,
        suitable: false,
        verdict: "insufficient_information",
        reasons: ["Required age, protection gap, or tenure horizon input is missing."],
        unverifiedAssumptions: product.overlay.missingVerificationFields,
        evaluatedRules: [],
      })),
      recommendations: [],
      nonRecommendedSummary: products.map((product) => ({
        productId: product.productId,
        productName: product.productName,
        reason: "Insufficient deterministic customer inputs prior to hard filtering.",
      })),
      underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
      engineVersion: "0.4.0-ins-f4a-mock",
      computedBy: "mock_local_preview_filter",
      aiExplanationSource: aiAdvisoryGranted ? "mock_local_preview_template" : "paused",
      dataOrigin: "mock_adapter",
      createdAt: nowIso,
      isLocalPreviewSimulation: true,
      syntheticBaselineLabel:
        context.profileSource === "f3_synthetic_baseline"
          ? "Synthetic Demo Baseline (syn-profile-001)"
          : undefined,
    };
  }

  const age = context.customerAge;
  const targetGapInr = context.targetCoverGapInr;
  const desiredTenureYears = Math.max(5, context.preferredHorizonYears);
  const budgetKnown =
    context.statedBudgetStatus === "known" && context.statedAnnualBudgetInr !== null;
  const budgetZero = context.statedBudgetStatus === "zero";
  const budgetAmount = context.statedAnnualBudgetInr;

  const hardFilterAudit: DeterministicEligibilityAuditRow[] = [];
  const passingProducts: EnrichedInsuranceProduct[] = [];

  for (const product of products) {
    const rules: DeterministicRuleCheck[] = [];
    const failReasons: string[] = [];
    const passReasons: string[] = [];

    // 1. Entry age check
    const agePassed = age >= product.minEntryAge && age <= product.maxEntryAge;
    rules.push({
      ruleKey: "entry_age",
      passed: agePassed,
      explanation: agePassed
        ? `Age ${age} falls within documented ${product.minEntryAge}–${product.maxEntryAge} yrs band.`
        : `Age ${age} is outside documented ${product.minEntryAge}–${product.maxEntryAge} yrs entry band.`,
    });
    if (agePassed) {
      passReasons.push(`Entry age ${age} within ${product.minEntryAge}–${product.maxEntryAge}`);
    } else {
      failReasons.push(
        `Entry age ${age} outside documented ${product.minEntryAge}–${product.maxEntryAge} yrs band.`,
      );
    }

    // 2. Documented sum assured capacity check
    const coverPassed =
      targetGapInr === 0
        ? true
        : product.maxSumAssuredInr >= Math.min(targetGapInr, product.maxSumAssuredInr) &&
          product.maxSumAssuredInr >= targetGapInr * 0.65;
    rules.push({
      ruleKey: "sum_assured_cover_fit",
      passed: coverPassed,
      explanation: coverPassed
        ? `Max cover ${formatInrCompact(product.maxSumAssuredInr)} supports target protection gap ${formatInrCompact(targetGapInr)}.`
        : `Max cover ceiling (${formatInrCompact(product.maxSumAssuredInr)}) covers under 65% of ${formatInrCompact(targetGapInr)} protection gap.`,
    });
    if (coverPassed) {
      passReasons.push(`Cover band reaches ${formatInrCompact(product.maxSumAssuredInr)}`);
    } else {
      failReasons.push(
        `Sum assured cap ${formatInrCompact(product.maxSumAssuredInr)} is too small for ${formatInrCompact(targetGapInr)} gap.`,
      );
    }

    // 3. Policy tenure horizon check
    const tenurePassed =
      desiredTenureYears >= product.minTenureYears &&
      desiredTenureYears <= product.maxTenureYears;
    rules.push({
      ruleKey: "tenure_horizon_fit",
      passed: tenurePassed,
      explanation: tenurePassed
        ? `Target ${desiredTenureYears}-yr horizon matches ${product.minTenureYears}–${product.maxTenureYears} yr band.`
        : `Documented tenure (${product.minTenureYears}–${product.maxTenureYears} yrs) misses ${desiredTenureYears}-yr target horizon.`,
    });
    if (tenurePassed) {
      passReasons.push(`${desiredTenureYears}-yr horizon supported`);
    } else {
      failReasons.push(
        `Tenure ${product.minTenureYears}–${product.maxTenureYears} yrs cannot cover ${desiredTenureYears}-yr horizon.`,
      );
    }

    // 4. Budget affordability check (Unknown / Not Provided never treated as zero!)
    let budgetPassed: boolean | null = null;
    if (budgetZero) {
      budgetPassed = false;
      rules.push({
        ruleKey: "budget_affordability",
        passed: false,
        explanation:
          "Stated premium budget is Explicitly Zero (₹0) — commercial life policies require positive premiums.",
      });
      failReasons.push("Stated annual premium budget is Explicitly Zero (₹0).");
    } else if (budgetKnown && budgetAmount !== null) {
      if (product.overlay.indicativeAnnualPremiumInr === null) {
        budgetPassed = null;
        rules.push({
          ruleKey: "budget_affordability",
          passed: null,
          explanation:
            "Verified annual premium quote is unavailable for this plan — budget affordability must be confirmed via an official quote.",
        });
      } else {
        const toleranceCeiling = budgetAmount * 1.15;
        budgetPassed = product.overlay.indicativeAnnualPremiumInr <= toleranceCeiling;
        rules.push({
          ruleKey: "budget_affordability",
          passed: budgetPassed,
          explanation: budgetPassed
            ? `Indicative premium ₹${product.overlay.indicativeAnnualPremiumInr.toLocaleString("en-IN")}/yr fits stated budget ₹${budgetAmount.toLocaleString("en-IN")}/yr.`
            : `Indicative premium ₹${product.overlay.indicativeAnnualPremiumInr.toLocaleString("en-IN")}/yr exceeds stated budget ₹${budgetAmount.toLocaleString("en-IN")}/yr.`,
        });
        if (budgetPassed) {
          passReasons.push("Indicative premium within stated budget");
        } else {
          failReasons.push(
            `Indicative premium ₹${product.overlay.indicativeAnnualPremiumInr.toLocaleString("en-IN")}/yr exceeds budget ₹${budgetAmount.toLocaleString("en-IN")}/yr.`,
          );
        }
      }
    } else {
      rules.push({
        ruleKey: "budget_affordability",
        passed: null,
        explanation:
          "Annual premium budget is Unknown / Not Provided — premium compatibility must be reviewed manually.",
      });
    }

    // 5. Core protection suitability check (avoid placing high-cost savings_hybrid over pure protection gaps)
    const categorySuitable = !(
      product.category === "savings_hybrid" && targetGapInr >= 10_000_000
    );
    rules.push({
      ruleKey: "documented_category_fit",
      passed: categorySuitable,
      explanation: categorySuitable
        ? `Category (${product.category.replaceAll("_", " ")}) aligns with protection objective.`
        : "Savings-hybrid bundle is filtered out by suitability rule when primary gap exceeds ₹1 Cr.",
    });
    if (!categorySuitable) {
      failReasons.push(
        "Filtered out by suitability rule: savings hybrid prioritizes low cover at high outlay for a ₹1 Cr+ protection gap.",
      );
    }

    const eligible = agePassed && coverPassed && tenurePassed;
    const suitable =
      eligible && categorySuitable && (budgetPassed === null || budgetPassed === true);

    hardFilterAudit.push({
      productId: product.productId,
      productName: product.productName,
      eligible,
      suitable,
      verdict: suitable ? "eligible_and_suitable" : "filtered_out",
      reasons: suitable ? passReasons : failReasons,
      unverifiedAssumptions: product.overlay.missingVerificationFields,
      evaluatedRules: rules,
    });

    if (suitable) {
      passingProducts.push(product);
    }
  }

  // Only rank products that PASSED deterministic eligibility & suitability hard filters!
  const scoredCandidates = passingProducts
    .map((product) => {
      const coverageScore =
        targetGapInr <= 0
          ? 85
          : Math.min(100, Math.round((product.maxSumAssuredInr / Math.max(targetGapInr, 1)) * 45 + 45));

      let budgetScore = 70;
      if (
        budgetKnown &&
        budgetAmount !== null &&
        budgetAmount > 0 &&
        product.overlay.indicativeAnnualPremiumInr !== null
      ) {
        const ratio = product.overlay.indicativeAnnualPremiumInr / budgetAmount;
        budgetScore = Math.max(40, Math.min(100, Math.round(105 - ratio * 35)));
      }

      const tenureMid = (product.minTenureYears + product.maxTenureYears) / 2;
      const tenureScore = Math.max(
        55,
        Math.min(100, Math.round(98 - Math.abs(tenureMid - desiredTenureYears) * 1.4)),
      );

      const categoryBonus = product.category === "pure_term" ? 96 : product.category === "term_return_of_premium" ? 72 : 64;
      const docPenalty = product.overlay.missingVerificationFields.length * 10;
      const clarityScore = Math.max(50, categoryBonus - docPenalty);

      const factors: SuitabilityFactorContribution[] = [
        {
          factorKey: "coverage_adequacy",
          label: "Cover Adequacy vs. Gap",
          scoreOutOf100: coverageScore,
          weightPercent: 35,
          explanation: `Max sum assured ${formatInrCompact(product.maxSumAssuredInr)} vs. ${formatInrCompact(targetGapInr)} gap.`,
          isDeterministicScore: true,
        },
        {
          factorKey: "budget_fit",
          label: "Indicative Budget Fit",
          scoreOutOf100: budgetScore,
          weightPercent: 30,
          explanation:
            budgetKnown &&
            budgetAmount !== null &&
            product.overlay.indicativeAnnualPremiumInr !== null
              ? `Indicative ₹${product.overlay.indicativeAnnualPremiumInr.toLocaleString("en-IN")}/yr against ₹${budgetAmount.toLocaleString("en-IN")}/yr budget.`
              : budgetKnown
                ? "Verified premium quote unavailable — neutral weight applied."
                : "Budget Unknown / Not Provided — neutral weight applied.",
          isDeterministicScore: true,
        },
        {
          factorKey: "tenure_horizon_fit",
          label: "Horizon Alignment",
          scoreOutOf100: tenureScore,
          weightPercent: 20,
          explanation: `Supports ${desiredTenureYears}-year horizon within ${product.minTenureYears}–${product.maxTenureYears} yr limits.`,
          isDeterministicScore: true,
        },
        {
          factorKey: "clarity_and_documentation",
          label: "Clarity & Evidence Completeness",
          scoreOutOf100: clarityScore,
          weightPercent: 15,
          explanation:
            product.overlay.missingVerificationFields.length === 0
              ? "All synthetic key comparison metrics populated."
              : `Missing verification on ${product.overlay.missingVerificationFields.join(", ")}.`,
          isDeterministicScore: true,
        },
      ];

      const compositeFitScore = Math.round(
        factors.reduce((sum, f) => sum + (f.scoreOutOf100 * f.weightPercent) / 100, 0),
      );

      return { product, factors, compositeFitScore };
    })
    .sort((a, b) => b.compositeFitScore - a.compositeFitScore);

  const recommendations: EnrichedRecommendationCandidate[] = scoredCandidates.map(
    ({ product, factors, compositeFitScore }, idx) => ({
      product,
      rank: idx + 1,
      compositeFitScore,
      factors,
      suitabilitySummary: product.overlay.suitabilityTagline,
      whyRecommended: [
        `Passed all deterministic entry-age, cover-capacity, and ${desiredTenureYears}-yr horizon checks.`,
        product.overlay.recommendedCustomerFitNote,
      ],
      exclusionsToNote: product.overlay.exclusionsToNote,
      uncertaintyNotices: product.overlay.uncertaintyNotices,
      tradeOffSummary:
        product.category === "pure_term"
          ? "Highest protection per rupee; zero maturity refund if you outlive the policy term."
          : product.category === "term_return_of_premium"
            ? "Returns base premiums at maturity, but requires materially higher annual cash outflow than pure term."
            : "Broader longevity scope with higher ongoing premium commitment.",
      aiPlainLanguageNarrative: aiAdvisoryGranted
        ? `[Local Preview AI Template] Ranked #${idx + 1} (${compositeFitScore}/100) after deterministic filtering. It supports your ${desiredTenureYears}-year protection horizon, though final issuance remains subject to insurer underwriting.`
        : null,
      aiNarrativeOrigin: aiAdvisoryGranted
        ? "mock_local_preview_template"
        : "paused_ai_consent_revoked",
      underwritingNotice: "Subject to Insurer Medical & Financial Underwriting",
    }),
  );

  const nonRecommendedSummary = hardFilterAudit
    .filter((row) => row.verdict === "filtered_out")
    .map((row) => ({
      productId: row.productId,
      productName: row.productName,
      reason: row.reasons[0] ?? "Excluded by deterministic eligibility or suitability filter.",
    }));

  return {
    runId: `local-preview-rec-${recommendations.length > 0 ? "matched" : "nomatch"}`,
    evaluationMode: "authenticated_customer",
    outcomeState: recommendations.length > 0 ? "matched" : "no_match",
    missingInformationReasons:
      recommendations.length === 0
        ? [
            "No synthetic catalog plans passed all documented age, cover-capacity, tenure, and budget rules.",
          ]
        : [],
    hardFilterAudit,
    recommendations,
    nonRecommendedSummary,
    underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
    engineVersion: "0.4.0-ins-f4a-mock",
    computedBy: "mock_local_preview_filter",
    aiExplanationSource: aiAdvisoryGranted ? "mock_local_preview_template" : "paused",
    dataOrigin: "mock_adapter",
    createdAt: nowIso,
    isLocalPreviewSimulation: true,
    syntheticBaselineLabel:
      context.profileSource === "f3_synthetic_baseline"
        ? "Synthetic Demo Baseline (syn-profile-001)"
        : undefined,
  };
}

/**
 * Generates an honest, evidence-cited mock Q&A reply grounded in the product dossier.
 * Explicitly returns `unknown_requires_review` for questions outside documented evidence.
 */
export function buildMockRecommendationQaTurn(params: {
  product: EnrichedInsuranceProduct;
  question: string;
}): RecommendationQaTurn {
  const { product, question } = params;
  const qLower = question.toLowerCase();
  const createdAt = new Date().toISOString();
  const baseId = `qa-${product.productId}-${Date.now()}`;

  if (
    qLower.includes("hospital") ||
    qLower.includes("medical bill") ||
    qLower.includes("job loss") ||
    qLower.includes("lose my job") ||
    qLower.includes("lose job") ||
    qLower.includes("layoff") ||
    qLower.includes("unemploy")
  ) {
    return {
      turnId: baseId,
      productId: product.productId,
      question,
      answer: `${product.productName} is a life insurance contract — it does NOT substitute for health/hospitalization reimbursement or involuntary job-loss income cover.`,
      status: "answered_with_evidence",
      citations: [product.evidence],
      underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
      dataOrigin: "mock_local_preview_template",
      createdAt,
    };
  }

  if (
    qLower.includes("rider") ||
    qLower.includes("accidental") ||
    qLower.includes("critical illness") ||
    qLower.includes("waiver")
  ) {
    return {
      turnId: baseId,
      productId: product.productId,
      question,
      answer: `Documented rider options for ${product.productName}: ${product.overlay.riderOptionsSummary}. Availability remains ${STANDARD_UNDERWRITING_CAVEAT}`,
      status: "answered_with_evidence",
      citations: [product.evidence],
      underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
      dataOrigin: "mock_local_preview_template",
      createdAt,
    };
  }

  if (qLower.includes("exclusion") || qLower.includes("suicide") || qLower.includes("waiting")) {
    return {
      turnId: baseId,
      productId: product.productId,
      question,
      answer: `Documented waiting & exclusions for ${product.productName}: ${product.overlay.waitingPeriodSummary} Key notes: ${product.overlay.exclusionsToNote.join("; ")}.`,
      status: "answered_with_evidence",
      citations: [product.evidence],
      underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
      dataOrigin: "mock_local_preview_template",
      createdAt,
    };
  }

  if (
    qLower.includes("surrender") ||
    qLower.includes("refund") ||
    qLower.includes("maturity") ||
    qLower.includes("paid-up") ||
    qLower.includes("paid up")
  ) {
    const hasNote = product.overlay.surrenderOrPaidUpNote !== null;
    return {
      turnId: baseId,
      productId: product.productId,
      question,
      answer: hasNote
        ? `Documented surrender / paid-up rule for ${product.productName}: ${product.overlay.surrenderOrPaidUpNote}`
        : `Unknown / Requires Human Review — surrender or paid-up rules for ${product.productName} are not verified in the synthetic registry.`,
      status: hasNote ? "answered_with_evidence" : "unknown_requires_review",
      citations: [product.evidence],
      underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
      dataOrigin: "mock_local_preview_template",
      createdAt,
    };
  }

  if (qLower.includes("claim") || qLower.includes("solvency")) {
    if (product.overlay.claimSettlementRatioPercent === null) {
      return {
        turnId: baseId,
        productId: product.productId,
        question,
        answer:
          `Unknown / Requires Human Review — the claim settlement ratio for ${product.productName} is not populated in the mock registry. Verify latest IRDAI disclosures.`,
        status: "unknown_requires_review",
        citations: [product.evidence],
        underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
        dataOrigin: "mock_local_preview_template",
        createdAt,
      };
    }
    return {
      turnId: baseId,
      productId: product.productId,
      question,
      answer: `Synthetic claim settlement reference for ${product.productName}: ${product.overlay.claimSettlementRatioPercent}%${product.overlay.solvencyRatioNote ? `; Solvency note: ${product.overlay.solvencyRatioNote}` : " (solvency ratio unverified)"}.`,
      status: "answered_with_evidence",
      citations: [product.evidence],
      underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
      dataOrigin: "mock_local_preview_template",
      createdAt,
    };
  }

  if (qLower.includes("premium") || qLower.includes("cost") || qLower.includes("price")) {
    const prem = product.overlay.indicativeAnnualPremiumInr;
    if (prem === null) {
      return {
        turnId: baseId,
        productId: product.productId,
        question,
        answer:
          `Unknown / Requires Human Review — indicative annual premium for ${product.productName} is marked unverified in the synthetic registry.`,
        status: "unknown_requires_review",
        citations: [product.evidence],
        underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
        dataOrigin: "mock_local_preview_template",
        createdAt,
      };
    }
    return {
      turnId: baseId,
      productId: product.productId,
      question,
      answer: `Indicative annual premium reference for ${product.productName}: ${formatInrCompact(prem)}/yr (synthetic demo tier, NOT a live underwriting quote). Assumptions: ${product.overlay.ruleAssumptions[0] ?? "Standard non-smoker term benchmark"}.`,
      status: "answered_with_evidence",
      citations: [product.evidence],
      underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
      dataOrigin: "mock_local_preview_template",
      createdAt,
    };
  }

  if (
    qLower.includes("why") ||
    qLower.includes("fit") ||
    qLower.includes("recommend") ||
    qLower.includes("suit")
  ) {
    return {
      turnId: baseId,
      productId: product.productId,
      question,
      answer: `${product.productName} (${product.category.replace(/_/g, " ")}) — ${product.overlay.suitabilityTagline}. Fit rationale: ${product.overlay.recommendedCustomerFitNote}`,
      status: "answered_with_evidence",
      citations: [product.evidence],
      underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
      dataOrigin: "mock_local_preview_template",
      createdAt,
    };
  }

  if (
    qLower.includes("entry age") ||
    qLower.includes("age limit") ||
    qLower.includes("tenure") ||
    qLower.includes("policy term") ||
    qLower.includes("cover range") ||
    qLower.includes("coverage limit") ||
    qLower.includes("max cover") ||
    qLower.includes("min cover") ||
    qLower.includes("sum assured") ||
    qLower.includes("death benefit")
  ) {
    return {
      turnId: baseId,
      productId: product.productId,
      question,
      answer: `Documented eligibility parameters for ${product.productName}: Entry age ${product.minEntryAge}–${product.maxEntryAge} yrs, Sum Assured ${formatInrCompact(product.minSumAssuredInr)}–${formatInrCompact(product.maxSumAssuredInr)}, Policy Term ${product.minTenureYears}–${product.maxTenureYears} yrs.`,
      status: "answered_with_evidence",
      citations: [product.evidence],
      underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
      dataOrigin: "mock_local_preview_template",
      createdAt,
    };
  }

  return {
    turnId: baseId,
    productId: product.productId,
    question,
    answer:
      `Unknown / Requires Human Review — the question about ${product.productName} goes beyond the verified synthetic policy clauses for this plan. Escalate to an advisor or inspect the full policy wording.`,
    status: "unknown_requires_review",
    citations: [product.evidence],
    underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
    dataOrigin: "mock_local_preview_template",
    createdAt,
  };
}
