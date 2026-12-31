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
 *   5. cap weekly volume per muscle and per pooled muscle group, add a
 *      conditioning finisher for general fitness, bring groups below the
 *      weekly range up into it (extra sets where there is time, or sets moved
 *      from muscles with surplus), give the user's priority muscles a little
 *      extra volume on top, then write a short plain-language rationale.
 *
 * fitPlanToSessionLength reuses steps 4 and 5 to re-fit a saved plan to a new
 * session length without regenerating it.
 *
 * All numbers here are coaching heuristics, not medical prescriptions.
 */
import { MUSCLE_GROUPS } from "@/lib/types";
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
import { EXERCISES, EXERCISE_MAP } from "./exercises";
import { STRETCH_HOLD, measureOf } from "./measures";
import { isExerciseAllowed, substitutesFor } from "./substitutions";
import {
  MAJOR_MUSCLES,
  MAX_WEEKLY_SETS,
  TARGET_GROUPS,
  TARGET_GROUP_KEYS,
  VOLUME_LANDMARKS,
  addExerciseGroupVolume,
  addExerciseVolume,
  countsAsVolume,
  emptyGroupVolume,
  groupCredit,
  groupVolumeFromPlan,
  volumeFromPlan,
  volumeTargetFor,
  type GroupVolume,
  type MuscleVolume,
  type TargetGroup,
} from "./volume";

export type PlanInput = Pick<
  Profile,
  "experience" | "goal" | "trainingDays" | "sessionMinutes" | "equipment" | "limitations"
> & {
  /** Muscles to emphasise (max 4). Optional for older callers; undefined means none. */
  priorityMuscles?: MuscleGroup[];
};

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
/** Extra weekly sets a priority muscle can receive. */
export const PRIORITY_EXTRA_SETS = 2;
/** At most this many priority muscles are honoured (matches the profile limit). */
export const MAX_PRIORITY_MUSCLES = 4;
/**
 * An extra set on an existing exercise for a priority muscle may run a session
 * this many minutes past the requested length (sessions are "about" N minutes).
 * Adding a whole new exercise must fit the requested length exactly.
 */
const PRIORITY_EXTRA_SET_TOLERANCE_MINUTES = 3;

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
  calves: ["standing-calf-raise", "seated-calf-raise", "single-leg-calf-raise"],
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

const DEADLIFT_FIRST = [
  "conventional-deadlift",
  "romanian-deadlift",
  "dumbbell-romanian-deadlift",
  "barbell-hip-thrust",
];

const DEADLIFT_FOR_PERFORMANCE: Partial<Record<Goal, string[]>> = {
  performance: DEADLIFT_FIRST,
  strength: DEADLIFT_FIRST,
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
    s(C.finisher, "conditioning", 3, {
      goals: ["fat_loss", "recomposition", "performance", "general_fitness"],
    }),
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
  if (measureOf(exercise) === "minutes") return 1;
  switch (role) {
    case "main":
      if (experience === "advanced") return 4;
      if (experience === "intermediate" && (goal === "performance" || goal === "strength")) return 4;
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
  if (measureOf(exercise) === "seconds") return exercise.kind === "mobility" ? [30, 30] : [20, 45];
  switch (role) {
    case "main":
      if (goal === "strength") return [3, 6];
      if (goal === "general_fitness") return [8, 12];
      return goal === "performance" ? [4, 6] : goal === "fat_loss" ? [5, 8] : [6, 10];
    case "compound":
      if (goal === "strength") return [5, 8];
      if (goal === "general_fitness") return [8, 12];
      return goal === "performance" ? [6, 8] : goal === "fat_loss" ? [6, 10] : [8, 12];
    case "isolation":
      return goal === "performance" || goal === "strength" ? [8, 12] : [10, 15];
    case "core":
      return [8, 15];
    case "carry":
      return [20, 40];
    case "conditioning":
      if (exercise.id === "box-jump") return [3, 5];
      if (measureOf(exercise) === "minutes") return [10, 15];
      return [12, 15];
  }
}

function rirFor(role: Role, experience: Experience, goal: Goal): number {
  if (role === "core" || role === "carry") return 2;
  if (role === "conditioning") return 3;
  // General fitness keeps every lifting set comfortably short of failure (RIR 2–3).
  if (goal === "general_fitness") return role === "isolation" ? 2 : 3;
  if (experience === "beginner") return role === "isolation" ? 2 : 3;
  if (experience === "intermediate") return role === "isolation" ? 1 : 2;
  return role === "main" ? 2 : 1;
}

function restFor(role: Role, goal: Goal, exercise: Exercise): number {
  switch (role) {
    case "main":
      if (goal === "strength") return 210;
      if (goal === "general_fitness") return 120;
      return goal === "performance" ? 180 : 150;
    case "compound":
      if (goal === "strength") return 150;
      if (goal === "general_fitness") return 90;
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
  if (exercise.id === "box-jump") notes.push("Crisp, explosive reps — stop the set before jumps slow down.");
  if (measureOf(exercise) === "minutes") notes.push("Keep a conversational (zone 2) pace.");
  if (exercise.id === "kettlebell-swing" && role === "conditioning")
    notes.push("Smooth, powerful reps; rest as needed.");
  if (role === "isolation" && experience === "advanced")
    notes.push("Last set may go to 0 RIR if form stays clean.");
  if (swappedFrom) notes.push(`Chosen instead of ${swappedFrom.name} to respect your movement preferences.`);
  return notes.length ? notes.join(" ") : undefined;
}

export function estimateExerciseMinutes(pe: PlannedExercise): number {
  if (measureOf(EXERCISE_MAP[pe.exerciseId]) === "minutes") return pe.sets * pe.repMax;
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
  priorityMuscles: MuscleGroup[];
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
    entries.push(makeEntry(slot, exercise, ctx, swappedFrom));
  }
  return orderEntries(entries);
}

function makeEntry(slot: Slot, exercise: Exercise, ctx: Ctx, swappedFrom?: Exercise): Entry {
  const role = roleFor(slot, exercise);
  const [repMin, repMax] = repsFor(role, ctx.goal, exercise);
  const planned: PlannedExercise = {
    exerciseId: exercise.id,
    sets: setsFor(role, ctx.experience, ctx.goal, exercise),
    repMin,
    repMax,
    targetRir: rirFor(role, ctx.experience, ctx.goal),
    restSeconds: restFor(role, ctx.goal, exercise),
  };
  const note = noteFor(role, exercise, ctx.experience, swappedFrom);
  if (note) planned.note = note;
  return { slot, role, exercise, planned };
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

/**
 * Lower sets until no single muscle passes the weekly cap and no pooled
 * target group passes the experience maximum.
 */
function capVolume(days: Entry[][], experience: Experience): void {
  const cap = weeklyCap(experience);
  const groupMax = VOLUME_LANDMARKS[experience].max;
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
    const gv = weeklyGroupVolume(days);
    const overMuscle = (Object.keys(v) as MuscleGroup[])
      .filter((m) => (v[m] ?? 0) > cap)
      .sort((a, b) => (v[b] ?? 0) - (v[a] ?? 0))[0];
    const overGroup = TARGET_GROUP_KEYS.filter((g) => gv[g] > groupMax).sort((a, b) => gv[b] - gv[a])[0];
    // 1 = primary contribution, 0.5 = secondary, 0 = none.
    let credit: ((e: Exercise) => number) | null = null;
    if (overMuscle) {
      credit = (e) =>
        !countsAsVolume(e)
          ? 0
          : e.primaryMuscles.includes(overMuscle)
            ? 1
            : e.secondaryMuscles.includes(overMuscle)
              ? 0.5
              : 0;
    } else if (overGroup) {
      credit = (e) => groupCredit(e, overGroup);
    }
    if (!credit) return;
    const { min } = VOLUME_LANDMARKS[experience];
    // A trim "harms" when it pushes another target group below its minimum
    // (for example cutting a squat set to fix glute volume costs quad volume).
    const harms = (e: Exercise) =>
      TARGET_GROUP_KEYS.some(
        (g) => g !== overGroup && groupCredit(e, g) > 0 && gv[g] - groupCredit(e, g) < min,
      );
    const contributors: { e: Entry; day: number; idx: number; primary: boolean; harmless: boolean }[] = [];
    days.forEach((day, d) =>
      day.forEach((e, idx) => {
        const c = credit(e.exercise);
        if (c > 0) contributors.push({ e, day: d, idx, primary: c === 1, harmless: !harms(e.exercise) });
      }),
    );
    const pick = (floor: number) =>
      contributors
        .filter((c) => c.e.planned.sets > floor)
        .sort(
          (a, b) =>
            Number(b.primary) - Number(a.primary) ||
            Number(b.harmless) - Number(a.harmless) ||
            roleRank[a.e.role] - roleRank[b.e.role] ||
            b.day - a.day ||
            b.idx - a.idx,
        )[0];
    const chosen = pick(2) ?? pick(1);
    if (!chosen) return;
    chosen.e.planned.sets -= 1;
  }
}

function weeklyGroupVolume(days: Entry[][]): GroupVolume {
  const v = emptyGroupVolume();
  for (const day of days) for (const e of day) addExerciseGroupVolume(v, e.exercise, e.planned.sets);
  return v;
}

/**
 * True when adding `sets` of `exercise` keeps every muscle it trains within
 * the weekly cap and every pooled group within the experience maximum.
 */
function fitsCap(days: Entry[][], exercise: Exercise, sets: number, experience: Experience): boolean {
  const cap = weeklyCap(experience);
  const after = weeklyVolume(days);
  addExerciseVolume(after, exercise, sets);
  if (![...exercise.primaryMuscles, ...exercise.secondaryMuscles].every((m) => (after[m] ?? 0) <= cap))
    return false;
  const groups = addExerciseGroupVolume(weeklyGroupVolume(days), exercise, sets);
  const groupMax = VOLUME_LANDMARKS[experience].max;
  return TARGET_GROUP_KEYS.every((g) => groupCredit(exercise, g) === 0 || groups[g] <= groupMax);
}

/** Minutes one more working set of this exercise adds to a session. */
const setMinutes = (pe: PlannedExercise): number =>
  measureOf(EXERCISE_MAP[pe.exerciseId]) === "minutes"
    ? pe.repMax
    : (WORK_SECONDS_PER_SET + pe.restSeconds) / 60;

/** Most sets the balancing pass gives one exercise in one session (isolations recover faster). */
const maxBalancedSets = (e: Entry): number => (e.role === "isolation" ? 5 : 4);
/** The balancing pass never grows a session past this many exercises. */
const MAX_EXERCISES_PER_SESSION = 10;

/** Exercises the balancing pass may add for a group, best first (the user's gear decides). */
const GROUP_CANDIDATES: Record<TargetGroup, readonly string[]> = {
  chest: [...C.chestAccessory, ...C.upperChestFly],
  back: [...C.cableRow, ...C.verticalPull],
  side_delts: C.lateral,
  biceps: C.curl,
  triceps: C.pushdown,
  quads: [...C.legExtension, "goblet-squat", "bodyweight-box-squat"],
  hamstrings: [...C.legCurl, "dumbbell-romanian-deadlift"],
  glutes: [...C.hipThrust, "glute-bridge"],
};

const LOWER_GROUPS: readonly TargetGroup[] = ["quads", "hamstrings", "glutes"];

/**
 * Can this entry give up one working set?
 * - "keep_minimums": only when every pooled group and every other muscle it
 *   trains stays at or above its minimum afterwards (pure surplus).
 * - "keep_in_range": anything at or above its minimum must stay there, but a
 *   muscle that is already short may lose a little more. Used only to make
 *   room for the user's own priority muscles.
 * Conditioning work, main lifts at 3 sets and other exercises at 2 never give.
 */
function canDonate(
  days: Entry[][],
  e: Entry,
  experience: Experience,
  rule: "keep_minimums" | "keep_in_range",
): boolean {
  if (!countsAsVolume(e.exercise) || e.role === "conditioning") return false;
  if (e.planned.sets <= (e.role === "main" ? 3 : 2)) return false;
  const { min } = VOLUME_LANDMARKS[experience];
  const stays = (now: number, c: number, floor: number) =>
    now - c >= floor - 1e-9 || (rule === "keep_in_range" && now < floor - 1e-9);
  const gv = weeklyGroupVolume(days);
  for (const g of TARGET_GROUP_KEYS) {
    const c = groupCredit(e.exercise, g);
    if (c > 0 && !stays(gv[g], c, min)) return false;
  }
  const v = weeklyVolume(days);
  const own = (m: MuscleGroup, c: number) =>
    POOLED_MUSCLES.has(m) || stays(v[m] ?? 0, c, volumeTargetFor(m, experience).min);
  return (
    e.exercise.primaryMuscles.every((m) => own(m, 1)) && e.exercise.secondaryMuscles.every((m) => own(m, 0.5))
  );
}

/** Muscles that belong to a pooled target group (checked at group level). */
const POOLED_MUSCLES = new Set<MuscleGroup>(TARGET_GROUP_KEYS.flatMap((g) => [...TARGET_GROUPS[g]]));

/**
 * Make `needed` minutes of room on day `d` by trimming single sets from
 * entries that `donorOk` accepts (never `keep`): isolation sets before
 * compound sets, then the exercise with the most sets. Rolls back and returns
 * false when it can't.
 */
function makeRoomOnDay(
  days: Entry[][],
  d: number,
  needed: number,
  sessionMinutes: number,
  donorOk: (e: Entry) => boolean,
  keep?: Entry,
): boolean {
  const day = days[d];
  const before = day.map((e) => e.planned.sets);
  const heavy = (e: Entry) => Number(e.role === "main" || e.role === "compound");
  while (sessionMinutes - dayMinutes(day) < needed - 1e-9) {
    const donor = day
      .filter((e) => e !== keep && donorOk(e))
      .sort((a, b) => heavy(a) - heavy(b) || b.planned.sets - a.planned.sets)[0];
    if (!donor) {
      day.forEach((e, i) => (e.planned.sets = before[i]));
      return false;
    }
    donor.planned.sets -= 1;
  }
  return true;
}

/**
 * Bring pooled groups that sit below the experience minimum up into range.
 *
 * Each step adds one set for the group furthest below its minimum: first on
 * an exercise that already trains it as a primary mover (isolations before
 * compounds), otherwise as a new exercise on a day whose region fits (upper
 * groups on upper or full-body days, legs on lower or full-body days). When
 * the session has no spare time, the set is paid for by trimming sets from
 * exercises on the same day whose every muscle stays at or above its own
 * minimum afterwards, so volume moves from surplus to deficit without
 * lengthening the session. Nothing ever passes the weekly caps, and
 * conditioning work is never trimmed. Stops when every group is in range or
 * no further step is possible (for example 2 short sessions a week simply
 * don't hold an intermediate's minimum for every group).
 */
function balanceGroups(
  days: Entry[][],
  regions: Region[],
  ctx: Ctx,
  sessionMinutes: number,
  { addExercises = true }: { addExercises?: boolean } = {},
): void {
  const { experience } = ctx;
  const { min } = VOLUME_LANDMARKS[experience];
  const opts = { equipment: ctx.equipment, limitations: ctx.limitations };

  const donorOk = (e: Entry) => canDonate(days, e, experience, "keep_minimums");
  const makeRoom = (d: number, needed: number, keep?: Entry) =>
    makeRoomOnDay(days, d, needed, sessionMinutes, donorOk, keep);

  const snapshot = () => days.map((day) => day.map((e) => e.planned.sets));
  const restore = (saved: number[][]) =>
    days.forEach((day, d) => day.forEach((e, i) => (e.planned.sets = saved[d][i])));

  /**
   * Make cap room for `sets` of `exercise` (which raises `g`): when another
   * group it also trains is at its maximum, trim sets from exercises that
   * train that group but not `g` and can spare them. Rolls back on failure.
   */
  const makeCapRoom = (exercise: Exercise, sets: number, g: TargetGroup): boolean => {
    const saved = snapshot();
    const groupMax = VOLUME_LANDMARKS[experience].max;
    for (let guard = 0; guard < 20 && !fitsCap(days, exercise, sets, experience); guard++) {
      const gv = addExerciseGroupVolume(weeklyGroupVolume(days), exercise, sets);
      const blockers = TARGET_GROUP_KEYS.filter(
        (b) => b !== g && groupCredit(exercise, b) > 0 && gv[b] > groupMax,
      );
      const donor = blockers.length
        ? days
            .flat()
            .filter(
              (e) =>
                e.exercise.id !== exercise.id &&
                groupCredit(e.exercise, g) === 0 &&
                blockers.some((b) => groupCredit(e.exercise, b) > 0) &&
                donorOk(e),
            )
            .sort((a, b) => b.planned.sets - a.planned.sets)[0]
        : undefined;
      if (!donor) break;
      donor.planned.sets -= 1;
    }
    if (fitsCap(days, exercise, sets, experience)) return true;
    restore(saved);
    return false;
  };

  const roleRank: Partial<Record<Role, number>> = { isolation: 0, core: 1, compound: 2, carry: 3, main: 4 };

  const raise = (g: TargetGroup): boolean => {
    // 1) One more set on an exercise that already trains the group.
    const existing: { e: Entry; d: number }[] = [];
    days.forEach((day, d) =>
      day.forEach((e) => {
        if (groupCredit(e.exercise, g) === 1 && e.role !== "conditioning") existing.push({ e, d });
      }),
    );
    existing.sort(
      (a, b) =>
        (roleRank[a.e.role] ?? 9) - (roleRank[b.e.role] ?? 9) ||
        a.e.planned.sets - b.e.planned.sets ||
        dayMinutes(days[a.d]) - dayMinutes(days[b.d]) ||
        a.d - b.d,
    );
    for (const { e, d } of existing) {
      if (e.planned.sets >= maxBalancedSets(e)) continue;
      const saved = snapshot();
      if (!makeCapRoom(e.exercise, 1, g)) continue;
      if (!makeRoom(d, setMinutes(e.planned), e)) {
        restore(saved);
        continue;
      }
      e.planned.sets += 1;
      return true;
    }

    // 2) A new exercise for the group on a day that suits it.
    if (!addExercises) return false;
    const lower = LOWER_GROUPS.includes(g);
    const order = days
      .map((day, i) => ({ i, trains: day.some((e) => groupCredit(e.exercise, g) === 1) }))
      .filter(({ i }) => regions[i] === "full" || regions[i] === (lower ? "lower" : "upper"))
      .filter(({ i }) => days[i].length < MAX_EXERCISES_PER_SESSION)
      .sort((a, b) => Number(b.trains) - Number(a.trains) || dayMinutes(days[a.i]) - dayMinutes(days[b.i]));
    for (const id of GROUP_CANDIDATES[g]) {
      const exercise = EXERCISE_MAP[id];
      if (!exercise || !isExerciseAllowed(exercise, opts) || groupCredit(exercise, g) !== 1) continue;
      for (const { i } of order) {
        if (days[i].some((e) => e.exercise.id === id)) continue;
        const role: Role = exercise.kind === "isolation" ? "isolation" : "compound";
        const entry = makeEntry(s([id], role, 3), exercise, ctx);
        entry.planned.sets = 2;
        const saved = snapshot();
        if (!makeCapRoom(exercise, entry.planned.sets, g)) continue;
        if (!makeRoom(i, estimateExerciseMinutes(entry.planned))) {
          restore(saved);
          continue;
        }
        days[i] = orderEntries([...days[i], entry]);
        return true;
      }
    }
    return false;
  };

  const stuck = new Set<TargetGroup>();
  for (let guard = 0; guard < 120; guard++) {
    const gv = weeklyGroupVolume(days);
    const low = TARGET_GROUP_KEYS.filter((g) => !stuck.has(g) && gv[g] < min - 1e-9).sort(
      (a, b) => gv[a] - gv[b],
    );
    if (low.length === 0) return;
    if (!raise(low[0])) stuck.add(low[0]);
  }
}

// ---------------------------------------------------------------------------
// General fitness: one conditioning element per week
// ---------------------------------------------------------------------------

const dayMinutes = (day: Entry[]) => estimateTrainingMinutes(day.map((e) => e.planned));

/** Minimum minutes for a timed conditioning finisher to be worth adding. */
const MIN_TIMED_FINISHER_MINUTES = 8;

/**
 * For general fitness, make sure the week has one conditioning finisher. If
 * the templates didn't keep one, add the first allowed finisher to the day with
 * the most spare time. When no day has room, up to five accessory sets on that
 * day are trimmed (never below 2 per exercise, muscles with the most weekly
 * volume first) to make room; if that still isn't enough, the week goes
 * without. Returns true when the week ends up with a conditioning element.
 */
function ensureConditioning(days: Entry[][], ctx: Ctx, sessionMinutes: number): boolean {
  if (days.some((d) => d.some((e) => e.role === "conditioning"))) return true;
  const opts = { equipment: ctx.equipment, limitations: ctx.limitations };
  const finishers = C.finisher
    .map((id) => EXERCISE_MAP[id])
    .filter((e): e is Exercise => Boolean(e) && isExerciseAllowed(e, opts));
  if (finishers.length === 0) return false;

  // Most spare time first; ties go to the later day (finishers suit the end of the week).
  const order = days
    .map((d, i) => ({ i, slack: sessionMinutes - dayMinutes(d) }))
    .sort((a, b) => b.slack - a.slack || b.i - a.i);

  /** Size the finisher to the time available, or null when it can't fit in `slack` minutes. */
  const sized = (exercise: Exercise, slack: number): Entry | null => {
    const entry = makeEntry(s([exercise.id], "conditioning", 3), exercise, ctx);
    if (measureOf(exercise) === "minutes") {
      const maxMinutes = Math.min(entry.planned.repMax, Math.floor(slack + 1e-9));
      if (maxMinutes < MIN_TIMED_FINISHER_MINUTES) return null;
      entry.planned.repMax = maxMinutes;
      entry.planned.repMin = Math.min(entry.planned.repMin, maxMinutes);
      return entry;
    }
    while (estimateExerciseMinutes(entry.planned) > slack + 1e-9 && entry.planned.sets > 2)
      entry.planned.sets -= 1;
    return estimateExerciseMinutes(entry.planned) <= slack + 1e-9 ? entry : null;
  };

  // 1) A day that already has room.
  for (const exercise of finishers) {
    for (const { i, slack } of order) {
      const entry = sized(exercise, slack);
      if (!entry) continue;
      days[i] = orderEntries([...days[i], entry]);
      return true;
    }
  }

  // 2) Trim at most MAX_TRIMMED_SETS accessory sets on the roomiest day.
  const MAX_TRIMMED_SETS = 5;
  const { i } = order[0];
  const trial = days[i].map((e) => ({ ...e, planned: { ...e.planned } }));
  for (let trimmed = 0; trimmed <= MAX_TRIMMED_SETS; trimmed++) {
    const slack = sessionMinutes - dayMinutes(trial);
    for (const exercise of finishers) {
      const entry = sized(exercise, slack);
      if (!entry) continue;
      days[i] = orderEntries([...trial, entry]);
      return true;
    }
    const week = weeklyVolume(days.map((d, j) => (j === i ? trial : d)));
    const victim = trial
      .filter((e) => (e.role === "isolation" || e.role === "core") && e.planned.sets > 2)
      .sort(
        (a, b) =>
          Math.max(...b.exercise.primaryMuscles.map((m) => week[m] ?? 0)) -
          Math.max(...a.exercise.primaryMuscles.map((m) => week[m] ?? 0)),
      )[0];
    if (!victim) break;
    victim.planned.sets -= 1;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Priority muscles
// ---------------------------------------------------------------------------

/** Curated extra-exercise choices per muscle, best first; the library fills any gaps. */
const PRIORITY_CANDIDATES: Partial<Record<MuscleGroup, readonly string[]>> = {
  upper_chest: C.upperChestFly,
  side_delts: C.lateral,
  rear_delts: C.rearDeltFly,
  biceps: C.curl,
  triceps: C.pushdown,
  forearms: C.forearms,
  calves: C.calves,
  abductors: C.abductors,
  adductors: C.adductors,
  traps: C.traps,
  abs: C.absFlexion,
  obliques: C.obliques,
  hamstrings: C.legCurl,
  quads: C.legExtension,
  glutes: C.hipThrust,
};

function priorityCandidates(muscle: MuscleGroup): Exercise[] {
  const curated = (PRIORITY_CANDIDATES[muscle] ?? []).map((id) => EXERCISE_MAP[id]).filter(Boolean);
  const library = EXERCISES.filter(
    (e) => (e.kind === "isolation" || e.kind === "core") && e.primaryMuscles[0] === muscle,
  );
  const seen = new Set<string>();
  return [...curated, ...library].filter((e) => {
    if (seen.has(e.id) || !countsAsVolume(e)) return false;
    seen.add(e.id);
    return true;
  });
}

function normalizePriorities(list: readonly MuscleGroup[] | undefined): MuscleGroup[] {
  const known = new Set<string>(MUSCLE_GROUPS);
  const out: MuscleGroup[] = [];
  for (const m of list ?? []) if (known.has(m) && !out.includes(m)) out.push(m);
  return out.slice(0, MAX_PRIORITY_MUSCLES);
}

/**
 * Give each priority muscle up to PRIORITY_EXTRA_SETS extra weekly sets: first
 * as an extra set on an exercise that already trains it (isolations first),
 * otherwise as a new isolation on the day with the most spare time. Never
 * pushes any muscle past the weekly cap. Returns the boost each muscle got.
 */
function boostPriorities(
  days: Entry[][],
  ctx: Ctx,
  sessionMinutes: number,
): { muscle: MuscleGroup; added: number }[] {
  const cap = weeklyCap(ctx.experience);
  const opts = { equipment: ctx.equipment, limitations: ctx.limitations };
  const result: { muscle: MuscleGroup; added: number }[] = [];
  const roleRank: Partial<Record<Role, number>> = { isolation: 0, core: 1, compound: 2, carry: 3, main: 4 };

  for (const muscle of ctx.priorityMuscles) {
    const start = weeklyVolume(days)[muscle] ?? 0;
    const target = Math.min(start + PRIORITY_EXTRA_SETS, cap);
    const current = () => weeklyVolume(days)[muscle] ?? 0;

    // 1) Extra sets on exercises that already train the muscle as a primary.
    for (let guard = 0; guard < PRIORITY_EXTRA_SETS * 4 && current() + 1 <= target + 1e-9; guard++) {
      const options: { e: Entry; d: number; idx: number }[] = [];
      days.forEach((day, d) =>
        day.forEach((e, idx) => {
          if (!countsAsVolume(e.exercise) || !e.exercise.primaryMuscles.includes(muscle)) return;
          if (e.planned.sets >= 5) return;
          const added = (WORK_SECONDS_PER_SET + e.planned.restSeconds) / 60;
          if (dayMinutes(day) + added > sessionMinutes + PRIORITY_EXTRA_SET_TOLERANCE_MINUTES) return;
          if (!fitsCap(days, e.exercise, 1, ctx.experience)) return;
          options.push({ e, d, idx });
        }),
      );
      const pick = options.sort(
        (a, b) =>
          Number(b.e.exercise.primaryMuscles[0] === muscle) -
            Number(a.e.exercise.primaryMuscles[0] === muscle) ||
          (roleRank[a.e.role] ?? 9) - (roleRank[b.e.role] ?? 9) ||
          a.e.planned.sets - b.e.planned.sets ||
          a.d - b.d ||
          a.idx - b.idx,
      )[0];
      if (!pick) break;
      pick.e.planned.sets += 1;
    }

    // 2) Otherwise a new exercise for the muscle where a session has room.
    const remaining = Math.floor(target - current() + 1e-9);
    if (remaining >= 1) {
      const sets = Math.min(remaining, PRIORITY_EXTRA_SETS);
      const order = days
        .map((d, i) => ({ i, slack: sessionMinutes - dayMinutes(d) }))
        .sort((a, b) => b.slack - a.slack || a.i - b.i);
      outer: for (const exercise of priorityCandidates(muscle)) {
        if (!isExerciseAllowed(exercise, opts)) continue;
        for (const { i } of order) {
          if (days[i].some((e) => e.exercise.id === exercise.id)) continue;
          const entry = makeEntry(s([exercise.id], "isolation", 3), exercise, ctx);
          entry.planned.sets = sets;
          if (!fitsCap(days, exercise, sets, ctx.experience)) continue;
          // A full session may trade a few sets of work that isn't the user's
          // priority, as long as nothing already in range drops out of it.
          const donorOk = (e: Entry) =>
            !e.exercise.primaryMuscles.some((m) => ctx.priorityMuscles.includes(m)) &&
            canDonate(days, e, ctx.experience, "keep_in_range");
          if (!makeRoomOnDay(days, i, estimateExerciseMinutes(entry.planned), sessionMinutes, donorOk))
            continue;
          days[i] = orderEntries([...days[i], entry]);
          break outer;
        }
      }
    }
    result.push({ muscle, added: Math.round((current() - start) * 10) / 10 });
  }
  return result;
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
  const exercises: PlannedExercise[] = drillIds.map((id) =>
    measureOf(EXERCISE_MAP[id]) === "seconds"
      ? {
          exerciseId: id,
          ...STRETCH_HOLD,
          targetRir: 4,
          note: "Hold a gentle stretch and breathe slowly. Mobility, not a workout.",
        }
      : {
          exerciseId: id,
          sets: 2,
          repMin: 6,
          repMax: 10,
          targetRir: 4,
          restSeconds: 30,
          note: "Slow, comfortable range: 6–10 reps per side. Mobility, not a workout.",
        },
  );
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
      note: `Optional: ${Math.min(20, maxCardio)}–${maxCardio} minutes at a conversational (zone 2) pace.`,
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

const GROUP_LABEL: Record<TargetGroup, string> = {
  chest: "chest",
  back: "back",
  side_delts: "side delts",
  biceps: "biceps",
  triceps: "triceps",
  quads: "quads",
  hamstrings: "hamstrings",
  glutes: "glutes",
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
    case "strength":
      return "Main lifts use 3–6 reps with longer rests (about 3–4 minutes) so every heavy set is good quality, other compounds use 5–8 reps, and isolation work stays at 8–12 reps to build the muscle that supports those lifts.";
    case "general_fitness":
      return "Moderate ranges (8–12 reps on compounds, 10–15 on isolations) with 2–3 reps in reserve keep training sustainable, and one short conditioning piece per week, where the session has room, builds your aerobic fitness too.";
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

function prioritySentence(boosts: { muscle: MuscleGroup; added: number }[]): string | null {
  if (boosts.length === 0) return null;
  const names = (list: typeof boosts) => list.map((b) => MUSCLE_LABEL[b.muscle]).join(", ");
  const boosted = boosts.filter((b) => b.added > 0);
  const held = boosts.filter((b) => b.added <= 0);
  const parts: string[] = [];
  if (boosted.length) {
    parts.push(
      `your priority muscles (${names(boosted)}) get up to ${PRIORITY_EXTRA_SETS} extra weekly sets while the rest of the plan stays balanced`,
    );
  }
  if (held.length) {
    parts.push(
      `${names(held)} ${held.length === 1 ? "is" : "are"} already at the weekly volume limit or the sessions have no room, so no sets were added there`,
    );
  }
  return parts.join(", and ");
}

function buildRationale(
  split: Split,
  input: { experience: Experience; goal: Goal; limitations: Limitation[] },
  sessionMinutes: number,
  volume: MuscleVolume,
  groups: GroupVolume,
  anySwaps: boolean,
  boosts: { muscle: MuscleGroup; added: number }[] = [],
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
  const priority = prioritySentence(boosts);
  if (priority) extras.push(priority);
  const belowRange = TARGET_GROUP_KEYS.filter((g) => groups[g] > 0 && groups[g] < min);
  if (belowRange.length > 0) {
    const names = belowRange.map((g) => GROUP_LABEL[g]);
    const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
    extras.push(
      `with this schedule and equipment ${list} ${names.length === 1 ? "lands" : "land"} below that range, because more sets would run the sessions over time or push other muscles past their limit, so longer sessions, an extra training day or more equipment would be the easiest way to add volume`,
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
    priorityMuscles: normalizePriorities(input.priorityMuscles),
  };

  const split = chooseSplit(Math.min(trainingDays.length, 6));
  // With 7 selected days, the last day of the week becomes active recovery.
  const liftingDays = trainingDays.slice(0, split.templates.length);

  const dayEntries = split.templates.map((t) => buildEntries(t, ctx));
  dayEntries.forEach((_, i) => fitDay(dayEntries, i, sessionMinutes));
  capVolume(dayEntries, ctx.experience);
  if (ctx.goal === "general_fitness") ensureConditioning(dayEntries, ctx, sessionMinutes);
  balanceGroups(
    dayEntries,
    split.templates.map((t) => t.region),
    ctx,
    sessionMinutes,
  );
  // Priorities go last so their extra sets come on top of the balanced plan.
  const boosts = boostPriorities(dayEntries, ctx, sessionMinutes);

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
    strength: "Strength",
    performance: "Performance",
    general_fitness: "General Fitness",
  };

  return {
    version: 1,
    name: `${liftingDays.length}-Day ${split.splitName} — ${goalLabel[ctx.goal]}`,
    splitName: split.splitName,
    rationale: buildRationale(
      split,
      ctx,
      sessionMinutes,
      weeklyVolumeResult,
      groupVolumeFromPlan({ days }),
      anySwaps,
      boosts,
    ),
    days,
    weeklyVolume: weeklyVolumeResult,
    generatedAt: now.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Re-fitting an existing plan to a new session length
// ---------------------------------------------------------------------------

export interface RefitOptions {
  experience: Experience;
}

/** Rebuilds generator entries for a saved day; unknown exercise ids are left out (and kept by the caller). */
function entriesFromDay(exercises: readonly PlannedExercise[]): Entry[] {
  let mainTaken = false;
  const out: Entry[] = [];
  for (const pe of exercises) {
    const exercise = EXERCISE_MAP[pe.exerciseId];
    if (!exercise) continue;
    // The generator puts the main lift first among the compounds; a saved plan
    // keeps that order, so the first compound is treated as the main lift.
    const isMain = !mainTaken && exercise.kind === "compound" && exercise.pattern !== "carry";
    if (isMain) mainTaken = true;
    const slotRole: Role = isMain ? "main" : exercise.kind === "compound" ? "compound" : "isolation";
    // Compounds are essential; accessories are "important" and may go when time is short.
    const priority = slotRole === "isolation" || exercise.kind === "conditioning" ? 2 : 1;
    const slot = s([exercise.id], slotRole, priority);
    out.push({ slot, role: roleFor(slot, exercise), exercise, planned: { ...pe } });
  }
  return out;
}

/**
 * Re-fits a saved (possibly hand-edited) plan to a new session length with
 * the same time-budget rules generatePlan uses, instead of regenerating it:
 * the user's exercise choices, order, reps, effort and rest stay as they are.
 *
 * - Shorter: each training day is trimmed exactly like a freshly generated
 *   one (accessory sets first, then accessories, never the main lift, at
 *   least three exercises).
 * - Longer: the extra time goes to muscles below the weekly range for the
 *   user's experience, as extra sets on exercises already in the plan; no new
 *   exercises are added, so nothing the user removed comes back.
 * Weekly caps are respected; sets the user set above them are left alone.
 * Rest and recovery days are unchanged. The result is a new plan with fresh
 * estimates and weekly volume; the input is not mutated.
 */
export function fitPlanToSessionLength(
  plan: TrainingPlan,
  sessionMinutes: number,
  opts: RefitOptions,
): TrainingPlan {
  const minutes = Math.min(MAX_SESSION_MINUTES, Math.max(MIN_SESSION_MINUTES, Math.round(sessionMinutes)));
  const trainingIdx = plan.days.flatMap((d, i) => (d.kind === "training" ? [i] : []));
  const unknown = trainingIdx.map((i) => plan.days[i].exercises.filter((pe) => !EXERCISE_MAP[pe.exerciseId]));
  const unknownMinutes = unknown.map((list) =>
    list.reduce((sum, pe) => sum + estimateExerciseMinutes(pe), 0),
  );
  const days = trainingIdx.map((i) => entriesFromDay(plan.days[i].exercises));
  // Exercises the library no longer knows are kept as they are and count against the budget.
  const budget = (d: number) => minutes - unknownMinutes[d];

  days.forEach((_, d) => fitDay(days, d, budget(d)));
  // Only experience matters here: goal and gear are used when choosing new
  // exercises, and the re-fit never adds one.
  const ctx: Ctx = {
    experience: opts.experience,
    goal: "general_fitness",
    equipment: [],
    limitations: [],
    priorityMuscles: [],
  };
  const tightest = Math.min(...days.map((_, d) => budget(d)));
  balanceGroups(days, [], ctx, Number.isFinite(tightest) ? tightest : minutes, { addExercises: false });

  const nextDays = plan.days.map((day, i) => {
    const d = trainingIdx.indexOf(i);
    if (d === -1) return day;
    const exercises = [...days[d].map((e) => e.planned), ...unknown[d]];
    return { ...day, exercises, estimatedMinutes: Math.round(estimateTrainingMinutes(exercises)) };
  });
  return {
    ...plan,
    days: nextDays,
    weeklyVolume: volumeFromPlan({ days: nextDays }),
    rationale: plan.rationale.map((line) =>
      line.replace(/fit about \d+ minutes/, `fit about ${minutes} minutes`),
    ),
  };
}
