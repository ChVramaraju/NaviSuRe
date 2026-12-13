import type { Metadata } from "next";
import { FutureShieldExperience } from "@/features/financial-intelligence/components/FutureShieldExperience";
import { getServiceMode } from "@/services/service-provider";

export const metadata: Metadata = {
  title: "FutureShield Life-Event Simulator | NaviSuRe",
  description:
    "Explore hypothetical income and expense shock scenarios with honest non-forecast disclosures.",
};

export default function FutureShieldPage() {
  return <FutureShieldExperience serviceMode={getServiceMode()} />;
}

