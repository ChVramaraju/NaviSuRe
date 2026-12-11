import { StageShellPlaceholder } from "@/components/shared/stage-shell-placeholder";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { getNaviSureService } from "@/services/service-provider";

export default async function AdminDashboardShellPage() {
  const service = getNaviSureService();
  const [models, voiceStatus, authCaps] = await Promise.all([
    service.listModelHealth(),
    service.getVoiceProviderStatus(),
    service.getAuthCapabilities(),
  ]);

  return (
    <div className="space-y-6">
      <StageShellPlaceholder
        requirementIds={["OPS-002", "OPS-003"]}
        stageLabel="Stage F0 Shell (F7 Planned)"
        roleScope="Admin / Operations"
        title="Administrator & Operations Foundation"
        summary={`Admin RBAC route group initialized. Tracks all ${models.length} mandatory Hugging Face registry targets (currently reported truthfully as not_deployed).`}
        blockedOn="Full admin queues, audit logs, ingestion monitors, analytics, and server-side RBAC enforcement build in Stages F7–F8."
      />

      <Card className="mx-auto max-w-3xl">
        <CardHeader>
          <CardTitle className="text-base">Environment & Integration Readiness (Stage F0)</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <StatusBadge tone="success">Typed Service Contracts Ready</StatusBadge>
          <StatusBadge tone="warning">Mock Adapter Active (Synthetic Data Only)</StatusBadge>
          <StatusBadge tone="error">
            Voice Provider: {voiceStatus.providerConfigured ? "Connected" : "Not Connected"}
          </StatusBadge>
          <StatusBadge tone="info">
            WhatsApp OTP: {authCaps.whatsappOtp.enabled ? "Verified" : "Pending Verification"}
          </StatusBadge>
        </CardContent>
      </Card>
    </div>
  );
}
