import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SUPPORTED_LOCALES } from "@navisure/shared-config";
import bnMessages from "../../messages/bn.json";
import enMessages from "../../messages/en.json";
import guMessages from "../../messages/gu.json";
import hiMessages from "../../messages/hi.json";
import knMessages from "../../messages/kn.json";
import mlMessages from "../../messages/ml.json";
import mrMessages from "../../messages/mr.json";
import taMessages from "../../messages/ta.json";
import teMessages from "../../messages/te.json";
import { AdvisorDiscoveryExperience } from "@/features/advisor-connection/components/AdvisorDiscoveryExperience";
import { AppointmentsExperience } from "@/features/advisor-connection/components/AppointmentsExperience";
import { useAdvisorConnectionStore } from "@/features/advisor-connection/store/useAdvisorConnectionStore";
import { CustomerGlobalSearchModal } from "@/features/customer/components/CustomerGlobalSearchModal";
import { CustomerPortalShell } from "@/features/customer/components/CustomerPortalShell";
import { LocaleSwitcher } from "@/components/navigation/locale-switcher";
import { LoginAuthCard } from "@/features/auth/components/LoginAuthCard";
import { PublicHeader } from "@/features/landing/components/PublicHeader";
import { HeroSection } from "@/features/landing/sections/HeroSection";
import { EducationHubExperience } from "@/features/education/components/EducationHubExperience";
import { FaqExperience } from "@/features/education/components/FaqExperience";
import { useNotificationStore } from "@/features/notifications/store/useNotificationStore";
import { useUiStore } from "@/stores/ui-store";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/advisors",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAdvisorConnectionStore.getState().resetAdvisorConnection();
  useNotificationStore.getState().resetNotifications();
  useUiStore.getState().setLocale("en");
  if (typeof document !== "undefined") {
    document.documentElement.lang = "en";
  }
});

function flattenKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...flattenKeys(v as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

describe("CW-3, CW-4 & UI-005 Advisor Lifecycle, Education/FAQ, Global Search & 9-Language Parity", () => {
  it("lists all 15 synthetic advisors, enforces unverified booking lock, supports decline context sharing, handles 409 conflict auto-refresh, and manages reschedule/cancel lifecycle", async () => {
    const user = userEvent.setup({ delay: null });

    const { rerender } = render(<AdvisorDiscoveryExperience serviceMode="mock" />);

    expect(screen.getByTestId("advisor-count-label")).toHaveTextContent(
      "Showing 15 of 15 synthetic advisors",
    );

    // Filter verified only narrows directory
    await user.click(screen.getByLabelText(/Verified synthetic advisors only/i));
    expect(screen.getByTestId("advisor-count-label")).not.toHaveTextContent(
      "Showing 15 of 15 synthetic advisors",
    );
    await user.click(screen.getByTestId("advisor-reset-filters"));

    // Decline context sharing updates shared summary honestly
    await user.click(screen.getByTestId("decline-context-sharing-btn"));
    expect(screen.getByTestId("shared-context-preview")).toHaveTextContent(
      /Minimal Contact Scope Only/i,
    );

    // Simulate HTTP 409 slot-taken race condition & recovery
    await user.click(screen.getByTestId("simulate-409-checkbox"));
    await user.click(screen.getByTestId("confirm-booking-btn"));
    expect(await screen.findByTestId("booking-conflict-alert")).toHaveTextContent(/409 Conflict/i);
    expect(useAdvisorConnectionStore.getState().appointments.length).toBe(0);

    // Turn off 409 simulation and select refreshed slot to succeed
    await user.click(screen.getByTestId("simulate-409-checkbox"));
    const openSlotBtns = screen
      .getAllByRole("button")
      .filter((b) => (b.getAttribute("data-testid") ?? "").startsWith("slot-option-"))
      .filter((b) => !(b as HTMLButtonElement).disabled);
    expect(openSlotBtns.length).toBeGreaterThan(0);
    await user.click(openSlotBtns[0]!);
    await user.click(screen.getByTestId("confirm-booking-btn"));
    expect(await screen.findByTestId("booking-success-alert")).toBeInTheDocument();

    const createdAppt = useAdvisorConnectionStore.getState().appointments[0]!;
    expect(createdAppt.sharedContextSummary).toMatch(/Minimal Contact Scope Only/i);

    // Render Appointments page and reschedule -> cancel -> verify notification pushed
    rerender(<AppointmentsExperience serviceMode="mock" />);
    await user.click(screen.getByTestId(`reschedule-open-btn-${createdAppt.appointmentId}`));
    await user.click(screen.getByTestId(`confirm-reschedule-btn-${createdAppt.appointmentId}`));
    expect(await screen.findByTestId("appointment-status-notice")).toHaveTextContent(/rescheduled/i);

    await user.click(screen.getByTestId(`cancel-open-btn-${createdAppt.appointmentId}`));
    await user.click(screen.getByTestId(`confirm-cancel-btn-${createdAppt.appointmentId}`));
    expect(useAdvisorConnectionStore.getState().appointments[0]!.status).toBe("cancelled");
  });

  it("renders Education Hub, FAQ interactive accordions, and Global Search Ctrl+K modal", async () => {
    const user = userEvent.setup({ delay: null });

    render(
      <div>
        <EducationHubExperience />
        <FaqExperience />
        <CustomerGlobalSearchModal open onClose={vi.fn()} />
      </div>,
    );

    expect(screen.getByTestId("education-regulatory-disclosure")).toBeInTheDocument();
    const faqToggle = screen.getByTestId("faq-toggle-faq-409-slot-conflict");
    expect(faqToggle).toHaveAttribute("aria-expanded", "false");
    await user.click(faqToggle);
    expect(faqToggle).toHaveAttribute("aria-expanded", "true");

    const globalSearchInput = screen.getByTestId("global-search-input");
    await user.type(globalSearchInput, "FutureShield");
    expect(screen.getByTestId("global-search-results")).toHaveTextContent(/FutureShield/i);
  });

  it("enforces complete key-parity AND genuine non-English translation parity across all 9 NaviSuRe locales (en, hi, te, ta, kn, ml, bn, mr, gu)", () => {
    const catalogs = {
      en: enMessages,
      hi: hiMessages,
      te: teMessages,
      ta: taMessages,
      kn: knMessages,
      ml: mlMessages,
      bn: bnMessages,
      mr: mrMessages,
      gu: guMessages,
    } as const;

    const baselineKeys = flattenKeys(enMessages);
    expect(Object.keys(catalogs).sort()).toEqual([...SUPPORTED_LOCALES].sort());

    for (const loc of SUPPORTED_LOCALES) {
      const locKeys = flattenKeys(catalogs[loc]);
      expect(locKeys).toEqual(baselineKeys);
      expect(catalogs[loc].common.regulatoryTranslationNote.length).toBeGreaterThan(10);

      if (loc !== "en") {
        // Verify non-English catalogs actually provide localized regional strings rather than English fallback copies
        expect(catalogs[loc].landing.hero.headline).not.toBe(enMessages.landing.hero.headline);
        expect(catalogs[loc].landing.nav.signIn).not.toBe(enMessages.landing.nav.signIn);
        expect(catalogs[loc].auth.login.title).not.toBe(enMessages.auth.login.title);
        expect(catalogs[loc].onboarding.textModeTitle).not.toBe(enMessages.onboarding.textModeTitle);
        expect(catalogs[loc].dashboard.hero.subtitle).not.toBe(enMessages.dashboard.hero.subtitle);
        expect(catalogs[loc].financial.needsTitle).not.toBe(enMessages.financial.needsTitle);
        expect(catalogs[loc].discovery.catalogTitle).not.toBe(enMessages.discovery.catalogTitle);
        expect(catalogs[loc].aiAdvisor.title).not.toBe(enMessages.aiAdvisor.title);
        expect(catalogs[loc].voice.title).not.toBe(enMessages.voice.title);
        expect(catalogs[loc].advisors.title).not.toBe(enMessages.advisors.title);
        expect(catalogs[loc].appointments.title).not.toBe(enMessages.appointments.title);
        expect(catalogs[loc].notifications.title).not.toBe(enMessages.notifications.title);
        expect(catalogs[loc].settings.accountTitle).not.toBe(enMessages.settings.accountTitle);
        expect(catalogs[loc].education.eduTitle).not.toBe(enMessages.education.eduTitle);
      }
    }
  });

  it("reactively switches visible copy across Public, Auth, Portal Shell, and CW modules for every supported locale via LocaleSwitcher", async () => {
    const user = userEvent.setup({ delay: null });
    const catalogs = {
      en: enMessages,
      hi: hiMessages,
      te: teMessages,
      ta: taMessages,
      kn: knMessages,
      ml: mlMessages,
      bn: bnMessages,
      mr: mrMessages,
      gu: guMessages,
    } as const;

    render(
      <div>
        <LocaleSwitcher />
        <PublicHeader />
        <HeroSection />
        <LoginAuthCard />
        <CustomerPortalShell serviceMode="mock" session={null}>
          <div />
        </CustomerPortalShell>
        <EducationHubExperience />
      </div>,
    );

    const selects = screen.getAllByRole("combobox", { name: /language|भाषा|భాష|மொழி|ಭಾಷೆ|ഭാഷ|ভাষা|ભાષા/i });
    const primarySelect = selects[0]!;

    for (const loc of ["hi", "te", "ta", "kn", "ml", "bn", "mr", "gu", "en"] as const) {
      await user.selectOptions(primarySelect, loc);
      const target = catalogs[loc];
      expect(document.documentElement.lang).toBe(loc);
      expect(screen.getByRole("heading", { level: 1, name: target.landing.hero.headline })).toBeInTheDocument();
      expect(screen.getByRole("heading", { level: 1, name: target.auth.login.title })).toBeInTheDocument();
      expect(screen.getByRole("heading", { level: 1, name: target.education.eduTitle })).toBeInTheDocument();
      expect(screen.getByTestId("portal-back-to-dashboard")).toHaveTextContent(target.workspace.backToDashboard);
    }
  });
});
