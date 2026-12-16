import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../messages/en.json";
import { CustomerHeroBanner } from "@/features/customer/components/hero/CustomerHeroBanner";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import { createLiveServiceAdapter } from "@/services/live-adapter";

vi.mock("next/headers", () => ({
  cookies: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(),
}));

vi.mock("@/features/customer/components/hero/HeroRoadParticlesCanvas", () => ({
  HeroRoadParticlesCanvas: () => <div data-testid="hero-road-particles" />,
}));

import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import {
  getServerSupabaseAccessToken,
  getServerSupabaseAuthState,
} from "@/lib/supabase/server";

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  useCustomerWorkspaceStore.getState().clearLiveSession();
});

describe("Phase B Authentication, SSR & Real Customer Identity", () => {
  it("resolves verified Supabase SSR session cookies via getUser() and rejects stale/invalid sessions", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://gnqvmhqrrsasevomqvci.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-test");

    vi.mocked(cookies).mockResolvedValue({
      getAll: () => [{ name: "sb-gnqvmhqrrsasevomqvci-auth-token", value: "cookie-val" }],
      set: vi.fn(),
    } as never);

    vi.mocked(createServerClient).mockReturnValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: {
              id: "11111111-1111-4111-8111-111111111111",
              email: "ramaraju.test@navisure.test",
            },
          },
          error: null,
        }),
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: "ssr-verified-jwt-123" } },
          error: null,
        }),
      },
    } as never);

    const okState = await getServerSupabaseAuthState();
    expect(okState.user?.email).toBe("ramaraju.test@navisure.test");
    expect(okState.accessToken).toBe("ssr-verified-jwt-123");
    expect(await getServerSupabaseAccessToken()).toBe("ssr-verified-jwt-123");

    // Expired/tampered token where getUser() fails must return null even if getSession() would have cookie payload
    vi.mocked(createServerClient).mockReturnValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: null },
          error: { message: "JWT expired" },
        }),
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: "stale-jwt-should-not-leak" } },
          error: null,
        }),
      },
    } as never);

    const expiredToken = await getServerSupabaseAccessToken();
    expect(expiredToken).toBeNull();
  });

  it("hydrates live identity, consents, and empty first-time profile without mock Aarav fallbacks", async () => {
    const adapter = createLiveServiceAdapter({
      getAccessToken: async () => "ssr-verified-jwt-123",
    });

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/api/v1/auth/me")) {
        return new Response(
          JSON.stringify({
            user_id: "22222222-2222-4222-8222-222222222222",
            role: "customer",
            full_name: "Ramaraju Chekuri",
            email: "ramaraju.test@navisure.test",
            city_band: "Hyderabad (Tier 1 Metro)",
            preferred_locale: "en",
            verified_methods: ["google_oauth"],
            platform_privacy_acknowledged: true,
            has_customer_profile: false,
            onboarding_completion_percent: 0,
            data_origin: "live_verified",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/v1/onboarding/profile")) {
        return new Response(JSON.stringify({ profile: null }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/api/v1/consents")) {
        return new Response(
          JSON.stringify([
            {
              purpose: "financial_analysis",
              granted: true,
              template_version: "dpdp-v1",
              updated_at: "2026-12-15T04:00:00Z",
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("{}", { status: 404 });
    });

    const session = await adapter.getCurrentSession();
    expect(session?.fullName).toBe("Ramaraju Chekuri");
    expect(session?.hasCustomerProfile).toBe(false);
    expect(session?.onboardingCompletionPercent).toBe(0);
    expect(session?.platformPrivacyAcknowledged).toBe(true);

    const profile = await adapter.getDiscoveryProfile();
    expect(profile).toBeNull();

    const consents = await adapter.listConsents();
    expect(consents).toHaveLength(1);
    expect(consents[0]?.purpose).toBe("financial_analysis");
  });

  it("renders real customer first-time onboarding state on CustomerHeroBanner without Aarav or 85%", () => {
    renderWithIntl(
      <CustomerHeroBanner
        serviceMode="live"
        sessionStatus="authenticated"
        session={{
          userId: "22222222-2222-4222-8222-222222222222",
          role: "customer",
          fullName: "Ramaraju Chekuri",
          email: "ramaraju.test@navisure.test",
          preferredLocale: "en",
          verifiedMethods: ["google_oauth"],
          hasCustomerProfile: false,
          onboardingCompletionPercent: 0,
          platformPrivacyAcknowledged: false,
          dataOrigin: "live_verified",
        }}
        syntheticProfile={null}
        onOpenPreviewModal={vi.fn()}
      />,
    );

    expect(screen.getByText(/Welcome back, Ramaraju!/i)).toBeInTheDocument();
    expect(screen.getByText("0%")).toBeInTheDocument();
    expect(screen.getByTestId("dashboard-open-onboarding")).toHaveAttribute("href", "/onboarding");
    expect(screen.queryByText(/Aarav/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/85%/i)).not.toBeInTheDocument();
  });

  it("hydrates and cleanly clears customer workspace session store on logout", () => {
    const store = useCustomerWorkspaceStore.getState();
    store.hydrateLiveSession({
      session: {
        userId: "33333333-3333-4333-8333-333333333333",
        role: "customer",
        fullName: "Ramaraju Chekuri",
        email: "ramaraju.test@navisure.test",
        cityBand: "Hyderabad",
        preferredLocale: "en",
        verifiedMethods: ["google_oauth"],
        hasCustomerProfile: false,
        onboardingCompletionPercent: 0,
        platformPrivacyAcknowledged: true,
        dataOrigin: "live_verified",
      },
      profile: null,
      consents: [],
    });

    const hydrated = useCustomerWorkspaceStore.getState();
    expect(hydrated.accountProfileOrigin).toBe("live_verified");
    expect(hydrated.accountProfile.fullName).toBe("Ramaraju Chekuri");
    expect(hydrated.hydratedUserId).toBe("33333333-3333-4333-8333-333333333333");

    hydrated.clearLiveSession();
    const cleared = useCustomerWorkspaceStore.getState();
    expect(cleared.hydratedUserId).toBeNull();
    expect(cleared.consents).toHaveLength(0);
    expect(cleared.accountProfile.fullName).toBe("");
  });
});
