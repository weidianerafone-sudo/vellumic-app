import { Suspense } from "react";
import { Logo } from "@/components/shell/IconRail";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in · Vellumic" };

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo className="mb-5 size-12 text-xl" />
          <h1 className="text-[26px] font-extrabold tracking-tight">Welcome to Vellumic</h1>
          <p className="mt-1.5 text-sm text-muted">
            Your calendar, daily journal and personal archive.
          </p>
        </div>
        <div className="rounded-3xl border border-line bg-surface p-6 shadow-[0_20px_50px_-20px_rgb(49_46_129/0.25)] md:p-8">
          <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-panel" />}>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
