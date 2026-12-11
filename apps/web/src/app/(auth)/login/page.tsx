import { StageShellPlaceholder } from "@/components/shared/stage-shell-placeholder";

export default function LoginShellPage() {
  return (
    <StageShellPlaceholder
      requirementIds={["SEC-001", "SEC-002"]}
      stageLabel="Stage F0 Shell (F1 Auth Visuals Deferred)"
      roleScope="Public / Unauthenticated"
      title="Authentication & Identity Entry Shell"
      summary="Typed Zod auth schemas (email/password, OTP, registration), Supabase SSR browser helper, and capability gates (including WhatsApp OTP disabled until provider verification) are wired in Stage F0."
      blockedOn="Awaiting review of user-supplied login-page visual reference before implementing final Stage F1 authentication UI."
      nextLinks={[
        { href: "/register", label: "Register Shell (/register)" },
        { href: "/", label: "Back to Public Shell" },
      ]}
    />
  );
}
