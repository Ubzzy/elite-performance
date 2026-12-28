import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "What ELITE PERFORMANCE stores, where it lives, who receives it, and how to export or delete it.",
};

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-t border-border pt-8">
      <h2 id={id} className="text-xl font-semibold tracking-tight">
        {title}
      </h2>
      <div className="flex flex-col gap-3 leading-relaxed text-muted [&_strong]:font-semibold [&_strong]:text-foreground">
        {children}
      </div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 sm:px-6">
        <header className="flex flex-col gap-3">
          <p className="text-sm font-semibold uppercase tracking-[0.12em] text-subtle">Privacy</p>
          <h1 className="font-display text-[2.25rem] leading-[1.02] font-bold sm:text-[3rem]">
            Your data, in plain language
          </h1>
          <p className="text-lg leading-relaxed text-muted">
            Fitness data is personal. This page explains what ELITE PERFORMANCE stores, where it lives, which
            services receive it and how you stay in control.
          </p>
        </header>

        <div className="mt-10 flex flex-col gap-8">
          <Section id="what" title="What is stored">
            <p>When you use an account, the app stores only what you enter or what it calculates from it:</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong>Profile:</strong> display name, optional age, sex, height, weight and body fat, goal,
                experience, schedule, equipment, movements to avoid, diet preferences and allergies, units and
                app settings.
              </li>
              <li>
                <strong>Training:</strong> your generated plan, workout sessions and every logged set.
              </li>
              <li>
                <strong>Nutrition:</strong> food entries, saved meals, water intake and supplements, if you
                use them.
              </li>
              <li>
                <strong>Recovery:</strong> daily check-ins (sleep, energy, soreness, stress and a pain flag).
              </li>
              <li>
                <strong>Measurements:</strong> body weight and circumference measurements.
              </li>
              <li>
                <strong>Progress photos (optional):</strong> kept in a private storage bucket and shown only
                through short-lived signed links.
              </li>
            </ul>
            <p>
              There are no advertising trackers and your data is never sold. Opening the site sends the owner
              a visit notice, described below.
            </p>
          </Section>

          <Section id="where" title="Where it lives">
            <p>
              Account data is stored in a <strong>Supabase PostgreSQL</strong> database. Row-level security
              policies in the database mean every query runs as you, and you can only read or change your own
              rows. Hiding a button is never what protects your data; the database enforces it.
            </p>
            <p>
              <strong>Demo mode</strong> is different: its sample data, and anything you change while
              exploring, lives only in your browser&apos;s local storage. None of the demo&apos;s data is sent
              to a server. Clearing your browser data or choosing &ldquo;Reset demo&rdquo; removes it.
            </p>
          </Section>

          <Section id="third-parties" title="Which services receive it">
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong>Supabase</strong> hosts the database, sign-in and photo storage.
              </li>
              <li>
                <strong>Vercel</strong> (when the app is deployed there) hosts the web application and
                processes requests to it.
              </li>
              <li>
                <strong>The owner&apos;s website</strong> receives a visit notice when you open a page (see{" "}
                <a
                  href="#visits"
                  className="font-medium text-foreground underline underline-offset-4 hover:text-accent-ink"
                >
                  Visit notices
                </a>
                ).
              </li>
              <li>
                <strong>An AI provider</strong>, only if you turn on AI coaching and give consent. It receives
                a summarized context (for example recent training volume and averages), not your full history,
                photos or contact details. With AI off, the coach uses rules that run without any third party.
              </li>
            </ul>
          </Section>

          <Section id="visits" title="Visit notices">
            <p>
              When you open the site, your browser sends a short visit notice to the project owner&apos;s own
              website (delawala.net). It says which page was opened (every page inside the app counts as
              &ldquo;/app&rdquo;, and nothing after a &ldquo;?&rdquo; or &ldquo;#&rdquo; is included) and
              which site linked you here. It never includes your account, workouts, food, health data or
              anything you type.
            </p>
            <p>
              Like any request on the internet, it carries your network (IP) address. The owner&apos;s site
              uses it to look up a rough location (city, region and country) and network name through an IP
              lookup service, keeps only a scrambled form of the address, and adds your device type, browser
              and language from the request. The owner gets an email and a row in a private spreadsheet for
              each visit. It is sent once per page load, and never from the demo&apos;s data.
            </p>
          </Section>

          <Section id="control" title="Export and deletion">
            <p>
              In <strong>Settings</strong> you can download everything the app stores about you as a file, and
              delete all of your data. For accounts, deletion also removes the account itself and any photos.
            </p>
          </Section>

          <Section id="medical" title="Not medical advice">
            <p>
              ELITE PERFORMANCE provides general fitness information. Calorie targets, readiness scores and
              similar numbers are estimates. The app does not diagnose or treat any condition. Speak to a
              qualified professional before changing your training or diet, and stop any exercise that causes
              pain.
            </p>
          </Section>

          <Section id="project" title="About this project">
            <p>
              ELITE PERFORMANCE is a portfolio project, not a commercial service. If you just want to look
              around, the{" "}
              <Link
                href="/demo"
                className="font-medium text-foreground underline underline-offset-4 hover:text-accent-ink"
              >
                demo
              </Link>{" "}
              needs no account and no personal information.
            </p>
          </Section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
