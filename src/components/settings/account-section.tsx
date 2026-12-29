"use client";

import { ArrowUpRight, LogOut, UserPlus } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { APP_NAME, SUPPORT_EMAIL } from "@/lib/brand";
import { useDataStore } from "@/lib/data/provider";
import { cn } from "@/lib/utils";

export function AccountSection() {
  const { mode, email, signOut } = useDataStore();
  const toast = useToast();
  const [leaving, setLeaving] = React.useState(false);
  const isDemo = mode === "demo";

  async function onSignOut() {
    setLeaving(true);
    try {
      await signOut();
      toast.success(isDemo ? "You left the demo" : "Signed out");
    } catch (err) {
      console.error("Sign-out failed", err);
      toast.error("Couldn't sign out", "Try again.");
      setLeaving(false);
    }
  }

  return (
    <Card id="account">
      <CardHeader>
        <CardTitle>Account</CardTitle>
        <CardDescription>
          {isDemo
            ? "You're exploring with sample data saved in this browser."
            : "You're signed in with your own account."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!isDemo && email ? (
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-medium uppercase tracking-[0.1em] text-muted">Email</span>
            <span className="break-all text-sm font-medium text-foreground">{email}</span>
          </div>
        ) : null}
        <div className="flex flex-col gap-2 sm:flex-row">
          {isDemo ? (
            <Link href="/login" className={cn(buttonVariants())}>
              <UserPlus aria-hidden="true" />
              Create an account
            </Link>
          ) : null}
          <Button variant="secondary" onClick={onSignOut} loading={leaving}>
            <LogOut aria-hidden="true" />
            {isDemo ? "Exit demo" : "Sign out"}
          </Button>
        </div>
        {isDemo ? (
          <p className="text-xs text-muted">Leaving the demo keeps the sample data in this browser.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

const aboutLink = "inline-flex min-h-11 w-fit items-center gap-1 font-medium text-accent-ink hover:underline";

export function AboutSection({ version }: { version: string }) {
  return (
    <Card id="about">
      <CardHeader>
        <CardTitle>About</CardTitle>
        <CardDescription>
          {APP_NAME} · version {version}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm text-muted">
        <p>
          Training plans, calorie and protein numbers and readiness scores are estimates to guide your
          training. They aren&apos;t medical advice. If something hurts or you have a health condition, talk
          to a qualified professional.
        </p>
        <div className="flex flex-wrap gap-x-5">
          <Link href="/privacy" className={aboutLink}>
            Privacy notice
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
          <Link href="/terms" className={aboutLink}>
            Terms
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
          {SUPPORT_EMAIL ? (
            <a href={`mailto:${SUPPORT_EMAIL}`} className={aboutLink}>
              Get help
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
