import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthSession } from "@navisure/shared-types";
import { evaluateAdvisorRouteAccess } from "@/features/advisor-portal/services/advisorRouteGuard";
import { useAdvisorPortalStore } from "@/features/advisor-portal/store/useAdvisorPortalStore";

const customerSession: AuthSession = {
  userId: "cust-01",
  email: "cust@navisure.test",
  fullName: "Test Customer",
  role: "customer",
  availableRoles: ["customer"],
  preferredLocale: "en",
  verifiedMethods: ["email_password"],
  dataOrigin: "live_verified",
};

const advisorSession: AuthSession = {
  ...customerSession,
  userId: "adv-01",
  role: "advisor",
  availableRoles: ["advisor", "customer"],
};

const adminSession: AuthSession = {
  ...customerSession,
  userId: "adm-01",
  role: "admin",
  availableRoles: ["admin", "customer"],
};

describe("AUDIT-H1 — evaluateAdvisorRouteAccess", () => {
  it("allows authenticated customers on exact /advisor/onboarding only", () => {
    expect(evaluateAdvisorRouteAccess(customerSession, "/advisor/onboarding")).toEqual({
      allow: true,
    });
    expect(evaluateAdvisorRouteAccess(customerSession, "/advisor/onboarding/")).toEqual({
      allow: true,
    });
    // Prefix spoofing / nested paths MUST remain blocked
    expect(evaluateAdvisorRouteAccess(customerSession, "/advisor/onboarding-extra")).toEqual({
      allow: false,
      redirectTo: "/dashboard",
    });
  });

  it("redirects customers away from advisor dashboards and fails closed on missing pathname", () => {
    expect(evaluateAdvisorRouteAccess(customerSession, "/advisor/dashboard")).toEqual({
      allow: false,
      redirectTo: "/dashboard",
    });
    expect(evaluateAdvisorRouteAccess(customerSession, "/advisor")).toEqual({
      allow: false,
      redirectTo: "/dashboard",
    });
    expect(evaluateAdvisorRouteAccess(customerSession, null)).toEqual({
      allow: false,
      redirectTo: "/dashboard",
    });
  });

  it("allows verified advisors and admins on advisor routes", () => {
    expect(evaluateAdvisorRouteAccess(advisorSession, "/advisor/dashboard")).toEqual({
      allow: true,
    });
    expect(evaluateAdvisorRouteAccess(adminSession, "/advisor/appointments")).toEqual({
      allow: true,
    });
  });

  it("redirects unauthenticated users to login preserving onboarding target", () => {
    expect(evaluateAdvisorRouteAccess(null, "/advisor/onboarding")).toEqual({
      allow: false,
      redirectTo: "/login?next=%2Fadvisor%2Fonboarding",
    });
    expect(evaluateAdvisorRouteAccess(null, "/advisor/dashboard")).toEqual({
      allow: false,
      redirectTo: "/login?next=%2Fadvisor%2Fdashboard",
    });
  });
});

describe("AUDIT-M1 — useAdvisorPortalStore sync honesty & AI provenance", () => {
  const origEnv = process.env.NEXT_PUBLIC_SERVICE_MODE;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SERVICE_MODE = "live";
    useAdvisorPortalStore.setState({
      aiMessages: [],
      appointments: [],
      notifications: [],
      followUps: [],
      lastError: null,
      lastActionNotice: null,
    });
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_SERVICE_MODE = origEnv;
    vi.restoreAllMocks();
  });

  it("maps backend providerUsed honestly without hardcoding live_verified_llm", () => {
    const store = useAdvisorPortalStore.getState();
    store.appendLiveAdvisorAiTurn({
      prompt: "Q1",
      assistantReply: "A1",
      inputMode: "text",
      scopedAppointmentId: null,
      providerUsed: "gemini:gemini-3.5-flash-lite",
    });
    store.appendLiveAdvisorAiTurn({
      prompt: "Q2",
      assistantReply: "A2",
      inputMode: "text",
      scopedAppointmentId: null,
      providerUsed: "deterministic_grounded_fallback",
    });
    store.appendLiveAdvisorAiTurn({
      prompt: "Q3",
      assistantReply: "A3",
      inputMode: "text",
      scopedAppointmentId: null,
      providerUsed: "guardrail",
    });
    store.appendLiveAdvisorAiTurn({
      prompt: "Q4",
      assistantReply: "A4",
      inputMode: "text",
      scopedAppointmentId: null,
    });

    const origins = useAdvisorPortalStore
      .getState()
      .aiMessages.filter((m) => m.role === "assistant")
      .map((m) => m.dataOrigin);
    expect(origins).toEqual([
      "live_verified_llm",
      "deterministic_grounded_fallback",
      "guardrail",
      "unknown_provider",
    ]);
  });

  it("reports partial sync when advisor profile or appointments fail even if notifications succeed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) => {
        const u = String(url);
        if (u.includes("/notifications")) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        return new Response(JSON.stringify({ detail: "boom" }), { status: 500 });
      }),
    );
    await useAdvisorPortalStore.getState().hydrateLiveAdvisorData();
    const st = useAdvisorPortalStore.getState();
    expect(st.lastError).toBeNull();
    expect(st.lastActionNotice).toContain("Partially synchronized");
    expect(st.lastActionNotice).toContain("advisor_profile");
    expect(st.lastActionNotice).toContain("appointments");
  });

  it("reports full failure when all three required feeds fail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ detail: "down" }), { status: 503 })),
    );
    await useAdvisorPortalStore.getState().hydrateLiveAdvisorData();
    const st = useAdvisorPortalStore.getState();
    expect(st.lastActionNotice).toBeNull();
    expect(st.lastError).toContain("all feeds failed");
  });

  it("reports full sync when all three feeds return empty 200 responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) => {
        const u = String(url);
        if (u.includes("/advisor/me")) {
          return new Response(
            JSON.stringify({ profile: null, slots: [], appointments: [], follow_ups: [] }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify([]), { status: 200 });
      }),
    );
    await useAdvisorPortalStore.getState().hydrateLiveAdvisorData();
    const st = useAdvisorPortalStore.getState();
    expect(st.lastError).toBeNull();
    expect(st.lastActionNotice).toBe("Synchronized live advisor workspace from FastAPI.");
  });
});
