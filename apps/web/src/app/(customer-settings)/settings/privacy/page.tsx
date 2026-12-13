import type { Metadata } from "next";
import { PrivacyRightsPanel } from "@/features/customer/components/settings/PrivacyRightsPanel";

export const metadata: Metadata = {
  title: "Privacy & Data Rights · NaviSuRe",
  description:
    "Manage consent grant and revocation ledger, generate a partial Local Preview JSON export, and test safeguarded deletion controls.",
};

export default function CustomerPrivacyPage() {
  return <PrivacyRightsPanel />;
}
