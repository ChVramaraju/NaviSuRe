import { AdvisorAiExperience } from "@/features/advisor-portal/components/AdvisorAiExperience";
import { getServiceMode } from "@/services/service-provider";

export default function AdvisorAiPage() {
  return <AdvisorAiExperience serviceMode={getServiceMode()} />;
}
