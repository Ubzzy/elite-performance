import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage, legalLink, LegalSection, SupportAddress } from "@/components/legal/legal-page";
import { APP_NAME, OPERATOR_NAME } from "@/lib/brand";
import { MIN_AGE } from "@/lib/consent";

export const metadata: Metadata = {
  title: "Terms",
  description: `The rules for using ${APP_NAME}, in plain language.`,
};

export default function TermsPage() {
  return (
    <LegalPage
      label="Terms"
      title="The deal, in plain language"
      intro={`These terms cover your use of ${APP_NAME}. By making an account, you agree to them.`}
      updated="January 2027"
    >
      <LegalSection id="who" title="Who runs it">
        <p>
          {APP_NAME} is run by {OPERATOR_NAME}, an individual in Ontario, Canada. For questions, write to{" "}
          <SupportAddress />.
        </p>
      </LegalSection>

      <LegalSection id="account" title="Your account">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>You need to be {MIN_AGE} or older.</li>
          <li>
            Use your own email address, keep your password to yourself, and don&apos;t share the account.
          </li>
          <li>You can delete your account in Settings at any time.</li>
        </ul>
      </LegalSection>

      <LegalSection id="health" title="Training safely">
        <p>
          The app gives general fitness information. It isn&apos;t medical advice, and it isn&apos;t a
          personal trainer. Plans, calorie targets and readiness scores are estimates made by fixed rules from
          what you enter, and nobody checks yours by hand.
        </p>
        <p>
          Talk to a doctor or another qualified professional before you start if you&apos;re pregnant,
          injured, have a health condition or haven&apos;t trained for a long time. Stop any exercise that
          causes pain. You decide what to lift and when to stop.
        </p>
      </LegalSection>

      <LegalSection id="price" title="What it costs">
        <p>
          The app is free while it&apos;s being tested. Paid features may come later. If they do, you&apos;ll
          see the price first, and you&apos;ll never be charged unless you choose to pay.
        </p>
      </LegalSection>

      <LegalSection id="content" title="What you put in">
        <p>
          Your workouts, notes and photos stay yours. You allow the app to store and process them only to run
          it for you, as the{" "}
          <Link href="/privacy" className={legalLink}>
            privacy page
          </Link>{" "}
          describes. You can download your data in Settings, apart from photo files.
        </p>
      </LegalSection>

      <LegalSection id="fair" title="Fair use">
        <p>
          Don&apos;t break the law with the app, try to reach other people&apos;s data, disrupt the service,
          or upload anything that isn&apos;t yours to share. An account that does may be suspended or closed.
          We&apos;ll tell you why unless the law or someone&apos;s safety prevents it.
        </p>
      </LegalSection>

      <LegalSection id="service" title="What to expect">
        <p>
          This is a small app run by one person. It may be down at times, change, or close. If it closes,
          you&apos;ll get notice by email and time to download your data whenever that&apos;s possible. Keep
          your own copy of anything you can&apos;t afford to lose.
        </p>
      </LegalSection>

      <LegalSection id="liability" title="Responsibility">
        <p>
          The app is offered as it is, without promises about results. As far as the law allows,{" "}
          {OPERATOR_NAME} isn&apos;t responsible for indirect losses, or for injury that comes from how you
          choose to train.
        </p>
        <p>
          Nothing here takes away rights you have under consumer protection law, in Ontario or where you live.
        </p>
      </LegalSection>

      <LegalSection id="changes" title="Changes and law">
        <p>
          If these terms change in a way that matters, the app will ask you to agree again before you carry
          on. The laws of Ontario and Canada apply, along with any consumer law where you live that can&apos;t
          be set aside.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
