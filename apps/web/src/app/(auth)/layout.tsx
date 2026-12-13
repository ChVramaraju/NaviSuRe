import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <AppShell sectionLabel="Authentication">{children}</AppShell>;
}
