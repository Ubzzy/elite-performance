import type { ReactNode } from "react";

import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { SUPPORT_EMAIL } from "@/lib/brand";

export const legalLink = "font-medium text-foreground underline underline-offset-4 hover:text-accent-ink";

/** The support address as a link, or a plain marker while none has been chosen. */
export function SupportAddress({ className = legalLink }: { className?: string }) {
  if (!SUPPORT_EMAIL) return <span>[support address]</span>;
  return (
    <a href={`mailto:${SUPPORT_EMAIL}`} className={className}>
      {SUPPORT_EMAIL}
    </a>
  );
}

export function LegalSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-t border-border pt-8">
      <h2 id={id} className="scroll-mt-20 text-xl font-semibold tracking-tight">
        {title}
      </h2>
      <div className="flex flex-col gap-3 leading-relaxed text-muted [&_strong]:font-semibold [&_strong]:text-foreground">
        {children}
      </div>
    </section>
  );
}

export function LegalPage({
  label,
  title,
  intro,
  updated,
  children,
}: {
  label: string;
  title: string;
  intro: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 sm:px-6">
        <header className="flex flex-col gap-3">
          <p className="text-sm font-semibold uppercase tracking-[0.12em] text-subtle">{label}</p>
          <h1 className="font-display text-[2.25rem] leading-[1.02] font-bold sm:text-[3rem]">{title}</h1>
          <p className="text-lg leading-relaxed text-muted">{intro}</p>
          <p className="text-sm text-subtle">Last updated {updated}</p>
        </header>
        <div className="mt-10 flex flex-col gap-8">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}
