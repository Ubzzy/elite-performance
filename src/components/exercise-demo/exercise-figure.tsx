import {
  type Implement,
  type Joints,
  type Pattern,
  type Point,
  solve,
  type Pose,
} from "@/lib/training/demos";
import { cn } from "@/lib/utils";

/** Stroke widths per segment, chosen to read like the body diagram's silhouettes. */
const WIDTH = { torso: 19, thigh: 15, shin: 12, upperArm: 11, forearm: 9, foot: 6 } as const;
type Seg = keyof typeof WIDTH;

const SEGMENTS: Array<[Seg, keyof Joints, keyof Joints]> = [
  ["foot", "ankle", "toe"],
  ["shin", "ankle", "knee"],
  ["thigh", "knee", "hip"],
  ["torso", "hip", "shoulder"],
  ["upperArm", "shoulder", "elbow"],
  ["forearm", "elbow", "hand"],
];

const FILL = "var(--surface-3)";
const EDGE = "var(--border-strong)";
const WORK = "color-mix(in oklab, var(--accent) 78%, var(--surface-3))";

function Limb({ a, b, w, work }: { a: Point; b: Point; w: number; work: boolean }) {
  return (
    <g>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={EDGE} strokeWidth={w + 2.5} strokeLinecap="round" />
      <line
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        stroke={work ? WORK : FILL}
        strokeWidth={w}
        strokeLinecap="round"
      />
    </g>
  );
}

function Weight({ at, implement }: { at: Point; implement: Implement }) {
  if (implement === "barbell")
    return (
      <g>
        <circle cx={at.x} cy={at.y} r={15} fill="var(--surface-2)" stroke="var(--accent)" strokeWidth={3.5} />
        <circle cx={at.x} cy={at.y} r={3} fill="var(--accent)" />
      </g>
    );
  if (implement === "dumbbell" || implement === "kettlebell")
    return <rect x={at.x - 8} y={at.y - 6} width={16} height={12} rx={3} fill="var(--accent)" />;
  if (implement === "cable")
    return <rect x={at.x - 3} y={at.y - 8} width={6} height={16} rx={2} fill="var(--accent)" />;
  return null;
}

export interface ExerciseFigureProps {
  pattern: Pattern;
  pose: Pose;
  implement: Implement;
  className?: string;
  /** Accessible name; leave out when a caption beside it says the same. */
  label?: string;
}

/** One side-view frame of a movement, in the same drawing style as the body diagram. */
export function ExerciseFigure({ pattern, pose, implement, className, label }: ExerciseFigureProps) {
  const j = solve(pose);
  const work = new Set<string>(pattern.work);
  const scene = pattern.scene;
  const bar = scene.onBack ? { x: j.shoulder.x - 3, y: j.shoulder.y - 2 } : j.hand;
  return (
    <svg
      viewBox="0 0 240 200"
      className={cn("block h-auto w-full", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <line x1={8} y1={187} x2={232} y2={187} stroke="var(--border)" strokeWidth={2} strokeLinecap="round" />
      {scene.bench ? (
        <rect
          x={scene.bench.x}
          y={scene.bench.y}
          width={scene.bench.w}
          height={scene.bench.h}
          rx={3}
          fill="var(--surface-2)"
          stroke={EDGE}
          strokeWidth={1.5}
        />
      ) : null}
      {scene.anchor ? (
        <line
          x1={j.hand.x}
          y1={j.hand.y}
          x2={scene.anchor.x}
          y2={scene.anchor.y}
          stroke="var(--subtle)"
          strokeWidth={1.5}
          strokeDasharray="3 3"
        />
      ) : null}
      {SEGMENTS.map(([seg, a, b]) => (
        <Limb key={seg} a={j[a]} b={j[b]} w={WIDTH[seg]} work={work.has(seg)} />
      ))}
      <circle cx={j.head.x} cy={j.head.y} r={10} fill={FILL} stroke={EDGE} strokeWidth={1.5} />
      <Weight at={bar} implement={implement} />
    </svg>
  );
}
