import type { Metadata } from "next";
import { NeedsAnalysisExperience } from "@/features/financial-intelligence/components/NeedsAnalysisExperience";
import { getServiceMode } from "@/services/service-provider";

export const metadata: Metadata = {
  title: "Financial Needs Analysis | NaviSuRe",
  description:
    "Compare Human Life Value, Needs Approach coverage, eligible liquid offsets, assumptions, and calculation history.",
};

export default function NeedsAnalysisPage() {
  return <NeedsAnalysisExperience serviceMode={getServiceMode()} />;
}

