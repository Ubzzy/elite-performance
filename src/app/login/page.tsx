import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Wordmark } from "@/components/app/logo";
import { AuthForm } from "@/components/marketing/auth-form";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Sign in",
  description: `Sign in to ${APP_NAME} or create a free account.`,
};

export default function LoginPage() {
  return (
    <main id="main-content" className="flex min-h-dvh flex-col items-center px-4 py-10 sm:py-16">
      <Link href="/" aria-label={`${APP_NAME} home`} className="mb-10 rounded-lg">
        <Wordmark />
      </Link>
      <div className="flex w-full max-w-md animate-rise flex-col gap-6">
        <AuthForm />
        <aside className="flex gap-3 rounded-xl border border-transparent bg-surface/60 p-4 text-sm text-muted">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-accent-ink" aria-hidden="true" />
          <p>
            An account stores your profile, workouts, nutrition, recovery check-ins and measurements, private
            to you through database row-level security. Export or delete everything from Settings.{" "}
            <Link
              href="/privacy"
              className="font-medium text-foreground underline underline-offset-4 hover:text-accent-ink"
            >
              How your data is handled
            </Link>
          </p>
        </aside>
      </div>
    </main>
  );
}
