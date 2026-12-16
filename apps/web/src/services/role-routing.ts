import type { AppRole } from "@navisure/shared-config";

export function isSafeInternalPath(rawPath: string | null | undefined): rawPath is string {
  return Boolean(
    rawPath &&
      rawPath.startsWith("/") &&
      !rawPath.startsWith("//") &&
      !rawPath.startsWith("/\\"),
  );
}

export function resolveDefaultRouteForRole(role: AppRole | string | null | undefined): string {
  if (role === "admin" || role === "ops") return "/admin";
  if (role === "advisor") return "/advisor/dashboard";
  return "/dashboard";
}

export function normalizeAvailableRoles(
  primaryRole: AppRole,
  rawRoles?: Array<AppRole | string> | null,
): AppRole[] {
  const order: AppRole[] = ["admin", "ops", "advisor", "customer"];
  const valid = new Set<AppRole>();
  for (const r of rawRoles ?? []) {
    if (order.includes(r as AppRole)) valid.add(r as AppRole);
  }
  valid.add(primaryRole);
  return order.filter((r) => valid.has(r));
}

export function canAccessAdminWorkspace(
  role: AppRole | null | undefined,
  availableRoles?: AppRole[] | null,
): boolean {
  if (role === "admin" || role === "ops") return true;
  if (!availableRoles) return false;
  return availableRoles.includes("admin") || availableRoles.includes("ops");
}

export function canAccessAdvisorWorkspace(
  role: AppRole | null | undefined,
  availableRoles?: AppRole[] | null,
): boolean {
  if (role === "advisor" || role === "admin") return true;
  if (!availableRoles) return false;
  return availableRoles.includes("advisor") || availableRoles.includes("admin");
}

export function resolvePostAuthDestination(params: {
  nextPath?: string | null;
  role: AppRole | string | null | undefined;
  availableRoles?: AppRole[] | null;
}): string {
  const normalizedRole: AppRole =
    params.role === "admin" || params.role === "ops" || params.role === "advisor"
      ? params.role
      : "customer";
  const roles = normalizeAvailableRoles(normalizedRole, params.availableRoles);
  const defaultRoute = resolveDefaultRouteForRole(normalizedRole);

  if (!isSafeInternalPath(params.nextPath)) {
    return defaultRoute;
  }

  const candidate = params.nextPath;
  const pathnameOnly = candidate.split("?")[0]?.split("#")[0] ?? candidate;

  if (
    pathnameOnly === "/" ||
    pathnameOnly === "/login" ||
    pathnameOnly === "/register" ||
    pathnameOnly === "/verify-otp"
  ) {
    return defaultRoute;
  }

  if (pathnameOnly === "/admin" || pathnameOnly.startsWith("/admin/")) {
    return canAccessAdminWorkspace(normalizedRole, roles) ? candidate : defaultRoute;
  }

  if (pathnameOnly === "/advisor" || pathnameOnly.startsWith("/advisor/")) {
    return canAccessAdvisorWorkspace(normalizedRole, roles) ? candidate : defaultRoute;
  }

  return candidate;
}

export function getWorkspaceLinksForRoles(availableRoles?: AppRole[] | null): Array<{
  role: AppRole;
  label: string;
  href: string;
  description: string;
}> {
  const roles = availableRoles && availableRoles.length > 0 ? availableRoles : (["customer"] as AppRole[]);
  const links: Array<{ role: AppRole; label: string; href: string; description: string }> = [];
  if (roles.includes("admin") || roles.includes("ops")) {
    links.push({
      role: roles.includes("admin") ? "admin" : "ops",
      label: "Admin Command Centre",
      href: "/admin",
      description: "Platform governance, advisor approvals, PolicyLens & ML registry",
    });
  }
  if (roles.includes("advisor")) {
    links.push({
      role: "advisor",
      label: "Advisor Portal",
      href: "/advisor/dashboard",
      description: "Consultations, consented customer briefs & availability",
    });
  }
  if (roles.includes("customer")) {
    links.push({
      role: "customer",
      label: "Customer Workspace",
      href: "/dashboard",
      description: "Personal discovery, FutureShield & life protection comparison",
    });
  }
  return links;
}
