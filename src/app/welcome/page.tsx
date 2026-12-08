import { Suspense } from "react";
import type { Metadata } from "next";
import { Landing } from "@/components/landing/Landing";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, shareMeta } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: `${SITE_NAME} · ${SITE_TAGLINE}` },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/welcome" },
  robots: { index: true, follow: true },
  ...shareMeta("/welcome", `${SITE_NAME} · ${SITE_TAGLINE}`, SITE_DESCRIPTION),
};

export default function WelcomePage() {
  return (
    // The page reads ?deleted=1 from the URL, which needs a Suspense boundary.
    <Suspense fallback={<div className="min-h-dvh bg-canvas" />}>
      <Landing />
    </Suspense>
  );
}
