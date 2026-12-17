import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../messages/en.json";
import { AuthRecoveryExperience } from "@/features/auth/components/AuthRecoveryExperience";
import { LoginAuthCard } from "@/features/auth/components/LoginAuthCard";
import { RegisterCardShell } from "@/features/auth/register/RegisterCardShell";
import * as supabaseClient from "@/lib/supabase/client";
import {
  AccountStatusBlockedError,
  liveServiceAdapter,
} from "@/services/live-adapter";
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
  window.localStorage.clear();
  window.history.replaceState({}, "", "/");
});

describe("Phase 1 Authentication & Recovery Lifecycle", () => {
  it("renders prominent Google CTAs on both login and registration cards and surfaces oauth_cancelled error", async () => {
    renderWithIntl(<LoginAuthCard initialAuthError="oauth_cancelled" />);
    expect(screen.getByTestId("login-google-cta")).toBeInTheDocument();
    expect(screen.getByText(/Google sign-in was cancelled before completion/i)).toBeInTheDocument();

    const { unmount } = renderWithIntl(<RegisterCardShell />);
    expect(screen.getByTestId("register-google-cta")).toBeInTheDocument();
    unmount();
  });

  it("blocks login cleanly with exact server message when FastAPI returns 403 suspended", async () => {
    vi.spyOn(serviceProvider, "getServiceMode").mockReturnValue("live");
    vi.spyOn(supabaseClient, "isSupabaseConfigured").mockReturnValue(true);
    vi.spyOn(supabaseClient, "createSupabaseBrowserClient").mockReturnValue(null);
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/api/v1/auth/capabilities")) {
        return new Response(JSON.stringify({ google_oauth: true, email_password: true, email_otp: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/api/v1/auth/login")) {
        return new Response(
          JSON.stringify({ detail: "Account is suspended and cannot sign in." }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("{}", { status: 200 });
    });

    const user = userEvent.setup({ delay: null });
    renderWithIntl(<LoginAuthCard />);
    await user.type(screen.getByLabelText("Email address"), "suspended@navisure.test");
    await user.type(screen.getByLabelText("Password"), "SecurePass9");
    await user.click(screen.getByRole("button", { name: "Sign In with Email" }));

    expect(await screen.findByText("Account access restricted")).toBeInTheDocument();
    expect(screen.getByText(/Account is suspended and cannot sign in/i)).toBeInTheDocument();
  });

  it("detects expired recovery links and missing recovery tokens on /reset-password in live mode", async () => {
    vi.spyOn(serviceProvider, "getServiceMode").mockReturnValue("live");
    vi.spyOn(supabaseClient, "isSupabaseConfigured").mockReturnValue(true);
    vi.spyOn(supabaseClient, "createSupabaseBrowserClient").mockReturnValue(null);

    window.history.replaceState({}, "", "/reset-password?error=access_denied&error_code=otp_expired");
    const { unmount } = renderWithIntl(<AuthRecoveryExperience mode="reset_password" />);
    expect(await screen.findByText("Recovery Link Expired")).toBeInTheDocument();
    expect(screen.getByTestId("reset-submit-btn")).toBeDisabled();
    unmount();
  });

  it("exchanges PKCE code on /reset-password and enables password reset submission cleanly", async () => {
    vi.spyOn(serviceProvider, "getServiceMode").mockReturnValue("live");
    vi.spyOn(supabaseClient, "isSupabaseConfigured").mockReturnValue(true);
    vi.spyOn(supabaseClient, "createSupabaseBrowserClient").mockReturnValue({
      auth: {
        exchangeCodeForSession: vi.fn().mockResolvedValue({
          data: {
            session: {
              access_token: "pkce-recovery-jwt",
              refresh_token: "pkce-refresh-tok",
            },
          },
          error: null,
        }),
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: "pkce-recovery-jwt" } },
        }),
        setSession: vi.fn().mockResolvedValue({ data: {}, error: null }),
        signOut: vi.fn().mockResolvedValue({ error: null }),
      },
    } as never);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ password_updated: true, session_revoked: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    window.history.replaceState({}, "", "/reset-password?code=valid-recovery-code");
    const user = userEvent.setup({ delay: null });
    renderWithIntl(<AuthRecoveryExperience mode="reset_password" />);

    expect(await screen.findByText("Recovery Session Verified")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("reset-submit-btn")).not.toBeDisabled());

    await user.type(screen.getByTestId("reset-password-input"), "StrongNewPass9");
    await user.type(screen.getByTestId("reset-confirm-input"), "StrongNewPass9");
    await user.click(screen.getByTestId("reset-submit-btn"));

    expect(await screen.findByText("Password Updated")).toBeInTheDocument();
  });

  it("refreshes expired 401 session automatically and throws AccountStatusBlockedError on 403", async () => {
    window.localStorage.setItem("navisure.live.access_token", "expired-jwt");
    window.localStorage.setItem("navisure.live.refresh_token", "valid-refresh-tok");
    vi.spyOn(supabaseClient, "createSupabaseBrowserClient").mockReturnValue(null);

    let meCall = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/api/v1/auth/me")) {
        meCall += 1;
        if (meCall === 1) {
          return new Response(JSON.stringify({ detail: "Expired token" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            user_id: "uid-1",
            email: "cust@navisure.test",
            full_name: "Meera Nair",
            role: "customer",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/v1/auth/refresh")) {
        return new Response(
          JSON.stringify({ access_token: "fresh-jwt", refresh_token: "fresh-refresh" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("{}", { status: 200 });
    });

    const refreshed = await liveServiceAdapter.getCurrentSession();
    expect(refreshed?.email).toBe("cust@navisure.test");
    expect(window.localStorage.getItem("navisure.live.access_token")).toBe("fresh-jwt");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: "Account is deactivated" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await expect(liveServiceAdapter.getCurrentSession()).rejects.toBeInstanceOf(
      AccountStatusBlockedError,
    );
  });
});
