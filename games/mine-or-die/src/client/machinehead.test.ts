/**
 * The machine panel's head on a narrow screen (3A finding): Close and "Pick recipe" stay in the same
 * place whatever the status says. A flex row that wraps puts the status in the first row when it is
 * short and in the second when it is long, which moves Close. jsdom has no layout, so this reads the
 * stylesheet for the rules that fix the places.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./mine-or-die.css", import.meta.url), "utf8");

/** The text of the `@media (max-width: 560px)` block that styles the head. */
function narrowHead(): string {
  const blocks = css.split("@media (max-width: 560px) {").slice(1);
  const block = blocks.find((b) => b.slice(0, b.indexOf("\n}\n")).includes(".mod-mhead"));
  if (block === undefined) throw new Error("no narrow rules for .mod-mhead");
  return block.slice(0, block.indexOf("\n}\n"));
}

/** What a rule of that block declares for one selector tail (`.mod-mclose`), or null. */
function rule(block: string, tail: string): Record<string, string> | null {
  const found = new RegExp(
    `\\[data-view="machine"\\] ${tail.replace(".", "\\.")}\\s*\\{([^}]*)\\}`,
  );
  const body = found.exec(block)?.[1];
  if (body === undefined) return null;
  return Object.fromEntries(
    body
      .split(";")
      .map((d) => d.split(":").map((s) => s.trim()))
      .filter((d): d is [string, string] => d.length === 2 && d[0] !== ""),
  );
}

describe("the machine panel's head on a phone", () => {
  const block = narrowHead();

  it("is a grid whose last column is the button's, not a row that wraps", () => {
    const head = rule(block, ".mod-mhead");
    expect(head?.display).toBe("grid");
    expect(head?.["grid-template-columns"]).toBe("36px minmax(0, 1fr) auto");
  });

  it("puts Close at the end of row 1 and Pick recipe at the end of row 2, whatever the status", () => {
    expect(rule(block, ".mod-mclose")).toMatchObject({ "grid-column": "3", "grid-row": "1" });
    expect(rule(block, ".mod-mbtn")).toMatchObject({ "grid-column": "3", "grid-row": "2" });
    // The status sits in row 2 beside the button and takes no part in the first row.
    expect(rule(block, ".mod-status")).toMatchObject({ "grid-column": "1 / 3", "grid-row": "2" });
    for (const tail of [".mod-mclose", ".mod-mbtn", ".mod-status", ".mod-mtitle"]) {
      expect(rule(block, tail)?.order, tail).toBeUndefined();
    }
  });
});

/** The declarations of the first top-level rule for `selector`. */
function plain(selector: string): string {
  const at = css.indexOf(`\n${selector} {`);
  if (at < 0) throw new Error(`no rule for ${selector}`);
  const from = at + selector.length + 3;
  return css.slice(from, css.indexOf("\n}\n", from));
}

describe("the machine panel's body on a short screen (3B)", () => {
  it("is tight enough that a Crafter III row, the hint and one row of items fit in 844 x 390", () => {
    // 248 px of panel less its border, its padding and the head's 44 px leaves 184 (measured):
    // the row (94 px with a two-line slot name), the hint, the gaps and one 60 px row of items.
    expect(plain(".mod-machine")).toMatch(/padding:\s*6px max\(8px/);
    expect(plain(".mod-machine")).toMatch(/gap:\s*4px/);
    expect(plain(".mod-mbody")).toMatch(/gap:\s*4px/);
    expect(plain(".mod-mhint")).toMatch(/line-height:\s*16px/);
  });

  it("scrolls with the menu's glow on the edge that has more behind it", () => {
    const body = plain(".mod-mbody");
    expect(body).toMatch(/overflow-y:\s*auto/);
    expect(body).toContain("no-repeat local");
    expect(body).toContain("radial-gradient(farthest-side at 50% 0");
    expect(body).toContain("radial-gradient(farthest-side at 50% 100%");
  });
});
