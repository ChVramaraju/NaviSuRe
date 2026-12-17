import type { ReactNode } from "react";
import { PublicShell } from "@/features/landing/components/PublicShell";
import { getServiceMode } from "@/services/service-provider";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <PublicShell serviceMode={getServiceMode()}>{children}</PublicShell>;
}
