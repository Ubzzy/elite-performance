/**
 * Training-plan generator.
 *
 * Pure and deterministic: the same input and `now` always give the same plan.
 * The generator works in five steps:
 *   1. pick a split from the number of training days and map it onto the
 *      user's actual weekdays (Monday-first order);
 *   2. resolve each template slot to the first exercise the user can do
 *      (equipment + limitations), falling back through curated substitutes;
 *   3. prescribe sets / reps / RIR / rest from experience, goal and role;
 *   4. trim each session to fit the user's session length;
 *   5. cap weekly volume per muscle (and top up obviously low muscles when
 *      there is spare time), then write a short plain-language rationale.
 *
 * All numbers here are coaching heuristics, not medical prescriptions.
 */
import type {
  Exercise,
  Experience,
  Goal,
  Limitation,
  MuscleGroup,
  PlanDay,
  PlannedExercise,
  Profile,
  TrainingPlan,
  Weekday,
} from "@/lib/types";
import { EXERCISE_MAP } from "./exercises";
import { isExerciseAllowed, substitutesFor } from "./substitutions";
import {
  MAJOR_MUSCLES,
  MAX_WEEKLY_SETS,
  VOLUME_LANDMARKS,
  SMALL_MUSCLES,
  addExerciseVolume,
  countsAsVolume,
  volumeFromPlan,
  type MuscleVolume,
} from "./volume";

export type PlanInput = Pick<
  Profile,
  "experience" | "goal" | "trainingDays" | "sessionMinutes" | "equipment" | "limitations"
>;

// ---------------------------------------------------------------------------
// Constants (heuristics)
// ---------------------------------------------------------------------------

/** Minutes of general warm-up added to every training session. */
export const WARMUP_MINUTES = 8;
/** Assumed time under load per working set, in seconds. */
export const WORK_SECONDS_PER_SET = 45;
export const DEFAULT_SESSION_MINUTES = 60;
const MIN_SESSION_MINUTES = 20;
const MAX_SESSION_MINUTES = 180;
const MIN_EXERCISES_PER_SESSION = 3;

type Role = "main" | "compound" | "isolation" | "core" | "carry" | "conditioning";

interface Slot {
  candidates: string[];
  role: Role;
  /** 1 = essential, 2 = important, 3 = nice to have (dropped first). */
  priority: 1 | 2 | 3;
  /** Only include the slot for these goals. */
  goals?: Goal[];
  /** Goal-specific candidate order, replacing `candidates`. */
  goalCandidates?: Partial<Record<Goal, string[]>>;
}

type Region = "upper" | "lower" | "full";

interface DayTemplate {
  key: string;
  title: string;
  focus: string;
  region: Region;
  slots: Slot[];
}

// ---------------------------------------------------------------------------
// Candidate lists (reused across templates)
// ---------------------------------------------------------------------------

const C = {
  squat: ["barbell-back-squat", "leg-press", "goblet-squat", "bodyweight-box-squat"],
  squatMachineFirst: ["leg-press", "goblet-squat", "bulgarian-split-squat", "bodyweight-box-squat"],
  lunge: ["bulgarian-split-squat", "reverse-lunge", "goblet-squat", "bodyweight-box-squat"],
  hingeRdl: ["romanian-deadlift", "dumbbell-romanian-deadlift", "sliding-leg-curl", "glute-bridge"],
  hipThrust: ["barbell-hip-thrust", "glute-bridge", "dumbbell-romanian-deadlift"],
  legCurl: ["seated-leg-curl", "sliding-leg-curl"],
  legExtension: ["leg-extension", "bulgarian-split-squat", "reverse-lunge"],
  calves: ["standing-calf-raise", "single-leg-calf-raise"],
  abductors: ["machine-hip-abduction", "banded-lateral-walk", "side-lying-hip-abduction"],
  adductors: ["machine-hip-adduction", "copenhagen-plank"],
  flatPress: ["barbell-bench-press", "dumbbell-bench-press", "machine-chest-press", "push-up"],
  flatPressDbFirst: ["dumbbell-bench-press", "machine-chest-press", "barbell-bench-press", "push-up"],
  inclinePress: ["incline-dumbbell-press", "incline-barbell-press", "feet-elevated-push-up"],
  inclineBarFirst: ["incline-barbell-press", "incline-dumbbell-press", "feet-elevated-push-up"],
  chestAccessory: ["machine-chest-press", "dumbbell-bench-press", "push-up"],
  upperChestFly: ["low-to-high-cable-fly", "incline-dumbbell-press", "feet-elevated-push-up"],
  overheadPress: [
    "seated-dumbbell-shoulder-press",
    "barbell-overhead-press",
    "landmine-press",
    "pike-push-up",
  ],
  overheadBarFirst: [
    "barbell-overhead-press",
    "seated-dumbbell-shoulder-press",
    "landmine-press",
    "pike-push-up",
  ],
  verticalPull: ["lat-pulldown", "pull-up", "band-lat-pulldown", "doorframe-row"],
  verticalPullBarFirst: ["pull-up", "lat-pulldown", "band-lat-pulldown", "doorframe-row"],
  heavyRow: ["barbell-row", "chest-supported-row", "seated-cable-row", "doorframe-row"],
  cableRow: ["seated-cable-row", "chest-supported-row", "single-arm-dumbbell-row", "doorframe-row"],
  dbRow: ["single-arm-dumbbell-row", "seated-cable-row", "chest-supported-row", "doorframe-row"],
  lateral: ["dumbbell-lateral-raise", "cable-lateral-raise", "band-lateral-raise"],
  lateralCable: ["cable-lateral-raise", "dumbbell-lateral-raise", "band-lateral-raise"],
  rearDelt: ["cable-face-pull", "dumbbell-reverse-fly", "band-pull-apart", "prone-y-t-raise"],
  rearDeltFly: ["dumbbell-reverse-fly", "band-pull-apart", "cable-face-pull", "prone-y-t-raise"],
  traps: ["dumbbell-shrug", "farmer-carry"],
  curl: ["dumbbell-curl", "barbell-curl", "band-curl"],
  curlBar: ["barbell-curl", "dumbbell-curl", "band-curl"],
  hammer: ["hammer-curl", "band-curl", "dumbbell-curl"],
  pushdown: ["cable-triceps-pushdown", "close-grip-push-up", "dumbbell-overhead-triceps-extension"],
  overheadTriceps: [
    "overhead-cable-triceps-extension",
    "dumbbell-overhead-triceps-extension",
    "cable-triceps-pushdown",
    "close-grip-push-up",
  ],
  forearms: ["dumbbell-wrist-curl", "dead-hang", "farmer-carry"],
  carry: ["farmer-carry", "suitcase-carry"],
  absFlexion: ["hanging-knee-raise", "cable-crunch", "dead-bug"],
  absStability: ["dead-bug", "plank", "bird-dog"],
  obliques: ["pallof-press", "side-plank", "suitcase-carry"],
  finisher: ["kettlebell-swing", "zone2-bike", "brisk-walk"],
  power: ["box-jump", "kettlebell-swing"],
} as const satisfies Record<string, readonly string[]>;

const s = (
  candidates: readonly string[],
  role: Role,
  priority: 1 | 2 | 3,
  extra: Omit<Slot, "candidates" | "role" | "priority"> = {},
): Slot => ({ candidates: [...candidates], role, priority, ...extra });

const DEADLIFT_FOR_PERFORMANCE: Partial<Record<Goal, string[]>> = {
  performance: [
    "conventional-deadlift",
    "romanian-deadlift",
    "dumbbell-romanian-deadlift",
    "barbell-hip-thrust",
  ],
};

// ---------------------------------------------------------------------------
// Day templates
// ---------------------------------------------------------------------------

const FULL_A: DayTemplate = {
  key: "full-body-a",
  title: "Full Body A",
  focus: "Squat, horizontal press, vertical pull, side delts",
  region: "full",
  slots: [
    s(C.squat, "main", 1),
    s(C.flatPress, "compound", 1),
    s(C.verticalPull, "compound", 1),
    s(C.legCurl, "isolation", 2),
    s(C.lateral, "isolation", 1),
    s(C.pushdown, "isolation", 2),
    s(C.absStability, "core", 2),
    s(C.calves, "isolation", 3),
  ],
};

const FULL_B: DayTemplate = {
  key: "full-body-b",
  title: "Full Body B",
  focus: "Hip hinge, upper chest, rows, rear delts",
  region: "full",
  slots: [
    s(C.hingeRdl, "main", 1, { goalCandidates: DEADLIFT_FOR_PERFORMANCE }),
    s(C.inclinePress, "compound", 1),
    s(C.cableRow, "compound", 1),
    s(C.lunge, "compound", 2),
    s(C.rearDelt, "isolation", 1),
    s(C.curl, "isolation", 2),
    s(C.obliques, "core", 2),
    s(C.calves, "isolation", 2),
    s(C.abductors, "isolation", 3),
  ],
};

const FULL_C: DayTemplate = {
  key: "full-body-c",
  title: "Full Body C",
  focus: "Overhead press, legs, single-arm rows, arms, trunk",
  region: "full",
  slots: [
    s(C.squatMachineFirst, "main", 1),
    s(C.overheadPress, "compound", 1),
    s(C.dbRow, "compound", 1),
    s(C.hipThrust, "compound", 2),
    s(C.lateralCable, "isolation", 2),
    s(C.hammer, "isolation", 2),
    s(C.overheadTriceps, "isolation", 2),
    s(C.absFlexion, "core", 2),
    s(C.chestAccessory, "compound", 2),
    s(C.adductors, "isolation", 3),
    s(C.traps, "isolation", 3),
  ],
};

const UPPER_A: DayTemplate = {
  key: "upper-a",
  title: "Upper A — Strength",
  focus: "Chest, back, shoulders and arms with heavier compounds",
  region: "upper",
  slots: [
    s(C.flatPress, "main", 1),
    s(C.heavyRow, "compound", 1),
    s(C.verticalPull, "compound", 1),
    s(C.overheadPress, "compound", 2),
    s(C.lateral, "isolation", 1),
    s(C.curlBar, "isolation", 2),
    s(C.pushdown, "isolation", 2),
    s(C.upperChestFly, "isolation", 3),
    s(C.forearms, "isolation", 3),
  ],
};

const UPPER_B: DayTemplate = {
  key: "upper-b",
  title: "Upper B — Hypertrophy",
  focus: "Upper chest, lats, delts and arms in moderate rep ranges",
  region: "upper",
  slots: [
    s(C.inclinePress, "main", 1),
    s(C.verticalPullBarFirst, "compound", 1),
    s(C.dbRow, "compound", 1),
    s(C.lateralCable, "isolation", 1),
    s(C.rearDelt, "isolation", 1),
    s(C.hammer, "isolation", 2),
    s(C.overheadTriceps, "isolation", 2),
    s(C.chestAccessory, "compound", 3),
    s(C.traps, "isolation", 3),
  ],
};

const LOWER_A: DayTemplate = {
  key: "lower-a",
  title: "Lower A — Squat Focus",
  focus: "Quads, hamstrings, calves and abs",
  region: "lower",
  slots: [
    s(C.power, "conditioning", 2, { goals: ["performance"] }),
    s(C.squat, "main", 1),
    s(C.hingeRdl, "compound", 1),
    s(C.legExtension, "isolation", 2),
    s(C.legCurl, "isolation", 2),
    s(C.calves, "isolation", 1),
    s(C.absFlexion, "core", 2),
    s(C.adductors, "isolation", 3),
  ],
};

const LOWER_B: DayTemplate = {
  key: "lower-b",
  title: "Lower B — Hinge Focus",
  focus: "Glutes, hamstrings, single-leg work, hips and obliques",
  region: "lower",
  slots: [
    s(C.hipThrust, "main", 1, { goalCandidates: DEADLIFT_FOR_PERFORMANCE }),
    s(C.squatMachineFirst, "compound", 1),
    s(C.legCurl, "isolation", 1),
    s(C.lunge, "compound", 2),
    s(C.calves, "isolation", 2),
    s(C.abductors, "isolation", 2),
    s(C.obliques, "core", 2),
    s(C.finisher, "conditioning", 3, { goals: ["fat_loss", "recomposition", "performance"] }),
  ],
};

// 5-day template follows the specification's body-part template.
const CHEST_DELTS_TRICEPS: DayTemplate = {
  key: "chest-delts-triceps",
  title: "Chest, Side Delts & Triceps",
  focus: "Flat and incline pressing, lateral raises, triceps",
  region: "upper",
  slots: [
    s(C.flatPress, "main", 1),
    s(C.inclinePress, "compound", 1),
    s(C.lateral, "isolation", 1),
    s(C.pushdown, "isolation", 1),
    s(C.upperChestFly, "isolation", 3),
    s(C.overheadTriceps, "isolation", 2),
    s(C.lateralCable, "isolation", 3),
  ],
};

const BACK_REARDELTS_BICEPS: DayTemplate = {
  key: "back-reardelts-biceps",
  title: "Back, Rear Delts & Biceps",
  focus: "Lats, back thickness, rear delts, traps and biceps",
  region: "upper",
  slots: [
    s(C.verticalPull, "main", 1),
    s(C.heavyRow, "compound", 1),
    s(C.rearDelt, "isolation", 1),
    s(C.curlBar, "isolation", 1),
    s(C.dbRow, "compound", 2),
    s(C.traps, "isolation", 2),
    s(C.hammer, "isolation", 3),
  ],
};

const LEGS_ABS: DayTemplate = {
  key: "legs-abs",
  title: "Legs & Abs",
  focus: "Squat pattern, hamstrings, calves and abs",
  region: "lower",
  slots: [
    s(C.power, "conditioning", 2, { goals: ["performance"] }),
    s(C.squat, "main", 1),
    s(C.hingeRdl, "compound", 1),
    s(C.legExtension, "isolation", 2),
    s(C.legCurl, "isolation", 2),
    s(C.calves, "isolation", 1),
    s(C.absFlexion, "core", 1),
    s(C.absStability, "core", 3),
  ],
};

const UPPER_HYPERTROPHY: DayTemplate = {
  key: "upper-hypertrophy",
  title: "Upper Body Hypertrophy",
  focus: "Overhead and incline pressing, rows, delts and arms",
  region: "upper",
  slots: [
    s(C.overheadPress, "main", 1),
    s(C.cableRow, "compound", 1),
    s(C.flatPressDbFirst, "compound", 2),
    s(C.verticalPullBarFirst, "compound", 2),
    s(C.lateralCable, "isolation", 1),
    s(C.rearDeltFly, "isolation", 2),
    s(C.curl, "isolation", 2),
    s(C.overheadTriceps, "isolation", 3),
  ],
};

const LOWER_CORE_CONDITIONING: DayTemplate = {
  key: "lower-core-conditioning",
  title: "Lower Body, Core & Conditioning",
  focus: "Hinge, single-leg work, hips, trunk and a conditioning finisher",
  region: "lower",
  slots: [
    s(C.hipThrust, "main", 1, { goalCandidates: DEADLIFT_FOR_PERFORMANCE }),
    s(C.lunge, "compound", 1),
    s(C.legCurl, "isolation", 1),
    s(C.abductors, "isolation", 2),
    s(C.adductors, "isolation", 2),
    s(C.obliques, "core", 2),
    s(C.carry, "carry", 3),
    s(C.finisher, "conditioning", 2),
  ],
};

const PUSH_A: DayTemplate = {
  key: "push-a",
  title: "Push A",
  focus: "Chest, shoulders and triceps — heavier pressing",
  region: "upper",
  slots: [
    s(C.flatPress, "main", 1),
    s(C.overheadPress, "compound", 1),
    s(C.inclinePress, "compound", 2),
    s(C.lateral, "isolation", 1),
    s(C.pushdown, "isolation", 1),
    s(C.overheadTriceps, "isolation", 3),
  ],
};

const PUSH_B: DayTemplate = {
  key: "push-b",
  title: "Push B",
  focus: "Upper chest, side delts and triceps — moderate reps",
  region: "upper",
  slots: [
    s(C.inclineBarFirst, "main", 1),
    s(C.flatPressDbFirst, "compound", 1),
    s(C.lateralCable, "isolation", 1),
    s(C.overheadTriceps, "isolation", 1),
    s(C.upperChestFly, "isolation", 3),
    s(C.lateral, "isolation", 3),
  ],
};

const PULL_A: DayTemplate = {
  key: "pull-a",
  title: "Pull A",
  focus: "Back thickness, lats, rear delts and biceps",
  region: "upper",
  slots: [
    s(C.heavyRow, "main", 1),
    s(C.verticalPull, "compound", 1),
    s(C.rearDelt, "isolation", 1),
    s(C.curlBar, "isolation", 1),
    s(C.traps, "isolation", 2),
    s(C.forearms, "isolation", 3),
  ],
};

const PULL_B: DayTemplate = {
  key: "pull-b",
  title: "Pull B",
  focus: "Lat width, single-arm rows, rear delts and arms",
  region: "upper",
  slots: [
    s(C.verticalPullBarFirst, "main", 1),
    s(C.dbRow, "compound", 1),
    s(C.rearDeltFly, "isolation", 1),
    s(C.hammer, "isolation", 1),
    s(C.cableRow, "compound", 3),
    s(C.forearms, "isolation", 3),
  ],
};

const LEGS_A: DayTemplate = { ...LOWER_A, key: "legs-a", title: "Legs A — Squat Focus" };
const LEGS_B: DayTemplate = { ...LOWER_B, key: "legs-b", title: "Legs B — Hinge Focus" };

interface Split {
  splitName: string;
  templates: DayTemplate[];
  rationale: string;
}

function chooseSplit(trainingDayCount: number): Split {
  switch (trainingDayCount) {
    case 1:
      return {
        splitName: "Full Body",
        templates: [FULL_A],
        rationale:
          "With one training day, a single full-body session trains the biggest movement patterns; adding a second day is the most effective upgrade when your schedule allows.",
      };
    case 2:
      return {
        splitName: "Full Body A/B",
        templates: [FULL_A, FULL_B],
        rationale:
          "With two training days, alternating full-body A and B sessions trains every major muscle twice a week, which beats a body-part split at this frequency.",
      };
    case 3:
      return {
        splitName: "Full Body A/B/C",
        templates: [FULL_A, FULL_B, FULL_C],
        rationale:
          "With three training days, three different full-body sessions hit each muscle two to three times a week with enough exercise variety to cover every area.",
      };
    case 4:
      return {
        splitName: "Upper / Lower",
        templates: [UPPER_A, LOWER_A, UPPER_B, LOWER_B],
        rationale:
          "With four training days, an upper/lower split trains every muscle twice a week and gives each half of the body time to recover between sessions.",
      };
    case 5:
      return {
        splitName: "Body-Part Focus",
        templates: [
          CHEST_DELTS_TRICEPS,
          BACK_REARDELTS_BICEPS,
          LEGS_ABS,
          UPPER_HYPERTROPHY,
          LOWER_CORE_CONDITIONING,
        ],
        rationale:
          "With five training days, the plan follows a chest/side-delts/triceps, back/rear-delts/biceps, legs/abs, upper hypertrophy and lower/core/conditioning rotation, so every muscle is still trained twice a week while shoulders, arms and trunk get dedicated attention.",
      };
    default:
      return {
        splitName: "Push / Pull / Legs ×2",
        templates: [PUSH_A, PULL_A, LEGS_A, PUSH_B, PULL_B, LEGS_B],
        rationale:
          "With six training days, push/pull/legs run twice through the week keeps each session short and focused while every muscle is trained twice.",
      };
  }
}

// ---------------------------------------------------------------------------
// Prescription
// ---------------------------------------------------------------------------

const HOLD_IDS = new Set(["plank", "side-plank", "copenhagen-plank", "dead-hang"]);
const TIMED_CONDITIONING_IDS = new Set(["zone2-bike", "brisk-walk"]);
const SMALL_ISOLATION_MUSCLES: MuscleGroup[] = [
  "side_delts",
  "rear_delts",
  "biceps",
  "forearms",
  "calves",
  "abductors",
  "adductors",
  "traps",
];

function roleFor(slot: Slot, exercise: Exercise): Role {
  if (exercise.pattern === "carry") return "carry";
  if (exercise.kind === "conditioning") return "conditioning";
  if (exercise.kind === "core") return "core";
  if (exercise.kind === "isolation") return "isolation";
  if (exercise.kind === "mobility") return "core";
  return slot.role === "main" ? "main" : "compound";
}

function setsFor(role: Role, experience: Experience, goal: Goal, exercise: Exercise): number {
  if (TIMED_CONDITIONING_IDS.has(exercise.id)) return 1;
  switch (role) {
    case "main":
      if (experience === "advanced") return 4;
      if (experience === "intermediate" && goal === "performance") return 4;
      return 3;
    case "compound":
      return 3;
    case "isolation":
      return experience === "beginner" ? 2 : 3;
    case "core":
      return experience === "beginner" ? 2 : 3;
    case "carry":
      return experience === "beginner" ? 2 : 3;
    case "conditioning":
      return 3;
  }
}

function repsFor(role: Role, goal: Goal, exercise: Exercise): [number, number] {
  if (HOLD_IDS.has(exercise.id)) return [20, 45];
  switch (role) {
    case "main":
      return goal === "performance" ? [4, 6] : goal === "fat_loss" ? [5, 8] : [6, 10];
    case "compound":
      return goal === "performance" ? [6, 8] : goal === "fat_loss" ? [6, 10] : [8, 12];
    case "isolation":
      return goal === "performance" ? [8, 12] : [10, 15];
    case "core":
      return [8, 15];
    case "carry":
      return [20, 40];
    case "conditioning":
      if (exercise.id === "box-jump") return [3, 5];
      if (TIMED_CONDITIONING_IDS.has(exercise.id)) return [10, 15];
      return [12, 15];
  }
}

function rirFor(role: Role, experience: Experience): number {
  if (role === "core" || role === "carry") return 2;
  if (role === "conditioning") return 3;
  if (experience === "beginner") return role === "isolation" ? 2 : 3;
  if (experience === "intermediate") return role === "isolation" ? 1 : 2;
  return role === "main" ? 2 : 1;
}

function restFor(role: Role, goal: Goal, exercise: Exercise): number {
  switch (role) {
    case "main":
      return goal === "performance" ? 180 : 150;
    case "compound":
      return 120;
    case "isolation":
      return exercise.primaryMuscles.some((m) => SMALL_ISOLATION_MUSCLES.includes(m)) ? 60 : 75;
    case "core":
      return 60;
    case "carry":
      return 90;
    case "conditioning":
      return exercise.id === "box-jump" ? 90 : 60;
  }
}

function noteFor(
  role: Role,
  exercise: Exercise,
  experience: Experience,
  swappedFrom?: Exercise,
): string | undefined {
  const notes: string[] = [];
  if (HOLD_IDS.has(exercise.id)) notes.push("Reps are seconds held per set (per side where relevant).");
  if (role === "carry") notes.push("Reps are metres walked per set.");
  if (exercise.id === "box-jump") notes.push("Crisp, explosive reps — stop the set before jumps slow down.");
  if (TIMED_CONDITIONING_IDS.has(exercise.id))
    notes.push("Reps are minutes at a conversational (zone 2) pace.");
  if (exercise.id === "kettlebell-swing" && role === "conditioning")
    notes.push("Smooth, powerful reps; rest as needed.");
  if (role === "isolation" && experience === "advanced")
    notes.push("Last set may go to 0 RIR if form stays clean.");
  if (swappedFrom) notes.push(`Chosen instead of ${swappedFrom.name} to respect your movement preferences.`);
  return notes.length ? notes.join(" ") : undefined;
}

export function estimateExerciseMinutes(pe: PlannedExercise): number {
  if (TIMED_CONDITIONING_IDS.has(pe.exerciseId)) return pe.sets * pe.repMax;
  return (pe.sets * (WORK_SECONDS_PER_SET + pe.restSeconds)) / 60;
}

function estimateTrainingMinutes(exercises: PlannedExercise[]): number {
  return WARMUP_MINUTES + exercises.reduce((sum, pe) => sum + estimateExerciseMinutes(pe), 0);
}

// ---------------------------------------------------------------------------
// Slot resolution
// ---------------------------------------------------------------------------

interface Ctx {
  experience: Experience;
  goal: Goal;
  equipment: PlanInput["equipment"];
  limitations: Limitation[];
}

interface Resolved {
  exercise: Exercise;
  swappedFrom?: Exercise;
}

function resolveSlot(slot: Slot, ctx: Ctx, used: Set<string>): Resolved | null {
  const candidates = slot.goalCandidates?.[ctx.goal] ?? slot.candidates;
  const opts = { equipment: ctx.equipment, limitations: ctx.limitations };
  let blockedByLimitation: Exercise | undefined;
  for (const id of candidates) {
    const e = EXERCISE_MAP[id];
    if (!e || used.has(id)) continue;
    if (isExerciseAllowed(e, opts)) {
      return { exercise: e, swappedFrom: blockedByLimitation };
    }
    // Remember the first candidate the user had equipment for but avoided.
    if (!blockedByLimitation && e.avoidWith.some((t) => ctx.limitations.includes(t))) {
      const hasGear = e.equipment.every((item) => item === "bodyweight" || ctx.equipment.includes(item));
      if (hasGear) blockedByLimitation = e;
    }
  }
  for (const id of candidates) {
    for (const sub of substitutesFor(id, { ...opts, limit: 25 })) {
      if (!used.has(sub.id)) return { exercise: sub, swappedFrom: blockedByLimitation };
    }
  }
  return null;
}

interface Entry {
  slot: Slot;
  role: Role;
  exercise: Exercise;
  planned: PlannedExercise;
}

function buildEntries(template: DayTemplate, ctx: Ctx): Entry[] {
  const used = new Set<string>();
  const entries: Entry[] = [];
  for (const slot of template.slots) {
    if (slot.goals && !slot.goals.includes(ctx.goal)) continue;
    const resolved = resolveSlot(slot, ctx, used);
    if (!resolved) continue;
    const { exercise, swappedFrom } = resolved;
    used.add(exercise.id);
    const role = roleFor(slot, exercise);
    const [repMin, repMax] = repsFor(role, ctx.goal, exercise);
    const planned: PlannedExercise = {
      exerciseId: exercise.id,
      sets: setsFor(role, ctx.experience, ctx.goal, exercise),
      repMin,
      repMax,
      targetRir: rirFor(role, ctx.experience),
      restSeconds: restFor(role, ctx.goal, exercise),
    };
    const note = noteFor(role, exercise, ctx.experience, swappedFrom);
    if (note) planned.note = note;
    entries.push({ slot, role, exercise, planned });
  }
  return orderEntries(entries);
}

/** Power first, then main lift, compounds, isolations, core/carries, conditioning finishers. */
function orderEntries(entries: Entry[]): Entry[] {
  const rank = (e: Entry): number => {
    if (e.exercise.id === "box-jump") return 0;
    switch (e.role) {
      case "main":
        return 1;
      case "compound":
        return 2;
      case "isolation":
        return 3;
      case "core":
      case "carry":
        return 4;
      case "conditioning":
        return 5;
    }
  };
  return entries
    .map((e, i) => ({ e, i }))
    .sort((a, b) => rank(a.e) - rank(b.e) || a.i - b.i)
    .map(({ e }) => e);
}

// ---------------------------------------------------------------------------
// Session-length fitting
// ---------------------------------------------------------------------------

/**
 * Trim one day (in place) until it fits the session length. When an exercise
 * has to go, the one whose muscles get the most work elsewhere in the week is
 * removed first, so weekly coverage stays as balanced as possible.
 */
function fitDay(days: Entry[][], dayIndex: number, sessionMinutes: number): void {
  const minutes = () => estimateTrainingMinutes(days[dayIndex].map((e) => e.planned));
  const lossOf = (e: Entry): number => {
    const v = weeklyVolume(days);
    const muscles = e.exercise.primaryMuscles;
    if (!countsAsVolume(e.exercise) || muscles.length === 0) return 0;
    return Math.max(...muscles.map((m) => e.planned.sets / Math.max(v[m] ?? 0, e.planned.sets)));
  };
  const removeBest = (pred: (e: Entry) => boolean): boolean => {
    const list = days[dayIndex];
    let best = -1;
    let bestLoss = Infinity;
    for (let i = list.length - 1; i >= 0; i--) {
      if (!pred(list[i])) continue;
      const loss = lossOf(list[i]);
      if (loss < bestLoss - 1e-9) {
        best = i;
        bestLoss = loss;
      }
    }
    if (best < 0) return false;
    days[dayIndex] = list.filter((_, j) => j !== best);
    return true;
  };
  const reduceLast = (pred: (e: Entry) => boolean, floor: number): boolean => {
    const list = days[dayIndex];
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      if (pred(e) && e.planned.sets > floor) {
        e.planned.sets -= 1;
        return true;
      }
    }
    return false;
  };
  const notMain = (e: Entry) => e.role !== "main";
  const isAccessory = (e: Entry) =>
    e.role === "isolation" || e.role === "core" || e.role === "carry" || e.role === "conditioning";
  const canDrop = () => days[dayIndex].length > MIN_EXERCISES_PER_SESSION;

  let guard = 200;
  while (minutes() > sessionMinutes && guard-- > 0) {
    if (removeBest((e) => e.slot.priority === 3 && notMain(e))) continue;
    if (reduceLast(isAccessory, 2)) continue;
    if (canDrop() && removeBest((e) => e.slot.priority === 2 && notMain(e))) continue;
    if (reduceLast((e) => e.role === "compound", 2)) continue;
    if (reduceLast((e) => e.role === "main", 3)) continue;
    if (canDrop() && removeBest(notMain)) continue;
    if (reduceLast(() => true, 2)) continue;
    break;
  }
}

// ---------------------------------------------------------------------------
// Weekly volume balancing
// ---------------------------------------------------------------------------

function weeklyVolume(days: Entry[][]): MuscleVolume {
  const v: MuscleVolume = {};
  for (const day of days) for (const e of day) addExerciseVolume(v, e.exercise, e.planned.sets);
  return v;
}

function weeklyCap(experience: Experience): number {
  return Math.min(MAX_WEEKLY_SETS, VOLUME_LANDMARKS[experience].max);
}

function capVolume(days: Entry[][], experience: Experience): void {
  const cap = weeklyCap(experience);
  const roleRank: Record<Role, number> = {
    isolation: 0,
    core: 1,
    carry: 2,
    compound: 3,
    conditioning: 4,
    main: 5,
  };
  for (let guard = 0; guard < 300; guard++) {
    const v = weeklyVolume(days);
    const over = (Object.keys(v) as MuscleGroup[])
      .filter((m) => (v[m] ?? 0) > cap)
      .sort((a, b) => (v[b] ?? 0) - (v[a] ?? 0))[0];
    if (!over) return;
    const contributors: { e: Entry; day: number; idx: number; primary: boolean }[] = [];
    days.forEach((day, d) =>
      day.forEach((e, idx) => {
        const primary = e.exercise.primaryMuscles.includes(over);
        if (primary || e.exercise.secondaryMuscles.includes(over))
          contributors.push({ e, day: d, idx, primary });
      }),
    );
    const pick = (floor: number) =>
      contributors
        .filter((c) => c.e.planned.sets > floor)
        .sort(
          (a, b) =>
            Number(b.primary) - Number(a.primary) ||
            roleRank[a.e.role] - roleRank[b.e.role] ||
            b.day - a.day ||
            b.idx - a.idx,
        )[0];
    const chosen = pick(2) ?? pick(1);
    if (!chosen) return;
    chosen.e.planned.sets -= 1;
  }
}

/** Add a set to an isolation for clearly under-trained major muscles when the session has room. */
function topUpVolume(days: Entry[][], experience: Experience, sessionMinutes: number): void {
  const { min } = VOLUME_LANDMARKS[experience];
  const cap = weeklyCap(experience);
  for (let guard = 0; guard < 40; guard++) {
    const v = weeklyVolume(days);
    const low = MAJOR_MUSCLES.filter(
      (m) => !SMALL_MUSCLES.includes(m) && (v[m] ?? 0) > 0 && (v[m] ?? 0) < min,
    );
    let changed = false;
    for (const m of low) {
      for (let d = 0; d < days.length && !changed; d++) {
        const entry = days[d].find(
          (e) =>
            (e.role === "isolation" || e.role === "core") &&
            e.exercise.primaryMuscles[0] === m &&
            e.planned.sets < 4,
        );
        if (!entry) continue;
        const before = estimateTrainingMinutes(days[d].map((e) => e.planned));
        const added = (WORK_SECONDS_PER_SET + entry.planned.restSeconds) / 60;
        if (before + added > sessionMinutes) continue;
        const after = weeklyVolume(days);
        addExerciseVolume(after, entry.exercise, 1);
        const breaksCap = [...entry.exercise.primaryMuscles, ...entry.exercise.secondaryMuscles].some(
          (mm) => (after[mm] ?? 0) > cap,
        );
        if (breaksCap) continue;
        entry.planned.sets += 1;
        changed = true;
      }
      if (changed) break;
    }
    if (!changed) return;
  }
}

// ---------------------------------------------------------------------------
// Week layout
// ---------------------------------------------------------------------------

const WEEKDAY_SLUGS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const WEEK_ORDER: Weekday[] = [1, 2, 3, 4, 5, 6, 0];
const MOBILITY_ROTATION = [
  "thoracic-rotation",
  "hip-90-90",
  "ankle-rock",
  "hip-flexor-stretch",
  "doorway-pec-stretch",
  "hamstring-floss",
];

function normalizeDays(days: Weekday[]): Weekday[] {
  const valid = new Set(days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6));
  return WEEK_ORDER.filter((d) => valid.has(d));
}

function warmupFor(region: Region, first: Exercise | undefined, limitations: Limitation[]): string[] {
  const squatWord = limitations.includes("avoid_deep_knee_flexion")
    ? "box squats to a comfortable height"
    : "bodyweight squats";
  const mobility: Record<Region, string> = {
    upper: "1–2 minutes of arm circles, band pull-aparts or scapular push-ups, and thoracic rotations",
    lower: `1–2 minutes of leg swings, ${squatWord} and ankle rocks`,
    full: `1–2 minutes of ${squatWord}, hip hinges and arm circles`,
  };
  const out = [
    "5 minutes of easy cardio (bike, rower or brisk walk) to raise your body temperature",
    mobility[region],
  ];
  if (first) {
    out.push(
      first.bodyweight
        ? `Ramp-up for ${first.name}: 1–2 easy sets of an easier variation before your working sets`
        : `Ramp-up sets for ${first.name}: about 50% × 8, 70% × 5 and 85% × 2–3 of your working weight`,
    );
  }
  out.push("One lighter feeler set before each later compound lift");
  return out;
}

function recoveryDay(weekday: Weekday, ctx: Ctx, sessionMinutes: number): PlanDay {
  const start = weekday % MOBILITY_ROTATION.length;
  const drillIds = [0, 1, 2, 3].map((i) => MOBILITY_ROTATION[(start + i) % MOBILITY_ROTATION.length]);
  const exercises: PlannedExercise[] = drillIds.map((id) => ({
    exerciseId: id,
    sets: 2,
    repMin: 6,
    repMax: 10,
    targetRir: 4,
    restSeconds: 30,
    note: "Slow, comfortable range — 6–10 reps (or breaths) per side. Mobility, not a workout.",
  }));
  const mobilityMinutes = exercises.reduce((sum, pe) => sum + estimateExerciseMinutes(pe), 0);
  const cardio = ["zone2-bike", "brisk-walk"]
    .map((id) => EXERCISE_MAP[id])
    .find((e) => e && isExerciseAllowed(e, { equipment: ctx.equipment, limitations: ctx.limitations }));
  const maxCardio = Math.floor(Math.min(30, sessionMinutes - mobilityMinutes));
  if (cardio && maxCardio >= 10) {
    exercises.push({
      exerciseId: cardio.id,
      sets: 1,
      repMin: Math.min(20, maxCardio),
      repMax: maxCardio,
      targetRir: 4,
      restSeconds: 0,
      note: `Optional: ${Math.min(20, maxCardio)}–${maxCardio} minutes at a conversational (zone 2) pace. Reps are minutes.`,
    });
  }
  const total = exercises.reduce((sum, pe) => sum + estimateExerciseMinutes(pe), 0);
  return {
    key: `recovery-${WEEKDAY_SLUGS[weekday]}`,
    weekday,
    kind: "active_recovery",
    title: "Active Recovery & Mobility",
    focus: "Easy movement to help you recover: mobility drills and optional zone 2 cardio",
    warmup: ["Start with 3–5 minutes of easy walking or cycling"],
    exercises,
    estimatedMinutes: Math.round(total),
  };
}

function restDay(weekday: Weekday): PlanDay {
  return {
    key: `rest-${WEEKDAY_SLUGS[weekday]}`,
    weekday,
    kind: "rest",
    title: "Rest",
    focus: "Full rest — sleep well, eat well, a relaxed walk is fine",
    warmup: [],
    exercises: [],
    estimatedMinutes: 0,
  };
}

/**
 * Decide which off days are active recovery.
 * - A day sitting between two training days (circular week) is active recovery.
 * - With 4+ training days, every off day is active recovery except one full
 *   rest day (kept whenever there are at least two off days).
 */
function offDayKinds(training: Set<Weekday>): Map<Weekday, "active_recovery" | "rest"> {
  const off = WEEK_ORDER.filter((d) => !training.has(d));
  const result = new Map<Weekday, "active_recovery" | "rest">();
  const between = (d: Weekday) =>
    training.has(((d + 6) % 7) as Weekday) && training.has(((d + 1) % 7) as Weekday);
  if (training.size >= 4) {
    let restPick: Weekday | undefined;
    if (off.length >= 2) {
      const notBetween = off.filter((d) => !between(d));
      const pool = notBetween.length ? notBetween : off;
      restPick = pool.includes(0) ? 0 : pool[pool.length - 1];
    }
    for (const d of off) result.set(d, d === restPick ? "rest" : "active_recovery");
  } else {
    for (const d of off) result.set(d, training.size > 0 && between(d) ? "active_recovery" : "rest");
  }
  return result;
}

// ---------------------------------------------------------------------------
// Rationale
// ---------------------------------------------------------------------------

const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  chest: "chest",
  upper_chest: "upper chest",
  front_delts: "front delts",
  side_delts: "side delts",
  rear_delts: "rear delts",
  lats: "lats",
  upper_back: "upper back",
  traps: "traps",
  biceps: "biceps",
  triceps: "triceps",
  forearms: "forearms",
  abs: "abs",
  obliques: "obliques",
  lower_back: "lower back",
  quads: "quads",
  hamstrings: "hamstrings",
  glutes: "glutes",
  calves: "calves",
  abductors: "hip abductors",
  adductors: "hip adductors",
};

function goalSentence(goal: Goal): string {
  switch (goal) {
    case "performance":
      return "Main lifts sit in the 4–6 rep range with longer rests to build strength, while accessories use moderate reps to keep your physique balanced.";
    case "muscle_gain":
      return "Compounds sit around 6–12 reps and isolation work around 10–15, the ranges where most productive muscle-building training happens.";
    case "fat_loss":
      return "Strength work stays heavy (5–8 reps on main lifts) so you keep muscle while in a calorie deficit — fat loss comes mainly from nutrition, not from high-rep 'toning'.";
    case "recomposition":
      return "Moderate rep ranges with steady progression let you build muscle while nutrition handles fat loss, so the training looks a lot like a muscle-building plan.";
  }
}

function effortSentence(experience: Experience): string {
  const rir =
    experience === "beginner"
      ? "about 2–3 reps in reserve"
      : experience === "intermediate"
        ? "about 1–2 reps in reserve"
        : "0–2 reps in reserve (closer to failure on isolations)";
  return `End working sets with ${rir} and use double progression: add reps across the range, then add load once every set reaches the top with clean technique.`;
}

function buildRationale(
  split: Split,
  input: { experience: Experience; goal: Goal; limitations: Limitation[] },
  sessionMinutes: number,
  volume: MuscleVolume,
  anySwaps: boolean,
): string[] {
  const { min, max } = VOLUME_LANDMARKS[input.experience];
  const out = [
    split.rationale,
    `Weekly volume aims for roughly ${min}–${max} hard sets per major muscle — a sensible range for ${input.experience === "intermediate" || input.experience === "advanced" ? "an" : "a"} ${input.experience} lifter — and each session is built to fit about ${sessionMinutes} minutes including the warm-up.`,
    goalSentence(input.goal),
    effortSentence(input.experience),
  ];
  const gaps = MAJOR_MUSCLES.filter((m) => !(volume[m] && volume[m]! > 0));
  const extras: string[] = [];
  if (input.limitations.length > 0) {
    extras.push(
      anySwaps
        ? "Exercises that clash with the movements you asked to avoid were swapped for friendlier alternatives"
        : "Every exercise was checked against the movements you asked to avoid",
    );
  }
  const belowRange = MAJOR_MUSCLES.filter(
    (m) => !SMALL_MUSCLES.includes(m) && (volume[m] ?? 0) > 0 && (volume[m] ?? 0) < min,
  );
  if (belowRange.length >= 3) {
    extras.push(
      `with this schedule several muscles land a little below that range, so longer sessions or an extra training day would be the easiest way to add volume`,
    );
  }
  if (gaps.length > 0) {
    extras.push(
      `your current equipment leaves ${gaps.map((m) => MUSCLE_LABEL[m]).join(", ")} without direct work, and a set of resistance bands or a pull-up bar would close that gap`,
    );
  }
  if (extras.length) {
    const joined = extras.join("; ");
    out.push(joined.charAt(0).toUpperCase() + joined.slice(1) + ".");
  }
  return out.slice(0, 5);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function generatePlan(input: PlanInput, now: Date = new Date()): TrainingPlan {
  let trainingDays = normalizeDays(input.trainingDays ?? []);
  if (trainingDays.length === 0) trainingDays = [1, 3, 5];

  const rawMinutes = Number(input.sessionMinutes);
  const sessionMinutes =
    Number.isFinite(rawMinutes) && rawMinutes > 0
      ? Math.min(MAX_SESSION_MINUTES, Math.max(MIN_SESSION_MINUTES, Math.round(rawMinutes)))
      : DEFAULT_SESSION_MINUTES;

  const ctx: Ctx = {
    experience: input.experience,
    goal: input.goal,
    equipment: [...(input.equipment ?? [])],
    limitations: [...(input.limitations ?? [])],
  };

  const split = chooseSplit(Math.min(trainingDays.length, 6));
  // With 7 selected days, the last day of the week becomes active recovery.
  const liftingDays = trainingDays.slice(0, split.templates.length);

  const dayEntries = split.templates.map((t) => buildEntries(t, ctx));
  dayEntries.forEach((_, i) => fitDay(dayEntries, i, sessionMinutes));
  capVolume(dayEntries, ctx.experience);
  topUpVolume(dayEntries, ctx.experience, sessionMinutes);

  const anySwaps = dayEntries.some((d) => d.some((e) => e.planned.note?.includes("Chosen instead of")));

  const trainingByWeekday = new Map<Weekday, PlanDay>();
  liftingDays.forEach((weekday, i) => {
    const template = split.templates[i];
    const entries = dayEntries[i];
    const exercises = entries.map((e) => ({ ...e.planned }));
    trainingByWeekday.set(weekday, {
      key: template.key,
      weekday,
      kind: "training",
      title: template.title,
      focus: template.focus,
      warmup: warmupFor(template.region, entries[0]?.exercise, ctx.limitations),
      exercises,
      estimatedMinutes: Math.round(estimateTrainingMinutes(exercises)),
    });
  });

  const offKinds = offDayKinds(new Set(liftingDays));
  const days: PlanDay[] = WEEK_ORDER.map((weekday) => {
    const training = trainingByWeekday.get(weekday);
    if (training) return training;
    return offKinds.get(weekday) === "active_recovery"
      ? recoveryDay(weekday, ctx, sessionMinutes)
      : restDay(weekday);
  });

  const weeklyVolumeResult = volumeFromPlan({ days });
  const goalLabel: Record<Goal, string> = {
    fat_loss: "Fat Loss",
    muscle_gain: "Muscle Gain",
    recomposition: "Recomposition",
    performance: "Performance",
  };

  return {
    version: 1,
    name: `${liftingDays.length}-Day ${split.splitName} — ${goalLabel[ctx.goal]}`,
    splitName: split.splitName,
    rationale: buildRationale(split, ctx, sessionMinutes, weeklyVolumeResult, anySwaps),
    days,
    weeklyVolume: weeklyVolumeResult,
    generatedAt: now.toISOString(),
  };
}
