import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";

export default function AdvisorLayout({ children }: { children: ReactNode }) {
  return <AppShell sectionLabel="Advisor Portal">{children}</AppShell>;
}
