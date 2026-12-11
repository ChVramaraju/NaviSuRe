import { StageShellPlaceholder } from "@/components/shared/stage-shell-placeholder";
import { getNaviSureService } from "@/services/service-provider";

export default async function CustomerDashboardShellPage() {
  const service = getNaviSureService();
  const [profile, runs, products] = await Promise.all([
    service.getDiscoveryProfile(),
    service.listCalculationRuns(),
    service.listSyntheticProducts(),
  ]);
  const latestRun = runs[0];

  return (
    <StageShellPlaceholder
      requirementIds={["PROD-006", "FIN-001", "PROD-003"]}
      stageLabel="Stage F0 Shell (F2–F5 Planned)"
      roleScope="Customer"
      title="Customer Workspace Foundation"
      summary={`Connected to ${service.mode} adapter (${profile.dataOrigin}). Sample synthetic fixture loaded: ${profile.completionPercent}% discovery completion, ${products.length} labelled synthetic insurance products, and deterministic fixture gap INR ${latestRun?.protectionGapInr.toLocaleString("en-IN") ?? "0"} (engine ${latestRun?.provenance.engineVersion ?? "mock"}).`}
      blockedOn="Full customer dashboard, discovery, FutureShield, PolicyLens, unified AI, and Voice UI will be built in Stages F2–F5."
      nextLinks={[{ href: "/", label: "Public Shell" }]}
    />
  );
}
