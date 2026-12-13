import {
  Activity,
  BarChart3,
  Bot,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  Cpu,
  FileSearch,
  GitBranch,
  Inbox,
  LayoutDashboard,
  Lock,
  MailCheck,
  ScrollText,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

export type AdminNavGroup = "hub" | "people" | "catalog" | "platform";

export interface AdminNavItem {
  id: string;
  href:
    | "/admin"
    | "/admin/analytics"
    | "/admin/advisors"
    | "/admin/customers"
    | "/admin/appointments"
    | "/admin/feedback"
    | "/admin/insurers"
    | "/admin/products"
    | "/admin/rules"
    | "/admin/ingestion"
    | "/admin/recommendations"
    | "/admin/models"
    | "/admin/monitoring"
    | "/admin/consent"
    | "/admin/communications"
    | "/admin/audit"
    | "/admin/rbac"
    | "/admin/settings";
  group: AdminNavGroup;
  icon: LucideIcon;
  adminOnlyMutation?: boolean;
  labelKey:
    | "navCommandCentre"
    | "navAnalytics"
    | "navAdvisors"
    | "navCustomers"
    | "navAppointments"
    | "navFeedback"
    | "navInsurers"
    | "navProducts"
    | "navRules"
    | "navIngestion"
    | "navRecommendations"
    | "navModels"
    | "navMonitoring"
    | "navConsent"
    | "navCommunications"
    | "navAudit"
    | "navRbac"
    | "navSettings";
}

export const ADMIN_NAV_GROUPS: ReadonlyArray<{
  key: AdminNavGroup;
  labelKey: "groupHub" | "groupPeople" | "groupCatalog" | "groupPlatform";
}> = [
  { key: "hub", labelKey: "groupHub" },
  { key: "people", labelKey: "groupPeople" },
  { key: "catalog", labelKey: "groupCatalog" },
  { key: "platform", labelKey: "groupPlatform" },
];

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  { id: "command", href: "/admin", group: "hub", icon: LayoutDashboard, labelKey: "navCommandCentre" },
  { id: "analytics", href: "/admin/analytics", group: "hub", icon: BarChart3, labelKey: "navAnalytics" },
  { id: "advisors", href: "/admin/advisors", group: "people", icon: UserCheck, labelKey: "navAdvisors" },
  { id: "customers", href: "/admin/customers", group: "people", icon: Users, labelKey: "navCustomers" },
  { id: "appointments", href: "/admin/appointments", group: "people", icon: CalendarClock, labelKey: "navAppointments" },
  { id: "feedback", href: "/admin/feedback", group: "people", icon: Inbox, labelKey: "navFeedback" },
  { id: "insurers", href: "/admin/insurers", group: "catalog", icon: Building2, labelKey: "navInsurers" },
  { id: "products", href: "/admin/products", group: "catalog", icon: BriefcaseBusiness, labelKey: "navProducts" },
  { id: "rules", href: "/admin/rules", group: "catalog", icon: GitBranch, labelKey: "navRules" },
  { id: "ingestion", href: "/admin/ingestion", group: "catalog", icon: FileSearch, labelKey: "navIngestion" },
  { id: "recommendations", href: "/admin/recommendations", group: "catalog", icon: Bot, labelKey: "navRecommendations" },
  { id: "models", href: "/admin/models", group: "platform", icon: Cpu, labelKey: "navModels" },
  { id: "monitoring", href: "/admin/monitoring", group: "platform", icon: Activity, labelKey: "navMonitoring" },
  { id: "consent", href: "/admin/consent", group: "platform", icon: ShieldCheck, labelKey: "navConsent" },
  { id: "communications", href: "/admin/communications", group: "platform", icon: MailCheck, labelKey: "navCommunications" },
  { id: "audit", href: "/admin/audit", group: "platform", icon: ScrollText, labelKey: "navAudit" },
  { id: "rbac", href: "/admin/rbac", group: "platform", icon: Lock, adminOnlyMutation: true, labelKey: "navRbac" },
  { id: "settings", href: "/admin/settings", group: "platform", icon: Settings, adminOnlyMutation: true, labelKey: "navSettings" },
];
