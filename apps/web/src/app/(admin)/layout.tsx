import type { ReactNode } from "react";
import { AdminWorkspaceShell } from "@/features/admin-portal/components/AdminWorkspaceShell";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminWorkspaceShell>{children}</AdminWorkspaceShell>;
}
