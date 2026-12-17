import { LandingMotionProvider } from "./motion/landingMotion";
import { AboutSection } from "./sections/AboutSection";
import { AdvisorConnectionSection } from "./sections/AdvisorConnectionSection";
import { DiscoveryNeedsSection } from "./sections/DiscoveryNeedsSection";
import { FinalCtaSection } from "./sections/FinalCtaSection";
import { FutureShieldSection } from "./sections/FutureShieldSection";
import { HeroSection } from "./sections/HeroSection";
import { HowItWorksSection } from "./sections/HowItWorksSection";
import { PolicyLensSection } from "./sections/PolicyLensSection";
import { TrustTransparencySection } from "./sections/TrustTransparencySection";

/**
 * Cohesive Stage F1.3 narrative landing journey composing all 9 approved
 * NaviSuRe sections under unified reduced-motion-safe MotionConfig choreography.
 */
export function LandingPageExperience() {
  return (
    <LandingMotionProvider>
      <div className="w-full">
        <HeroSection />
        <AboutSection />
        <DiscoveryNeedsSection />
        <FutureShieldSection />
        <PolicyLensSection />
        <HowItWorksSection />
        <TrustTransparencySection />
        <AdvisorConnectionSection />
        <FinalCtaSection />
      </div>
    </LandingMotionProvider>
  );
}
