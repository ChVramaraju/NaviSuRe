import type { Metadata } from "next";
import { PolicyAnalysisWorkbench } from "@/features/policylens/components/PolicyAnalysisWorkbench";
import { getServiceMode } from "@/services/service-provider";

export const metadata: Metadata = {
  title: "Policy Analysis Workbench | NaviSuRe PolicyLens",
  description:
    "Inspect verbatim policy clauses, plain-language AI interpretations, conflicts, missing disclosures, and claim verification verdicts.",
};

export default async function PolicyLensDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PolicyAnalysisWorkbench analysisId={id} serviceMode={getServiceMode()} />;
}
