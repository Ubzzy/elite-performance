"use client";

import { FlaskConical, Lock, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { z } from "@/lib/zod-setup";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { FieldError, FieldHint, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { friendlyAuthError } from "@/lib/auth-errors";
import { APP_NAME } from "@/lib/brand";
import { MIN_AGE, termsMetadata } from "@/lib/consent";
import { storedSource } from "@/lib/signup-source";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type AuthMode = "sign_in" | "sign_up";

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .pipe(z.email("Enter a valid email address."));

const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});

export const newPasswordSchema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72, "Use 72 characters or fewer.");

const signUpSchema = z.object({ email: emailSchema, password: newPasswordSchema });

type FieldErrors = Partial<Record<"email" | "password" | "terms", string>>;

const AGE_AND_TERMS_ERROR = `Tick the box to confirm you're ${MIN_AGE} or older and agree to the terms.`;

export function DemoFallbackCard() {
  return (
    <Card className="w-full">
      <CardHeader>
        <div className="mb-2 flex size-11 items-center justify-center rounded-xl bg-secondary-soft text-secondary">
          <FlaskConical className="size-5" aria-hidden="true" />
        </div>
        <CardTitle className="text-xl">Accounts aren&apos;t enabled on this deployment</CardTitle>
        <CardDescription>
          This copy of {APP_NAME} runs without an account backend. You can still explore every screen in demo
          mode, with sample data stored only in this browser.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Link href="/demo" className={cn(buttonVariants({ size: "lg", block: true }))}>
          Explore the demo
        </Link>
        <Link href="/" className={cn(buttonVariants({ variant: "ghost", size: "lg", block: true }))}>
          Back home
        </Link>
      </CardContent>
    </Card>
  );
}

/**
 * Magic-link sign-in sends an email. Supabase's built-in sender only delivers
 * to the project's own team (2 emails an hour), so the button stays hidden
 * until a custom SMTP sender is set up and NEXT_PUBLIC_AUTH_MAGIC_LINK=on.
 */
const MAGIC_LINK_ENABLED = process.env.NEXT_PUBLIC_AUTH_MAGIC_LINK === "on";

export function AuthForm() {
  const router = useRouter();
  // Public env vars are inlined at build time, so this is identical on server and client.
  const configured = isSupabaseConfigured();
  const [mode, setMode] = React.useState<AuthMode>("sign_in");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [agreed, setAgreed] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState<"password" | "magic" | null>(null);

  const emailId = React.useId();
  const passwordId = React.useId();
  const agreeId = React.useId();

  React.useEffect(() => {
    if (!configured) return;
    // Already signed in? Go straight to the app.
    getBrowserSupabase()
      .auth.getSession()
      .then(({ data }) => {
        if (data.session) router.replace("/app");
      })
      .catch(() => undefined);
  }, [configured, router]);

  function resetMessages() {
    setFormError(null);
    setNotice(null);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    resetMessages();
    const schema = mode === "sign_in" ? signInSchema : signUpSchema;
    const parsed = schema.safeParse({ email, password });
    const missingTerms = mode === "sign_up" && !agreed;
    if (!parsed.success || missingTerms) {
      const errs: FieldErrors = missingTerms ? { terms: AGE_AND_TERMS_ERROR } : {};
      for (const issue of parsed.error?.issues ?? []) {
        const key = issue.path[0];
        if ((key === "email" || key === "password") && !errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    const supabase = getBrowserSupabase();
    setPending("password");
    try {
      if (mode === "sign_in") {
        const { error } = await supabase.auth.signInWithPassword(parsed.data);
        if (error) {
          setFormError(friendlyAuthError(error.message));
          return;
        }
        router.replace("/app");
      } else {
        const source = storedSource(window.localStorage);
        const { data, error } = await supabase.auth.signUp({
          ...parsed.data,
          options: {
            emailRedirectTo: `${window.location.origin}/app`,
            data: { ...termsMetadata(), ...(source ? { signup_source: source } : {}) },
          },
        });
        if (error) {
          setFormError(friendlyAuthError(error.message));
          return;
        }
        if (data.session) router.replace("/app");
        else setNotice("Check your inbox to confirm your email, then sign in.");
      }
    } catch (err) {
      setFormError(friendlyAuthError(err instanceof Error ? err.message : undefined));
    } finally {
      setPending(null);
    }
  }

  async function onMagicLink() {
    resetMessages();
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setFieldErrors({ email: parsed.error.issues[0]?.message ?? "Enter a valid email address." });
      return;
    }
    setFieldErrors({});
    const supabase = getBrowserSupabase();
    setPending("magic");
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: parsed.data,
        // Signs in only: a new account needs the age and terms box first.
        options: { emailRedirectTo: `${window.location.origin}/app`, shouldCreateUser: false },
      });
      // Don't say whether the address has an account.
      if (error && !/signups not allowed/i.test(error.message))
        setFormError(friendlyAuthError(error.message));
      else
        setNotice(`If ${parsed.data} can sign in, a link is on its way. It expires soon, so use it shortly.`);
    } catch (err) {
      setFormError(friendlyAuthError(err instanceof Error ? err.message : undefined));
    } finally {
      setPending(null);
    }
  }

  if (!configured) return <DemoFallbackCard />;

  const busy = pending !== null;
  const isSignIn = mode === "sign_in";

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-xl">{isSignIn ? "Welcome back" : "Create your account"}</CardTitle>
        <CardDescription>
          {isSignIn
            ? "Sign in to continue your training."
            : "Free to use. Your data stays private to your account."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <Segmented
          label="Account action"
          block
          value={mode}
          onValueChange={(m) => {
            setMode(m);
            setFieldErrors({});
            resetMessages();
          }}
          options={[
            { value: "sign_in", label: "Sign in" },
            { value: "sign_up", label: "Create account" },
          ]}
        />

        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={emailId}>Email</Label>
            <div className="relative">
              <Mail
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle"
              />
              <Input
                id={emailId}
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={fieldErrors.email ? true : undefined}
                aria-describedby={fieldErrors.email ? `${emailId}-error` : undefined}
                className="pl-10"
                placeholder="you@example.com"
                disabled={busy}
              />
            </div>
            <FieldError id={`${emailId}-error`}>{fieldErrors.email}</FieldError>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={passwordId}>Password</Label>
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle"
              />
              <Input
                id={passwordId}
                type="password"
                autoComplete={isSignIn ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={fieldErrors.password ? true : undefined}
                aria-describedby={
                  [
                    fieldErrors.password ? `${passwordId}-error` : null,
                    isSignIn ? null : `${passwordId}-hint`,
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
                className="pl-10"
                disabled={busy}
              />
            </div>
            <FieldError id={`${passwordId}-error`}>{fieldErrors.password}</FieldError>
            {isSignIn ? (
              <Link
                href="/reset"
                className="inline-flex min-h-11 w-fit items-center text-sm font-medium text-foreground underline underline-offset-4 hover:text-accent-ink"
              >
                Forgot your password?
              </Link>
            ) : (
              <FieldHint id={`${passwordId}-hint`}>At least 8 characters.</FieldHint>
            )}
          </div>

          {isSignIn ? null : (
            <CheckboxField
              id={agreeId}
              checked={agreed}
              onCheckedChange={(v) => {
                setAgreed(v);
                if (v) setFieldErrors((e) => ({ ...e, terms: undefined }));
              }}
              error={fieldErrors.terms}
              disabled={busy}
            >
              I&apos;m {MIN_AGE} or older, and I agree to the{" "}
              <Link href="/terms" target="_blank" className="font-medium underline underline-offset-4">
                terms
              </Link>
              . The{" "}
              <Link href="/privacy" target="_blank" className="font-medium underline underline-offset-4">
                privacy page
              </Link>{" "}
              explains what&apos;s stored.
            </CheckboxField>
          )}

          {formError ? (
            <p
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2.5 text-sm text-danger"
            >
              {formError}
            </p>
          ) : null}
          {notice ? (
            <p
              role="status"
              className="rounded-lg border border-success/30 bg-success-soft px-3 py-2.5 text-sm text-success"
            >
              {notice}
            </p>
          ) : null}

          <Button type="submit" size="lg" block loading={pending === "password"} disabled={busy}>
            {isSignIn ? "Sign in" : "Create account"}
          </Button>
        </form>

        {MAGIC_LINK_ENABLED ? (
          <>
            <div className="flex items-center gap-3 text-xs text-subtle" aria-hidden="true">
              <span className="h-px flex-1 bg-border" />
              or
              <span className="h-px flex-1 bg-border" />
            </div>

            <Button
              variant="secondary"
              size="lg"
              block
              onClick={() => void onMagicLink()}
              loading={pending === "magic"}
              disabled={busy}
            >
              <Mail aria-hidden="true" />
              Email me a magic link
            </Button>
          </>
        ) : null}

        <p className="text-center text-sm text-muted">
          Just looking?{" "}
          <Link
            href="/demo"
            className="font-medium text-foreground underline underline-offset-4 hover:text-accent-ink"
          >
            Explore the demo
          </Link>{" "}
          without an account.
        </p>
      </CardContent>
    </Card>
  );
}
