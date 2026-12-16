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
  { nativeName: string; englishName: string; parityStatus: "baseline" | "translated" | "planned" }
> = {
  en: { nativeName: "English", englishName: "English", parityStatus: "baseline" },
  hi: { nativeName: "हिन्दी", englishName: "Hindi", parityStatus: "translated" },
  te: { nativeName: "తెలుగు", englishName: "Telugu", parityStatus: "translated" },
  ta: { nativeName: "தமிழ்", englishName: "Tamil", parityStatus: "translated" },
  kn: { nativeName: "ಕನ್ನಡ", englishName: "Kannada", parityStatus: "translated" },
  ml: { nativeName: "മലയാളം", englishName: "Malayalam", parityStatus: "translated" },
  bn: { nativeName: "বাংলা", englishName: "Bengali", parityStatus: "translated" },
  mr: { nativeName: "मराठी", englishName: "Marathi", parityStatus: "translated" },
  gu: { nativeName: "ગુજરાતી", englishName: "Gujarati", parityStatus: "translated" },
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
    id: "impira/layoutlm-document-qa",
    purpose: "Document layout, section, and 2D bounding-box field extraction (MIT)",
    priority: "Commercial MIT baseline evaluated (replaces cc-by-nc-sa-4.0 layoutlmv3)",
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
    "/advisor",
    "/advisor/dashboard",
    "/advisor/onboarding",
    "/advisor/profile",
    "/advisor/calendar",
    "/advisor/appointments",
    "/advisor/enquiries",
    "/advisor/follow-ups",
    "/advisor/communications",
    "/advisor/advisory",
    "/advisor/ai",
    "/advisor/voice",
    "/advisor/policylens",
    "/advisor/analytics",
    "/advisor/notifications",
    "/advisor/settings",
  ],
  admin: [
    "/admin",
    "/admin/analytics",
    "/admin/advisors",
    "/admin/customers",
    "/admin/appointments",
    "/admin/feedback",
    "/admin/insurers",
    "/admin/products",
    "/admin/rules",
    "/admin/ingestion",
    "/admin/recommendations",
    "/admin/models",
    "/admin/monitoring",
    "/admin/consent",
    "/admin/communications",
    "/admin/audit",
    "/admin/rbac",
    "/admin/settings",
  ],
} as const;
