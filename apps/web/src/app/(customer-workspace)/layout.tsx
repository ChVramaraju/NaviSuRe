import type { ReactNode } from "react";
import { CustomerPortalShell } from "@/features/customer/components/CustomerPortalShell";
import { getServiceMode } from "@/services/service-provider";
import { getServerNaviSureService } from "@/services/server-service-provider";

export default async function CustomerWorkspacePortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  const service = getServerNaviSureService();
  const serviceMode = getServiceMode();
  const session = await service.getCurrentSession();

  return (
    <CustomerPortalShell serviceMode={serviceMode} session={session}>
      {children}
    </CustomerPortalShell>
  );
}
