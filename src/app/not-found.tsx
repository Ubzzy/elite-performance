import { Compass } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Wordmark } from "@/components/app/logo";
import { buttonVariants } from "@/components/ui/button";
import { APP_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center"
    >
      <Link href="/" aria-label={`${APP_NAME} home`} className="rounded-lg">
        <Wordmark />
      </Link>
      <div className="flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent-ink">
        <Compass className="size-7" aria-hidden="true" />
      </div>
      <div className="flex flex-col gap-2">
        <p className="tabular text-sm font-semibold text-accent-ink">404</p>
        <h1 className="font-display text-[2.25rem] leading-[1.02] font-bold">This page doesn&apos;t exist</h1>
        <p className="max-w-md text-muted">
          The link may be old or mistyped. Here are a few places to go instead.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/app" className={cn(buttonVariants())}>
          Open the app
        </Link>
        <Link href="/" className={cn(buttonVariants({ variant: "secondary" }))}>
          Home
        </Link>
      </div>
    </main>
  );
}
