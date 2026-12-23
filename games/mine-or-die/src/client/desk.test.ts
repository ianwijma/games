/**
 * The desktop panel's query and the owner's rule for the player's own items: always 2 rows of 5.
 * jsdom has no layout, so this reads the stylesheet.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DESK_QUERY } from "./desk";

const css = readFileSync(new URL("./mine-or-die.css", import.meta.url), "utf8");

/** Every rule as its selectors and declarations, `@media` wrappers left out. */
const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
  (m) => ({ selector: (m[1] ?? "").trim(), body: m[2] ?? "" }),
);

describe("the desktop panel", () => {
  it("applies by the same width and height in the page and in the stylesheet", () => {
    expect(css).toContain(`@media ${DESK_QUERY} {`);
  });
});

describe("the player's own items", () => {
  it("are 2 rows of 5: nothing gives their grid another number of columns", () => {
    const columns = rules
      // `.mod-grid` of the bag: its own rules, not the look-only panel's.
      .filter((r) => /\.mod-grid$/m.test(r.selector) && !r.selector.includes(".mod-others"))
      .flatMap((r) => [...r.body.matchAll(/grid-template-columns:\s*([^;]+);/g)].map((m) => m[1]));
    expect(columns.sort()).toEqual(["repeat(5, 1fr)", "repeat(5, var(--mod-bag-slot))"]);
  });
});
