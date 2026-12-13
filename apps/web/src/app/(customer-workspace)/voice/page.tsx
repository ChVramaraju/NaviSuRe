import { VoiceSessionsExperience } from "@/features/unified-advisor/components/VoiceSessionsExperience";
import { getServiceMode } from "@/services/service-provider";

export default function VoiceSessionsPage() {
  const serviceMode = getServiceMode();
  return <VoiceSessionsExperience serviceMode={serviceMode} />;
}
