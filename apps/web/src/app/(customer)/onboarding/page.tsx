import type { Metadata } from "next";
import { OnboardingExperience } from "@/features/onboarding/OnboardingExperience";
import { getServiceMode } from "@/services/service-provider";

export const metadata: Metadata = {
  title: "Customer Onboarding · NaviSuRe",
  description:
    "Share your life context at your own pace using guided text forms or voice and text conversation with NaviSuRe.",
};

export default function CustomerOnboardingPage() {
  return <OnboardingExperience serviceMode={getServiceMode()} />;
}
