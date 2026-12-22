/**
 * The price slip and the button row (3A, browser pass at 390 x 844): the slip is nearly as wide as the
 * screen and tall (14 rows), and its bottom ran down behind the chat button, which hid the last digit
 * of "$12,000". jsdom has no layout, so this reads the stylesheet: the slip ends above the button row,
 * except on a short phone on its side, which has no row above the hotbar.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./mine-or-die.css", import.meta.url), "utf8");

/** The `max-height` of every `.mod-slip` rule, in file order. */
function slipMaxHeights(): string[] {
  return [...css.matchAll(/\.mod-slip\s*\{([^}]*(?:\{[^}]*\}[^}]*)*?)\n\s*\}/g)]
    .map((m) => /max-height:\s*calc\(([\s\S]*?)\);/.exec(m[1] ?? "")?.[1])
    .filter((v): v is string => v !== undefined);
}

describe("the price slip's height", () => {
  const [base, landscape] = slipMaxHeights();

  it("ends above the button row, as the machine panel does", () => {
    expect(base).toContain("var(--mod-btn-h)");
    expect(base).toContain("var(--mod-hotbar)");
  });

  // The hotbar is 64 px plus the bottom inset tall (34 px on a 390 x 844 phone with a home bar), and
  // the button row sits on top of it: without the inset the slip ran behind the button.
  it("leaves the bottom safe area out, as the hotbar's height has it in", () => {
    expect(base).toContain("env(safe-area-inset-bottom, 0px)");
    expect(landscape).toContain("env(safe-area-inset-bottom, 0px)");
  });

  it("on a short phone on its side it keeps the room, with no button row above the hotbar", () => {
    expect(landscape).toBeDefined();
    expect(landscape).not.toContain("--mod-btn-h");
    expect(landscape).toContain("var(--mod-hotbar)");
    const at = css.indexOf(landscape ?? "never");
    expect(
      css.lastIndexOf("@media (orientation: landscape) and (max-height: 500px)", at),
    ).toBeGreaterThan(css.lastIndexOf(".mod-slip-hint", at));
  });
});
