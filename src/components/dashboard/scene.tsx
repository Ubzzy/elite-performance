"use client";

import * as React from "react";
import { createPortal } from "react-dom";

import { planDayFor } from "@/lib/domain/training";
import type { TrainingPlan } from "@/lib/types";

/**
 * The dashboard's scene: a dark, side-lit gym photo behind the top of the page,
 * graded in the brand's ember colours and matched to the day (training or rest).
 * Decorative (aria-hidden): the panels over it carry the words.
 *
 * Rendered into the app shell's #dashboard-scene slot so it can sit behind the
 * header, full width, while the dashboard's own content stays in flow. Photo
 * credits and licences: docs/CREDITS.md.
 */

/** Tells the dashboard's panels they sit over the scene (glass, no small figure). */
export const SceneContext = React.createContext(false);
export const useInScene = () => React.useContext(SceneContext);

export type SceneMood = "training" | "rest" | "idle";
export type ScenePhoto = "push" | "rest";

export interface SceneState {
  mood: SceneMood;
  photo: ScenePhoto;
}

/** Where each photo's subject sits, so a narrow phone crop keeps it in view. */
const PHOTO_POSITION: Record<ScenePhoto, string> = {
  // A lifter in silhouette on a bench by a window, lit from the upper left.
  push: "62% 42%",
  // An empty gym with one strip light running into the distance.
  rest: "58% 50%",
};

/**
 * What the scene shows today. Only the push and rest photos exist so far, so
 * every training day uses the push photo until pull and legs photos are added.
 */
export function sceneFor(plan: TrainingPlan | null, now: Date, inProgressDayKey?: string | null): SceneState {
  if (!plan) return { mood: "idle", photo: "rest" };
  const day =
    (inProgressDayKey && plan.days.find((d) => d.key === inProgressDayKey)) || planDayFor(plan, now);
  if (day?.kind === "training") return { mood: "training", photo: "push" };
  return { mood: "rest", photo: "rest" };
}

const noSubscribe = () => () => undefined;

export function DashboardScene({ state }: { state: SceneState }) {
  const slot = React.useSyncExternalStore(
    noSubscribe,
    () => document.getElementById("dashboard-scene"),
    () => null,
  );
  if (!slot) return null;
  return createPortal(<ScenePhotoLayer state={state} />, slot);
}

export function ScenePhotoLayer({ state }: { state: SceneState }) {
  return (
    <div aria-hidden="true" className="absolute inset-0" data-scene={state.mood}>
      {/* The slot fixes the box, so the photo arriving moves nothing on the page. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- a pre-sized webp in the offline cache; next/image adds nothing here */}
      <img
        src={`/scene/${state.photo}-800.webp`}
        srcSet={`/scene/${state.photo}-800.webp 800w, /scene/${state.photo}-1600.webp 1600w`}
        sizes="100vw"
        alt=""
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover"
        style={{ objectPosition: PHOTO_POSITION[state.photo] }}
      />
      {/* Calm the top for the header and greeting, and fade into the page at the bottom. */}
      <div className="absolute inset-0" style={{ background: "var(--scene-veil)" }} />
    </div>
  );
}
