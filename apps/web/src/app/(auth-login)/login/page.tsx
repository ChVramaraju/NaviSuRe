import type { Metadata } from "next";
import { LoginExperience } from "@/features/auth/components/LoginExperience";

export const metadata: Metadata = {
  title: "Sign In — NaviSuRe",
  description:
    "Sign in to NaviSuRe to continue your family financial protection needs discovery, PolicyLens document analysis, and advisor appointments.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ auth_error?: string; next?: string }>;
}) {
  const params = await searchParams;
  return (
    <LoginExperience
      initialAuthError={params.auth_error ?? null}
      initialNextPath={params.next ?? null}
    />
  );
}
