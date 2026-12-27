"use client";

import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/components/ui/toast";
import { useDataStore, useStore } from "@/lib/data/provider";
import { generatePlan } from "@/lib/domain/training";
import {
  clearFields,
  draftFromInput,
  pickErrors,
  resolveDraft,
  type DraftErrors,
  type DraftField,
  type ProfileDraft,
} from "@/lib/profile/draft";
import { defaultProfileInput, profileToInput } from "@/lib/profile/schema";
import { onboardingStorageKey, parseStoredOnboarding, serializeOnboarding } from "@/lib/profile/storage";
import { type ProfileInput, type TrainingPlan, withDefaultDashboard } from "@/lib/types";
import { cn } from "@/lib/utils";

import { PlanReady } from "./plan-ready";
import { BodyFields, EquipmentFields, GoalFields, LifestyleFields, ScheduleFields } from "./profile-fields";

interface StepDef {
  key: string;
  label: string;
  title: string;
  description: string;
  optional: boolean;
  fields: readonly DraftField[];
}

const STEPS: readonly StepDef[] = [
  {
    key: "goal",
    label: "Goal",
    title: "What are you training for?",
    description: "This shapes your plan's rep ranges, volume and calorie estimate.",
    optional: false,
    fields: ["goal", "experience", "priorityMuscles", "displayName"],
  },
  {
    key: "schedule",
    label: "Schedule",
    title: "When can you train?",
    description: "Your plan fits these days and this much time, no more.",
    optional: false,
    fields: ["trainingDays", "sessionMinutes"],
  },
  {
    key: "equipment",
    label: "Equipment",
    title: "What do you have to work with?",
    description: "Exercises are chosen from what you can actually use.",
    optional: false,
    fields: ["equipment", "limitations", "limitationNotes"],
  },
  {
    key: "body",
    label: "Body",
    title: "A bit about you",
    description: "All optional. Mostly used to personalise calorie and protein estimates.",
    optional: true,
    fields: ["age", "sex", "height", "weight", "bodyFat"],
  },
  {
    key: "lifestyle",
    label: "Lifestyle",
    title: "Day-to-day",
    description: "Optional. Helps with recovery advice and food suggestions.",
    optional: true,
    fields: ["activityLevel", "sleep", "dietPreferences", "allergies"],
  },
];

const LAST = STEPS.length - 1;

/** The first step that shows one of the given errors. */
function firstStepWithError(errors: DraftErrors): number {
  const i = STEPS.findIndex((s) => s.fields.some((f) => errors[f]));
  return i === -1 ? 0 : i;
}

function readStorage(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {
    // Private mode or storage full: the flow still works, it just won't survive a refresh.
  }
}

export function OnboardingFlow() {
  const store = useStore();
  const { profile } = useDataStore();
  const toast = useToast();
  const storageKey = onboardingStorageKey(store.userId);

  // Runs on the client only: /app/* renders children once the store is ready.
  const [state, setState] = React.useState(() => {
    const base = profile ? profileToInput(profile) : defaultProfileInput();
    const restored =
      typeof window === "undefined" ? null : parseStoredOnboarding(readStorage(storageKey), base, LAST);
    return restored ?? { step: 0, draft: draftFromInput(base) };
  });
  const [errors, setErrors] = React.useState<DraftErrors>({});
  const [saving, setSaving] = React.useState(false);
  const [result, setResult] = React.useState<{ plan: TrainingPlan; input: ProfileInput } | null>(null);
  const [redo, setRedo] = React.useState(false);

  const { step, draft } = state;
  const alreadySetUp = Boolean(profile?.onboardingComplete) && !redo;
  const current = STEPS[step];
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const formRef = React.useRef<HTMLFormElement>(null);
  const lastFocusedStep = React.useRef(step);

  // Keep the draft across refreshes (sessionStorage is an external system).
  React.useEffect(() => {
    if (result || alreadySetUp) return;
    writeStorage(storageKey, serializeOnboarding(state));
  }, [state, storageKey, result, alreadySetUp]);

  // Move focus to the new step's heading so screen readers announce it.
  React.useEffect(() => {
    if (lastFocusedStep.current === step) return;
    lastFocusedStep.current = step;
    headingRef.current?.focus();
  }, [step]);

  // After a successful finish, focus the summary title.
  React.useEffect(() => {
    if (result) document.getElementById("plan-ready-title")?.focus();
  }, [result]);

  const onDraftChange = React.useCallback((update: (d: ProfileDraft) => ProfileDraft) => {
    setState((s) => ({ ...s, draft: update(s.draft) }));
  }, []);

  function focusFirstError() {
    requestAnimationFrame(() => {
      const el = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
      if (!el) return;
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      if (el.matches("input, textarea, select")) el.focus();
    });
  }

  function goTo(nextStep: number, nextDraft: ProfileDraft = draft) {
    setErrors({});
    setState({ step: nextStep, draft: nextDraft });
    window.scrollTo({ top: 0 });
  }

  async function finish(finalDraft: ProfileDraft) {
    const resolved = resolveDraft(finalDraft);
    if (!resolved.ok) {
      setErrors(resolved.errors);
      setState({ step: firstStepWithError(resolved.errors), draft: finalDraft });
      focusFirstError();
      return;
    }
    setSaving(true);
    try {
      // First-time setup starts with the focused default dashboard unless a choice was already saved.
      const firstSetup = !profile?.onboardingComplete;
      const input: ProfileInput = {
        ...(firstSetup ? withDefaultDashboard(resolved.input) : resolved.input),
        onboardingComplete: true,
      };
      const plan = generatePlan(input);
      // Program first: if it fails, the profile isn't marked complete and the user can retry.
      await store.activateProgram(plan);
      await store.saveProfile(input);
      writeStorage(storageKey, null);
      setResult({ plan, input });
    } catch (err) {
      console.error("Onboarding save failed", err);
      toast.error("Couldn't save your plan", "Check your connection and try again. Nothing was lost.");
      setState((s) => ({ ...s, draft: finalDraft }));
    } finally {
      setSaving(false);
    }
  }

  function onNext() {
    const resolved = resolveDraft(draft);
    const stepErrors = resolved.ok ? {} : pickErrors(resolved.errors, current.fields);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      focusFirstError();
      return;
    }
    if (step === LAST) void finish(draft);
    else goTo(step + 1);
  }

  function onSkip() {
    // Skipping never blocks: clear anything on this step that doesn't validate.
    const resolved = resolveDraft(draft);
    const invalid = resolved.ok ? [] : current.fields.filter((f) => resolved.errors[f]);
    const cleared = clearFields(draft, invalid);
    if (step === LAST) {
      setErrors({});
      void finish(cleared);
    } else {
      goTo(step + 1, cleared);
    }
  }

  if (result) return <PlanReady plan={result.plan} input={result.input} />;

  // `saving` guards the moment between saveProfile resolving and the summary showing.
  if (alreadySetUp && !saving) {
    return (
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>You&apos;re already set up</CardTitle>
          <CardDescription>
            Change your goal, schedule, equipment or body details in Settings. Your plan can be updated from
            there.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 sm:flex-row">
          <Link href="/app/settings" className={cn(buttonVariants())}>
            Open settings
          </Link>
          <Link href="/app" className={cn(buttonVariants({ variant: "secondary" }))}>
            Back to dashboard
          </Link>
          <Button variant="ghost" onClick={() => setRedo(true)}>
            Go through setup again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const fieldProps = { draft, onDraftChange, errors, idPrefix: "onb" };

  return (
    <div className="flex flex-col gap-6 pt-2">
      <nav aria-label="Setup progress" className="flex flex-col gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-subtle">
          Step {step + 1} of {STEPS.length}
          <span className="text-muted"> · {current.label}</span>
        </p>
        <Progress
          value={step + 1}
          max={STEPS.length}
          size="sm"
          label="Setup progress"
          valueText={`Step ${step + 1} of ${STEPS.length}: ${current.label}`}
        />
        <ol className="hidden gap-1 sm:flex">
          {STEPS.map((s, i) => (
            <li
              key={s.key}
              aria-current={i === step ? "step" : undefined}
              className={cn(
                "flex-1 text-xs",
                i === step ? "font-semibold text-foreground" : i < step ? "text-muted" : "text-subtle",
              )}
            >
              {s.label}
              {i < step ? <span className="sr-only"> (done)</span> : null}
            </li>
          ))}
        </ol>
      </nav>

      <form
        ref={formRef}
        noValidate
        aria-labelledby="onboarding-step-title"
        onSubmit={(e) => {
          e.preventDefault();
          if (!saving) onNext();
        }}
        className="flex flex-col gap-6"
      >
        <header className="flex flex-col gap-1.5">
          <h1
            ref={headingRef}
            id="onboarding-step-title"
            tabIndex={-1}
            className="font-display text-[1.875rem] leading-[1.02] font-bold text-balance focus:outline-none sm:text-3xl"
          >
            {current.title}
          </h1>
          <p className="text-sm text-muted sm:text-base">{current.description}</p>
        </header>

        {current.key === "goal" ? <GoalFields {...fieldProps} /> : null}
        {current.key === "schedule" ? <ScheduleFields {...fieldProps} /> : null}
        {current.key === "equipment" ? <EquipmentFields {...fieldProps} /> : null}
        {current.key === "body" ? <BodyFields {...fieldProps} /> : null}
        {current.key === "lifestyle" ? <LifestyleFields {...fieldProps} /> : null}

        {errors.form ? (
          <p role="alert" className="text-sm text-danger">
            {errors.form}
          </p>
        ) : null}

        <div className="sticky bottom-0 -mx-4 flex items-center gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:backdrop-blur-none">
          {step > 0 ? (
            <Button variant="ghost" onClick={() => goTo(step - 1)} disabled={saving}>
              <ArrowLeft aria-hidden="true" />
              Back
            </Button>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            {current.optional ? (
              <Button variant="secondary" onClick={onSkip} disabled={saving}>
                {step === LAST ? "Skip and finish" : "Skip"}
              </Button>
            ) : null}
            <Button type="submit" loading={saving}>
              {step === LAST ? (
                <>
                  <Sparkles aria-hidden="true" />
                  Build my plan
                </>
              ) : (
                <>
                  Next
                  <ArrowRight aria-hidden="true" />
                </>
              )}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
