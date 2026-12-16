import type { ReactNode } from "react";
import { FinancialWorkspaceShell } from "@/features/financial-intelligence/components/FinancialWorkspaceShell";
import { getServiceMode } from "@/services/service-provider";
import { getServerNaviSureService } from "@/services/server-service-provider";

export default async function CustomerFinancialGroupLayout({
  children,
}: {
  children: ReactNode;
}) {
  const service = getServerNaviSureService();
  const serviceMode = getServiceMode();
  const session = await service.getCurrentSession();

  return (
    <FinancialWorkspaceShell serviceMode={serviceMode} session={session}>
      {children}
    </FinancialWorkspaceShell>
  );
}

