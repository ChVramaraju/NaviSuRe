import { AdvisorVoiceExperience } from "@/features/advisor-portal/components/AdvisorVoiceExperience";
import { getServiceMode } from "@/services/service-provider";

export default function AdvisorVoicePage() {
  return <AdvisorVoiceExperience serviceMode={getServiceMode()} />;
}
