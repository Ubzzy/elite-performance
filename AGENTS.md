<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## ELITE PERFORMANCE project conventions

- Shared domain types live in `src/lib/types.ts`; persistence goes through the `DataStore` interface in `src/lib/data/store.ts`. Do not query Supabase directly from UI components.
- Pure, framework-free business logic lives in `src/lib/domain/**` and must have unit tests next to it (`*.test.ts`).
- Stored values are metric (kg, cm, ml); convert only for display.
- Never commit secrets. Server-only keys (`SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY`, AI provider keys) must never be imported into client components.
- Health-adjacent copy: estimates are labelled as estimates; never diagnose, prescribe, or encourage training through pain.
