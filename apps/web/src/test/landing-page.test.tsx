import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FutureShieldPreview } from "@/features/landing/components/FutureShieldPreview";
import { NeedsDiscoveryExplorer } from "@/features/landing/components/NeedsDiscoveryExplorer";
import { PolicyLensPreview } from "@/features/landing/components/PolicyLensPreview";
import { LandingPageExperience } from "@/features/landing/LandingPageExperience";
import { AdvisorConnectionSection } from "@/features/landing/sections/AdvisorConnectionSection";
import { HowItWorksSection } from "@/features/landing/sections/HowItWorksSection";

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt?: string; src?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element -- lightweight image stub in jsdom unit test
    <img alt={alt ?? ""} src={src ?? ""} />
  ),
}));

describe("Stage F1.3 LandingPageExperience & Interactive Demos", () => {
  it("renders all 9 product sections with genuine non-insurer clarity and interactive hero bridge", async () => {
    const user = userEvent.setup();
    const { container } = render(<LandingPageExperience />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Protect What Matters. Understand What Comes Next.",
      }),
    ).toBeInTheDocument();

    for (const id of [
      "hero",
      "about",
      "features",
      "futureshield",
      "policylens",
      "how-it-works",
      "trust",
      "advisor-connect",
      "cta",
    ]) {
      expect(container.querySelector(`#${id}`)).not.toBeNull();
    }

    const heroBridge = screen.getByTestId("hero-protection-bridge");
    expect(within(heroBridge).getByText("₹1.25 Cr")).toBeInTheDocument();

    await user.click(within(heroBridge).getByRole("button", { name: "Growing Household" }));
    expect(await within(heroBridge).findByText("₹1.80 Cr")).toBeInTheDocument();
  }, 15_000);

  it("updates NeedsDiscoveryExplorer and FutureShieldPreview interactively with animated numbers", async () => {
    const user = userEvent.setup();
    render(
      <>
        <NeedsDiscoveryExplorer />
        <FutureShieldPreview />
      </>,
    );

    const discovery = screen.getByTestId("needs-discovery-explorer");
    expect(within(discovery).getByText("₹1.13 Cr")).toBeInTheDocument();

    await user.click(within(discovery).getByRole("button", { name: "Human Life Value" }));
    expect(await within(discovery).findByText("₹98 L")).toBeInTheDocument();

    await user.click(
      within(discovery).getByRole("button", { name: /Dependent Parent Support Fund/i }),
    );
    expect(await within(discovery).findByText("₹1.13 Cr")).toBeInTheDocument();

    const futureShield = screen.getByTestId("futureshield-simulator");
    expect(within(futureShield).getByText("₹8k")).toBeInTheDocument();

    await user.click(within(futureShield).getByRole("button", { name: "Reset to Baseline" }));
    expect(await within(futureShield).findByText("₹58k")).toBeInTheDocument();
  }, 15_000);

  it("updates PolicyLensPreview, HowItWorksSection, and AdvisorConnectionSection interactively", async () => {
    const user = userEvent.setup();
    render(
      <>
        <PolicyLensPreview />
        <HowItWorksSection />
        <AdvisorConnectionSection />
      </>,
    );

    const policyLens = screen.getByTestId("policylens-workbench");
    expect(within(policyLens).getByText("Supported")).toBeInTheDocument();

    await user.click(within(policyLens).getByRole("tab", { name: "Ambiguous Clause" }));
    expect(await within(policyLens).findByText("Unknown — Human Review")).toBeInTheDocument();
    expect(
      await within(policyLens).findByText(/Terms like 'satisfactory evidence' and 'prevailing rates'/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /04.*Explore & Evaluate Options/i }));
    expect(await screen.findByText(/Step 04 · Evidence-backed clarity/i)).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /Connect With an Advisor/i })).toHaveAttribute(
      "href",
      "/register?intent=advisor",
    );
  });
});
