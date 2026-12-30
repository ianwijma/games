// What the job says about pictures, and for which files it takes them. The pictures themselves need a build, so only that job has those.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { judge, report, tell } from "./pictures.mjs";

const same = (name) => ({ name, says: "same" });
const differs = (name, count = 12) => {
  return { name, says: "differs", count, of: 1000, box: [1, 2, 30, 40] };
};
const [A, B] = ["phone/map/whole", "phone/play/street"];

describe("what is not the same", () => {
  it("is wrong when it differs both times", () => {
    const { wrong, loose, same: count } = judge([differs(A), same(B)], [differs(A, 14)]);
    expect(wrong).toEqual([differs(A, 14)]);
    expect(loose).toEqual([]);
    expect(count).toBe(1);
  });
  it("only does not stand still when it differs one time, whichever that is", () => {
    expect(judge([differs(A)], [same(A)])).toEqual({ same: 0, wrong: [], loose: [differs(A)] });
    const { wrong, loose } = judge([differs(A), same(B)], [differs(A), differs(B)]);
    expect([wrong, loose]).toEqual([[differs(A)], [differs(B)]]);
  });
  it("is wrong when it was not taken once more", () => {
    expect(judge([differs(A)]).wrong).toEqual([differs(A)]);
    const missing = { name: A, says: "missing", on: "head" };
    expect(judge([missing], [missing]).wrong).toEqual([missing]);
    expect(tell(missing)).toContain("no picture of the pull request");
  });
  it("comes with how much and where", () => {
    expect(tell(differs(A))).toBe(`${A}: 12 pixels differ, 1.2%, from 1,2 to 30,40`);
  });
});

describe("the report", () => {
  const fine = { same: 2, wrong: [], loose: [], stopped: [], count: 2 };
  it("is green only when all pictures are there and the same", () => {
    expect(report(fine, true).bad).toBe(false);
    expect(report({ ...fine, count: 0, same: 0 }, true).bad).toBe(true);
    expect(report({ ...fine, wrong: [differs(A)] }, true).bad).toBe(true);
  });
  it("is red when a trip stops halfway, also when both sides do and the pictures are the same", () => {
    const { bad, lines } = report(
      { ...fine, stopped: ["phone/map went wrong on the base: x"] },
      true,
    );
    expect(bad).toBe(true);
    expect(lines.join("\n")).toContain("phone/map went wrong on the base");
  });
  it("tells of what does not stand still, and is no reason to stop", () => {
    const { bad, lines } = report({ ...fine, loose: [differs(A)] }, true);
    expect(bad).toBe(false);
    expect(lines.join("\n")).toContain(A);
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
