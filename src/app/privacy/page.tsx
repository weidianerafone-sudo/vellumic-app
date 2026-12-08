import type { Metadata } from "next";
import { shareMeta } from "@/lib/site";
import { PrivacyPolicy } from "@/components/legal/PrivacyPolicy";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Vellumic collects, uses and protects your information.",
  alternates: { canonical: "/privacy" },
  robots: { index: true, follow: true },
  ...shareMeta("/privacy", "Privacy Policy · Vellumic", "How Vellumic collects, uses and protects your information."),
};

/**
 * Contact address shown in the policy.
 * TODO (owner): replace with the email you want people to use for privacy requests.
 */
const CONTACT_EMAIL = "privacy@your-domain.com";

export default function PrivacyPage() {
  return <PrivacyPolicy contactEmail={CONTACT_EMAIL} />;
}
