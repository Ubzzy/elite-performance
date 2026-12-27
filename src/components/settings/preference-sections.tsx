"use client";

import { ArrowUpRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { useToast } from "@/components/ui/toast";
import { useLiftUnitsChoice } from "@/lib/domain/use-lift-units";
import { setLiftUnitsChoice, type LiftUnitsChoice as LiftUnitsSetting } from "@/lib/domain/lift-units";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useTheme, type ThemeChoice } from "@/lib/theme";
import { Dialog } from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { MODULE_LABELS } from "@/lib/profile/options";
import { DASHBOARD_MODULES, type Profile, type UnitSystem } from "@/lib/types";
import { cn } from "@/lib/utils";

import { useProfilePatch } from "./use-profile-save";

/** A row with a label/description on the left and a switch on the right. */
function SwitchRow({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  disabled,
}: {
  id: string;
  label: string;
  description?: React.ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const descId = `${id}-desc`;
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
        </label>
        {description ? (
          <div id={descId} className="text-sm text-muted">
            {description}
          </div>
        ) : null}
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-describedby={description ? descId : undefined}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------

export function ThemeSection() {
  const [theme, setTheme] = useTheme();
  return (
    <Card id="appearance">
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription>
          Dark is easier on the eyes in a dim gym; light reads well in daylight. System follows your device.
          Saved on this device only.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Segmented<ThemeChoice>
          label="Theme"
          options={[
            { value: "system", label: "System" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
          value={theme}
          onValueChange={setTheme}
        />
      </CardContent>
    </Card>
  );
}

export function UnitsSection({ profile }: { profile: Profile }) {
  const { save, pending } = useProfilePatch();
  return (
    <Card id="units">
      <CardHeader>
        <CardTitle>Units</CardTitle>
        <CardDescription>
          How weights, lengths and water are shown. Everything is stored in metric, so switching never changes
          your data.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Segmented<UnitSystem>
          label="Units"
          options={[
            { value: "metric", label: "Metric (kg, cm, ml)", disabled: pending },
            { value: "imperial", label: "Imperial (lb, in, fl oz)", disabled: pending },
          ]}
          value={profile.units}
          onValueChange={(units) => {
            if (units !== profile.units)
              void save(
                { units },
                { title: units === "metric" ? "Using metric units" : "Using imperial units" },
              );
          }}
          className="flex w-full flex-wrap sm:inline-flex sm:w-auto"
        />
        <LiftUnitsChoice general={profile.units} />
      </CardContent>
    </Card>
  );
}

/** Lifting weights can use other units than body weight and food, e.g. a metric user at a gym with pound plates. */
function LiftUnitsChoice({ general }: { general: UnitSystem }) {
  const choice = useLiftUnitsChoice();
  const { success } = useToast();
  return (
    <div className="mt-5 flex flex-col gap-2 border-t border-border pt-4">
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium text-foreground">Lifting weights</p>
        <p className="text-sm text-muted">
          For the logger, plate math, records and progress. Body weight, food and water keep the setting
          above. Saved on this device only.
        </p>
      </div>
      <Segmented<LiftUnitsSetting>
        label="Lifting weights"
        options={[
          { value: "same", label: `Same as above (${general === "imperial" ? "lb" : "kg"})` },
          { value: "metric", label: "kg" },
          { value: "imperial", label: "lb" },
        ]}
        value={choice}
        onValueChange={(next) => {
          if (next === choice) return;
          setLiftUnitsChoice(next);
          const shown =
            next === "same" ? (general === "imperial" ? "lb" : "kg") : next === "imperial" ? "lb" : "kg";
          success(`Lifting weights in ${shown}`, "On this device. Your logged sets don't change.");
        }}
        className="flex w-full flex-wrap sm:inline-flex sm:w-auto"
      />
    </div>
  );
}

// ---------------------------------------------------------------------------

export function NutritionSection({ profile }: { profile: Profile }) {
  const { save, pending } = useProfilePatch();
  const hasOverrides = Object.values(profile.nutritionOverrides ?? {}).some((v) => v != null);
  return (
    <Card id="nutrition">
      <CardHeader>
        <CardTitle>Nutrition</CardTitle>
        <CardDescription>Turn tracking off if you only want training. Nothing is deleted.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <SwitchRow
          id="settings-nutrition-enabled"
          label="Track nutrition"
          description="Daily calorie and protein estimates, food logging and the dashboard nutrition card."
          checked={profile.nutritionEnabled}
          disabled={pending}
          onCheckedChange={(nutritionEnabled) =>
            void save(
              { nutritionEnabled },
              { title: nutritionEnabled ? "Nutrition tracking on" : "Nutrition tracking off" },
            )
          }
        />
        {profile.nutritionEnabled ? (
          <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted">
              {hasOverrides
                ? "You've set some targets yourself; those stay as you set them."
                : "Targets are estimated from your profile and update when it changes."}
            </p>
            <Link
              href="/app/nutrition"
              className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "shrink-0")}
            >
              Edit targets
              <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------

export function ModulesSection({ profile }: { profile: Profile }) {
  const { save, pending } = useProfilePatch();
  const hidden = new Set(profile.hiddenModules);
  return (
    <Card id="dashboard">
      <CardHeader>
        <CardTitle>Dashboard modules</CardTitle>
        <CardDescription>Show only what you look at. Hidden modules keep their data.</CardDescription>
      </CardHeader>
      <CardContent className="divide-y divide-border">
        {DASHBOARD_MODULES.map((m) => (
          <SwitchRow
            key={m}
            id={`settings-module-${m}`}
            label={MODULE_LABELS[m].label}
            description={MODULE_LABELS[m].description}
            checked={!hidden.has(m)}
            disabled={pending}
            onCheckedChange={(visible) => {
              const next = visible
                ? profile.hiddenModules.filter((x) => x !== m)
                : [...profile.hiddenModules.filter((x) => x !== m), m];
              void save(
                { hiddenModules: next },
                { title: `${MODULE_LABELS[m].label} ${visible ? "shown" : "hidden"}` },
              );
            }}
          />
        ))}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------

function AiDisclosure() {
  return (
    <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-muted">
      <li>
        When this is on and you ask the coach a question, a{" "}
        <strong className="text-foreground">summary</strong> of your training, recovery and nutrition data is
        sent to the AI provider this app is configured to use, to answer it.
      </li>
      <li>
        Progress photos, your name and your email are <strong className="text-foreground">never</strong> sent.
      </li>
      <li>
        When it&apos;s off, the coach still works using built-in, rule-based guidance that runs inside the
        app.
      </li>
      <li>You can turn it off at any time.</li>
    </ul>
  );
}

export function AiSection({ profile }: { profile: Profile }) {
  const { save, pending } = useProfilePatch();
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  return (
    <Card id="ai-coach">
      <CardHeader>
        <CardTitle>AI coach</CardTitle>
        <CardDescription>Off by default. Your choice decides what leaves this app.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <SwitchRow
          id="settings-ai-consent"
          label="Let the AI coach use my data"
          description={profile.aiConsent ? "On. Summaries may be sent when you ask a question." : "Off."}
          checked={profile.aiConsent}
          disabled={pending}
          onCheckedChange={(on) => {
            if (on) setConfirmOpen(true);
            else
              void save(
                { aiConsent: false },
                { title: "AI coach data sharing off", description: "The coach will use built-in guidance." },
              );
          }}
        />
        <AiDisclosure />
        <Link
          href="/privacy"
          className="inline-flex w-fit items-center gap-1 text-sm font-medium text-accent-ink hover:underline"
        >
          Read the privacy notice
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      </CardContent>

      <Dialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Turn on AI coaching?"
        description="Please read what this shares before turning it on."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={pending}
              onClick={async () => {
                const ok = await save(
                  { aiConsent: true },
                  { title: "AI coach data sharing on", description: "You can turn it off at any time." },
                );
                if (ok) setConfirmOpen(false);
              }}
            >
              <ShieldCheck aria-hidden="true" />I understand, turn it on
            </Button>
          </>
        }
      >
        <AiDisclosure />
      </Dialog>
    </Card>
  );
}
