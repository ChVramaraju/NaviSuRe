import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountSettingsPanel } from "@/features/customer/components/settings/AccountSettingsPanel";
import { CustomerSettingsShell } from "@/features/customer/components/settings/CustomerSettingsShell";
import { PostAuthConsentPanel } from "@/features/customer/components/settings/PostAuthConsentPanel";
import { PrivacyRightsPanel } from "@/features/customer/components/settings/PrivacyRightsPanel";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import { useUiStore } from "@/stores/ui-store";

let mockPathname = "/settings/privacy";
vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

afterEach(() => {
  mockPathname = "/settings/privacy";
  cleanup();
  vi.restoreAllMocks();
  useCustomerWorkspaceStore.getState().resetCustomerWorkspace();
  useUiStore.setState({ theme: "system", locale: "en" });
});

describe("Stage F2-C Option C Customer Settings, Consent & Privacy Rights", () => {
  it("renders Option C CustomerSettingsShell with shared ambient particles, lighthouse, F2-C navigation, and clear return to /dashboard", () => {
    render(
      <CustomerSettingsShell serviceMode="mock" session={null}>
        <div>Settings Child Body</div>
      </CustomerSettingsShell>,
    );

    expect(screen.getByTestId("customer-settings-shell")).toBeInTheDocument();
    expect(screen.getByTestId("workspace-ambient-particles-canvas")).toBeInTheDocument();
    expect(screen.getByTestId("sidebar-lighthouse-visual")).toBeInTheDocument();
    expect(screen.getByTestId("settings-back-to-dashboard")).toHaveAttribute("href", "/dashboard");
    expect(screen.getByTestId("settings-nav-consent")).toHaveAttribute(
      "href",
      "/onboarding/consent",
    );
    expect(screen.getByTestId("settings-nav-privacy")).toHaveAttribute("href", "/settings/privacy");
    expect(screen.getByTestId("settings-nav-account")).toHaveAttribute("href", "/settings/account");
    expect(screen.getByTestId("settings-profile-pill")).toHaveTextContent("Aarav Sharma");
  }, 10000);

  it("enforces mandatory platform acknowledgment, locks unavailable providers, and saves honest Local Preview consent preferences", async () => {
    const user = userEvent.setup({ delay: null });
    render(<PostAuthConsentPanel serviceModeOverride="mock" />);

    expect(screen.getByTestId("consent-necessary-processing-info")).toHaveTextContent(
      /Informational Only/i,
    );

    // Voice & WhatsApp switches remain capability-locked and disabled, while Browser Voice AI availability is clear
    expect(screen.getByText(/Unified Conversational AI & Browser Voice Explanations/i)).toBeInTheDocument();
    expect(screen.getAllByText(/PSTN Telephone Calling/i).length).toBeGreaterThan(0);
    const voiceSwitch = screen.getByTestId("consent-switch-voice_calling");
    const whatsappSwitch = screen.getByTestId("consent-switch-whatsapp_notifications");
    expect(voiceSwitch).toBeDisabled();
    expect(whatsappSwitch).toBeDisabled();
    expect(screen.getByTestId("consent-lock-reason-voice_calling")).toBeInTheDocument();
    expect(screen.getByTestId("consent-lock-reason-whatsapp_notifications")).toBeInTheDocument();

    // New D2 Option A purposes appear in Consent Checklist defaulted to false and toggle independently
    const suitabilitySwitch = screen.getByTestId("consent-switch-insurance_suitability_matching");
    const policyIntelSwitch = screen.getByTestId("consent-switch-policy_document_intelligence");
    expect(suitabilitySwitch).toHaveAttribute("aria-checked", "false");
    expect(policyIntelSwitch).toHaveAttribute("aria-checked", "false");
    await user.click(suitabilitySwitch);
    expect(suitabilitySwitch).toHaveAttribute("aria-checked", "true");
    expect(policyIntelSwitch).toHaveAttribute("aria-checked", "false");

    // Must require platform acknowledgment checkbox before saving
    await user.click(screen.getByTestId("consent-save-button"));
    expect(screen.getByTestId("consent-validation-error")).toHaveTextContent(
      /required platform terms & privacy acknowledgment/i,
    );

    // Grant optional ai_advisory, accept platform baseline, and save cleanly
    const aiSwitch = screen.getByTestId("consent-switch-ai_advisory");
    const initialChecked = aiSwitch.getAttribute("aria-checked") === "true";
    await user.click(aiSwitch);
    expect(aiSwitch).toHaveAttribute("aria-checked", initialChecked ? "false" : "true");

    await user.click(screen.getByTestId("consent-platform-ack-checkbox"));
    await user.click(screen.getByTestId("consent-save-button"));

    expect(await screen.findByTestId("consent-save-success")).toHaveTextContent(
      /Local Preview session only/i,
    );
  }, 15000);

  it("synchronizes consent revocation, partial JSON export with honest exclusions, and safeguarded deletion withdrawal & live-fail retention", async () => {
    const user = userEvent.setup({ delay: null });

    const urlCreateSpy = vi.fn(() => "blob:mock-preview");
    const urlRevokeSpy = vi.fn();
    Object.defineProperty(window.URL, "createObjectURL", {
      value: urlCreateSpy,
      configurable: true,
    });
    Object.defineProperty(window.URL, "revokeObjectURL", {
      value: urlRevokeSpy,
      configurable: true,
    });
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    // Start with acknowledged platform baseline + granted financial_analysis
    useCustomerWorkspaceStore.getState().setPlatformAcknowledged(true);
    const { rerender } = render(<PrivacyRightsPanel serviceModeOverride="mock" />);

    // Revoke financial_analysis in ledger and verify shared store updates immediately
    const finSwitch = screen.getByTestId("ledger-switch-financial_analysis");
    expect(finSwitch).toHaveAttribute("aria-checked", "true");
    await user.click(finSwitch);
    expect(finSwitch).toHaveAttribute("aria-checked", "false");
    await user.click(screen.getByTestId("privacy-save-consents-btn"));
    expect(await screen.findByTestId("privacy-consent-success")).toBeInTheDocument();

    // Verify excluded items & partial export disclosure
    const exportSection = screen.getByTestId("privacy-export-section");
    expect(exportSection).toHaveTextContent(/partial Local Preview session snapshot/i);
    expect(exportSection).toHaveTextContent(/Onboarding Categories A–D/i);
    expect(exportSection).toHaveTextContent(/PolicyLens uploaded documents/i);

    await user.click(screen.getByTestId("privacy-generate-export-btn"));
    const jsonPreview = await screen.findByTestId("privacy-export-json-preview");
    expect(jsonPreview).toHaveTextContent('"dataOrigin": "local_preview_only"');

    await user.click(screen.getByTestId("privacy-download-export-btn"));
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    expect(urlCreateSpy).toHaveBeenCalledTimes(1);

    // Deletion safeguard: reject invalid phrase first, then accept exact phrase + withdraw
    await user.click(screen.getByTestId("deletion-ack-checkbox"));
    await user.type(screen.getByTestId("deletion-phrase-input"), "delete wrong");
    await user.click(screen.getByTestId("deletion-submit-btn"));
    expect(await screen.findByTestId("deletion-phrase-error")).toHaveTextContent(
      "DELETE MY ACCOUNT",
    );

    await user.clear(screen.getByTestId("deletion-phrase-input"));
    await user.type(screen.getByTestId("deletion-phrase-input"), "DELETE MY ACCOUNT");
    await user.click(screen.getByTestId("deletion-submit-btn"));

    const receipt = await screen.findByTestId("privacy-deletion-receipt");
    expect(receipt).toHaveTextContent("Simulated Request Only (Local Preview)");
    expect(receipt).toHaveTextContent(/preview-del-/i);

    await user.click(screen.getByTestId("privacy-withdraw-deletion-btn"));
    expect(screen.queryByTestId("privacy-deletion-receipt")).not.toBeInTheDocument();
    expect(screen.getByTestId("deletion-phrase-input")).toHaveValue("");

    // Unconfigured live mode fails safely without faking export or deletion success & preserves input
    rerender(<PrivacyRightsPanel serviceModeOverride="live" liveApiBaseUrlOverride="" />);
    await user.click(screen.getByTestId("privacy-generate-export-btn"));
    expect(await screen.findByTestId("privacy-export-error")).toHaveTextContent(
      /not configured yet/i,
    );

    await user.click(screen.getByTestId("deletion-ack-checkbox"));
    await user.type(screen.getByTestId("deletion-phrase-input"), "DELETE MY ACCOUNT");
    await user.click(screen.getByTestId("deletion-submit-btn"));
    expect(await screen.findByTestId("privacy-deletion-error")).toHaveTextContent(
      /No deletion was executed/i,
    );
    expect(screen.getByTestId("deletion-phrase-input")).toHaveValue("DELETE MY ACCOUNT");
  }, 15000);

  it("validates account profile bounds, syncs updated customer name into CustomerSettingsShell, and keeps security boundaries honest", async () => {
    mockPathname = "/settings/account";
    const user = userEvent.setup({ delay: null });

    const { rerender } = render(
      <CustomerSettingsShell serviceMode="mock" session={null}>
        <AccountSettingsPanel serviceModeOverride="mock" />
      </CustomerSettingsShell>,
    );

    // Check out-of-range retirement age & short full name validation
    const nameInput = screen.getByTestId("account-full-name-input");
    await user.clear(nameInput);
    await user.type(nameInput, "A");
    const retireInput = screen.getByTestId("account-retirement-age-input");
    await user.clear(retireInput);
    await user.type(retireInput, "30");
    await user.click(screen.getByTestId("account-save-btn"));

    expect(await screen.findByTestId("account-full-name-error")).toBeInTheDocument();
    expect(screen.getByTestId("account-retirement-age-error")).toBeInTheDocument();

    // Save valid profile update & verify shell profile pill updates synchronously
    await user.clear(nameInput);
    await user.type(nameInput, "Kavya Menon");
    await user.clear(retireInput);
    await user.type(retireInput, "62");
    await user.click(screen.getByTestId("account-save-btn"));

    expect(await screen.findByTestId("account-save-success")).toHaveTextContent(
      /Local Preview session only/i,
    );
    expect(screen.getByTestId("settings-profile-pill")).toHaveTextContent("Kavya Menon");
    expect(screen.getByTestId("account-origin-badge")).toHaveTextContent(
      "Local Preview Edited (Session Only)",
    );

    // Switch theme & verify honest security boundary disclosures
    await user.click(screen.getByRole("button", { name: "Dark" }));
    expect(useUiStore.getState().theme).toBe("dark");
    const boundaries = screen.getByTestId("account-security-boundaries");
    expect(boundaries).toHaveTextContent("Password Management");
    expect(boundaries).toHaveTextContent("Verified OTP Channel Updates");
    expect(boundaries).toHaveTextContent("Active Session Revocation");
    expect(boundaries).toHaveTextContent("Multi-Factor Authentication (MFA)");

    // Safe error in unconfigured live mode preserves typed values
    rerender(
      <CustomerSettingsShell serviceMode="live" session={null}>
        <AccountSettingsPanel serviceModeOverride="live" liveApiBaseUrlOverride="" />
      </CustomerSettingsShell>,
    );
    await user.clear(nameInput);
    await user.type(nameInput, "Rohan Iyer");
    await user.click(screen.getByTestId("account-save-btn"));
    expect(await screen.findByTestId("account-save-error")).toHaveTextContent(
      /Stage 2 backend integration pending/i,
    );
    expect(screen.getByTestId("account-full-name-input")).toHaveValue("Rohan Iyer");
  }, 15000);
});
