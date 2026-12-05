import { PrivacyPolicy } from "@/components/legal/PrivacyPolicy";

export const metadata = {
  title: "Privacy Policy · Vellumic",
  description: "How Vellumic collects, uses and protects your information.",
};

/**
 * Contact address shown in the policy.
 * TODO (owner): replace with the email you want people to use for privacy requests.
 */
const CONTACT_EMAIL = "privacy@your-domain.com";

export default function PrivacyPage() {
  return <PrivacyPolicy contactEmail={CONTACT_EMAIL} />;
}
