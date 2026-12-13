import type { ReactNode } from "react";
import { CustomerPortalShell } from "@/features/customer/components/CustomerPortalShell";
import { getNaviSureService, getServiceMode } from "@/services/service-provider";

export default async function CustomerWorkspacePortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  const service = getNaviSureService();
  const serviceMode = getServiceMode();
  const session = await service.getCurrentSession();

  return (
    <CustomerPortalShell serviceMode={serviceMode} session={session}>
      {children}
    </CustomerPortalShell>
  );
}
