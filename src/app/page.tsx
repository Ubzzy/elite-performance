import {
  Bot,
  CalendarCheck,
  ClipboardList,
  Dumbbell,
  HeartPulse,
  ShieldCheck,
  Timer,
  TrendingUp,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { ProductPreview } from "@/components/marketing/product-preview";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const features: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: ClipboardList,
    title: "Personalized training plans",
    body: "Your goal, experience, schedule, equipment and any movements you want to avoid shape the split, exercise selection and weekly volume. Every choice comes with a short rationale.",
  },
  {
    icon: Dumbbell,
    title: "Fast logging, real progression",
    body: "Big touch targets, your last performance beside every set and saves as you go. Progressive overload suggestions tell you when to add load or reps, and why.",
  },
  {
    icon: UtensilsCrossed,
    title: "Nutrition that does the math",
    body: "Calorie, protein and water targets estimated from your profile, labelled as estimates. Log quickly with saved meals, or switch nutrition tracking off entirely.",
  },
  {
    icon: HeartPulse,
    title: "Recovery and readiness",
    body: "A quick check-in on sleep, energy, soreness and stress produces a readiness estimate and plain advice: train as planned, reduce, or recover.",
  },
  {
    icon: Bot,
    title: "An optional AI coach",
    body: "Rule-based insights from your own data work with AI switched off. If you opt in, an AI model can answer questions using a summarized context, never your raw history.",
  },
  {
    icon: ShieldCheck,
    title: "Privacy by design",
    body: "Database row-level security means each account can only read its own rows. Export or delete your data from Settings at any time.",
  },
];

const timeGoals: { icon: LucideIcon; label: string; target: string; detail: string }[] = [
  {
    icon: CalendarCheck,
    label: "Daily dashboard review",
    target: "≈ 2–3 min",
    detail: "The next action is the first thing you see.",
  },
  {
    icon: Dumbbell,
    label: "Workout logging",
    target: "Minimal taps",
    detail: "Autosave, previous performance visible, sensible defaults.",
  },
  {
    icon: Timer,
    label: "Nutrition & recovery update",
    target: "≈ 1–2 min",
    detail: "Optional, with saved meals and one-screen check-ins.",
  },
  {
    icon: TrendingUp,
    label: "Weekly review",
    target: "< 10 min",
    detail: "Trends and records summarized for you.",
  },
];

const steps = [
  {
    title: "Answer a few questions",
    body: "Goal, experience, training days, session length and equipment. Advanced details stay optional.",
  },
  {
    title: "Get a plan that fits",
    body: "A weekly program with exercises, sets, rep ranges and rest times, explained in plain language.",
  },
  {
    title: "Train, log and adjust",
    body: "Log sets in seconds. Suggestions adapt to what you actually lifted and how recovered you feel.",
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="bg-grid absolute inset-0 [mask-image:radial-gradient(70%_60%_at_50%_0%,black,transparent)]"
          />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-14 sm:px-6 md:pt-20 lg:grid-cols-[1.1fr_0.9fr] lg:px-8 lg:pb-28">
            <div className="flex animate-rise flex-col items-start gap-6">
              <p className="rounded-full border border-border-strong bg-surface px-3 py-1 text-xs font-semibold uppercase tracking-wider text-muted">
                Training · Nutrition · Recovery · Coaching
              </p>
              <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight text-balance sm:text-5xl lg:text-6xl">
                A plan built for you. <span className="text-accent">Logged in seconds.</span>
              </h1>
              <p className="max-w-xl text-lg leading-relaxed text-muted">
                ELITE PERFORMANCE turns your goal, schedule and equipment into a personalized training plan,
                then makes every session quick to log and clear to progress. Nutrition, recovery and an
                optional AI coach sit alongside it, without getting in the way.
              </p>
              <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                <Link href="/demo" className={cn(buttonVariants({ size: "touch" }))}>
                  Explore the demo
                </Link>
                <Link href="/login" className={cn(buttonVariants({ variant: "secondary", size: "touch" }))}>
                  Sign in
                </Link>
              </div>
              <p className="text-sm text-subtle">
                No account needed for the demo. Sample data stays in your browser.
              </p>
            </div>
            <ProductPreview className="mx-auto w-full max-w-md animate-rise [animation-delay:120ms]" />
          </div>
        </section>

        {/* Features */}
        <section
          id="features"
          aria-labelledby="features-title"
          className="scroll-mt-20 border-t border-border"
        >
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 id="features-title" className="font-display text-[2.25rem] leading-[1.02] font-bold sm:text-[3rem]">
                Everything a serious lifter needs, nothing that wastes time
              </h2>
              <p className="mt-4 text-lg text-muted">
                Evidence-informed defaults, clear numbers and a single obvious next step.
              </p>
            </div>
            <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, body }) => (
                <li key={title} className="rounded-xl border border-border bg-surface p-6 shadow-card">
                  <div className="flex size-11 items-center justify-center rounded-xl bg-accent-soft text-accent">
                    <Icon className="size-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Minimal time */}
        <section aria-labelledby="time-title" className="border-t border-border bg-surface/40">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-8">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-secondary">
                Minimal time commitment
              </p>
              <h2 id="time-title" className="mt-3 font-display text-[2.25rem] leading-[1.02] font-bold sm:text-[3rem]">
                Less time managing the app than training
              </h2>
              <p className="mt-4 text-lg leading-relaxed text-muted">
                Calculations are automated, meals and templates are reusable, and you are never asked the same
                question twice. No streak pressure and no unnecessary notifications.
              </p>
              <p className="mt-4 text-sm text-subtle">
                The targets shown are design goals that guide the product, not measured results.
              </p>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2">
              {timeGoals.map(({ icon: Icon, label, target, detail }) => (
                <li
                  key={label}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-5"
                >
                  <Icon className="size-5 text-secondary" aria-hidden="true" />
                  <div>
                    <p className="text-sm text-muted">{label}</p>
                    <p className="tabular mt-1 font-display text-[1.875rem] leading-[1.02] font-bold">{target}</p>
                  </div>
                  <p className="text-sm text-muted">{detail}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* How it works */}
        <section aria-labelledby="how-title" className="border-t border-border">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
            <h2 id="how-title" className="font-display text-[2.25rem] leading-[1.02] font-bold sm:text-[3rem]">
              How it works
            </h2>
            <ol className="mt-10 grid gap-4 md:grid-cols-3">
              {steps.map((step, i) => (
                <li key={step.title} className="relative rounded-xl border border-border bg-surface p-6">
                  <span className="tabular flex size-9 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground">
                    {i + 1}
                  </span>
                  <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Privacy + CTA */}
        <section aria-labelledby="cta-title" className="border-t border-border">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-2xl border border-border-strong bg-surface p-8 sm:p-12">
              <div
                aria-hidden="true"
                className="absolute -right-24 -top-24 size-72 rounded-full bg-[radial-gradient(circle,rgb(255_107_44/0.16),transparent_70%)]"
              />
              <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-2xl">
                  <h2 id="cta-title" className="font-display text-[2.25rem] leading-[1.02] font-bold">
                    See it with realistic sample data
                  </h2>
                  <p className="mt-3 text-muted">
                    The demo runs entirely in your browser with clearly labelled sample data: no sign-up, no
                    personal information, nothing sent to a server. Read exactly what an account stores in the{" "}
                    <Link
                      href="/privacy"
                      className="font-medium text-foreground underline underline-offset-4 hover:text-accent"
                    >
                      privacy overview
                    </Link>
                    .
                  </p>
                </div>
                <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
                  <Link href="/demo" className={cn(buttonVariants({ size: "touch" }))}>
                    Explore the demo
                  </Link>
                  <Link href="/login" className={cn(buttonVariants({ variant: "outline", size: "touch" }))}>
                    Sign in
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
