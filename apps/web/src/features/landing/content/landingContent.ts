export interface HouseholdStagePreset {
  id: string;
  label: string;
  stageSummary: string;
  annualIncomeLakhs: number;
  dependentsCount: number;
  obligationsBreakdown: Array<{ label: string; amountLakhs: number }>;
  estimatedNeedLakhs: number;
  existingCoverLakhs: number;
}

export interface DiscoveryResponsibilityFactor {
  id: string;
  label: string;
  category: string;
  detail: string;
  hlvImpactLakhs: number;
  needsImpactLakhs: number;
  defaultIncluded: boolean;
}

export interface FutureShieldPreset {
  id: string;
  label: string;
  tagline: string;
  incomeDropPct: number;
  expenseRisePct: number;
  shockObligationLakhs: number;
  contextNote: string;
}

export interface PolicyLensClauseSample {
  id: string;
  tabLabel: string;
  sectionRef: string;
  verdict: "Supported" | "Conditional" | "Exclusion Noted" | "Unknown — Human Review";
  verdictTone: "success" | "warning" | "error" | "info";
  verbatimExcerpt: string;
  highlightedPhrase: string;
  plainLanguageSummary: string;
  conditionsAndLimitations: readonly string[];
  actionableQuestion: string;
}

export const HERO_HOUSEHOLD_PRESETS: readonly HouseholdStagePreset[] = [
  {
    id: "young-family",
    label: "Young Parents",
    stageSummary: "Single/dual income household building early savings with toddler care.",
    annualIncomeLakhs: 14,
    dependentsCount: 3,
    obligationsBreakdown: [
      { label: "15-year household living support", amountLakhs: 110 },
      { label: "Early education & care reserve", amountLakhs: 35 },
      { label: "Home / vehicle loan balance", amountLakhs: 30 },
    ],
    estimatedNeedLakhs: 175,
    existingCoverLakhs: 50,
  },
  {
    id: "mid-career",
    label: "Growing Household",
    stageSummary: "Peak career obligations combining mortgage commitments and teenage tuition.",
    annualIncomeLakhs: 22,
    dependentsCount: 4,
    obligationsBreakdown: [
      { label: "Income continuity horizon (15 yrs)", amountLakhs: 165 },
      { label: "University & dependent support", amountLakhs: 60 },
      { label: "Outstanding housing loan", amountLakhs: 55 },
    ],
    estimatedNeedLakhs: 280,
    existingCoverLakhs: 100,
  },
  {
    id: "sandwich-generation",
    label: "Dual Dependents",
    stageSummary: "Supporting both children's milestones and aging parents' household security.",
    annualIncomeLakhs: 18,
    dependentsCount: 5,
    obligationsBreakdown: [
      { label: "Dependent parent & spouse horizon", amountLakhs: 130 },
      { label: "Education & family transition fund", amountLakhs: 45 },
      { label: "Outstanding liabilities", amountLakhs: 35 },
    ],
    estimatedNeedLakhs: 210,
    existingCoverLakhs: 75,
  },
] as const;

export const ABOUT_FAMILY_QUESTIONS: readonly { number: string; question: string; insight: string }[] = [
  {
    number: "01",
    question: "How much protection might my family actually need?",
    insight:
      "Rules of thumb like 10x income ignore active loans, liquid vs. locked savings, and dependent timelines.",
  },
  {
    number: "02",
    question: "Which financial responsibilities count toward that number?",
    insight:
      "Income replacement, daily household expenses, children's education goals, EMIs, and existing cover must all balance without double counting.",
  },
  {
    number: "03",
    question: "Can our household budget sustain the required premium?",
    insight:
      "Recommended cover only protects a family if premiums remain realistic alongside routine living costs.",
  },
  {
    number: "04",
    question: "What happens if income stops or an unexpected responsibility arrives?",
    insight:
      "Hypothetical stress testing surfaces vulnerability before a financial shock forces hasty decisions.",
  },
  {
    number: "05",
    question: "What does a policy actually exclude or require after enrollment?",
    insight:
      "Waiting periods, rider sub-limits, and claim conditions sit in long clauses that deserve plain-language clarity.",
  },
  {
    number: "06",
    question: "How do I validate choices with human expertise?",
    insight:
      "Digital discovery prepares clear context so conversations with a human advisor start with facts rather than sales pitches.",
  },
] as const;

export const DISCOVERY_FACTORS: readonly DiscoveryResponsibilityFactor[] = [
  {
    id: "income-horizon",
    label: "Core Household Income Continuity",
    category: "Living Support",
    detail: "Multi-year household cashflow needed to keep everyday stability intact.",
    hlvImpactLakhs: 120,
    needsImpactLakhs: 95,
    defaultIncluded: true,
  },
  {
    id: "liabilities",
    label: "Outstanding Home & Personal Loans",
    category: "Liabilities",
    detail: "Ensures debt obligations do not transfer onto surviving family members.",
    hlvImpactLakhs: 25,
    needsImpactLakhs: 45,
    defaultIncluded: true,
  },
  {
    id: "education-goals",
    label: "Children's Higher Education Reserve",
    category: "Future Goals",
    detail: "Ring-fences planned university tuition milestones separately from general expenses.",
    hlvImpactLakhs: 20,
    needsImpactLakhs: 40,
    defaultIncluded: true,
  },
  {
    id: "elder-care",
    label: "Dependent Parent Support Fund",
    category: "Caregiving",
    detail: "Reflects ongoing household assistance provided to parents or extended dependents.",
    hlvImpactLakhs: 15,
    needsImpactLakhs: 25,
    defaultIncluded: false,
  },
] as const;

export const FUTURESHIELD_PRESETS: readonly FutureShieldPreset[] = [
  {
    id: "baseline",
    label: "Steady Baseline",
    tagline: "Current household cashflow without disruption.",
    incomeDropPct: 0,
    expenseRisePct: 0,
    shockObligationLakhs: 0,
    contextNote: "Baseline illustration assuming steady monthly earnings and routine expenses.",
  },
  {
    id: "income-interruption",
    label: "Income Interruption",
    tagline: "Temporary 30% household earnings contraction during career transition.",
    incomeDropPct: 30,
    expenseRisePct: 10,
    shockObligationLakhs: 6,
    contextNote: "Illustrates how reduced income narrows monthly premium comfort while core obligations continue.",
  },
  {
    id: "medical-household-shock",
    label: "Unexpected Household Expense",
    tagline: "Major family emergency drawing down liquid reserves.",
    incomeDropPct: 15,
    expenseRisePct: 20,
    shockObligationLakhs: 14,
    contextNote: "Note: Life cover is distinct from health insurance; this illustrates reserve depletion impact.",
  },
  {
    id: "education-milestone",
    label: "Accelerated Education Goal",
    tagline: "Higher tuition inflation arriving earlier than originally budgeted.",
    incomeDropPct: 10,
    expenseRisePct: 25,
    shockObligationLakhs: 18,
    contextNote: "Shows sensitivity of protection gap when large milestone obligations move forward.",
  },
] as const;

export const POLICYLENS_SAMPLE_CLAUSES: readonly PolicyLensClauseSample[] = [
  {
    id: "death-benefit",
    tabLabel: "Core Death Benefit",
    sectionRef: "Illustrative Sample · Section 3.1 (Standard Term Benefit)",
    verdict: "Supported",
    verdictTone: "success",
    verbatimExcerpt:
      "Upon proof of death of the Life Assured while the Policy is in active force and all due premiums have been received, the Company shall pay 100% of the Sum Assured on Death to the appointed Nominee, subject to applicable exclusions under Section 7.",
    highlightedPhrase: "while the Policy is in active force and all due premiums have been received",
    plainLanguageSummary:
      "Confirms full base payout applies only when the policy has not lapsed and required premiums are paid on time.",
    conditionsAndLimitations: [
      "Full benefit depends on active policy status at claim time.",
      "Cross-referenced automatically with Section 7 exclusions rather than judged in isolation.",
    ],
    actionableQuestion: "Verify grace-period rules if a renewal payment is ever delayed.",
  },
  {
    id: "waiting-period",
    tabLabel: "Initial Year Condition",
    sectionRef: "Illustrative Sample · Section 7.2 (First-Year Limitation)",
    verdict: "Conditional",
    verdictTone: "warning",
    verbatimExcerpt:
      "In the event of death by suicide within twelve (12) months from the Date of Commencement of Risk or date of revival of the Policy, the Nominee shall be entitled to at least 80% of total premiums paid till date of death, provided the Policy is in force.",
    highlightedPhrase: "within twelve (12) months from the Date of Commencement of Risk or date of revival",
    plainLanguageSummary:
      "Highlights that restarting a lapsed policy resets the 12-month clause clock — not only the original purchase date.",
    conditionsAndLimitations: [
      "Reviving an expired policy restarts certain initial-period conditions.",
      "Refund calculation excludes taxes or rider charges unless expressly stated.",
    ],
    actionableQuestion: "Check exact revival requirements so existing coverage tenure stays unbroken.",
  },
  {
    id: "rider-exclusion",
    tabLabel: "Rider Sub-Limit",
    sectionRef: "Illustrative Sample · Annexure B, Clause 4.4 (Critical Illness Rider)",
    verdict: "Exclusion Noted",
    verdictTone: "error",
    verbatimExcerpt:
      "No benefit under this optional Rider shall be payable if diagnosis occurs within ninety (90) days of Policy issuance (Waiting Period), or arises from a Pre-Existing Condition disclosed or undisclosed within forty-eight (48) months prior to Commencement.",
    highlightedPhrase: "within ninety (90) days of Policy issuance (Waiting Period)",
    plainLanguageSummary:
      "Optional critical-illness riders often carry separate 90-day waiting periods and pre-existing definitions stricter than the base cover.",
    conditionsAndLimitations: [
      "Rider waiting periods differ from base life protection terms.",
      "Full medical disclosure history directly determines rider eligibility.",
    ],
    actionableQuestion: "Confirm whether health needs are covered separately rather than relying only on life riders.",
  },
  {
    id: "grace-ambiguous",
    tabLabel: "Ambiguous Clause",
    sectionRef: "Illustrative Sample · Section 5.3 (Discretionary Revival)",
    verdict: "Unknown — Human Review",
    verdictTone: "info",
    verbatimExcerpt:
      "Revival after six months from the first unpaid premium may be considered upon submission of satisfactory evidence of insurability and payment of arrears at prevailing administrative rates determined from time to time.",
    highlightedPhrase: "satisfactory evidence of insurability ... determined from time to time",
    plainLanguageSummary:
      "Terms like 'satisfactory evidence' and 'prevailing rates' are open-ended; PolicyLens refuses to guess fixed reinstatement fees or approval guarantees.",
    conditionsAndLimitations: [
      "Source excerpt lacks fixed numeric fee schedule or guaranteed medical criteria.",
      "Flagged explicitly as Unknown — requires reviewing the insurer's published schedule or speaking with an advisor.",
    ],
    actionableQuestion: "Request the written revival schedule before finalizing your decision.",
  },
] as const;

export const HOW_IT_WORKS_STEPS: readonly {
  step: string;
  title: string;
  description: string;
  outcome: string;
}[] = [
  {
    step: "01",
    title: "Begin Your Journey",
    description:
      "Create your private NaviSuRe account and review plain-language data preferences before sharing household numbers.",
    outcome: "Consent-first onboarding",
  },
  {
    step: "02",
    title: "Understand Your Responsibilities",
    description:
      "Map income, monthly expenses, liquid savings vs. long-term assets, loans, dependents, and education milestones.",
    outcome: "Complete household picture",
  },
  {
    step: "03",
    title: "Discover Your Protection Needs",
    description:
      "Inspect deterministic Human Life Value and Needs Approach calculations alongside visible assumptions and affordability checks.",
    outcome: "Auditable protection gap",
  },
  {
    step: "04",
    title: "Explore & Evaluate Options",
    description:
      "Stress-test changing circumstances inside FutureShield and examine benefits, conditions, and exclusions with PolicyLens.",
    outcome: "Evidence-backed clarity",
  },
  {
    step: "05",
    title: "Connect With an Advisor",
    description:
      "When you want human perspective, carry your organized summary into an advisor conversation where scheduling workflows are enabled.",
    outcome: "Human guidance on your terms",
  },
] as const;

export const TRUST_COMMITMENTS: readonly {
  title: string;
  principle: string;
  contrastNote: string;
}[] = [
  {
    title: "Deterministic Financial Engine",
    principle:
      "HLV, Needs Approach, and affordability formulas belong to versioned deterministic math — never improvised by conversational AI.",
    contrastNote: "Zero AI guesswork on financial figures",
  },
  {
    title: "Assumptions Visible Beside Estimates",
    principle:
      "Missing profile fields, inflation horizons, and existing-cover offsets are surfaced clearly rather than buried behind a single headline figure.",
    contrastNote: "Estimates update transparently with inputs",
  },
  {
    title: "Exclusions & Conditions Highlighted Upfront",
    principle:
      "PolicyLens places waiting periods, sub-limits, and conditional clauses alongside benefits so clarity precedes commitment.",
    contrastNote: "Verbatim clause excerpts paired with summaries",
  },
  {
    title: "Granular Consent & Privacy Boundaries",
    principle:
      "Architecture designed around row-level ownership boundaries and explicit user consent across discovery, AI, and advisor sharing.",
    contrastNote: "Account data remains user-controlled",
  },
  {
    title: "Eligibility & Suitability Before Ranking",
    principle:
      "Objective eligibility and suitability checks filter options before any ranking order appears — never driven by hidden commissions.",
    contrastNote: "No insurer underwriting or sales affiliation",
  },
  {
    title: "Honest Uncertainty & Human Handoff",
    principle:
      "When policy evidence is inconclusive, NaviSuRe explicitly states 'Unknown / Requires Human Review' instead of inventing certainty.",
    contrastNote: "Illustrative demos clearly distinguished from live workflows",
  },
] as const;

export function formatLakhs(lakhs: number): string {
  if (lakhs >= 100) {
    return `₹${(lakhs / 100).toFixed(2)} Cr`;
  }
  return `₹${Math.round(lakhs)} L`;
}
