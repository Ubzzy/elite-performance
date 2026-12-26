# Food database

The nutrition logger can search a bundled food database and add a portion of a
food with calculated calories, protein, carbs, fat and fibre. This page covers
what that dataset is, where its numbers come from, and how to rebuild it.

## Current status

**The bundled dataset is empty.** `src/lib/domain/nutrition/foods/foods.json`
has `"status": "empty"` and no foods. The official source files could not be
downloaded from the environment this feature was built in: the egress proxy
refused `open.canada.ca`, `www.canada.ca` and `fdc.nal.usda.gov`. Nutrition values
are never typed in by hand or recalled from memory, so the file stays empty
until the build below is run against a real download.

With an empty dataset the app shows "The food database isn't available yet"
under **Search foods**, and the **Quick add** and **From a label** flows work as
normal. The footer attribution appears only once a built dataset is loaded.

## Source and licence

Preferred source: **Canadian Nutrient File (CNF), Health Canada**.

|               |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dataset page  | https://open.canada.ca/data/en/dataset/1b6139bd-ed7e-4043-bc28-ff00e10f3109 ("Canadian Nutrient File, 2026"; published 2026-05-14, record modified 2026-10-04)                                                                                                                                                                                                                                                                                                                    |
| Licence       | Open Government Licence – Canada 2.0, https://open.canada.ca/en/open-government-licence-canada                                                                                                                                                                                                                                                                                                                                                                                    |
| Attribution   | The licence requires acknowledging the source with the provider's attribution statement, or by default: "Contains information licensed under the Open Government Licence – Canada." Health Canada's (archived) CNF copyright guidelines also ask that Health Canada be named as the source, that reproductions not be presented as official or endorsed by Health Canada, and that nutrient values not be changed (expressing them per serving rather than per 100 g is allowed). |
| Older release | CNF 2015 CSV, https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/nutrient-data/canadian-nutrient-file-2015-download-files.html (page metadata licence: "Open Government Licence")                                                                                                                                                                                                                                                                      |

Fallback source: **USDA FoodData Central, SR Legacy** (April 2018 CSV), from
https://fdc.nal.usda.gov/download-datasets. The data.gov catalogue record for
FoodData Central (https://catalog.data.gov/dataset/fooddata-central) lists the
licence as U.S. Public Domain (https://www.usa.gov/publicdomain/label/1.0/).

Licence pages were read on 2026-12-26. The attribution text the app shows lives
in `FOOD_SOURCES` / `FOOD_SOURCE_INFO` in
`src/lib/domain/nutrition/foods/index.ts`.

## Building the dataset

Raw downloads are never committed. Download and extract them into their own
directory outside the repo, then:

```bash
# 1. Suggest candidates from the curated patterns (prints ids + descriptions)
node scripts/build-food-db.mjs --source cnf --dir /path/to/extracted-cnf-csv --propose

# 2. Review the list, paste the chosen ids into CURATED_IDS.cnf in the script
#    (aim for roughly 250–400 common, affordable foods), then build:
node scripts/build-food-db.mjs --source cnf --dir /path/to/extracted-cnf-csv \
  --version "CNF 2026" --retrieved YYYY-MM-DD

# USDA fallback
node scripts/build-food-db.mjs --source fdc-sr --dir /path/to/FoodData_Central_sr_legacy_food_csv_2018-04 \
  --version "SR Legacy 2018-04" --retrieved YYYY-MM-DD
```

The script:

- reads the CNF CSV tables (2015 file names such as `FOOD NAME.csv`, or the
  2026 names such as `food_name.csv`) or the SR Legacy CSV tables;
- matches columns by known names and **stops with an error** on any layout it
  doesn't recognise, rather than guessing (for example, a CNF measure table
  without either `ConversionFactorValue` or an explicit gram-weight column);
- finds energy (kcal), protein, carbohydrate, fat and total dietary fibre by
  INFOODS tag name or nutrient number (208, 203, 205, 204, 291);
- copies per-100 g values unchanged; a nutrient the source doesn't report is
  `null`, never a guess;
- builds portions from the source's measures (CNF conversion factor × 100 g,
  or SR Legacy gram weights), up to six per food, plus a "100 g" option;
- fails if a curated id is missing from the source or repeated;
- writes a `meta` header with source, version, retrieval date, build date and
  the SHA-256 of each input file, so the output can be traced and reproduced.

Each food's id is `"<source>:<sourceFoodId>"` (for example `cnf:1234`), so every
value can be checked against the source's own record.

After a build, run `npx vitest run src/lib/domain/nutrition` — the dataset tests
check id uniqueness, value bounds (0–900 kcal, macros ≥ 0, protein + carbs +
fat ≤ ~100 g per 100 g) and the 4/4/9 kcal cross-check. Outliers are printed,
not "fixed": source values are kept as published.

## How values are labelled in the app

Every food entry stores `source` and shows a badge in the day list:

| Badge    | `source`   | Meaning                                                                                                           |
| -------- | ---------- | ----------------------------------------------------------------------------------------------------------------- |
| Database | `database` | Calculated from a food database entry (`foodRef`) and the portion in grams (`portionGrams`). `isEstimate: false`. |
| Label    | `label`    | Copied by the user from a Nutrition Facts table ("From a label"). `isEstimate: false`.                            |
| Estimate | `estimate` | A rough guess (Quick add, meal ideas). `isEstimate: true`.                                                        |
| User     | `user`     | Entered by the user without a stated source (for example re-adding a saved meal).                                 |

Older entries without `source` fall back to Estimate/User from `isEstimate`.
Search results and the portion picker show a Database badge too. When the
source lacks a nutrient for a food, the preview shows "–" and says that it
counts as 0 in the day's totals.

Search is client-side over the lazily loaded `foods.json` (a dynamic import, so
it isn't in the initial bundle). It ignores case and accents, matches word
prefixes, and ranks exact name > name starts with the query > every word starts
a word > contains.

## Limitations

- **Portions** are the source's household measures; real servings vary. Grams
  are the most accurate way to log.
- **Raw vs cooked**: many foods appear both raw and cooked, and weights change
  with cooking (rice, pasta and meat especially). Pick the state you weighed.
- **Brands**: generic foods only. Branded products vary; use From a label for
  packaged foods.
- **Coverage**: a curated subset of a few hundred common foods, not the full
  source.
- **Rounding**: portion calories are rounded to whole kcal and other values to
  0.1 g. Carbohydrate is the source's total carbohydrate (it includes fibre).
- Values are reference averages for planning and logging, not medical advice.
