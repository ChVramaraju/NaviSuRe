import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../messages/en.json";
import {
  createEmptyField,
  formatFieldDisplay,
  getOnboardingBackendReadiness,
} from "@/features/onboarding/model/onboardingState";
import { OnboardingExperience } from "@/features/onboarding/OnboardingExperience";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";

function renderOnboarding() {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <OnboardingExperience />
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useOnboardingStore.getState().resetOnboardingSession();
});

describe("Stage F4-A Voice-First Assistant & Shared Ambient Onboarding Foundation", () => {
  it("renders Welcome Board with equal choices, shared AmbientNavigationCanvas, zero manual form, and never auto-opens microphone", () => {
    const startSpy = vi.fn();
    (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = vi.fn(() => ({
      continuous: false,
      interimResults: true,
      lang: "en-IN",
      onresult: null,
      onerror: null,
      onend: null,
      start: startSpy,
      stop: vi.fn(),
      abort: vi.fn(),
    }));

    renderOnboarding();

    expect(
      screen.getByRole("heading", { level: 1, name: /tell us about your life context/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("ambient-navigation-canvas")).toBeInTheDocument();
    expect(screen.getByTestId("choose-text-onboarding")).toBeInTheDocument();
    expect(screen.getByTestId("choose-voice-onboarding")).toBeInTheDocument();

    expect(screen.queryByTestId("manual-onboarding-shell")).not.toBeInTheDocument();
    expect(startSpy).not.toHaveBeenCalled();

    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
  });

  it("enforces Unknown vs Zero data representation and protects confirmed manual answers from silent AI overwrite", () => {
    const store = useOnboardingStore.getState();

    store.applyAiExtraction({
      category: "protection",
      fieldKey: "approximateCoverageAmountInr",
      value: null,
      status: "unknown",
      sourceUtterance: "I don't know how much insurance coverage I have.",
      extractedDisplay: "Unknown",
      confidence: "high",
    });
    const afterUnknown = useOnboardingStore.getState().record.protection.approximateCoverageAmountInr;
    expect(afterUnknown.status).toBe("unknown");
    expect(afterUnknown.value).toBeNull();
    expect(formatFieldDisplay(afterUnknown, "inr")).toContain("never treated as ₹0");

    store.updateManualField("responsibilities", "approximateMonthlyIncomeInr", 60_000, "known");
    const blockedOverwrite = store.applyAiExtraction({
      category: "responsibilities",
      fieldKey: "approximateMonthlyIncomeInr",
      value: 45_000,
      status: "known",
      sourceUtterance: "around forty five thousand",
      extractedDisplay: "₹45,000",
      confidence: "medium",
    });
    expect(blockedOverwrite).toEqual({ applied: false, reason: "manual_authoritative" });
    expect(
      useOnboardingStore.getState().record.responsibilities.approximateMonthlyIncomeInr.value,
    ).toBe(60_000);

    store.updateManualField("responsibilities", "outstandingLoanBalanceInr", 0, "zero");
    expect(
      formatFieldDisplay(
        useOnboardingStore.getState().record.responsibilities.outstandingLoanBalanceInr,
        "inr",
      ),
    ).toBe("₹0 (explicitly zero)");
    expect(formatFieldDisplay(createEmptyField<number>(), "inr")).toBe("Not provided yet");

    const readiness = getOnboardingBackendReadiness();
    expect(readiness.aiGatewayConfigured).toBe(false);
    expect(readiness.cloudVoiceSttTtsConfigured).toBe(false);
  });

  it("prioritizes the voice orb, hides typed fallback until clicked, inspects all 6 orb states, and preserves transcript across mode switches", async () => {
    const user = userEvent.setup({ delay: null });
    renderOnboarding();

    await user.click(screen.getByTestId("choose-text-onboarding"));
    expect(screen.getByTestId("manual-onboarding-shell")).toBeInTheDocument();

    // Switch seamlessly into Voice-First Assistant
    await user.click(screen.getByTestId("switch-to-voice-mode"));
    expect(screen.getByTestId("conversational-onboarding-shell")).toBeInTheDocument();
    expect(screen.getByTestId("navisure-voice-orb")).toHaveAttribute("data-voice-state", "idle");
    expect(screen.getByTestId("voice-orb-trigger")).toBeInTheDocument();
    expect(screen.getByTestId("voice-state-badge")).toHaveTextContent("Mic Off");

    // Typed composer must be collapsed initially so voice orb leads visually
    expect(screen.queryByLabelText(/optional typed answer/i)).not.toBeInTheDocument();

    // Inspect all key orb voice safeguard & active states
    await user.click(screen.getByRole("button", { name: "Listening" }));
    expect(screen.getByTestId("navisure-voice-orb")).toHaveAttribute(
      "data-voice-state",
      "listening",
    );
    await user.click(screen.getByRole("button", { name: "Processing" }));
    expect(screen.getByTestId("navisure-voice-orb")).toHaveAttribute(
      "data-voice-state",
      "processing",
    );
    await user.click(screen.getByRole("button", { name: "Responding" }));
    expect(screen.getByTestId("navisure-voice-orb")).toHaveAttribute(
      "data-voice-state",
      "responding",
    );
    await user.click(screen.getByRole("button", { name: "Permission Denied" }));
    expect(screen.getByTestId("navisure-voice-orb")).toHaveAttribute(
      "data-voice-state",
      "permission_denied",
    );
    await user.click(screen.getByRole("button", { name: "Provider Unavailable" }));
    expect(screen.getByTestId("navisure-voice-orb")).toHaveAttribute(
      "data-voice-state",
      "provider_unavailable",
    );

    // Reveal discreet typed fallback, post answer, and return to voice mode cleanly
    await user.click(screen.getByTestId("toggle-typed-fallback"));
    await user.type(
      screen.getByLabelText(/optional typed answer/i),
      "I earn sixty thousand every month.",
    );
    await user.click(screen.getByRole("button", { name: /^send$/i }));
    expect(screen.getByTestId("conversation-transcript")).toHaveTextContent(
      "I earn sixty thousand every month.",
    );
    await waitFor(() => {
      expect(screen.getByTestId("conversation-transcript")).toHaveTextContent(
        /Next for Personal Profile/i,
      );
    });

    await user.click(screen.getByTestId("toggle-typed-fallback"));
    expect(screen.queryByLabelText(/optional typed answer/i)).not.toBeInTheDocument();

    // Switch to Manual -> back to Voice -> verify transcript preserved cleanly -> open Shared Review
    await user.click(screen.getByTestId("switch-to-manual-mode"));
    expect(screen.getByTestId("manual-onboarding-shell")).toBeInTheDocument();

    await user.click(screen.getByTestId("switch-to-voice-mode"));
    expect(screen.getByTestId("conversation-transcript")).toHaveTextContent(
      "I earn sixty thousand every month.",
    );

    await user.click(screen.getByRole("button", { name: /preview identical review panel/i }));
    expect(screen.getByTestId("shared-review-panel")).toBeInTheDocument();
  }, 20000);
});
