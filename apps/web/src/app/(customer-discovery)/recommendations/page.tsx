import type { Metadata } from "next";
import { RecommendationsExperience } from "@/features/insurance-discovery/components/RecommendationsExperience";
import { getNaviSureService, getServiceMode } from "@/services/service-provider";

export const metadata: Metadata = {
  title: "Find My Insurance & Suitability | NaviSuRe",
  description:
    "Deterministic eligibility hard filters, explainable ranking factors, consent-gated AI Q&A, and non-recommended disclosures.",
};

export default async function RecommendationsPage() {
  const service = getNaviSureService();
  const serviceMode = getServiceMode();
  const session = await service.getCurrentSession();

  return (
    <RecommendationsExperience
      serviceMode={serviceMode}
      hasLiveAuthSession={Boolean(session)}
    />
  );
}
