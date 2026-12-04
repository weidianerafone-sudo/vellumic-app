import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-redirect";

/**
 * GET /auth/callback?code=...&next=/somewhere
 * Email links (confirm sign-up, reset password, change email) and Google sign-in
 * land here. We swap the one-time code for a login session, then open `next`.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  // Google sends ?error=access_denied when the user cancels.
  const isOAuth = searchParams.has("error") && !searchParams.get("error_code")?.startsWith("otp");
  return NextResponse.redirect(`${origin}/login?error=${isOAuth && !code ? "oauth" : "link"}`);
}
