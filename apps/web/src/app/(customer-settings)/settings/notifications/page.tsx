import { NotificationSettingsPanel } from "@/features/notifications/components/NotificationSettingsPanel";
import { getServiceMode } from "@/services/service-provider";

export default function NotificationSettingsPage() {
  const serviceMode = getServiceMode();
  return <NotificationSettingsPanel serviceMode={serviceMode} />;
}
