import { Suspense } from "react";
import type { Metadata } from "next";
import { Landing } from "@/components/landing/Landing";

export const metadata: Metadata = {
  title: "Vellumic · Calendar, journal and archive in one calm place",
  description:
    "Plan your days, write a short daily journal and keep the moments, projects and findings worth remembering. Free, private and works on every device.",
};

export default function WelcomePage() {
  return (
    // The page reads ?deleted=1 from the URL, which needs a Suspense boundary.
    <Suspense fallback={<div className="min-h-dvh bg-canvas" />}>
      <Landing />
    </Suspense>
  );
}
