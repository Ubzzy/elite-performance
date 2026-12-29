import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage, legalLink, LegalSection, SupportAddress } from "@/components/legal/legal-page";
import { APP_NAME, OPERATOR_NAME } from "@/lib/brand";
import { HEALTH_DETAILS, MIN_AGE } from "@/lib/consent";

export const metadata: Metadata = {
  title: "Privacy",
  description: `What ${APP_NAME} stores, why, who receives it, and how to export or delete it.`,
};

export default function PrivacyPage() {
  return (
    <LegalPage
      label="Privacy"
      title="Your data, in plain language"
      intro={`Fitness data is personal. This page explains what ${APP_NAME} stores and why, where it lives, who receives it and how you stay in control.`}
      updated="January 2027"
    >
      <LegalSection id="who" title="Who is responsible">
        <p>
          {OPERATOR_NAME}, an individual in Ontario, Canada, runs {APP_NAME} and is responsible for your data.
          Write to <SupportAddress /> with a question, a request or a complaint. You can also complain to the{" "}
          <strong>Office of the Privacy Commissioner of Canada</strong>.
        </p>
        <p>The app is for people {MIN_AGE} and older.</p>
      </LegalSection>

      <LegalSection id="what" title="What is stored, and why">
        <p>
          <strong>Your account:</strong> your email address and a scrambled form of your password, to sign you
          in. Also the date you agreed to the terms and to storing health details.
        </p>
        <p>
          <strong>Your health and training details:</strong> only what you enter, and what the app works out
          from it. You&apos;re asked to agree before any of it is stored.
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          {HEALTH_DETAILS.map(({ what, why }) => (
            <li key={what}>
              <strong>{what}</strong> {why}
            </li>
          ))}
          <li>
            <strong>Goal, experience, schedule, equipment and settings</strong> to build your plan
          </li>
        </ul>
        <p>
          <strong>How you found the app:</strong> if a link that brought you here carried a name, such as
          &ldquo;cs-club&rdquo;, that name is saved with your account to show which posts work.
        </p>
        <p>There are no advertising trackers, and your data is never sold.</p>
      </LegalSection>

      <LegalSection id="where" title="Where it lives, and who can see it">
        <p>
          Your data is in a database and private photo storage in Canada, hosted by Supabase. The database
          only lets your account read or change your own rows, and photos open through links that expire after
          10 minutes.
        </p>
        <p>
          As the person who runs the database, {OPERATOR_NAME} could technically reach what&apos;s in it. The
          rule is totals only, such as how many people logged a second workout. Nobody&apos;s health details
          or photos are opened unless they ask for help with them or the law requires it.
        </p>
        <p>
          <strong>Demo mode</strong> is different. Its sample data, and anything you change, stays in your
          browser&apos;s storage and is never sent to a server. &ldquo;Reset demo&rdquo; puts the sample data
          back, and clearing your browser data removes it.
        </p>
      </LegalSection>

      <LegalSection id="services" title="Which services receive data">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Supabase</strong> hosts the database, sign-in and photos.
          </li>
          <li>
            <strong>Vercel</strong> hosts the website and counts visits, as described below.
          </li>
          <li>
            <strong>Resend</strong> delivers account emails, such as a password reset. It gets your email
            address and the message, and nothing about your training.
          </li>
          <li>
            <strong>An AI provider</strong> receives nothing today, because AI answers are switched off. The
            coach uses fixed rules inside the app. If AI is ever offered, it will stay off until you turn it
            on.
          </li>
        </ul>
        <p>
          These companies also work outside Canada, including in the United States, so data they handle may be
          processed there under local law.
        </p>
      </LegalSection>

      <LegalSection id="visits" title="How visits are counted">
        <p>
          The site uses Vercel Web Analytics to count visitors. It uses no cookies. For each page view it
          records the page, the site that linked you, your device type, browser and approximate location, and
          reports them as totals that aren&apos;t tied to you or your IP address. A visitor is recognised for
          a day at most.
        </p>
        <p>
          Every page inside the app is counted as &ldquo;/app&rdquo;, so the counter can&apos;t tell which
          health page was opened. It never receives your account, workouts, food or health details.
        </p>
      </LegalSection>

      <LegalSection id="control" title="Your choices">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>See or take a copy:</strong> Settings downloads your data as a file. Photo files
            aren&apos;t included, but you can open them in the app.
          </li>
          <li>
            <strong>Correct it:</strong> change your profile, plan and past workouts in the app.
          </li>
          <li>
            <strong>Take back your agreement:</strong> delete your data in Settings. That removes your
            account, health details and photos from the database straight away.
          </li>
        </ul>
        <p>Your data is kept until you delete it.</p>
      </LegalSection>

      <LegalSection id="breach" title="If something goes wrong">
        <p>
          If your data is lost or reaches someone it shouldn&apos;t, and that could seriously harm you,
          you&apos;ll be told by email as soon as possible, along with what to do.
        </p>
      </LegalSection>

      <LegalSection id="changes" title="Changes">
        <p>
          If this page changes in a way that affects your health details, the app will ask you again before
          you carry on. The{" "}
          <Link href="/terms" className={legalLink}>
            terms
          </Link>{" "}
          cover the rest of the deal, including that the app isn&apos;t medical advice.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
