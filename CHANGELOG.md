# Changelog

Milestones from the Git history. All commits so far are dated 2026-12-26. There are no tagged releases yet; the package version is `0.1.0`.

## [Unreleased]

### Documentation
- README, architecture, database, security, deployment, features and case study.

## 0.1.0 (in progress, 2026-12-26)

### CI and screenshots
- `9029470` Screenshots workflow: captures app screenshots in demo mode with Playwright and publishes them to the `ci-screenshots` branch for review.
- `323739b` Made the recovery e2e test wait for data before interacting.
- `5987192` Fixed a strict-mode locator in the nutrition e2e test.

### Product features (`d5394f1`)
- Training: weekly plan with coverage chart and regeneration, exercise library, workout history.
- Workout logger: previous performance, double-progression suggestions, rest timer, substitutions, offline-safe autosave queue with idempotent upserts, PR summary.
- Dashboard with customizable modules and rule-based coaching insights.
- Progress: body metrics, strength (e1RM, PRs, plateaus), volume coverage, private progress photos.
- Nutrition targets and logging; recovery check-in with readiness estimate; supplements.
- Onboarding in five steps; settings with data export and account deletion.
- AI coach: server route with bearer-token auth, consent check, provider abstraction, per-user and global budget caps, caching, safety screen and rule-based fallback.
- Playwright end-to-end tests for demo journeys and a CI job with screenshot capture.

### Continuous integration (`8597571`)
- GitHub Actions workflow for lint, typecheck, unit tests, build and database tests.

### Demo data (`4525bee`)
- Demo seed with six weeks of synthetic history, and schedule helpers.

### Foundation (`9d8e7d1`)
- Dark design system, accessible UI components, responsive shell with sidebar and mobile tab bar.
- `DataStore` contract with `LocalDataStore` (demo, browser only) and `SupabaseDataStore` (RLS-backed).
- PostgreSQL migrations: 13 tables, check constraints, RLS on every table, private photo bucket, account-deletion function.
- RLS integration tests against local PostgreSQL with a Supabase auth stub.
- Training domain: 78-exercise library, plan generator, weekly volume, substitutions, double progression, plateau and deload heuristics, personal records.
- Nutrition targets (Mifflin–St Jeor), meal ideas, readiness scoring, mobility routines, supplement information.

### Scaffold (`68d06f2`)
- Next.js 16 app with TypeScript, Tailwind CSS, Vitest and shared domain types.
