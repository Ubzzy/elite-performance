"use client";

import * as React from "react";
import { createPortal } from "react-dom";

import { getExercise, scheduledDayFor } from "@/lib/domain/training";
import type { MuscleGroup, PlanDay, TrainingPlan, WeekChange } from "@/lib/types";

/**
 * The dashboard's scene: a dark, side-lit gym photo behind the top of the page,
 * graded in the brand's ember colours and matched to the day (training or rest).
 * Decorative (aria-hidden): the panels over it carry the words.
 *
 * Rendered into the app shell's #page-scene slot so it can sit behind the
 * header, full width, while the dashboard's own content stays in flow. Photo
 * credits and licences: docs/CREDITS.md.
 */

/** Tells the dashboard's panels they sit over the scene (glass, no small figure). */
export const SceneContext = React.createContext(false);
export const useInScene = () => React.useContext(SceneContext);

export type SceneMood = "training" | "rest" | "idle";
export type ScenePhoto = "push" | "pull" | "legs" | "rest";

export interface SceneState {
  mood: SceneMood;
  photo: ScenePhoto;
}

/**
 * How each photo sits in the hero. On phones the photo starts `top` px down and
 * fades in, so the lifter lands in the gap between the greeting and the first
 * panel, never under the words. From the lg breakpoint the photo fills the right
 * side and fades in from the left, where the greeting is.
 */
const PHOTO_LAYOUT: Record<ScenePhoto, { top: number; phone: string; desktop: string }> = {
  // An overhead press seen from behind: the bar and plates over the shoulders.
  push: { top: 120, phone: "58% 50%", desktop: "55% 50%" },
  // A pull-up seen from behind, on an orange bar, lit from the side.
  pull: { top: 150, phone: "45% 50%", desktop: "50% 50%" },
  // A back squat seen from behind: the bar on the back, a loaded rack beside it.
  legs: { top: 120, phone: "40% 26%", desktop: "50% 35%" },
  // An empty gym with one strip light running into the distance.
  rest: { top: 0, phone: "58% 50%", desktop: "58% 50%" },
};

const PUSH_MUSCLES = new Set<MuscleGroup>(["chest", "front_delts", "side_delts", "triceps"]);
const PULL_MUSCLES = new Set<MuscleGroup>(["lats", "upper_back", "rear_delts", "biceps", "traps"]);
const LEG_MUSCLES = new Set<MuscleGroup>([
  "quads",
  "hamstrings",
  "glutes",
  "calves",
  "abductors",
  "adductors",
]);

/**
 * Which photo fits a training day. The built-in plans name their days (push,
 * pull, legs, lower, chest, back); any other day, an edited one, an upper day
 * or a full-body day, goes by where most of its working sets land.
 */
export function photoForDay(day: PlanDay): Exclude<ScenePhoto, "rest"> {
  const key = day.key.toLowerCase();
  if (/^(push|chest)/.test(key)) return "push";
  if (/^(pull|back)/.test(key)) return "pull";
  if (/^(legs|lower)/.test(key)) return "legs";
  const sets = { push: 0, pull: 0, legs: 0 };
  for (const planned of day.exercises) {
    const muscle = getExercise(planned.exerciseId)?.primaryMuscles[0];
    if (!muscle) continue;
    if (PUSH_MUSCLES.has(muscle)) sets.push += planned.sets;
    else if (PULL_MUSCLES.has(muscle)) sets.pull += planned.sets;
    else if (LEG_MUSCLES.has(muscle)) sets.legs += planned.sets;
  }
  if (sets.legs >= sets.push && sets.legs >= sets.pull) return "legs";
  return sets.pull > sets.push ? "pull" : "push";
}

/** What the scene shows today: the day's kind of lifting, or the quiet gym on rest days and with no plan. */
export function sceneFor(
  plan: TrainingPlan | null,
  now: Date,
  inProgressDayKey?: string | null,
  weekChanges?: WeekChange[],
): SceneState {
  if (!plan) return { mood: "idle", photo: "rest" };
  const day =
    (inProgressDayKey && plan.days.find((d) => d.key === inProgressDayKey)) ||
    scheduledDayFor(plan, now, weekChanges);
  if (day?.kind === "training") return { mood: "training", photo: photoForDay(day) };
  return { mood: "rest", photo: "rest" };
}

const noSubscribe = () => () => undefined;

/**
 * Draws the scene into the app shell's slot. `offset` moves the photo further
 * down on phones, for a page with more text over the top (the training plan's
 * tabs and title).
 */
export function PageScene({
  state,
  offset = 0,
  veilEnd,
}: {
  /** Null while the page doesn't know the day yet: the dark base shows, and no photo is fetched twice. */
  state: SceneState | null;
  offset?: number;
  /** On phones, keep the top dark down to this many px, for text that runs lower than the dashboard's. */
  veilEnd?: number;
}) {
  const slot = React.useSyncExternalStore(
    noSubscribe,
    () => document.getElementById("page-scene"),
    () => null,
  );
  if (!slot) return null;
  return createPortal(<ScenePhotoLayer state={state} offset={offset} veilEnd={veilEnd} />, slot);
}

export function ScenePhotoLayer({
  state,
  offset = 0,
  veilEnd,
}: {
  state: SceneState | null;
  offset?: number;
  veilEnd?: number;
}) {
  const layout = PHOTO_LAYOUT[state?.photo ?? "rest"];
  const vars = {
    // The quiet rest photo has no one in it, so it can start at the top.
    "--scene-photo-top": `${layout.top > 0 ? layout.top + offset : 0}px`,
    "--scene-photo-pos": layout.phone,
    "--scene-photo-pos-lg": layout.desktop,
  } as React.CSSProperties;
  return (
    <div aria-hidden="true" className="scene-base absolute inset-0" data-scene={state?.mood} style={vars}>
      {/* The slot fixes the box, so the photo arriving moves nothing on the page. */}
      {state ? (
        <div className="scene-photo absolute inset-x-0 bottom-0">
          {/* eslint-disable-next-line @next/next/no-img-element -- a pre-sized webp in the offline cache; next/image adds nothing here */}
          <img
            src={`/scene/${state.photo}-800.webp`}
            fetchPriority="high"
            srcSet={`/scene/${state.photo}-800.webp 800w, /scene/${state.photo}-1600.webp 1600w`}
            sizes="(min-width: 1024px) 66vw, 100vw"
            alt=""
            decoding="async"
            className="h-full w-full object-cover"
          />
        </div>
      ) : null}
      {/* Calm the top for the header and greeting, and fade into the page at the bottom. */}
      <div className="absolute inset-0" style={{ background: "var(--scene-veil)" }} />
      {veilEnd ? (
        <div
          className="absolute inset-0 lg:hidden"
          style={{
            background: `linear-gradient(180deg, rgb(12 11 10 / 0) 0, rgb(12 11 10 / 0.55) 180px, rgb(12 11 10 / 0.55) ${veilEnd - 50}px, rgb(12 11 10 / 0) ${veilEnd}px)`,
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * A small crop of a day's photo for a row in a list (the training week),
 * centred on its subject. Loaded lazily; about 6 KB each.
 */
export function photoThumb(photo: ScenePhoto): string {
  return `/scene/${photo}-thumb.webp`;
}
