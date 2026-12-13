import type { Metadata } from "next";
import { PlanComparisonExperience } from "@/features/insurance-discovery/components/PlanComparisonExperience";
import { getServiceMode } from "@/services/service-provider";

export const metadata: Metadata = {
  title: "Compare Life Insurance Plans | NaviSuRe",
  description:
    "Compare 1 to 4 shortlisted life insurance plans side-by-side with explicit Unknown / Not Verified provenance markers.",
};

export default function ComparePlansPage() {
  return <PlanComparisonExperience serviceMode={getServiceMode()} />;
}
