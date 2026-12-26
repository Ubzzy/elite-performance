/**
 * Server-render checks that every optional or sensitive profile field says why
 * it is asked, and that the explanation is linked to the field for screen readers.
 */
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { draftFromInput } from "@/lib/profile/draft";
import { defaultProfileInput } from "@/lib/profile/schema";

import { BodyFields, EquipmentFields, GoalFields, LifestyleFields } from "./profile-fields";

const props = {
  draft: draftFromInput(defaultProfileInput()),
  onDraftChange: () => undefined,
  errors: {},
  idPrefix: "t",
};

/** The text of the element with `id`, tags stripped. */
function textOf(html: string, id: string): string {
  const m = new RegExp(`id="${id}"[^>]*>([\\s\\S]*?)</p>`).exec(html);
  return (m?.[1] ?? "").replace(/<[^>]+>/g, "");
}

/** The aria-describedby ids on the element with `id`. */
function describedBy(html: string, id: string): string[] {
  const tag = new RegExp(`<[^>]*id="${id}"[^>]*>`).exec(html)?.[0] ?? "";
  return (/aria-describedby="([^"]+)"/.exec(tag)?.[1] ?? "").split(" ").filter(Boolean);
}

describe("profile field explanations", () => {
  it("explains the name field and links it", () => {
    const html = renderToStaticMarkup(h(GoalFields, props));
    expect(describedBy(html, "t-name")).toContain("t-name-why");
    expect(textOf(html, "t-name-why")).toMatch(/greet you/);
    expect(html).toContain("Optional, up to");
  });

  it("links age, height and weight to one shared note and explains body fat and sex", () => {
    const html = renderToStaticMarkup(h(BodyFields, props));
    for (const id of ["t-age", "t-height", "t-weight"]) expect(describedBy(html, id)).toContain("t-body-why");
    expect(textOf(html, "t-body-why")).toMatch(/calorie, protein and water/);
    expect(textOf(html, "t-bodyfat-hint")).toMatch(/Not used in any calculation yet/);
    expect(textOf(html, "t-sex-why")).toMatch(/calorie estimate/);
    expect(html).toMatch(/<fieldset[^>]*aria-describedby="t-sex-why"/);
  });

  it("explains movements to avoid and the free-text note", () => {
    const html = renderToStaticMarkup(h(EquipmentFields, props));
    expect(html).toContain("left out of your plan");
    expect(describedBy(html, "t-limitation-notes")).toContain("t-limitation-notes-why");
    expect(textOf(html, "t-limitation-notes-why")).toMatch(/plan doesn.*t read it/);
  });

  it("explains activity, sleep, diet and allergies", () => {
    const html = renderToStaticMarkup(h(LifestyleFields, props));
    expect(html).toContain("estimate daily calories");
    expect(describedBy(html, "t-sleep")).toContain("t-sleep-hint");
    expect(textOf(html, "t-sleep-hint")).toMatch(/recovery check-in/);
    expect(html).toContain("Meal ideas on the Nutrition page");
    expect(html).toContain("Food search isn&#x27;t filtered");
    // Every fieldset with a hint points at it.
    for (const tag of html.match(/<fieldset[^>]*>/g) ?? []) expect(tag).toContain("aria-describedby=");
  });
});
