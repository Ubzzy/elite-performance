# 0010. Food data from the Canadian Nutrient File (Open Government Licence – Canada), with provenance labels

- Status: Accepted (dataset build pending)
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

- **The bundled dataset is currently empty** (`src/lib/domain/nutrition/foods/foods.json` has `"status": "empty"`, no foods): the official files have not been downloaded and built yet. Search shows an empty state; Quick add and From a label work. The food-search e2e test skips itself until the dataset exists.
- Once built, attribution must be shown and values must not be altered, as the licence and Health Canada's guidelines require.
- Coverage will be a curated subset of generic foods, not branded products.
