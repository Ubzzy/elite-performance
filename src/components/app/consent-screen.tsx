"use client";

import Link from "next/link";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { type ConsentState, HEALTH_DETAILS, MIN_AGE } from "@/lib/consent";

const link = "font-medium underline underline-offset-4 hover:text-accent-ink";

/**
 * Asked once per account, before anything about someone's health is stored, and
 * again if the wording changes. Accounts made before this existed see it too.
 */
export function ConsentScreen({
  consent,
  onAccept,
  onSignOut,
}: {
  consent: ConsentState;
  onAccept: () => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const termsId = React.useId();
  const healthId = React.useId();
  const [terms, setTerms] = React.useState(false);
  const [health, setHealth] = React.useState(false);
  const [tried, setTried] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const termsOk = consent.terms || terms;
  const healthOk = consent.health || health;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setError(null);
    if (!termsOk || !healthOk) return;
    setSaving(true);
    try {
      await onAccept();
    } catch {
      setError("Couldn't save your answer. Check your connection and try again.");
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <h1 className="font-display text-2xl font-semibold leading-tight">Before you start</h1>
        <CardDescription>
          Your training details say something about your health, so we ask before storing any.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
          <dl className="flex flex-col gap-3 text-sm">
            {HEALTH_DETAILS.map(({ what, why }) => (
              <div key={what}>
                <dt className="font-medium text-foreground">{what}</dt>
                <dd className="text-muted">{why}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm leading-relaxed text-muted">
            Body details, diet, check-ins, food and photos are optional. Other people using the app can&apos;t
            see what you enter, and it&apos;s never sold or used for ads. To take your agreement back, delete
            your data in Settings at any time. The{" "}
            <Link href="/privacy" target="_blank" className={link}>
              privacy page
            </Link>{" "}
            has the rest.
          </p>
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            {consent.terms ? null : (
              <CheckboxField
                id={termsId}
                checked={terms}
                onCheckedChange={setTerms}
                disabled={saving}
                error={tried && !termsOk ? "Tick this box to carry on." : undefined}
              >
                I&apos;m {MIN_AGE} or older, and I agree to the{" "}
                <Link href="/terms" target="_blank" className={link}>
                  terms
                </Link>
                .
              </CheckboxField>
            )}
            {consent.health ? null : (
              <CheckboxField
                id={healthId}
                checked={health}
                onCheckedChange={setHealth}
                disabled={saving}
                error={
                  tried && !healthOk ? "The app can't build or log your training without this." : undefined
                }
              >
                I agree to the app storing the health details I enter, for the reasons above.
              </CheckboxField>
            )}
          </div>
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="submit" size="lg" loading={saving}>
              Agree and continue
            </Button>
            <Button variant="ghost" size="lg" onClick={() => void onSignOut()} disabled={saving}>
              Not now, sign out
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
