import { Suspense } from "react";
import { SignIn1 } from "@/components/ui/modern-stunning-sign-in";

export const metadata = { title: "Sign in · Vellumic" };

export default function LoginPage() {
  return (
    // The form reads ?next= and ?error= from the URL, which needs a Suspense boundary.
    <Suspense fallback={<div className="min-h-dvh bg-canvas" />}>
      <SignIn1 />
    </Suspense>
  );
}
