/**
 * Short mobility routines (about 5–10 minutes each) and a simple suggester.
 * Instructions are written for this project. Every drill should feel like a
 * comfortable stretch, never pain.
 */

export const MOBILITY_AREAS = [
  "shoulders",
  "thoracic_spine",
  "hips",
  "ankles",
  "hamstrings",
  "hip_flexors",
] as const;
export type MobilityArea = (typeof MOBILITY_AREAS)[number];

export interface MobilityDrill {
  id: string;
  name: string;
  /** 2–3 short steps. */
  instructions: string[];
  /** Human-readable dose, e.g. "2 × 8 per side". */
  dose: string;
  /** Approximate time in minutes. */
  minutes: number;
}

export interface MobilityRoutine {
  area: MobilityArea;
  title: string;
  description: string;
  drills: MobilityDrill[];
  totalMinutes: number;
}

export const MOBILITY_SAFETY_NOTE =
  "Move slowly within a comfortable range. Mild stretch is fine; stop any drill that causes sharp or lasting pain.";

function routine(
  area: MobilityArea,
  title: string,
  description: string,
  drills: MobilityDrill[],
): MobilityRoutine {
  return { area, title, description, drills, totalMinutes: drills.reduce((s, d) => s + d.minutes, 0) };
}

export const MOBILITY_ROUTINES: Record<MobilityArea, MobilityRoutine> = {
  shoulders: routine(
    "shoulders",
    "Shoulder reset",
    "Opens the chest and wakes up the upper back before pressing or pulling.",
    [
      {
        id: "band-pull-apart",
        name: "Band pull-apart",
        instructions: [
          "Hold a light band at shoulder height with straight arms.",
          "Pull the band apart toward your chest by squeezing your shoulder blades together.",
          "Return slowly; keep your ribs down and neck relaxed.",
        ],
        dose: "2 × 15",
        minutes: 2,
      },
      {
        id: "wall-slide",
        name: "Wall slide",
        instructions: [
          "Stand with your back and forearms against a wall, elbows bent like a goalpost.",
          "Slide your arms up as far as you can while keeping contact, then slide back down.",
        ],
        dose: "2 × 10",
        minutes: 2,
      },
      {
        id: "doorway-pec-stretch",
        name: "Doorway chest stretch",
        instructions: [
          "Place a forearm on a door frame with the elbow at shoulder height.",
          "Step through gently until you feel a stretch across the chest and front of the shoulder.",
        ],
        dose: "30 s per side × 2",
        minutes: 2,
      },
      {
        id: "sleeper-rotation",
        name: "Side-lying shoulder rotation",
        instructions: [
          "Lie on your side with the bottom arm bent to 90° in front of you.",
          "Use the top hand to ease the forearm toward the floor, only as far as is comfortable.",
        ],
        dose: "30 s per side",
        minutes: 1,
      },
    ],
  ),
  thoracic_spine: routine(
    "thoracic_spine",
    "Upper-back opener",
    "Restores rotation and extension through the mid-back, useful after long periods sitting.",
    [
      {
        id: "open-book",
        name: "Open book rotation",
        instructions: [
          "Lie on your side with knees bent and arms straight out in front, palms together.",
          "Sweep the top arm open toward the floor behind you, following it with your eyes.",
          "Keep your knees stacked; return slowly.",
        ],
        dose: "8 per side",
        minutes: 2,
      },
      {
        id: "cat-cow",
        name: "Cat–cow",
        instructions: [
          "On hands and knees, slowly round your back toward the ceiling.",
          "Then let your chest sink and lift your gaze slightly; move with your breath.",
        ],
        dose: "10 slow reps",
        minutes: 1,
      },
      {
        id: "foam-roller-extension",
        name: "Bench or foam-roller extension",
        instructions: [
          "Sit with a foam roller across your mid-back, or kneel with elbows on a bench.",
          "Support your head and gently extend over the roller or sink your chest, breathing out.",
        ],
        dose: "2 × 8",
        minutes: 2,
      },
    ],
  ),
  hips: routine(
    "hips",
    "Hip circuit",
    "Moves the hips through rotation and flexion before squats, hinges or runs.",
    [
      {
        id: "ninety-ninety",
        name: "90/90 switches",
        instructions: [
          "Sit with both knees bent at about 90°, one leg in front and one to the side.",
          "Rotate both knees to the other side, using your hands for support if needed.",
        ],
        dose: "8 per side",
        minutes: 2,
      },
      {
        id: "deep-squat-hold",
        name: "Supported deep squat hold",
        instructions: [
          "Hold a door frame or post and sit down into a deep squat.",
          "Keep heels down if you can and gently push knees out with your elbows.",
        ],
        dose: "3 × 20 s",
        minutes: 2,
      },
      {
        id: "glute-bridge",
        name: "Glute bridge",
        instructions: [
          "Lie on your back with knees bent and feet flat.",
          "Drive through your heels to lift your hips, pause, and lower with control.",
        ],
        dose: "2 × 12",
        minutes: 2,
      },
    ],
  ),
  ankles: routine("ankles", "Ankle prep", "Improves ankle bend for deeper squats, lunges and running.", [
    {
      id: "knee-to-wall",
      name: "Knee-to-wall rocks",
      instructions: [
        "Stand in a split stance facing a wall, front toes a few centimetres from it.",
        "Rock the front knee toward the wall without lifting the heel, then back.",
      ],
      dose: "10 per side",
      minutes: 2,
    },
    {
      id: "calf-raise-slow",
      name: "Slow calf raises",
      instructions: [
        "Stand on a step edge or flat floor and rise onto the balls of your feet.",
        "Lower slowly for about three seconds, letting the heel sink if on a step.",
      ],
      dose: "2 × 12",
      minutes: 2,
    },
    {
      id: "ankle-circles",
      name: "Ankle circles",
      instructions: [
        "Lift one foot and draw slow, full circles with your toes.",
        "Change direction halfway.",
      ],
      dose: "10 each way per side",
      minutes: 1,
    },
  ]),
  hamstrings: routine(
    "hamstrings",
    "Hamstring flow",
    "Gentle length and control for the back of the legs before hinging.",
    [
      {
        id: "leg-swing-front",
        name: "Front-to-back leg swings",
        instructions: [
          "Hold a support and swing one straight-ish leg forward and back.",
          "Start small and let the range grow; keep the torso tall.",
        ],
        dose: "12 per side",
        minutes: 2,
      },
      {
        id: "hamstring-floss",
        name: "Hamstring floss",
        instructions: [
          "Lie on your back holding behind one thigh with the knee bent.",
          "Straighten and bend the knee slowly, stopping short of a strong stretch.",
        ],
        dose: "10 per side",
        minutes: 2,
      },
      {
        id: "hinge-reach",
        name: "Bodyweight hip hinge",
        instructions: [
          "Stand with soft knees and hands on your hips.",
          "Push your hips back with a flat back until you feel the hamstrings, then stand tall.",
        ],
        dose: "2 × 10",
        minutes: 2,
      },
    ],
  ),
  hip_flexors: routine(
    "hip_flexors",
    "Hip flexor release",
    "Opens the front of the hips, helpful after sitting and before lower-body work.",
    [
      {
        id: "half-kneeling-stretch",
        name: "Half-kneeling hip flexor stretch",
        instructions: [
          "Kneel on one knee with the other foot in front, on a soft surface.",
          "Squeeze the glute of the kneeling side and shift your hips forward slightly.",
          "Keep your ribs down; reach the same-side arm up for more stretch.",
        ],
        dose: "30 s per side × 2",
        minutes: 2,
      },
      {
        id: "low-lunge-rotation",
        name: "Low lunge with reach",
        instructions: [
          "Step into a long lunge with hands on the floor inside the front foot.",
          "Rotate and reach the inside arm toward the ceiling, then return.",
        ],
        dose: "6 per side",
        minutes: 2,
      },
      {
        id: "dead-bug",
        name: "Dead bug",
        instructions: [
          "Lie on your back with arms up and knees bent over the hips.",
          "Lower the opposite arm and leg slowly while keeping your lower back gently pressed down.",
        ],
        dose: "2 × 8 per side",
        minutes: 2,
      },
    ],
  ),
};

export interface MobilitySuggestionInput {
  /** Today's soreness, 1 (none) – 5 (very sore). */
  soreness?: number;
  /** Free text such as "lower", "push", "deadlift", "run" or an area name. */
  nextDayFocus?: string;
  /** Maximum number of drills, default 4 (clamped 1–6). */
  limit?: number;
}

export interface MobilityDrillSuggestion extends MobilityDrill {
  area: MobilityArea;
}

export interface MobilitySuggestion {
  title: string;
  areas: MobilityArea[];
  drills: MobilityDrillSuggestion[];
  totalMinutes: number;
  note: string;
}

/** Keyword rules, checked in order. */
const FOCUS_RULES: { keywords: string[]; areas: MobilityArea[] }[] = [
  { keywords: ["shoulder"], areas: ["shoulders"] },
  { keywords: ["thoracic", "t-spine", "upper back", "mid back"], areas: ["thoracic_spine"] },
  { keywords: ["hip flexor", "hip_flexor"], areas: ["hip_flexors"] },
  { keywords: ["hamstring"], areas: ["hamstrings"] },
  { keywords: ["ankle", "calf", "calves"], areas: ["ankles"] },
  { keywords: ["hinge", "deadlift", "rdl", "posterior"], areas: ["hamstrings", "hips"] },
  { keywords: ["squat", "lunge", "leg", "lower", "quad", "glute"], areas: ["hips", "ankles", "hip_flexors"] },
  {
    keywords: ["run", "sprint", "cardio", "conditioning", "jog"],
    areas: ["ankles", "hip_flexors", "hamstrings"],
  },
  {
    keywords: ["push", "press", "bench", "chest", "overhead", "upper"],
    areas: ["shoulders", "thoracic_spine"],
  },
  { keywords: ["pull", "row", "back", "lat"], areas: ["thoracic_spine", "shoulders"] },
  { keywords: ["full", "total"], areas: ["hips", "thoracic_spine", "ankles"] },
  { keywords: ["hip"], areas: ["hips"] },
];

const DEFAULT_AREAS: MobilityArea[] = ["thoracic_spine", "hips"];

export function areasForFocus(focus: string | undefined): MobilityArea[] {
  let text = ` ${(focus ?? "").toLowerCase().replace(/[^a-z_\- ]+/g, " ")} `;
  if (!text.trim()) return [...DEFAULT_AREAS];
  const out: MobilityArea[] = [];
  for (const rule of FOCUS_RULES) {
    let matched = false;
    for (const k of rule.keywords) {
      // Match at the start of a word ("legs" → "leg", but not "tomorrow" → "row"),
      // then blank the match so "hip flexors" does not also match "hip".
      const re = new RegExp(`(?<=[ _-])${k.replace(/[-_ ]/g, "[-_ ]")}[a-z]*`, "g");
      if (re.test(text)) {
        matched = true;
        text = text.replace(re, " ");
      }
    }
    if (matched) for (const a of rule.areas) if (!out.includes(a)) out.push(a);
  }
  return out.length ? out : [...DEFAULT_AREAS];
}

const AREA_LABEL: Record<MobilityArea, string> = {
  shoulders: "shoulders",
  thoracic_spine: "upper back",
  hips: "hips",
  ankles: "ankles",
  hamstrings: "hamstrings",
  hip_flexors: "hip flexors",
};

/**
 * Build a short routine: up to 3 areas from the focus, drills picked
 * round-robin across them (first drill of each area, then second, …) until
 * `limit` drills. High soreness (≥ 4) trims to 3 drills and adds a gentler note.
 */
export function suggestMobility(input: MobilitySuggestionInput = {}): MobilitySuggestion {
  const sore = typeof input.soreness === "number" && input.soreness >= 4;
  let limit = Math.min(6, Math.max(1, Math.floor(input.limit ?? 4)));
  if (sore) limit = Math.min(limit, 3);

  const areas = areasForFocus(input.nextDayFocus).slice(0, 3);
  const drills: MobilityDrillSuggestion[] = [];
  const maxLen = Math.max(...areas.map((a) => MOBILITY_ROUTINES[a].drills.length));
  for (let i = 0; i < maxLen && drills.length < limit; i++) {
    for (const area of areas) {
      const d = MOBILITY_ROUTINES[area].drills[i];
      if (d && drills.length < limit) drills.push({ ...d, area });
    }
  }
  const used = areas.filter((a) => drills.some((d) => d.area === a));
  const names = used.map((a) => AREA_LABEL[a]);
  const title = `Mobility: ${names.length > 1 ? `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}` : names[0]}`;
  const note = sore
    ? `You're quite sore today, so keep every drill easy and slow; light movement often feels better than none. ${MOBILITY_SAFETY_NOTE}`
    : MOBILITY_SAFETY_NOTE;
  return { title, areas: used, drills, totalMinutes: drills.reduce((s, d) => s + d.minutes, 0), note };
}
