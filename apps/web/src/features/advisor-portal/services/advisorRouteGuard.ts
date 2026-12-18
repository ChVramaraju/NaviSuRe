import type { AuthSession } from "@navisure/shared-types";

export const ADVISOR_ONBOARDING_PATH = "/advisor/onboarding";

/**
 * Pure server/test authorization helper for routes under the `(advisor)` layout group.
 * - Unauthenticated users are redirected to `/login`.
 * - Authenticated customers may access `/advisor/onboarding` (exact path only) to apply.
 * - All other `/advisor/*` pages strictly require `advisor` or `admin` role.
 * - Missing/unknown pathname fails closed to requiring `advisor` or `admin`.
 */
export function evaluateAdvisorRouteAccess(
  session: AuthSession | null,
  pathname: string | null | undefined,
): { allow: true } | { allow: false; redirectTo: string } {
  const normalizedPath = (pathname ?? "").split("?")[0]?.replace(/\/+$/, "") || "";
  if (!session?.userId) {
    const target =
      normalizedPath === ADVISOR_ONBOARDING_PATH ? ADVISOR_ONBOARDING_PATH : "/advisor/dashboard";
    return { allow: false, redirectTo: `/login?next=${encodeURIComponent(target)}` };
  }

  if (normalizedPath === ADVISOR_ONBOARDING_PATH) {
    return { allow: true };
  }

  const avail = session.availableRoles ?? [];
  const isAdvisorOrAdmin =
    session.role === "advisor" ||
    session.role === "admin" ||
    avail.includes("advisor") ||
    avail.includes("admin");
  if (!isAdvisorOrAdmin) {
    return { allow: false, redirectTo: "/dashboard" };
  }
  return { allow: true };
}
