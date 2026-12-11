export const APP_ROLES = ["customer", "advisor", "admin", "ops"] as const;
export type AppRole = (typeof APP_ROLES)[number];

export const SUPPORTED_LOCALES = [
  "en",
  "hi",
  "te",
  "ta",
  "kn",
  "ml",
  "bn",
  "mr",
  "gu",
] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const LOCALE_METADATA: Record<
  SupportedLocale,
  { nativeName: string; englishName: string; parityStatus: "baseline" | "planned" }
> = {
  en: { nativeName: "English", englishName: "English", parityStatus: "baseline" },
  hi: { nativeName: "हिन्दी", englishName: "Hindi", parityStatus: "planned" },
  te: { nativeName: "తెలుగు", englishName: "Telugu", parityStatus: "planned" },
  ta: { nativeName: "தமிழ்", englishName: "Tamil", parityStatus: "planned" },
  kn: { nativeName: "ಕನ್ನಡ", englishName: "Kannada", parityStatus: "planned" },
  ml: { nativeName: "മലയാളം", englishName: "Malayalam", parityStatus: "planned" },
  bn: { nativeName: "বাংলা", englishName: "Bengali", parityStatus: "planned" },
  mr: { nativeName: "मराठी", englishName: "Marathi", parityStatus: "planned" },
  gu: { nativeName: "ગુજરાતી", englishName: "Gujarati", parityStatus: "planned" },
};

export const SYNTHETIC_DATASET_COUNTS = {
  products: 14,
  customerProfiles: 200,
  advisors: 15,
} as const;

export const MANDATORY_HF_MODELS = [
  {
    id: "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
    purpose: "Multilingual semantic embeddings and retrieval",
    priority: "Primary fine-tune target (insurance domain)",
  },
  {
    id: "BAAI/bge-reranker-base",
    purpose: "Policy and product passage reranking",
    priority: "Pretrained benchmark",
  },
  {
    id: "facebook/bart-large-mnli",
    purpose: "Evidence support, contradiction, and insufficient-evidence classification",
    priority: "Pretrained calibrate/evaluate",
  },
  {
    id: "google/flan-t5-base",
    purpose: "Structured text transformation and summarization support",
    priority: "Pretrained evaluate",
  },
  {
    id: "microsoft/layoutlmv3-base",
    purpose: "Document layout, section, and field understanding",
    priority: "Fine-tune when labelled data supports",
  },
  {
    id: "ai4bharat/IndicBERTv2-MLM-only",
    purpose: "Indic-language understanding and intent classification",
    priority: "Adapt with labelled Indic data",
  },
] as const;

export const ROUTE_GROUPS = {
  public: ["/", "/education", "/faq", "/products", "/compare"],
  auth: ["/login", "/register", "/forgot-password", "/reset-password", "/verify-otp"],
  customer: [
    "/dashboard",
    "/onboarding",
    "/onboarding/consent",
    "/discovery",
    "/discovery/review",
    "/profile",
    "/needs-analysis",
    "/needs-analysis/scenarios",
    "/future-shield",
    "/recommendations",
    "/policy-lens",
    "/advisor-ai",
    "/voice",
    "/advisors",
    "/appointments",
    "/notifications",
    "/settings/privacy",
    "/settings/security",
    "/settings/notifications",
  ],
  advisor: [
    "/advisor/onboarding",
    "/advisor/profile",
    "/advisor/dashboard",
    "/advisor/calendar",
    "/advisor/appointments",
  ],
  admin: [
    "/admin",
    "/admin/customers",
    "/admin/advisors",
    "/admin/products",
    "/admin/ingestion",
    "/admin/appointments",
    "/admin/recommendations",
    "/admin/audit",
    "/admin/models",
    "/admin/analytics",
    "/admin/rbac",
  ],
} as const;
