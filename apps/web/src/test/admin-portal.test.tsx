import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SUPPORTED_LOCALES } from "@navisure/shared-config";
import enMessages from "../../messages/en.json";
import hiMessages from "../../messages/hi.json";
import teMessages from "../../messages/te.json";
import taMessages from "../../messages/ta.json";
import knMessages from "../../messages/kn.json";
import mlMessages from "../../messages/ml.json";
import bnMessages from "../../messages/bn.json";
import mrMessages from "../../messages/mr.json";
import guMessages from "../../messages/gu.json";
import { AdminWorkspaceShell } from "@/features/admin-portal/components/AdminWorkspaceShell";
import { AdminCommandCentreExperience } from "@/features/admin-portal/components/AdminCommandCentreExperience";
import { ADMIN_NAV_ITEMS } from "@/features/admin-portal/config/adminNavigation";
import {
  isAdminPersonaPreviewEnabled,
  resolveAdminPortalAccess,
} from "@/features/admin-portal/services/adminPortalAdapter";
import { useAdminPortalStore } from "@/features/admin-portal/store/useAdminPortalStore";
import { useUiStore } from "@/stores/ui-store";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/admin",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAdminPortalStore.getState().resetAdminPortalState();
  useUiStore.getState().setLocale("en");
  if (typeof document !== "undefined") {
    document.documentElement.lang = "en";
  }
});

describe("Stage F7 Admin Portal — RBAC, Provenance Gate, Deterministic Rules, Anti-Self-Lockout, Honest ML & 9-Locale Parity", () => {
  it("exposes all 18 canonical routes in ADMIN_NAV_ITEMS and hides persona switcher in live mode", () => {
    expect(ADMIN_NAV_ITEMS).toHaveLength(18);
    expect(isAdminPersonaPreviewEnabled("mock")).toBe(true);
    expect(isAdminPersonaPreviewEnabled("live")).toBe(false);

    const liveMissing = resolveAdminPortalAccess({
      serviceMode: "live",
      personaMode: "platform_admin",
      liveSessionRole: null,
    });
    expect(liveMissing.allowed).toBe(false);
    if (!liveMissing.allowed) expect(liveMissing.status).toBe(401);

    const liveCustomer = resolveAdminPortalAccess({
      serviceMode: "live",
      personaMode: "platform_admin",
      liveSessionRole: "customer",
    });
    expect(liveCustomer.allowed).toBe(false);
    if (!liveCustomer.allowed) expect(liveCustomer.status).toBe(403);

    const mockAdvisor = resolveAdminPortalAccess({
      serviceMode: "mock",
      personaMode: "unauthorized_advisor",
    });
    expect(mockAdvisor.allowed).toBe(false);
    if (!mockAdvisor.allowed) expect(mockAdvisor.status).toBe(403);
  });

  it("blocks customer and advisor personas with HTTP 403 UI inside AdminWorkspaceShell", () => {
    useAdminPortalStore.getState().setPersonaMode("unauthorized_customer");
    render(
      <AdminWorkspaceShell>
        <AdminCommandCentreExperience />
      </AdminWorkspaceShell>,
    );
    expect(screen.getByTestId("admin-forbidden-state")).toBeInTheDocument();
  });

  it("enforces ops read/triage isolation vs admin authoritative advisor verification with >=15-char rationale and audit logging", () => {
    useAdminPortalStore.getState().setPersonaMode("ops_reviewer");
    const opsBlocked = useAdminPortalStore.getState().transitionAdvisorStatus({
      advisorId: "syn-adv-14",
      nextStage: "verified",
      reason: "Credential verified by reviewer with full registry match.",
    });
    expect(opsBlocked.ok).toBe(false);
    expect(opsBlocked.error).toMatch(/Platform Admin/i);

    useAdminPortalStore.getState().setPersonaMode("platform_admin");
    const shortReasonBlocked = useAdminPortalStore.getState().transitionAdvisorStatus({
      advisorId: "syn-adv-14",
      nextStage: "verified",
      reason: "too short",
    });
    expect(shortReasonBlocked.ok).toBe(false);

    const beforeAuditCount = useAdminPortalStore.getState().auditLogs.length;
    const verifiedOk = useAdminPortalStore.getState().transitionAdvisorStatus({
      advisorId: "syn-adv-14",
      nextStage: "verified",
      reason: "Verified IRDAI demo registration number and fee-free onboarding dossier.",
    });
    expect(verifiedOk.ok).toBe(true);
    const state = useAdminPortalStore.getState();
    const adv14 = state.advisors.find((a) => a.advisorId === "syn-adv-14");
    expect(adv14?.verificationStage).toBe("verified");
    expect(adv14?.verificationStatus).toBe("verified");
    expect(state.auditLogs.length).toBe(beforeAuditCount + 1);
    expect(state.auditLogs[0]?.persistenceScope).toBe("local_preview_session_only");
  });

  it("blocks publishing unknown_not_verified catalog products and enforces deterministic rule min <= max bounds", () => {
    const createUnverified = useAdminPortalStore.getState().createDraftProduct(
      {
        productName: "Unverified Test Term Plan",
        insurerName: "Synthetic Insurer X (Demo Only)",
        category: "pure_term",
        minEntryAge: 18,
        maxEntryAge: 60,
        minSumAssuredInr: 5_000_000,
        maxSumAssuredInr: 20_000_000,
        minTenureYears: 10,
        maxTenureYears: 30,
        indicativeAnnualPremiumInr: 14_000,
        provenanceTier: "unknown_not_verified",
        publisher: "Unverified Draft",
        sourceUrl: "urn:navisure:test:unverified",
        productVersion: "0.1-draft",
        checksum: "sha-draft-001",
      },
      "Creating test draft to verify provenance publication gate.",
    );
    expect(createUnverified.ok).toBe(true);

    const newest = useAdminPortalStore.getState().products[0]!;
    const publishBlocked = useAdminPortalStore.getState().setProductPublicationState({
      productId: newest.productId,
      nextState: "published_demo",
      reason: "Attempting unauthorized publication of unverified brochure item.",
    });
    expect(publishBlocked.ok).toBe(false);
    expect(publishBlocked.error).toMatch(/unknown_not_verified/i);

    const badRule = useAdminPortalStore.getState().updateEligibilityRule({
      ruleId: "rule-age-entry",
      minEntryAge: 65,
      maxEntryAge: 30,
      minMonthlyIncomeInr: 25_000,
      active: true,
      reason: "Invalid inverted age range test.",
    });
    expect(badRule.ok).toBe(false);
  });

  it("enforces anti-self-lockout guard on RBAC and maintains honest ML, Voice, WhatsApp & Consent boundaries", () => {
    const state = useAdminPortalStore.getState();
    const soleAdmin = state.operators.find((op) => op.role === "admin")!;
    const demoteRes = state.updateOperatorRole({
      operatorId: soleAdmin.operatorId,
      nextRole: "ops",
      reason: "Attempting to demote last remaining active admin operator.",
    });
    expect(demoteRes.ok).toBe(false);
    expect(demoteRes.error).toMatch(/lockout|last active/i);

    expect(state.models).toHaveLength(6);
    for (const model of state.models) {
      expect(model.status).toBe("not_deployed");
    }
    expect(state.consentTemplates).toHaveLength(8);
    expect(state.platformConfig.voiceCallingLocked).toBe(true);
    expect(state.platformConfig.whatsappOtpAndAlertsLocked).toBe(true);
    expect(state.platformConfig.mlRankingBypassDisabled).toBe(true);
    expect(state.customers).toHaveLength(200);
    expect(state.advisors).toHaveLength(15);
    expect(state.products).toHaveLength(14);
  });

  it("maintains full 9-locale key parity for adminPortal messages and distinct non-English scripts", () => {
    const bundles = {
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

    const baseKeys = Object.keys(enMessages.adminPortal).sort();
    expect(baseKeys.length).toBeGreaterThanOrEqual(25);

    for (const locale of SUPPORTED_LOCALES) {
      const catalog = bundles[locale].adminPortal;
      expect(Object.keys(catalog).sort()).toEqual(baseKeys);
      if (locale !== "en") {
        expect(catalog.portalTitle).not.toBe(enMessages.adminPortal.portalTitle);
        expect(catalog.heroTitle).not.toBe(enMessages.adminPortal.heroTitle);
      }
    }
  });
});
