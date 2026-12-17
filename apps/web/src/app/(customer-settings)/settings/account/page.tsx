import type { Metadata } from "next";
import { AccountSettingsPanel } from "@/features/customer/components/settings/AccountSettingsPanel";

export const metadata: Metadata = {
  title: "Account Settings · NaviSuRe",
  description:
    "Manage customer workspace profile details, appearance & language preferences, and transparent Stage 2 security boundaries.",
};

export default function CustomerAccountSettingsPage() {
  return <AccountSettingsPanel />;
}
