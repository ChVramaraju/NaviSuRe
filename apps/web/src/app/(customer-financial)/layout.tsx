import type { ReactNode } from "react";
import { FinancialWorkspaceShell } from "@/features/financial-intelligence/components/FinancialWorkspaceShell";
import { getNaviSureService, getServiceMode } from "@/services/service-provider";

export default async function CustomerFinancialGroupLayout({
  children,
}: {
  children: ReactNode;
}) {
  const service = getNaviSureService();
  const serviceMode = getServiceMode();
  const session = await service.getCurrentSession();

  return (
    <FinancialWorkspaceShell serviceMode={serviceMode} session={session}>
      {children}
    </FinancialWorkspaceShell>
  );
}

