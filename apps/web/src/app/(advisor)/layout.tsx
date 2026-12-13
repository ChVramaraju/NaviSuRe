import type { ReactNode } from "react";
import { AdvisorWorkspaceShell } from "@/features/advisor-portal/components/AdvisorWorkspaceShell";

export default function AdvisorLayout({ children }: { children: ReactNode }) {
  return <AdvisorWorkspaceShell>{children}</AdvisorWorkspaceShell>;
}
