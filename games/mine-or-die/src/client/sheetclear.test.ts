/**
 * The inventory sheet keeps clear of the minimap (3B). On a short phone on its side (667 x 320) a
 * centred 480 px sheet ran 5 px under the minimap, tabs included. jsdom has no layout, so this reads
 * the stylesheet: the minimap's size and edge distance, and the rule that leaves room for them.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./mine-or-die.css", import.meta.url), "utf8");

describe("the sheet and the minimap on a short phone", () => {
  const block = (() => {
    const head = "@media (max-width: 711px) and (max-height: 520px) {";
    const at = css.indexOf(head);
    if (at < 0) throw new Error("no short-phone rule for .mod-sheet");
    return css.slice(at, css.indexOf("\n}\n", at));
  })();

  it("leaves the minimap's width, its edge distance and 8 px of air on the right", () => {
    // 96 px of map + 2 x 2 px edge, 8 px from the screen's edge, 8 px of air.
    const minimap = 96 + 4 + 8;
    expect(block).toContain(`margin-right: ${minimap + 8}px`);
    expect(block).toContain(`width: min(480px, calc(100% - ${minimap + 8 + 8}px))`);
  });

  it("starts where a centred 480 px sheet would leave less than 8 px of air, and nowhere else", () => {
    // Centred, the sheet's right edge is (W + 480) / 2 and the minimap's left edge is W - 108.
    const tooClose = (w: number): boolean => (w + 480) / 2 > w - 108 - 8;
    expect(tooClose(667)).toBe(true);
    expect(tooClose(711)).toBe(true);
    expect(tooClose(712)).toBe(false);
    expect(tooClose(844)).toBe(false);
    expect(block).toContain("max-width: 711px");
    expect(css).toMatch(/\.mod-minimap \{[^}]*right: max\(8px/);
    expect(css).toMatch(/--mod-minimap: 96px/);
  });
});
