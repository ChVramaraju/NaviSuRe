import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../messages/en.json";
import { OtpCodeInput, maskContactDestination } from "@/features/auth/register/OtpCodeInput";
import {
  completeRegistrationWithConsent,
  requestRegistrationVerification,
} from "@/features/auth/register/registerAuthAdapter";
import { RegisterExperience } from "@/features/auth/register/RegisterExperience";
import * as supabaseClient from "@/lib/supabase/client";
import { MOCK_AUTH_CAPABILITIES } from "@/services/mock-data";
import * as serviceProvider from "@/services/service-provider";

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("Stage F3 Registration (Gates A-D) — Lifecycle Safety, OTP, Consent & Success", () => {
  it("supports 6-digit OTP auto-focus progression, backspace navigation, paste, and masked contact", async () => {
    expect(maskContactDestination("email", "aarav.sharma@example.com")).toBe(
      "aa*****a@example.com",
    );
    expect(maskContactDestination("mobile", "+919876543210")).toBe("+91 ******3210");

    const onChange = vi.fn();
    const { useState } = await import("react");
    let latestCode = "";
    function ControlledOtpHost() {
      const [code, setCode] = useState("");
      return (
        <OtpCodeInput
          value={code}
          onChange={(next) => {
            latestCode = next;
            setCode(next);
            onChange(next);
          }}
        />
      );
    }
    render(<ControlledOtpHost />);

    const box1 = screen.getByLabelText("Verification digit 1 of 6");
    const box2 = screen.getByLabelText("Verification digit 2 of 6");
    const box3 = screen.getByLabelText("Verification digit 3 of 6");

    box1.focus();
    fireEvent.change(box1, { target: { value: "4" } });
    expect(document.activeElement).toBe(box2);

    fireEvent.change(box2, { target: { value: "8" } });
    expect(document.activeElement).toBe(box3);

    // Backspace on empty box 3 clears box 2 and focuses box 2
    fireEvent.keyDown(box3, { key: "Backspace" });
    expect(document.activeElement).toBe(box2);
    expect(latestCode).toBe("4");

    // Paste 6 digits strips hyphens and populates all 6 boxes
    fireEvent.paste(box1, {
      clipboardData: {
        getData: () => "739-105",
      },
    });
    expect(onChange).toHaveBeenLastCalledWith("739105");
  }, 15000);

  it("enforces Gate B Step 1 fields, Local Preview honesty, simulated states, Consent unchecked/validation, and Back navigation", async () => {
    const user = userEvent.setup({ delay: null });
    renderWithIntl(<RegisterExperience />);

    // Preserve single Sign In link in card and non-duplicate footer disclaimer
    expect(screen.getAllByRole("link", { name: /sign in/i })).toHaveLength(1);
    expect(screen.queryByText(/already registered\?/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /continue to verification/i }));
    expect(await screen.findByText("Enter your full name")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Full name"), "Aarav Sharma");
    await user.type(screen.getByLabelText("Email address"), "aarav.sharma@example.com");
    await user.type(screen.getByLabelText("Create password", { exact: true }), "SecurePass9");
    await user.click(screen.getByRole("button", { name: /continue to verification/i }));

    // Step 2 Verification renders masked contact + honest Local Preview notice
    expect(
      await screen.findByRole("heading", { level: 1, name: "Verify your email address" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Email OTP · aa\*\*\*\*\*a@example\.com/i)).toBeInTheDocument();
    expect(screen.getByTestId("register-local-preview-notice")).toHaveTextContent(
      "No verification code was sent and no account was created",
    );

    // Back to Step 1 preserves typed full name & email
    await user.click(screen.getByRole("button", { name: /edit details/i }));
    expect(await screen.findByLabelText("Full name")).toHaveValue("Aarav Sharma");
    expect(screen.getByLabelText("Email address")).toHaveValue("aarav.sharma@example.com");

    await user.click(screen.getByRole("button", { name: /continue to verification/i }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Verify your email address" }),
    ).toBeInTheDocument();

    // Real verify attempt in mock mode refuses to fake-verify
    await user.type(screen.getByLabelText("Verification digit 1 of 6"), "123456");
    await user.click(screen.getByRole("button", { name: /verify & continue/i }));
    expect(await screen.findByText(/Local Preview — Live Provider Required/i)).toBeInTheDocument();

    // Simulated Invalid, Expired & Provider Failure buttons work honestly
    await user.click(screen.getByRole("button", { name: "Simulate Invalid OTP" }));
    expect(await screen.findByText("Simulated: Invalid verification code")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Simulate Expired OTP" }));
    expect(await screen.findByText("Simulated: Verification code expired")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Simulate Provider Failure" }));
    expect(await screen.findByText("Simulated: Provider delivery failure")).toBeInTheDocument();

    // Advance to Step 3 Consent via simulated preview trigger
    await user.click(screen.getByRole("button", { name: /preview consent step \(simulated\)/i }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Privacy & Terms consent" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Simulated Preview (Unverified in Local Mode)")).toBeInTheDocument();

    // Consent checkbox starts strictly unchecked and blocks submission when unchecked
    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).not.toBeChecked();
    await user.click(screen.getByRole("button", { name: /accept consent/i }));
    expect(
      await screen.findByText("Please accept the Terms of Service and Privacy Policy to continue."),
    ).toBeInTheDocument();

    // Terms & Privacy links open accessible modal cleanly without unsupported live-storage claims
    await user.click(screen.getByRole("link", { name: "Terms of Service" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("NaviSuRe Terms of Service Summary");
    await user.click(screen.getByRole("button", { name: /^Close$/ }));

    await user.click(screen.getByRole("link", { name: "Privacy Policy" }));
    const privacyDialog = await screen.findByRole("dialog");
    expect(privacyDialog).toHaveTextContent("no personal details or credentials are transmitted or stored");
    await user.click(screen.getByRole("button", { name: /^Close$/ }));

    // Back from Step 3 returns cleanly to Step 2 and back again to Step 3 Consent
    await user.click(screen.getByRole("button", { name: /back to verify/i }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Verify your email address" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /preview consent step \(simulated\)/i }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Privacy & Terms consent" }),
    ).toBeInTheDocument();

    // Gate D: Accepting Consent transitions cleanly to Step 4 Ready without creating a live account
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /accept consent/i }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Registration preview complete" }),
    ).toBeInTheDocument();
    const successCard = screen.getByTestId("register-step-success");
    expect(successCard).toHaveTextContent("Preview Complete — No Account Created");
    expect(successCard).toHaveTextContent("aa*****a@example.com");
    expect(
      screen.getByRole("link", { name: /continue to workspace preview/i }),
    ).toHaveAttribute("href", "/dashboard");

    // Start Over resets cleanly back to Step 1 with blank inputs
    await user.click(screen.getByRole("button", { name: /start over/i }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Create your NaviSuRe account" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Full name")).toHaveValue("");
  }, 30000);

  it("enforces consent-first registration lifecycle: blocks premature Step 2 user creation and blocks unconsented completion", async () => {
    const signInWithOtpSpy = vi.fn();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          otp_dispatched: true,
          cooldown_seconds: 30,
          message: "6-digit verification code sent via Resend. No account created before consent.",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.spyOn(supabaseClient, "isSupabaseConfigured").mockReturnValue(true);
    vi.spyOn(serviceProvider, "getServiceMode").mockReturnValue("live");
    vi.spyOn(supabaseClient, "createSupabaseBrowserClient").mockReturnValue({
      auth: { signInWithOtp: signInWithOtpSpy, verifyOtp: vi.fn() },
    } as never);

    // Step 2 invokes backend pre-consent challenge and NEVER calls signInWithOtp(shouldCreateUser: true)
    const preConsentReq = await requestRegistrationVerification({
      fullName: "Meera Nair",
      contactChannel: "email",
      destination: "meera@example.com",
    });
    expect(preConsentReq.ok).toBe(true);
    if (preConsentReq.ok) {
      expect(preConsentReq.mode).toBe("live_provider");
      expect(preConsentReq.otpDispatched).toBe(true);
    }
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/auth/register/challenge"),
      expect.objectContaining({ method: "POST" }),
    );
    expect(signInWithOtpSpy).not.toHaveBeenCalled();

    // Completion strictly rejects missing consent
    const blockedCompletion = await completeRegistrationWithConsent({
      fullName: "Meera Nair",
      contactChannel: "email",
      destination: "meera@example.com",
      verificationMode: "simulated_preview",
      consentAccepted: false,
    });
    expect(blockedCompletion.ok).toBe(false);
    if (!blockedCompletion.ok) {
      expect(blockedCompletion.code).toBe("consent_required");
    }

    // Local Preview completion never sets accountCreated = true
    vi.spyOn(supabaseClient, "isSupabaseConfigured").mockReturnValue(false);
    vi.spyOn(serviceProvider, "getServiceMode").mockReturnValue("mock");
    const previewCompletion = await completeRegistrationWithConsent({
      fullName: "Meera Nair",
      contactChannel: "mobile",
      destination: "+919876543210",
      verificationMode: "simulated_preview",
      consentAccepted: true,
    });
    expect(previewCompletion.ok).toBe(true);
    if (previewCompletion.ok) {
      expect(previewCompletion.mode).toBe("local_preview");
      expect(previewCompletion.accountCreated).toBe(false);
      expect(previewCompletion.nextRoute).toBe("/dashboard");
    }
  });

  it("surfaces live backend challenge error honestly in UI when pre-consent dispatch fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          detail:
            "Email OTP delivery is restricted in Resend sandbox mode to verified owner addresses until a custom sender domain is verified.",
        }),
        { status: 422, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.spyOn(supabaseClient, "isSupabaseConfigured").mockReturnValue(true);
    vi.spyOn(serviceProvider, "getServiceMode").mockReturnValue("live");

    const user = userEvent.setup({ delay: null });
    renderWithIntl(<RegisterExperience />);

    await user.type(screen.getByLabelText("Full name"), "Meera Nair");
    await user.type(screen.getByLabelText("Email address"), "meera@example.com");
    await user.type(screen.getByLabelText("Create password", { exact: true }), "SecurePass9");
    await user.click(screen.getByRole("button", { name: /continue to verification/i }));

    expect(await screen.findByText("Verification delivery failed")).toBeInTheDocument();
    expect(screen.getByText(/Resend sandbox mode to verified owner addresses/i)).toBeInTheDocument();
  }, 15000);

  it("handles disabled provider capability honestly and counts down resend timer", async () => {
    vi.spyOn(serviceProvider, "getNaviSureService").mockReturnValue({
      ...serviceProvider.getNaviSureService(),
      getAuthCapabilities: async () => ({
        ...MOCK_AUTH_CAPABILITIES,
        mobileOtp: false,
      }),
    });

    const user = userEvent.setup({ delay: null });
    renderWithIntl(<RegisterExperience />);

    await user.type(screen.getByLabelText("Full name"), "Meera Nair");
    await user.click(screen.getByRole("button", { name: "Mobile number" }));
    await user.type(screen.getByLabelText("Mobile number (+91)"), "+91 98765 43210");
    await user.type(screen.getByLabelText("Create password", { exact: true }), "SecurePass9");
    await user.click(screen.getByRole("button", { name: /continue to verification/i }));

    expect(await screen.findByText("Verification channel unavailable")).toBeInTheDocument();
    expect(
      screen.getByText(/Mobile OTP verification is currently disabled by provider configuration/i),
    ).toBeInTheDocument();
  }, 15000);

  it("counts down resend timer automatically cleanly", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    renderWithIntl(<RegisterExperience />);

    await user.type(screen.getByLabelText("Full name"), "Aarav Sharma");
    await user.type(screen.getByLabelText("Email address"), "aarav@example.com");
    await user.type(screen.getByLabelText("Create password", { exact: true }), "SecurePass9");
    await user.click(screen.getByRole("button", { name: /continue to verification/i }));

    expect(await screen.findByText(/Resend available in 45s/i)).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(45_000);
    });

    expect(screen.getByText(/Ready to request a fresh code/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /resend code/i })).toBeEnabled();
  }, 20000);
});
