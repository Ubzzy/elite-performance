/**
 * The app's name and contact details, in one place, so a rename or a new
 * support address is one edit (docs, icons and the share image aside).
 */
export const APP_NAME = "ELITE PERFORMANCE";
/** The wordmark: a large first line and a small second one (empty for a one-word name). */
export const WORDMARK = { main: "ELITE", sub: "PERFORMANCE" } as const;
/** Short name under the home-screen icon. */
export const APP_SHORT_NAME = "ELITE";

/** Who runs the app; privacy questions go to this person. */
export const OPERATOR_NAME = "Ubaid Delawala";
/** Public support address. Empty until it's chosen; pages say so instead of showing a wrong one. */
export const SUPPORT_EMAIL: string = "";

/** The live site. The visitor counter runs only here, never in dev, CI, tests or previews. */
export const LIVE_HOST = "elite-performance-ashy.vercel.app";
