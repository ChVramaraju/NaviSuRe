import { UnifiedAiAdvisorExperience } from "@/features/unified-advisor/components/UnifiedAiAdvisorExperience";
import { getServiceMode } from "@/services/service-provider";

export default function UnifiedAiAdvisorPage() {
  const serviceMode = getServiceMode();
  return <UnifiedAiAdvisorExperience serviceMode={serviceMode} />;
}
