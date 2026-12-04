import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-redirect";

/**
 * GET /auth/confirm?token_hash=...&type=email
 * Confirms an email link directly. Unlike /auth/callback, this works even when
 * the link is opened in a different browser or device than the sign-up form
 * (e.g. Gmail on your phone). Used by the email template in Supabase:
 *   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
 */
const ALLOWED_TYPES = ["signup", "email", "invite", "magiclink", "recovery", "email_change"] as const;

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const type = (ALLOWED_TYPES as readonly string[]).includes(rawType ?? "") ? (rawType as EmailOtpType) : null;
  const next = safeNext(searchParams.get("next"));

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    console.error("[auth/confirm]", error.message);
  }

  return NextResponse.redirect(`${origin}/login?error=link`);
}
