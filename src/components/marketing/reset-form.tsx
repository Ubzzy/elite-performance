"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";

import { DemoFallbackCard, emailSchema, newPasswordSchema } from "@/components/marketing/auth-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, FieldHint, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { friendlyAuthError, resetRequestError } from "@/lib/auth-errors";
import { readResetLink, type ResetLink } from "@/lib/reset-link";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const alertClass = "rounded-lg border border-danger/30 bg-danger-soft px-3 py-2.5 text-sm text-danger";

function RequestForm({ startWithError }: { startWithError: boolean }) {
  const id = React.useId();
  const [email, setEmail] = React.useState("");
  const [fieldError, setFieldError] = React.useState<string>();
  const [error, setError] = React.useState<string | null>(
    startWithError ? "This link has expired or was already used. Ask for a new one." : null,
  );
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "Enter a valid email address.");
      return;
    }
    setFieldError(undefined);
    setPending(true);
    try {
      const { error: failed } = await getBrowserSupabase().auth.resetPasswordForEmail(parsed.data, {
        redirectTo: `${window.location.origin}/reset`,
      });
      const message = failed ? resetRequestError(failed.message) : null;
      if (message) setError(message);
      else setSentTo(parsed.data);
    } catch (err) {
      setError(resetRequestError(err instanceof Error ? err.message : "network"));
    } finally {
      setPending(false);
    }
  }

  if (sentTo) {
    return (
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="text-xl">Check your email</CardTitle>
          <CardDescription role="status">
            If {sentTo} has an account, a link to choose a new password is on its way. It can take a few
            minutes, and it may land in spam.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Button variant="secondary" size="lg" block onClick={() => setSentTo(null)}>
            Use a different email
          </Button>
          <Link href="/login" className={cn(buttonVariants({ variant: "ghost", size: "lg", block: true }))}>
            Back to sign in
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-xl">Reset your password</CardTitle>
        <CardDescription>Enter your account&apos;s email and we&apos;ll send you a link.</CardDescription>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id}>Email</Label>
            <Input
              id={id}
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFieldError(undefined);
              }}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? `${id}-error` : undefined}
              placeholder="you@example.com"
              disabled={pending}
            />
            <FieldError id={`${id}-error`}>{fieldError}</FieldError>
          </div>
          {error ? (
            <p role="alert" className={alertClass}>
              {error}
            </p>
          ) : null}
          <Button type="submit" size="lg" block loading={pending}>
            Send the link
          </Button>
          <Link href="/login" className={cn(buttonVariants({ variant: "ghost", size: "lg", block: true }))}>
            Back to sign in
          </Link>
        </form>
      </CardContent>
    </Card>
  );
}

function NewPasswordForm({ tokenHash, onExpired }: { tokenHash: string | null; onExpired: () => void }) {
  const id = React.useId();
  const router = useRouter();
  const [password, setPassword] = React.useState("");
  const [fieldError, setFieldError] = React.useState<string>();
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  // The link works once: after it signs the person in, a second try skips it.
  const verified = React.useRef(tokenHash === null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = newPasswordSchema.safeParse(password);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }
    setFieldError(undefined);
    setPending(true);
    const { auth } = getBrowserSupabase();
    try {
      if (!verified.current && tokenHash) {
        const { error: failed } = await auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
        if (failed) {
          const message = friendlyAuthError(failed.message);
          if (/expired/.test(message)) onExpired();
          else setError(message);
          return;
        }
        verified.current = true;
      }
      const { error: failed } = await auth.updateUser({ password: parsed.data });
      if (failed) {
        setError(friendlyAuthError(failed.message));
        return;
      }
      // Whoever else was signed in with the old password is signed out.
      await auth.signOut({ scope: "others" }).catch(() => undefined);
      router.replace("/app");
    } catch (err) {
      setError(friendlyAuthError(err instanceof Error ? err.message : undefined));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-xl">Choose a new password</CardTitle>
        <CardDescription>You&apos;ll be signed in here, and signed out everywhere else.</CardDescription>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id}>New password</Label>
            <Input
              id={id}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setFieldError(undefined);
              }}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={[`${id}-hint`, fieldError ? `${id}-error` : null].filter(Boolean).join(" ")}
              disabled={pending}
            />
            <FieldError id={`${id}-error`}>{fieldError}</FieldError>
            <FieldHint id={`${id}-hint`}>At least 8 characters.</FieldHint>
          </div>
          {error ? (
            <p role="alert" className={alertClass}>
              {error}
            </p>
          ) : null}
          <Button type="submit" size="lg" block loading={pending}>
            Save and sign in
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function ResetForm() {
  const configured = isSupabaseConfigured();
  const [link, setLink] = React.useState<ResetLink | null>(null);

  React.useEffect(() => {
    if (!configured) return;
    let cancelled = false;
    async function open() {
      const found = readResetLink(window.location.href);
      if (found.kind === "code") {
        // Supabase exchanges the code while it starts; getSession waits for that.
        const { data } = await getBrowserSupabase().auth.getSession();
        if (!cancelled) setLink(data.session ? found : { kind: "error" });
        return;
      }
      // Take the one-time token out of the address bar and the history.
      if (found.kind !== "none") window.history.replaceState(window.history.state, "", "/reset");
      if (!cancelled) setLink(found);
    }
    open().catch(() => {
      if (!cancelled) setLink({ kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [configured]);

  if (!configured) return <DemoFallbackCard />;
  if (!link)
    return (
      <p role="status" className="text-center text-sm text-muted">
        Opening your link…
      </p>
    );
  if (link.kind === "token" || link.kind === "code")
    return (
      <NewPasswordForm
        tokenHash={link.kind === "token" ? link.tokenHash : null}
        onExpired={() => setLink({ kind: "error" })}
      />
    );
  return <RequestForm key={link.kind} startWithError={link.kind === "error"} />;
}
