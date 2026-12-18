import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AdvisorWorkspaceShell } from "@/features/advisor-portal/components/AdvisorWorkspaceShell";
import { evaluateAdvisorRouteAccess } from "@/features/advisor-portal/services/advisorRouteGuard";
import { getServerNaviSureService } from "@/services/server-service-provider";
import { getServiceMode } from "@/services/service-provider";

export default async function AdvisorLayout({ children }: { children: ReactNode }) {
  const isLive = getServiceMode() === "live";
  const ssrSession = isLive
    ? await getServerNaviSureService()
        .getCurrentSession()
        .catch(() => null)
    : null;

  if (isLive) {
    const hdrs = await headers();
    const pathname = hdrs.get("x-navisure-pathname");
    const decision = evaluateAdvisorRouteAccess(ssrSession, pathname);
    if (!decision.allow) {
      redirect(decision.redirectTo);
    }
  }

  return <AdvisorWorkspaceShell initialSession={ssrSession}>{children}</AdvisorWorkspaceShell>;
}
