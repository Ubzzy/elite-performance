# 0008. Original SVG anatomy for the muscle map; weighted muscle activity (primary 1, secondary 0.5)

- Status: Accepted
- Date: 2026-12-26

## Context

A body diagram is the clearest way to show which muscles a week of training reached. Anatomy illustrations found online are usually copyrighted, and many are raster images that can't carry per-muscle interaction or accessible names. The numbers behind the colours also need a clear, defensible rule.

## Decision

- **Artwork:** an original front and back figure drawn for this project (`src/components/muscle-map/anatomy.ts`): a 200 × 440 viewBox per view, each shape drawn once for one half and mirrored across x = 100, using only absolute M/L/C/Q/Z commands. Every one of the 20 muscle groups has one or more selectable regions; outline and detail layers are decorative.
- **Interaction:** each muscle (both sides together) is one `role="button"` with `aria-pressed` and a descriptive label. One tab stop with arrow-key movement, Home/End, Enter/Space to select and Escape to clear (`muscle-map.tsx`). A side panel gives the data as text: a summary (muscles trained, the most-trained muscles, under-trained muscles) and, for the selected muscle, its sets, sessions, last-trained date and the exercises that did the work.
- **Numbers:** `computeMuscleActivity` (`src/lib/domain/training/muscle-activity.ts`) counts only completed, non-warm-up sets in finished sessions. A primary muscle gets 1 set, a secondary muscle 0.5, the same convention the plan uses for weekly volume. Conditioning and mobility work don't count. No data means zero; nothing is estimated.
- **Levels:** the weekly average is compared with the experience-based typical range from `volume.ts`: 0 none, 1 below half the minimum, 2 below the minimum, 3 within the range, 4 above the maximum. Copy calls these ranges "typical", not requirements.

## Alternatives considered

- **Licensed or open anatomy artwork.** Licence terms, inconsistent style, and usually not split into the app's 20 groups.
- **Counting secondary muscles as a full set, or not at all.** Over- or under-states indirect work; the half-set rule matches how the registry's volume source counts indirect sets.
- **A list or bar chart only.** Accessible but much harder to scan; the text panel is kept alongside the figure instead.

## Consequences

- No third-party image licence applies to the figure, and colours follow the design tokens.
- The 0.5 weight and the ranges are heuristics; [../RESEARCH_SOURCES.md](../RESEARCH_SOURCES.md) records the evidence and its limits.
- Small regions (forearms, side delts) are small touch targets on phones; the list panel is the fallback.
- Pure logic is unit-tested (`muscle-activity.test.ts`, `anatomy.test.ts`, `muscle-map.test.ts`).
