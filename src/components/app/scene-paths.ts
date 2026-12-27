/**
 * Pages that draw a photo scene behind their top: the dashboard (about today, a
 * tall scene) and the training plan (about the week, a shorter one). The app
 * shell sizes the scene's slot from this, and the top bar and demo strip turn
 * to glass over it.
 */
export type SceneKind = "dashboard" | "training";

export function sceneKind(pathname: string): SceneKind | null {
  if (pathname === "/app") return "dashboard";
  if (pathname === "/app/training") return "training";
  return null;
}
