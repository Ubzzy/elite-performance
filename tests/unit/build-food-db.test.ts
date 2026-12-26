/**
 * Tests for scripts/build-food-db.mjs against tiny synthetic files in each
 * supported layout. The numbers are made up for the test, not nutrition data;
 * the point is that whatever the source says is copied through unchanged.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import * as build from "../../scripts/build-food-db.mjs";

const dirs: string[] = [];
function dirWith(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "food-db-test-"));
  dirs.push(dir);
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
  return dir;
}
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const CNF_2015 = {
  "FOOD NAME.csv":
    "FoodID,FoodCode,FoodGroupID,FoodSourceID,FoodDescription,FoodDescriptionF\r\n" +
    '11,11,1,1,"Test food, alpha ",Aliment\r\n' +
    '22,22,2,1,"TEST FOOD, BETA",Aliment\r\n',
  "FOOD GROUP.csv":
    "FoodGroupID,FoodGroupCode,FoodGroupName,FoodGroupNameF\n1,1,Dairy and Egg Products,x\n2,2,Fruits and fruit juices,x\n",
  "NUTRIENT NAME.csv":
    "NutrientID,NutrientCode,NutrientSymbol,NutrientUnit,NutrientName,NutrientNameF,Tagname,NutrientDecimals\n" +
    "203,203,PROT,g,PROTEIN,x,PROCNT,2\n204,204,FAT,g,FAT,x,FAT,2\n205,205,CARB,g,CARB,x,CHOCDF,2\n" +
    "208,208,KCAL,kCal,ENERGY,x,ENERC_KCAL,0\n291,291,TDF,g,FIBRE,x,FIBTG,1\n",
  "NUTRIENT AMOUNT.csv":
    "FoodID,NutrientID,NutrientValue,StandardError,NumberofObservations,NutrientSourceID,NutrientDateOfEntry\n" +
    "11,208,123,,,,\n11,203,4.56,,,,\n11,205,7.8,,,,\n11,204,9.01,,,,\n11,291,0.2,,,,\n" +
    "22,208,50,,,,\n22,203,0.5,,,,\n22,205,12.3,,,,\n22,204,0.1,,,,\n",
  "MEASURE NAME.csv": 'MeasureID,MeasureDescription,MeasureDescriptionF\n1,"1 cup, chopped",x\n2,100ml,x\n',
  "CONVERSION FACTOR.csv":
    "FoodID,MeasureID,ConversionFactorValue,ConvFactorDateOfEntry\n11,1,2.45,\n11,2,1.03,\n22,1,1.5,\n",
};

describe("build-food-db (CNF 2015 layout)", () => {
  const dir = dirWith(CNF_2015);
  const { data, files } = build.readSource("cnf", dir);

  it("copies values verbatim and leaves unreported nutrients null", () => {
    const out = build.buildDataset({
      source: "cnf",
      data,
      files,
      ids: [11, 22],
      version: "T",
      retrieved: "2026-01-01",
      builtOn: "2026-01-02",
    });
    expect(out.foods[0]).toEqual({
      id: "cnf:11",
      name: "Test food, alpha",
      group: "dairy",
      per100g: { calories: 123, proteinG: 4.56, carbsG: 7.8, fatG: 9.01, fiberG: 0.2 },
      portions: [
        { label: "1 cup, chopped", grams: 245 },
        { label: "100ml", grams: 103 },
        { label: "100 g", grams: 100 },
      ],
    });
    expect(out.foods[1]).toMatchObject({
      name: "Test food, beta",
      group: "fruit",
      per100g: { fiberG: null },
    });
    expect(out.meta).toMatchObject({ status: "built", source: "cnf", count: 2, retrievedOn: "2026-01-01" });
    expect(out.meta.files.map((f: { name: string }) => f.name)).toContain("NUTRIENT AMOUNT.csv");
    expect(out.meta.files[0].sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("refuses ids that are not in the source, or repeated", () => {
    expect(() =>
      build.buildDataset({ source: "cnf", data, files, ids: [99], version: "T", retrieved: "2026-01-01" }),
    ).toThrow(/not in the source/);
    expect(() =>
      build.buildDataset({
        source: "cnf",
        data,
        files,
        ids: [11, 11],
        version: "T",
        retrieved: "2026-01-01",
      }),
    ).toThrow(/Duplicate/);
  });

  it("stops on an unknown column layout instead of guessing", () => {
    const odd = dirWith({ ...CNF_2015, "CONVERSION FACTOR.csv": "FoodID,MeasureID,Mystery\n11,1,2\n" });
    expect(() => build.readSource("cnf", odd)).toThrow(/columns/);
  });
});

describe("build-food-db (CNF 2026 layout)", () => {
  const dir = dirWith({
    "Food_Name.csv":
      "\uFEFFFood_Code,Food_Description_EN,Food_Description_FR,Alternate_Description_EN,Alternate_Description_FR,Food_Source_Code,USDA_NDB_Code,CNF_Food_Group_Code,Comment_EN,Comment_FR,ScientificName,Food_Last_Updated_Date\n" +
      '11,"Test food, gamma",x,,,20,,1,,,,2026-01-01\n',
    "CNF_Food_Group.csv":
      "CNF_Food_Group_Code,CNF_Food_Group_Description_EN,CNF_Food_Group_Description_FR\n1,Dairy and Egg Products,x\n",
    "Nutrient_Name.csv":
      "Nutrient_Code,Nutrient_Symbol,Nutrient_Unit,Nutrient_Name_EN,Nutrient_Name_FR,Tagname,Nutrient_Decimals\n" +
      "203,PROT,Gram,Protein,x,PROCNT,2\n204,FAT,Gram,Fat,x,FAT,2\n205,CARB,Gram,Carb,x,CHOCDF,2\n" +
      "208,KCAL,kilocalorie,Energy,x,ENERC_KCAL,0\n268,KJ,kilojoule,Energy,x,ENERC_KJ,0\n291,TDF,Gram,Fibre,x,FIBTG,1\n",
    "Nutrient_Amount.csv":
      "Food_Code,Nutrient_Code,Nutrient_Amount,STD_Error,Observations,Nutrient_Source_Code,Nutrient_Last_Updated_Date\n" +
      "11,208,321,0,0,1,2026-01-01\n11,268,1343,0,0,1,2026-01-01\n11,203,6.5,0,0,1,2026-01-01\n" +
      "11,204,2.25,0,0,1,2026-01-01\n11,205,3.5,0,0,1,2026-01-01\n",
    "Measure_Name.csv":
      "Measure_Code,Measure_Description_and_Unit_EN,Measure_Description_and_Unit_FR\n1,250 ml,x\n2,refuse,x\n3,yield,x\n",
    "Measure_Weight_Conversion.csv":
      "Food_Code,Measure_Type_Code,Measure_Code,Measure_Weight_Conversion,Measure_Weight_Conversion_Last_Updated_Date\n" +
      "11,6,1,257.819,2026-01-01\n11,3,2,12,2026-01-01\n11,9,3,80,2026-01-01\n",
  });
  const { data, files } = build.readSource("cnf", dir);

  it("reads kcal values and gram measure weights, keeping only household measures", () => {
    const out = build.buildDataset({
      source: "cnf",
      data,
      files,
      ids: ["11"],
      version: "T",
      retrieved: "2026-01-01",
    });
    const food = out.foods[0];
    expect(food.per100g).toEqual({ calories: 321, proteinG: 6.5, carbsG: 3.5, fatG: 2.25, fiberG: null });
    // Grams are used as published (no x100, rounded to 0.1 g); refuse and yield rows are not portions.
    expect(food.portions).toEqual([
      { label: "250 ml", grams: 257.8 },
      { label: "100 g", grams: 100 },
    ]);
  });
});

describe("build-food-db (FDC SR Legacy layout)", () => {
  const dir = dirWith({
    "food.csv":
      'fdc_id,data_type,description,food_category_id,publication_date\n7,sr_legacy_food,"Test thing, raw",3,2019-04-01\n',
    "food_category.csv": "id,code,description\n3,0300,Legumes and Legume Products\n",
    "nutrient.csv":
      'id,name,unit_name,nutrient_nbr,rank\n1003,Protein,G,203,1\n1004,"Total lipid (fat)",G,204,1\n1005,"Carbohydrate, by difference",G,205,1\n1008,Energy,KCAL,208,1\n1062,Energy,kJ,268,1\n1079,"Fiber, total dietary",G,291,1\n',
    "food_nutrient.csv":
      "id,fdc_id,nutrient_id,amount\n1,7,1008,321\n2,7,1062,1343\n3,7,1003,21.5\n4,7,1004,1.25\n5,7,1005,60.1\n6,7,1079,15.2\n",
    "food_portion.csv":
      "id,fdc_id,seq_num,amount,measure_unit_id,portion_description,modifier,gram_weight\n1,7,1,1,9999,,cup,184\n",
    "measure_unit.csv": "id,name\n9999,undetermined\n",
  });

  it("reads kcal (not kJ) energy and builds portion labels", () => {
    const { data, files } = build.readSource("fdc-sr", dir);
    const out = build.buildDataset({
      source: "fdc-sr",
      data,
      files,
      ids: ["7"],
      version: "SR Legacy 2018-04",
      retrieved: "2026-01-01",
    });
    expect(out.foods[0]).toEqual({
      id: "fdc-sr:7",
      name: "Test thing, raw",
      group: "legumes",
      per100g: { calories: 321, proteinG: 21.5, carbsG: 60.1, fatG: 1.25, fiberG: 15.2 },
      portions: [
        { label: "1 cup", grams: 184 },
        { label: "100 g", grams: 100 },
      ],
    });
  });
});

describe("parseCsv", () => {
  it("handles quotes, doubled quotes, CRLF and a BOM", () => {
    expect(build.parseCsv('\uFEFFa,b\r\n"x, ""y""",2\n')).toEqual([
      ["a", "b"],
      ['x, "y"', "2"],
    ]);
  });
});
