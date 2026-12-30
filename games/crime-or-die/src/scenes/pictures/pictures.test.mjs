// What the job says about pictures, and for which files it takes them. The pictures themselves need a build, so only that job has those.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compareRules, isRounding } from "./compare.mjs";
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
    expect(isRounding({ count: 14, steps: 1 })).toBe(true);
    // One pixel that is clearly another colour, or a whole field that is hardly so.
    expect(isRounding({ count: 1, steps: 2 })).toBe(false);
    expect(isRounding({ count: 41, steps: 1 })).toBe(false);
  });
  it("still says which pictures had such pixels", () => {
    const { strays, ...rest } = judge(round({ ...same(A), strays: 7 }, same(B)));
    expect(rest).toEqual({ same: 2, count: 2, wrong: [], loose: [] });
    const { bad, lines } = report({ ...rest, strays, rules: [] }, true);
    expect(bad).toBe(false);
    expect(lines[1]).toContain(`${A} (7)`);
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
  const rule = (name) => {
    const [, text] = workflow.match(new RegExp(`^ +${name}: ["'](.+)["']$`, "m")) ?? [];
    if (!text) throw new Error(`The rule ${name} was not found`);
    return new RegExp(text);
  };
  const [NEVER, OTHER_GAMES, OWN] = ["NEVER", "OTHER_GAMES", "OWN"].map(rule);
  /** As the job decides it. */
  const counts = (path) =>
    OWN.test(path) ||
    (!NEVER.test(path) && (!OTHER_GAMES.test(path) || path.startsWith("games/crime-or-die/")));
  const own = (path) => `games/crime-or-die/${path}`;

  it("everything that draws, the screen and the CSS", () => {
    for (const path of [
      ...["src/draw/view.ts", "src/draw/shaders.ts", "src/designer/play.tsx", "src/room/page.ts"],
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
  it("not the rules, the tests, other games and documents", () => {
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
