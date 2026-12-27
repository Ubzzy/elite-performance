"use client";

import { Bookmark, FileText, Pill, Plus, Settings2, SlidersHorizontal, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { PageHeader } from "@/components/app/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useDataStore, useStore } from "@/lib/data/provider";
import { newId, nowIso, toIsoDate } from "@/lib/data/store";
import {
  applyOverrides,
  calculateTargets,
  remainingMacros,
  suggestMeals,
  sumMacros,
  type MealIdea,
} from "@/lib/domain/nutrition";
import { attributionLine, loadFoodDatabase, sourceInfoFor } from "@/lib/domain/nutrition/foods";
import { planDayFor } from "@/lib/domain/training";
import { useAsync } from "@/lib/hooks/use-async";
import { addWater, updateDailyLog } from "@/lib/nutrition-ui/daily-log";
import { addDays, parseIsoDate, relativeDayLabel } from "@/lib/nutrition-ui/dates";
import {
  buildEntry,
  copyEntries,
  defaultSlotForTime,
  entryFromSavedMeal,
  grams,
  groupBySlot,
  kcal,
  MEAL_SLOT_LABEL,
  MEAL_SLOTS,
  savedMealFromEntry,
} from "@/lib/nutrition-ui/entries";
import { databaseEntryData } from "@/lib/nutrition-ui/food-log";
import { toProfileInput } from "@/lib/nutrition-ui/profile";
import { dailyTotals } from "@/lib/nutrition-ui/trends";
import type { FoodEntry, MealSlot, NutritionOverrides, Profile, SavedMeal } from "@/lib/types";
import { cn } from "@/lib/utils";

import { DateSwitcher } from "./date-switcher";
import { FoodSearch, type FoodSearchAdd } from "./food-search";
import { MealList } from "./meal-list";
import { MealSuggestions } from "./meal-suggestions";
import { QuickAddDialog, type QuickAddMode, type QuickAddValues } from "./quick-add-dialog";
import { SavedMealsDialog } from "./saved-meals-dialog";
import { TargetsEditorDialog } from "./targets-editor-dialog";
import { TargetsSummary } from "./targets-summary";
import { WaterCard } from "./water-card";
import { WeekTrendsCard } from "./week-trends-card";
import { WorkoutGuidanceCard } from "./workout-guidance-card";

export function NutritionView() {
  const { profile } = useDataStore();
  if (!profile) {
    return (
      <EmptyState
        icon={UtensilsCrossed}
        title="Finish setting up your profile"
        description="Nutrition estimates use your goal, body measurements and activity level."
        action={
          <Link href="/app/onboarding" className={buttonVariants()}>
            Continue setup
          </Link>
        }
      />
    );
  }
  return <NutritionScreen profile={profile} />;
}

function NutritionScreen({ profile }: { profile: Profile }) {
  const store = useStore();
  const toast = useToast();
  const [today] = React.useState(() => toIsoDate());
  const [date, setDate] = React.useState(today);
  const [slot, setSlot] = React.useState<MealSlot>(() => defaultSlotForTime(new Date()));
  // Which manual-entry dialog is open: rough estimate or copied from a label.
  const [addMode, setAddMode] = React.useState<QuickAddMode | null>(null);
  const [lastAddMode, setLastAddMode] = React.useState<QuickAddMode>("estimate");
  const [targetsOpen, setTargetsOpen] = React.useState(false);
  const [savedOpen, setSavedOpen] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [copying, setCopying] = React.useState<MealSlot | "all" | null>(null);
  const [enabling, setEnabling] = React.useState(false);
  const [water, setWater] = React.useState<{ date: string; ml: number } | null>(null);
  const [waterSaving, setWaterSaving] = React.useState(false);

  const enabled = profile.nutritionEnabled;
  const yesterday = addDays(date, -1);
  // Seven days ending on the selected day: today's log, "copy yesterday" and the weekly trend in one read.
  const weekStart = addDays(date, -6);

  const entriesQ = useAsync(
    () => (enabled ? store.listFoodEntries({ from: weekStart, to: date }) : Promise.resolve([])),
    [store, date, enabled],
  );
  const savedQ = useAsync(() => (enabled ? store.listSavedMeals() : Promise.resolve([])), [store, enabled]);
  const logQ = useAsync(() => store.getDailyLog(date), [store, date]);
  const programQ = useAsync(() => store.getActiveProgram(), [store]);
  // The food database is a separate lazily loaded chunk; fetch it once tracking is on.
  const foodDbQ = useAsync(() => (enabled ? loadFoodDatabase() : Promise.resolve(null)), [enabled]);
  const foodDb = foodDbQ.data ?? null;
  const foodSource = foodDb ? sourceInfoFor(foodDb.meta) : null;
  const foodAttribution = foodDb ? attributionLine(foodDb.meta) : null;

  const calculated = React.useMemo(() => calculateTargets(profile), [profile]);
  const targets = React.useMemo(
    () => applyOverrides(calculated, profile.nutritionOverrides),
    [calculated, profile.nutritionOverrides],
  );

  const allEntries = React.useMemo(() => entriesQ.data ?? [], [entriesQ.data]);
  const dayEntries = React.useMemo(() => allEntries.filter((e) => e.eatenOn === date), [allEntries, date]);
  const yesterdayEntries = React.useMemo(
    () => allEntries.filter((e) => e.eatenOn === yesterday),
    [allEntries, yesterday],
  );
  const bySlot = React.useMemo(() => groupBySlot(dayEntries), [dayEntries]);
  const yesterdayBySlot = React.useMemo(() => groupBySlot(yesterdayEntries), [yesterdayEntries]);
  const consumed = React.useMemo(() => sumMacros(dayEntries), [dayEntries]);
  const weekDays = React.useMemo(
    () => (entriesQ.data ? dailyTotals(entriesQ.data, weekStart, date) : undefined),
    [entriesQ.data, weekStart, date],
  );
  const remaining = React.useMemo(() => remainingMacros(targets, consumed), [targets, consumed]);

  const ideas = React.useMemo(() => {
    const base = {
      dietPreferences: profile.dietPreferences,
      allergies: profile.allergies,
      limit: 4,
      ...(enabled ? { remaining } : {}),
    };
    const forSlot = suggestMeals({ ...base, slot });
    return forSlot.length > 0 ? forSlot : suggestMeals(base);
  }, [profile.dietPreferences, profile.allergies, enabled, remaining, slot]);

  const planDay = programQ.data ? planDayFor(programQ.data.plan, parseIsoDate(date)) : null;
  const trainingTitle = planDay?.kind === "training" ? planDay.title : null;

  const loggedWater =
    water?.date === date ? water.ml : logQ.data?.logDate === date && !logQ.loading ? logQ.data.waterMl : null;

  const dayLabel = relativeDayLabel(date, today);
  const reloadEntries = entriesQ.reload;

  // ---------------------------------------------------------------- actions

  async function saveProfilePatch(patch: Partial<Profile>) {
    await store.saveProfile({ ...toProfileInput(profile), ...patch });
  }

  async function enableTracking() {
    setEnabling(true);
    try {
      await saveProfilePatch({ nutritionEnabled: true });
      toast.success("Nutrition tracking is on", "Log as much or as little as you like.");
    } catch {
      toast.error("Couldn't turn on tracking", "Check your connection and try again.");
    } finally {
      setEnabling(false);
    }
  }

  async function disableTracking() {
    try {
      await saveProfilePatch({ nutritionEnabled: false });
      toast.success("Nutrition tracking is off", "Your logged entries are kept.");
    } catch {
      toast.error("Couldn't update your settings");
    }
  }

  async function saveOverrides(next: NutritionOverrides) {
    try {
      await saveProfilePatch({ nutritionOverrides: next });
      toast.success(Object.keys(next).length ? "Targets updated" : "Targets reset to calculated");
    } catch (err) {
      toast.error("Couldn't save targets", "Check your connection and try again.");
      throw err;
    }
  }

  function ctx(meal: MealSlot) {
    return { id: newId(), userId: store.userId, eatenOn: date, meal, createdAt: nowIso() };
  }

  async function logEntry(entry: FoodEntry) {
    try {
      await store.saveFoodEntry(entry);
      reloadEntries();
      toast.toast({
        title: `Added to ${MEAL_SLOT_LABEL[entry.meal].toLowerCase()}`,
        description: `${entry.name} · ${kcal(entry.calories)} kcal`,
        tone: "success",
        action: { label: "Undo", onClick: () => void undoAdd(entry) },
        content: (dismiss) => (
          <MealSwitcher
            current={entry.meal}
            onPick={(meal) => {
              dismiss();
              void moveEntry(entry, meal);
            }}
          />
        ),
      });
    } catch (err) {
      toast.error("Couldn't add that entry", "Check your connection and try again.");
      throw err;
    }
  }

  async function moveEntry(entry: FoodEntry, meal: MealSlot) {
    if (meal === entry.meal) return;
    const moved = { ...entry, meal };
    try {
      await store.saveFoodEntry(moved);
      reloadEntries();
      toast.toast({
        title: `Moved to ${MEAL_SLOT_LABEL[meal].toLowerCase()}`,
        description: entry.name,
        tone: "success",
        action: { label: "Undo", onClick: () => void moveEntry(moved, entry.meal) },
      });
    } catch {
      toast.error("Couldn't move that entry", "Check your connection and try again.");
    }
  }

  async function undoAdd(entry: FoodEntry) {
    try {
      await store.deleteFoodEntry(entry.id);
      reloadEntries();
    } catch {
      toast.error("Couldn't undo");
    }
  }

  async function addManual(v: QuickAddValues) {
    const fromLabel = addMode === "label";
    await logEntry(
      buildEntry(ctx(v.meal), {
        ...v,
        isEstimate: !fromLabel,
        source: fromLabel ? "label" : "estimate",
      }),
    );
    setSlot(v.meal);
  }

  function openManual(mode: QuickAddMode) {
    setLastAddMode(mode);
    setAddMode(mode);
  }

  async function addFromDatabase({ food, grams: portionGrams, meal }: FoodSearchAdd) {
    await logEntry(buildEntry(ctx(meal), databaseEntryData(food, portionGrams).data));
    setSlot(meal);
  }

  async function addSaved(meal: SavedMeal) {
    setBusy(meal.id);
    try {
      await logEntry(entryFromSavedMeal(ctx(slot), meal));
    } catch {
      /* toast shown */
    } finally {
      setBusy(null);
    }
  }

  async function addIdea(idea: MealIdea) {
    setBusy(idea.id);
    try {
      await logEntry(buildEntry(ctx(slot), { name: idea.name, ...idea.macros, isEstimate: true }));
    } catch {
      /* toast shown */
    } finally {
      setBusy(null);
    }
  }

  async function deleteEntry(entry: FoodEntry) {
    setBusy(entry.id);
    try {
      await store.deleteFoodEntry(entry.id);
      reloadEntries();
      toast.toast({
        title: "Entry removed",
        description: entry.name,
        tone: "info",
        action: {
          label: "Undo",
          onClick: () => {
            store
              .saveFoodEntry(entry)
              .then(reloadEntries)
              .catch(() => toast.error("Couldn't restore the entry"));
          },
        },
      });
    } catch {
      toast.error("Couldn't remove that entry");
    } finally {
      setBusy(null);
    }
  }

  async function saveAsMeal(entry: FoodEntry) {
    setBusy(entry.id);
    try {
      const meal = savedMealFromEntry(entry, newId());
      await store.saveSavedMeal(meal);
      await store.saveFoodEntry({ ...entry, savedMealId: meal.id });
      savedQ.reload();
      reloadEntries();
      toast.success("Saved to your meals", "Add it again with one tap.");
    } catch {
      toast.error("Couldn't save that meal");
    } finally {
      setBusy(null);
    }
  }

  async function deleteSaved(meal: SavedMeal) {
    setBusy(meal.id);
    try {
      await store.deleteSavedMeal(meal.id);
      savedQ.reload();
    } catch {
      toast.error("Couldn't remove that saved meal");
    } finally {
      setBusy(null);
    }
  }

  async function copyFromYesterday(which: MealSlot | "all") {
    setCopying(which);
    try {
      const copies = copyEntries(yesterdayEntries, {
        toDate: date,
        slot: which === "all" ? undefined : which,
        newId,
        now: nowIso(),
      });
      for (const c of copies) await store.saveFoodEntry(c);
      reloadEntries();
      toast.success(
        `Copied ${copies.length} ${copies.length === 1 ? "entry" : "entries"}`,
        which === "all"
          ? "From the previous day."
          : `Previous day's ${MEAL_SLOT_LABEL[which].toLowerCase()}.`,
      );
    } catch {
      toast.error("Couldn't copy everything", "Some entries may not have been added.");
      reloadEntries();
    } finally {
      setCopying(null);
    }
  }

  async function changeWater(deltaMl: number) {
    const base = loggedWater ?? 0;
    const forDate = date;
    setWater({ date: forDate, ml: Math.max(0, base + deltaMl) });
    setWaterSaving(true);
    try {
      const saved = await updateDailyLog(store, forDate, (l) => addWater(l, deltaMl));
      setWater((w) => (w?.date === forDate ? { date: forDate, ml: saved.waterMl } : w));
    } catch {
      setWater((w) => (w?.date === forDate ? { date: forDate, ml: Math.max(0, w.ml - deltaMl) } : w));
      toast.error("Couldn't save water", "Check your connection and try again.");
    } finally {
      setWaterSaving(false);
    }
  }

  // ----------------------------------------------------------------- render

  const header = (
    <PageHeader
      title="Nutrition"
      description="Estimated targets, quick logging and saved meals. Track as much or as little as helps."
      actions={
        <>
          <Button variant="secondary" onClick={() => setTargetsOpen(true)}>
            <SlidersHorizontal aria-hidden="true" />
            Adjust targets
          </Button>
          <Link href="/app/supplements" className={buttonVariants({ variant: "ghost" })}>
            <Pill aria-hidden="true" />
            Supplements
          </Link>
        </>
      }
    />
  );

  const dialogs = (
    <>
      <TargetsEditorDialog
        open={targetsOpen}
        onOpenChange={setTargetsOpen}
        calculated={calculated}
        overrides={profile.nutritionOverrides ?? {}}
        units={profile.units}
        onSave={saveOverrides}
      />
      <QuickAddDialog
        open={addMode !== null}
        mode={addMode ?? lastAddMode}
        onOpenChange={(open) => setAddMode(open ? lastAddMode : null)}
        defaultSlot={slot}
        onSubmit={addManual}
      />
      <SavedMealsDialog
        open={savedOpen}
        onOpenChange={setSavedOpen}
        meals={savedQ.data ?? []}
        deletingId={busy}
        onDelete={(m) => void deleteSaved(m)}
      />
    </>
  );

  if (!enabled) {
    return (
      <>
        {header}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="flex flex-col gap-6 lg:col-span-2">
            <Card className="border-accent/30">
              <CardHeader>
                <CardTitle>Nutrition tracking is optional</CardTitle>
                <CardDescription>
                  You can train with ELITE PERFORMANCE without logging food. If you&apos;d like, turn on
                  tracking to log meals in seconds with saved meals and quick estimates. Your targets and meal
                  ideas are below either way.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button onClick={() => void enableTracking()} loading={enabling}>
                  Turn on tracking
                </Button>
              </CardContent>
            </Card>
            <TargetsSummary
              targets={targets}
              consumed={null}
              overrides={profile.nutritionOverrides ?? {}}
              units={profile.units}
            />
            <MealSuggestions ideas={ideas} title="Meal ideas" />
          </div>
          <div className="flex flex-col gap-6">
            <WaterCard
              waterMl={loggedWater}
              targetMl={targets.waterMl}
              units={profile.units}
              saving={waterSaving}
              error={!!logQ.error}
              onAdd={(ml) => void changeWater(ml)}
              onRetry={logQ.reload}
            />
            <WorkoutGuidanceCard trainingTitle={date === today ? trainingTitle : null} />
          </div>
        </div>
        {dialogs}
      </>
    );
  }

  const savedMeals = savedQ.data ?? [];
  const dayEmpty = dayEntries.length === 0;

  return (
    <>
      {header}
      <div className="mb-6">
        <DateSwitcher date={date} today={today} onDateChange={setDate} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <TargetsSummary
            targets={targets}
            consumed={entriesQ.data ? consumed : null}
            overrides={profile.nutritionOverrides ?? {}}
            units={profile.units}
          />

          {/* Fast add: saved meals are one-tap chips; Quick add for anything else. */}
          <Card
            id="log-food"
            className="scroll-mt-20"
            // The dashboard's "Log" link points here; scroll once it exists.
            ref={(el) => {
              if (el && window.location.hash === "#log-food" && !el.dataset.scrolled) {
                el.dataset.scrolled = "1";
                el.scrollIntoView({ block: "start" });
              }
            }}
          >
            <CardHeader>
              <CardTitle>Log food</CardTitle>
              <CardDescription>
                Search the food database, tap a saved meal to add it to {MEAL_SLOT_LABEL[slot].toLowerCase()},
                or enter numbers from a label or a quick estimate.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Segmented
                label="Meal to add to"
                block
                value={slot}
                onValueChange={setSlot}
                options={MEAL_SLOTS.map((s) => ({ value: s, label: MEAL_SLOT_LABEL[s] }))}
              />
              <FoodSearch
                db={foodDbQ.data}
                loading={foodDbQ.loading}
                error={!!foodDbQ.error}
                onRetry={foodDbQ.reload}
                defaultSlot={slot}
                onAdd={addFromDatabase}
              />
              <div className="flex flex-col gap-2">
                <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.1em] text-muted">
                  <Bookmark className="size-3.5" aria-hidden="true" />
                  Saved meals
                </p>
                {savedQ.loading && !savedQ.data ? (
                  <div className="flex gap-2">
                    <Skeleton className="h-14 w-40 rounded-full" />
                    <Skeleton className="h-14 w-36 rounded-full" />
                  </div>
                ) : savedQ.error ? (
                  <p className="text-sm text-danger">
                    Couldn&apos;t load saved meals.{" "}
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center underline"
                      onClick={savedQ.reload}
                    >
                      Retry
                    </button>
                  </p>
                ) : savedMeals.length === 0 ? (
                  <p className="text-sm text-muted">
                    Save anything you eat often with the bookmark icon on an entry, then add it here in one
                    tap.
                  </p>
                ) : (
                  <ul
                    className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible"
                    aria-label="Saved meals"
                  >
                    {savedMeals.map((m) => (
                      <li key={m.id} className="shrink-0 snap-start">
                        <Button
                          variant="secondary"
                          onClick={() => void addSaved(m)}
                          loading={busy === m.id}
                          disabled={busy != null}
                          className="h-14 max-w-[16rem] flex-col items-start gap-0 rounded-full px-5 text-left hover:border-accent/50"
                        >
                          <span className="flex max-w-full items-center gap-1.5">
                            {busy === m.id ? null : <Plus className="text-accent-ink" aria-hidden="true" />}
                            <span className="truncate">{m.name}</span>
                          </span>
                          <span className="tabular text-xs font-normal text-muted">
                            {kcal(m.calories)} kcal ·{" "}
                            <span className="font-semibold text-secondary">
                              {grams(m.proteinG)} g protein
                            </span>
                          </span>
                          <span className="sr-only">, add to {MEAL_SLOT_LABEL[slot].toLowerCase()}</span>
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={() => openManual("estimate")}>
                  <Plus aria-hidden="true" />
                  Quick add
                </Button>
                <Button variant="secondary" onClick={() => openManual("label")}>
                  <FileText aria-hidden="true" />
                  From a label
                </Button>
                {savedMeals.length > 0 ? (
                  <Button variant="ghost" size="md" onClick={() => setSavedOpen(true)}>
                    <Settings2 aria-hidden="true" />
                    Manage saved meals
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>

          {/* Entries */}
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <CardTitle>{dayLabel === "Today" ? "Today's food" : `Food · ${dayLabel}`}</CardTitle>
                <CardDescription>
                  Each entry shows where its numbers came from: Verified · database, Verified · label,
                  User-entered or Estimate (rough, not measured).
                </CardDescription>
              </div>
              {dayEmpty && yesterdayEntries.length > 0 ? (
                <Button
                  variant="secondary"
                  size="sm"
                  className="min-h-11 shrink-0"
                  onClick={() => void copyFromYesterday("all")}
                  loading={copying === "all"}
                  disabled={copying !== null}
                >
                  {date === today ? "Copy yesterday" : "Copy previous day"}
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {entriesQ.error ? (
                <div className="flex flex-col items-start gap-2 text-sm">
                  <p className="text-danger">Couldn&apos;t load your food log.</p>
                  <Button variant="secondary" size="sm" onClick={entriesQ.reload}>
                    Try again
                  </Button>
                </div>
              ) : !entriesQ.data ? (
                <div className="flex flex-col gap-3" aria-busy="true">
                  <span className="sr-only">Loading food log</span>
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : (
                <div className={cn(entriesQ.loading && "opacity-60 transition-opacity")}>
                  <MealList
                    bySlot={bySlot}
                    yesterdayBySlot={yesterdayBySlot}
                    busyId={busy}
                    onDelete={(e) => void deleteEntry(e)}
                    onSaveAsMeal={(e) => void saveAsMeal(e)}
                    onCopySlot={(s) => void copyFromYesterday(s)}
                    copyingSlot={copying}
                    previousDayLabel={date === today ? "yesterday" : "previous day"}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          <WeekTrendsCard
            days={weekDays}
            targets={targets}
            today={today}
            error={!!entriesQ.error}
            onRetry={entriesQ.reload}
          />

          <MealSuggestions
            ideas={ideas}
            title={`Ideas for ${MEAL_SLOT_LABEL[slot].toLowerCase()}`}
            description="Ranked by what fits your remaining calories and protein, filtered by your diet and allergies. Adding one logs it as an estimate; check labels for allergens."
            onAdd={(i) => void addIdea(i)}
            addingId={busy}
          />
        </div>

        <div className="flex flex-col gap-6">
          <WaterCard
            waterMl={loggedWater}
            targetMl={targets.waterMl}
            units={profile.units}
            saving={waterSaving}
            error={!!logQ.error}
            onAdd={(ml) => void changeWater(ml)}
            onRetry={logQ.reload}
          />
          <WorkoutGuidanceCard trainingTitle={trainingTitle} />
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Pill className="size-5 text-secondary" aria-hidden="true" />
                Supplements
              </CardTitle>
              <CardDescription>
                Optional. Track protein powder, creatine or electrolytes and read the evidence.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/app/supplements" className={buttonVariants({ variant: "secondary", block: true })}>
                Open supplements
              </Link>
            </CardContent>
          </Card>
          <p className="text-xs text-muted">
            Prefer not to track food?{" "}
            <button
              type="button"
              className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-2"
              onClick={() => void disableTracking()}
            >
              Turn off tracking
            </button>{" "}
            Your entries are kept.
          </p>
        </div>
      </div>
      {foodSource && foodAttribution ? (
        <footer className="mt-8 border-t border-border pt-4 text-xs text-muted">
          <p>
            {foodAttribution}.{" "}
            <a
              href={foodSource.url}
              className="underline underline-offset-2"
              target="_blank"
              rel="noreferrer"
            >
              Dataset
            </a>{" "}
            ·{" "}
            <a
              href={foodSource.licenceUrl}
              className="underline underline-offset-2"
              target="_blank"
              rel="noreferrer"
            >
              Licence
            </a>
          </p>
          <p className="mt-1">{foodSource.attribution}</p>
        </footer>
      ) : null}
      {dialogs}
    </>
  );
}

/** Meal buttons inside the "Added" toast, to fix an entry logged to the wrong meal. */
function MealSwitcher({ current, onPick }: { current: MealSlot; onPick: (meal: MealSlot) => void }) {
  const label = React.useId();
  return (
    <div className="flex flex-col gap-1">
      <span id={label} className="text-xs text-subtle">
        Wrong meal? Move it to:
      </span>
      <div role="group" aria-labelledby={label} className="flex flex-wrap gap-1.5">
        {MEAL_SLOTS.filter((m) => m !== current).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onPick(m)}
            className="inline-flex min-h-9 items-center rounded-md bg-surface-3 px-2.5 text-sm font-medium text-foreground hover:bg-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {MEAL_SLOT_LABEL[m]}
          </button>
        ))}
      </div>
    </div>
  );
}
