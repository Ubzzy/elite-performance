# Quality gate

A strict, final check of ELITE PERFORMANCE against professional standards, as of 2026-12-27 (branch `finish-left`, on top of `main` at `9a3ae07`; the live site runs `ca4049f`). Status values: **Met**, **Partly met**, **Not met**. Evidence names files and the commands that were run; numbers are the ones observed that day ([STATUS.md](STATUS.md#testing-status)). Reviews named below are expert reviews by the author, not user testing.

## Summary

| Area                                  | Status     |
| ------------------------------------- | ---------- |
| Scientific credibility                | Partly met |
| UX and usability                      | Partly met |
| Visual consistency                    | Met        |
| Functional completeness               | Partly met |
| Engineering quality                   | Partly met |
| Data accuracy and provenance          | Partly met |
| AI reliability and citation integrity | Partly met |
| Security and privacy                  | Partly met |
| Accessibility                         | Partly met |
| Performance and reliability           | Partly met |
| Cost sustainability                   | Met        |
| Documentation and portfolio readiness | Partly met |

**Overall: not yet passed.** CI is green and the automated accessibility failure is fixed (`50b8f8a`). The deployment is now connected to a hosted Supabase project and RLS was checked there with SQL, but real accounts have not yet been checked from the browser (sign-up, logging, photos, export, two-account isolation, deletion), which the gate requires.

## 1. Scientific credibility: Partly met

**Evidence**

- 38 sources across 16 topics in `src/lib/research/sources.ts`, each recorded as checked by hand on 2026-12-26 or 2026-12-27 with its limitations; `docs/RESEARCH_SOURCES.md` is generated from it and `node scripts/build-research-doc.mjs --check` reported "up to date".
- Evidence notes (`src/lib/research/evidence.ts`) say where a number is the app's own heuristic (for example the weekly volume ranges). Each research claim has a grade (strong, moderate, limited, conflicting or insufficient) with the population, agreement between sources and limitations; supplement regulation and exercise-library licensing are rules or licences and are not graded.
- Formulas are documented and tested: Mifflin–St Jeor (`nutrition/targets.ts`), Epley e1RM, double progression and plateau rules (`training/progression.ts`), volume counting (`training/volume.ts`).
- Estimates are labelled in the UI; the readiness pain flag always returns "recover"; health-adjacent copy avoids diagnosis (project convention in `AGENTS.md`).

**Remaining work**

- No review by a qualified coach, dietitian or clinician.
- The registry is a curated selection, not a systematic review, and the evidence grades are the project's own judgement, not a formally validated grading system.
- Readiness weights, deload heuristics and activity levels are the app's own rules and have not been validated against outcomes.

## 2. UX and usability: Partly met

**Evidence**

- [UX_REVIEW.md](UX_REVIEW.md) (expert review): logging a set takes 2 taps from the dashboard when the prefilled suggestion is right; a saved meal 2 taps; a check-in 2–7 taps.
- Loading skeletons, empty states with next steps, confirmations for destructive actions, Undo for food entries, 44 px default targets.

**Remaining work**

- No usability testing with users.
- Friction listed in the review: meal slot chosen before the tap, neutral check-in defaults, Recovery missing from mobile navigation (since added to the tab bar), the weekly review spread over four screens.
- Since `abd1021`, new profiles and the demo show six dashboard modules by default instead of all nine, and optional onboarding fields say what each answer is used for.

## 3. Visual consistency: Met

**Evidence**

- One token set (`src/app/globals.css`) and shared primitives (`src/components/ui`), documented in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md); charts share one theme (`src/components/charts/theme.ts`); the muscle map uses the same tokens.

**Remaining work**

- 17 compact labels at 10–11 px sit outside the type scale.
- The screenshots in `docs/screenshots/` were refreshed from CI on 2026-12-27 on `finish-left`.

## 4. Functional completeness: Partly met

**Evidence**

- Every feature listed in [FEATURES.md](FEATURES.md) as implemented works in demo mode; journeys covered by Playwright (`tests/e2e/journeys.spec.ts`, `plan-edit.spec.ts`, `history-edit.spec.ts`, `food-search.spec.ts`, and `key-journey.spec.ts` from setup through workout, muscle map, progress and food to the dashboard).

**Remaining work**

- Accounts, sync and progress photos are connected to a hosted Supabase project and checked with real accounts (deleting an account that still has photos is not tested there); AI answers are not live (no provider connected).
- No notifications, wearable integrations or barcode scanning. Offline use and installing on a real phone haven't been checked with a real account.

## 5. Engineering quality: Partly met

**Evidence**

- TypeScript `strict`; `npx tsc --noEmit` and `npx eslint .` clean.
- `npx vitest run`: 73 files, 966 tests passed. `npm run test:db`: 142 tests passed on PostgreSQL 16, followed by a rollback round trip (every rollback script newest first, then every migration again).
- CI: all jobs passed on `finish-left`; a secret scan (gitleaks) checks every commit (none found in 120), and the first job runs `npm audit --omit=dev --audit-level=high` on production dependencies (0 vulnerabilities found).
- Pure domain logic with tests beside it; dependency-injected coach handler; 12 ADRs in [decisions/](decisions/README.md).
- `npx next build` succeeds.

**Remaining work**

- Code coverage is not measured.

## 6. Data accuracy and provenance: Partly met

**Evidence**

- Food entries carry `source` (`database`, `label`, `estimate`, `user`), `food_ref` and `portion_grams` (migration 4), shown as badges: "Verified · database", "Verified · label", "User-entered" and "Estimate". Nutrition targets read "Calculated estimate · not medical advice".
- `scripts/build-food-db.mjs` copies source values unchanged, keeps missing nutrients `null`, stops on unknown file layouts and records input checksums; dataset tests check bounds and the 4/4/9 kcal cross-check ([data/FOODS.md](data/FOODS.md)).
- The bundled dataset holds 252 common foods built from Health Canada's Canadian Nutrient File 2026 (Open Government Licence – Canada), downloaded from open.canada.ca on 2026-12-26, with values as published.
- Muscle activity counts only completed, non-warm-up sets in finished sessions; nothing is estimated ([ADR 0008](decisions/0008-svg-muscle-map-weighted-activity.md)).
- Metric storage with display conversion (`src/lib/domain/units.ts`); database check constraints on every user-entered value.

**Remaining work**

- The food dataset is a curated subset of 252 generic foods; some popular items (for example Greek yogurt) aren't in CNF 2026 under a plain name and need Quick add or From a label. No per-food vitamins or minerals.
- Exercise technique text has not been reviewed by a certified coach.

## 7. AI reliability and citation integrity: Partly met

**Evidence**

- Citations restricted to registry ids supplied for that question; unknown markers, Markdown links and bare URLs are stripped, with a note to the user (`src/lib/ai/citations.ts`, tests in `citations.test.ts`).
- Deterministic retrieval (`src/lib/coach/retrieve.ts`); consent checked on the server; emergency phrases answered without a model (`src/lib/ai/safety.ts`); every failure falls back to the rule-based coach; all handler status paths unit-tested.
- Each evidence note sent to the model carries its grade, and the system prompt tells the model to match its confidence to the grade.

**Remaining work**

- The AI path has never run against a real provider in a deployed environment.
- No evaluation set for answer quality or safety; the model's text between citations is unverified.

## 8. Security and privacy: Partly met

**Evidence**

- RLS on every table, `anon` locked out, same-owner composite foreign keys, private photo bucket with per-user folders; 142 database tests including isolation on every table and account deletion.
- Server-only secrets behind `import "server-only"`; Zod validation and size limits on the coach API; baseline security headers (`next.config.ts`); export and account deletion; AI consent off by default; a Report-Only Content-Security-Policy with an end-to-end check that no page triggers a report. Details in [SECURITY.md](SECURITY.md).

**Remaining work**

- RLS checked on the hosted Supabase project with SQL, and with real accounts from the browser: two-account isolation, private photos through signed links, export and account deletion.
- The Content-Security-Policy is Report-Only and allows inline scripts ([SECURITY.md](SECURITY.md#content-security-policy) says what enforcing it takes); non-atomic AI budget check.

## 9. Accessibility: Partly met

**Evidence**

- axe-core checks on 10 pages in CI; all 10 pass since `50b8f8a`.
- Measured contrast: every text token ≥ 5.09:1 on every surface; focus ring ≥ 13.77:1.
- Keyboard-operable muscle map, dialogs, tabs and reorder controls; reduced-motion handling ([ACCESSIBILITY.md](ACCESSIBILITY.md)).

**Remaining work**

- Fixed in `50b8f8a`: the `label-content-name-mismatch` failure on `/app/nutrition` (saved-meal buttons' accessible names now start with their visible text) and the blocked mobile tab bar link (wide content in single-column grids widened the page over the tab bar; grids now use a shrinkable track).
- Fixed on 2026-12-27: text-field boundaries now 3.5:1, and every chart can switch to a table (the readiness trend since `finish-left`). No manual screen-reader or zoom testing.

## 10. Performance and reliability: Partly met

**Evidence** (local production build, 2026-12-26, measured before the food dataset was built in `d59d10d`; not re-measured since)

- 21 of 23 route entries are prerendered static; only the two coach routes are dynamic.
- `.next/static`: 55 JS files, 2,665,567 bytes uncompressed (817 KiB when each file is gzipped at level 9 and summed); 1 CSS file, 71,439 bytes (12.7 KiB gzipped).
- JavaScript referenced by each prerendered page (method in [PORTFOLIO_CASE_STUDY.md](PORTFOLIO_CASE_STUDY.md#10-performance-and-cost)): landing 603.5 KiB raw / 187.9 KiB gzipped; app pages 1,028.6–1,578.3 KiB raw / 309.1–474.3 KiB gzipped. The largest shared chunks are Recharts (388.2 KiB raw, on the dashboard, nutrition and progress pages) and supabase-js (243.3 KiB raw, on every app page and `/login`, including in demo mode).
- Offline-safe workout autosave ([ADR 0007](decisions/0007-offline-safe-autosave.md)); a refused value no longer blocks the rest of the batch.
- Installable, with a service worker: the main screens open and a planned workout can be logged without a signal ([OFFLINE.md](OFFLINE.md)).

**Remaining work**

- Lighthouse and Core Web Vitals not measured (no browser available here; no field data); no performance measurement in CI.
- supabase-js is loaded in demo mode, where it isn't used; Recharts dominates chart pages.
- Offline, only workout changes are queued; other saves need a connection.

## 11. Cost sustainability: Met

**Evidence**

- Demo mode needs no backend; hosting runs on free tiers (Vercel Hobby, Supabase Free).
- AI is off by default and bounded by per-user caps, a global monthly estimate (default 5 USD), a worst-case pre-flight check, caching and fail-closed accounting ([ADR 0005](decisions/0005-ai-provider-budget-cache.md)); the deployment guide requires a provider-side spending limit.

**Remaining work**

- Real AI spend has not been measured. Free-tier limits change and must be re-checked before connecting the backend.

## 12. Documentation and portfolio readiness: Partly met

**Evidence**

- README, architecture, database, security, deployment, features, design system, accessibility, UX review, status, ADRs, case study, changelog and a generated research-sources document; a live demo URL.

**Remaining work**

- Screenshots were refreshed on `b4b4b55` and predate the last two commits.
