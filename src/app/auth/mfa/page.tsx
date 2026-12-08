import { Suspense } from "react";
import { MfaChallenge } from "@/components/account/MfaChallenge";

export const metadata = { title: "Two-step sign-in · Vellumic" };

export default function MfaPage() {
  return (
    // Reads ?next= from the URL, which needs a Suspense boundary.
    <Suspense fallback={<div className="min-h-dvh bg-canvas" />}>
      <MfaChallenge />
    </Suspense>
  );
}
