"use client";

import { Info } from "lucide-react";
import * as React from "react";

import { FieldHint, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { changeDraftUnits, type DraftErrors, type DraftText, type ProfileDraft } from "@/lib/profile/draft";
import {
  ACTIVITY_OPTIONS,
  ALLERGEN_LABELS,
  DIET_LABELS,
  EQUIPMENT_LABELS,
  EQUIPMENT_PRESETS,
  EXPERIENCE_OPTIONS,
  GOAL_OPTIONS,
  LIMITATION_OPTIONS,
  SESSION_PRESETS,
  SEX_OPTIONS,
  WEEKDAY_OPTIONS,
  matchingPreset,
} from "@/lib/profile/options";
import { LIMITS } from "@/lib/profile/schema";
import { MUSCLE_REGIONS, muscleLabel } from "@/lib/training/labels";
import {
  ALLERGENS,
  DIET_PREFERENCES,
  EQUIPMENT,
  type ProfileInput,
  type Sex,
  type UnitSystem,
} from "@/lib/types";
import { cn } from "@/lib/utils";

import { FieldGroup, NumberField, RadioCards, ToggleChip, toggleIn } from "./form-controls";

/**
 * The profile form, split into the same sections onboarding walks through.
 * Settings renders the same components, so the two never drift apart.
 */

export interface ProfileFieldsProps {
  draft: ProfileDraft;
  onDraftChange: (update: (draft: ProfileDraft) => ProfileDraft) => void;
  errors: DraftErrors;
  /** Prefix for element ids, so two forms on a page never clash. */
  idPrefix: string;
}

function useSetters(onDraftChange: ProfileFieldsProps["onDraftChange"]) {
  return React.useMemo(
    () => ({
      setInput: (patch: Partial<ProfileInput>) =>
        onDraftChange((d) => ({ ...d, input: { ...d.input, ...patch } })),
      setText: (patch: Partial<DraftText>) => onDraftChange((d) => ({ ...d, text: { ...d.text, ...patch } })),
    }),
    [onDraftChange],
  );
}

// ---------------------------------------------------------------------------
// Goal & experience
// ---------------------------------------------------------------------------

export function GoalFields({ draft, onDraftChange, errors, idPrefix }: ProfileFieldsProps) {
  const { setInput, setText } = useSetters(onDraftChange);
  const experience = EXPERIENCE_OPTIONS.find((o) => o.value === draft.input.experience);
  const priority = draft.input.priorityMuscles ?? [];
  return (
    <div className="flex flex-col gap-6">
      <RadioCards
        name={`${idPrefix}-goal`}
        legend="What's your main goal?"
        options={GOAL_OPTIONS}
        value={draft.input.goal}
        onValueChange={(goal) => setInput({ goal })}
        error={errors.goal}
      />
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-foreground">Training experience</span>
        <Segmented
          label="Training experience"
          options={EXPERIENCE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          value={draft.input.experience}
          onValueChange={(experience) => setInput({ experience })}
          block
          className="max-w-md"
        />
        {experience?.description ? <p className="text-xs text-muted">{experience.description}</p> : null}
      </div>
      <FieldGroup
        legend="Muscles to prioritise"
        optional
        hint={`Optional, up to ${LIMITS.priorityMuscles.max}. They get a little extra weekly volume; the plan stays balanced.`}
        error={errors.priorityMuscles}
      >
        <div className="flex flex-wrap gap-2">
          {MUSCLE_REGIONS.flatMap((r) => r.muscles).map((m) => {
            const checked = priority.includes(m);
            return (
              <ToggleChip
                key={m}
                checked={checked}
                disabled={!checked && priority.length >= LIMITS.priorityMuscles.max}
                onCheckedChange={(on) => setInput({ priorityMuscles: toggleIn(priority, m, on) })}
              >
                {muscleLabel(m)}
              </ToggleChip>
            );
          })}
        </div>
      </FieldGroup>
      <div className="flex max-w-sm flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-name`} optional>
          What should we call you?
        </Label>
        <Input
          id={`${idPrefix}-name`}
          autoComplete="given-name"
          maxLength={LIMITS.displayName.max}
          value={draft.text.displayName}
          onChange={(e) => setText({ displayName: e.target.value })}
          aria-invalid={errors.displayName ? true : undefined}
          aria-describedby={`${idPrefix}-name-why`}
        />
        <FieldHint id={`${idPrefix}-name-why`}>Optional. Only used to greet you on the dashboard.</FieldHint>
        {errors.displayName ? <p className="text-sm text-danger">{errors.displayName}</p> : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Schedule
// ---------------------------------------------------------------------------

type SessionChoice = `${(typeof SESSION_PRESETS)[number]}` | "custom";

export function ScheduleFields({ draft, onDraftChange, errors, idPrefix }: ProfileFieldsProps) {
  const { setInput, setText } = useSetters(onDraftChange);
  const days = draft.input.trainingDays;
  const sessionChoice: SessionChoice = draft.customSession
    ? "custom"
    : (String(draft.input.sessionMinutes) as SessionChoice);

  return (
    <div className="flex flex-col gap-6">
      <FieldGroup
        legend="Which days can you train?"
        hint={`${days.length} ${days.length === 1 ? "day" : "days"} a week. Rest days are planned around them.`}
        error={errors.trainingDays}
      >
        <div className="flex flex-wrap gap-2">
          {WEEKDAY_OPTIONS.map((d) => (
            <ToggleChip
              key={d.value}
              checked={days.includes(d.value)}
              onCheckedChange={(on) => setInput({ trainingDays: toggleIn(days, d.value, on) })}
              className="min-w-[4.5rem] justify-center"
            >
              <span aria-hidden="true">{d.short}</span>
              <span className="sr-only">{d.long}</span>
            </ToggleChip>
          ))}
        </div>
      </FieldGroup>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-foreground">How long can a session be?</span>
        <Segmented<SessionChoice>
          label="Session length"
          options={[
            ...SESSION_PRESETS.map((m) => ({ value: `${m}` as SessionChoice, label: `${m} min` })),
            { value: "custom", label: "Custom" },
          ]}
          value={sessionChoice}
          onValueChange={(choice) => {
            if (choice === "custom") {
              onDraftChange((d) => ({
                ...d,
                customSession: true,
                text: { ...d.text, sessionMinutes: d.text.sessionMinutes || String(d.input.sessionMinutes) },
              }));
            } else {
              onDraftChange((d) => ({
                ...d,
                customSession: false,
                input: { ...d.input, sessionMinutes: Number(choice) },
              }));
            }
          }}
          className="flex w-full flex-wrap sm:inline-flex sm:w-auto"
        />
        {draft.customSession ? (
          <NumberField
            id={`${idPrefix}-session`}
            label="Minutes per session"
            value={draft.text.sessionMinutes}
            onChange={(sessionMinutes) => setText({ sessionMinutes })}
            unit="min"
            decimal={false}
            hint="Between 15 and 180 minutes, including warm-up."
            error={errors.sessionMinutes}
            className="max-w-48"
          />
        ) : (
          <>
            <p className="text-xs text-muted">Includes a short warm-up. Plans are fitted to this time.</p>
            {errors.sessionMinutes ? <p className="text-sm text-danger">{errors.sessionMinutes}</p> : null}
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Equipment & movements to avoid
// ---------------------------------------------------------------------------

export function EquipmentFields({ draft, onDraftChange, errors, idPrefix }: ProfileFieldsProps) {
  const { setInput, setText } = useSetters(onDraftChange);
  const equipment = draft.input.equipment;
  const limitations = draft.input.limitations;
  const preset = matchingPreset(equipment);

  return (
    <div className="flex flex-col gap-6">
      <FieldGroup legend="Where do you train?" hint="Pick a starting point, then adjust below.">
        <div className="grid gap-2 sm:grid-cols-3">
          {EQUIPMENT_PRESETS.map((p) => {
            const active = preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() => setInput({ equipment: [...p.equipment] })}
                className={cn(
                  "flex flex-col items-start gap-0.5 rounded-xl border p-4 text-left transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  active
                    ? "border-accent bg-accent-soft"
                    : "border-border bg-surface-2 hover:border-border-strong",
                )}
              >
                <span className="text-sm font-semibold text-foreground">{p.label}</span>
                <span className="text-xs text-muted">{p.description}</span>
              </button>
            );
          })}
        </div>
      </FieldGroup>

      <FieldGroup legend="Equipment you have" error={errors.equipment}>
        <div className="flex flex-wrap gap-2">
          {EQUIPMENT.map((e) => (
            <ToggleChip
              key={e}
              checked={equipment.includes(e)}
              onCheckedChange={(on) => setInput({ equipment: toggleIn(equipment, e, on) })}
            >
              {EQUIPMENT_LABELS[e]}
            </ToggleChip>
          ))}
        </div>
      </FieldGroup>

      <FieldGroup
        legend="Movements to avoid"
        optional
        hint="Optional. Exercises that load these areas are left out of your plan and swapped for alternatives."
        error={errors.limitations}
      >
        <div className="grid gap-2 sm:grid-cols-2">
          {LIMITATION_OPTIONS.map((l) => (
            <ToggleChip
              key={l.value}
              checked={limitations.includes(l.value)}
              onCheckedChange={(on) => setInput({ limitations: toggleIn(limitations, l.value, on) })}
              description={l.description}
              className="w-full"
            >
              {l.label}
            </ToggleChip>
          ))}
        </div>
      </FieldGroup>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-limitation-notes`} optional>
          Anything else to keep in mind?
        </Label>
        <Textarea
          id={`${idPrefix}-limitation-notes`}
          rows={2}
          maxLength={LIMITS.limitationNotes.max}
          placeholder="e.g. Left knee doesn't like lunges"
          value={draft.text.limitationNotes}
          onChange={(e) => setText({ limitationNotes: e.target.value })}
          aria-invalid={errors.limitationNotes ? true : undefined}
          aria-describedby={`${idPrefix}-limitation-notes-why`}
        />
        <FieldHint id={`${idPrefix}-limitation-notes-why`}>
          Optional. A note for your own reference; the plan doesn&apos;t read it, so also tick any matching
          movement above.
        </FieldHint>
        {errors.limitationNotes ? <p className="text-sm text-danger">{errors.limitationNotes}</p> : null}
      </div>

      <p className="flex gap-2 rounded-lg border border-transparent bg-surface-2 p-3 text-xs leading-relaxed text-muted">
        <Info className="mt-0.5 size-4 shrink-0 text-secondary" aria-hidden="true" />
        <span>
          This isn&apos;t a medical screening. If you have an injury, pain or a health condition, check with a
          doctor or physiotherapist before training, and stop any exercise that hurts.
        </span>
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Body
// ---------------------------------------------------------------------------

export function BodyFields({
  draft,
  onDraftChange,
  errors,
  idPrefix,
  showUnits = true,
}: ProfileFieldsProps & { showUnits?: boolean }) {
  const { setInput, setText } = useSetters(onDraftChange);
  const units = draft.input.units;
  const bodyWhyId = `${idPrefix}-body-why`;
  const sexWhyId = `${idPrefix}-sex-why`;

  return (
    <div className="flex flex-col gap-6">
      {showUnits ? (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-foreground">Units</span>
          <Segmented<UnitSystem>
            label="Units"
            options={[
              { value: "metric", label: "Metric (kg, cm)" },
              { value: "imperial", label: "Imperial (lb, ft)" },
            ]}
            value={units}
            onValueChange={(next) => onDraftChange((d) => changeDraftUnits(d, next))}
          />
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          id={`${idPrefix}-age`}
          label="Age"
          optional
          decimal={false}
          unit="yrs"
          value={draft.text.age}
          onChange={(age) => setText({ age })}
          describedBy={bodyWhyId}
          error={errors.age}
        />

        {units === "metric" ? (
          <NumberField
            id={`${idPrefix}-height`}
            label="Height"
            optional
            unit="cm"
            value={draft.text.heightCm}
            onChange={(heightCm) => setText({ heightCm })}
            describedBy={bodyWhyId}
            error={errors.height}
          />
        ) : (
          <FieldGroup legend="Height" optional error={errors.height}>
            <div className="grid grid-cols-2 gap-2">
              <NumberField
                id={`${idPrefix}-height-ft`}
                label="Feet"
                hideLabel
                decimal={false}
                unit="ft"
                value={draft.text.heightFt}
                onChange={(heightFt) => setText({ heightFt })}
                describedBy={bodyWhyId}
              />
              <NumberField
                id={`${idPrefix}-height-in`}
                label="Inches"
                hideLabel
                unit="in"
                value={draft.text.heightIn}
                onChange={(heightIn) => setText({ heightIn })}
                describedBy={bodyWhyId}
              />
            </div>
          </FieldGroup>
        )}

        <NumberField
          id={`${idPrefix}-weight`}
          label="Current weight"
          optional
          unit={units === "imperial" ? "lb" : "kg"}
          value={draft.text.weight}
          onChange={(weight) => setText({ weight })}
          describedBy={bodyWhyId}
          error={errors.weight}
        />

        <NumberField
          id={`${idPrefix}-bodyfat`}
          label="Body-fat estimate"
          optional
          unit="%"
          value={draft.text.bodyFat}
          onChange={(bodyFat) => setText({ bodyFat })}
          hint="A rough guess is fine. Not used in any calculation yet; the coach sees it only if you allow that in Settings."
          error={errors.bodyFat}
        />
      </div>
      <p id={bodyWhyId} className="-mt-3 text-xs text-muted">
        Optional. Age, height and weight estimate your calorie, protein and water targets. Leave any blank for
        generic starting values.
      </p>

      <fieldset className="flex flex-col gap-2" aria-describedby={sexWhyId}>
        <legend className="mb-1 text-sm font-medium text-foreground">
          Sex <span className="font-normal text-subtle">(optional)</span>
        </legend>
        <Segmented<Sex>
          label="Sex"
          options={SEX_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          value={draft.input.sex}
          onValueChange={(sex) => setInput({ sex })}
          className="flex w-full flex-wrap sm:inline-flex sm:w-auto"
        />
        <p id={sexWhyId} className="text-xs text-muted">
          Only used in the calorie estimate. &ldquo;Prefer not to say&rdquo; uses a neutral value.
        </p>
      </fieldset>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Lifestyle
// ---------------------------------------------------------------------------

export function LifestyleFields({
  draft,
  onDraftChange,
  errors,
  idPrefix,
  showNutritionToggle = true,
}: ProfileFieldsProps & { showNutritionToggle?: boolean }) {
  const { setInput, setText } = useSetters(onDraftChange);
  const diet = draft.input.dietPreferences;
  const allergies = draft.input.allergies;
  const nutritionId = `${idPrefix}-nutrition`;

  return (
    <div className="flex flex-col gap-6">
      <RadioCards
        name={`${idPrefix}-activity`}
        legend="Outside of training, how active are you?"
        options={ACTIVITY_OPTIONS}
        value={draft.input.activityLevel}
        onValueChange={(activityLevel) => setInput({ activityLevel })}
        hint="Used with your age, height and weight to estimate daily calories."
        error={errors.activityLevel}
      />

      <NumberField
        id={`${idPrefix}-sleep`}
        label="Typical sleep per night"
        optional
        unit="hrs"
        value={draft.text.sleep}
        onChange={(sleep) => setText({ sleep })}
        hint="Optional. Pre-fills your daily recovery check-in and appears in recovery tips."
        error={errors.sleep}
        className="max-w-48"
      />

      <FieldGroup
        legend="Dietary preferences"
        optional
        hint="Meal ideas on the Nutrition page only show options that fit these."
        error={errors.dietPreferences}
      >
        <div className="flex flex-wrap gap-2">
          {DIET_PREFERENCES.map((p) => (
            <ToggleChip
              key={p}
              checked={diet.includes(p)}
              onCheckedChange={(on) => setInput({ dietPreferences: toggleIn(diet, p, on) })}
            >
              {DIET_LABELS[p]}
            </ToggleChip>
          ))}
        </div>
      </FieldGroup>

      <FieldGroup
        legend="Allergies"
        optional
        hint="Meal ideas containing these are left out. Food search isn't filtered, so always check labels."
        error={errors.allergies}
      >
        <div className="flex flex-wrap gap-2">
          {ALLERGENS.map((a) => (
            <ToggleChip
              key={a}
              checked={allergies.includes(a)}
              onCheckedChange={(on) => setInput({ allergies: toggleIn(allergies, a, on) })}
            >
              {ALLERGEN_LABELS[a]}
            </ToggleChip>
          ))}
        </div>
      </FieldGroup>

      {showNutritionToggle ? (
        <div className="flex items-start justify-between gap-4 rounded-xl border border-transparent bg-surface-2 p-4">
          <div className="flex flex-col gap-0.5">
            <label htmlFor={nutritionId} className="text-sm font-semibold text-foreground">
              Track nutrition
            </label>
            <p className="text-sm text-muted">
              Calorie and protein estimates with quick food logging. You can turn this off any time.
            </p>
          </div>
          <Switch
            id={nutritionId}
            checked={draft.input.nutritionEnabled}
            onCheckedChange={(nutritionEnabled) => setInput({ nutritionEnabled })}
          />
        </div>
      ) : null}
    </div>
  );
}
