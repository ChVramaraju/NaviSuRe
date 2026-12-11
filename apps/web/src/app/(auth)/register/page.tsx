import { StageShellPlaceholder } from "@/components/shared/stage-shell-placeholder";

export default function RegisterShellPage() {
  return (
    <StageShellPlaceholder
      requirementIds={["SEC-001", "SEC-003"]}
      stageLabel="Stage F0 Shell (F1 Auth Visuals Deferred)"
      roleScope="Public / Unauthenticated"
      title="Registration & Privacy Notice Shell"
      summary="Account registration, consent acknowledgement, and Supabase auth adapter contracts are scaffolded for Stage F1/F2."
      blockedOn="Awaiting login/auth visual reference review (Stage F1) and live Supabase project keys (Stage F8)."
      nextLinks={[{ href: "/login", label: "Login Shell (/login)" }]}
    />
  );
}
