/**
 * Anatomical figure for the muscle map.
 *
 * Original artwork authored for ELITE PERFORMANCE: a stylized athletic figure
 * in a 200 x 440 viewBox per view. Every shape is drawn once for the viewer's
 * left half and mirrored across x = 100, so the figure is exactly symmetric.
 * Only absolute M / L / C / Q / Z commands are used, which keeps mirroring a
 * pure coordinate transform.
 *
 * Layers (back to front):
 *  - outline:  the non-selectable silhouette (body halves and head).
 *  - details:  non-selectable anatomy for context (hands, feet, kneecaps,
 *              tibialis, tendons) drawn in a neutral tone.
 *  - regions:  the selectable muscle shapes, one or more per MuscleGroup.
 *
 * Sides are anatomical: in the front view the viewer's left is the figure's
 * right; in the back view the viewer's left is the figure's left.
 */
import type { MuscleGroup } from "@/lib/types";

export const VIEWBOX = { width: 200, height: 440 } as const;

export type MapView = "front" | "back";

export interface Region {
  id: string;
  muscle: MuscleGroup;
  side: "left" | "right" | "center";
  d: string;
}

export interface Anatomy {
  front: Region[];
  back: Region[];
  outline: { front: string[]; back: string[] };
  details: { front: string[]; back: string[] };
}

// ---------------------------------------------------------------------------
// Mirroring helpers
// ---------------------------------------------------------------------------

const TOKEN = /([MLCQZ])|(-?\d*\.?\d+(?:e-?\d+)?)/gi;

function fmt(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/** Mirror an absolute M/L/C/Q/Z path across the vertical centre line x = 100. */
export function mirrorPath(d: string): string {
  const out: string[] = [];
  let xNext = true;
  for (const match of d.matchAll(TOKEN)) {
    const [, cmd, num] = match;
    if (cmd) {
      out.push(cmd.toUpperCase());
      xNext = true;
      continue;
    }
    const n = Number(num);
    out.push(xNext ? fmt(VIEWBOX.width - n) : fmt(n));
    xNext = !xNext;
  }
  // Re-join as "M x y C x y, x y, x y" style (commas are optional in SVG).
  return out.join(" ").replace(/\s+/g, " ").trim();
}

function tidy(d: string): string {
  return d.replace(/\s+/g, " ").trim();
}

interface HalfShape {
  key: string;
  muscle: MuscleGroup;
  d: string;
}

/** Expand viewer-left shapes into symmetric left/right regions. */
function symmetric(view: MapView, shapes: HalfShape[]): Region[] {
  // Viewer-left is the figure's right in the front view, left in the back view.
  const viewerLeft: Region["side"] = view === "front" ? "right" : "left";
  const viewerRight: Region["side"] = view === "front" ? "left" : "right";
  const regions: Region[] = [];
  for (const s of shapes) {
    regions.push({ id: `${view}-${s.key}-${viewerLeft}`, muscle: s.muscle, side: viewerLeft, d: tidy(s.d) });
    regions.push({
      id: `${view}-${s.key}-${viewerRight}`,
      muscle: s.muscle,
      side: viewerRight,
      d: mirrorPath(s.d),
    });
  }
  return regions;
}

function both(d: string): string[] {
  return [tidy(d), mirrorPath(d)];
}

type Pt = [number, number];
interface Seg {
  cmd: "L" | "C" | "Q";
  pts: Pt[];
}

/** Parse an open absolute path (one M, then L/C/Q segments) into a start point and segments. */
function parseOpen(d: string): { start: Pt; segs: Seg[] } {
  const tokens = [...d.matchAll(TOKEN)].map((m) => m[1] ?? Number(m[2]));
  let i = 0;
  let start: Pt = [0, 0];
  const segs: Seg[] = [];
  let cmd = "";
  while (i < tokens.length) {
    const t = tokens[i];
    if (typeof t === "string") {
      cmd = t.toUpperCase();
      i++;
      continue;
    }
    const count = cmd === "C" ? 3 : cmd === "Q" ? 2 : 1;
    const pts: Pt[] = [];
    for (let k = 0; k < count; k++) {
      pts.push([Number(tokens[i]), Number(tokens[i + 1])]);
      i += 2;
    }
    if (cmd === "M") start = pts[0];
    else segs.push({ cmd: cmd as Seg["cmd"], pts });
  }
  return { start, segs };
}

function segText(s: Seg): string {
  return `${s.cmd} ${s.pts.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join(", ")}`;
}

/**
 * Close a left-half contour that starts and ends on the midline into one
 * symmetric outline: the half itself, then its mirror image traversed backwards.
 * One path means no seam down the middle when it is stroked.
 */
function closeSymmetric(openHalf: string): string {
  const { start, segs } = parseOpen(openHalf);
  const mirror = (p: Pt): Pt => [VIEWBOX.width - p[0], p[1]];
  const out: string[] = [`M ${fmt(start[0])} ${fmt(start[1])}`, ...segs.map(segText)];
  // Walk the mirrored segments in reverse order.
  for (let k = segs.length - 1; k >= 0; k--) {
    const seg = segs[k];
    const from = k === 0 ? start : segs[k - 1].pts[segs[k - 1].pts.length - 1];
    const ctrl = seg.pts.slice(0, -1).reverse().map(mirror);
    out.push(segText({ cmd: seg.cmd, pts: [...ctrl, mirror(from)] }));
  }
  out.push("Z");
  return out.join(" ");
}

// ---------------------------------------------------------------------------
// Silhouette (shared by both views)
// ---------------------------------------------------------------------------

/** Left half of the body below the head, from the midline under the chin to the crotch. */
const BODY_HALF = `
  M 100 48 L 91.5 48
  C 91 56, 90 62, 88 66
  C 82 70, 72 73, 62 76
  C 50 78, 41.5 86, 39.5 98
  C 37.5 110, 36 125, 34 139
  C 32.5 149, 31 157, 30 166
  C 27 178, 25 192, 25.5 206
  C 26 216, 27.5 226, 28 234
  C 25 242, 22.5 253, 24.5 263
  C 26 270, 30 275, 34.5 273
  C 39 271, 40.5 262, 40.5 253
  C 40.5 246, 40 240, 40.5 234
  C 42.5 222, 46 208, 49.5 196
  C 51.5 186, 53.5 176, 55 168
  C 57 158, 59 146, 60.5 136
  C 61.5 128, 62.5 122, 63.5 117
  C 65.5 132, 67 150, 68 168
  C 69 180, 70 192, 69.5 204
  C 69 214, 66.5 224, 65 234
  C 62.5 250, 61.5 266, 62.5 282
  C 63.5 300, 66.5 318, 69.5 334
  C 70 342, 69 350, 67.5 358
  C 65.5 370, 66.5 384, 71.5 396
  C 74.5 402, 77 408, 78 412
  C 75.5 418, 73.5 424, 75.5 428
  C 79.5 431.5, 90 431.5, 94 428
  C 96 424, 94.5 418, 92.5 412
  C 93 402, 95.5 392, 96.5 380
  C 97.5 368, 95.5 356, 93.5 348
  C 93.5 336, 96 322, 97 306
  C 98 290, 99 270, 99.2 252
  C 99.4 249, 99.8 247, 100 246`;

const HEAD = `
  M 100 8
  C 111 8, 118.5 17, 118.5 30
  C 118.5 42, 113.5 52, 106 56.5
  C 103 58.5, 97 58.5, 94 56.5
  C 86.5 52, 81.5 42, 81.5 30
  C 81.5 17, 89 8, 100 8 Z`;

const EAR = `M 82.5 27 C 79 26, 78 30, 79 35 C 79.5 38, 81 40, 83 40 Z`;

const SILHOUETTE = [closeSymmetric(BODY_HALF), tidy(HEAD), ...both(EAR)];

// ---------------------------------------------------------------------------
// Front view
// ---------------------------------------------------------------------------

const FRONT_SHAPES: HalfShape[] = [
  // Upper trapezius visible between neck and shoulder.
  {
    key: "trap",
    muscle: "traps",
    d: `M 89.5 64 C 84 69, 75 72.5, 66 75.5 C 74 77, 84 77, 92 76 C 91 72, 90.5 68, 89.5 64 Z`,
  },
  // Clavicular head of pec major: a band beneath the collarbone.
  {
    key: "upper-chest",
    muscle: "upper_chest",
    d: `M 98.5 81 C 90 79, 80 79, 71.5 81.6 C 68.8 85.2, 67.2 90.4, 67 96 C 72.5 97.6, 80.5 97.2, 88 96.3 C 92 95.8, 95.5 95.5, 98.5 95.4 Z`,
  },
  // Sternal pec: the mass of the chest with a rounded lower border.
  {
    key: "chest",
    muscle: "chest",
    d: `M 98.5 98.4 C 94 98.6, 88 99.3, 81 100.2 C 75 101, 69.8 101.2, 66.6 99.8 C 65.2 104.4, 65.2 109.6, 66.6 114.2 C 69 121.6, 74.6 127, 81.6 129.4 C 87.6 131, 94.2 129.8, 98.5 125.4 Z`,
  },
  // Anterior deltoid.
  {
    key: "front-delt",
    muscle: "front_delts",
    d: `M 66.2 79.6 C 66.8 89, 63.4 101.2, 56.6 116.2 C 55.4 118.6, 54 120.6, 52.5 122 C 51.5 113, 51.8 103, 53.2 95.5 C 55.2 87.5, 59.5 81.6, 66.2 79.6 Z`,
  },
  // Lateral deltoid cap.
  {
    key: "side-delt",
    muscle: "side_delts",
    d: `M 60.5 78.5 C 52 80.5, 45 86.5, 42 96 C 40 106, 40 116, 43.5 124.5 C 46.5 116, 48.8 104, 50.6 95 C 52.4 87, 56 81.5, 60.5 78.5 Z`,
  },
  {
    key: "biceps",
    muscle: "biceps",
    d: `M 50.5 124.5 C 56.5 127.5, 58.5 137, 57.5 147 C 56.5 155, 52.5 161, 47 163 C 41.5 161.5, 37.5 155.5, 37.5 147.5 C 37.5 137.5, 43 127, 50.5 124.5 Z`,
  },
  // Brachioradialis (outer forearm).
  {
    key: "forearm-outer",
    muscle: "forearms",
    d: `M 39 166.5 C 33.5 170, 29.5 179, 28.5 191 C 27.5 203, 29 216, 32 228 C 34.5 216, 36.5 202, 39.5 190 C 41.5 181, 42.5 173, 39 166.5 Z`,
  },
  // Wrist flexors (inner forearm).
  {
    key: "forearm-inner",
    muscle: "forearms",
    d: `M 45 167 C 51 169, 53 177, 51.5 188 C 50 199, 45 213, 38 229.5 C 36.5 217, 38.5 202, 41.5 190 C 43 182, 44 174, 45 167 Z`,
  },
  // Rectus abdominis, segmented.
  {
    key: "abs-1",
    muscle: "abs",
    d: `M 98.5 133.5 L 98.5 150 C 94.5 151, 90.5 151, 87.5 150 C 86.5 145, 86.5 139, 88 134 C 91.5 132.5, 95 132.5, 98.5 133.5 Z`,
  },
  {
    key: "abs-2",
    muscle: "abs",
    d: `M 98.5 153 L 98.5 170 C 94.5 171, 90.5 171, 87.5 170 C 86.8 164.5, 86.8 158.5, 87.5 153 C 91 152, 95 152, 98.5 153 Z`,
  },
  {
    key: "abs-3",
    muscle: "abs",
    d: `M 98.5 173 L 98.5 190 C 94.5 191, 91 191, 88 190 C 87.5 184.5, 87.5 178.5, 88 173 C 91.5 172, 95 172, 98.5 173 Z`,
  },
  {
    key: "abs-4",
    muscle: "abs",
    d: `M 98.5 193 L 98.5 226 C 95 224.5, 91.5 218, 89.5 210 C 88.5 204, 88.3 198, 88.5 193 C 92 192, 95.5 192, 98.5 193 Z`,
  },
  // External oblique.
  {
    key: "oblique",
    muscle: "obliques",
    d: `M 68.8 141 C 74.6 143, 80.4 146.4, 85 151 L 85.2 196 C 85.2 206, 82.5 216, 77.5 224.5 C 73 222.5, 70 218.5, 68.5 213 C 70.2 200, 70.3 186, 69.6 172 C 69 160, 68.6 150, 68.8 141 Z`,
  },
  // Tensor fasciae latae / glute medius seen from the front.
  {
    key: "tfl",
    muscle: "abductors",
    d: `M 67.5 231 C 70.5 227.5, 74.5 227.5, 77 231 C 77.5 241, 74.5 252, 69.5 264 C 66 256, 65 243, 67.5 231 Z`,
  },
  // Rectus femoris.
  {
    key: "quad-rectus",
    muscle: "quads",
    d: `M 80.5 238 C 86.5 244, 89.5 256, 89.5 272 C 89.5 290, 86.5 307, 82 320 C 77.5 307, 74.5 290, 74.5 272 C 74.5 258, 76.5 246, 80.5 238 Z`,
  },
  // Vastus lateralis.
  {
    key: "quad-lateral",
    muscle: "quads",
    d: `M 71.5 266 C 73.5 278, 75.5 292, 77.5 305 C 79 315, 79.5 323, 78.5 331 C 73.5 327, 69.5 318, 67.5 306 C 65 294, 64.5 281, 66 271 C 67.5 267, 69.5 265.5, 71.5 266 Z`,
  },
  // Vastus medialis (teardrop above the knee).
  {
    key: "quad-medial",
    muscle: "quads",
    d: `M 91.5 294 C 95.5 302, 96.5 313, 94.5 323 C 92.5 330, 88.5 334, 84.5 334 C 83.5 326, 84 316, 86 307 C 87.5 301, 89.5 296.5, 91.5 294 Z`,
  },
  // Adductor group (inner thigh).
  {
    key: "adductor",
    muscle: "adductors",
    d: `M 91.5 250 C 95.5 251.5, 98 255, 98 261 C 97.8 275, 96 287, 92.5 296 C 90.5 284, 89.8 272, 90 261 C 90 256, 90.5 252.5, 91.5 250 Z`,
  },
  // Medial gastrocnemius peeking past the shin.
  {
    key: "calf-medial",
    muscle: "calves",
    d: `M 90.5 352 C 94.5 358, 96 368, 95.5 379 C 95 387, 92 393.5, 88.5 397.5 C 86.5 387, 85.8 375, 86.3 364 C 86.6 358, 88.3 354, 90.5 352 Z`,
  },
];

const FRONT_DETAILS: string[] = [
  // Sternocleidomastoid.
  ...both(`M 91.2 51 C 93 58, 95.5 66, 98 74.5 L 96.4 75.2 C 93.6 67.4, 91 59.6, 90 52.6 Z`),
  // Serratus anterior.
  ...both(`M 68 129.4 C 70.8 129.6, 73.8 130.6, 76.4 132.2 C 73.6 133.4, 70.6 133.6, 68.2 133.2 Z`),
  ...both(`M 68.4 135.2 C 71.4 135.4, 74.6 136.4, 77.4 138.2 C 74.4 139.4, 71.2 139.6, 68.7 139.2 Z`),
  // Kneecaps.
  ...both(
    `M 80 335 C 85.5 334, 88.5 338.5, 88 344 C 87.5 349, 84 351.5, 80 351 C 76 350.5, 74 346.5, 74.5 342 C 75 337.5, 77 335.5, 80 335 Z`,
  ),
  // Tibialis anterior (shin) - shown for context, not a tracked group.
  ...both(
    `M 76.5 355 C 80.5 359, 82 370, 81 384 C 80.5 394, 80.5 402, 81.5 409 C 77 403, 72.5 392, 70.5 380 C 69.5 370, 71.5 360, 76.5 355 Z`,
  ),
  // Hands.
  ...both(
    `M 29.5 236 C 27 243, 25.5 253, 27 261.5 C 28 267, 31 270.5, 34.5 269.5 C 37.5 268.5, 38.5 262, 38.5 254 C 38.5 247, 38 241, 38.5 236 Z`,
  ),
  // Feet.
  ...both(
    `M 79.5 414 C 77.5 419, 76.5 424, 78 427 C 81.5 429.5, 89 429.5, 92 427 C 93.5 424, 92.5 419, 91 414 Z`,
  ),
];

// ---------------------------------------------------------------------------
// Back view
// ---------------------------------------------------------------------------

const BACK_SHAPES: HalfShape[] = [
  // Trapezius half: neck to acromion, along the scapular spine, down to mid back.
  {
    key: "trap",
    muscle: "traps",
    d: `M 98.8 60.5 C 96.5 63.5, 93.5 65.8, 89 67.8 C 82 71.5, 72 74.5, 63 78 C 70.5 82, 78.5 90, 84 100 C 88.5 112, 92.5 130, 95.5 150 C 97 162, 98.2 172, 98.8 180 Z`,
  },
  // Posterior deltoid.
  {
    key: "rear-delt",
    muscle: "rear_delts",
    d: `M 62 80.5 C 67.5 83, 72.5 87, 76 91.5 C 70.5 101, 62.5 112, 53 123 C 51.8 113, 51.8 103, 53.2 95 C 55 88, 58 83, 62 80.5 Z`,
  },
  // Lateral deltoid cap (same outline as the front view).
  {
    key: "side-delt",
    muscle: "side_delts",
    d: `M 60.5 78.5 C 52 80.5, 45 86.5, 42 96 C 40 106, 40 116, 43.5 124.5 C 46.5 116, 48.8 104, 50.6 95 C 52.4 87, 56 81.5, 60.5 78.5 Z`,
  },
  // Infraspinatus / teres over the shoulder blade.
  {
    key: "upper-back",
    muscle: "upper_back",
    d: `M 78 95.5 C 82 100.5, 85.5 108.5, 87.8 118 C 88.8 124, 88.8 130, 87.4 134.2 C 81.2 138.2, 73.2 138.4, 66.8 134.6 C 63.8 130.6, 62.3 125.6, 61.8 121.2 C 66.3 112.2, 71.8 103, 78 95.5 Z`,
  },
  // Latissimus dorsi.
  {
    key: "lat",
    muscle: "lats",
    d: `M 61.8 125.5 C 63.6 132, 65.6 136.5, 67.6 139 C 74 142.2, 82 142.4, 88.8 138.4 C 90.6 141, 91.6 143.6, 92.2 146.5 C 93.6 158, 94.1 170, 93.6 182 C 88.6 191, 80.6 198.5, 73 206 C 71.2 192, 69.6 172, 68.2 156 C 66.8 145, 64 134.5, 61.8 125.5 Z`,
  },
  // Erector spinae column.
  {
    key: "erector",
    muscle: "lower_back",
    d: `M 98.8 184 L 98.8 222 C 95.5 223.5, 91.5 222.5, 88 219.5 C 87.5 209, 88.5 199, 91.5 191 C 93.5 187, 96 185, 98.8 184 Z`,
  },
  // Flank (external oblique seen from behind).
  {
    key: "oblique",
    muscle: "obliques",
    d: `M 74 209.5 C 79.5 203.5, 84.5 198, 88.5 192.5 C 86.5 201, 86 209, 86.5 216 C 81 216.5, 75.5 218.5, 70.5 222 C 70.8 217.5, 72 213, 74 209.5 Z`,
  },
  // Gluteus medius (upper outer hip).
  {
    key: "glute-med",
    muscle: "abductors",
    d: `M 70 224.5 C 76.5 219.5, 86.5 219, 92 223.5 C 85.5 227.5, 78 234.5, 72 244 C 67.5 238, 67.5 230.5, 70 224.5 Z`,
  },
  // Gluteus maximus.
  {
    key: "glute",
    muscle: "glutes",
    d: `M 96 226 C 88 228, 78.5 236, 73.2 247 C 69 256, 68.8 267.5, 73.5 275.5 C 80.5 282.5, 92 283.5, 98.8 278.5 L 98.8 231 C 98.2 228.5, 97.3 226.8, 96 226 Z`,
  },
  // Biceps femoris (outer hamstring).
  {
    key: "ham-outer",
    muscle: "hamstrings",
    d: `M 71.5 285 C 77.5 289, 81.5 298.5, 81.5 312 C 81.5 324, 79.5 333.5, 76 341.5 C 71 332, 67 317, 66 303 C 65.8 295, 68 289, 71.5 285 Z`,
  },
  // Semitendinosus / semimembranosus (inner hamstring).
  {
    key: "ham-inner",
    muscle: "hamstrings",
    d: `M 86 286.5 C 91.5 286.5, 95.5 292, 95.8 301.5 C 96 317, 93 331, 88.5 341.5 C 85 330, 84 314.5, 84 302 C 84 294.5, 84.8 289.5, 86 286.5 Z`,
  },
  // Lateral gastrocnemius head.
  {
    key: "calf-lateral",
    muscle: "calves",
    d: `M 74.5 351 C 80.5 351, 83.5 358.5, 83.5 368.5 C 83.5 380, 80.5 388, 76.5 392.5 C 71 384, 68.5 372.5, 69.3 362.5 C 70 356, 72 352, 74.5 351 Z`,
  },
  // Medial gastrocnemius head.
  {
    key: "calf-medial",
    muscle: "calves",
    d: `M 87.5 350.5 C 93.5 352.5, 96.3 362.5, 95.5 374.5 C 94.8 386, 91 394, 86.5 398.5 C 85 388, 84.8 374, 85 362.5 C 85.2 356.5, 86 352.5, 87.5 350.5 Z`,
  },
  // Triceps lateral head (outer).
  {
    key: "triceps-lateral",
    muscle: "triceps",
    d: `M 47.2 126.2 C 42.4 131.4, 38.8 140.2, 38 149 C 37.6 154.2, 39.2 157.6, 42.8 158.6 C 44.6 150.4, 45.8 141.6, 47.6 133.6 C 47.8 131, 47.7 128.4, 47.2 126.2 Z`,
  },
  // Triceps long head (inner).
  {
    key: "triceps-long",
    muscle: "triceps",
    d: `M 53 124.5 C 57.8 128.2, 59.6 137, 58.6 146 C 57.8 152.4, 55 157, 50.8 158.4 C 48.4 151, 48.4 141, 49.8 133 C 50.6 129.4, 51.6 126.6, 53 124.5 Z`,
  },
  // Forearm extensors (outer).
  {
    key: "forearm-outer",
    muscle: "forearms",
    d: `M 39 166.5 C 33.5 170, 29.5 179, 28.5 191 C 27.5 203, 29 216, 32 228 C 34.5 216, 36.5 202, 39.5 190 C 41.5 181, 42.5 173, 39 166.5 Z`,
  },
  // Forearm extensors (inner).
  {
    key: "forearm-inner",
    muscle: "forearms",
    d: `M 45 167 C 51 169, 53 177, 51.5 188 C 50 199, 45 213, 38 229.5 C 36.5 217, 38.5 202, 41.5 190 C 43 182, 44 174, 45 167 Z`,
  },
];

const BACK_DETAILS: string[] = [
  // Achilles tendon.
  ...both(`M 85 399 C 86.5 404, 87 409, 86.5 413 L 83.5 413 C 83.5 409, 84 404, 85 399 Z`),
  // Hands (back of hand).
  ...both(
    `M 29.5 236 C 27 243, 25.5 253, 27 261.5 C 28 267, 31 270.5, 34.5 269.5 C 37.5 268.5, 38.5 262, 38.5 254 C 38.5 247, 38 241, 38.5 236 Z`,
  ),
  // Heels.
  ...both(
    `M 80 414 C 78.5 419, 78.5 424, 80.5 427 C 84 429.5, 89.5 429, 91.5 426.5 C 92.5 423, 92 418.5, 90.5 414 Z`,
  ),
];

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export const ANATOMY: Anatomy = {
  front: symmetric("front", FRONT_SHAPES),
  back: symmetric("back", BACK_SHAPES),
  outline: { front: SILHOUETTE, back: SILHOUETTE },
  details: { front: FRONT_DETAILS, back: BACK_DETAILS },
};
