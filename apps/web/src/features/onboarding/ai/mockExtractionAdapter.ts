import {
  formatInrAmount,
  type EmploymentType,
  type IncomeFrequency,
  type MaritalStatus,
  type OnboardingCategoryKey,
  type OnboardingFieldStatus,
  type SharedOnboardingRecord,
  type SupportLevel,
} from "../model/onboardingState";
import { computeAgeFromDob } from "../model/onboardingF4BSchemas";

export interface PendingExtractionCandidate {
  id: string;
  category: OnboardingCategoryKey;
  fieldKey: string;
  fieldLabel: string;
  value: string | number | boolean | null;
  status: OnboardingFieldStatus;
  extractedDisplay: string;
  sourceUtterance: string;
  confidence: "high" | "medium" | "needs_clarification";
  conflictsWithManual: boolean;
  existingManualDisplay?: string;
}

const KNOWN_INDIAN_CITIES = [
  "Bengaluru",
  "Bangalore",
  "Mumbai",
  "Hyderabad",
  "Chennai",
  "Pune",
  "Delhi",
  "New Delhi",
  "Kolkata",
  "Ahmedabad",
  "Jaipur",
  "Kochi",
  "Lucknow",
  "Chandigarh",
  "Surat",
  "Indore",
  "Nagpur",
  "Coimbatore",
  "Visakhapatnam",
  "Thiruvananthapuram",
];

function extractFullName(text: string): string | null {
  const match =
    text.match(
      /\b(?:my name is|i am|i'm|this is)\s+([a-z]+(?:\s+(?!in\b|from\b|at\b|and\b|with\b|born\b|who\b|living\b|based\b)[a-z]+){0,2})/i,
    ) ?? null;
  if (!match?.[1]) return null;
  const candidate = match[1].trim();
  const stopWords = new Set([
    "married",
    "single",
    "widowed",
    "salaried",
    "self",
    "working",
    "from",
    "born",
    "years",
  ]);
  const firstWord = candidate.split(/\s+/)[0]?.toLowerCase() ?? "";
  if (stopWords.has(firstWord) || candidate.length < 2) return null;
  return candidate
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function extractDobAndAge(text: string): {
  dob: string | null;
  age: number | null;
  dobUnknown: boolean;
} {
  if (/\b(?:don't know|do not know|unsure|not sure).*(?:birth|dob|age)\b/i.test(text)) {
    return { dob: null, age: null, dobUnknown: true };
  }
  const isoMatch = text.match(/\b(19\d{2}|200\d)-(\d{2})-(\d{2})\b/);
  if (isoMatch?.[0]) {
    const derived = computeAgeFromDob(isoMatch[0]);
    if (derived !== null && derived >= 18 && derived <= 85) {
      return { dob: isoMatch[0], age: derived, dobUnknown: false };
    }
  }
  const ageMatch = text.match(/\b(\d{2})\s*(?:years old|yrs old|yo)\b/i);
  if (ageMatch?.[1]) {
    const parsedAge = Number(ageMatch[1]);
    if (parsedAge >= 18 && parsedAge <= 85) {
      return { dob: null, age: parsedAge, dobUnknown: false };
    }
  }
  return { dob: null, age: null, dobUnknown: false };
}

function extractCity(text: string): string | null {
  for (const city of KNOWN_INDIAN_CITIES) {
    if (new RegExp(`\\b${city}\\b`, "i").test(text)) {
      return city === "Bangalore" ? "Bengaluru" : city;
    }
  }
  const liveMatch = text.match(/\b(?:live in|from|based in|stay in)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
  return liveMatch?.[1]?.trim() ?? null;
}

function extractEmploymentAndOccupation(text: string): {
  employmentType: EmploymentType | null;
  occupation: string | null;
  incomeSource: string | null;
} {
  const lower = text.toLowerCase();
  let employmentType: EmploymentType | null = null;
  let incomeSource: string | null = null;

  if (/\bsalaried\b|\bmonthly salary\b|\bemployee\b/.test(lower)) {
    employmentType = "salaried";
    incomeSource = "Monthly Salary";
  } else if (/\bself[- ]employed\b|\bfreelance|\bconsultant\b|\bdoctor\b|\badvocate\b/.test(lower)) {
    employmentType = "self_employed";
    incomeSource = "Professional Practice / Consulting";
  } else if (/\bbusiness owner\b|\bown business\b|\bshop owner\b|\bentrepreneur\b/.test(lower)) {
    employmentType = "business";
    incomeSource = "Business Income";
  } else if (/\bhomemaker\b|\bhousewife\b/.test(lower)) {
    employmentType = "homemaker";
  } else if (/\bretired\b|\bpension\b/.test(lower)) {
    employmentType = "retired";
    if (/\bpension\b/.test(lower)) incomeSource = "Pension / Retirement Corpus";
  }

  let occupation: string | null = null;
  const occMatch =
    text.match(/\b(?:work as(?: an?| the)?|occupation is|i am an?)\s+([a-zA-Z\s]{3,36}?)(?:[.,;]| in | and |$)/i) ??
    null;
  if (occMatch?.[1]) {
    const cleaned = occMatch[1]
      .replace(/\b(?:salaried|self-employed|married|single)\b/gi, "")
      .trim();
    if (cleaned.length >= 2) {
      occupation = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    }
  }

  return { employmentType, occupation, incomeSource };
}

function extractFamilyDetails(text: string) {
  const lower = text.toLowerCase();

  let maritalStatus: MaritalStatus | null = null;
  if (/\bmarried\b/.test(lower)) maritalStatus = "married";
  else if (/\bsingle\b|\bunmarried\b/.test(lower)) maritalStatus = "single";
  else if (/\bwidowed\b/.test(lower)) maritalStatus = "widowed";
  else if (/\bdivorced\b|\bseparated\b/.test(lower)) maritalStatus = "separated";

  let dependentCount: { status: OnboardingFieldStatus; value: number | null; display: string } | null =
    null;
  if (/\b(?:don't know|do not know|unsure|not sure).*(?:dependents|family)\b/.test(lower)) {
    dependentCount = { status: "unknown", value: null, display: "Unknown (Never ₹0)" };
  } else if (/\b(?:no dependents|zero dependents|0 dependents|nobody depends on me|no one depends on me)\b/.test(lower)) {
    dependentCount = { status: "zero", value: 0, display: "0 (Explicitly Zero)" };
  } else {
    const wordToNum: Record<string, number> = {
      one: 1,
      two: 2,
      three: 3,
      four: 4,
      five: 5,
      six: 6,
    };
    const countMatch = lower.match(/\b(\d+|one|two|three|four|five|six)\s+(?:dependents?|children|kids|people depend)/);
    if (countMatch?.[1]) {
      const n = Number(countMatch[1]) || wordToNum[countMatch[1]] || null;
      if (n !== null && n >= 1 && n <= 15) {
        dependentCount = { status: "known", value: n, display: `${n}` };
      }
    }
  }

  const relationships: string[] = [];
  if (/\bspouse\b|\bwife\b|\bhusband\b/.test(lower)) relationships.push("Spouse");
  if (/\bchildren\b|\bchild\b|\bdaughter\b|\bson\b|\bkids?\b/.test(lower)) relationships.push("Child(ren)");
  if (/\bparents?\b|\bmother\b|\bfather\b|\bmom\b|\bdad\b/.test(lower)) relationships.push("Parents");
  if (/\bsiblings?\b|\bbrother\b|\bsister\b/.test(lower)) relationships.push("Sibling(s)");

  let financiallySupports: boolean | null = null;
  let supportLevel: SupportLevel | null = null;

  if (
    /\bdepend on me\b|\bi support\b|\bfinancially support\b|\bprimary earner\b|\bprimary support\b|\bsole earner\b/.test(
      lower,
    )
  ) {
    financiallySupports = true;
    if (/\bpartial\b|\bshared\b|\bhalf\b|\bhelp with\b/.test(lower)) {
      supportLevel = "partial";
    } else if (/\bprimary\b|\bsole\b|\bfull\b|\bdepend on me\b/.test(lower)) {
      supportLevel = "primary";
    }
  } else if (dependentCount?.status === "zero") {
    financiallySupports = false;
  }

  const ageMatches = [...text.matchAll(/(?:spouse|wife|husband|child|daughter|son|parent|mother|father)[^.\d]{0,16}(\d{1,2})/gi)];
  const ageSummary =
    ageMatches.length > 0
      ? ageMatches.map((m) => `${m[0].trim()}`).join(", ")
      : /\b(?:don't know|unsure).*(?:ages?)\b/.test(lower)
        ? "UNKNOWN_MARKER"
        : null;

  return {
    maritalStatus,
    dependentCount,
    relationshipsSummary: relationships.length > 0 ? relationships.join(", ") : null,
    ageSummary,
    financiallySupports,
    supportLevel,
  };
}

const INDIAN_WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  twentyfive: 25,
  thirty: 30,
  thirtyfive: 35,
  forty: 40,
  fortyfive: 45,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  seventyfive: 75,
  eighty: 80,
  ninety: 90,
};

function parseIndianPhraseAmount(snippet: string): number | null {
  const normalized = snippet
    .toLowerCase()
    .replace(/₹|rs\.?|inr/g, "")
    .replace(/\b(twenty|thirty|forty|seventy|sixty|eighty|ninety)[- ](five)\b/g, "$1$2")
    .trim();

  const unitMatch = normalized.match(
    /(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|twentyfive|thirty|thirtyfive|forty|fortyfive|fifty|sixty|seventy|seventyfive|eighty|ninety)\s*(crores?|crs?|lakhs?|lacs?|thousands?|k)\b/i,
  );
  if (unitMatch?.[1] && unitMatch[2]) {
    const rawNum = unitMatch[1];
    const base = Number(rawNum) || INDIAN_WORD_NUMBERS[rawNum] || 0;
    const unit = unitMatch[2].toLowerCase();
    if (unit.startsWith("crore") || unit.startsWith("cr")) return Math.round(base * 10_000_000);
    if (unit.startsWith("lakh") || unit.startsWith("lac")) return Math.round(base * 100_000);
    if (unit.startsWith("thousand") || unit === "k") return Math.round(base * 1_000);
  }

  const digitMatch = normalized.match(/\b(\d{1,3}(?:,\d{2,3})+|\d{4,9})\b/);
  if (digitMatch?.[1]) {
    const val = Number(digitMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val > 0) return Math.round(val);
  }

  return null;
}

function makeCandidate(
  record: SharedOnboardingRecord,
  params: {
    category: OnboardingCategoryKey;
    fieldKey: string;
    fieldLabel: string;
    value: string | number | boolean | null;
    status: OnboardingFieldStatus;
    extractedDisplay: string;
    sourceUtterance: string;
    confidence: "high" | "medium" | "needs_clarification";
  },
): PendingExtractionCandidate {
  const existing = (record[params.category] as Record<string, { manuallyConfirmed: boolean; value: unknown; status: OnboardingFieldStatus }>)[
    params.fieldKey
  ];
  const conflictsWithManual = Boolean(existing?.manuallyConfirmed);
  return {
    id: `cand-${params.category}-${params.fieldKey}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...params,
    conflictsWithManual,
    existingManualDisplay: conflictsWithManual
      ? existing?.status === "unknown"
        ? "Unknown"
        : existing?.status === "zero"
          ? "0"
          : String(existing?.value ?? "Saved answer")
      : undefined,
  };
}

/**
 * Isolated Mock Extraction Adapter (Stage F4-B):
 * Parses customer phrasing into typed pending candidates that MUST be confirmed
 * by the customer before entering SharedOnboardingRecord. Never claims Gemini / LangGraph execution.
 */
export function extractF4BCandidates(
  utterance: string,
  record: SharedOnboardingRecord,
): PendingExtractionCandidate[] {
  const text = utterance.trim();
  if (!text) return [];

  const candidates: PendingExtractionCandidate[] = [];

  const fullName = extractFullName(text);
  if (fullName) {
    candidates.push(
      makeCandidate(record, {
        category: "personal",
        fieldKey: "fullName",
        fieldLabel: "Full name",
        value: fullName,
        status: "known",
        extractedDisplay: fullName,
        sourceUtterance: text,
        confidence: "high",
      }),
    );
  }

  const dobAge = extractDobAndAge(text);
  if (dobAge.dobUnknown) {
    candidates.push(
      makeCandidate(record, {
        category: "personal",
        fieldKey: "dateOfBirth",
        fieldLabel: "Date of birth",
        value: null,
        status: "unknown",
        extractedDisplay: "Unknown (needs review)",
        sourceUtterance: text,
        confidence: "medium",
      }),
    );
  } else {
    if (dobAge.dob) {
      candidates.push(
        makeCandidate(record, {
          category: "personal",
          fieldKey: "dateOfBirth",
          fieldLabel: "Date of birth",
          value: dobAge.dob,
          status: "known",
          extractedDisplay: dobAge.dob,
          sourceUtterance: text,
          confidence: "high",
        }),
      );
    }
    if (dobAge.age !== null) {
      candidates.push(
        makeCandidate(record, {
          category: "personal",
          fieldKey: "ageYears",
          fieldLabel: "Age",
          value: dobAge.age,
          status: "known",
          extractedDisplay: `${dobAge.age} years`,
          sourceUtterance: text,
          confidence: dobAge.dob ? "high" : "medium",
        }),
      );
    }
  }

  const city = extractCity(text);
  if (city) {
    candidates.push(
      makeCandidate(record, {
        category: "personal",
        fieldKey: "cityAndLocation",
        fieldLabel: "City & location",
        value: city,
        status: "known",
        extractedDisplay: city,
        sourceUtterance: text,
        confidence: "high",
      }),
    );
  }

  const occ = extractEmploymentAndOccupation(text);
  if (occ.occupation) {
    candidates.push(
      makeCandidate(record, {
        category: "personal",
        fieldKey: "occupation",
        fieldLabel: "Occupation",
        value: occ.occupation,
        status: "known",
        extractedDisplay: occ.occupation,
        sourceUtterance: text,
        confidence: "medium",
      }),
    );
  }
  if (occ.employmentType) {
    candidates.push(
      makeCandidate(record, {
        category: "personal",
        fieldKey: "employmentType",
        fieldLabel: "Employment type",
        value: occ.employmentType,
        status: "known",
        extractedDisplay: occ.employmentType.replace("_", " "),
        sourceUtterance: text,
        confidence: "high",
      }),
    );
  }
  if (occ.incomeSource) {
    candidates.push(
      makeCandidate(record, {
        category: "personal",
        fieldKey: "incomeSource",
        fieldLabel: "Income source",
        value: occ.incomeSource,
        status: "known",
        extractedDisplay: occ.incomeSource,
        sourceUtterance: text,
        confidence: "medium",
      }),
    );
  }

  const fam = extractFamilyDetails(text);
  if (fam.maritalStatus) {
    candidates.push(
      makeCandidate(record, {
        category: "family",
        fieldKey: "maritalStatus",
        fieldLabel: "Marital status",
        value: fam.maritalStatus,
        status: "known",
        extractedDisplay: fam.maritalStatus.replace(/_/g, " "),
        sourceUtterance: text,
        confidence: "high",
      }),
    );
  }
  if (fam.dependentCount) {
    candidates.push(
      makeCandidate(record, {
        category: "family",
        fieldKey: "dependentCount",
        fieldLabel: "Number of dependents",
        value: fam.dependentCount.value,
        status: fam.dependentCount.status,
        extractedDisplay: fam.dependentCount.display,
        sourceUtterance: text,
        confidence: "high",
      }),
    );
  }
  if (fam.relationshipsSummary) {
    candidates.push(
      makeCandidate(record, {
        category: "family",
        fieldKey: "dependentRelationships",
        fieldLabel: "Dependent relationships",
        value: fam.relationshipsSummary,
        status: "known",
        extractedDisplay: fam.relationshipsSummary,
        sourceUtterance: text,
        confidence: "high",
      }),
    );
  }
  if (fam.ageSummary === "UNKNOWN_MARKER") {
    candidates.push(
      makeCandidate(record, {
        category: "family",
        fieldKey: "dependentAgeSummary",
        fieldLabel: "Dependent approximate ages",
        value: null,
        status: "unknown",
        extractedDisplay: "Unknown",
        sourceUtterance: text,
        confidence: "medium",
      }),
    );
  } else if (fam.ageSummary) {
    candidates.push(
      makeCandidate(record, {
        category: "family",
        fieldKey: "dependentAgeSummary",
        fieldLabel: "Dependent approximate ages",
        value: fam.ageSummary,
        status: "known",
        extractedDisplay: fam.ageSummary,
        sourceUtterance: text,
        confidence: "medium",
      }),
    );
  }
  if (fam.financiallySupports !== null) {
    candidates.push(
      makeCandidate(record, {
        category: "family",
        fieldKey: "financiallySupportsDependents",
        fieldLabel: "Financially supports dependents",
        value: fam.financiallySupports,
        status: "known",
        extractedDisplay: fam.financiallySupports ? "Yes" : "No",
        sourceUtterance: text,
        confidence: "high",
      }),
    );
  }
  if (fam.supportLevel) {
    candidates.push(
      makeCandidate(record, {
        category: "family",
        fieldKey: "financialSupportLevel",
        fieldLabel: "Financial support level",
        value: fam.supportLevel,
        status: "known",
        extractedDisplay: fam.supportLevel,
        sourceUtterance: text,
        confidence: "medium",
      }),
    );
  }

  return candidates;
}

function addResponsibilitiesAndProtectionCandidates(
  text: string,
  record: SharedOnboardingRecord,
  candidates: PendingExtractionCandidate[],
) {
  const lower = text.toLowerCase();

  // Category C: Income & Frequency
  if (/\b(?:earn|income|salary|make)\b/.test(lower)) {
    const amt = parseIndianPhraseAmount(text.slice(Math.max(0, lower.search(/\b(?:earn|income|salary|make)\b/))));
    let freq: IncomeFrequency = "monthly";
    if (/\bannual|per year|yearly|p\.?a\.?\b/.test(lower)) freq = "annual";
    else if (/\birregular|seasonal|freelance\b/.test(lower)) freq = "irregular";

    if (amt !== null) {
      const monthlyValue = freq === "annual" ? Math.round(amt / 12) : amt;
      candidates.push(
        makeCandidate(record, {
          category: "responsibilities",
          fieldKey: "approximateMonthlyIncomeInr",
          fieldLabel: "Approximate monthly income",
          value: monthlyValue,
          status: "known",
          extractedDisplay: formatInrAmount(monthlyValue),
          sourceUtterance: text,
          confidence: "high",
        }),
      );
    }
    if (/\bevery month|monthly|per month|annual|yearly|irregular\b/.test(lower)) {
      candidates.push(
        makeCandidate(record, {
          category: "responsibilities",
          fieldKey: "incomeFrequency",
          fieldLabel: "Income frequency",
          value: freq,
          status: "known",
          extractedDisplay: freq,
          sourceUtterance: text,
          confidence: "high",
        }),
      );
    }
  }

  // Category C: Household Expenses
  if (/\b(?:expenses?|spend|spending|household cost)\b/.test(lower)) {
    const idx = lower.search(/\b(?:expenses?|spend|spending|household cost)\b/);
    const windowSlice = text.slice(Math.max(0, idx - 25), idx + 55);
    const expAmt = parseIndianPhraseAmount(windowSlice);
    if (expAmt !== null) {
      candidates.push(
        makeCandidate(record, {
          category: "responsibilities",
          fieldKey: "approximateMonthlyExpensesInr",
          fieldLabel: "Approximate monthly household expenses",
          value: expAmt,
          status: "known",
          extractedDisplay: formatInrAmount(expAmt),
          sourceUtterance: text,
          confidence: "medium",
        }),
      );
    }
  }

  // Category C: Combined / Primary Loan Summary (Q1)
  if (/\b(?:no loans?|zero loans?|debt[- ]?free|no existing loans?)\b/.test(lower)) {
    candidates.push(
      makeCandidate(record, {
        category: "responsibilities",
        fieldKey: "hasExistingLoans",
        fieldLabel: "Existing loans",
        value: false,
        status: "known",
        extractedDisplay: "No (₹0)",
        sourceUtterance: text,
        confidence: "high",
      }),
      makeCandidate(record, {
        category: "responsibilities",
        fieldKey: "outstandingLoanBalanceInr",
        fieldLabel: "Outstanding loan balance",
        value: 0,
        status: "zero",
        extractedDisplay: "₹0 (Explicitly Zero)",
        sourceUtterance: text,
        confidence: "high",
      }),
    );
  } else if (/\b(?:home loan|education loan|vehicle loan|car loan|personal loan|business loan|loan|emi)\b/.test(lower)) {
    candidates.push(
      makeCandidate(record, {
        category: "responsibilities",
        fieldKey: "hasExistingLoans",
        fieldLabel: "Existing loans",
        value: true,
        status: "known",
        extractedDisplay: "Yes",
        sourceUtterance: text,
        confidence: "high",
      }),
    );

    const detectedType = /\bhome loan\b/.test(lower)
      ? "Home loan"
      : /\beducation loan\b/.test(lower)
        ? "Education loan"
        : /\b(?:vehicle|car) loan\b/.test(lower)
          ? "Vehicle loan"
          : /\bpersonal loan\b/.test(lower)
            ? "Personal loan"
            : /\bbusiness loan\b/.test(lower)
              ? "Business / Gold loan"
              : null;

    if (detectedType) {
      candidates.push(
        makeCandidate(record, {
          category: "responsibilities",
          fieldKey: "loanType",
          fieldLabel: "Loan type",
          value: detectedType,
          status: "known",
          extractedDisplay: detectedType,
          sourceUtterance: text,
          confidence: "high",
        }),
      );
    }

    const loanIdx = lower.search(/\b(?:remaining|outstanding|balance|loan)\b/);
    if (loanIdx >= 0) {
      const balAmt = parseIndianPhraseAmount(text.slice(loanIdx, loanIdx + 65));
      if (balAmt !== null) {
        candidates.push(
          makeCandidate(record, {
            category: "responsibilities",
            fieldKey: "outstandingLoanBalanceInr",
            fieldLabel: "Outstanding loan balance",
            value: balAmt,
            status: "known",
            extractedDisplay: formatInrAmount(balAmt),
            sourceUtterance: text,
            confidence: "high",
          }),
        );
      }
    }

    if (/\b(?:don't know|unsure|not sure).*(?:emi)\b/.test(lower)) {
      candidates.push(
        makeCandidate(record, {
          category: "responsibilities",
          fieldKey: "monthlyEmiInr",
          fieldLabel: "Monthly EMI",
          value: null,
          status: "unknown",
          extractedDisplay: "Unknown (Never ₹0)",
          sourceUtterance: text,
          confidence: "medium",
        }),
      );
    } else if (/\bemi\b/.test(lower)) {
      const emiIdx = lower.indexOf("emi");
      const emiAmt = parseIndianPhraseAmount(text.slice(Math.max(0, emiIdx - 20), emiIdx + 45));
      if (emiAmt !== null) {
        candidates.push(
          makeCandidate(record, {
            category: "responsibilities",
            fieldKey: "monthlyEmiInr",
            fieldLabel: "Monthly EMI",
            value: emiAmt,
            status: "known",
            extractedDisplay: formatInrAmount(emiAmt),
            sourceUtterance: text,
            confidence: "medium",
          }),
        );
      }
    }
  }

  // Category C: Future Responsibilities & Horizon
  const horizonMatch = lower.match(/\bin\s+(\d{1,2})\s+years?\b/);
  if (horizonMatch?.[1]) {
    const yrs = Number(horizonMatch[1]);
    if (yrs >= 1 && yrs <= 50) {
      candidates.push(
        makeCandidate(record, {
          category: "responsibilities",
          fieldKey: "futureGoalHorizonYears",
          fieldLabel: "Future goal time horizon",
          value: yrs,
          status: "known",
          extractedDisplay: `${yrs} years`,
          sourceUtterance: text,
          confidence: "medium",
        }),
      );
    }
  }
  if (/\b(?:education|college|wedding|marriage|retirement|healthcare)\b/.test(lower)) {
    const goalLabels: string[] = [];
    if (/\beducation|college\b/.test(lower)) goalLabels.push("Education milestone");
    if (/\bwedding|marriage\b/.test(lower)) goalLabels.push("Family marriage milestone");
    if (/\bretirement\b/.test(lower)) goalLabels.push("Retirement corpus");
    if (/\bhealthcare|medical\b/.test(lower)) goalLabels.push("Parent healthcare reserve");
    if (goalLabels.length > 0) {
      candidates.push(
        makeCandidate(record, {
          category: "responsibilities",
          fieldKey: "futureResponsibilitiesSummary",
          fieldLabel: "Future financial responsibilities & goals",
          value: goalLabels.join(", "),
          status: "known",
          extractedDisplay: goalLabels.join(", "),
          sourceUtterance: text,
          confidence: "medium",
        }),
      );
    }
  }

  // Category D: Existing Life Insurance Protection (Q2 Unknown Employer Cover safe!)
  if (/\b(?:no life insurance|zero life insurance|no insurance cover|uninsured|no policy)\b/.test(lower)) {
    candidates.push(
      makeCandidate(record, {
        category: "protection",
        fieldKey: "hasIndividualLifeInsurance",
        fieldLabel: "Individual life insurance held",
        value: false,
        status: "known",
        extractedDisplay: "No",
        sourceUtterance: text,
        confidence: "high",
      }),
      makeCandidate(record, {
        category: "protection",
        fieldKey: "hasEmployerLifeInsurance",
        fieldLabel: "Employer-provided life insurance",
        value: false,
        status: "known",
        extractedDisplay: "No",
        sourceUtterance: text,
        confidence: "high",
      }),
      makeCandidate(record, {
        category: "protection",
        fieldKey: "approximateCoverageAmountInr",
        fieldLabel: "Approximate coverage amount",
        value: 0,
        status: "zero",
        extractedDisplay: "₹0 (Explicitly Zero)",
        sourceUtterance: text,
        confidence: "high",
      }),
    );
  } else {
    if (/\b(?:employer|company|office|workplace|group)\b.*\b(?:cover|insurance|policy)\b/.test(lower)) {
      candidates.push(
        makeCandidate(record, {
          category: "protection",
          fieldKey: "hasEmployerLifeInsurance",
          fieldLabel: "Employer-provided life insurance",
          value: true,
          status: "known",
          extractedDisplay: "Yes",
          sourceUtterance: text,
          confidence: "high",
        }),
      );
    }
    if (/\b(?:term plan|term policy|term life|lic|endowment|ulip|personal life insurance|individual policy)\b/.test(lower)) {
      candidates.push(
        makeCandidate(record, {
          category: "protection",
          fieldKey: "hasIndividualLifeInsurance",
          fieldLabel: "Individual life insurance held",
          value: true,
          status: "known",
          extractedDisplay: "Yes",
          sourceUtterance: text,
          confidence: "high",
        }),
      );
    }

    if (/\b(?:don't know|do not know|unsure|not sure).*(?:insurance|coverage|cover|sum assured)\b/.test(lower)) {
      candidates.push(
        makeCandidate(record, {
          category: "protection",
          fieldKey: "approximateCoverageAmountInr",
          fieldLabel: "Approximate coverage amount",
          value: null,
          status: "unknown",
          extractedDisplay: "Unknown (Never ₹0)",
          sourceUtterance: text,
          confidence: "high",
        }),
      );
    } else if (/\b(?:insurance|cover|coverage|sum assured|term plan|term policy)\b/.test(lower)) {
      const covIdx = lower.search(/\b(?:insurance|cover|coverage|sum assured|term plan|term policy)\b/);
      const covAmt = parseIndianPhraseAmount(text.slice(Math.max(0, covIdx - 15), covIdx + 65));
      if (covAmt !== null && covAmt >= 10_000) {
        candidates.push(
          makeCandidate(record, {
            category: "protection",
            fieldKey: "approximateCoverageAmountInr",
            fieldLabel: "Approximate coverage amount",
            value: covAmt,
            status: "known",
            extractedDisplay: formatInrAmount(covAmt),
            sourceUtterance: text,
            confidence: "high",
          }),
        );
      }
    }
  }
}

/**
 * Complete Isolated Mock Extraction Adapter (Stage F4-B + F4-C):
 * Extracts structured Categories A–D candidates awaiting explicit customer confirmation.
 */
export function extractOnboardingCandidates(
  utterance: string,
  record: SharedOnboardingRecord,
): PendingExtractionCandidate[] {
  const base = extractF4BCandidates(utterance, record);
  const text = utterance.trim();
  if (!text) return base;
  const extended = [...base];
  addResponsibilitiesAndProtectionCandidates(text, record, extended);
  return extended;
}

/**
 * Generates an adaptive, non-repetitive assistant follow-up aware of already-collected
 * manual or confirmed fields across Categories A, B, C & D.
 */
export function buildContextAwareFollowUp(
  activeCategory: OnboardingCategoryKey,
  record: SharedOnboardingRecord,
  queuedCandidates: PendingExtractionCandidate[],
): string {
  const missingPersonal: string[] = [];
  if (record.personal.fullName.status === "not_provided") missingPersonal.push("your full name");
  if (
    record.personal.dateOfBirth.status === "not_provided" &&
    record.personal.ageYears.status === "not_provided"
  ) {
    missingPersonal.push("your date of birth (or approximate age)");
  }
  if (record.personal.cityAndLocation.status === "not_provided") missingPersonal.push("your city");
  if (record.personal.occupation.status === "not_provided") missingPersonal.push("your occupation");

  const missingFamily: string[] = [];
  if (record.family.maritalStatus.status === "not_provided") missingFamily.push("marital status");
  if (record.family.dependentCount.status === "not_provided") {
    missingFamily.push("how many people depend on you (or if 0)");
  } else if (
    record.family.dependentCount.status === "known" &&
    (record.family.dependentCount.value ?? 0) > 0 &&
    record.family.financialSupportLevel.status === "not_provided"
  ) {
    missingFamily.push("whether your financial support is primary or partial");
  }

  const missingResp: string[] = [];
  if (record.responsibilities.approximateMonthlyIncomeInr.status === "not_provided") {
    missingResp.push("approximate monthly income in INR");
  }
  if (record.responsibilities.approximateMonthlyExpensesInr.status === "not_provided") {
    missingResp.push("monthly household expenses");
  }
  if (record.responsibilities.hasExistingLoans.status === "not_provided") {
    missingResp.push("whether you have existing loans");
  } else if (
    record.responsibilities.hasExistingLoans.value === true &&
    record.responsibilities.monthlyEmiInr.status === "not_provided"
  ) {
    missingResp.push("your monthly EMI (or say Unknown)");
  }

  const missingProt: string[] = [];
  if (
    record.protection.hasIndividualLifeInsurance.status === "not_provided" ||
    record.protection.hasEmployerLifeInsurance.status === "not_provided"
  ) {
    missingProt.push("any individual or employer life cover");
  }
  if (record.protection.approximateCoverageAmountInr.status === "not_provided") {
    missingProt.push("approximate coverage amount (or let me know if unknown)");
  }

  const extractionNote =
    queuedCandidates.length > 0
      ? `Mock Assistant extracted ${queuedCandidates.length} suggested field${queuedCandidates.length === 1 ? "" : "s"} below — please confirm or dismiss them before saving into your shared record. `
      : "";

  if (activeCategory === "personal") {
    if (missingPersonal.length > 0) {
      return `${extractionNote}Next for Personal Profile: could you share ${missingPersonal.slice(0, 2).join(" and ")}?`;
    }
    if (missingFamily.length > 0) {
      return `${extractionNote}Your Personal Profile looks complete. Whenever ready, share your ${missingFamily[0]} for Family & Dependents.`;
    }
    if (missingResp.length > 0) {
      return `${extractionNote}Personal & Family look covered. Next, share your ${missingResp[0]}.`;
    }
    return `${extractionNote}All core onboarding topics are captured. Open the Shared Review Panel anytime.`;
  }

  if (activeCategory === "family") {
    if (missingFamily.length > 0) {
      return `${extractionNote}Next for Family & Dependents: please share your ${missingFamily.slice(0, 2).join(" and ")}.`;
    }
    if (missingResp.length > 0) {
      return `${extractionNote}Family & Dependents look well covered. Next for Responsibilities: please share your ${missingResp[0]}.`;
    }
    return `${extractionNote}Family details look complete. Open the Shared Review Panel or move to Responsibilities & Protection.`;
  }

  if (activeCategory === "responsibilities") {
    if (missingResp.length > 0) {
      return `${extractionNote}Next for Financial Responsibilities: could you share your ${missingResp.slice(0, 2).join(" and ")}?`;
    }
    if (missingProt.length > 0) {
      return `${extractionNote}Responsibilities captured cleanly. Next for Existing Protection: do you hold ${missingProt[0]}?`;
    }
    return `${extractionNote}Financial Responsibilities look covered. Review everything in the Shared Review Panel.`;
  }

  if (missingProt.length > 0) {
    return `${extractionNote}For Existing Life Protection: please share ${missingProt.slice(0, 2).join(" and ")}.`;
  }
  return `${extractionNote}Existing Protection looks complete. Open the Shared Review Panel whenever you are ready to inspect all four sections.`;
}
