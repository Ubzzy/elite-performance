import { getExercise } from "@/lib/domain/training/exercises";
import { generatePlan } from "@/lib/domain/training/program";
import { roundToIncrement } from "@/lib/domain/training/progression";
import {
  type BodyMetric,
  DEFAULT_HIDDEN_MODULES,
  type FoodEntry,
  type ProfileInput,
  type RecoveryCheckin,
  type SavedMeal,
  type UserSupplement,
  type WorkoutSet,
} from "@/lib/types";

import type { LocalDataStore } from "./local-store";
import { newId, toIsoDate } from "./store";

/**
 * Demo seed: a fictional, clearly labelled athlete ("Demo Athlete") with six
 * weeks of history, generated relative to today so the demo always looks
 * current. Everything is synthetic; no real person's data is used.
 *
 * The history is generated, not random: loads follow double progression so the
 * progress charts and suggestions have something realistic to show, and one
 * lift (barbell bench press) is deliberately held flat so plateau detection has
 * a case to report.
 */

export const DEMO_PROFILE: ProfileInput = {
  displayName: "Demo Athlete",
  age: 27,
  sex: "male",
  heightCm: 178,
  weightKg: 82,
  bodyFatPct: null,
  experience: "intermediate",
  goal: "recomposition",
  trainingDays: [1, 2, 3, 5, 6],
  sessionMinutes: 60,
  equipment: ["barbell", "dumbbell", "cable", "machine", "bench", "pullup_bar", "bodyweight", "bands"],
  limitations: [],
  limitationNotes: null,
  dietPreferences: ["omnivore"],
  allergies: [],
  activityLevel: "moderate",
  typicalSleepHours: 7,
  units: "metric",
  nutritionEnabled: true,
  nutritionOverrides: {},
  priorityMuscles: ["side_delts", "upper_chest"],
  hiddenModules: [...DEFAULT_HIDDEN_MODULES],
  dashboardOrder: [],
  aiConsent: false,
  onboardingComplete: true,
};

const WEEKS = 6;

/** Rough starting loads (kg) for the demo athlete. Unknown exercises fall back by equipment. */
const BASE_LOADS: Record<string, number> = {
  "barbell-bench-press": 80,
  "barbell-back-squat": 95,
  "romanian-deadlift": 85,
  "barbell-row": 65,
  "barbell-hip-thrust": 100,
  "lat-pulldown": 60,
  "seated-cable-row": 60,
  "incline-dumbbell-press": 26,
  "dumbbell-bench-press": 30,
  "seated-dumbbell-shoulder-press": 22,
  "single-arm-dumbbell-row": 32,
  "bulgarian-split-squat": 16,
  "leg-extension": 50,
  "seated-leg-curl": 45,
  "standing-calf-raise": 70,
  "dumbbell-lateral-raise": 9,
  "cable-lateral-raise": 7.5,
  "cable-face-pull": 25,
  "dumbbell-reverse-fly": 8,
  "barbell-curl": 30,
  "dumbbell-curl": 12,
  "hammer-curl": 14,
  "dumbbell-shrug": 30,
  "cable-triceps-pushdown": 30,
  "overhead-cable-triceps-extension": 25,
  "low-to-high-cable-fly": 15,
  "machine-hip-abduction": 50,
  "machine-hip-adduction": 50,
  "pallof-press": 15,
};

function baseLoad(exerciseId: string): number | null {
  const ex = getExercise(exerciseId);
  if (!ex || ex.bodyweight) return null;
  if (BASE_LOADS[exerciseId] !== undefined) return BASE_LOADS[exerciseId];
  if (ex.equipment.includes("barbell")) return 60;
  if (ex.equipment.includes("dumbbell")) return 16;
  if (ex.equipment.includes("kettlebell")) return 16;
  return 35;
}

function daysAgo(n: number, hour = 18): Date {
  const d = new Date();
  d.setHours(hour, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}

/** Deterministic pseudo-random in [0, 1) so the seed looks organic but is reproducible. */
function noise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

export async function seedDemoIfEmpty(store: LocalDataStore): Promise<void> {
  if (await store.getProfile()) return;

  const profile = await store.saveProfile(DEMO_PROFILE);
  const start = daysAgo(WEEKS * 7);
  const plan = generatePlan(DEMO_PROFILE, start);
  // The plan started when its history did, so the weeks before today aren't "before the plan".
  const program = await store.activateProgram(plan, start.toISOString());
  const userId = profile.id;

  // --- Workout history: follow the plan for the last 6 weeks (not today). ---
  const state = new Map<string, { load: number | null; reps: number }>();
  let sessionIndex = 0;
  let benchNoteWritten = false;

  for (let ago = WEEKS * 7; ago >= 1; ago--) {
    const date = daysAgo(ago, 17 + Math.floor(noise(ago) * 3));
    const day = plan.days.find((d) => d.weekday === date.getDay());
    if (!day || day.kind !== "training") continue;
    // A realistic adherence pattern: two missed sessions over six weeks.
    if (ago === 30 || ago === 11) continue;

    sessionIndex++;
    const sessionId = newId();
    const minutes = day.estimatedMinutes + Math.round(noise(sessionIndex) * 8) - 3;
    // Most sessions have no per-exercise notes; a couple carry short, realistic ones.
    const exerciseNotes: Record<string, string> = {};
    if (sessionIndex === 3 && day.exercises[0]) {
      exerciseNotes[day.exercises[0].exerciseId] = "Felt smooth today. Warm-up sets helped.";
    }
    const hasBench = day.exercises.some((e) => e.exerciseId === "barbell-bench-press");
    if (hasBench && sessionIndex > 8 && !benchNoteWritten) {
      exerciseNotes["barbell-bench-press"] = "Last set slowed down a lot. Kept the same weight.";
      benchNoteWritten = true;
    }
    await store.saveSession({
      id: sessionId,
      userId,
      programId: program.id,
      dayKey: day.key,
      title: day.title,
      startedAt: date.toISOString(),
      completedAt: new Date(date.getTime() + minutes * 60_000).toISOString(),
      notes: null,
      exerciseNotes,
    });

    const sets: WorkoutSet[] = [];
    day.exercises.forEach((pe, order) => {
      const ex = getExercise(pe.exerciseId);
      if (!ex || ex.kind === "mobility" || ex.kind === "conditioning") return;
      const current = state.get(pe.exerciseId) ?? { load: baseLoad(pe.exerciseId), reps: pe.repMin };
      const plateaued = pe.exerciseId === "barbell-bench-press" && sessionIndex > 8;

      for (let s = 1; s <= pe.sets; s++) {
        // The last set loses a rep now and then, like real training.
        const drop = s === pe.sets && noise(sessionIndex * 7 + order * 3 + s) > 0.6 ? 1 : 0;
        sets.push({
          id: newId(),
          sessionId,
          userId,
          exerciseId: pe.exerciseId,
          exerciseOrder: order,
          setNumber: s,
          weightKg: current.load,
          reps: Math.max(pe.repMin - 1, current.reps - drop),
          // A last set that lost a rep (or a stalled lift) ran harder than planned;
          // otherwise sets land on the target, so progression can move forward.
          rir: Math.max(0, pe.targetRir - (s === pe.sets && (drop || plateaued) ? 1 : 0)),
          completed: true,
          isWarmup: false,
          substitutedFrom: null,
          updatedAt: date.toISOString(),
        });
      }

      // Double progression for the next exposure (bench press stalls in the last weeks).
      // Not every session moves forward: progress on roughly two exposures in three.
      if (!plateaued && noise(sessionIndex * 13 + order) < 0.65) {
        if (current.reps >= pe.repMax) {
          current.reps = pe.repMin;
          if (current.load !== null && ex.loadIncrementKg > 0) {
            current.load = roundToIncrement(current.load + ex.loadIncrementKg, ex.loadIncrementKg);
          }
        } else {
          current.reps += 1;
        }
      }
      state.set(pe.exerciseId, current);
    });
    await store.saveSets(sets);
  }

  // --- Body metrics: weekly, slow recomposition trend. ---
  for (let w = WEEKS; w >= 0; w--) {
    const full = w % 2 === 0;
    const metric: BodyMetric = {
      id: newId(),
      userId,
      measuredOn: toIsoDate(daysAgo(w * 7 + 1, 8)),
      weightKg: Math.round((82.0 + w * 0.22 + (noise(w) - 0.5) * 0.4) * 10) / 10,
      waistCm: Math.round((84.0 + w * 0.3) * 10) / 10,
      chestCm: full ? Math.round((104 - w * 0.1) * 10) / 10 : null,
      shouldersCm: full ? Math.round((121 - w * 0.15) * 10) / 10 : null,
      armCm: full ? Math.round((37.5 - w * 0.08) * 10) / 10 : null,
      forearmCm: null,
      thighCm: full ? 58.5 : null,
      calfCm: null,
      hipsCm: full ? Math.round((98.0 + w * 0.1) * 10) / 10 : null,
      bodyFatPct: null,
    };
    await store.saveBodyMetric(metric);
  }

  // --- Recovery check-ins: the last 14 days, with a rough patch mid-way. ---
  for (let ago = 14; ago >= 0; ago--) {
    const rough = ago >= 5 && ago <= 7;
    const n = noise(ago + 100);
    const checkin: RecoveryCheckin = {
      id: newId(),
      userId,
      checkinDate: toIsoDate(daysAgo(ago, 8)),
      sleepHours: Math.round((rough ? 5.8 : 7.1 + n * 1.2) * 2) / 2,
      sleepQuality: rough ? 2 : n > 0.4 ? 4 : 3,
      energy: rough ? 2 : n > 0.3 ? 4 : 3,
      soreness: rough ? 4 : n > 0.7 ? 3 : 2,
      stress: rough ? 4 : 2,
      painFlag: false,
      note: rough ? "Busy week, short on sleep" : null,
    };
    await store.saveRecoveryCheckin(checkin);
  }

  // --- Saved meals and a week of food entries. Mostly estimates; the packaged yogurt
  // on the two most recent days was copied from its label. ---
  const saved: SavedMeal[] = [
    {
      id: newId(),
      userId,
      name: "Oats, whey and banana",
      calories: 560,
      proteinG: 38,
      carbsG: 82,
      fatG: 9,
      fiberG: 9,
    },
    {
      id: newId(),
      userId,
      name: "Chicken rice bowl",
      calories: 690,
      proteinG: 52,
      carbsG: 85,
      fatG: 14,
      fiberG: 6,
    },
    {
      id: newId(),
      userId,
      name: "Greek yogurt and berries",
      calories: 260,
      proteinG: 24,
      carbsG: 30,
      fatG: 4,
      fiberG: 4,
    },
    {
      id: newId(),
      userId,
      name: "Lentil and beef chili",
      calories: 640,
      proteinG: 46,
      carbsG: 62,
      fatG: 20,
      fiberG: 15,
    },
  ];
  for (const m of saved) await store.saveSavedMeal(m);

  for (let ago = 6; ago >= 0; ago--) {
    const day = toIsoDate(daysAgo(ago, 12));
    const meals: [SavedMeal, FoodEntry["meal"]][] = [
      [saved[0], "breakfast"],
      [saved[1], "lunch"],
      [saved[2], "snack"],
    ];
    if (ago > 0) meals.push([saved[3], "dinner"]); // today: dinner not logged yet
    for (const [meal, slot] of meals) {
      const fromLabel = meal === saved[2] && ago <= 1;
      await store.saveFoodEntry({
        id: newId(),
        userId,
        eatenOn: day,
        meal: slot,
        name: meal.name,
        calories: meal.calories,
        proteinG: meal.proteinG,
        carbsG: meal.carbsG,
        fatG: meal.fatG,
        fiberG: meal.fiberG,
        savedMealId: meal.id,
        isEstimate: !fromLabel,
        source: fromLabel ? "label" : "estimate",
        foodRef: null,
        portionGrams: null,
        createdAt: daysAgo(ago, 12).toISOString(),
      });
    }
  }

  // --- Supplements and daily logs. ---
  const supplements: UserSupplement[] = [
    { id: newId(), userId, kind: "creatine", name: "Creatine monohydrate", dose: "5 g", reminder: true },
    {
      id: newId(),
      userId,
      kind: "protein",
      name: "Whey protein",
      dose: "1 scoop (~25 g protein)",
      reminder: false,
    },
  ];
  for (const s of supplements) await store.saveSupplement(s);

  for (let ago = 6; ago >= 0; ago--) {
    await store.saveDailyLog({
      userId,
      logDate: toIsoDate(daysAgo(ago, 12)),
      waterMl: ago === 0 ? 1250 : 2250 + Math.round(noise(ago + 50) * 4) * 250,
      supplementsTaken: ago === 0 ? [] : supplements.map((s) => s.id),
    });
  }
}
