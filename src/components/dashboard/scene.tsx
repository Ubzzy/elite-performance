"use client";

import * as React from "react";
import { createPortal } from "react-dom";

import { ANATOMY, VIEWBOX, type MapView } from "@/components/muscle-map/anatomy";
import { viewsShowing } from "@/components/muscle-map/muscle-map";
import { getExercise, planDayFor } from "@/lib/domain/training";
import type { MuscleGroup, PlanDay, SessionWithSets, TrainingPlan } from "@/lib/types";

/**
 * The dashboard's scene: the body figure drawn large and cropped behind the
 * top of the page, lit from the upper left, with today's muscles as the light
 * source. On a rest day the light is calmer and the muscles still recovering
 * glow faintly. Decorative (aria-hidden): the panels over it carry the words.
 *
 * Rendered into the app shell's #dashboard-scene slot so it can sit behind
 * the header, full width, while the dashboard's own content stays in flow.
 */

/** Tells the dashboard's panels they sit over the scene (glass, no small figure). */
export const SceneContext = React.createContext(false);
export const useInScene = () => React.useContext(SceneContext);

export type SceneMood = "training" | "rest" | "idle";

export interface SceneState {
  mood: SceneMood;
  /** Muscles lit as the light source (today's main muscles, or those recovering). */
  hot: MuscleGroup[];
  /** Muscles lit less (secondary today). */
  warm: MuscleGroup[];
}

/** Rough height of each muscle on the 200 × 440 figure, to aim the crop and the light. */
const MUSCLE_Y: Partial<Record<MuscleGroup, number>> = {
  traps: 78,
  front_delts: 96,
  side_delts: 94,
  rear_delts: 96,
  upper_chest: 102,
  chest: 114,
  biceps: 140,
  triceps: 140,
  lats: 140,
  upper_back: 118,
  lower_back: 186,
  forearms: 190,
  abs: 165,
  obliques: 168,
  glutes: 214,
  abductors: 222,
  adductors: 262,
  quads: 270,
  hamstrings: 282,
  calves: 362,
};

function musclesOf(day: PlanDay) {
  const primary = new Set<MuscleGroup>();
  const secondary = new Set<MuscleGroup>();
  for (const pe of day.exercises) {
    const ex = getExercise(pe.exerciseId);
    ex?.primaryMuscles.forEach((m) => primary.add(m));
    ex?.secondaryMuscles.forEach((m) => secondary.add(m));
  }
  primary.forEach((m) => secondary.delete(m));
  return { primary: [...primary], secondary: [...secondary] };
}

/** Muscles worked in sessions finished in the last three days: what is still recovering. */
export function recoveringMuscles(sessions: SessionWithSets[], now: Date): MuscleGroup[] {
  const since = now.getTime() - 72 * 3600_000;
  const out = new Set<MuscleGroup>();
  for (const s of sessions) {
    const done = s.session.completedAt ? Date.parse(s.session.completedAt) : NaN;
    if (!(done >= since)) continue;
    for (const set of s.sets) {
      if (!set.completed || set.isWarmup) continue;
      getExercise(set.exerciseId)?.primaryMuscles.forEach((m) => out.add(m));
    }
  }
  return [...out];
}

/** What the scene shows today. */
export function sceneFor(
  plan: TrainingPlan | null,
  sessions: SessionWithSets[],
  now: Date,
  inProgressDayKey?: string | null,
): SceneState {
  if (!plan) return { mood: "idle", hot: [], warm: [] };
  const day =
    (inProgressDayKey && plan.days.find((d) => d.key === inProgressDayKey)) || planDayFor(plan, now);
  if (day?.kind === "training") {
    const { primary, secondary } = musclesOf(day);
    return { mood: "training", hot: primary, warm: secondary };
  }
  return { mood: "rest", hot: recoveringMuscles(sessions, now), warm: [] };
}

/** Front or back: whichever shows more of the lit muscles. */
function bestView(hot: MuscleGroup[]): MapView {
  let front = 0;
  let back = 0;
  for (const m of hot) {
    const v = viewsShowing(m);
    if (v.includes("front")) front += 1;
    if (v.includes("back")) back += 1;
  }
  return back > front ? "back" : "front";
}

// The scene's own drawing space; the figure is scaled and cropped inside it.
const W = 390;
const H = 460;
const SCALE = 1.74;

const noSubscribe = () => () => undefined;

export function DashboardScene({ state }: { state: SceneState }) {
  const slot = React.useSyncExternalStore(
    noSubscribe,
    () => document.getElementById("dashboard-scene"),
    () => null,
  );
  if (!slot) return null;
  return createPortal(<SceneArt state={state} />, slot);
}

export function SceneArt({ state }: { state: SceneState }) {
  const uid = React.useId().replace(/:/g, "");
  const id = (name: string) => `${uid}-${name}`;
  const view = bestView(state.hot);
  const regions = ANATOMY[view];
  const hot = new Set(state.hot);
  const warm = new Set(state.warm);
  const lit = regions.filter((r) => hot.has(r.muscle));
  const soft = regions.filter((r) => warm.has(r.muscle));

  // Aim the crop so the light source sits a little above the middle of the scene.
  const ys = state.hot.map((m) => MUSCLE_Y[m]).filter((y): y is number => y !== undefined);
  const focusY = ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : 130;
  const ty = Math.min(40, Math.max(H - VIEWBOX.height * SCALE, H * 0.5 - focusY * SCALE));
  // Right of centre, cropped by the edge: the left side stays calm for the greeting.
  const tx = W - VIEWBOX.width * SCALE * 0.7;
  const lightX = tx + 100 * SCALE;
  const lightY = ty + focusY * SCALE;
  const rest = state.mood === "rest";

  return (
    <div aria-hidden="true" className="absolute inset-0" data-scene={state.mood}>
      {/* Ambient light, full width: the room the figure stands in. */}
      <div
        className="absolute inset-0"
        style={{
          background: rest
            ? "radial-gradient(70% 60% at 78% 38%, var(--scene-rest-ambient), transparent 70%), radial-gradient(60% 50% at 8% 0%, var(--scene-cool), transparent 70%)"
            : state.mood === "training"
              ? "radial-gradient(60% 55% at 76% 40%, var(--scene-ambient), transparent 72%), radial-gradient(50% 45% at 6% 0%, var(--scene-sky), transparent 70%)"
              : "radial-gradient(60% 50% at 76% 36%, var(--scene-rest-ambient), transparent 70%)",
        }}
      />
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMaxYMid slice"
        className="absolute inset-y-0 right-0 h-full w-full max-w-[760px]"
      >
        <defs>
          {/* Skin: lit from the upper left, falling into shadow on the right. */}
          <linearGradient id={id("skin")} x1="0" y1="0" x2="1" y2="0.35">
            <stop offset="0" style={{ stopColor: "var(--scene-skin-lit)" }} />
            <stop offset="0.5" style={{ stopColor: "var(--scene-skin-mid)" }} />
            <stop offset="1" style={{ stopColor: "var(--scene-skin-dark)" }} />
          </linearGradient>
          {/* Volume: a top-down falloff laid over every muscle. */}
          <linearGradient id={id("volume")} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.07" />
            <stop offset="0.55" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.28" />
          </linearGradient>
          {/* Rim light on the lit edge of the silhouette. */}
          <linearGradient id={id("rim")} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" style={{ stopColor: "var(--scene-rim)" }} stopOpacity="0.85" />
            <stop offset="0.42" style={{ stopColor: "var(--scene-rim)" }} stopOpacity="0" />
          </linearGradient>
          {/* The working muscles: hot at the centre, deep ember at the edges. */}
          <radialGradient id={id("hot")} cx="0.45" cy="0.35" r="0.75">
            <stop offset="0" style={{ stopColor: "var(--scene-hot-1)" }} />
            <stop offset="0.5" style={{ stopColor: "var(--scene-hot-2)" }} />
            <stop offset="1" style={{ stopColor: "var(--scene-hot-3)" }} />
          </radialGradient>
          <filter id={id("soft")} x="-5%" y="-5%" width="110%" height="110%">
            <feGaussianBlur stdDeviation="0.55" />
          </filter>
          <filter id={id("glow")} x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
          <filter id={id("spill")} x="-150%" y="-150%" width="400%" height="400%">
            <feGaussianBlur stdDeviation="22" />
          </filter>
          <radialGradient id={id("pool")} cx={lightX} cy={lightY} r="190" gradientUnits="userSpaceOnUse">
            <stop offset="0" style={{ stopColor: "var(--scene-hot-2)" }} stopOpacity={rest ? 0.12 : 0.3} />
            <stop offset="1" style={{ stopColor: "var(--scene-hot-2)" }} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Light pooling around the working muscles, behind the body. */}
        {state.hot.length ? (
          <circle cx={lightX} cy={lightY} r="190" fill={`url(#${id("pool")})`} className="scene-breathe" />
        ) : null}

        <g transform={`translate(${tx} ${ty}) scale(${SCALE})`}>
          {/* Silhouette, then every muscle shaded with seams between them. */}
          {ANATOMY.outline[view].map((d, i) => (
            <path key={`o${i}`} d={d} fill={`url(#${id("skin")})`} />
          ))}
          {ANATOMY.details[view].map((d, i) => (
            <path key={`d${i}`} d={d} style={{ fill: "var(--scene-detail)" }} opacity="0.7" />
          ))}
          {regions.map((r) => (
            <path key={r.id} d={r.d} fill={`url(#${id("skin")})`} />
          ))}
          {/* Seams between muscles, softened so they read as shadow rather than lines. */}
          <g filter={`url(#${id("soft")})`} style={{ opacity: "var(--scene-seam-opacity)" }}>
            {regions.map((r) => (
              <path
                key={`e${r.id}`}
                d={r.d}
                fill="none"
                style={{ stroke: "var(--scene-seam)" }}
                strokeWidth={0.9}
                strokeLinejoin="round"
              />
            ))}
          </g>
          {regions.map((r) => (
            <path key={`v${r.id}`} d={r.d} fill={`url(#${id("volume")})`} />
          ))}

          {/* Secondary muscles: a low warm light. */}
          {soft.map((r) => (
            <path
              key={`s${r.id}`}
              d={r.d}
              style={{ fill: "var(--scene-hot-2)" }}
              opacity={0.32}
              strokeWidth={0.7}
            />
          ))}

          {/* Light spilling onto the body around the working muscles. */}
          <g className="scene-breathe">
            <g
              filter={`url(#${id("spill")})`}
              style={{
                mixBlendMode: "var(--scene-glow-blend)" as React.CSSProperties["mixBlendMode"],
                opacity: `calc(var(--scene-glow-strength) * ${rest ? 0.35 : 0.75})`,
              }}
            >
              {lit.map((r) => (
                <path key={`p${r.id}`} d={r.d} style={{ fill: "var(--scene-hot-2)" }} />
              ))}
            </g>
          </g>
          {/* The light source itself. */}
          <g opacity={rest ? 0.42 : 1}>
            {lit.map((r) => (
              <path
                key={`h${r.id}`}
                d={r.d}
                fill={`url(#${id("hot")})`}
                style={{ stroke: "var(--scene-hot-3)" }}
                strokeWidth={0.5}
              />
            ))}
          </g>
          <g className="scene-breathe">
            <g
              filter={`url(#${id("glow")})`}
              style={{
                mixBlendMode: "var(--scene-glow-blend)" as React.CSSProperties["mixBlendMode"],
                opacity: `calc(var(--scene-glow-strength) * ${rest ? 0.3 : 0.7})`,
              }}
            >
              {lit.map((r) => (
                <path key={`g${r.id}`} d={r.d} style={{ fill: "var(--scene-hot-1)" }} />
              ))}
            </g>
          </g>

          {/* Rim light along the lit edge. */}
          {ANATOMY.outline[view].map((d, i) => (
            <path
              key={`r${i}`}
              d={d}
              fill="none"
              stroke={`url(#${id("rim")})`}
              strokeWidth={1.1}
              strokeLinejoin="round"
            />
          ))}
        </g>
      </svg>
      {/* Keep the left side calm for the greeting, and fade into the page at the bottom. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg, var(--scene-veil) 0%, color-mix(in oklab, var(--scene-veil) 70%, transparent) 38%, transparent 66%), linear-gradient(180deg, transparent 50%, var(--background) 96%)",
        }}
      />
    </div>
  );
}
