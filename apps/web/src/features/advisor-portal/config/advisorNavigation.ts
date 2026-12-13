import {
  Activity,
  BarChart3,
  Bell,
  Calendar,
  CalendarCheck2,
  ClipboardList,
  Compass,
  FileSearch,
  Inbox,
  LayoutDashboard,
  MessageSquare,
  Mic,
  Settings,
  Sparkles,
  UserCheck,
  UserCog,
  type LucideIcon,
} from "lucide-react";

export type AdvisorNavGroup = "practice" | "scheduling" | "intelligence" | "insights";

export interface AdvisorNavItem {
  id: string;
  href:
    | "/advisor/dashboard"
    | "/advisor/enquiries"
    | "/advisor/onboarding"
    | "/advisor/profile"
    | "/advisor/calendar"
    | "/advisor/appointments"
    | "/advisor/follow-ups"
    | "/advisor/communications"
    | "/advisor/advisory"
    | "/advisor/ai"
    | "/advisor/voice"
    | "/advisor/policylens"
    | "/advisor/analytics"
    | "/advisor/notifications"
    | "/advisor/settings";
  group: AdvisorNavGroup;
  icon: LucideIcon;
  code: string;
  labelKey:
    | "navDashboard"
    | "navEnquiries"
    | "navOnboarding"
    | "navProfile"
    | "navCalendar"
    | "navAppointments"
    | "navFollowUps"
    | "navCommunications"
    | "navAdvisory"
    | "navAi"
    | "navVoice"
    | "navPolicyLens"
    | "navAnalytics"
    | "navNotifications"
    | "navSettings";
}

export const ADVISOR_NAV_GROUPS: ReadonlyArray<{
  key: AdvisorNavGroup;
  titleKey:
    | "groupPractice"
    | "groupScheduling"
    | "groupIntelligence"
    | "groupAccount";
}> = [
  { key: "practice", titleKey: "groupPractice" },
  { key: "scheduling", titleKey: "groupScheduling" },
  { key: "intelligence", titleKey: "groupIntelligence" },
  { key: "insights", titleKey: "groupAccount" },
];

export const ADVISOR_NAV_ITEMS: readonly AdvisorNavItem[] = [
  {
    id: "dashboard",
    href: "/advisor/dashboard",
    group: "practice",
    icon: LayoutDashboard,
    code: "ADV-003",
    labelKey: "navDashboard",
  },
  {
    id: "enquiries",
    href: "/advisor/enquiries",
    group: "practice",
    icon: Inbox,
    code: "ADV-003",
    labelKey: "navEnquiries",
  },
  {
    id: "onboarding",
    href: "/advisor/onboarding",
    group: "practice",
    icon: UserCheck,
    code: "ADV-002",
    labelKey: "navOnboarding",
  },
  {
    id: "profile",
    href: "/advisor/profile",
    group: "practice",
    icon: UserCog,
    code: "ADV-002",
    labelKey: "navProfile",
  },
  {
    id: "calendar",
    href: "/advisor/calendar",
    group: "scheduling",
    icon: Calendar,
    code: "ADV-003",
    labelKey: "navCalendar",
  },
  {
    id: "appointments",
    href: "/advisor/appointments",
    group: "scheduling",
    icon: CalendarCheck2,
    code: "ADV-003",
    labelKey: "navAppointments",
  },
  {
    id: "follow-ups",
    href: "/advisor/follow-ups",
    group: "scheduling",
    icon: ClipboardList,
    code: "ADV-003",
    labelKey: "navFollowUps",
  },
  {
    id: "communications",
    href: "/advisor/communications",
    group: "scheduling",
    icon: MessageSquare,
    code: "OPS-001",
    labelKey: "navCommunications",
  },
  {
    id: "advisory",
    href: "/advisor/advisory",
    group: "intelligence",
    icon: Compass,
    code: "PROD-003",
    labelKey: "navAdvisory",
  },
  {
    id: "ai",
    href: "/advisor/ai",
    group: "intelligence",
    icon: Sparkles,
    code: "AI-001",
    labelKey: "navAi",
  },
  {
    id: "voice",
    href: "/advisor/voice",
    group: "intelligence",
    icon: Mic,
    code: "VOICE-001",
    labelKey: "navVoice",
  },
  {
    id: "policylens",
    href: "/advisor/policylens",
    group: "intelligence",
    icon: FileSearch,
    code: "POL-002",
    labelKey: "navPolicyLens",
  },
  {
    id: "analytics",
    href: "/advisor/analytics",
    group: "insights",
    icon: BarChart3,
    code: "ADV-003",
    labelKey: "navAnalytics",
  },
  {
    id: "notifications",
    href: "/advisor/notifications",
    group: "insights",
    icon: Bell,
    code: "OPS-001",
    labelKey: "navNotifications",
  },
  {
    id: "settings",
    href: "/advisor/settings",
    group: "insights",
    icon: Settings,
    code: "SEC-002",
    labelKey: "navSettings",
  },
] as const;

export const ADVISOR_MOBILE_SUMMARY_CODES = {
  practice: Activity,
};
