import { NotificationInboxExperience } from "@/features/notifications/components/NotificationInboxExperience";
import { getServiceMode } from "@/services/service-provider";

export default function NotificationsInboxPage() {
  const serviceMode = getServiceMode();
  return <NotificationInboxExperience serviceMode={serviceMode} />;
}
