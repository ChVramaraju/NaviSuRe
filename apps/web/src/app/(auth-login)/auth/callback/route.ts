import type { AppRole } from "@navisure/shared-config";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { buildLiveApiUrl } from "@/services/live-adapter";
import {
  isSafeInternalPath,
  resolvePostAuthDestination,
} from "@/services/role-routing";

async function resolveServerCallbackDestination(
  accessToken: string | null | undefined,
  requestedNext: string | null,
): Promise<string> {
  const safeNext = isSafeInternalPath(requestedNext) ? requestedNext : null;
  if (!accessToken) {
    return safeNext ?? "/dashboard";
  }
  try {
    const res = await fetch(buildLiveApiUrl("/api/v1/auth/me"), {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as {
        role?: AppRole;
        available_roles?: AppRole[];
      };
      if (data.role) {
        return resolvePostAuthDestination({
          nextPath: safeNext,
          role: data.role,
          availableRoles: data.available_roles,
        });
      }
    }
  } catch {
    // Fallback cleanly below if API check fails
  }
  return safeNext ?? "/dashboard";
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const oauthError = requestUrl.searchParams.get("error");
  const oauthErrorDesc = requestUrl.searchParams.get("error_description") ?? "";
  const code = requestUrl.searchParams.get("code");
  const requestedNext = requestUrl.searchParams.get("next");
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (oauthError) {
    const errUrl = new URL("/login", requestUrl.origin);
    const isCancelled =
      oauthError === "access_denied" ||
      /cancel|denied/i.test(oauthErrorDesc);
    errUrl.searchParams.set(
      "auth_error",
      isCancelled ? "oauth_cancelled" : "oauth_exchange_failed",
    );
    return NextResponse.redirect(errUrl);
  }

  if (!code) {
    const errUrl = new URL("/login", requestUrl.origin);
    errUrl.searchParams.set("auth_error", "oauth_state_invalid");
    return NextResponse.redirect(errUrl);
  }

  let accessToken: string | null = null;
  if (supabaseUrl && supabaseAnonKey) {
    const cookieStore = await cookies();
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        },
      },
    });
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      const errUrl = new URL("/login", requestUrl.origin);
      errUrl.searchParams.set("auth_error", "oauth_exchange_failed");
      return NextResponse.redirect(errUrl);
    }
    accessToken = data.session?.access_token ?? null;
  }

  const destination = await resolveServerCallbackDestination(accessToken, requestedNext);
  return NextResponse.redirect(new URL(destination, requestUrl.origin));
}
