import {
  BookOpenCheck,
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
    icon: BookOpenCheck,
    title: "A coach that shows its sources",
    body: "Plain answers about your own training, worked out from fixed rules and what you logged. Where a claim rests on research, you see the source.",
  },
  {
    icon: ShieldCheck,
    title: "Privacy by design",
    body: "Database row-level security means each account can only read its own rows. Export or delete your data from Settings at any time.",
  },
];

/** Real screens from the demo, captured by CI from the running app. */
const screens = [
  {
    name: "dashboard",
    title: "Today, at a glance",
    body: "Today's session drawn on the body with one button to start, or on a rest day, what's next and a short mobility routine. Readiness and food sit underneath.",
    alt: "The dashboard on a phone on a rest day: the next session with its muscles highlighted on a body figure, a mobility suggestion, and readiness, calories and protein below.",
  },
  {
    name: "nutrition",
    title: "Food without the fuss",
    body: "Calorie and protein targets labelled as estimates, quick logging and saved meals. Switch it off if you don't track food.",
    alt: "The nutrition screen on a phone: today's calorie and protein rings against targets marked as calculated estimates.",
  },
  {
    name: "progress",
    title: "Progress you can trust",
    body: "Estimated one-rep max, heaviest sets and plateaus, with how each number is worked out.",
    alt: "The strength progress screen on a phone: the chosen exercise, a possible plateau note, and estimated one-rep max and heaviest set.",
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
          <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 pb-16 pt-8 sm:px-6 md:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:px-8 lg:pb-24">
            <div className="flex animate-rise flex-col items-start gap-5">
              <h1 className="font-display text-[3rem] leading-[0.88] font-extrabold uppercase text-balance sm:text-[4.5rem] lg:text-[5.25rem]">
                A plan built for you. <span className="text-accent-ink">Logged in seconds.</span>
              </h1>
              <p className="max-w-lg text-lg leading-relaxed text-muted">
                Training plans, fast workout logging, food and recovery in one place.
              </p>
              <div className="flex w-full flex-col gap-2 sm:w-auto">
                <Link href="/demo" className={cn(buttonVariants({ size: "touch" }), "w-full sm:w-auto")}>
                  Try the demo
                </Link>
                <p className="text-sm text-subtle">No sign-up. Sample data stays in your browser.</p>
              </div>
            </div>
            <figure className="mx-auto w-full max-w-[19rem] animate-rise [animation-delay:120ms] lg:max-w-[21rem]">
              <picture>
                <source media="(prefers-color-scheme: light)" srcSet="/screens/workout-light.webp" />
                <img
                  src="/screens/workout-dark.webp"
                  alt="The workout screen on a phone: Barbell Bench Press with large weight and reps fields, last time's result and a Log set button."
                  width={540}
                  height={998}
                  fetchPriority="high"
                  decoding="async"
                  className="w-full rounded-2xl bg-surface shadow-pop"
                />
              </picture>
              <figcaption className="mt-3 text-center text-xs text-subtle">
                The workout screen, with demo data
              </figcaption>
            </figure>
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
              <h2
                id="features-title"
                className="font-display text-[2.25rem] leading-[0.95] font-bold uppercase sm:text-[3rem]"
              >
                Everything a serious lifter needs, nothing that wastes time
              </h2>
              <p className="mt-4 text-lg text-muted">
                Evidence-informed defaults, clear numbers and a single obvious next step.
              </p>
            </div>
            <ul className="mt-12 grid gap-10 md:grid-cols-3">
              {screens.map((sc) => (
                <li key={sc.name} className="flex flex-col gap-4">
                  <picture>
                    <source media="(prefers-color-scheme: light)" srcSet={`/screens/${sc.name}-light.webp`} />
                    <img
                      src={`/screens/${sc.name}-dark.webp`}
                      alt={sc.alt}
                      width={540}
                      height={998}
                      loading="lazy"
                      decoding="async"
                      className="mx-auto w-full max-w-[17rem] rounded-2xl bg-surface shadow-pop"
                    />
                  </picture>
                  <div>
                    <h3 className="font-display text-[1.5rem] leading-none font-bold">{sc.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{sc.body}</p>
                  </div>
                </li>
              ))}
            </ul>
            <ul className="mt-14 grid gap-x-8 gap-y-6 border-t border-border/70 pt-8 sm:grid-cols-2 lg:grid-cols-4">
              {features.slice(2).map(({ icon: Icon, title, body }) => (
                <li key={title}>
                  <Icon className="size-5 text-accent-ink" aria-hidden="true" />
                  <h3 className="mt-3 font-display text-lg leading-none font-bold">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Minimal time */}
        <section aria-labelledby="time-title" className="border-t border-border bg-surface/40">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-secondary">
                Minimal time commitment
              </p>
              <h2
                id="time-title"
                className="mt-3 font-display text-[2.25rem] leading-[0.95] font-bold uppercase sm:text-[3rem]"
              >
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
                <li key={label} className="flex flex-col gap-3 rounded-xl bg-surface p-5">
                  <Icon className="size-5 text-secondary" aria-hidden="true" />
                  <div>
                    <p className="text-sm text-muted">{label}</p>
                    <p className="tabular mt-1 font-display text-[1.875rem] leading-[1.02] font-bold">
                      {target}
                    </p>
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
            <h2
              id="how-title"
              className="font-display text-[2.25rem] leading-[0.95] font-bold uppercase sm:text-[3rem]"
            >
              How it works
            </h2>
            <ol className="mt-10 grid gap-x-8 gap-y-10 md:grid-cols-3">
              {steps.map((step, i) => (
                <li key={step.title} className="relative border-t-2 border-accent pt-5">
                  <span className="tabular font-display text-[3rem] leading-none font-extrabold text-accent-ink">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className="mt-3 font-display text-[1.5rem] leading-none font-bold">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Privacy + CTA */}
        <section aria-labelledby="cta-title" className="border-t border-border">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-2xl bg-surface-2 p-8 sm:p-12">
              <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-2xl">
                  <h2
                    id="cta-title"
                    className="font-display text-[2.25rem] leading-[0.95] font-bold uppercase"
                  >
                    See it with realistic sample data
                  </h2>
                  <p className="mt-3 text-muted">
                    The demo runs entirely in your browser with clearly labelled sample data: no sign-up, no
                    personal information, nothing sent to a server. Read exactly what an account stores in the{" "}
                    <Link
                      href="/privacy"
                      className="font-medium text-foreground underline underline-offset-4 hover:text-accent-ink"
                    >
                      privacy overview
                    </Link>
                    .
                  </p>
                </div>
                <Link href="/demo" className={cn(buttonVariants({ size: "touch" }), "shrink-0")}>
                  Try the demo
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
