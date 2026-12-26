# 0012. Next.js Cache Components with static app shells

- Status: Accepted
- Date: 2026-12-26

## Context

All personal data loads in the browser ([0001](0001-client-side-datastore.md)), so no page needs per-request server rendering. Next.js 16 offers Cache Components (`cacheComponents: true`), which prerenders a static shell for each route and requires anything that reads request-time data to sit behind a `Suspense` boundary.

## Decision

- `next.config.ts` enables `cacheComponents` and `partialPrefetching`.
- Marketing pages (`/`, `/privacy`, `/login`, `/demo`) are fully static. `/app/layout.tsx` wraps the app in `DataStoreProvider` and `<Suspense fallback={<AppSkeleton />}>`; pages that read `useSearchParams` (workout logger, history, muscle map, exercise library dialog) put those components inside their own `Suspense` boundaries with page-shaped skeletons.
- The coach route handlers use the default Node.js runtime (needed for `node:crypto` and the service-role client) and no `runtime` or `dynamic` segment exports.
- Inter is self-hosted with `next/font/local`, so builds never fetch fonts.

## Alternatives considered

- **Dynamic rendering for `/app/*`.** Server work on every request with nothing to render server-side.
- **A plain single-page app (no Next.js).** Loses static marketing pages, route-level code splitting and the server routes the coach needs.

## Consequences

- The build on 2026-12-26 listed 23 entries: 21 prerendered static (18 pages plus `/_not-found`, `/icon.svg` and `/manifest.webmanifest`) and 2 dynamic (`/api/coach`, `/api/coach/status`).
- Static shells can be served from a CDN; the live demo needs no server-side data.
- Every request-dependent hook must be placed behind `Suspense`, or the build fails; this is a constraint for contributors.
- First paint shows skeletons rather than data.
