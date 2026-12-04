import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";

/** Pages anyone can open without signing in. */
const PUBLIC_PATHS = ["/welcome", "/login", "/auth", "/privacy"];

/**
 * Runs before every page request:
 * 1. refreshes the user's login session cookie,
 * 2. sends signed-out visitors to /login,
 * 3. sends signed-in users away from /login.
 * API routes check the login themselves and answer 401 instead of redirecting.
 */
export async function updateSession(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // Email links sometimes land on "/?code=...": finish the sign-in at /auth/callback.
  if (searchParams.has("code") && !pathname.startsWith("/auth/callback")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers ?? {}).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  // Do not add code between createServerClient and getClaims():
  // it can cause users to be logged out at random.
  const { data } = await supabase.auth.getClaims();
  const signedIn = !!data?.claims?.sub;

  const isApi = pathname.startsWith("/api");
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  const redirectTo = (path: string, next?: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = next ? `?next=${encodeURIComponent(next)}` : "";
    const redirect = NextResponse.redirect(url);
    // Keep any refreshed session cookies.
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };

  // Signed-out visitors see the landing page at "/", and the login page elsewhere.
  if (!signedIn && pathname === "/") {
    return redirectTo("/welcome");
  }
  if (!signedIn && !isPublic && !isApi) {
    return redirectTo("/login", pathname);
  }
  if (signedIn && pathname === "/login") {
    return redirectTo("/");
  }

  return response;
}
