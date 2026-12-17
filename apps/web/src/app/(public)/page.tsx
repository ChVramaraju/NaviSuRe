import { IntroGate } from "@/features/introduction/components/IntroGate";
import { LandingPageExperience } from "@/features/landing/LandingPageExperience";

export default function PublicLandingPage() {
  return (
    <div className="pt-3 sm:pt-4 [&>div>div:first-child]:px-4 sm:[&>div>div:first-child]:px-6">
      <IntroGate>
        <LandingPageExperience />
      </IntroGate>
    </div>
  );
}
