#!/usr/bin/env node
/**
 * Renders docs/RESEARCH_SOURCES.md from the research registry
 * (src/lib/research/sources.ts and evidence.ts), so the doc never drifts
 * from the data the app and the coach actually use.
 *
 * Usage:
 *   node scripts/build-research-doc.mjs           # write the doc
 *   node scripts/build-research-doc.mjs --check   # exit 1 if the doc is stale
 *
 * The TypeScript modules are loaded with tsx (a dev dependency).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tsImport } from "tsx/esm/api";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "docs/RESEARCH_SOURCES.md");

const mod = await tsImport(join(ROOT, "src/lib/research/render-doc.ts"), import.meta.url);
const markdown = mod.renderResearchDoc();

if (process.argv.includes("--check")) {
  let current = "";
  try {
    current = readFileSync(OUT, "utf8");
  } catch {
    current = "";
  }
  if (current !== markdown) {
    console.error("docs/RESEARCH_SOURCES.md is out of date. Run: node scripts/build-research-doc.mjs");
    process.exit(1);
  }
  console.log("docs/RESEARCH_SOURCES.md is up to date.");
} else {
  writeFileSync(OUT, markdown);
  console.log(`Wrote ${OUT.replace(`${ROOT}/`, "")} (${markdown.length} characters).`);
}
