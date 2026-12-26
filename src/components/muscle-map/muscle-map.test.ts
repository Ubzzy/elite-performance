import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MUSCLE_GROUPS } from "@/lib/types";

import { HIGHLIGHT_FILL, LEVEL_FILL, MuscleMap, MuscleMapLegend } from "./muscle-map";

const count = (html: string, needle: string) => html.split(needle).length - 1;

describe("MuscleMap markup", () => {
  it("renders one button per muscle with a single tab stop and the selection pressed", () => {
    const html = renderToStaticMarkup(
      createElement(MuscleMap, { label: "Map", onSelect: () => {}, selected: "lats" }),
    );
    expect(count(html, 'role="button"')).toBe(MUSCLE_GROUPS.length);
    expect(count(html, 'tabindex="0"')).toBe(1);
    expect(count(html, 'aria-pressed="true"')).toBe(1);
    expect(html).toMatch(/data-muscle="lats" role="button" tabindex="0" aria-pressed="true"/);
    // Two figures, each with captions, plus a screen-reader list of every muscle.
    expect(count(html, "<svg")).toBe(2);
    for (const m of ["Lats", "Upper chest", "Adductors"]) expect(html).toContain(`<li>${m}</li>`);
  });

  it("uses the describe prop for accessible names", () => {
    const html = renderToStaticMarkup(
      createElement(MuscleMap, { label: "Map", onSelect: () => {}, describe: (m) => `${m} described` }),
    );
    expect(html).toContain('aria-label="chest described"');
  });

  it("is a plain image without controls when not interactive", () => {
    const html = renderToStaticMarkup(createElement(MuscleMap, { label: "Bench press", view: "front" }));
    expect(html).not.toContain('role="button"');
    expect(html).toContain('role="img" aria-label="Bench press, front view"');
    expect(count(html, "<svg")).toBe(1);
  });

  it("colours highlight mode by role", () => {
    const html = renderToStaticMarkup(
      createElement(MuscleMap, {
        label: "Bench",
        view: "front",
        highlight: { primary: ["chest"], secondary: ["triceps", "front_delts"] },
      }),
    );
    expect(html).toContain(`fill:${HIGHLIGHT_FILL.primary}`);
    expect(html).toContain(`fill:${HIGHLIGHT_FILL.secondary}`);
  });

  it("maps intensities to the five-step scale", () => {
    const html = renderToStaticMarkup(
      createElement(MuscleMap, { label: "Map", intensities: { chest: 1, quads: 0.25 }, view: "front" }),
    );
    expect(html).toContain(`fill:${LEVEL_FILL[4]}`);
    expect(html).toContain(`fill:${LEVEL_FILL[1]}`);
    expect(html).toContain(`fill:${LEVEL_FILL[0]}`);
  });

  it("renders the legend labels", () => {
    const html = renderToStaticMarkup(createElement(MuscleMapLegend));
    for (const l of ["Not trained", "Light", "Moderate", "Productive", "High"]) expect(html).toContain(l);
  });
});
