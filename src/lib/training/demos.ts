/**
 * Exercise demonstrations: original side-view figures drawn from joint angles.
 *
 * A demo is a movement pattern (two key poses and the phase between them) plus
 * the implement the hands hold. Poses are written as segment angles in degrees
 * (0 points forward, 90 points up) and a target point for the hands; the arms
 * reach that point with two-joint inverse kinematics, so the bar path is set
 * directly and the elbows follow. Several exercises share one pattern.
 *
 * Every demo is checked in demos.test.ts against simple form rules (bar over
 * mid-foot on standing lifts, forearm near vertical at the bottom of a press,
 * a flat back drawn as one straight torso segment). Exercises without a demo
 * keep the muscle diagram.
 */

export type Point = { x: number; y: number };

/** Segment lengths on a 240 × 200 canvas, side view, facing right. */
export const SEG = {
  shin: 44,
  thigh: 46,
  torso: 56,
  neck: 9,
  head: 10,
  upperArm: 32,
  forearm: 30,
  foot: 18,
} as const;

export const FLOOR_Y = 186;

export interface Pose {
  /** "ankle": feet planted, chain built upward. "hip": seated or lying, chain built from the hip. */
  root: "ankle" | "hip";
  /** Ankle (root "ankle") or hip (root "hip") position. */
  at: Point;
  shin: number;
  thigh: number;
  torso: number;
  /** Where the hands are, relative to the shoulder. */
  hand: Point;
  /** Which way the elbow bends: 1 bends it below the shoulder-hand line, -1 above. */
  elbow: 1 | -1;
  /**
   * How long the upper arm looks from the side (1 = full length). Below 1 when
   * the arm points out to the side, as at the bottom of a bench press.
   */
  armView?: number;
  /**
   * Set the arm by angles instead of a hand target, for moves that pivot at the
   * elbow (curls): the upper arm holds still and the forearm swings.
   */
  arm?: { upper: number; fore: number };
}

export type Implement = "barbell" | "dumbbell" | "kettlebell" | "cable" | "none";

export interface Scene {
  /** Fixed props drawn behind the figure. */
  bench?: { x: number; y: number; w: number; h: number };
  /** Cable runs from the hands to this anchor. */
  anchor?: Point;
  /** Implement sits on the shoulders (back squat) instead of in the hands. */
  onBack?: boolean;
}

export interface Pattern {
  start: Pose;
  end: Pose;
  /** Phase from start to end, then back. */
  phases: [string, string];
  /** Segment drawn in the accent colour: where the work is. */
  work: Array<"thigh" | "shin" | "torso" | "upperArm" | "forearm">;
  scene: Scene;
  /** Plain description of each key pose, for the text alternative. */
  describe: [string, string];
}

export interface Joints {
  ankle: Point;
  toe: Point;
  knee: Point;
  hip: Point;
  shoulder: Point;
  head: Point;
  elbow: Point;
  hand: Point;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
const step = (p: Point, len: number, deg: number): Point => ({
  x: p.x + len * Math.cos(rad(deg)),
  y: p.y - len * Math.sin(rad(deg)),
});

/** Two-joint reach from the shoulder to the hand target. */
function reach(shoulder: Point, target: Point, bend: 1 | -1, armView = 1): { elbow: Point; hand: Point } {
  const a = SEG.upperArm * armView;
  const b = SEG.forearm;
  let dx = target.x - shoulder.x;
  let dy = target.y - shoulder.y;
  let d = Math.hypot(dx, dy);
  const max = a + b - 0.01;
  // The reach test below allows for a foreshortened upper arm.
  if (d > max) {
    dx *= max / d;
    dy *= max / d;
    d = max;
  }
  const base = Math.atan2(dy, dx);
  const cos = (a * a + d * d - b * b) / (2 * a * d);
  const off = Math.acos(Math.max(-1, Math.min(1, cos)));
  // Screen y points down, so +off swings the elbow below the line.
  const ang = base + bend * off;
  const elbow = { x: shoulder.x + a * Math.cos(ang), y: shoulder.y + a * Math.sin(ang) };
  return { elbow, hand: { x: shoulder.x + dx, y: shoulder.y + dy } };
}

export function solve(p: Pose): Joints {
  let ankle: Point;
  let knee: Point;
  let hip: Point;
  if (p.root === "ankle") {
    ankle = p.at;
    knee = step(ankle, SEG.shin, p.shin);
    hip = step(knee, SEG.thigh, p.thigh);
  } else {
    hip = p.at;
    knee = step(hip, SEG.thigh, p.thigh);
    ankle = step(knee, SEG.shin, p.shin);
  }
  const shoulder = step(hip, SEG.torso, p.torso);
  const head = step(shoulder, SEG.neck + SEG.head, p.torso);
  const arm = p.arm
    ? (() => {
        const elbow = step(shoulder, SEG.upperArm, p.arm.upper);
        return { elbow, hand: step(elbow, SEG.forearm, p.arm.fore) };
      })()
    : reach(shoulder, { x: shoulder.x + p.hand.x, y: shoulder.y + p.hand.y }, p.elbow, p.armView);
  const toe = { x: ankle.x + SEG.foot, y: ankle.y };
  return { ankle, toe, knee, hip, shoulder, head, elbow: arm.elbow, hand: arm.hand };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Pose between start (t = 0) and end (t = 1). */
export function blend(a: Pose, b: Pose, t: number): Pose {
  return {
    ...a,
    at: { x: lerp(a.at.x, b.at.x, t), y: lerp(a.at.y, b.at.y, t) },
    shin: lerp(a.shin, b.shin, t),
    thigh: lerp(a.thigh, b.thigh, t),
    torso: lerp(a.torso, b.torso, t),
    hand: { x: lerp(a.hand.x, b.hand.x, t), y: lerp(a.hand.y, b.hand.y, t) },
    armView: lerp(a.armView ?? 1, b.armView ?? 1, t),
    arm:
      a.arm && b.arm
        ? { upper: lerp(a.arm.upper, b.arm.upper, t), fore: lerp(a.arm.fore, b.arm.fore, t) }
        : undefined,
  };
}

/** Mid-foot x for a standing pose (bar should sit over it). */
export const midFoot = (j: Joints) => j.ankle.x + SEG.foot * 0.4;

const STAND = { root: "ankle" as const, at: { x: 104, y: FLOOR_Y - 4 } };

export const PATTERNS = {
  /** Back squat: bar on the upper back, sit down and back, thighs to about parallel. */
  squat: {
    start: { ...STAND, shin: 90, thigh: 90, torso: 86, hand: { x: -6, y: 4 }, elbow: -1 },
    end: { ...STAND, shin: 62, thigh: 172, torso: 50, hand: { x: -6, y: 4 }, elbow: -1 },
    phases: ["Sit down and back", "Drive up"],
    work: ["thigh"],
    scene: { onBack: true },
    describe: [
      "Standing tall, bar across the upper back, feet flat.",
      "Hips down and back until the thighs are about level with the floor, knees over the toes, chest up, bar over the middle of the foot.",
    ],
  },
  /** Goblet squat: weight held at the chest, a more upright torso. */
  gobletSquat: {
    start: { ...STAND, shin: 90, thigh: 90, torso: 88, hand: { x: 14, y: 16 }, elbow: 1 },
    end: { ...STAND, shin: 58, thigh: 176, torso: 64, hand: { x: 14, y: 16 }, elbow: 1 },
    phases: ["Sit down between the knees", "Stand up"],
    work: ["thigh"],
    scene: {},
    describe: [
      "Standing, weight held against the chest, elbows down.",
      "Squatting deep with the torso upright and the weight still at the chest, knees tracking over the toes.",
    ],
  },
  /** Romanian deadlift: soft knees, hips back, bar slides down the thighs. */
  hinge: {
    start: { ...STAND, shin: 90, thigh: 92, torso: 90, hand: { x: 0, y: 60 }, elbow: 1 },
    end: { ...STAND, shin: 82, thigh: 128, torso: 32, hand: { x: -22, y: 56 }, elbow: 1 },
    phases: ["Push the hips back", "Squeeze the glutes and stand"],
    work: ["thigh"],
    scene: {},
    describe: [
      "Standing tall, bar or weights hanging against the thighs, knees soft.",
      "Hips pushed back with a flat back, knees barely bent, the weight close to the legs over the middle of the foot.",
    ],
  },
  /** Bench press: lower to the lower chest, forearms vertical, press back up. */
  bench: {
    start: {
      root: "hip",
      at: { x: 76, y: 116 },
      thigh: 212,
      shin: 270,
      torso: 0,
      hand: { x: -2, y: -56 },
      elbow: -1,
      armView: 0.9,
    },
    end: {
      root: "hip",
      at: { x: 76, y: 116 },
      thigh: 212,
      shin: 270,
      torso: 0,
      hand: { x: -12, y: -14 },
      elbow: -1,
      armView: 0.62,
    },
    phases: ["Lower to the chest", "Press up"],
    work: ["torso", "upperArm"],
    scene: { bench: { x: 54, y: 121, w: 96, h: 10 } },
    describe: [
      "Lying on the bench, feet on the floor, bar held over the shoulders with straight arms.",
      "Bar lowered to the lower chest, elbows under the bar, forearms vertical.",
    ],
  },
  /** Seated cable row: reach forward, then pull the handle to the lower ribs. */
  row: {
    start: {
      root: "hip",
      at: { x: 84, y: 156 },
      thigh: 6,
      shin: -12,
      torso: 78,
      hand: { x: 58, y: 20 },
      elbow: 1,
    },
    end: {
      root: "hip",
      at: { x: 84, y: 156 },
      thigh: 6,
      shin: -12,
      torso: 92,
      hand: { x: 14, y: 32 },
      elbow: 1,
    },
    phases: ["Pull to the ribs", "Reach forward"],
    work: ["upperArm", "torso"],
    scene: { bench: { x: 58, y: 160, w: 44, h: 8 }, anchor: { x: 224, y: 150 } },
    describe: [
      "Seated, knees soft, arms reaching forward to the handle, back long.",
      "Handle pulled to the lower ribs, chest up, elbows past the body, shoulders down.",
    ],
  },
  /** Lat pulldown: slight lean back, pull the bar to the upper chest. */
  pulldown: {
    start: {
      root: "hip",
      at: { x: 96, y: 142 },
      thigh: 2,
      shin: -88,
      torso: 100,
      hand: { x: 8, y: -60 },
      elbow: 1,
    },
    end: {
      root: "hip",
      at: { x: 96, y: 142 },
      thigh: 2,
      shin: -88,
      torso: 104,
      hand: { x: 18, y: 8 },
      elbow: 1,
    },
    phases: ["Pull the bar to the chest", "Let it rise slowly"],
    work: ["upperArm"],
    scene: { bench: { x: 72, y: 146, w: 40, h: 8 }, anchor: { x: 112, y: 8 } },
    describe: [
      "Seated with thighs under the pad, arms reaching up to the bar.",
      "Bar pulled to the upper chest with a small lean back, elbows driven down to the sides.",
    ],
  },
  /** Standing overhead press: bar from the collarbones to straight arms over the mid-foot. */
  overheadPress: {
    start: { ...STAND, shin: 90, thigh: 90, torso: 90, hand: { x: 13, y: 4 }, elbow: 1 },
    end: { ...STAND, shin: 90, thigh: 90, torso: 90, hand: { x: 12, y: -60 }, elbow: 1 },
    phases: ["Press overhead", "Lower to the collarbones"],
    work: ["upperArm"],
    scene: {},
    describe: [
      "Standing tall, bar resting at the collarbones, elbows a little in front of the bar.",
      "Bar pressed straight up until the arms are locked out over the middle of the foot, head through the arms.",
    ],
  },
  /** Curl: elbows stay at the sides while the forearms lift the weight. */
  curl: {
    start: {
      ...STAND,
      shin: 90,
      thigh: 90,
      torso: 90,
      hand: { x: 3, y: 61 },
      elbow: -1,
      arm: { upper: -86, fore: -84 },
    },
    end: {
      ...STAND,
      shin: 90,
      thigh: 90,
      torso: 90,
      hand: { x: 12, y: 6 },
      elbow: -1,
      arm: { upper: -82, fore: 64 },
    },
    phases: ["Curl up", "Lower slowly"],
    work: ["upperArm"],
    scene: {},
    describe: [
      "Standing, arms straight down, weight in front of the thighs.",
      "Weight curled up to the shoulders with the elbows kept at the sides.",
    ],
  },
  /** Bent-over row: hinge held, bar pulled from straight arms to the lower ribs. */
  bentRow: {
    start: { ...STAND, shin: 80, thigh: 125, torso: 32, hand: { x: -14, y: 60 }, elbow: 1 },
    end: { ...STAND, shin: 80, thigh: 125, torso: 32, hand: { x: -34, y: 22 }, elbow: 1 },
    phases: ["Row to the ribs", "Lower with control"],
    work: ["upperArm", "torso"],
    scene: {},
    describe: [
      "Hinged forward with a flat back and soft knees, bar hanging below the shoulders.",
      "Bar pulled to the lower ribs with the back still flat and the elbows driven back.",
    ],
  },
} satisfies Record<string, Pattern>;

export type PatternKey = keyof typeof PATTERNS;

export interface Demo {
  pattern: PatternKey;
  implement: Implement;
}

/** Exercises with a checked demonstration. Everything else shows the muscle diagram. */
export const DEMOS: Record<string, Demo> = {
  "barbell-back-squat": { pattern: "squat", implement: "barbell" },
  "goblet-squat": { pattern: "gobletSquat", implement: "dumbbell" },
  "romanian-deadlift": { pattern: "hinge", implement: "barbell" },
  "dumbbell-romanian-deadlift": { pattern: "hinge", implement: "dumbbell" },
  "barbell-bench-press": { pattern: "bench", implement: "barbell" },
  "dumbbell-bench-press": { pattern: "bench", implement: "dumbbell" },
  "seated-cable-row": { pattern: "row", implement: "cable" },
  "lat-pulldown": { pattern: "pulldown", implement: "cable" },
  "barbell-overhead-press": { pattern: "overheadPress", implement: "barbell" },
  "barbell-curl": { pattern: "curl", implement: "barbell" },
  "dumbbell-curl": { pattern: "curl", implement: "dumbbell" },
  "hammer-curl": { pattern: "curl", implement: "dumbbell" },
  "barbell-row": { pattern: "bentRow", implement: "barbell" },
};

export function demoFor(exerciseId: string): (Demo & { def: Pattern }) | null {
  const d = DEMOS[exerciseId];
  return d ? { ...d, def: PATTERNS[d.pattern] as Pattern } : null;
}
