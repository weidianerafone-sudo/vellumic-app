/**
 * Two-step sign-in with an authenticator app (TOTP, Supabase MFA).
 * Once it is on, the database only answers sessions that passed the code step
 * (see the "Require 2FA when turned on" policies).
 */
import type { createClient } from "@/lib/supabase/client";

type Client = ReturnType<typeof createClient>;

/** Keep only digits, at most 6 (people paste "123 456" or "123-456"). */
export function cleanCode(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 6);
}

export const isFullCode = (code: string) => /^\d{6}$/.test(code);

/** The secret in groups of 4, easier to type by hand. */
export function groupSecret(secret: string): string {
  return secret.replace(/\s+/g, "").replace(/(.{4})(?=.)/g, "$1 ");
}

/** Friendly error text for the usual MFA errors. */
export function mfaErrorKey(message: string | undefined): string {
  const m = (message ?? "").toLowerCase();
  if (/rate|too many/.test(m)) return "Too many tries. Please wait a minute and try again.";
  if (/disabled|not enabled/.test(m)) return "Two-step sign-in isn't switched on for this app yet.";
  if (/expired/.test(m)) return "That code expired. Try the newest one.";
  if (/invalid|incorrect|code/.test(m)) return "That code didn't work. Check the time on your phone and try the newest code.";
  return "Something went wrong. Please try again.";
}

/** True when this session still has to enter a code (2FA on, code not given yet). */
export async function needsCode(sb: Client): Promise<boolean> {
  const { data, error } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !data) return false;
  return data.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

/** The user's verified authenticator, if 2FA is on. */
export async function verifiedFactor(sb: Client) {
  const { data, error } = await sb.auth.mfa.listFactors();
  if (error) throw error;
  return data.totp.find((f) => f.status === "verified") ?? null;
}

/** Check a code against the verified authenticator; raises the session to aal2. */
export async function verifyCode(sb: Client, code: string): Promise<{ error?: string }> {
  try {
    const factor = await verifiedFactor(sb);
    if (!factor) return { error: "Two-step sign-in is not turned on." };
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    return error ? { error: mfaErrorKey(error.message) } : {};
  } catch (e) {
    return { error: mfaErrorKey((e as Error)?.message) };
  }
}
