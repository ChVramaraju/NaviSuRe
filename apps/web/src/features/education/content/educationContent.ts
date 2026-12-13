export type EducationTopicCategory =
  | "protection_basics"
  | "financial_methodology"
  | "product_types"
  | "policylens_and_ai"
  | "privacy_and_advisors";

export interface EducationArticle {
  id: string;
  category: EducationTopicCategory;
  title: string;
  readTimeMinutes: number;
  summary: string;
  keyTakeaways: string[];
  avoidMisconception: string;
  deepLinkHref: string;
  deepLinkLabel: string;
}

export interface FaqItem {
  id: string;
  category: EducationTopicCategory;
  question: string;
  answer: string;
  relatedHref?: string;
  relatedLabel?: string;
}

export const EDUCATION_CATEGORY_LABELS: Record<
  "all" | EducationTopicCategory,
  string
> = {
  all: "All Topics",
  protection_basics: "Protection Basics",
  financial_methodology: "HLV & Needs Math",
  product_types: "Plan Categories",
  policylens_and_ai: "PolicyLens & AI Scope",
  privacy_and_advisors: "Privacy & Advisors",
};

export const EDUCATION_ARTICLES: EducationArticle[] = [
  {
    id: "edu-life-vs-health",
    category: "protection_basics",
    title: "What Life Insurance Covers — And What It Does Not",
    readTimeMinutes: 3,
    summary:
      "Life insurance replaces household income and settles debts upon the insured person's death. It is not medical hospitalization cover, emergency cash, or job-loss insurance.",
    keyTakeaways: [
      "Keep emergency medical contingency and health insurance separate from life sum assured.",
      "Do not treat pure term life premiums as liquid savings.",
      "Review employer group life portability before relying on workplace cover as permanent family protection.",
    ],
    avoidMisconception:
      "Avoid equating term life coverage with health reimbursement or involuntary unemployment protection.",
    deepLinkHref: "/needs-analysis",
    deepLinkLabel: "Open Financial Health",
  },
  {
    id: "edu-hlv-vs-needs",
    category: "financial_methodology",
    title: "HLV vs Needs Approach — Understanding Your Protection Gap",
    readTimeMinutes: 4,
    summary:
      "Human Life Value (HLV) estimates capitalized economic earning contribution, whereas Needs Approach sums explicit obligations, dependent years, and education milestones minus verified liquid offsets.",
    keyTakeaways: [
      "Deterministic arithmetic belongs strictly in the versioned Python calculation engine — never generated loosely by an LLM.",
      "Illiquid real estate or locked retirement holdings are tracked separately so liquidity is never overstated.",
      "FutureShield models hypothetical income/expense stress ratios rather than crisis-proof affordability guarantees.",
    ],
    avoidMisconception:
      "Never double-count home loans inside both living expenses and separate debt obligations.",
    deepLinkHref: "/future-shield",
    deepLinkLabel: "Explore FutureShield",
  },
  {
    id: "edu-term-whole-trop",
    category: "product_types",
    title: "Pure Term vs TROP vs Whole Life vs Savings-Linked Plans",
    readTimeMinutes: 5,
    summary:
      "Different structures balance pure mortality cover per rupee against surrender flexibility, maturity expectations, and multi-decade premium commitment.",
    keyTakeaways: [
      "Pure Term concentrates affordability into death benefit protection with zero maturity payout.",
      "TROP (Term Return of Premium) charges meaningfully higher premiums in exchange for base premium return if the life assured survives the term.",
      "Savings-linked and whole-life policies reduce immediate sum assured per rupee compared to pure term and carry lock-in/surrender nuances.",
    ],
    avoidMisconception:
      "TROP refunds are rarely adjusted for inflation or opportunity cost; compare coverage-per-rupee side by side.",
    deepLinkHref: "/compare",
    deepLinkLabel: "Compare Synthetic Plans",
  },
  {
    id: "edu-unknown-vs-zero",
    category: "financial_methodology",
    title: "Why NaviSuRe Separates 'Unknown' From '₹0'",
    readTimeMinutes: 2,
    summary:
      "If you do not know whether an employer policy includes life cover or what exact loan principal remains, treating it as ₹0 would distort protection gap sizing.",
    keyTakeaways: [
      "Explicit Zero means you verified there is zero loan or zero existing policy.",
      "Unknown preserves uncertainty flags across Needs Analysis and eligibility suitability checks until verified.",
    ],
    avoidMisconception:
      "Never guess unknown policy clauses or existing cover sums just to finish a form quickly.",
    deepLinkHref: "/onboarding",
    deepLinkLabel: "Review Onboarding Data",
  },
  {
    id: "edu-policylens-evidence",
    category: "policylens_and_ai",
    title: "PolicyLens Evidence Grounding: Verbatim Wording vs Explanation",
    readTimeMinutes: 4,
    summary:
      "PolicyLens separates quoted policy wording from plain-language explanation and attaches provenance (publisher, version, page/section, confidence, review status).",
    keyTakeaways: [
      "If an exclusion, waiting period, or suicide-clause nuance is absent from verified text, PolicyLens marks it 'Unknown / Requires Human Review'.",
      "The Unified AI Advisor does not analyze raw uploaded policy files directly in general chat — it routes document queries to PolicyLens.",
    ],
    avoidMisconception:
      "An AI summary is a navigation aid only; statutory policy wordings govern contractual claims.",
    deepLinkHref: "/policy-lens",
    deepLinkLabel: "Open PolicyLens",
  },
  {
    id: "edu-privacy-advisor-handoff",
    category: "privacy_and_advisors",
    title: "Consent Granularity & Human Advisor Handoff Boundaries",
    readTimeMinutes: 3,
    summary:
      "You control individual consent toggles covering financial analysis, suitability matching, policy intelligence, AI advisory, and optional voice capture — and you choose what context an advisor receives.",
    keyTakeaways: [
      "Revoking AI advisory consent halts AI explanations and offers one-click local thread clearing.",
      "Only verified advisors accept appointment bookings, and you can decline sharing financial figures when scheduling.",
    ],
    avoidMisconception:
      "Granting platform access does not waive your right to revoke optional AI or marketing consent at any time.",
    deepLinkHref: "/settings/privacy",
    deepLinkLabel: "Manage Privacy & Consent",
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "faq-synthetic-data",
    category: "policylens_and_ai",
    question: "Are the insurance plans, advisors, and Rupee figures on NaviSuRe live offers?",
    answer:
      "No. While running in Local Preview (NEXT_PUBLIC_SERVICE_MODE=mock), all 14 products, 15 advisors, slots, sample customer numbers, and policy document demos are clearly labeled Synthetic Demo fixtures for functional demonstration.",
    relatedHref: "/products",
    relatedLabel: "Inspect Synthetic Catalogue",
  },
  {
    id: "faq-why-ai-refused-math",
    category: "financial_methodology",
    question: "Why does the Unified AI Advisor refer to saved engine runs instead of calculating new Rupee totals itself?",
    answer:
      "By design (AGENTS.md Principle 2), authoritative HLV, Needs Approach, protection-gap, and FutureShield stress numbers belong strictly to the deterministic versioned engine so LLMs can never hallucinate or round away obligations.",
    relatedHref: "/needs-analysis",
    relatedLabel: "Open Needs Analysis",
  },
  {
    id: "faq-suitability-before-ranking",
    category: "product_types",
    question: "Why are some synthetic insurance products marked Ineligible or Caution?",
    answer:
      "Deterministic eligibility and suitability hard rules (age bounds, income band, term horizon, liquidity warnings) run before sorting/ranking. Products failing deterministic checks cannot be disguised as top recommendations.",
    relatedHref: "/recommendations",
    relatedLabel: "View Personalized Recommendations",
  },
  {
    id: "faq-voice-telephony",
    category: "policylens_and_ai",
    question: "Why are outbound phone calls and real-time voice telephony disabled?",
    answer:
      "Browser Web Speech API runs only for local microphone/speech preview when supported by your browser. Outbound PSTN/SIP voice calling requires verified provider capability, customer consent, and regulatory compliance gates (VOICE-001).",
    relatedHref: "/voice",
    relatedLabel: "Open Voice Sessions",
  },
  {
    id: "faq-409-slot-conflict",
    category: "privacy_and_advisors",
    question: "What happens if an advisor slot is booked by someone else right before I submit?",
    answer:
      "NaviSuRe detects HTTP 409 slot conflicts, avoids duplicate confirmation, automatically refreshes available IST slots for that advisor, and pushes a notification alert so you can pick a fresh slot safely.",
    relatedHref: "/advisors",
    relatedLabel: "Browse Advisors",
  },
  {
    id: "faq-unknown-review",
    category: "policylens_and_ai",
    question: "What does 'Unknown / Requires Human Review' mean inside PolicyLens?",
    answer:
      "It means the uploaded or sample document text does not clearly verify that policy term, exclusion, or rider condition with sufficient confidence. NaviSuRe refuses to guess and recommends human advisor or insurer confirmation.",
    relatedHref: "/policy-lens",
    relatedLabel: "Check PolicyLens",
  },
  {
    id: "faq-share-decline",
    category: "privacy_and_advisors",
    question: "Can I book an advisor without sharing my financial gap summary or shortlisted plans?",
    answer:
      "Yes. Inside the Advisor Booking drawer under 'What Information Will Be Shared', click 'Decline Financial Sharing' or uncheck any item. Your appointment stores Minimal Contact Scope Only.",
    relatedHref: "/advisors",
    relatedLabel: "Review Sharing Options",
  },
];
