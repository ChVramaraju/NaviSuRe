import type { Metadata } from "next";
import { PolicyLensLandingExperience } from "@/features/policylens/components/PolicyLensLandingExperience";
import { getServiceMode } from "@/services/service-provider";

export const metadata: Metadata = {
  title: "PolicyLens Document Intelligence | NaviSuRe",
  description:
    "Upload PDF or DOCX insurance documents, inspect 4-layer verbatim vs AI analysis, verify marketing claims, and escalate for human review.",
};

export default function PolicyLensPage() {
  return <PolicyLensLandingExperience serviceMode={getServiceMode()} />;
}
