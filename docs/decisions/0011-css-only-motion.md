# 0011. CSS-only motion instead of an animation library

- Status: Accepted
- Date: 2026-12-26

## Context

The interface uses small transitions (page fade-in, dialogs and toasts rising in, skeleton shimmer, hover and press feedback). An animation library would add JavaScript to every route for effects that CSS handles, and every animation has to respect users who ask for reduced motion.

## Decision

- Motion is defined as CSS keyframes and Tailwind theme tokens in `src/app/globals.css`: `animate-fade-in` (240 ms), `animate-rise` (320 ms), `animate-pop` (200 ms), all with `cubic-bezier(0.2, 0.8, 0.2, 1)`, and `animate-shimmer` (1.6 s loop) for skeletons. Components use transitions of 150–200 ms on colour, border, opacity and small transforms.
- A global `@media (prefers-reduced-motion: reduce)` rule cuts animation and transition durations to 0.01 ms and disables smooth scrolling. Individual components add `motion-reduce:` / `motion-safe:` variants, and scripted scrolling checks the media query (`workout-logger.tsx`, `muscle-page.tsx`).
- Chart animations come from Recharts, whose default `isAnimationActive: "auto"` turns animation off when the user prefers reduced motion; some charts disable it entirely.
- No animation library is installed (`package.json`).

## Alternatives considered

- **Framer Motion / Motion.** Layout and gesture animations, at the cost of bundle size and a second motion system.
- **No motion.** Simplest, but loses useful feedback such as dialog entry and loading shimmer.

## Consequences

- No JavaScript is spent on decorative motion, and reduced-motion handling sits in one place.
- Complex choreography (shared-element or layout transitions) is not available.
- The global rule also shortens the loading spinner; spinners therefore stop rotating under reduced motion but stay visible.
