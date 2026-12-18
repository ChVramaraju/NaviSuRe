import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AdminWorkspaceShell } from "@/features/admin-portal/components/AdminWorkspaceShell";
import { getServerNaviSureService } from "@/services/server-service-provider";
import { getServiceMode } from "@/services/service-provider";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const isLive = getServiceMode() === "live";
  const ssrSession = isLive
    ? await getServerNaviSureService()
        .getCurrentSession()
        .catch(() => null)
    : null;

  if (isLive) {
    if (!ssrSession?.userId) {
      redirect("/login?next=/admin");
    }
    const role = ssrSession.role;
    const avail = ssrSession.availableRoles ?? [];
    if (role !== "admin" && role !== "ops" && !avail.includes("admin") && !avail.includes("ops")) {
      redirect("/dashboard");
    }
  }

  return <AdminWorkspaceShell initialSession={ssrSession}>{children}</AdminWorkspaceShell>;
}
