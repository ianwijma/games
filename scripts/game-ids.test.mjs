// Run with `npm run check` (or `node --test scripts/game-ids.test.mjs`).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { catalogSlugs, definesGame, gameIds } from "./game-ids.mjs";

const root = path.resolve(import.meta.dirname, "..");

/** A throwaway repository with a catalog of `slugs` and one game per entry of `games` (slug → id). */
function fixture(t, slugs, games) {
  const dir = mkdtempSync(path.join(tmpdir(), "game-ids-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "apps", "web", "src"), { recursive: true });
  const entries = slugs.map((slug) => `  {\n    slug: "${slug}",\n    title: "T",\n  },`);
  writeFileSync(
    path.join(dir, "apps", "web", "src", "catalog.ts"),
    `export const catalog = [\n${entries.join("\n")}\n] as const;\n`,
  );
  for (const [slug, id] of Object.entries(games)) {
    mkdirSync(path.join(dir, "games", slug, "src"), { recursive: true });
    writeFileSync(
      path.join(dir, "games", slug, "src", "game.ts"),
      `export const game = defineGame({\n  id: "${id}",\n  version: 1,\n});\n`,
    );
  }
  return dir;
}

describe("catalogSlugs", () => {
  test("reads every slug, in file order", () => {
    const source = `export const catalog = [\n  { slug: "b-game", title: "B" },\n  {\n    slug: "a",\n  },\n];`;
    assert.deepEqual(catalogSlugs(source), ["b-game", "a"]);
  });

  test("ignores other uses of the word", () => {
    assert.deepEqual(catalogSlugs(`const x = catalog.find((g) => g.slug === slug);`), []);
  });
});

describe("definesGame", () => {
  test("matches the game's own id line only", () => {
    const source = `export const game = defineGame({\n  id: "ohno",\n});\nconst card = { id: "wild" };`;
    assert.equal(definesGame(source, "ohno"), true);
    assert.equal(definesGame(source, "wild"), false);
    assert.equal(definesGame(source, "oh"), false);
  });
});

describe("gameIds", () => {
  test("sorts the catalog", (t) => {
    const dir = fixture(t, ["ohno", "boxed-in"], { ohno: "ohno", "boxed-in": "boxed-in" });
    assert.deepEqual(gameIds(dir), ["boxed-in", "ohno"]);
  });

  test("a game package that is not in the catalog is left out", (t) => {
    const dir = fixture(t, ["ohno"], { ohno: "ohno", hidden: "hidden" });
    assert.deepEqual(gameIds(dir), ["ohno"]);
  });

  test("a slug without a game of that id is refused", (t) => {
    assert.throws(() => gameIds(fixture(t, ["ohno"], {})), /does not define a game with id "ohno"/);
    assert.throws(
      () => gameIds(fixture(t, ["ohno"], { ohno: "oh-no" })),
      /does not define a game with id "ohno"/,
    );
  });

  test("a game that lies somewhere else is found by the export of its package", (t) => {
    const dir = fixture(t, ["ohno"], {});
    const own = path.join(dir, "games", "ohno");
    mkdirSync(path.join(own, "src", "room"), { recursive: true });
    writeFileSync(path.join(own, "src", "room", "game.ts"), `({\n  id: "ohno",\n});\n`);
    assert.throws(() => gameIds(dir), /does not define a game with id "ohno"/);
    const manifest = JSON.stringify({ exports: { "./game": "./src/room/game.ts" } });
    writeFileSync(path.join(own, "package.json"), manifest);
    assert.deepEqual(gameIds(dir), ["ohno"]);
  });

  test("an empty catalog, a duplicate and a bad id are refused", (t) => {
    assert.throws(() => gameIds(fixture(t, [], {})), /no games found/);
    assert.throws(() => gameIds(fixture(t, ["a", "a"], { a: "a" })), /more than once/);
    // A comma would split into two ids in ALLOWED_GAMES.
    assert.throws(() => gameIds(fixture(t, ["a,b"], {})), /not a valid game id/);
  });
});

describe("this repository", () => {
  test("the script prints the catalog as ALLOWED_GAMES", () => {
    const out = execFileSync("node", [path.join(root, "scripts", "game-ids.mjs")], {
      encoding: "utf8",
    }).trim();
    assert.equal(out, gameIds(root).join(","));
    assert.match(out, /^[a-z0-9-]+(,[a-z0-9-]+)*$/);
  });
});
