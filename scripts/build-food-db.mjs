#!/usr/bin/env node
/**
 * Builds src/lib/domain/nutrition/foods/foods.json from an official food
 * composition download. Every nutrient value and portion weight in the output
 * is copied from the source files; nothing is estimated or filled in. A
 * nutrient the source does not report for a food is written as null.
 *
 * Supported sources (directory of extracted CSV files):
 *   cnf         Health Canada, Canadian Nutrient File (CNF). 2015 CSV layout
 *               ("FOOD NAME.csv", ...) and the 2026 open.canada.ca layout
 *               (food_name.csv, ...). Column names are matched against the
 *               known names below; anything unrecognised stops the build.
 *   fdc-sr      USDA FoodData Central, SR Legacy CSV (food.csv, ...).
 *
 * Usage:
 *   node scripts/build-food-db.mjs --source cnf --dir /tmp/cnf/extracted \
 *     --version "CNF 2026" --retrieved 2026-12-26 [--out path] [--propose]
 *
 *   --propose  Prints candidate source ids for each curated pattern instead of
 *              writing the dataset. Review them, then paste the chosen ids into
 *              CURATED_IDS below so later builds are reproducible.
 *
 * Raw downloads are never committed. Keep them in their own directory outside
 * the repo (for example under /tmp) and pass the path with --dir.
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_OUT = join(ROOT, "src/lib/domain/nutrition/foods/foods.json");

/**
 * The curated subset, by the source's own food id. Empty until a build has
 * been run against a real download (see --propose). Ids are never invented.
 */
const CURATED_IDS = {
  // CNF 2026 food codes, chosen from --propose output plus a manual review of
  // staples (Food_Name.csv, retrieved 2026-12-26).
  cnf: [
    "918", "919", "6850", "6094", "5996", "6140", "1779", "1780", "6119", "1942", "3049", "3182",
    "5965", "3131", "3081", "3198", "5966", "3039", "3199", "3203", "3023", "3211", "4913", "4914",
    "4911", "114", "7714", "124", "108", "43", "7735", "119", "40", "44", "6291", "118", "5299",
    "137", "1439", "4888", "4874", "4065", "3708", "3709", "4066", "3702", "4067", "1222", "1479",
    "1279", "1242", "1372", "5609", "3374", "3384", "3270", "3377", "3386", "3390", "7060", "3393",
    "5918", "3395", "2208", "3338", "6289", "3303", "1603", "1728", "1704", "1734", "1585", "1691",
    "5956", "1619", "7125", "1617", "1731", "1696", "1618", "1587", "1697", "1623", "7216", "7218",
    "1616", "5394", "1735", "5593", "1701", "2395", "2401", "2380", "2213", "2352", "2363", "2374",
    "1990", "2385", "2409", "2240", "2353", "5414", "2105", "2378", "4848", "2038", "2484", "2106",
    "2214", "2388", "2375", "2413", "2461", "5557", "6579", "2465", "2340", "2338", "2582", "2583",
    "2644", "2588", "2590", "2441", "7575", "533", "7317", "6730", "7318", "6732", "1152", "6596",
    "6603", "6601", "3329", "2909", "2916", "5961", "5962", "841", "842", "853", "854", "125",
    "126", "129", "130", "132", "133", "815", "816", "2683", "2687", "2690", "2786", "4471",
    "4523", "4497", "4496", "4482", "1440", "451", "422", "420", "424", "4318", "4317", "4326",
    "4186", "4148", "4495", "5917", "4420", "4414", "4411", "1745", "6330", "7802", "7801", "6720",
    "3321", "3861", "4049", "3997", "3671", "3672", "1511", "3279", "3392", "7229", "7231", "7232",
    "2593", "3399", "28", "5563", "6948", "6954", "6961", "6962", "6963", "6964", "6999", "113",
    "61", "63", "3404", "3418", "4909", "4517", "4516", "4464", "4458", "3732", "4068", "3156",
    "3183", "3053", "2068", "2070", "2071", "2149", "2016", "2019", "2025", "2026", "2046", "2047",
    "3412", "2534", "4110", "4127", "4157", "4288", "6646", "1705", "1515", "1517", "1531", "1573",
    "1538", "2421", "2506", "2241", "2242", "2123", "2225", "2226", "2322", "2344", "4294",
  ],
  "fdc-sr": [],
};

/**
 * Patterns used by --propose to suggest candidates: common, affordable foods
 * for a student / young-adult audience. `max` limits how many matches per
 * pattern are suggested (shortest descriptions first).
 */
const CANDIDATE_PATTERNS = [
  // Poultry, meat, fish, eggs
  [/^chicken, broiler.*breast.*meat only.*(raw|roasted|grilled)/i, 3],
  [/^chicken, broiler.*thigh.*meat only.*(raw|roasted)/i, 2],
  [/^chicken, broiler.*drumstick.*meat only.*(roasted)/i, 1],
  [/^chicken, ground/i, 2],
  [/^turkey.*breast.*meat only.*roasted/i, 1],
  [/^turkey, ground/i, 2],
  [/^beef, ground.*(85|90|93|95)%/i, 4],
  [/^beef.*(sirloin|eye of round|flank).*lean.*(broiled|grilled|roasted)/i, 3],
  [/^pork.*(tenderloin|loin).*lean.*(roasted|broiled)/i, 2],
  [/^pork, ground/i, 1],
  [/^pork.*bacon.*cooked/i, 1],
  [/^ham.*(sliced|lean)/i, 2],
  [/^lamb, ground/i, 1],
  [/^egg, (whole|white|yolk).*(raw|boiled|fried|scrambled|poached)/i, 6],
  [/^(fish, )?salmon, atlantic.*(raw|cooked|baked)/i, 2],
  [/^(fish, )?salmon.*canned/i, 1],
  [/^(fish, )?tuna.*(light|white).*canned in water/i, 2],
  [/^(fish, )?(tilapia|cod|pollock|haddock).*(raw|cooked|baked)/i, 4],
  [/^(fish, )?sardine.*canned/i, 1],
  [/^(fish, )?mackerel.*canned/i, 1],
  [/^(crustaceans, )?shrimp.*(raw|cooked)/i, 2],
  [/^tofu.*(firm|regular|extra firm)/i, 3],
  [/^tempeh/i, 1],
  [/^seitan|wheat gluten/i, 1],
  // Dairy and alternatives
  [/^milk.*(fluid|partly skimmed|skim|whole|homogenized).*(3\.25|2%|1%|skim|0%)/i, 4],
  [/^milk.*chocolate/i, 1],
  [/^yogurt.*plain/i, 3],
  [/^yogurt.*greek/i, 3],
  [/^yogurt.*fruit/i, 1],
  [/^cheese, (cheddar|mozzarella|cottage|feta|parmesan|swiss|ricotta|cream|processed)/i, 10],
  [/^kefir/i, 1],
  [/^(beverage|soy beverage|soymilk|soy milk).*(soy)/i, 2],
  [/(almond|oat).*(beverage|milk)/i, 2],
  [/^butter.*(salted|unsalted|regular)/i, 1],
  [/^cream.*(table|half and half|whipping|sour)/i, 3],
  [/^ice cream.*vanilla/i, 1],
  // Grains
  [/^oats?\b|^cereal.*oat/i, 4],
  [/^rice, (white|brown).*(cooked|long-grain|parboiled)/i, 4],
  [/^rice, wild.*cooked/i, 1],
  [/^pasta.*(cooked|dry)/i, 4],
  [/^noodles.*(egg|rice|ramen|instant).*(cooked|dry)/i, 3],
  [/^bread.*(whole wheat|white|multigrain|rye|pita|bagel|naan|tortilla)/i, 8],
  [/^(bagel|english muffin|tortilla|pita)/i, 4],
  [/^quinoa.*cooked/i, 1],
  [/^couscous.*cooked/i, 1],
  [/^barley.*cooked/i, 1],
  [/^bulgur.*cooked/i, 1],
  [/^cereal.*(bran|corn flakes|crisp rice|granola|shredded wheat|toasted oat)/i, 6],
  [/^(crackers|rice cake)/i, 3],
  [/^(flour, (whole wheat|all-purpose|wheat))/i, 2],
  [/^(cornmeal|polenta)/i, 1],
  [/^popcorn/i, 2],
  // Legumes
  [/^(beans|bean), .*(black|kidney|navy|pinto|white|baked).*(canned|cooked|boiled)/i, 8],
  [/^chickpeas.*(canned|cooked|boiled)/i, 2],
  [/^lentils.*(boiled|cooked|canned)/i, 2],
  [/^(peas, split).*(boiled|cooked)/i, 1],
  [/^(edamame|soybeans.*green)/i, 1],
  [/^hummus/i, 1],
  [/^peanut butter/i, 2],
  [/^peanuts/i, 2],
  // Fruit
  [
    /^(apples?|bananas?|oranges?|pears?|grapes?|strawberries|blueberries|raspberries|blackberries|cantaloupe|watermelon|pineapple|mango|kiwi|peach|plums?|cherries|grapefruit|clementines?|tangerines?|lemons?|limes?|avocados?|apricots?|nectarines?|pomegranates?|papaya|cranberries)\b.*raw/i,
    40,
  ],
  [/^(raisins|dates|prunes|apricots, dried|cranberries, dried)/i, 4],
  [/^(fruit cocktail|peaches|pears|pineapple|mandarin).*canned/i, 3],
  [/^(apple|orange|grape|cranberry).*juice/i, 4],
  [/^applesauce/i, 1],
  [/(blueberries|strawberries|raspberries|mixed berries).*frozen/i, 3],
  // Vegetables
  [
    /^(broccoli|carrots?|spinach|kale|lettuce|tomatoes|tomato|cucumber|peppers?, sweet|onions?|garlic|cabbage|cauliflower|celery|zucchini|squash|mushrooms|green beans|beans, snap|asparagus|brussels sprouts|beets?|corn, sweet|peas, green|sweet potato|potatoes?|eggplant|radish|bok choy|cabbage, chinese|turnip|parsnip|leeks?|arugula|collards|mixed vegetables)\b.*(raw|boiled|baked|cooked|frozen|canned)/i,
    60,
  ],
  [/^(tomato).*(sauce|paste|canned)/i, 3],
  [/^(salsa|pickles?|sauerkraut|kimchi)/i, 3],
  // Nuts and seeds
  [/^(nuts?, )?(almonds|walnuts|cashews|pecans|pistachio|hazelnuts|brazilnuts|mixed nuts)/i, 8],
  [/^(seeds?, )?(sunflower|pumpkin|chia|flax|sesame|hemp)/i, 6],
  [/^(almond butter|tahini)/i, 2],
  // Fats and oils
  [/^oil, (olive|canola|vegetable|sunflower|coconut|sesame|avocado)/i, 6],
  [/^(margarine|mayonnaise)/i, 3],
  [/^(salad dressing)/i, 3],
  // Common prepared items and others
  [
    /^(pizza|lasagna|macaroni and cheese|chili con carne|burrito|sandwich|hamburger|hot dog|frankfurter|sausage|chicken nuggets|french fries|soup)/i,
    20,
  ],
  [/^(granola bar|protein bar|cereal bar)/i, 3],
  [/^(honey|maple syrup|sugar, (white|brown)|jam)/i, 5],
  [/^(chocolate, dark|chocolate, milk)/i, 2],
  [/^(potato chips|tortilla chips|pretzels)/i, 3],
  [/^(ketchup|mustard|soy sauce|barbecue sauce|hot sauce)/i, 5],
  [/^(coffee|tea).*(brewed)/i, 2],
  [/^(beverage, )?(cola|soft drink|sports drink)/i, 2],
  [/^(protein powder|whey)/i, 2],
];

/** Source food-group names → the app's coarse groups. First match wins. */
const GROUP_RULES = [
  [/dairy|milk|cheese/i, "dairy"],
  [/poultry|beef|pork|lamb|veal|game|sausage|luncheon|finfish|shellfish|fish|egg/i, "protein"],
  [/legume|bean|soy/i, "legumes"],
  [/nut|seed/i, "nuts-seeds"],
  [/fruit/i, "fruit"],
  [/vegetable/i, "vegetables"],
  [/cereal|grain|pasta|baked|bread/i, "grains"],
  [/fat|oil/i, "fats-oils"],
  [/fast food|meal|entree|mixed dish|soup|sauce|snack|sweet|beverage|spice|baby/i, "prepared"],
];

const NUTRIENTS = {
  calories: { tag: ["ENERC_KCAL"], code: ["208"] },
  proteinG: { tag: ["PROCNT"], code: ["203"] },
  carbsG: { tag: ["CHOCDF"], code: ["205"] },
  fatG: { tag: ["FAT"], code: ["204"] },
  fiberG: { tag: ["FIBTG"], code: ["291"] },
};

// ------------------------------------------------------------------- args

function parseArgs(argv) {
  const out = { propose: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--propose") out.propose = true;
    else if (a.startsWith("--")) {
      const v = argv[i + 1];
      if (v == null || v.startsWith("--")) fail(`Missing value for ${a}`);
      out[a.slice(2)] = v;
      i++;
    } else fail(`Unexpected argument: ${a}`);
  }
  return out;
}

class BuildError extends Error {}

function fail(msg) {
  throw new BuildError(`build-food-db: ${msg}`);
}

// -------------------------------------------------------------------- csv

/** RFC 4180 CSV parser (quoted fields, doubled quotes, CRLF). Returns rows of strings. */
export function parseCsv(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function decode(buf) {
  // CNF 2015 files are Windows-1252 / Latin-1; FDC files are UTF-8.
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(buf);
  return utf8.includes("\uFFFD") ? new TextDecoder("latin1").decode(buf) : utf8;
}

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Finds a file in `dir` whose name matches one of `names` (case/space/underscore-insensitive). */
function findFile(dir, names, files) {
  const wanted = names.map(norm);
  const hit = readdirSync(dir).find((f) => wanted.includes(norm(f.replace(/\.csv$/i, ""))));
  if (!hit) fail(`None of [${names.join(", ")}] found in ${dir}`);
  const path = join(dir, hit);
  const buf = readFileSync(path);
  files.push({
    name: basename(path),
    bytes: statSync(path).size,
    sha256: createHash("sha256").update(buf).digest("hex"),
  });
  return parseTable(decode(buf), hit);
}

function parseTable(text, label) {
  const [header, ...rows] = parseCsv(text);
  const cols = header.map((h) => norm(h));
  return {
    label,
    header,
    rows,
    /** Index of the first column matching one of `names`; fails loudly when required. */
    col(names, required = true) {
      for (const n of names) {
        const i = cols.indexOf(norm(n));
        if (i !== -1) return i;
      }
      if (required)
        fail(`${label}: none of the columns [${names.join(", ")}] in header [${header.join(", ")}]`);
      return -1;
    },
  };
}

const toNum = (s) => {
  if (s == null) return null;
  const t = String(s).trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

// ---------------------------------------------------------------- readers

function readCnf(dir, files) {
  const foodT = findFile(dir, ["FOOD NAME", "food_name"], files);
  const groupT = findFile(dir, ["FOOD GROUP", "cnf_food_group", "food_group"], files);
  const nutNameT = findFile(dir, ["NUTRIENT NAME", "nutrient_name"], files);
  const amountT = findFile(dir, ["NUTRIENT AMOUNT", "nutrient_amount"], files);
  const measureT = findFile(dir, ["MEASURE NAME", "measure_name"], files);
  const convT = findFile(dir, ["CONVERSION FACTOR", "measure_weight_conversion"], files);

  const groups = new Map();
  {
    const id = groupT.col(["FoodGroupID", "food_group_id", "CNF_Food_Group_Code"]);
    const name = groupT.col([
      "FoodGroupName",
      "food_group_name",
      "FoodGroupNameE",
      "food_group_name_en",
      "CNF_Food_Group_Description_EN",
    ]);
    for (const r of groupT.rows) groups.set(r[id], r[name]);
  }

  const foods = new Map();
  {
    const id = foodT.col(["FoodID", "food_id", "Food_Code"]);
    const desc = foodT.col([
      "FoodDescription",
      "food_description",
      "FoodDescriptionE",
      "food_description_en",
      "Food_Description_EN",
    ]);
    const grp = foodT.col(["FoodGroupID", "food_group_id", "CNF_Food_Group_Code"]);
    for (const r of foodT.rows)
      foods.set(r[id], { id: r[id], description: r[desc], groupName: groups.get(r[grp]) ?? "" });
  }

  const nutrientKey = nutrientKeyMap(nutNameT, {
    id: ["NutrientID", "nutrient_id", "Nutrient_Code"],
    tag: ["Tagname", "tag_name", "NutrientSymbol", "nutrient_symbol"],
    code: ["NutrientCode", "nutrient_code"],
  });
  const amounts = new Map();
  {
    const fid = amountT.col(["FoodID", "food_id", "Food_Code"]);
    const nid = amountT.col(["NutrientID", "nutrient_id", "Nutrient_Code"]);
    const val = amountT.col(["NutrientValue", "nutrient_value", "Nutrient_Amount"]);
    for (const r of amountT.rows) {
      const key = nutrientKey.get(r[nid]);
      if (!key) continue;
      const v = toNum(r[val]);
      if (v == null) continue;
      if (!amounts.has(r[fid])) amounts.set(r[fid], {});
      amounts.get(r[fid])[key] = v;
    }
  }

  const measures = new Map();
  {
    const id = measureT.col(["MeasureID", "measure_id", "Measure_Code"]);
    const desc = measureT.col([
      "MeasureDescription",
      "measure_description",
      "MeasureDescriptionE",
      "measure_description_en",
      "Measure_Description_and_Unit_EN",
    ]);
    for (const r of measureT.rows) measures.set(r[id], r[desc]);
  }

  // CNF 2015: ConversionFactorValue multiplies the 100 g values (grams = factor × 100).
  // CNF 2026: Measure_Weight_Conversion is already in grams, and the file also
  // holds refuse (type 3) and yield (type 9) rows, which are not portions:
  // only user-defined measures (type 6) are kept. Any other layout must give
  // grams explicitly; otherwise the build stops.
  const portions = new Map();
  {
    const fid = convT.col(["FoodID", "food_id", "Food_Code"]);
    const mid = convT.col(["MeasureID", "measure_id", "Measure_Code"]);
    const factor = convT.col(["ConversionFactorValue", "conversion_factor_value"], false);
    const gramsCol =
      factor === -1
        ? convT.col(["weight_g", "gram_weight", "weight_grams", "measure_weight_g", "Measure_Weight_Conversion"])
        : -1;
    const typeCol = convT.col(["Measure_Type_Code"], false);
    for (const r of convT.rows) {
      if (typeCol !== -1 && r[typeCol]?.trim() !== "6") continue;
      const g = factor !== -1 ? mul100(toNum(r[factor])) : toNum(r[gramsCol]);
      const label = measures.get(r[mid]);
      if (g == null || !label) continue;
      if (!portions.has(r[fid])) portions.set(r[fid], []);
      portions.get(r[fid]).push({ label, grams: g });
    }
  }

  return { foods, amounts, portions };
}

const mul100 = (f) => (f == null ? null : Math.round(f * 100 * 1000) / 1000);

function readFdcSr(dir, files) {
  const foodT = findFile(dir, ["food"], files);
  const catT = findFile(dir, ["food_category"], files);
  const nutT = findFile(dir, ["nutrient"], files);
  const fnT = findFile(dir, ["food_nutrient"], files);
  const portionT = findFile(dir, ["food_portion"], files);
  const unitT = findFile(dir, ["measure_unit"], files);

  const cats = new Map();
  {
    const id = catT.col(["id"]);
    const d = catT.col(["description"]);
    for (const r of catT.rows) cats.set(r[id], r[d]);
  }
  const foods = new Map();
  {
    const id = foodT.col(["fdc_id"]);
    const d = foodT.col(["description"]);
    const c = foodT.col(["food_category_id"]);
    for (const r of foodT.rows)
      foods.set(r[id], { id: r[id], description: r[d], groupName: cats.get(r[c]) ?? "" });
  }
  const nutrientKey = new Map();
  {
    const id = nutT.col(["id"]);
    const nbr = nutT.col(["nutrient_nbr"]);
    const unit = nutT.col(["unit_name"]);
    for (const r of nutT.rows) {
      for (const [key, spec] of Object.entries(NUTRIENTS)) {
        // Energy 208 is reported in KCAL; skip the kJ row that shares a name.
        if (
          spec.code.includes(String(r[nbr]).replace(/\.0+$/, "")) &&
          (key !== "calories" || /kcal/i.test(r[unit]))
        )
          nutrientKey.set(r[id], key);
      }
    }
  }
  const amounts = new Map();
  {
    const fid = fnT.col(["fdc_id"]);
    const nid = fnT.col(["nutrient_id"]);
    const amt = fnT.col(["amount"]);
    for (const r of fnT.rows) {
      const key = nutrientKey.get(r[nid]);
      const v = key ? toNum(r[amt]) : null;
      if (v == null) continue;
      if (!amounts.has(r[fid])) amounts.set(r[fid], {});
      amounts.get(r[fid])[key] = v;
    }
  }
  const units = new Map();
  {
    const id = unitT.col(["id"]);
    const n = unitT.col(["name"]);
    for (const r of unitT.rows) units.set(r[id], r[n]);
  }
  const portions = new Map();
  {
    const fid = portionT.col(["fdc_id"]);
    const amount = portionT.col(["amount"]);
    const unit = portionT.col(["measure_unit_id"]);
    const desc = portionT.col(["portion_description"]);
    const mod = portionT.col(["modifier"]);
    const gw = portionT.col(["gram_weight"]);
    for (const r of portionT.rows) {
      const g = toNum(r[gw]);
      const u = units.get(r[unit]);
      const parts = [r[amount], u && u !== "undetermined" ? u : "", r[mod]]
        .map((s) => (s ?? "").trim())
        .filter(Boolean);
      const label = (r[desc] ?? "").trim() || parts.join(" ");
      if (g == null || !label) continue;
      if (!portions.has(r[fid])) portions.set(r[fid], []);
      portions.get(r[fid]).push({ label, grams: g });
    }
  }
  return { foods, amounts, portions };
}

function nutrientKeyMap(table, cols) {
  const id = table.col(cols.id);
  const tag = table.col(cols.tag, false);
  const code = table.col(cols.code, false);
  if (tag === -1 && code === -1) fail(`${table.label}: no tag name or nutrient code column`);
  const out = new Map();
  for (const r of table.rows) {
    for (const [key, spec] of Object.entries(NUTRIENTS)) {
      if (
        (tag !== -1 && spec.tag.includes(r[tag]?.trim().toUpperCase())) ||
        (code !== -1 && spec.code.includes(r[code]?.trim()))
      )
        out.set(r[id], key);
    }
  }
  const found = new Set(out.values());
  for (const key of Object.keys(NUTRIENTS))
    if (!found.has(key)) fail(`${table.label}: nutrient ${key} not found`);
  return out;
}

// ----------------------------------------------------------------- shaping

/** Readable name: collapse whitespace, drop trailing punctuation, capitalise the first letter. */
export function cleanName(desc) {
  const s = String(desc)
    .replace(/\s+/g, " ")
    .replace(/\s+,/g, ",")
    .replace(/[,;\s]+$/, "")
    .trim();
  if (!s) return s;
  const lower = s === s.toUpperCase() ? s.toLowerCase() : s;
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function groupFor(groupName, description = "") {
  // Sources file eggs under "Dairy and Egg Products"; for the app they are a protein food.
  if (/^eggs?\b/i.test(description)) return "protein";
  for (const [re, g] of GROUP_RULES) if (re.test(groupName)) return g;
  return "other";
}

const r1 = (n) => Math.round(n * 10) / 10;

export function shapePortions(list) {
  const seen = new Set();
  const out = [];
  for (const p of list ?? []) {
    const label = cleanName(p.label);
    const grams = r1(p.grams);
    if (!(grams > 0 && grams <= 2000)) continue;
    const key = label.toLowerCase();
    if (seen.has(key) || key === "100 g" || key === "100g") continue;
    seen.add(key);
    out.push({ label, grams });
    if (out.length >= 6) break;
  }
  out.push({ label: "100 g", grams: 100 });
  return out;
}

export function shapeFood(source, raw, amounts, portions) {
  const a = amounts ?? {};
  const pick = (k) => (typeof a[k] === "number" ? a[k] : null);
  return {
    id: `${source}:${raw.id}`,
    name: cleanName(raw.description),
    group: groupFor(raw.groupName, raw.description),
    per100g: {
      calories: pick("calories"),
      proteinG: pick("proteinG"),
      carbsG: pick("carbsG"),
      fatG: pick("fatG"),
      fiberG: pick("fiberG"),
    },
    portions: shapePortions(portions),
  };
}

const SOURCE_META = {
  cnf: {
    sourceName: "Canadian Nutrient File",
    publisher: "Health Canada",
    licence: "Open Government Licence – Canada",
  },
  "fdc-sr": {
    sourceName: "USDA FoodData Central – SR Legacy",
    publisher: "U.S. Department of Agriculture, Agricultural Research Service",
    licence: "U.S. Public Domain",
  },
};

// -------------------------------------------------------------------- main

/**
 * Shapes the curated foods into the output document. Throws (via fail) when a
 * curated id is missing from the source or repeated, so a stale id list can
 * never silently drop or duplicate foods.
 *
 * @param {{ source: string, data: any, files: any[], ids: (string|number)[], version: string, retrieved: string, builtOn?: string }} opts
 */
export function buildDataset({ source, data, files, ids, version, retrieved, builtOn }) {
  const foods = [];
  const missing = [];
  for (const id of ids) {
    const raw = data.foods.get(String(id));
    if (!raw) {
      missing.push(id);
      continue;
    }
    foods.push(shapeFood(source, raw, data.amounts.get(raw.id), data.portions.get(raw.id)));
  }
  if (missing.length) fail(`Curated ids not in the source files: ${missing.join(", ")}`);
  const dupes = foods.map((f) => f.id).filter((id, i, arr) => arr.indexOf(id) !== i);
  if (dupes.length) fail(`Duplicate curated ids: ${[...new Set(dupes)].join(", ")}`);
  return {
    meta: {
      schemaVersion: 1,
      status: "built",
      source,
      ...SOURCE_META[source],
      sourceVersion: version,
      retrievedOn: retrieved,
      builtOn: builtOn ?? new Date().toISOString().slice(0, 10),
      files: [...files].sort((x, y) => x.name.localeCompare(y.name)),
      count: foods.length,
      note: "Values are per 100 g as published by the source. null = not reported by the source.",
    },
    foods,
  };
}

/** Reads a source directory into { foods, amounts, portions } maps plus file checksums. */
export function readSource(source, dir) {
  const files = [];
  const data = source === "cnf" ? readCnf(dir, files) : readFdcSr(dir, files);
  return { data, files };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const source = args.source;
  if (!SOURCE_META[source]) fail(`--source must be one of: ${Object.keys(SOURCE_META).join(", ")}`);
  if (!args.dir) fail("--dir <directory of extracted CSV files> is required");
  const dir = resolve(args.dir);
  const { data, files } = readSource(source, dir);

  if (args.propose) {
    const all = [...data.foods.values()];
    const chosen = new Set();
    for (const [re, max] of CANDIDATE_PATTERNS) {
      const hits = all
        .filter((f) => re.test(f.description) && !chosen.has(f.id) && data.amounts.has(f.id))
        .sort((x, y) => x.description.length - y.description.length)
        .slice(0, max);
      console.log(`// ${re}`);
      for (const h of hits) {
        chosen.add(h.id);
        console.log(`  ${JSON.stringify(h.id)}, // ${h.description}`);
      }
    }
    console.error(
      `build-food-db: ${chosen.size} candidates proposed. Review, then paste into CURATED_IDS.${source}.`,
    );
    return;
  }

  if (!args.version) fail('--version is required, e.g. --version "CNF 2026"');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(args.retrieved ?? ""))
    fail("--retrieved YYYY-MM-DD (date the files were downloaded) is required");
  const ids = CURATED_IDS[source];
  if (!ids.length)
    fail(
      `CURATED_IDS.${source} is empty. Run with --propose first and paste the reviewed ids into the script.`,
    );
  const out = buildDataset({ source, data, files, ids, version: args.version, retrieved: args.retrieved });
  const foods = out.foods;
  const outPath = resolve(args.out ?? DEFAULT_OUT);
  // One food per line keeps diffs reviewable without much size overhead.
  const json = `{"meta":${JSON.stringify(out.meta, null, 2)},\n"foods":[\n${foods.map((f) => JSON.stringify(f)).join(",\n")}\n]}`;
  JSON.parse(json);
  writeFileSync(outPath, json + "\n");
  if (json.length > 400 * 1024)
    console.warn("build-food-db: output is over 400 KB; consider trimming CURATED_IDS or portions.");
  console.log(
    `build-food-db: wrote ${foods.length} foods (${(json.length / 1024).toFixed(1)} KB) to ${outPath}`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error(err instanceof BuildError ? err.message : err);
    process.exit(1);
  }
}
