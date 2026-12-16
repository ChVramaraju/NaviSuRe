import type { ReactNode } from "react";
import { AdvisorWorkspaceShell } from "@/features/advisor-portal/components/AdvisorWorkspaceShell";
import { getServerNaviSureService } from "@/services/server-service-provider";
import { getServiceMode } from "@/services/service-provider";

export default async function AdvisorLayout({ children }: { children: ReactNode }) {
  const ssrSession =
    getServiceMode() === "live"
      ? await getServerNaviSureService()
          .getCurrentSession()
          .catch(() => null)
      : null;

  return <AdvisorWorkspaceShell initialSession={ssrSession}>{children}</AdvisorWorkspaceShell>;
}
