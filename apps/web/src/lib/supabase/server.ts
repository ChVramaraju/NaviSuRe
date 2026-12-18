import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";

export interface ServerSupabaseAuthState {
  user: User | null;
  accessToken: string | null;
  authError: string | null;
}

/**
 * Server-side Supabase client backed by Next.js request/response cookies (`@supabase/ssr`).
 * Reads cookies on Server Components, Route Handlers, and Server Actions cleanly and
 * safely ignores read-only cookie mutation attempts inside immutable Server Component renders.
 */
export async function createSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot mutate response cookies directly;
          // `src/proxy.ts` handles refreshed cookie persistence on the response.
        }
      },
    },
  });
}

/**
 * Resolve verified Supabase Auth identity & access token from server cookies.
 * Always calls `supabase.auth.getUser()` first so expired/revoked tokens are rejected
 * or refreshed via Supabase Auth rather than trusting raw cookie contents.
 */
async function resolveServerSupabaseAuthStateUncached(): Promise<ServerSupabaseAuthState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { user: null, accessToken: null, authError: "supabase_unconfigured" };
  }

  try {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        user: null,
        accessToken: null,
        authError: userError?.message ?? null,
      };
    }

    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      return {
        user: null,
        accessToken: null,
        authError: sessionError?.message ?? "missing_session_token",
      };
    }

    return {
      user,
      accessToken: session.access_token,
      authError: null,
    };
  } catch (err) {
    return {
      user: null,
      accessToken: null,
      authError: err instanceof Error ? err.message : "supabase_server_auth_error",
    };
  }
}

export const getServerSupabaseAuthState = cache(resolveServerSupabaseAuthStateUncached);

export async function getServerSupabaseAccessToken(): Promise<string | null> {
  const state = await getServerSupabaseAuthState();
  return state.accessToken;
}
