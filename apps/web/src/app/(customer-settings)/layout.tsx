import type { ReactNode } from "react";
import { CustomerSettingsShell } from "@/features/customer/components/settings/CustomerSettingsShell";
import { getNaviSureService, getServiceMode } from "@/services/service-provider";

export default async function CustomerSettingsGroupLayout({
  children,
}: {
  children: ReactNode;
}) {
  const service = getNaviSureService();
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
