import { describe, expect, it } from "vitest";
import type { Equipment, Experience, Goal, Limitation, Weekday } from "@/lib/types";
import { EXERCISE_MAP } from "./exercises";
import { generatePlan, type PlanInput } from "./program";
import {
  MAJOR_MUSCLES,
  TARGET_GROUP_KEYS,
  VOLUME_LANDMARKS,
  groupVolumeFromPlan,
  volumeFromPlan,
  type TargetGroup,
} from "./volume";

const FULL_GYM: Equipment[] = [
  "barbell",
  "dumbbell",
  "cable",
  "machine",
  "bench",
  "pullup_bar",
  "kettlebell",
  "bands",
];
const NOW = new Date("2026-03-02T12:00:00.000Z");
const DAYS: Record<number, Weekday[]> = {
  1: [3],
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 5, 6],
  6: [1, 2, 3, 4, 5, 6],
};
const EXPERIENCES: Experience[] = ["beginner", "intermediate", "advanced"];
const GOALS: Goal[] = [
  "fat_loss",
  "muscle_gain",
  "recomposition",
  "strength",
  "performance",
  "general_fitness",
];

function input(overrides: Partial<PlanInput> = {}): PlanInput {
  return {
    experience: "intermediate",
    goal: "muscle_gain",
    trainingDays: DAYS[4],
    sessionMinutes: 60,
    equipment: FULL_GYM,
    limitations: [],
    ...overrides,
  };
}

const trainingDays = (p: ReturnType<typeof generatePlan>) => p.days.filter((d) => d.kind === "training");

describe("generatePlan — splits and weekdays", () => {
  it.each([
    [1, "Full Body"],
    [2, "Full Body A/B"],
    [3, "Full Body A/B/C"],
    [4, "Upper / Lower"],
    [5, "Body-Part Focus"],
    [6, "Push / Pull / Legs ×2"],
  ])("%i days → %s", (n, splitName) => {
    const plan = generatePlan(input({ trainingDays: DAYS[n] }), NOW);
    expect(plan.version).toBe(1);
    expect(plan.splitName).toBe(splitName);
    expect(plan.days).toHaveLength(7);
    expect(new Set(plan.days.map((d) => d.weekday)).size).toBe(7);
    const training = trainingDays(plan);
    expect(training).toHaveLength(n);
    expect(training.map((d) => d.weekday).sort()).toEqual([...DAYS[n]].sort());
    expect(new Set(plan.days.map((d) => d.key)).size).toBe(7);
    for (const d of training) {
      expect(d.exercises.length).toBeGreaterThanOrEqual(3);
      expect(d.warmup.length).toBeGreaterThan(0);
      expect(d.title).not.toBe("");
      expect(d.focus).not.toBe("");
    }
  });

  it("orders the week Monday-first and maps templates to the chosen weekdays in order", () => {
    const plan = generatePlan(input({ trainingDays: [5, 1, 3] as Weekday[] }), NOW);
    expect(plan.days.map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(trainingDays(plan).map((d) => d.key)).toEqual(["full-body-a", "full-body-b", "full-body-c"]);
  });

  it("uses the spec's body-part template for 5 days with Thursday as active recovery", () => {
    const plan = generatePlan(input({ trainingDays: DAYS[5] }), NOW);
    expect(trainingDays(plan).map((d) => d.key)).toEqual([
      "chest-delts-triceps",
      "back-reardelts-biceps",
      "legs-abs",
      "upper-hypertrophy",
      "lower-core-conditioning",
    ]);
    const thu = plan.days.find((d) => d.weekday === 4)!;
    expect(thu.kind).toBe("active_recovery");
    const sun = plan.days.find((d) => d.weekday === 0)!;
    expect(sun.kind).toBe("rest");
    expect(plan.rationale[0]).toMatch(/five training days/i);
  });

  it("gives active recovery 3–4 mobility drills plus optional zone 2", () => {
    const plan = generatePlan(input({ trainingDays: DAYS[3] }), NOW);
    const tue = plan.days.find((d) => d.weekday === 2)!;
    expect(tue.kind).toBe("active_recovery"); // between Monday and Wednesday
    const mobility = tue.exercises.filter((e) => EXERCISE_MAP[e.exerciseId].kind === "mobility");
    expect(mobility.length).toBeGreaterThanOrEqual(3);
    expect(mobility.length).toBeLessThanOrEqual(4);
    const cardio = tue.exercises.find((e) => EXERCISE_MAP[e.exerciseId].kind === "conditioning");
    expect(cardio?.note).toMatch(/optional/i);
    // Saturday and Sunday are not between training days in a Mon/Wed/Fri week
    expect(plan.days.find((d) => d.weekday === 6)!.kind).toBe("rest");
    expect(plan.days.find((d) => d.weekday === 0)!.kind).toBe("rest");
  });

  it("keeps one full rest day when training 4+ days", () => {
    const plan = generatePlan(input({ trainingDays: DAYS[4] }), NOW);
    const off = plan.days.filter((d) => d.kind !== "training");
    expect(off.filter((d) => d.kind === "rest")).toHaveLength(1);
    expect(off.filter((d) => d.kind === "active_recovery")).toHaveLength(2);
    const rest = off.find((d) => d.kind === "rest")!;
    expect(rest.exercises).toEqual([]);
    expect(rest.estimatedMinutes).toBe(0);
  });

  it("handles 7 selected days by keeping one recovery day", () => {
    const plan = generatePlan(input({ trainingDays: [0, 1, 2, 3, 4, 5, 6] }), NOW);
    expect(trainingDays(plan)).toHaveLength(6);
    expect(plan.days.find((d) => d.weekday === 0)!.kind).toBe("active_recovery");
  });

  it("falls back to Mon/Wed/Fri when no days are given and ignores invalid weekdays", () => {
    const plan = generatePlan(input({ trainingDays: [] }), NOW);
    expect(trainingDays(plan).map((d) => d.weekday)).toEqual([1, 3, 5]);
    const odd = generatePlan(input({ trainingDays: [1, 1, 9 as Weekday, 4] }), NOW);
    expect(trainingDays(odd).map((d) => d.weekday)).toEqual([1, 4]);
  });
});

describe("generatePlan — equipment and limitations", () => {
  it("builds a valid bodyweight-only plan with no barbell work", () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const plan = generatePlan(input({ trainingDays: DAYS[n], equipment: ["bodyweight"] }), NOW);
      const training = trainingDays(plan);
      expect(training).toHaveLength(n);
      for (const d of plan.days) {
        for (const pe of d.exercises) {
          const e = EXERCISE_MAP[pe.exerciseId];
          expect(e, pe.exerciseId).toBeDefined();
          expect(e.equipment, pe.exerciseId).toEqual([]);
        }
      }
      for (const d of training) expect(d.exercises.length).toBeGreaterThan(0);
      expect(plan.weeklyVolume.quads ?? 0).toBeGreaterThan(0);
    }
  });

  it("only uses exercises whose equipment the user has", () => {
    const equipment: Equipment[] = ["dumbbell", "bench"];
    const plan = generatePlan(input({ equipment, trainingDays: DAYS[4] }), NOW);
    for (const d of plan.days)
      for (const pe of d.exercises)
        expect(
          EXERCISE_MAP[pe.exerciseId].equipment.every((i) => equipment.includes(i)),
          pe.exerciseId,
        ).toBe(true);
  });

  it("removes exercises tagged with the user's limitations", () => {
    const limitations: Limitation[] = [
      "avoid_overhead_pressing",
      "avoid_heavy_spinal_loading",
      "avoid_deep_knee_flexion",
      "avoid_jumping",
      "shoulder_sensitive",
    ];
    for (const n of [3, 4, 5, 6]) {
      const plan = generatePlan(input({ trainingDays: DAYS[n], limitations, goal: "performance" }), NOW);
      for (const d of plan.days)
        for (const pe of d.exercises) {
          const tags = EXERCISE_MAP[pe.exerciseId].avoidWith;
          expect(
            tags.some((t) => limitations.includes(t)),
            pe.exerciseId,
          ).toBe(false);
        }
      const ids = plan.days.flatMap((d) => d.exercises.map((e) => e.exerciseId));
      expect(ids).not.toContain("barbell-back-squat");
      expect(ids).not.toContain("barbell-overhead-press");
      expect(ids).not.toContain("box-jump");
      expect(ids).not.toContain("conventional-deadlift");
      expect(trainingDays(plan).every((d) => d.exercises.length >= 3)).toBe(true);
    }
  });

  it("notes swaps made for limitations and mentions them in the rationale", () => {
    const plan = generatePlan(input({ limitations: ["avoid_heavy_spinal_loading"] }), NOW);
    const notes = plan.days.flatMap((d) => d.exercises.map((e) => e.note ?? ""));
    expect(notes.some((n) => n.includes("Chosen instead of Barbell Back Squat"))).toBe(true);
    expect(plan.rationale.join(" ")).toMatch(/avoid/);
  });

  it("uses wrist-friendly choices for wrist-sensitive users", () => {
    const plan = generatePlan(input({ limitations: ["wrist_sensitive"], trainingDays: DAYS[6] }), NOW);
    const ids = plan.days.flatMap((d) => d.exercises.map((e) => e.exerciseId));
    expect(ids).not.toContain("barbell-curl");
    expect(ids).not.toContain("push-up");
  });
});

describe("generatePlan — session length", () => {
  it.each([45, 60, 75])("keeps every day within %i minutes (+5 tolerance)", (minutes) => {
    for (const n of [1, 2, 3, 4, 5, 6])
      for (const experience of EXPERIENCES)
        for (const goal of GOALS) {
          const plan = generatePlan(
            input({ trainingDays: DAYS[n], sessionMinutes: minutes, experience, goal }),
            NOW,
          );
          for (const d of plan.days) {
            expect(d.estimatedMinutes, `${n}d ${experience} ${goal} ${d.key}`).toBeLessThanOrEqual(
              minutes + 5,
            );
          }
          for (const d of trainingDays(plan)) expect(d.estimatedMinutes).toBeGreaterThan(15);
        }
  });

  it("defaults invalid session length to 60 minutes", () => {
    const plan = generatePlan(input({ sessionMinutes: Number.NaN }), NOW);
    for (const d of trainingDays(plan)) expect(d.estimatedMinutes).toBeLessThanOrEqual(65);
  });

  it("fits more work into longer sessions", () => {
    const short = generatePlan(input({ sessionMinutes: 45 }), NOW);
    const long = generatePlan(input({ sessionMinutes: 75 }), NOW);
    const sets = (p: typeof short) =>
      trainingDays(p).reduce((sum, d) => sum + d.exercises.reduce((s, e) => s + e.sets, 0), 0);
    expect(sets(long)).toBeGreaterThan(sets(short));
  });
});

/**
 * Weekly sets per major muscle must sit inside VOLUME_LANDMARKS for the
 * user's experience.
 *
 * "Major muscle" here means the pooled TARGET_GROUPS from volume.ts: chest
 * (chest + upper chest), back (lats + upper back), side delts, biceps,
 * triceps, quads, hamstrings and glutes. The published ranges are per whole
 * muscle, so regions of the same muscle are pooled; front delts, calves and
 * the other small muscles have their own lower minimum, and rear delts and
 * abs are trained by every row, squat and hinge without a separate
 * established range (volume.ts explains each choice). Counting matches the
 * app: a set is 1 for a primary mover and 0.5 for a secondary one, once per
 * group.
 *
 * Two documented exceptions, both checked rather than skipped:
 * 1. Not enough weekly time. Below the session lengths in
 *    RANGE_FROM_MINUTES (none at all for intermediate and advanced lifters
 *    on 2 days) the sessions physically can't hold the minimum for every
 *    group: e.g. an intermediate needs about 80 hard sets a week, and 3 x 45
 *    minutes holds about 45. The generator then fills the time it has, keeps
 *    every group trained and under its maximum, and the rationale names the
 *    groups that land short.
 * 2. Dumbbell-only home gyms. Every quad and hamstring option in the library
 *    also trains glutes, so the glute maximum binds first, and there is only
 *    one lateral-raise variation. Groups may land up to 2.5 sets short there;
 *    the rationale again names them.
 * The maximum is never relaxed.
 */
const HOME_DUMBBELLS: Equipment[] = ["dumbbell", "bench"];
const RANGE_FROM_MINUTES: Record<Experience, Record<number, number | null>> = {
  beginner: { 2: 75, 3: 60, 4: 60, 5: 45, 6: 45 },
  intermediate: { 2: null, 3: 75, 4: 75, 5: 60, 6: 60 },
  advanced: { 2: null, 3: 90, 4: 90, 5: 75, 6: 60 },
};
const GROUP_WORDS: Record<TargetGroup, string> = {
  chest: "chest",
  back: "back",
  side_delts: "side delts",
  biceps: "biceps",
  triceps: "triceps",
  quads: "quads",
  hamstrings: "hamstrings",
  glutes: "glutes",
};

describe.each(
  EXPERIENCES.flatMap((experience) =>
    (
      [
        ["full gym", FULL_GYM],
        ["dumbbells at home", HOME_DUMBBELLS],
      ] as const
    ).map(([label, equipment]) => ({ experience, label, equipment })),
  ),
)("generatePlan — weekly sets per major muscle ($experience, $label)", ({ experience, label, equipment }) => {
  const { min, max } = VOLUME_LANDMARKS[experience];

  it("keeps every major muscle inside the documented range (or explains why not)", () => {
    for (const n of [2, 3, 4, 5, 6])
      for (const minutes of [45, 60, 75, 90])
        for (const goal of GOALS) {
          const plan = generatePlan(
            input({
              experience,
              goal,
              trainingDays: DAYS[n],
              sessionMinutes: minutes,
              equipment: [...equipment],
            }),
            NOW,
          );
          const groups = groupVolumeFromPlan(plan);
          const from = RANGE_FROM_MINUTES[experience][n];
          const enoughTime = from !== null && minutes >= from;
          const floor = !enoughTime ? 0 : equipment === HOME_DUMBBELLS ? min - 2.5 : min;
          const rationale = plan.rationale.join(" ");
          for (const g of TARGET_GROUP_KEYS) {
            const at = `${n}d ${minutes}m ${goal} ${g}=${groups[g]}`;
            expect(groups[g], at).toBeLessThanOrEqual(max);
            if (enoughTime) expect(groups[g], at).toBeGreaterThanOrEqual(floor);
            else expect(groups[g], at).toBeGreaterThan(0);
            if (groups[g] < min) expect(rationale, at).toContain(GROUP_WORDS[g]);
          }
        }
  });
});

describe("generatePlan — volume and prescription", () => {
  it("covers every major muscle in 3+ day full-gym plans", () => {
    for (const n of [3, 4, 5, 6])
      for (const minutes of [45, 60, 75])
        for (const experience of EXPERIENCES) {
          const plan = generatePlan(
            input({ trainingDays: DAYS[n], sessionMinutes: minutes, experience }),
            NOW,
          );
          for (const m of MAJOR_MUSCLES) {
            expect(plan.weeklyVolume[m] ?? 0, `${n}d ${minutes}m ${experience} ${m}`).toBeGreaterThan(0);
          }
        }
  });

  it("never exceeds 22 weekly sets (or the experience maximum) for any muscle", () => {
    for (const n of [1, 2, 3, 4, 5, 6])
      for (const experience of EXPERIENCES)
        for (const goal of GOALS)
          for (const minutes of [45, 60, 75, 120]) {
            const plan = generatePlan(
              input({ trainingDays: DAYS[n], experience, goal, sessionMinutes: minutes }),
              NOW,
            );
            for (const value of Object.values(plan.weeklyVolume)) {
              expect(value).toBeLessThanOrEqual(22);
              expect(value).toBeLessThanOrEqual(VOLUME_LANDMARKS[experience].max);
            }
          }
  });

  it("stores weeklyVolume that matches the plan's own exercises", () => {
    const plan = generatePlan(input({ trainingDays: DAYS[5] }), NOW);
    expect(plan.weeklyVolume).toEqual(volumeFromPlan(plan));
  });

  it("puts compounds before isolations", () => {
    const plan = generatePlan(input({ trainingDays: DAYS[6] }), NOW);
    for (const d of trainingDays(plan)) {
      const kinds = d.exercises.map((e) => EXERCISE_MAP[e.exerciseId].kind);
      expect(kinds[0]).toBe("compound");
      const firstIso = kinds.indexOf("isolation");
      if (firstIso >= 0) expect(kinds.slice(firstIso).includes("compound")).toBe(false);
    }
  });

  it("shapes reps by goal", () => {
    const main = (goal: Goal) => trainingDays(generatePlan(input({ goal }), NOW))[0].exercises[0];
    expect([main("performance").repMin, main("performance").repMax]).toEqual([4, 6]);
    expect([main("muscle_gain").repMin, main("muscle_gain").repMax]).toEqual([6, 10]);
    expect([main("fat_loss").repMin, main("fat_loss").repMax]).toEqual([5, 8]);
    // fat loss keeps strength-style ranges rather than "high reps to tone"
    const fatLoss = generatePlan(input({ goal: "fat_loss" }), NOW);
    for (const d of trainingDays(fatLoss))
      for (const e of d.exercises) {
        if (EXERCISE_MAP[e.exerciseId].kind === "compound" && e.exerciseId !== "farmer-carry") {
          expect(e.repMax).toBeLessThanOrEqual(10);
        }
      }
  });

  it("sets effort and rest by experience and role", () => {
    const check = (experience: Experience) => {
      const plan = generatePlan(input({ experience }), NOW);
      const all = trainingDays(plan).flatMap((d) => d.exercises);
      const compounds = all.filter(
        (e) => EXERCISE_MAP[e.exerciseId].kind === "compound" && !e.note?.includes("metres"),
      );
      const isolations = all.filter((e) => EXERCISE_MAP[e.exerciseId].kind === "isolation");
      for (const e of compounds) {
        expect(e.restSeconds).toBeGreaterThanOrEqual(120);
        expect(e.restSeconds).toBeLessThanOrEqual(180);
      }
      for (const e of isolations) {
        expect(e.restSeconds).toBeGreaterThanOrEqual(60);
        expect(e.restSeconds).toBeLessThanOrEqual(90);
      }
      return { compounds, isolations };
    };
    const beginner = check("beginner");
    for (const e of [...beginner.compounds, ...beginner.isolations]) {
      expect(e.targetRir).toBeGreaterThanOrEqual(2);
      expect(e.targetRir).toBeLessThanOrEqual(3);
    }
    const intermediate = check("intermediate");
    for (const e of [...intermediate.compounds, ...intermediate.isolations]) {
      expect(e.targetRir).toBeGreaterThanOrEqual(1);
      expect(e.targetRir).toBeLessThanOrEqual(2);
    }
    const advanced = check("advanced");
    for (const e of advanced.isolations) expect(e.targetRir).toBeLessThanOrEqual(2);
    const totalSets = (r: ReturnType<typeof check>) =>
      [...r.compounds, ...r.isolations].reduce((s, e) => s + e.sets, 0);
    expect(totalSets(beginner)).toBeLessThan(totalSets(advanced));
  });

  it("includes ramp-up guidance in the warm-up", () => {
    const plan = generatePlan(input(), NOW);
    const day = trainingDays(plan)[0];
    expect(day.warmup.join(" ")).toMatch(/Ramp-up/);
  });

  it("writes a 3–5 sentence rationale", () => {
    for (const n of [1, 2, 3, 4, 5, 6]) {
      const plan = generatePlan(input({ trainingDays: DAYS[n], equipment: ["bodyweight"] }), NOW);
      expect(plan.rationale.length).toBeGreaterThanOrEqual(3);
      expect(plan.rationale.length).toBeLessThanOrEqual(5);
      for (const sentence of plan.rationale) expect(sentence.trim()).toMatch(/[.!]$/);
    }
  });
});

describe("generatePlan — determinism", () => {
  it("returns identical output for the same input and date", () => {
    const a = generatePlan(input({ trainingDays: DAYS[5], limitations: ["wrist_sensitive"] }), NOW);
    const b = generatePlan(input({ trainingDays: DAYS[5], limitations: ["wrist_sensitive"] }), NOW);
    expect(a).toEqual(b);
    expect(a.generatedAt).toBe(NOW.toISOString());
  });

  it("does not mutate its input", () => {
    const inp = input({ trainingDays: [5, 1, 3] as Weekday[] });
    const copy = structuredClone(inp);
    generatePlan(inp, NOW);
    expect(inp).toEqual(copy);
  });
});

describe("generatePlan — strength goal", () => {
  const plan = generatePlan(input({ goal: "strength" }), NOW);
  const all = trainingDays(plan).flatMap((d) => d.exercises);
  const firstOf = (d: ReturnType<typeof trainingDays>[number]) => d.exercises[0];

  it("puts main lifts at 3–6 reps with longer rests", () => {
    for (const d of trainingDays(plan)) {
      const main = firstOf(d);
      expect([main.repMin, main.repMax]).toEqual([3, 6]);
      expect(main.restSeconds).toBeGreaterThanOrEqual(180);
    }
  });

  it("uses 5–8 reps on other compounds and 8–12 on isolations", () => {
    const mains = new Set(trainingDays(plan).map((d) => firstOf(d)));
    for (const e of all) {
      const kind = EXERCISE_MAP[e.exerciseId].kind;
      if (kind === "compound" && !mains.has(e) && !e.note?.includes("metres")) {
        expect([e.repMin, e.repMax]).toEqual([5, 8]);
      }
      if (kind === "isolation") expect([e.repMin, e.repMax]).toEqual([8, 12]);
    }
  });

  it("explains the approach in the rationale and names the plan", () => {
    expect(plan.name).toMatch(/Strength$/);
    expect(plan.rationale.join(" ")).toMatch(/3–6 reps/);
    expect(plan.rationale.join(" ")).toMatch(/longer rests/);
  });
});

describe("generatePlan — general fitness goal", () => {
  const isConditioning = (id: string) => EXERCISE_MAP[id].kind === "conditioning";

  it("uses moderate ranges with 2–3 reps in reserve", () => {
    const plan = generatePlan(input({ goal: "general_fitness" }), NOW);
    for (const e of trainingDays(plan).flatMap((d) => d.exercises)) {
      const kind = EXERCISE_MAP[e.exerciseId].kind;
      if (kind === "compound" && !e.note?.includes("metres")) expect([e.repMin, e.repMax]).toEqual([8, 12]);
      if (kind === "isolation") expect([e.repMin, e.repMax]).toEqual([10, 15]);
      if (kind === "compound" || kind === "isolation") {
        expect(e.targetRir).toBeGreaterThanOrEqual(2);
        expect(e.targetRir).toBeLessThanOrEqual(3);
      }
    }
  });

  it("includes one conditioning element per week when sessions have room", () => {
    for (const n of [2, 3, 4, 5, 6])
      for (const minutes of [60, 75]) {
        const plan = generatePlan(
          input({ goal: "general_fitness", trainingDays: DAYS[n], sessionMinutes: minutes }),
          NOW,
        );
        const conditioning = trainingDays(plan).flatMap((d) =>
          d.exercises.filter((e) => isConditioning(e.exerciseId)),
        );
        expect(conditioning.length, `${n}d ${minutes}m`).toBeGreaterThanOrEqual(1);
        for (const d of plan.days) expect(d.estimatedMinutes).toBeLessThanOrEqual(minutes + 5);
      }
  });

  it("adds conditioning that other goals don't get for the same schedule", () => {
    const count = (goal: Goal) =>
      trainingDays(generatePlan(input({ goal, trainingDays: DAYS[3] }), NOW))
        .flatMap((d) => d.exercises)
        .filter((e) => isConditioning(e.exerciseId)).length;
    expect(count("muscle_gain")).toBe(0);
    expect(count("general_fitness")).toBeGreaterThanOrEqual(1);
  });

  it("explains the approach in the rationale and names the plan", () => {
    const plan = generatePlan(input({ goal: "general_fitness" }), NOW);
    expect(plan.name).toMatch(/General Fitness$/);
    expect(plan.rationale.join(" ")).toMatch(/conditioning/);
    expect(plan.rationale.join(" ")).toMatch(/2–3 reps in reserve/);
  });
});

describe("generatePlan — priority muscles", () => {
  const vol = (p: ReturnType<typeof generatePlan>, m: keyof typeof p.weeklyVolume) => p.weeklyVolume[m] ?? 0;

  it("treats a missing or empty list the same as before", () => {
    const base = input({ trainingDays: DAYS[5] });
    expect(generatePlan({ ...base, priorityMuscles: [] }, NOW)).toEqual(generatePlan(base, NOW));
  });

  it("adds extra weekly volume for each priority muscle (at most +2 from the boost)", () => {
    for (const n of [3, 4, 5]) {
      const base = input({ trainingDays: DAYS[n], sessionMinutes: 75 });
      const without = generatePlan(base, NOW);
      const withPriority = generatePlan({ ...base, priorityMuscles: ["side_delts", "biceps"] }, NOW);
      for (const m of ["side_delts", "biceps"] as const) {
        expect(vol(withPriority, m), `${n}d ${m}`).toBeGreaterThan(vol(without, m));
        expect(vol(withPriority, m) - vol(without, m), `${n}d ${m}`).toBeLessThanOrEqual(2);
      }
    }
  });

  it("adds an isolation when no existing exercise can take the extra sets", () => {
    // 2 days at 75 minutes: full-body templates have no direct calf work beyond one slot.
    const base = input({ trainingDays: DAYS[2], sessionMinutes: 90 });
    const without = generatePlan(base, NOW);
    const withPriority = generatePlan({ ...base, priorityMuscles: ["forearms"] }, NOW);
    const forearmWork = (p: typeof without) =>
      trainingDays(p)
        .flatMap((d) => d.exercises)
        .filter((e) => EXERCISE_MAP[e.exerciseId].primaryMuscles[0] === "forearms");
    expect(forearmWork(without)).toHaveLength(0);
    expect(forearmWork(withPriority).length).toBeGreaterThan(0);
    expect(vol(withPriority, "forearms")).toBeGreaterThan(vol(without, "forearms"));
  });

  it("never exceeds the experience maximum or the 22-set cap", () => {
    for (const n of [1, 2, 3, 4, 5, 6])
      for (const experience of EXPERIENCES)
        for (const minutes of [45, 75, 120]) {
          const plan = generatePlan(
            input({
              trainingDays: DAYS[n],
              experience,
              sessionMinutes: minutes,
              priorityMuscles: ["side_delts", "upper_chest", "lats", "quads"],
            }),
            NOW,
          );
          for (const value of Object.values(plan.weeklyVolume)) {
            expect(value).toBeLessThanOrEqual(22);
            expect(value).toBeLessThanOrEqual(VOLUME_LANDMARKS[experience].max);
          }
          for (const d of plan.days) expect(d.estimatedMinutes).toBeLessThanOrEqual(minutes + 5);
          expect(plan.weeklyVolume).toEqual(volumeFromPlan(plan));
        }
  });

  it("ignores unknown muscles and only honours the first four", () => {
    const base = input({ trainingDays: DAYS[4] });
    const a = generatePlan(
      {
        ...base,
        priorityMuscles: ["side_delts", "nonsense" as never, "biceps", "biceps", "calves", "triceps", "abs"],
      },
      NOW,
    );
    const b = generatePlan({ ...base, priorityMuscles: ["side_delts", "biceps", "calves", "triceps"] }, NOW);
    expect(a).toEqual(b);
  });

  it("mentions priorities in the rationale", () => {
    const plan = generatePlan(input({ priorityMuscles: ["side_delts"] }), NOW);
    expect(plan.rationale.join(" ")).toMatch(/priority muscles \(side delts\)/);
    expect(plan.rationale.length).toBeLessThanOrEqual(5);
  });

  it("is deterministic", () => {
    const inp = input({ trainingDays: DAYS[5], priorityMuscles: ["rear_delts", "glutes"] });
    expect(generatePlan(inp, NOW)).toEqual(generatePlan(structuredClone(inp), NOW));
  });
});
