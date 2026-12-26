# Architecture decision records

Short records of the main technical decisions in ELITE PERFORMANCE: the context, what was decided, what else was considered, and the consequences. Each is dated and reflects the code as of that date.

| No. | Decision | Status |
| --- | --- | --- |
| [0001](0001-client-side-datastore.md) | Client-side `DataStore` with demo (`localStorage`) and Supabase adapters | Accepted |
| [0002](0002-rls-authorization-boundary.md) | Row-level security as the authorization boundary; server routes only for AI | Accepted |
| [0003](0003-curated-exercise-library.md) | Curated in-repo exercise library instead of runtime wger | Accepted |
| [0004](0004-rls-tests-on-vanilla-postgres.md) | Testing RLS on vanilla PostgreSQL with a Supabase platform stub | Accepted |
| [0005](0005-ai-provider-budget-cache.md) | AI provider abstraction, fail-closed budget caps and caching | Accepted |
| [0006](0006-verified-citation-registry.md) | Coach citations restricted to a verified registry | Accepted |
| [0007](0007-offline-safe-autosave.md) | Offline-safe workout autosave with client UUIDs and a pending queue | Accepted |
| [0008](0008-svg-muscle-map-weighted-activity.md) | Original SVG anatomy for the muscle map; weighted muscle activity (primary 1, secondary 0.5) | Accepted |
| [0009](0009-no-third-party-exercise-media.md) | No third-party exercise photos or videos (diagram and technique guide instead) | Accepted |
| [0010](0010-canadian-nutrient-file.md) | Food data from the Canadian Nutrient File (OGL – Canada) with provenance labels | Accepted (dataset build pending) |
| [0011](0011-css-only-motion.md) | CSS-only motion instead of an animation library | Accepted |
| [0012](0012-cache-components-static-shells.md) | Next.js Cache Components with static app shells | Accepted |

New records use the next number and the same headings: Context, Decision, Alternatives considered, Consequences.
