import type { ReactNode } from "react";
import { CustomerSettingsShell } from "@/features/customer/components/settings/CustomerSettingsShell";
import { getServiceMode } from "@/services/service-provider";
import { getServerNaviSureService } from "@/services/server-service-provider";

export default async function CustomerSettingsGroupLayout({
  children,
}: {
  children: ReactNode;
}) {
  const service = getServerNaviSureService();
  const serviceMode = getServiceMode();

  const [session, voiceStatus, notificationPrefs] = await Promise.all([
    service.getCurrentSession(),
    service.getVoiceProviderStatus(),
    service.getNotificationPreferences(),
  ]);

  return (
    <CustomerSettingsShell
      serviceMode={serviceMode}
      session={session}
      initialCapabilities={{ voiceStatus, notificationPreferences: notificationPrefs }}
    >
      {children}
    </CustomerSettingsShell>
  );
}
