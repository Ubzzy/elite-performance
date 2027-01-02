"use client";

/**
 * The coach screen: chat, weekly summary and top insights.
 *
 * Modes:
 *  - demo: always the rule-based coach (no network, zero cost).
 *  - signed in without AI consent: rule-based coach plus a call to action.
 *  - signed in with consent: POST /api/coach with the user's access token;
 *    any refusal (limits, not configured, provider down, offline) falls back
 *    to the rule-based coach automatically and says why.
 */
import { Bot, Info, ShieldCheck } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { liftUnitsOf } from "@/lib/domain/lift-units";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  askCoach,
  buildHistory,
  fallbackReasonMessage,
  fetchCoachStatus,
  type CoachUsage,
} from "@/lib/coach/api-client";
import { answerWithRulesCited } from "@/lib/coach/fallback";
import { loadCoachContext, MissingProfileError } from "@/lib/coach/load-context";
import { summarizeContext } from "@/lib/coach/summarize";
import { useDataStore, useStore } from "@/lib/data/provider";
import { generateInsights, weeklySummary } from "@/lib/domain/coach/insights";
import { useAsync } from "@/lib/hooks/use-async";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

import { ChatPanel, type CoachReply } from "./chat-panel";
import { InsightsCard } from "./insights-card";
import { WeeklySummaryCard } from "./weekly-summary-card";

const MAX_INSIGHTS = 5;

async function getAccessToken(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data } = await getBrowserSupabase().auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

type AiMode = "demo" | "no_consent" | "unconfigured" | "ai";

export function CoachView() {
  const { mode, profile } = useDataStore();
  const store = useStore();
  const consent = mode === "supabase" && profile?.aiConsent === true;

  const context = useAsync(() => loadCoachContext(store, new Date(), profile), [store, profile]);
  const status = useAsync(async () => {
    if (!consent) return null;
    const token = await getAccessToken();
    return token ? fetchCoachStatus(token) : null;
  }, [consent]);
  const [usage, setUsage] = React.useState<CoachUsage | null>(null);

  const data = context.data;
  const summary = React.useMemo(() => (data ? summarizeContext(data) : ""), [data]);
  const insights = React.useMemo(() => (data ? generateInsights(data).slice(0, MAX_INSIGHTS) : []), [data]);
  const week = React.useMemo(() => (data ? weeklySummary(data) : null), [data]);

  let aiMode: AiMode;
  if (mode !== "supabase") aiMode = "demo";
  else if (!consent || status.data?.consent === false) aiMode = "no_consent";
  else if (status.data && !status.data.configured) aiMode = "unconfigured";
  else aiMode = "ai";

  const shownUsage: CoachUsage | null = usage ?? (status.data?.configured ? { ...status.data } : null);

  const onAsk = React.useCallback(
    async (question: string, previous: Parameters<typeof buildHistory>[0]): Promise<CoachReply> => {
      if (!data)
        return { content: "Your data is still loading. Please try again in a moment.", origin: "rules" };
      const rules = (note?: string): CoachReply => {
        const answer = answerWithRulesCited(question, data);
        return { content: answer.content, citations: answer.citations, origin: "rules", note };
      };
      if (aiMode === "demo" || aiMode === "no_consent") return rules();
      if (aiMode === "unconfigured") return rules(fallbackReasonMessage("not_configured"));

      const token = await getAccessToken();
      if (!token) return rules(fallbackReasonMessage("unauthorized"));
      const res = await askCoach({
        question,
        history: buildHistory(previous),
        context: summary,
        accessToken: token,
      });
      if (res.usage) setUsage(res.usage);
      if (res.kind === "ok") return { content: res.reply, origin: res.origin, citations: res.citations };
      return rules(fallbackReasonMessage(res.reason));
    },
    [aiMode, data, summary],
  );

  if (context.error) {
    const missing = context.error instanceof MissingProfileError;
    return (
      <EmptyState
        icon={Bot}
        title={missing ? "Finish onboarding first" : "Couldn't load your data"}
        description={missing ? context.error.message : "Check your connection and try again."}
        action={
          missing ? (
            <Link href="/app/onboarding" className={cn(buttonVariants({ variant: "primary" }))}>
              Go to onboarding
            </Link>
          ) : (
            <button
              type="button"
              className={cn(buttonVariants({ variant: "secondary" }))}
              onClick={context.reload}
            >
              Try again
            </button>
          )
        }
      />
    );
  }

  const ownerKey = mode === "supabase" ? store.userId : "demo";

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <ModeNotice mode={aiMode} />
        <ChatPanel
          key={ownerKey}
          ownerKey={ownerKey}
          onAsk={onAsk}
          disabled={!data}
          footer={aiMode === "ai" && shownUsage ? <UsageLine usage={shownUsage} /> : null}
        />
      </div>
      <aside className="flex flex-col gap-4" aria-label="Your week and insights">
        {data && week ? (
          <>
            <WeeklySummaryCard summary={week} units={liftUnitsOf()} />
            <InsightsCard insights={insights} />
          </>
        ) : (
          <div aria-busy="true" className="flex flex-col gap-4">
            <span className="sr-only">Loading your summary…</span>
            <Skeleton className="h-56" />
            <Skeleton className="h-72" />
          </div>
        )}
      </aside>
    </div>
  );
}

function UsageLine({ usage }: { usage: CoachUsage }) {
  const left = Math.max(0, usage.dailyLimit - usage.requestsToday);
  return (
    <span>
      AI requests today: {usage.requestsToday} of {usage.dailyLimit} ({left} left).
      {usage.warn
        ? " The app is close to its monthly AI budget, so answers may switch to built-in guidance soon."
        : ""}
    </span>
  );
}

function ModeNotice({ mode }: { mode: AiMode }) {
  if (mode === "ai") {
    return (
      <p className="flex items-start gap-2 text-sm text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
        AI answers are on. Each question sends a short summary of your recent data (no name, email, photos or
        notes). You can turn this off in Settings.
      </p>
    );
  }
  if (mode === "demo") {
    return (
      <Card>
        <CardContent className="flex items-start gap-3 pt-5">
          <Info className="mt-0.5 size-5 shrink-0 text-secondary" aria-hidden="true" />
          <p className="text-sm text-muted">
            <span className="font-semibold text-foreground">
              AI is disabled in the demo to keep costs at zero.
            </span>{" "}
            Answers come from the built-in, rule-based coach using the sample data in this browser.
          </p>
        </CardContent>
      </Card>
    );
  }
  if (mode === "unconfigured") {
    return (
      <p className="flex items-start gap-2 text-sm text-muted">
        <Info className="mt-0.5 size-4 shrink-0 text-secondary" aria-hidden="true" />
        AI isn&apos;t set up on this server, so answers come from the built-in coach.
      </p>
    );
  }
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-start">
        <Bot className="mt-0.5 size-5 shrink-0 text-accent-ink" aria-hidden="true" />
        <div className="flex flex-col gap-2 text-sm text-muted">
          <p>
            <span className="font-semibold text-foreground">You&apos;re using the built-in coach.</span> Want
            AI answers too? Turn on the AI coach in Settings.
          </p>
          <p>
            When it&apos;s on, each question you ask sends a summary of your recent training, recovery,
            nutrition and bodyweight data (never your name, email, photos or notes) to the third-party AI
            provider this app is configured with. Usage is capped, and you can turn it off at any time.
          </p>
          <Link
            href="/app/settings"
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "self-start")}
          >
            Open Settings
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
