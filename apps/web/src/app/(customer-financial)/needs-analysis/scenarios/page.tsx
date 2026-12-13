import type { Metadata } from "next";
import { ScenariosAffordabilityExperience } from "@/features/financial-intelligence/components/ScenariosAffordabilityExperience";
import { getServiceMode } from "@/services/service-provider";

export const metadata: Metadata = {
  title: "Scenarios & Affordability | NaviSuRe",
  description:
    "Compare policy tenures, residual protection gaps, and indicative premium affordability bands transparently.",
};

export default function ScenariosAffordabilityPage() {
  return <ScenariosAffordabilityExperience serviceMode={getServiceMode()} />;
}

