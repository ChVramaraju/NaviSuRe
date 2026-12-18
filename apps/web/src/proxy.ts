import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/onboarding",
  "/discovery",
  "/profile",
  "/needs-analysis",
  "/future-shield",
  "/recommendations",
  "/policy-lens",
  "/advisor-ai",
  "/voice",
  "/advisors",
  "/appointments",
  "/notifications",
  "/settings",
  "/advisor",
  "/admin",
] as const;

function isProtectedRoute(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export async function proxy(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_SERVICE_MODE !== "live") {
    return NextResponse.next();
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const { pathname, search } = request.nextUrl;
  if (!supabaseUrl || !supabaseAnonKey) {
    if (isProtectedRoute(pathname)) {
      return new NextResponse(
        "Authentication service is not configured. Protected routes fail closed.",
        {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
        },
      );
    }
    return NextResponse.next();
  }

  // Always overwrite with server-verified pathname so layouts can safely exempt /advisor/onboarding
  // without trusting any client-supplied header.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-navisure-pathname", pathname);

  let response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({
          request: { headers: requestHeaders },
        });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  const effectiveUser = authError ? null : user;

  if (!effectiveUser && pathname === "/" && request.nextUrl.searchParams.get("landing") !== "1") {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (!effectiveUser && isProtectedRoute(pathname)) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|branding/|images/|.*\\.(?:svg|png|jpg|jpeg|webp|woff2?)$).*)",
  ],
};
