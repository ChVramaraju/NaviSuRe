import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  BookOpenCheck,
  Calendar,
  ClipboardCheck,
  Compass,
  FileSearch,
  HelpCircle,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  Mic,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCog,
  Users,
} from "lucide-react";

export interface CustomerPortalNavEntry {
  id: string;
  label: string;
  href: string;
  group: "foundation" | "financial_and_discovery" | "ai_voice_advisory" | "guidance_settings";
  icon: LucideIcon;
  code: string;
  description: string;
  keywords: string[];
}

export const CUSTOMER_PORTAL_NAV: CustomerPortalNavEntry[] = [
  // Foundation
  {
    id: "dashboard",
    label: "Dashboard",
    href: "/dashboard",
    group: "foundation",
    icon: LayoutDashboard,
    code: "PROD-006",
    description: "Family protection home, snapshot, and discovery progress",
    keywords: ["home", "overview", "snapshot", "dashboard"],
  },
  {
    id: "onboarding",
    label: "Guided Onboarding",
    href: "/onboarding",
    group: "foundation",
    icon: ClipboardCheck,
    code: "PROD-001",
    description: "Personal, family, responsibilities, and existing cover profile",
    keywords: ["profile", "dependents", "family", "income", "onboarding", "discovery"],
  },
  // Financial & Discovery
  {
    id: "financial-health",
    label: "My Financial Health",
    href: "/needs-analysis",
    group: "financial_and_discovery",
    icon: BarChart3,
    code: "FIN-001",
    description: "Deterministic HLV, Needs Approach, and protection gap",
    keywords: ["hlv", "needs", "gap", "financial", "health", "analysis"],
  },
  {
    id: "scenarios",
    label: "Scenarios & Affordability",
    href: "/needs-analysis/scenarios",
    group: "financial_and_discovery",
    icon: SlidersHorizontal,
    code: "FIN-002",
    description: "Compare policy tenures and annual outlay comfort",
    keywords: ["budget", "tenure", "affordability", "scenarios"],
  },
  {
    id: "futureshield",
    label: "FutureShield",
    href: "/future-shield",
    group: "financial_and_discovery",
    icon: Activity,
    code: "FIN-003",
    description: "Hypothetical income & expense stress sensitivity",
    keywords: ["stress", "shock", "shortfall", "futureshield"],
  },
  {
    id: "products",
    label: "Product Catalog",
    href: "/products",
    group: "financial_and_discovery",
    icon: BookOpenCheck,
    code: "PROD-003",
    description: "Explore 14 synthetic demo plans with 6-tier provenance",
    keywords: ["catalog", "plans", "term", "trop", "insurer", "products"],
  },
  {
    id: "find-insurance",
    label: "Find My Insurance",
    href: "/recommendations",
    group: "financial_and_discovery",
    icon: Compass,
    code: "PROD-004",
    description: "Deterministic hard filters, rankings, and NaviSuRe AI guide",
    keywords: ["recommendations", "eligibility", "suitability", "match"],
  },
  {
    id: "compare",
    label: "Compare Plans",
    href: "/compare",
    group: "financial_and_discovery",
    icon: Scale,
    code: "PROD-005",
    description: "Side-by-side plan matrix and unknown disclosure diffing",
    keywords: ["compare", "shortlist", "differences"],
  },
  {
    id: "policylens",
    label: "PolicyLens",
    href: "/policy-lens",
    group: "financial_and_discovery",
    icon: FileSearch,
    code: "POL-001",
    description: "Upload & inspect existing policy documents cleanly",
    keywords: ["policylens", "document", "clauses", "ocr", "verbatim", "claims"],
  },
  {
    id: "policy-compare",
    label: "Compare Policies",
    href: "/policy-lens/compare",
    group: "financial_and_discovery",
    icon: FileSearch,
    code: "POL-002",
    description: "Compare two extracted policy documents for conflicts",
    keywords: ["policy compare", "employer group", "wording"],
  },
  // AI, Voice & Advisory (F5 / F6)
  {
    id: "advisor-ai",
    label: "Unified AI Advisor",
    href: "/advisor-ai",
    group: "ai_voice_advisory",
    icon: Sparkles,
    code: "AI-001",
    description: "Single contextual assistant with multi-thread history & handoff",
    keywords: ["ai", "advisor", "chat", "supervisor", "assistant"],
  },
  {
    id: "voice-ai",
    label: "Voice AI Sessions",
    href: "/voice",
    group: "ai_voice_advisory",
    icon: Mic,
    code: "VOICE-001",
    description: "Consent-gated Web Speech console & capability status",
    keywords: ["voice", "mic", "speech", "audio", "orb"],
  },
  {
    id: "advisors",
    label: "Advisors & Connection",
    href: "/advisors",
    group: "ai_voice_advisory",
    icon: Users,
    code: "ADV-001",
    description: "Browse 15 synthetic advisors, match criteria, and request guidance",
    keywords: ["advisor", "human", "specialist", "consultation", "match"],
  },
  {
    id: "appointments",
    label: "Appointments",
    href: "/appointments",
    group: "ai_voice_advisory",
    icon: Calendar,
    code: "ADV-001",
    description: "Upcoming sessions, reschedule, cancel, and 409 slot recovery",
    keywords: ["appointments", "calendar", "booking", "reschedule", "slots"],
  },
  {
    id: "notifications",
    label: "Notifications",
    href: "/notifications",
    group: "ai_voice_advisory",
    icon: Bell,
    code: "OPS-001",
    description: "Alert inbox, read state, and deep links across your journey",
    keywords: ["alerts", "inbox", "unread", "notifications"],
  },
  // Guidance & Settings
  {
    id: "education",
    label: "Insurance Education",
    href: "/education",
    group: "guidance_settings",
    icon: BookOpen,
    code: "UI-004",
    description: "Term vs whole life, HLV vs Needs, and protection fundamentals",
    keywords: ["education", "learn", "glossary", "guide"],
  },
  {
    id: "faq",
    label: "Help & FAQ",
    href: "/faq",
    group: "guidance_settings",
    icon: HelpCircle,
    code: "UI-004",
    description: "Common questions, safety boundaries, and support answers",
    keywords: ["faq", "help", "questions", "support"],
  },
  {
    id: "consent",
    label: "Post-Auth Consent",
    href: "/onboarding/consent",
    group: "guidance_settings",
    icon: ListChecks,
    code: "SEC-003",
    description: "Platform acknowledgment and 8 granular purpose toggles",
    keywords: ["consent", "grant", "permissions"],
  },
  {
    id: "privacy",
    label: "Consent & Privacy",
    href: "/settings/privacy",
    group: "guidance_settings",
    icon: ShieldCheck,
    code: "SEC-003",
    description: "Revocation ledger, Local Preview export, and deletion boundary",
    keywords: ["privacy", "export", "delete", "revocation"],
  },
  {
    id: "account",
    label: "Account Settings",
    href: "/settings/account",
    group: "guidance_settings",
    icon: UserCog,
    code: "PROD-006",
    description: "Profile details, theme, and language preferences",
    keywords: ["account", "profile", "theme", "language"],
  },
  {
    id: "notif-settings",
    label: "Notification Settings",
    href: "/settings/notifications",
    group: "guidance_settings",
    icon: Bell,
    code: "OPS-001",
    description: "Channel toggles, quiet hours, weekly caps, and global opt-out",
    keywords: ["quiet hours", "sms", "email", "whatsapp", "frequency"],
  },
  {
    id: "security",
    label: "Security Settings",
    href: "/settings/security",
    group: "guidance_settings",
    icon: KeyRound,
    code: "SEC-002",
    description: "Password boundary, MFA, verified channels, and active sessions",
    keywords: ["security", "password", "mfa", "otp", "sessions"],
  },
];

export function resolveBreadcrumbTrail(
  pathname: string,
): Array<{ label: string; href?: string }> {
  const trail: Array<{ label: string; href?: string }> = [
    { label: "Customer Workspace", href: "/dashboard" },
  ];

  const exact = CUSTOMER_PORTAL_NAV.find((item) => item.href === pathname);
  if (exact && exact.href !== "/dashboard") {
    trail.push({ label: exact.label });
    return trail;
  }

  if (pathname.startsWith("/policy-lens/") && pathname !== "/policy-lens/compare") {
    trail.push({ label: "PolicyLens", href: "/policy-lens" });
    trail.push({ label: "Document Workbench" });
    return trail;
  }

  return trail;
}
