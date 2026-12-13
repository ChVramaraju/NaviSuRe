import type { Metadata } from "next";
import { RegisterExperience } from "@/features/auth/register/RegisterExperience";

export const metadata: Metadata = {
  title: "Create Account — NaviSuRe",
  description:
    "Create your private NaviSuRe account to start life-insurance protection needs discovery, PolicyLens evidence analysis, and human advisory.",
};

export default function RegisterPage() {
  return <RegisterExperience />;
}
