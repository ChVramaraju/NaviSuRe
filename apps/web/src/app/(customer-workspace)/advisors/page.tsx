import { getServiceMode } from "@/services/service-provider";
import { AdvisorDiscoveryExperience } from "@/features/advisor-connection/components/AdvisorDiscoveryExperience";

export default function AdvisorsPage() {
  const serviceMode = getServiceMode();
  return <AdvisorDiscoveryExperience serviceMode={serviceMode} />;
}
