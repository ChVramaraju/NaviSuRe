export type OnboardingEntryMode = "welcome" | "manual" | "conversational" | "review";

export type OnboardingCategoryKey =
  | "personal"
  | "family"
  | "responsibilities"
  | "protection";

/**
 * Mandatory data representation states (Stage F4 Spec Section 4):
 * `unknown` MUST never be converted to `zero` (0).
 */
export type OnboardingFieldStatus =
  | "known"
  | "zero"
  | "unknown"
  | "not_provided"
  | "not_applicable"
  | "awaiting_clarification";

export type FieldSourceKind = "manual" | "ai_extracted" | "none";

export interface OnboardingField<T> {
  value: T | null;
  status: OnboardingFieldStatus;
  source: FieldSourceKind;
  sourceUtterance?: string;
  confidence?: "high" | "medium" | "needs_clarification";
  validationStatus: "unvalidated" | "valid" | "needs_review";
  manuallyConfirmed: boolean;
  updatedAt: string | null;
}

export type EmploymentType =
  | "salaried"
  | "self_employed"
  | "business"
  | "homemaker"
  | "retired"
  | "other";

export type IncomeFrequency = "monthly" | "annual" | "irregular";
export type MaritalStatus = "single" | "married" | "widowed" | "separated" | "prefer_not_to_say";
export type SupportLevel = "primary" | "partial" | "none";

export interface SharedOnboardingRecord {
  personal: {
    fullName: OnboardingField<string>;
    dateOfBirth: OnboardingField<string>;
    ageYears: OnboardingField<number>;
    cityAndLocation: OnboardingField<string>;
    occupation: OnboardingField<string>;
    employmentType: OnboardingField<EmploymentType>;
    incomeSource: OnboardingField<string>;
  };
  family: {
    maritalStatus: OnboardingField<MaritalStatus>;
    dependentCount: OnboardingField<number>;
    dependentRelationships: OnboardingField<string>;
    dependentAgeSummary: OnboardingField<string>;
    financiallySupportsDependents: OnboardingField<boolean>;
    financialSupportLevel: OnboardingField<SupportLevel>;
  };
  responsibilities: {
    approximateMonthlyIncomeInr: OnboardingField<number>;
    incomeFrequency: OnboardingField<IncomeFrequency>;
    approximateMonthlyExpensesInr: OnboardingField<number>;
    hasExistingLoans: OnboardingField<boolean>;
    loanType: OnboardingField<string>;
    outstandingLoanBalanceInr: OnboardingField<number>;
    monthlyEmiInr: OnboardingField<number>;
    futureResponsibilitiesSummary: OnboardingField<string>;
    futureGoalHorizonYears: OnboardingField<number>;
  };
  protection: {
    hasIndividualLifeInsurance: OnboardingField<boolean>;
    hasEmployerLifeInsurance: OnboardingField<boolean>;
    approximateCoverageAmountInr: OnboardingField<number>;
    policyStatus: OnboardingField<string>;
  };
  confirmation: {
    customerConfirmed: boolean;
    confirmedAt: string | null;
    persistenceStatus: "not_saved" | "local_preview_only" | "saved_live" | "failed";
  };
}

export interface ConversationMessage {
  id: string;
  speaker: "assistant" | "customer" | "system";
  inputChannel?: "text" | "voice";
  text: string;
  targetCategory?: OnboardingCategoryKey;
  createdAt: string;
}

export interface ExtractionProvenanceRecord {
  id: string;
  category: OnboardingCategoryKey;
  fieldPath: string;
  extractedValueDisplay: string;
  status: OnboardingFieldStatus;
  sourceResponse: string;
  confidence: "high" | "medium" | "needs_clarification";
  validationStatus: "valid" | "needs_review";
  confirmationStatus: "awaiting_customer" | "confirmed" | "corrected_manually";
  createdAt: string;
}

export interface OnboardingBackendReadiness {
  aiGatewayConfigured: boolean;
  langGraphSupervisorConfigured: boolean;
  cloudVoiceSttTtsConfigured: boolean;
  livePersistenceConfigured: boolean;
  summary: string;
}

export function getOnboardingBackendReadiness(): OnboardingBackendReadiness {
  // Repository audit confirmed apps/api, agents/, and apps/voice-service currently contain README architecture stubs only.
  return {
    aiGatewayConfigured: false,
    langGraphSupervisorConfigured: false,
    cloudVoiceSttTtsConfigured: false,
    livePersistenceConfigured: false,
    summary:
      "Local Preview Foundation active (NEXT_PUBLIC_SERVICE_MODE=mock): Gemini Supervisor, LangGraph agents, cloud voice gateway, and PostgreSQL persistence await Stage 2–7 backend wiring.",
  };
}

export function createEmptyField<T>(
  initialStatus: OnboardingFieldStatus = "not_provided",
): OnboardingField<T> {
  return {
    value: null,
    status: initialStatus,
    source: "none",
    validationStatus: "unvalidated",
    manuallyConfirmed: false,
    updatedAt: null,
  };
}

export function createInitialOnboardingRecord(): SharedOnboardingRecord {
  return {
    personal: {
      fullName: createEmptyField<string>(),
      dateOfBirth: createEmptyField<string>(),
      ageYears: createEmptyField<number>(),
      cityAndLocation: createEmptyField<string>(),
      occupation: createEmptyField<string>(),
      employmentType: createEmptyField<EmploymentType>(),
      incomeSource: createEmptyField<string>(),
    },
    family: {
      maritalStatus: createEmptyField<MaritalStatus>(),
      dependentCount: createEmptyField<number>(),
      dependentRelationships: createEmptyField<string>(),
      dependentAgeSummary: createEmptyField<string>(),
      financiallySupportsDependents: createEmptyField<boolean>(),
      financialSupportLevel: createEmptyField<SupportLevel>(),
    },
    responsibilities: {
      approximateMonthlyIncomeInr: createEmptyField<number>(),
      incomeFrequency: createEmptyField<IncomeFrequency>(),
      approximateMonthlyExpensesInr: createEmptyField<number>(),
      hasExistingLoans: createEmptyField<boolean>(),
      loanType: createEmptyField<string>(),
      outstandingLoanBalanceInr: createEmptyField<number>(),
      monthlyEmiInr: createEmptyField<number>(),
      futureResponsibilitiesSummary: createEmptyField<string>(),
      futureGoalHorizonYears: createEmptyField<number>(),
    },
    protection: {
      hasIndividualLifeInsurance: createEmptyField<boolean>(),
      hasEmployerLifeInsurance: createEmptyField<boolean>(),
      approximateCoverageAmountInr: createEmptyField<number>(),
      policyStatus: createEmptyField<string>(),
    },
    confirmation: {
      customerConfirmed: false,
      confirmedAt: null,
      persistenceStatus: "not_saved",
    },
  };
}

export const ONBOARDING_CATEGORIES: Array<{
  key: OnboardingCategoryKey;
  code: "A" | "B" | "C" | "D";
  title: string;
  shortTitle: string;
  description: string;
  gateLabel: string;
  plannedFields: string[];
}> = [
  {
    key: "personal",
    code: "A",
    title: "Personal Profile",
    shortTitle: "Personal",
    description:
      "Full name, date of birth or age, city, occupation, employment type, and income source.",
    gateLabel: "Structured collection activates in F4-B",
    plannedFields: [
      "Full name",
      "Date of birth & derived age",
      "City & location",
      "Occupation & employment type",
      "Income source",
    ],
  },
  {
    key: "family",
    code: "B",
    title: "Family & Dependents",
    shortTitle: "Family",
    description:
      "Marital status, dependent count, relationships, approximate ages, and support level — without unnecessary dependent identities.",
    gateLabel: "Structured collection activates in F4-B",
    plannedFields: [
      "Marital status",
      "Number of dependents",
      "Relationships & approximate age ranges",
      "Financial support (primary vs. partial)",
    ],
  },
  {
    key: "responsibilities",
    code: "C",
    title: "Financial Responsibilities",
    shortTitle: "Responsibilities",
    description:
      "Monthly income in INR, household expenses, existing loans, outstanding balances, EMIs, and future goal horizons.",
    gateLabel: "Structured collection activates in F4-C",
    plannedFields: [
      "Monthly income & frequency (INR)",
      "Monthly household expenses (INR)",
      "Loans, outstanding balances & EMIs",
      "Future responsibilities & goal horizons",
    ],
  },
  {
    key: "protection",
    code: "D",
    title: "Existing Life Protection",
    shortTitle: "Protection",
    description:
      "Individual or employer life cover, approximate cover amount, policy status, and honest Unknown vs. Zero distinction.",
    gateLabel: "Structured collection activates in F4-C",
    plannedFields: [
      "Individual life insurance held",
      "Employer-provided life cover",
      "Approximate coverage amount (INR)",
      "Policy status or Unknown disclosure",
    ],
  },
];

export function getCategoryMeta(key: OnboardingCategoryKey) {
  switch (key) {
    case "personal":
      return ONBOARDING_CATEGORIES[0]!;
    case "family":
      return ONBOARDING_CATEGORIES[1]!;
    case "responsibilities":
      return ONBOARDING_CATEGORIES[2]!;
    case "protection":
      return ONBOARDING_CATEGORIES[3]!;
  }
}

export const FIELD_STATUS_LABEL: Record<OnboardingFieldStatus, string> = {
  known: "Known Value",
  zero: "Explicitly Zero (₹0)",
  unknown: "Unknown (Not Zero)",
  not_provided: "Not Provided",
  not_applicable: "Not Applicable",
  awaiting_clarification: "Awaiting Clarification",
};

export function formatInrAmount(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function formatFieldDisplay<T>(
  field: OnboardingField<T>,
  kind: "text" | "inr" | "boolean" | "count" | "years" = "text",
): string {
  if (field.status === "zero") {
    return kind === "inr" ? "₹0 (explicitly zero)" : "0 (explicitly zero)";
  }
  if (field.status === "unknown") {
    return "Unknown (customer does not currently know — never treated as ₹0)";
  }
  if (field.status === "not_applicable") {
    return "Not applicable";
  }
  if (field.status === "awaiting_clarification") {
    return "Awaiting clarification";
  }
  if (field.status === "not_provided" || field.value === null) {
    return "Not provided yet";
  }
  if (kind === "inr" && typeof field.value === "number") {
    return formatInrAmount(field.value);
  }
  if (kind === "boolean" && typeof field.value === "boolean") {
    return field.value ? "Yes" : "No";
  }
  if (kind === "years" && typeof field.value === "number") {
    return `${field.value} years`;
  }
  return String(field.value);
}

export function countSharedFieldPopulation(record: SharedOnboardingRecord): {
  addressedCount: number;
  totalFields: number;
} {
  const allFields: Array<OnboardingField<unknown>> = [
    ...Object.values(record.personal),
    ...Object.values(record.family),
    ...Object.values(record.responsibilities),
    ...Object.values(record.protection),
  ];

  const addressedCount = allFields.filter((f) => f.status !== "not_provided").length;
  return { addressedCount, totalFields: allFields.length };
}
