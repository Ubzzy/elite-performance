import type { Metadata } from "next";
import Link from "next/link";

import { Wordmark } from "@/components/app/logo";
import { ResetForm } from "@/components/marketing/reset-form";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Reset your password",
  description: `Choose a new password for your ${APP_NAME} account.`,
  robots: { index: false },
  // The email's link carries a one-time token in the address: never pass it on.
  referrer: "no-referrer",
};

export default function ResetPage() {
  return (
    <main id="main-content" className="flex min-h-dvh flex-col items-center px-4 py-10 sm:py-16">
      <Link href="/" aria-label={`${APP_NAME} home`} className="mb-10 rounded-lg">
        <Wordmark />
      </Link>
      <div className="w-full max-w-md animate-rise">
        <ResetForm />
      </div>
    </main>
  );
}
