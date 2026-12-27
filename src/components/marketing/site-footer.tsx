import Link from "next/link";

import { Wordmark } from "@/components/app/logo";

export function SiteFooter() {
  return (
    <footer className="pb-safe border-t border-border bg-surface/40">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <Wordmark />
          <nav aria-label="Footer" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            <Link href="/demo" className="inline-flex min-h-11 items-center px-1 hover:text-foreground">
              Demo
            </Link>
            <Link href="/login" className="inline-flex min-h-11 items-center px-1 hover:text-foreground">
              Sign in
            </Link>
            <Link href="/privacy" className="inline-flex min-h-11 items-center px-1 hover:text-foreground">
              Privacy
            </Link>
          </nav>
        </div>
        <div className="flex flex-col gap-2 text-xs leading-relaxed text-subtle">
          <p>
            ELITE PERFORMANCE is a portfolio project built to demonstrate product and engineering work. It is
            not a commercial service.
          </p>
          <p>
            It offers general fitness information, not medical advice. Talk to a qualified professional before
            starting a new training or nutrition program, and stop any exercise that causes pain.
          </p>
        </div>
      </div>
    </footer>
  );
}
