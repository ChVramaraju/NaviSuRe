import type { ReactNode } from "react";
import { DiscoveryWorkspaceShell } from "@/features/insurance-discovery/components/DiscoveryWorkspaceShell";
import { getServiceMode } from "@/services/service-provider";
import { getServerNaviSureService } from "@/services/server-service-provider";

export default async function CustomerDiscoveryGroupLayout({
  children,
}: {
  children: ReactNode;
}) {
  const service = getServerNaviSureService();
  const serviceMode = getServiceMode();
  const session = await service.getCurrentSession();

  return (
    <DiscoveryWorkspaceShell serviceMode={serviceMode} session={session}>
      {children}
    </DiscoveryWorkspaceShell>
  );
}
