import type { ReactNode } from "react";
import { AdminWorkspaceShell } from "@/features/admin-portal/components/AdminWorkspaceShell";
import { getServerNaviSureService } from "@/services/server-service-provider";
import { getServiceMode } from "@/services/service-provider";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const ssrSession =
    getServiceMode() === "live"
      ? await getServerNaviSureService()
          .getCurrentSession()
          .catch(() => null)
      : null;

  return <AdminWorkspaceShell initialSession={ssrSession}>{children}</AdminWorkspaceShell>;
}
