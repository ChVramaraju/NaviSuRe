import { StageShellPlaceholder } from "@/components/shared/stage-shell-placeholder";
import { getNaviSureService } from "@/services/service-provider";

export default async function AdvisorDashboardShellPage() {
  const service = getNaviSureService();
  const advisors = await service.listSyntheticAdvisors();

  return (
    <StageShellPlaceholder
      requirementIds={["ADV-001", "ADV-002", "ADV-003"]}
      stageLabel="Stage F0 Shell (F6 Planned)"
      roleScope="Advisor"
      title="Advisor Portal Foundation"
      summary={`Advisor route group initialized. Mock service adapter provides ${advisors.length} labelled synthetic advisors and 409 double-booking conflict contracts ready for Stage F6.`}
      blockedOn="Full advisor calendar, verification status, consented customer briefs, and follow-up flows build in Stage F6 and integrate transactionally in Stage F8."
    />
  );
}
