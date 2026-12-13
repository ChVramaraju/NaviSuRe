import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return <AppShell sectionLabel="Customer Workspace">{children}</AppShell>;
}
