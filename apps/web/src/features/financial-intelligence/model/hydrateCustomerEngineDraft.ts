import type { ConsentRecord, CustomerDiscoveryProfile } from "@navisure/shared-types";
import type { CustomerAccountProfileInput } from "@/features/customer/model/customerSettingsSchemas";
import {
  countSharedFieldPopulation,
  type OnboardingField,
  type SharedOnboardingRecord,
} from "@/features/onboarding/model/onboardingState";
import { MOCK_CONSENTS, MOCK_DISCOVERY_PROFILE } from "@/services/mock-data";
import { createInitialSupplementalEngineInputs } from "./financialIntelligenceSchemas";
import type {
  EmploymentType,
  EngineFieldStatus,
  EngineTypedFieldState,
  FinancialConsentGuardResult,
  HydratedCustomerEngineDraft,
  IncomeFrequency,
  MaritalStatus,
  SupplementalEngineInputs,
  SupplementalFieldDescriptor,
  SupportLevel,
} from "./financialIntelligenceTypes";

/**
 * Plain-language rationales explaining why each genuinely missing supplemental engine field is asked,
 * while strictly reusing F4 Onboarding and F2-C Account Settings fields without re-prompting.
 */
export const SUPPLEMENTAL_FIELD_METADATA: SupplementalFieldDescriptor[] = [
  {
    key: "liquidSavings",
    label: "Liquid Savings & Emergency Cash (INR)",
    whyRequested:
      "Separates readily liquid bank/FD cash that offsets near-term household obligations without counting illiquid assets.",
    unitLabel: "INR (₹)",
    allowsUnknown: true,
    allowsZero: true,
  },
  {
    key: "illiquidPropertyAssets",
    label: "Illiquid Property / Real Estate Estimate (INR)",
    whyRequested:
      "Recorded strictly for net-worth context. Real estate is never treated as immediately liquid protection cover.",
    unitLabel: "INR (₹)",
    allowsUnknown: true,
    allowsZero: true,
    excludedFromLiquidOffset: true,
  },
  {
    key: "futureGoalsTarget",
    label: "Numeric Long-Term / Education Goal Target (INR)",
    whyRequested:
      "Quantifies the rupee goal target behind your F4 future responsibilities description (e.g., higher education corpus).",
    unitLabel: "INR (₹)",
    allowsUnknown: true,
    allowsZero: true,
  },
  {
    key: "annualPremiumBudget",
    label: "Annual Life Insurance Premium Budget (INR/yr)",
    whyRequested:
      "Used in FIN-002 to evaluate indicative affordability tiers (within budget vs. stretched vs. exceeds budget).",
    unitLabel: "INR / year",
    allowsUnknown: true,
    allowsZero: true,
  },
  {
    key: "individualCoverBreakdown",
    label: "Optional Personal Individual Life Cover (INR)",
    whyRequested:
      "Separates portable personal term cover from employer-linked group insurance if you hold both policies.",
    unitLabel: "INR (₹)",
    allowsUnknown: true,
    allowsZero: true,
  },
  {
    key: "employerGroupCoverBreakdown",
    label: "Optional Employer Group Life Cover (INR)",
    whyRequested:
      "Employer cover ends when leaving an organization; if unknown, preserve Unknown (never treat as ₹0 unless zero).",
    unitLabel: "INR (₹)",
    allowsUnknown: true,
    allowsZero: true,
  },
];

function normalizeFieldStatus(status: OnboardingField<unknown>["status"]): EngineFieldStatus {
  if (status === "awaiting_clarification") {
    return "unknown";
  }
  return status;
}

function mapTypedOnboardingField<T>(
  field: OnboardingField<T>,
  syntheticFallbackValue: T | undefined,
  useSyntheticFallback: boolean,
  explicitZeroValue?: T,
): EngineTypedFieldState<T> {
  const status = normalizeFieldStatus(field.status);
  if (status !== "not_provided") {
    if (status === "known") {
      return {
        value: field.value,
        status,
        sourceOrigin: "f4_onboarding",
      };
    }
    if (status === "zero") {
      return {
        value: explicitZeroValue !== undefined ? explicitZeroValue : field.value,
        status: "zero",
        sourceOrigin: "f4_onboarding",
      };
    }
    return {
      value: null,
      status,
      sourceOrigin: "f4_onboarding",
    };
  }
  if (useSyntheticFallback && syntheticFallbackValue !== undefined) {
    return {
      value: syntheticFallbackValue,
      status:
        typeof syntheticFallbackValue === "number" && syntheticFallbackValue === 0
          ? "zero"
          : "known",
      sourceOrigin: "synthetic_baseline",
    };
  }
  return {
    value: null,
    status: "not_provided",
    sourceOrigin: "none",
  };
}

/**
 * Evaluates whether `financial_analysis` processing consent is currently active in the workspace.
 * When revoked in `/settings/privacy` or `/onboarding/consent`, personalized financial analysis pauses.
 */
export function evaluateFinancialAnalysisConsent(
  consents: ConsentRecord[],
): FinancialConsentGuardResult {
  const record = consents.find((item) => item.purpose === "financial_analysis");
  if (!record || !record.granted) {
    return {
      allowed: false,
      status: "revoked_or_disabled",
      updatedAt: record?.updatedAt ?? null,
      message:
        "Deterministic financial needs calculations are currently paused because Financial Needs Analysis consent is turned off. Re-enable it in Privacy & Data Rights or Post-Auth Consent to run analysis.",
      recoveryRoute: "/settings/privacy",
    };
  }
  return {
    allowed: true,
    status: "granted",
    updatedAt: record.updatedAt,
    message: "Financial Needs Analysis consent is active.",
    recoveryRoute: "/onboarding/consent",
  };
}

/**
 * Read-only hydration bridge combining frozen F4 onboarding answers (`SharedOnboardingRecord`)
 * and frozen F2-C account preferences (`CustomerAccountProfileInput`) without modifying either store.
 */
export function hydrateCustomerEngineDraft(params: {
  onboardingRecord: SharedOnboardingRecord;
  accountProfile: CustomerAccountProfileInput;
  accountProfileOrigin?: "synthetic_demo" | "local_preview_edited" | "live_verified";
  consents?: ConsentRecord[];
  supplementalInputs?: SupplementalEngineInputs;
  syntheticFallback?: CustomerDiscoveryProfile;
  serviceMode?: "mock" | "live";
}): HydratedCustomerEngineDraft {
  const isLiveMode = params.serviceMode === "live";
  const fallback = params.syntheticFallback ?? MOCK_DISCOVERY_PROFILE;
  const consents = params.consents ?? (isLiveMode ? [] : MOCK_CONSENTS);
  const supplemental = params.supplementalInputs ?? createInitialSupplementalEngineInputs();
  const consentGuard = evaluateFinancialAnalysisConsent(consents);

  const { addressedCount, totalFields } = countSharedFieldPopulation(params.onboardingRecord);
  const hasSessionOnboarding = addressedCount > 0;
  const useSyntheticFallback = !hasSessionOnboarding && !isLiveMode;

  const r = params.onboardingRecord;
  let displayName: string | null = null;
  let displayNameOrigin: HydratedCustomerEngineDraft["displayNameOrigin"] = "none";

  if (r.personal.fullName.status === "known" && r.personal.fullName.value) {
    displayName = r.personal.fullName.value;
    displayNameOrigin = "f4_onboarding";
  } else if (
    hasSessionOnboarding &&
    (params.accountProfileOrigin === "local_preview_edited" ||
      params.accountProfileOrigin === "live_verified") &&
    params.accountProfile.fullName
  ) {
    displayName = params.accountProfile.fullName;
    displayNameOrigin = "f2c_account";
  } else if (isLiveMode && params.accountProfile.fullName) {
    displayName = params.accountProfile.fullName;
    displayNameOrigin = "f2c_account";
  } else if (useSyntheticFallback) {
    displayName =
      params.accountProfileOrigin === "live_verified" && params.accountProfile.fullName
        ? params.accountProfile.fullName
        : `${params.accountProfile.fullName || "Aarav Sharma"} (Synthetic Baseline)`;
    displayNameOrigin =
      params.accountProfileOrigin === "live_verified" ? "f2c_account" : "synthetic_baseline";
  }

  const fallbackLiquidCash = fallback.assets
    .filter((item) => item.isLiquid && item.eligibleForCoverOffset)
    .reduce((acc, item) => acc + item.amountInr, 0);
  const fallbackIlliquidProperty = fallback.assets
    .filter((item) => !item.isLiquid || !item.eligibleForCoverOffset)
    .reduce((acc, item) => acc + item.amountInr, 0);
  const fallbackPrimaryLoan = fallback.liabilities[0];
  const fallbackPrimaryGoal = fallback.goals[0];
  const fallbackCombinedCover = fallback.existingCovers.reduce(
    (acc, item) => acc + item.sumAssuredInr,
    0,
  );
  const fallbackRefYear = Number.parseInt(fallback.updatedAt.slice(0, 4), 10) || 2026;

  const effectiveSupplemental: SupplementalEngineInputs = {
    liquidSavings:
      supplemental.liquidSavings.status !== "not_provided"
        ? supplemental.liquidSavings
        : useSyntheticFallback
          ? { value: fallbackLiquidCash, status: "known" }
          : { value: null, status: "not_provided" },
    illiquidPropertyAssets:
      supplemental.illiquidPropertyAssets.status !== "not_provided"
        ? supplemental.illiquidPropertyAssets
        : useSyntheticFallback
          ? { value: fallbackIlliquidProperty, status: "known" }
          : { value: null, status: "not_provided" },
    futureGoalsTarget:
      supplemental.futureGoalsTarget.status !== "not_provided"
        ? supplemental.futureGoalsTarget
        : useSyntheticFallback && fallbackPrimaryGoal
          ? { value: fallbackPrimaryGoal.targetAmountInr, status: "known" }
          : { value: null, status: "not_provided" },
    annualPremiumBudget:
      supplemental.annualPremiumBudget.status !== "not_provided"
        ? supplemental.annualPremiumBudget
        : useSyntheticFallback
          ? { value: fallback.annualPremiumBudgetInr, status: "known" }
          : { value: null, status: "not_provided" },
    individualCoverBreakdown: supplemental.individualCoverBreakdown,
    employerGroupCoverBreakdown: supplemental.employerGroupCoverBreakdown,
  };

  // Preserve all 26 F4 onboarding fields cleanly with status and source origin
  const dateOfBirth = mapTypedOnboardingField<string>(
    r.personal.dateOfBirth,
    fallback.dateOfBirth,
    useSyntheticFallback,
  );
  const ageYears = mapTypedOnboardingField<number>(
    r.personal.ageYears,
    fallback.ageYears,
    useSyntheticFallback,
    0,
  );
  const cityAndLocation = mapTypedOnboardingField<string>(
    r.personal.cityAndLocation,
    useSyntheticFallback ? params.accountProfile.cityAndLocation : undefined,
    useSyntheticFallback,
  );
  const occupation = mapTypedOnboardingField<string>(
    r.personal.occupation,
    fallback.occupation,
    useSyntheticFallback,
  );
  const employmentType = mapTypedOnboardingField<EmploymentType>(
    r.personal.employmentType,
    fallback.employmentStatus,
    useSyntheticFallback,
  );
  const incomeSource = mapTypedOnboardingField<string>(
    r.personal.incomeSource,
    useSyntheticFallback ? "Salaried software engineering (Synthetic)" : undefined,
    useSyntheticFallback,
  );

  const maritalStatus = mapTypedOnboardingField<MaritalStatus>(
    r.family.maritalStatus,
    useSyntheticFallback ? "married" : undefined,
    useSyntheticFallback,
  );
  const dependentCount = mapTypedOnboardingField<number>(
    r.family.dependentCount,
    fallback.dependents.length,
    useSyntheticFallback,
    0,
  );
  const dependentRelationships = mapTypedOnboardingField<string>(
    r.family.dependentRelationships,
    useSyntheticFallback
      ? fallback.dependents.map((d) => d.relationship).join(", ")
      : undefined,
    useSyntheticFallback,
  );
  const dependentAgeSummary = mapTypedOnboardingField<string>(
    r.family.dependentAgeSummary,
    useSyntheticFallback
      ? fallback.dependents.map((d) => `${d.relationship} (${d.ageYears} yrs)`).join(", ")
      : undefined,
    useSyntheticFallback,
  );
  const financiallySupportsDependents = mapTypedOnboardingField<boolean>(
    r.family.financiallySupportsDependents,
    fallback.dependents.some((d) => d.financiallyDependent),
    useSyntheticFallback,
  );
  const financialSupportLevel = mapTypedOnboardingField<SupportLevel>(
    r.family.financialSupportLevel,
    useSyntheticFallback ? "primary" : undefined,
    useSyntheticFallback,
  );

  const monthlyIncomeInr = mapTypedOnboardingField<number>(
    r.responsibilities.approximateMonthlyIncomeInr,
    fallback.monthlyIncomeInr,
    useSyntheticFallback,
    0,
  );
  const incomeFrequency = mapTypedOnboardingField<IncomeFrequency>(
    r.responsibilities.incomeFrequency,
    useSyntheticFallback ? "monthly" : undefined,
    useSyntheticFallback,
  );
  const monthlyHouseholdExpensesInr = mapTypedOnboardingField<number>(
    r.responsibilities.approximateMonthlyExpensesInr,
    fallback.monthlyHouseholdExpensesInr,
    useSyntheticFallback,
    0,
  );
  const hasExistingLoans = mapTypedOnboardingField<boolean>(
    r.responsibilities.hasExistingLoans,
    fallback.liabilities.length > 0,
    useSyntheticFallback,
  );
  const loanType = mapTypedOnboardingField<string>(
    r.responsibilities.loanType,
    fallbackPrimaryLoan?.category.replace(/_/g, " "),
    useSyntheticFallback,
  );
  const outstandingLoanBalanceInr = mapTypedOnboardingField<number>(
    r.responsibilities.outstandingLoanBalanceInr,
    fallbackPrimaryLoan?.outstandingInr,
    useSyntheticFallback,
    0,
  );
  const monthlyEmiInr = mapTypedOnboardingField<number>(
    r.responsibilities.monthlyEmiInr,
    fallbackPrimaryLoan?.monthlyEmiInr,
    useSyntheticFallback,
    0,
  );
  const futureResponsibilitiesSummary = mapTypedOnboardingField<string>(
    r.responsibilities.futureResponsibilitiesSummary,
    fallbackPrimaryGoal?.title,
    useSyntheticFallback,
  );
  const futureGoalHorizonYears = mapTypedOnboardingField<number>(
    r.responsibilities.futureGoalHorizonYears,
    fallbackPrimaryGoal ? Math.max(1, fallbackPrimaryGoal.targetYear - fallbackRefYear) : undefined,
    useSyntheticFallback,
    0,
  );

  const hasIndividualLifeInsurance = mapTypedOnboardingField<boolean>(
    r.protection.hasIndividualLifeInsurance,
    fallback.existingCovers.some((c) => c.policyType === "term_life"),
    useSyntheticFallback,
  );
  const hasEmployerLifeInsurance = mapTypedOnboardingField<boolean>(
    r.protection.hasEmployerLifeInsurance,
    fallback.existingCovers.some((c) => c.policyType === "group_term"),
    useSyntheticFallback,
  );
  const existingCombinedCoverInr = mapTypedOnboardingField<number>(
    r.protection.approximateCoverageAmountInr,
    fallbackCombinedCover,
    useSyntheticFallback,
    0,
  );
  const policyStatus = mapTypedOnboardingField<string>(
    r.protection.policyStatus,
    useSyntheticFallback ? "Employer group policy active (~1 yr annual renewal)" : undefined,
    useSyntheticFallback,
  );

  const unknownFields: string[] = [];
  const zeroFields: string[] = [];
  const missingOrIncompleteFields: string[] = [];

  const trackField = (label: string, status: EngineFieldStatus) => {
    if (status === "unknown") unknownFields.push(label);
    else if (status === "zero") zeroFields.push(label);
    else if (status === "not_provided") missingOrIncompleteFields.push(label);
  };

  trackField("Date of birth", dateOfBirth.status);
  trackField("Age (years)", ageYears.status);
  trackField("Monthly income", monthlyIncomeInr.status);
  trackField("Income frequency", incomeFrequency.status);
  trackField("Monthly household expenses", monthlyHouseholdExpensesInr.status);
  trackField("Loan type", loanType.status);
  trackField("Outstanding loan balance", outstandingLoanBalanceInr.status);
  trackField("Monthly EMI", monthlyEmiInr.status);
  trackField("Future goal horizon", futureGoalHorizonYears.status);
  trackField("Existing life cover amount", existingCombinedCoverInr.status);
  trackField("Liquid savings offset", effectiveSupplemental.liquidSavings.status);
  trackField("Numeric future goal target", effectiveSupplemental.futureGoalsTarget.status);
  trackField("Annual premium budget", effectiveSupplemental.annualPremiumBudget.status);

  if (useSyntheticFallback) {
    for (const missing of fallback.missingFields) {
      if (!missingOrIncompleteFields.includes(missing)) {
        missingOrIncompleteFields.push(missing);
      }
    }
  }

  const limitations: string[] = [
    "Existing F4 onboarding and F2-C account preferences are reused automatically without asking redundant questions.",
    "Non-liquid real estate / property values remain strictly excluded from liquid cover offsets.",
    "Unknown amounts stay flagged Unknown (Not Zero) and are never silently converted to ₹0.",
  ];
  if (useSyntheticFallback) {
    limitations.unshift(
      "Using Synthetic Baseline Fixture (Aarav Sharma · syn-profile-001) because no session onboarding entries exist yet.",
    );
  } else if (isLiveMode && !hasSessionOnboarding) {
    limitations.unshift(
      "No customer onboarding details are saved yet. Complete Guided Onboarding so calculations reflect your actual age, income, expenses, and liabilities.",
    );
  } else if (displayName === null) {
    limitations.unshift(
      "Partial in-session onboarding detected without a customer name; synthetic fallback name is suppressed.",
    );
  }

  return {
    sourceOrigin: hasSessionOnboarding
      ? "session_onboarding"
      : isLiveMode
        ? "live_empty_profile"
        : "synthetic_baseline_fixture",
    sourceLabel: hasSessionOnboarding
      ? "Confirmed / In-Session Onboarding"
      : isLiveMode
        ? "Onboarding Needed (No Profile Yet)"
        : "Synthetic Baseline Fixture",
    onboardingAddressedCount: addressedCount,
    onboardingTotalCount: totalFields,
    customerConfirmedOnboarding: r.confirmation.customerConfirmed,
    consentGuard,
    displayName,
    displayNameOrigin,
    reusedFromF4AndF2C: {
      dateOfBirth,
      ageYears,
      cityAndLocation,
      occupation,
      employmentType,
      incomeSource,
      maritalStatus,
      dependentCount,
      dependentRelationships,
      dependentAgeSummary,
      financiallySupportsDependents,
      financialSupportLevel,
      monthlyIncomeInr,
      incomeFrequency,
      monthlyHouseholdExpensesInr,
      hasExistingLoans,
      loanType,
      outstandingLoanBalanceInr,
      monthlyEmiInr,
      futureResponsibilitiesSummary,
      futureGoalHorizonYears,
      hasIndividualLifeInsurance,
      hasEmployerLifeInsurance,
      existingCombinedCoverInr,
      policyStatus,
      retirementAge: params.accountProfile.retirementAge,
      preferredPolicyDurationYears: params.accountProfile.preferredPolicyDurationYears,
    },
    supplemental: effectiveSupplemental,
    illiquidPropertyContextInr:
      effectiveSupplemental.illiquidPropertyAssets.status === "known"
        ? effectiveSupplemental.illiquidPropertyAssets.value
        : effectiveSupplemental.illiquidPropertyAssets.status === "zero"
          ? 0
          : null,
    unknownFields,
    zeroFields,
    missingOrIncompleteFields,
    limitations,
  };
}
