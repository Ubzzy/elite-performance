"use client";

import * as React from "react";

import { Segmented } from "@/components/ui/segmented";
import {
  ACTIVITY_LEVEL_LABELS,
  intensityToLevel,
  MUSCLE_NAMES,
  type ActivityLevel,
} from "@/lib/domain/training/muscle-activity";
import type { MuscleGroup } from "@/lib/types";
import { MUSCLE_GROUPS } from "@/lib/types";
import { cn } from "@/lib/utils";

import { ANATOMY, VIEWBOX, type MapView, type Region } from "./anatomy";

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface MuscleMapProps {
  /** 0..1 per muscle; drives fill intensity. Omit for a neutral figure. */
  intensities?: Partial<Record<MuscleGroup, number>>;
  /** Static highlight mode (exercise diagrams): primary strong, secondary soft. */
  highlight?: { primary: MuscleGroup[]; secondary: MuscleGroup[] };
  /** Default "both" (side by side; large maps switch to a front/back toggle on narrow screens). */
  view?: "front" | "back" | "both";
  selected?: MuscleGroup | null;
  onSelect?: (muscle: MuscleGroup | null) => void;
  /** sm ~120px tall (cards), md ~280px, lg for the full page. */
  size?: "sm" | "md" | "lg";
  /** Default true when onSelect is given. */
  interactive?: boolean;
  /** Accessible name for the figure. */
  label: string;
  /** Accessible description per muscle, e.g. "Lats, 12 sets this period". */
  describe?: (muscle: MuscleGroup) => string;
  /** Show "Front" / "Back" captions under each figure (default: on for md and lg). */
  captions?: boolean;
  className?: string;
}

// ---------------------------------------------------------------------------
// Colour scale (CSS variables from globals.css)
// ---------------------------------------------------------------------------

const mix = (pct: number) => `color-mix(in oklab, var(--accent) ${pct}%, var(--surface-3))`;

/** Fill per activity level: untrained surface, then four accent steps. */
export const LEVEL_FILL: Record<ActivityLevel, string> = {
  0: "var(--surface-3)",
  1: mix(28),
  2: mix(44),
  3: mix(72),
  4: "var(--accent)",
};

/** Hairline per level so trained shapes keep a crisp edge on the dark figure. */
const LEVEL_STROKE: Record<ActivityLevel, string> = {
  0: "var(--border-strong)",
  1: `color-mix(in oklab, var(--accent) 30%, var(--border-strong))`,
  2: `color-mix(in oklab, var(--accent) 45%, var(--border-strong))`,
  3: `color-mix(in oklab, var(--accent) 70%, var(--surface-3))`,
  4: `color-mix(in oklab, var(--accent) 80%, white)`,
};

export const HIGHLIGHT_FILL = {
  primary: "var(--accent)",
  secondary: `color-mix(in oklab, var(--accent) 40%, var(--surface-3))`,
  none: "var(--surface-3)",
} as const;

const HIGHLIGHT_STROKE = {
  primary: LEVEL_STROKE[4],
  secondary: LEVEL_STROKE[2],
  none: LEVEL_STROKE[0],
} as const;

const SILHOUETTE_FILL = "var(--surface)";
const SILHOUETTE_STROKE = "var(--border-strong)";
const DETAIL_FILL = "var(--surface-2)";
const DETAIL_STROKE = "var(--border)";

// ---------------------------------------------------------------------------
// Layout data
// ---------------------------------------------------------------------------

/** Top-to-bottom reading order per view; drives paint order and arrow keys. */
const ORDER: Record<MapView, MuscleGroup[]> = {
  front: [
    "traps",
    "upper_chest",
    "chest",
    "front_delts",
    "side_delts",
    "biceps",
    "forearms",
    "abs",
    "obliques",
    "abductors",
    "quads",
    "adductors",
    "calves",
  ],
  back: [
    "traps",
    "rear_delts",
    "side_delts",
    "upper_back",
    "lats",
    "triceps",
    "forearms",
    "lower_back",
    "obliques",
    "abductors",
    "glutes",
    "hamstrings",
    "calves",
  ],
};

function groupRegions(regions: Region[]): Map<MuscleGroup, Region[]> {
  const map = new Map<MuscleGroup, Region[]>();
  for (const r of regions) {
    const list = map.get(r.muscle);
    if (list) list.push(r);
    else map.set(r.muscle, [r]);
  }
  return map;
}

const GROUPED: Record<MapView, Map<MuscleGroup, Region[]>> = {
  front: groupRegions(ANATOMY.front),
  back: groupRegions(ANATOMY.back),
};

/** Muscles drawn in a view, in reading order (any muscle missing from ORDER is appended). */
function musclesIn(view: MapView): MuscleGroup[] {
  const present = [...GROUPED[view].keys()];
  return [
    ...ORDER[view].filter((m) => present.includes(m)),
    ...present.filter((m) => !ORDER[view].includes(m)),
  ];
}

const MUSCLES_IN: Record<MapView, MuscleGroup[]> = { front: musclesIn("front"), back: musclesIn("back") };

export function viewsShowing(muscle: MuscleGroup): MapView[] {
  return (["front", "back"] as const).filter((v) => GROUPED[v].has(muscle));
}

const SIZE_CLASS = {
  sm: "h-[120px]",
  md: "h-[280px]",
  lg: "h-[440px] sm:h-[500px] lg:h-[540px]",
} as const;

/** Hairline widths in screen pixels (strokes don't scale with the figure). */
const STROKE = {
  sm: { hair: 0.6, outline: 0.75, active: 1.5 },
  md: { hair: 0.75, outline: 1, active: 2 },
  lg: { hair: 1, outline: 1, active: 2 },
} as const;

// ---------------------------------------------------------------------------
// Small hooks
// ---------------------------------------------------------------------------

const WIDE_QUERY = "(min-width: 640px)";

function subscribeWide(cb: () => void) {
  const mq = window.matchMedia(WIDE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/** True on screens >= 640px. The server and first client render assume wide, so markup matches. */
function useWide(): boolean {
  return React.useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE_QUERY).matches,
    () => true,
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

type Tone = {
  fill: string;
  stroke: string;
  level: ActivityLevel | null;
  role: "primary" | "secondary" | "none" | null;
};

function toneFor(
  muscle: MuscleGroup,
  intensities: MuscleMapProps["intensities"],
  highlight: MuscleMapProps["highlight"],
): Tone {
  if (highlight) {
    const role = highlight.primary.includes(muscle)
      ? "primary"
      : highlight.secondary.includes(muscle)
        ? "secondary"
        : "none";
    return { fill: HIGHLIGHT_FILL[role], stroke: HIGHLIGHT_STROKE[role], level: null, role };
  }
  if (intensities) {
    const level = intensityToLevel(intensities[muscle]);
    return { fill: LEVEL_FILL[level], stroke: LEVEL_STROKE[level], level, role: null };
  }
  return { fill: LEVEL_FILL[0], stroke: LEVEL_STROKE[0], level: null, role: null };
}

function defaultDescription(muscle: MuscleGroup, tone: Tone): string {
  const name = MUSCLE_NAMES[muscle];
  if (tone.role === "primary") return `${name}, primary muscle`;
  if (tone.role === "secondary") return `${name}, secondary muscle`;
  if (tone.role === "none") return `${name}, not targeted`;
  if (tone.level !== null) return `${name}, ${ACTIVITY_LEVEL_LABELS[tone.level].toLowerCase()}`;
  return name;
}

/**
 * Interactive anatomical muscle map: front and back views of an original SVG
 * figure whose muscle shapes are the controls. Each muscle (left and right
 * sides together) is one button; arrow keys move between muscles, Enter or
 * Space selects, Escape clears, and clicking empty space clears.
 */
export function MuscleMap({
  intensities,
  highlight,
  view = "both",
  selected = null,
  onSelect,
  size = "md",
  interactive,
  label,
  describe,
  captions,
  className,
}: MuscleMapProps): React.JSX.Element {
  const isInteractive = (interactive ?? !!onSelect) && !!onSelect;
  const wide = useWide();
  const showToggle = view === "both" && size === "lg" && !wide;
  const [mobileView, setMobileView] = React.useState<MapView>("front");

  // When the selection changes to a muscle the narrow view can't show, flip to the side that can.
  // The keyboard tab stop follows the selection too.
  const [active, setActive] = React.useState<MuscleGroup | null>(selected);
  const [seenSelected, setSeenSelected] = React.useState(selected);
  if (selected !== seenSelected) {
    setSeenSelected(selected);
    if (selected) setActive(selected);
    if (selected && !GROUPED[mobileView].has(selected))
      setMobileView(mobileView === "front" ? "back" : "front");
  }

  const views: MapView[] = view === "both" ? (showToggle ? [mobileView] : ["front", "back"]) : [view];
  const showCaptions = captions ?? size !== "sm";

  // Keyboard order: each muscle once, in the first view that draws it.
  const order: MuscleGroup[] = [];
  for (const v of views) for (const m of MUSCLES_IN[v]) if (!order.includes(m)) order.push(m);
  const ownerView = (m: MuscleGroup): MapView | undefined => views.find((v) => GROUPED[v].has(m));

  const tabStop: MuscleGroup | undefined =
    (active && order.includes(active) ? active : null) ??
    (selected && order.includes(selected) ? selected : null) ??
    order[0];
  const refs = React.useRef(new Map<MuscleGroup, SVGGElement>());

  const tones = React.useMemo(() => {
    const out = {} as Record<MuscleGroup, Tone>;
    for (const m of MUSCLE_GROUPS) out[m] = toneFor(m, intensities, highlight);
    return out;
  }, [intensities, highlight]);

  const describeMuscle = (m: MuscleGroup) => describe?.(m) ?? defaultDescription(m, tones[m]);

  function select(m: MuscleGroup | null) {
    onSelect?.(m);
  }

  function focusMuscle(m: MuscleGroup) {
    setActive(m);
    refs.current.get(m)?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent<SVGGElement>, m: MuscleGroup) {
    const i = order.indexOf(m);
    switch (e.key) {
      case "Enter":
      case " ":
        e.preventDefault();
        select(selected === m ? null : m);
        break;
      case "ArrowDown":
      case "ArrowRight":
        e.preventDefault();
        focusMuscle(order[(i + 1) % order.length]);
        break;
      case "ArrowUp":
      case "ArrowLeft":
        e.preventDefault();
        focusMuscle(order[(i - 1 + order.length) % order.length]);
        break;
      case "Home":
        e.preventDefault();
        focusMuscle(order[0]);
        break;
      case "End":
        e.preventDefault();
        focusMuscle(order[order.length - 1]);
        break;
    }
  }

  const stroke = STROKE[size];
  const hintId = React.useId();
  const somethingSelected = isInteractive && !!selected;

  return (
    <div
      role="group"
      aria-label={label}
      aria-describedby={isInteractive ? hintId : undefined}
      className={cn("flex flex-col items-center gap-3", className)}
      data-muscle-map=""
      onKeyDown={
        isInteractive
          ? (e) => {
              if (e.key === "Escape" && selected) {
                e.preventDefault();
                select(null);
              }
            }
          : undefined
      }
    >
      {isInteractive ? (
        <p id={hintId} className="sr-only">
          Each muscle is a button. Use the arrow keys to move between muscles, Enter or Space to select, and
          Escape to clear.
        </p>
      ) : null}

      {showToggle ? (
        <Segmented
          label="Body view"
          size="sm"
          value={mobileView}
          onValueChange={setMobileView}
          options={[
            { value: "front", label: "Front" },
            { value: "back", label: "Back" },
          ]}
        />
      ) : null}

      <div className={cn("flex items-start justify-center", size === "sm" ? "gap-1" : "gap-4 sm:gap-8")}>
        {views.map((v) => (
          <figure key={v} className="m-0 flex flex-col items-center gap-1.5">
            <svg
              viewBox={`0 0 ${VIEWBOX.width} ${VIEWBOX.height}`}
              role={isInteractive ? "group" : "img"}
              aria-label={isInteractive ? `${v === "front" ? "Front" : "Back"} view` : `${label}, ${v} view`}
              className={cn(
                "block aspect-[200/440] w-auto max-w-full overflow-visible select-none",
                SIZE_CLASS[size],
                isInteractive && "touch-manipulation",
              )}
              onClick={isInteractive ? () => select(null) : undefined}
            >
              {/* Silhouette: stroke pass under a fill pass keeps only the outer contour visible. */}
              <g aria-hidden="true" pointerEvents="none">
                {ANATOMY.outline[v].map((d, i) => (
                  <path
                    key={`s${i}`}
                    d={d}
                    fill="none"
                    stroke={SILHOUETTE_STROKE}
                    strokeWidth={stroke.outline * 2}
                    vectorEffect="non-scaling-stroke"
                    strokeLinejoin="round"
                  />
                ))}
                {ANATOMY.outline[v].map((d, i) => (
                  <path key={`f${i}`} d={d} fill={SILHOUETTE_FILL} />
                ))}
                {ANATOMY.details[v].map((d, i) => (
                  <path
                    key={`d${i}`}
                    d={d}
                    fill={DETAIL_FILL}
                    stroke={DETAIL_STROKE}
                    strokeWidth={stroke.hair}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </g>

              {MUSCLES_IN[v].map((m) => {
                const regions = GROUPED[v].get(m) ?? [];
                const tone = tones[m];
                const isSelected = isInteractive && selected === m;
                const isOwner = ownerView(m) === v;
                const dimmed = somethingSelected && !isSelected;
                const paths = regions.map((r) => (
                  <path
                    key={r.id}
                    d={r.d}
                    data-region={r.id}
                    style={{ fill: tone.fill, stroke: isSelected ? "var(--foreground)" : tone.stroke }}
                    strokeWidth={isSelected ? stroke.active : stroke.hair}
                    vectorEffect="non-scaling-stroke"
                    strokeLinejoin="round"
                    className="mm-shape transition-[fill,stroke,opacity] duration-200 ease-out motion-reduce:transition-none"
                  />
                ));
                const groupClass = cn(
                  "mm-muscle transition-opacity duration-200 ease-out motion-reduce:transition-none",
                  dimmed && "opacity-60",
                );

                if (!isInteractive) {
                  return (
                    <g key={m} data-muscle={m} aria-hidden="true" className={groupClass}>
                      {paths}
                    </g>
                  );
                }

                // A muscle drawn on both views is one control: the second drawing is a pointer alias.
                if (!isOwner) {
                  return (
                    <g
                      key={m}
                      data-muscle={m}
                      aria-hidden="true"
                      className={cn(groupClass, "mm-interactive cursor-pointer")}
                      onClick={(e) => {
                        e.stopPropagation();
                        select(selected === m ? null : m);
                      }}
                    >
                      {paths}
                    </g>
                  );
                }

                return (
                  <g
                    key={m}
                    ref={(el) => {
                      if (el) refs.current.set(m, el);
                      else refs.current.delete(m);
                    }}
                    data-muscle={m}
                    role="button"
                    tabIndex={tabStop === m ? 0 : -1}
                    aria-pressed={isSelected}
                    aria-label={describeMuscle(m)}
                    className={cn(groupClass, "mm-interactive cursor-pointer outline-none")}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActive(m);
                      select(selected === m ? null : m);
                    }}
                    onFocus={() => setActive(m)}
                    onKeyDown={(e) => onKeyDown(e, m)}
                  >
                    {paths}
                  </g>
                );
              })}
            </svg>
            {showCaptions ? (
              <figcaption
                aria-hidden="true"
                className="text-[11px] font-medium uppercase tracking-[0.14em] text-subtle"
              >
                {v === "front" ? "Front" : "Back"}
              </figcaption>
            ) : null}
          </figure>
        ))}
      </div>

      <ul className="sr-only" aria-label={`${label}: values`}>
        {MUSCLE_GROUPS.map((m) => (
          <li key={m}>{describeMuscle(m)}</li>
        ))}
      </ul>

      {/* Hover and keyboard focus styles for the muscle shapes (SVG has no outline support everywhere). */}
      <style href="ep-muscle-map" precedence="default">
        {MAP_CSS}
      </style>
    </div>
  );
}

const MAP_CSS = `
[data-muscle-map] .mm-interactive:hover .mm-shape { stroke: var(--muted) !important; filter: brightness(1.12); }
[data-muscle-map] .mm-interactive:focus-visible .mm-shape { stroke: var(--ring) !important; stroke-width: 2px; }
[data-muscle-map] .mm-interactive:hover, [data-muscle-map] .mm-interactive:focus-visible { opacity: 1; }
@media (hover: none) { [data-muscle-map] .mm-interactive:hover .mm-shape { filter: none; } }
`;

// ---------------------------------------------------------------------------
// Legend
// ---------------------------------------------------------------------------

export interface MuscleMapLegendProps {
  /** "activity" (default): the five training levels. "highlight": primary / secondary. */
  variant?: "activity" | "highlight";
  /** Tighter spacing for cards. */
  compact?: boolean;
  className?: string;
}

function Swatch({ fill, stroke }: { fill: string; stroke: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-2.5 shrink-0 rounded-[3px]"
      style={{ background: fill, boxShadow: `inset 0 0 0 1px ${stroke}` }}
    />
  );
}

/** Colour key for the muscle map. */
export function MuscleMapLegend({ variant = "activity", compact = false, className }: MuscleMapLegendProps) {
  const items =
    variant === "highlight"
      ? [
          { label: "Primary", fill: HIGHLIGHT_FILL.primary, stroke: HIGHLIGHT_STROKE.primary },
          { label: "Secondary", fill: HIGHLIGHT_FILL.secondary, stroke: HIGHLIGHT_STROKE.secondary },
        ]
      : ([0, 1, 2, 3, 4] as const).map((l) => ({
          label: ACTIVITY_LEVEL_LABELS[l],
          fill: LEVEL_FILL[l],
          stroke: LEVEL_STROKE[l],
        }));
  return (
    <ul
      aria-label="Colour key"
      className={cn(
        "flex flex-wrap items-center justify-center text-subtle",
        compact ? "gap-x-2.5 gap-y-1 text-[11px]" : "gap-x-4 gap-y-1.5 text-xs",
        className,
      )}
    >
      {items.map((item) => (
        <li key={item.label} className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <Swatch fill={item.fill} stroke={item.stroke} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
