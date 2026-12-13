import { SecuritySettingsPanel } from "@/features/customer/components/settings/SecuritySettingsPanel";
import { getServiceMode } from "@/services/service-provider";

export default function SecuritySettingsPage() {
  const serviceMode = getServiceMode();
  return <SecuritySettingsPanel serviceMode={serviceMode} />;
}
