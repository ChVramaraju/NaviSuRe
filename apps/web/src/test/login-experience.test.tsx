import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import enMessages from "../../messages/en.json";
import { LoginExperience } from "@/features/auth/components/LoginExperience";
import { LoginAmbientCanvas } from "@/features/auth/components/LoginAmbientCanvas";
import { LoginParticleOverlay } from "@/features/auth/components/LoginParticleOverlay";
import {
  ILLUSTRATION_ANCHORS,
  buildLoginParticleBuffers,
  getLoginParticleBudget,
} from "@/features/auth/engine/loginParticleField";
import { MOCK_AUTH_CAPABILITIES } from "@/services/mock-data";

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

describe("Stage F2 Login Experience & Illustration-Integrated Particles", () => {
  it("generates bounded illustration-aligned particle buffers across responsive budgets", () => {
    expect(getLoginParticleBudget(390)).toBe(700);
    expect(getLoginParticleBudget(768)).toBe(1150);
    expect(getLoginParticleBudget(1440)).toBe(1650);

    const desktop = buildLoginParticleBuffers(1650);
    expect(desktop.count).toBe(1650);
    expect(desktop.positions).toHaveLength(1650 * 3);
    expect(desktop.targets).toHaveLength(1650 * 3);
    expect(desktop.params).toHaveLength(1650 * 4);
    expect(desktop.colors).toHaveLength(1650 * 3);
    expect(desktop.seeds).toHaveLength(1650);

    const seenLayers = new Set<number>();
    for (let i = 0; i < desktop.count; i += 1) {
      const layer = desktop.targets[i * 3 + 2]!;
      seenLayers.add(layer);
      const x = desktop.positions[i * 3]!;
      const y = desktop.positions[i * 3 + 1]!;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(1);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(1);
    }

    expect(Array.from(seenLayers).sort()).toEqual([0, 1, 2, 3, 4]);
    expect(ILLUSTRATION_ANCHORS.cards).toHaveLength(4);
  });

  it("renders finalized illustration, split-screen sign-in form, schema validation, and honest preview feedback", async () => {
    const user = userEvent.setup();
    renderWithIntl(<LoginExperience />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Sign in to NaviSuRe" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("login-ambient-canvas")).toBeInTheDocument();

    const illustration = screen.getByRole("img", {
      name: /family looking along a golden financial navigation pathway/i,
    });
    expect(illustration).toHaveAttribute(
      "src",
      expect.stringContaining("guided-family-financial-journey.png"),
    );

    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute(
      "href",
      "/register",
    );

    // Invalid submission enforces loginSchema
    await user.click(screen.getByRole("button", { name: "Sign In with Email" }));
    expect(await screen.findByText(/enter a valid email address/i)).toBeInTheDocument();

    // Valid submission displays honest preview notice (no fake live session claim)
    await user.type(screen.getByLabelText("Email address"), "aarav.patel@example.com");
    await user.type(screen.getByLabelText("Password"), "SecurePass#2026");
    await user.click(screen.getByRole("button", { name: "Sign In with Email" }));

    expect(await screen.findByText("Validated in Local Auth Preview")).toBeInTheDocument();
  });

  it("supports OTP verification contract and truthfully gates WhatsApp OTP as unavailable", async () => {
    const user = userEvent.setup();
    renderWithIntl(<LoginExperience />);

    await user.click(screen.getByRole("tab", { name: "Verification Code" }));

    const whatsappNotice = screen.getByTestId("whatsapp-otp-gate");
    expect(whatsappNotice).toHaveTextContent("WhatsApp OTP unavailable:");
    expect(whatsappNotice).toHaveTextContent(MOCK_AUTH_CAPABILITIES.whatsappOtp.reason);

    await user.type(screen.getByLabelText("Email address"), "ananya@example.com");
    await user.click(screen.getByRole("button", { name: "Send Code" }));
    expect(await screen.findByText("Preview OTP Step Ready")).toBeInTheDocument();

    await user.type(screen.getByLabelText("6-digit verification code"), "482910");
    await user.click(screen.getByRole("button", { name: /verify code & sign in/i }));
    expect(
      await screen.findByText("OTP Contract Validated (Preview Mode)"),
    ).toBeInTheDocument();
  });

  it("activates graceful fallbacks when WebGL or 2D Canvas contexts are unavailable", async () => {
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);

    render(<LoginParticleOverlay pointerRef={{ current: { x: 0, y: 0 } }} />);
    render(<LoginAmbientCanvas visualStageRef={{ current: null }} />);

    await waitFor(() => {
      expect(screen.getByTestId("login-particle-overlay")).toHaveAttribute(
        "data-login-particle-mode",
        "fallback",
      );
      expect(screen.getByTestId("login-ambient-canvas")).toHaveAttribute(
        "data-ambient-mode",
        "fallback",
      );
    });

    getContextSpy.mockRestore();
  });
});
