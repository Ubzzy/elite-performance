"use client";

import { RefreshCw } from "lucide-react";
import * as React from "react";

import {
  BodyFields,
  EquipmentFields,
  GoalFields,
  LifestyleFields,
  ScheduleFields,
} from "@/components/onboarding/profile-fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { RegenerateDialog } from "@/components/training/regenerate-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/data/provider";
import { generatePlan } from "@/lib/domain/training";
import {
  changeDraftUnits,
  draftFromInput,
  resolveDraft,
  type DraftErrors,
  type DraftField,
  type ProfileDraft,
} from "@/lib/profile/draft";
import {
  formFieldsEqual,
  mergeFormFields,
  profileChangesAffectNutrition,
  profileChangesAffectPlan,
  profileToInput,
} from "@/lib/profile/schema";
import type { Profile, ProfileInput } from "@/lib/types";

const TABS: { value: string; label: string; fields: DraftField[] }[] = [
  { value: "goal", label: "Goal", fields: ["goal", "experience", "priorityMuscles", "displayName"] },
  { value: "schedule", label: "Schedule", fields: ["trainingDays", "sessionMinutes"] },
  { value: "equipment", label: "Equipment", fields: ["equipment", "limitations", "limitationNotes"] },
  { value: "body", label: "Body", fields: ["age", "sex", "height", "weight", "bodyFat"] },
  {
    value: "lifestyle",
    label: "Lifestyle",
    fields: ["activityLevel", "sleep", "dietPreferences", "allergies"],
  },
];

export function ProfileSection({ profile }: { profile: Profile }) {
  const store = useStore();
  const toast = useToast();
  const saved = React.useMemo(() => profileToInput(profile), [profile]);

  const [draft, setDraft] = React.useState<ProfileDraft>(() => draftFromInput(saved));
  const [errors, setErrors] = React.useState<DraftErrors>({});
  const [tab, setTab] = React.useState("goal");
  const [saving, setSaving] = React.useState(false);
  const [planInput, setPlanInput] = React.useState<ProfileInput | null>(null);
  const [updatingPlan, setUpdatingPlan] = React.useState(false);
  /** Set while asking whether to replace a hand-edited plan. */
  const [confirmInput, setConfirmInput] = React.useState<ProfileInput | null>(null);

  // Units are edited in their own card; carry the new units into this form's text.
  if (draft.input.units !== profile.units) {
    setDraft(changeDraftUnits(draft, profile.units));
  }

  const resolved = resolveDraft(draft);
  const dirty = !resolved.ok || !formFieldsEqual(saved, mergeFormFields(saved, resolved.input));

  const onDraftChange = React.useCallback((update: (d: ProfileDraft) => ProfileDraft) => {
    setDraft((d) => update(d));
  }, []);

  /** Regenerates right away, or first asks when the current plan was edited by hand. */
  async function requestPlanUpdate(input: ProfileInput) {
    setUpdatingPlan(true);
    let customized = false;
    try {
      customized = (await store.getActiveProgram())?.customized ?? false;
    } catch {
      // Can't tell: ask, so hand edits are never replaced silently.
      customized = true;
    }
    if (customized) {
      setUpdatingPlan(false);
      setConfirmInput(input);
      return;
    }
    await updatePlan(input);
  }

  async function updatePlan(input: ProfileInput) {
    setUpdatingPlan(true);
    try {
      await store.activateProgram(generatePlan(input));
      setPlanInput(null);
      setConfirmInput(null);
      toast.success("Your plan was updated", "Your workout history is kept.");
    } catch (err) {
      console.error("Plan update failed", err);
      toast.error("Couldn't update your plan", "Check your connection and try again.");
    } finally {
      setUpdatingPlan(false);
    }
  }

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    const r = resolveDraft(draft);
    if (!r.ok) {
      setErrors(r.errors);
      const firstTab = TABS.find((t) => t.fields.some((f) => r.errors[f]));
      if (firstTab) setTab(firstTab.value);
      toast.error("Check the highlighted fields", firstTab ? `See the ${firstTab.label} tab.` : undefined);
      return;
    }
    setErrors({});
    const next = mergeFormFields(saved, r.input);
    const affectsPlan = profileChangesAffectPlan(saved, next);
    const affectsNutrition = profileChangesAffectNutrition(saved, next);
    setSaving(true);
    try {
      await store.saveProfile(next);
      setDraft(draftFromInput(next));
      if (affectsPlan) {
        setPlanInput(next);
        toast.toast({
          tone: "success",
          title: "Profile saved",
          description: "These changes affect your training plan.",
          duration: 8000,
          action: { label: "Update my plan", onClick: () => void requestPlanUpdate(next) },
        });
      } else {
        toast.success(
          "Profile saved",
          affectsNutrition && next.nutritionEnabled
            ? "Calorie and protein estimates now use your new details."
            : undefined,
        );
      }
    } catch (err) {
      console.error("Profile save failed", err);
      toast.error("Couldn't save your profile", "Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  function onDiscard() {
    setDraft(draftFromInput(saved));
    setErrors({});
  }

  const fieldProps = { draft, onDraftChange, errors, idPrefix: "settings" };
  const tabHasError = (fields: DraftField[]) => fields.some((f) => errors[f]);

  return (
    <Card id="profile">
      <form onSubmit={onSave} noValidate aria-labelledby="settings-profile-title">
        <CardHeader>
          <CardTitle id="settings-profile-title">Profile &amp; body</CardTitle>
          <CardDescription>Everything you answered during setup. Body details are optional.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {planInput ? (
            <div
              role="status"
              className="flex flex-col gap-3 rounded-lg border border-accent/30 bg-accent-soft p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-sm text-foreground">
                Your schedule, goal or equipment changed. Build a new plan to match? Your workout history is
                kept.
              </p>
              <div className="flex shrink-0 gap-2">
                <Button variant="ghost" size="sm" onClick={() => setPlanInput(null)} disabled={updatingPlan}>
                  Not now
                </Button>
                <Button size="sm" onClick={() => void requestPlanUpdate(planInput)} loading={updatingPlan}>
                  <RefreshCw aria-hidden="true" />
                  Update my plan
                </Button>
              </div>
            </div>
          ) : null}

          <Tabs value={tab} onValueChange={setTab}>
            <TabsList label="Profile sections">
              {TABS.map((t) => (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                  {tabHasError(t.fields) ? (
                    <>
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-danger" />
                      <span className="sr-only">(has errors)</span>
                    </>
                  ) : null}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="goal" className="pt-2">
              <GoalFields {...fieldProps} />
            </TabsContent>
            <TabsContent value="schedule" className="pt-2">
              <ScheduleFields {...fieldProps} />
            </TabsContent>
            <TabsContent value="equipment" className="pt-2">
              <EquipmentFields {...fieldProps} />
            </TabsContent>
            <TabsContent value="body" className="pt-2">
              <BodyFields {...fieldProps} showUnits={false} />
            </TabsContent>
            <TabsContent value="lifestyle" className="pt-2">
              <LifestyleFields {...fieldProps} showNutritionToggle={false} />
            </TabsContent>
          </Tabs>
        </CardContent>
        <CardFooter className="justify-end">
          {dirty ? <span className="mr-auto text-xs text-muted">Unsaved changes</span> : null}
          <Button variant="ghost" onClick={onDiscard} disabled={!dirty || saving}>
            Discard
          </Button>
          <Button type="submit" loading={saving} disabled={!dirty}>
            Save profile
          </Button>
        </CardFooter>
      </form>
      <RegenerateDialog
        open={confirmInput !== null}
        onOpenChange={(o) => {
          if (!o) {
            setConfirmInput(null);
            setPlanInput(null);
            toast.toast({
              tone: "info",
              title: "Kept your edited plan",
              description: "You can edit it any time from Training.",
            });
          }
        }}
        mode="update"
        customized
        busy={updatingPlan}
        onConfirm={() => confirmInput && void updatePlan(confirmInput)}
      />
    </Card>
  );
}
