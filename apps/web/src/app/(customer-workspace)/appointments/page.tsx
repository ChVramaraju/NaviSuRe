import { getServiceMode } from "@/services/service-provider";
import { AppointmentsExperience } from "@/features/advisor-connection/components/AppointmentsExperience";

export default function AppointmentsPage() {
  const serviceMode = getServiceMode();
  return <AppointmentsExperience serviceMode={serviceMode} />;
}
