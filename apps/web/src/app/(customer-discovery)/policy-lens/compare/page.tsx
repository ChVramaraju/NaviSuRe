import type { Metadata } from "next";
import { PolicyComparisonExperience } from "@/features/policylens/components/PolicyComparisonExperience";
import { getServiceMode } from "@/services/service-provider";

export const metadata: Metadata = {
  title: "Compare Policy Documents | NaviSuRe PolicyLens",
  description:
    "Compare two extracted policy documents across benefits, exclusions, portability conflicts, and unverified clauses.",
};

export default function PolicyLensComparePage() {
  return <PolicyComparisonExperience serviceMode={getServiceMode()} />;
}
