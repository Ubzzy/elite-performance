# 0010. Food data from the Canadian Nutrient File (Open Government Licence – Canada), with provenance labels

- Status: Accepted (dataset built in `d59d10d`)
- Date: 2026-12-26

## Context

Logging food by typing calories is slow and unreliable; a food database makes it faster. Nutrition values must come from an authoritative source under a licence that allows redistribution in a public repository, and the app must never present a guess as if it were measured.

## Decision

- **Source:** Health Canada's Canadian Nutrient File (CNF), published under the Open Government Licence – Canada 2.0. USDA FoodData Central SR Legacy (public domain) is a documented fallback. Licence pages and attribution text are recorded in [../data/FOODS.md](../data/FOODS.md) and `FOOD_SOURCES` in `src/lib/domain/nutrition/foods/index.ts`.
- **Build, never hand-type:** `scripts/build-food-db.mjs` reads the official CSV download, copies per-100 g values unchanged (a missing nutrient stays `null`), builds portions from the source's measures, records input checksums, and stops on any file layout it doesn't recognise.
- **Provenance on every entry:** `food_entries.source` is `database`, `label`, `estimate` or `user`, with `food_ref` and `portion_grams` for database foods (migration 4). The day list shows a badge for each.
- The dataset is loaded lazily with a dynamic import, so it isn't in the initial bundle.

## Alternatives considered

- **Commercial nutrition APIs.** Cost, keys, rate limits and terms that often forbid caching.
- **Crowd-sourced databases.** Wide coverage, uneven accuracy and share-alike licences.
- **Typing values from memory or labels into the repo.** Not traceable; rejected.

## Consequences

- **The bundled dataset was built in `d59d10d`** from CNF 2026, downloaded from open.canada.ca on 2026-12-26: 252 common foods, about 91 KB. The 2026 edition renamed every column and publishes measure weights in grams, so the build script reads both layouts and skips refuse and yield rows. The food-search e2e test now runs and passes.
- Attribution must be shown and values must not be altered, as the licence and Health Canada's guidelines require.
- Coverage is a curated subset of generic foods, not branded products. Some popular items, such as Greek yogurt, aren't in CNF 2026 under a plain name; Quick add and From a label cover those.
