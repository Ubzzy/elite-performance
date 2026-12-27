/**
 * Render smoke test: server-renders the nutrition/recovery/supplement
 * presentational components with real domain output, so a render-time crash
 * (bad data shape, missing key) fails CI even without a browser.
 */
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MealList } from "@/components/nutrition/meal-list";
import { MealSuggestions } from "@/components/nutrition/meal-suggestions";
import { TargetsSummary } from "@/components/nutrition/targets-summary";
import { WaterCard } from "@/components/nutrition/water-card";
import { WeekTrendsCard } from "@/components/nutrition/week-trends-card";
import { WorkoutGuidanceCard } from "@/components/nutrition/workout-guidance-card";
import { CheckinForm } from "@/components/recovery/checkin-form";
import { CheckinHistory } from "@/components/recovery/checkin-history";
import { MobilityCard } from "@/components/recovery/mobility-card";
import { ReadinessResult } from "@/components/recovery/readiness-result";
import { SupplementInfo } from "@/components/supplements/supplement-info";
import { applyOverrides, calculateTargets, suggestMeals, sumMacros } from "@/lib/domain/nutrition";
import { assessReadiness, suggestMobility } from "@/lib/domain/recovery";
import type { FoodEntry, RecoveryCheckin } from "@/lib/types";

import { draftFrom } from "./recovery";
import { groupBySlot } from "./entries";
import { dailyTotals } from "./trends";

const profile = {
  sex: "male" as const,
  age: 23,
  heightCm: 178,
  weightKg: 80,
  bodyFatPct: null,
  activityLevel: "moderate" as const,
  goal: "recomposition" as const,
};

const entry: FoodEntry = {
  id: "e1",
  userId: "u",
  eatenOn: "2026-12-26",
  meal: "lunch",
  name: "Chili",
  savedMealId: null,
  isEstimate: true,
  source: "estimate",
  foodRef: null,
  portionGrams: null,
  createdAt: "2026-12-26T12:00:00.000Z",
  calories: 500,
  proteinG: 35,
  carbsG: 50,
  fatG: 14,
  fiberG: 12,
};

const checkin: RecoveryCheckin = {
  id: "c1",
  userId: "u",
  checkinDate: "2026-12-26",
  sleepHours: 6,
  sleepQuality: 2,
  energy: 2,
  soreness: 4,
  stress: 3,
  painFlag: true,
  note: null,
};

const noop = () => undefined;

describe("render smoke", () => {
  it("renders nutrition components", () => {
    const targets = applyOverrides(calculateTargets(profile), { calories: 2400 });
    const html = [
      renderToStaticMarkup(
        h(TargetsSummary, {
          targets,
          consumed: sumMacros([entry]),
          overrides: { calories: 2400 },
          units: "imperial",
        }),
      ),
      renderToStaticMarkup(
        h(MealList, {
          bySlot: groupBySlot([entry]),
          yesterdayBySlot: groupBySlot([{ ...entry, id: "y", meal: "dinner" }]),
          busyId: null,
          onDelete: noop,
          onSaveAsMeal: noop,
          onCopySlot: noop,
          copyingSlot: null,
        }),
      ),
      renderToStaticMarkup(
        h(MealSuggestions, {
          ideas: suggestMeals({ dietPreferences: ["vegan"], allergies: ["soy"], limit: 3 }),
          title: "Ideas",
          onAdd: noop,
        }),
      ),
      renderToStaticMarkup(
        h(WaterCard, {
          waterMl: 750,
          targetMl: targets.waterMl,
          units: "metric",
          saving: false,
          error: false,
          onAdd: noop,
          onRetry: noop,
        }),
      ),
      renderToStaticMarkup(h(WorkoutGuidanceCard, { trainingTitle: "Upper A" })),
    ].join("");
    expect(html).toContain("Calculated estimate · not medical advice");
    expect(html).toContain("Custom targets");
    expect(html).toContain("Copy yesterday");
    expect(html).toContain("Training day: Upper A");
    expect(html).toContain("750 ml");
    expect(html).toContain("Eaten · % of kcal");
  });

  it("renders the weekly trends card without inventing data", () => {
    const targets = calculateTargets(profile);
    const days = dailyTotals(
      [entry, { ...entry, id: "e2", eatenOn: "2026-12-24" }],
      "2026-12-20",
      "2026-12-26",
    );
    const html = renderToStaticMarkup(h(WeekTrendsCard, { days, targets, today: "2026-12-26" }));
    expect(html).toContain("Last 7 days");
    expect(html).toContain("Target hit 0/1 days");
    expect(html).not.toMatch(/NaN|undefined/);
    const empty = renderToStaticMarkup(
      h(WeekTrendsCard, { days: dailyTotals([], "2026-12-20", "2026-12-26"), targets, today: "2026-12-26" }),
    );
    expect(empty).toContain("Not enough data yet");
  });

  it("renders recovery and supplement components", () => {
    const readiness = assessReadiness(checkin, []);
    const html = [
      renderToStaticMarkup(h(ReadinessResult, { readiness, painFlag: true })),
      renderToStaticMarkup(
        h(CheckinForm, {
          initial: draftFrom(null, 7.5),
          recent: [],
          editing: false,
          onSubmit: async () => undefined,
        }),
      ),
      renderToStaticMarkup(h(CheckinHistory, { rows: [{ checkin, readiness }], today: "2026-12-26" })),
      renderToStaticMarkup(
        h(MobilityCard, {
          suggestion: suggestMobility({ soreness: 4, nextDayFocus: "Squat, hamstrings" }),
          context: "ctx",
        }),
      ),
      renderToStaticMarkup(h(SupplementInfo)),
    ].join("");
    expect(readiness.level).toBe("recover");
    expect(html).toContain("Prioritize recovery");
    expect(html).toContain("not a diagnosis");
    expect(html).toContain("Don&#x27;t train through pain");
    expect(html).toContain("Save check-in");
    expect(html).toContain("Creatine monohydrate");
  });
});
