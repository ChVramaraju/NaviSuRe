import { z } from "zod";
import type { PendingExtractionCandidate } from "../ai/mockExtractionAdapter";
import {
  countSharedFieldPopulation,
  type OnboardingCategoryKey,
  type OnboardingField,
  type SharedOnboardingRecord,
} from "./onboardingState";

export const onboardingConfirmationSchema = z.object({
  customerAttested: z.literal(true, {
    error: "Please confirm that you have reviewed these details before saving.",
  }),
});

export interface NotProvidedDisclosure {
  categoryKey: OnboardingCategoryKey;
  categoryCode: "A" | "B" | "C" | "D";
  label: string;
}

export interface CategoryReadinessSummary {
  key: OnboardingCategoryKey;
  code: "A" | "B" | "C" | "D";
  title: string;
  addressed: number;
  total: number;
}

export interface OnboardingReadinessReport {
  addressedCount: number;
  totalFields: number;
  pendingCount: number;
  firstPendingCategory: OnboardingCategoryKey | null;
  minimumCoreMet: boolean;
  canConfirm: boolean;
  blockingReasons: string[];
  categorySummary: CategoryReadinessSummary[];
  notProvidedFields: NotProvidedDisclosure[];
  unknownFieldsCount: number;
  zeroFieldsCount: number;
}

const SECTION_FIELD_CATALOG: Array<{
  key: OnboardingCategoryKey;
  code: "A" | "B" | "C" | "D";
  title: string;
  entries: (
    record: SharedOnboardingRecord,
  ) => Array<{ label: string; field: OnboardingField<unknown> }>;
}> = [
  {
    key: "personal",
    code: "A",
    title: "Personal Profile",
    entries: (r) => [
      { label: "Full name", field: r.personal.fullName },
      { label: "Date of birth", field: r.personal.dateOfBirth },
      { label: "Age", field: r.personal.ageYears },
      { label: "City & location", field: r.personal.cityAndLocation },
      { label: "Occupation", field: r.personal.occupation },
      { label: "Employment type", field: r.personal.employmentType },
      { label: "Income source", field: r.personal.incomeSource },
    ],
  },
  {
    key: "family",
    code: "B",
    title: "Family & Dependents",
    entries: (r) => [
      { label: "Marital status", field: r.family.maritalStatus },
      { label: "Number of dependents", field: r.family.dependentCount },
      { label: "Relationships", field: r.family.dependentRelationships },
      { label: "Approximate age summary", field: r.family.dependentAgeSummary },
      { label: "Financially supports dependents", field: r.family.financiallySupportsDependents },
      { label: "Financial support level", field: r.family.financialSupportLevel },
    ],
  },
  {
    key: "responsibilities",
    code: "C",
    title: "Financial Responsibilities",
    entries: (r) => [
      {
        label: "Approximate monthly income",
        field: r.responsibilities.approximateMonthlyIncomeInr,
      },
      { label: "Income frequency", field: r.responsibilities.incomeFrequency },
      {
        label: "Approximate monthly household expenses",
        field: r.responsibilities.approximateMonthlyExpensesInr,
      },
      { label: "Existing loans", field: r.responsibilities.hasExistingLoans },
      { label: "Loan type", field: r.responsibilities.loanType },
      { label: "Outstanding loan balance", field: r.responsibilities.outstandingLoanBalanceInr },
      { label: "Monthly EMI", field: r.responsibilities.monthlyEmiInr },
      {
        label: "Future financial responsibilities & goals",
        field: r.responsibilities.futureResponsibilitiesSummary,
      },
      { label: "Future goal time horizon", field: r.responsibilities.futureGoalHorizonYears },
    ],
  },
  {
    key: "protection",
    code: "D",
    title: "Existing Life Insurance Protection",
    entries: (r) => [
      {
        label: "Individual life insurance held",
        field: r.protection.hasIndividualLifeInsurance,
      },
      {
        label: "Employer-provided life insurance",
        field: r.protection.hasEmployerLifeInsurance,
      },
      {
        label: "Approximate coverage amount",
        field: r.protection.approximateCoverageAmountInr,
      },
      { label: "Policy status", field: r.protection.policyStatus },
    ],
  },
];

/**
 * Evaluates whether the shared onboarding record satisfies minimum core readiness (Q1)
 * and has zero unresolved AI extractions (Q2), while disclosing all Not Provided,
 * Unknown, and Explicitly Zero entries transparently.
 */
export function evaluateOnboardingSubmissionReadiness(
  record: SharedOnboardingRecord,
  pendingExtractions: PendingExtractionCandidate[],
): OnboardingReadinessReport {
  const { addressedCount, totalFields } = countSharedFieldPopulation(record);
  const notProvidedFields: NotProvidedDisclosure[] = [];
  const categorySummary: CategoryReadinessSummary[] = [];

  let unknownFieldsCount = 0;
  let zeroFieldsCount = 0;

  for (const section of SECTION_FIELD_CATALOG) {
    const items = section.entries(record);
    let addressedInSection = 0;

    for (const item of items) {
      if (item.field.status === "not_provided") {
        notProvidedFields.push({
          categoryKey: section.key,
          categoryCode: section.code,
          label: item.label,
        });
      } else {
        addressedInSection += 1;
        if (item.field.status === "unknown") unknownFieldsCount += 1;
        if (item.field.status === "zero") zeroFieldsCount += 1;
      }
    }

    categorySummary.push({
      key: section.key,
      code: section.code,
      title: section.title,
      addressed: addressedInSection,
      total: items.length,
    });
  }

  const personalAddressed = categorySummary[0]?.addressed ?? 0;
  const responsibilitiesAddressed = categorySummary[2]?.addressed ?? 0;
  const protectionAddressed = categorySummary[3]?.addressed ?? 0;

  const minimumCoreMet =
    addressedCount >= 4 &&
    (personalAddressed >= 1 || responsibilitiesAddressed >= 1 || protectionAddressed >= 1);

  const blockingReasons: string[] = [];

  if (!minimumCoreMet) {
    blockingReasons.push(
      "Add minimum core profile details (at least 4 captured fields across your profile or financial context) before confirming.",
    );
  }

  if (pendingExtractions.length > 0) {
    blockingReasons.push(
      `Resolve ${pendingExtractions.length} pending AI ${
        pendingExtractions.length === 1 ? "suggestion" : "suggestions"
      } in Talk to NaviSuRe before confirming.`,
    );
  }

  return {
    addressedCount,
    totalFields,
    pendingCount: pendingExtractions.length,
    firstPendingCategory: pendingExtractions[0]?.category ?? null,
    minimumCoreMet,
    canConfirm: blockingReasons.length === 0,
    blockingReasons,
    categorySummary,
    notProvidedFields,
    unknownFieldsCount,
    zeroFieldsCount,
  };
}
