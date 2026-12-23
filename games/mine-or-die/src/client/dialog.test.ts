/**
 * The dialogs stay centred (d319). The site's stylesheet resets `margin` on everything, which takes
 * away the `margin: auto` a modal `<dialog>` is centred by. jsdom has no layout, so this reads the
 * stylesheet.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./mine-or-die.css", import.meta.url), "utf8");
const rule = (selector: string): string => {
  const at = css.indexOf(`\n${selector} {`);
  if (at < 0) throw new Error(`no rule for ${selector}`);
  return css.slice(at, css.indexOf("\n}", at + 1));
};

describe("the game's dialogs", () => {
  it("centres a modal dialog", () => {
    expect(rule(".mod-dialog")).toMatch(/\n {2}margin: auto;/);
  });

  it("leaves the full-screen overview full screen", () => {
    const overview = rule(".mod-overview");
    expect(overview).toMatch(/\n {2}margin: 0;/);
    expect(overview).toMatch(/\n {2}width: 100%;/);
    expect(overview).toMatch(/\n {2}height: 100%;/);
  });
});
