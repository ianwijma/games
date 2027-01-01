// What the job says about pictures, and for which files it takes them. The pictures themselves need a build, so only that job has those.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { compareRules, isRounding, pixelsApart } from "./compare.mjs";
import { judge, report, tell } from "./pictures.mjs";
import { neverHovers } from "./serve.mjs";

const same = (name) => ({ name, says: "same" });
const differs = (name, count = 12) => {
  return { name, says: "differs", count, steps: 9, of: 1000, box: [1, 2, 30, 40] };
};
const [A, B] = ["phone/map/whole", "phone/play/street"];
/** What came of going through all trips once. */
const round = (...pictures) => ({ pictures, stopped: [] });
const halfway = { name: "phone/map", side: "the base", why: "there is no button" };

describe("what is not the same", () => {
  it("is wrong when it differs both times", () => {
    const { wrong, loose, ...all } = judge(round(differs(A), same(B)), round(differs(A), same(B)));
    expect([wrong, loose]).toEqual([[differs(A)], []]);
    expect(all).toEqual({ same: 1, count: 2, strays: [] });
  });
  it("only does not stand still when it differs one time, whichever that is", () => {
    const once = judge(round(differs(A)), round(same(A)));
    expect([once.wrong, once.loose]).toEqual([[], [differs(A)]]);
    const later = judge(round(differs(A), same(B)), round(differs(A), differs(B)));
    expect([later.wrong, later.loose]).toEqual([[differs(A)], [differs(B)]]);
  });
  it("is wrong when it was not there once more, or never was", () => {
    expect(judge(round(differs(A))).wrong).toEqual([differs(A)]);
    expect(judge(round(differs(A)), round(same(B))).wrong).toEqual([differs(A)]);
    const missing = { name: A, says: "missing", on: "head" };
    expect(judge(round(missing), round(missing)).wrong).toEqual([missing]);
    expect(tell(missing)).toContain("no picture of the pull request");
  });
  it("is a trip that stops halfway both times, also when the pictures are the same", () => {
    const stopped = { pictures: [same(A)], stopped: [halfway] };
    expect(judge(stopped, stopped).wrong).toEqual([halfway]);
    const { wrong, loose } = judge(stopped, round(same(A)));
    expect([wrong, loose]).toEqual([[], [halfway]]);
    expect(tell(halfway)).toBe("phone/map went wrong on the base: there is no button");
  });
  it("comes with how much and where", () => {
    const much = "12 pixels differ, 1.2%, by up to 9 of 255 steps, from 1,2 to 30,40";
    expect(tell(differs(A))).toBe(`${A}: ${much}`);
  });
  it("is not what the browser rounds the other way, but no more than that", () => {
    expect(isRounding({ count: 40, steps: 1 })).toBe(true);
    expect(isRounding({ count: 41, steps: 1 })).toBe(false);
    // One pixel that is clearly another colour.
    expect(isRounding({ count: 1, steps: 2 })).toBe(false);
  });
  it("still says which pictures had such pixels", () => {
    const { strays, ...rest } = judge(round({ ...same(A), strays: 7 }, same(B)));
    expect(rest).toEqual({ same: 2, count: 2, wrong: [], loose: [] });
    const { bad, lines } = report({ ...rest, strays, rules: [] }, true);
    expect(bad).toBe(false);
    expect(lines[1]).toContain(`${A} (7)`);
  });
});

describe("two pictures, pixel by pixel", () => {
  /** A picture of one colour, with other colours on some spots: `[x, y, red, green, blue, how solid]`. */
  const paint = (width, height, ...spots) => {
    const data = new Uint8ClampedArray(width * height * 4).fill(100);
    for (const [x, y, ...colour] of spots) data.set(colour, (y * width + x) * 4);
    return { width, height, data };
  };
  const plain = [100, 100, 100, 100];
  it("are the same", () => {
    const { count, steps, of } = pixelsApart(paint(4, 3), paint(4, 3));
    expect([count, steps, of]).toEqual([0, 0, 12]);
  });
  it("differ in so many pixels, by the most of all colours, with a box round them", () => {
    const other = paint(4, 3, [1, 0, 100, 101, 100, 100], [3, 2, 100, 100, 93, 100]);
    const { map, ...found } = pixelsApart(paint(4, 3), other);
    expect(found).toEqual({ count: 2, steps: 7, of: 12, box: [1, 0, 3, 2], wide: 4, high: 3 });
    // Red where it differs, and light grey where it does not.
    expect([...map.slice(4, 8)]).toEqual([230, 0, 60, 255]);
    expect(map[0]).toBeGreaterThan(200);
    expect(map[0]).toBe(map[1]);
  });
  it("also differ when only how solid a pixel is changed", () => {
    expect(pixelsApart(paint(2, 1), paint(2, 1, [0, 0, 100, 100, 100, 99])).steps).toBe(1);
  });
  it("of another size differ as much as can be where only one of them has a pixel", () => {
    for (const [was, is] of [
      [paint(3, 2), paint(4, 2)],
      [paint(4, 2), paint(3, 2)],
    ]) {
      const { map, ...found } = pixelsApart(was, is);
      expect(found).toEqual({ count: 2, steps: 255, of: 8, box: [3, 0, 3, 1], wide: 4, high: 2 });
      expect(isRounding(found)).toBe(false);
      expect(map).toHaveLength(4 * 2 * 4);
    }
    // Wider and lower: the corner that neither of them has is no difference.
    expect(pixelsApart(paint(3, 1), paint(2, 2)).count).toBe(3);
  });
  it("are read by row, also when one is wider", () => {
    const was = paint(2, 2, [0, 1, 9, 9, 9, 9]);
    const is = paint(3, 2, [0, 1, 9, 9, 9, 9], [2, 0, ...plain], [2, 1, ...plain]);
    expect(pixelsApart(was, is).box).toEqual([2, 0, 2, 1]);
  });
  it("go over to a page as text, so that uses nothing from outside", () => {
    const alone = new Function(`return ${pixelsApart}`)();
    expect(alone(paint(2, 2), paint(2, 2)).count).toBe(0);
  });
});

describe("the CSS rules", () => {
  const [first, second, third] = ["a { color: red; }", "b { color: blue; }", "a { color: green; }"];
  it("are the same only in the same order", () => {
    expect(compareRules([first, second], [first, second])).toBeUndefined();
    const found = compareRules([first, second, third], [first, third, second]);
    expect(found).toEqual({ at: 1, count: [3, 3], was: second, is: third });
  });
  it("also differ when one is gone or came at the end", () => {
    expect(compareRules([first, second], [first])).toMatchObject({ at: 1, is: "nothing" });
    expect(compareRules([first], [first, second])).toMatchObject({ at: 1, was: "nothing" });
  });
  it("say nothing when a trip did not get to its end", () => {
    expect(compareRules(undefined, [first])).toBeUndefined();
  });
});

it("on a phone nothing hovers, and all other rules stay as they are", () => {
  const css = ".a:hover,.b:focus{color:red}.hover{top:0}.c:not(:hover){left:0}";
  const without = ".a:not(*),.b:focus{color:red}.hover{top:0}.c:not(:not(*)){left:0}";
  expect(neverHovers(css)).toBe(without);
});

describe("the report", () => {
  const fine = { same: 2, count: 2, wrong: [], loose: [], strays: [], rules: [] };
  it("is green only when all pictures are there and the same", () => {
    expect(report(fine, true).bad).toBe(false);
    expect(report({ ...fine, count: 0, same: 0 }, true).bad).toBe(true);
    expect(report({ ...fine, wrong: [differs(A)] }, true).bad).toBe(true);
    expect(report({ ...fine, wrong: [halfway] }, true).bad).toBe(true);
  });
  it("tells of what does not stand still, and of rules that no picture shows, but stays green", () => {
    const found = compareRules(["a {}", "b {}"], ["b {}", "a {}"]);
    const rules = [{ name: "phone/map", found }];
    const { bad, aside } = report({ ...fine, loose: [differs(A)], rules }, true);
    expect(bad).toBe(false);
    expect(aside).toHaveLength(2);
    expect(aside[0]).toContain("no picture shows it");
    expect(aside[1]).toContain(A);
  });
});

describe("for which files the pictures are taken", () => {
  const file = join(
    import.meta.dirname,
    "../../../../../.github/workflows/crime-or-die-pictures.yml",
  );
  const workflow = readFileSync(file, "utf8");
  const found = (what, text) => {
    if (!text) throw new Error(`${what} was not found in the workflow`);
    return text;
  };
  const rule = (name) => [
    name,
    found(name, workflow.match(new RegExp(`^ +${name}: ["'](.+)["']$`, "m"))?.[1]),
  ];
  const rules = Object.fromEntries(["GAME", "NEVER", "OTHER_GAMES", "OWN"].map(rule));
  /** The lines of the step that decides, as they are in the workflow. */
  const [, block] = workflow.match(/id: what\n[\s\S]+?\n {8}run: \|\n((?: {10}.*\n|\n)+)/) ?? [];
  const lines = found("The step", block).replaceAll(/^ {10}/gm, "");

  const folder = mkdtempSync(join(tmpdir(), "pictures-"));
  afterAll(() => rmSync(folder, { recursive: true }));
  // Git as that step asks it: who the parents of the merge are, and which files differ.
  const git =
    '#!/bin/bash\nif [[ "$1" == diff ]]; then printf "%s" "$FILES"; else echo "$PARENT"; fi\n';
  writeFileSync(join(folder, "git"), git, { mode: 0o755 });
  /** Plays these lines. Gives what the job hands on, and what it says. */
  function decide(files, { refactor = false, parent = "abc" } = {}) {
    const [output, summary] = ["output", "summary"].map((name) => join(folder, name));
    for (const f of [output, summary]) writeFileSync(f, "");
    const says = execFileSync("bash", ["-e", "-c", lines], {
      encoding: "utf8",
      env: {
        ...{ ...rules, PATH: `${folder}:${process.env.PATH}`, FILES: files.join("\n") },
        ...{ PR_HEAD: "abc", PARENT: parent, REFACTOR: String(refactor) },
        ...{ GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary },
      },
    });
    return { says, output: readFileSync(output, "utf8"), summary: readFileSync(summary, "utf8") };
  }
  const counts = (path, how) => decide([path], how).output === "";
  const own = (path) => `games/crime-or-die/${path}`;

  it("on a branch that only moves code: everything of the game, also the rules and the map", () => {
    for (const path of [
      ...["src/play/town.ts", "src/map/roads.ts", "src/shops/kinds.ts", "src/map/lists.json"],
      ...["src/scenes/road/crash.ts", "src/draw/view.test.ts", "cli/map.mjs"],
    ]) {
      expect(counts(own(path), { refactor: true }), path).toBe(true);
    }
    for (const path of ["docs/design.md", "games/roulette/src/Board.tsx", own("AGENTS.md")]) {
      expect(counts(path, { refactor: true }), path).toBe(false);
    }
  });
  it("one file that counts is enough", () => {
    expect(decide(["docs/design.md", own("src/draw/view.ts")]).output).toBe("");
  });
  it("says that it skips them, where everybody sees it", () => {
    const { says, output, summary } = decide([own("src/play/town.ts"), "docs/design.md"]);
    expect(output).toBe("pictures=no\n");
    expect(says).toContain("::notice title=No pictures::skipped: nothing that draws changed");
    expect(summary).toContain("Skipped: nothing that draws changed");
  });
  it("takes them when it cannot tell what changed", () => {
    expect(decide([]).output).toBe("");
    expect(decide(["docs/design.md"], { parent: "another" }).output).toBe("");
  });

  it("everything that draws, the screen and the CSS", () => {
    for (const path of [
      ...[
        "src/draw/view.ts",
        "src/draw/shaders/ground.ts",
        "src/designer/play.tsx",
        "src/room/page.ts",
      ],
      ...["src/designer/designer.css", "src/room/night.css", "src/sky/light.ts", "package.json"],
      ...["src/designer/dice/table.css", "src/scenes/pictures/trips.mjs", "src/play/new.css"],
    ]) {
      expect(counts(own(path)), path).toBe(true);
    }
  });
  it("a folder that nobody knows yet, and what is shared", () => {
    for (const path of [
      ...[own("src/features/races/draw.ts"), own("src/maker/panel.tsx"), "packages/new/src/a.ts"],
      ...[
        "packages/stage/src/index.ts",
        "packages/react/src/table.css",
        "apps/web/app/globals.css",
      ],
      ...["package.json", "package-lock.json", "tsconfig.base.json"],
      ".github/workflows/crime-or-die-pictures.yml",
    ]) {
      expect(counts(path), path).toBe(true);
    }
  });
  it("on any other branch not the rules, the tests, other games and documents", () => {
    for (const path of [
      ...[own("src/play/town.ts"), own("src/map/roads.ts"), own("src/draw/view.test.ts")],
      ...[own("src/scenes/road/crash.ts"), own("cli/map.mjs"), own("AGENTS.md")],
      ...["games/roulette/src/Board.tsx", "docs/design.md", "apps/relay/src/server.ts"],
      ...[".github/workflows/ci.yml", "scripts/check-assets.mjs"],
    ]) {
      expect(counts(path), path).toBe(false);
    }
  });
});
