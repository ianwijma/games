// Run with `npm run check` (or `node --test scripts/tests-to-run.test.mjs`).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import {
  choose,
  filesIn,
  GAME,
  graphOf,
  machinesFor,
  plan,
  rulesIn,
  runsTheSame,
  tell,
  usesOf,
} from "./tests-to-run.mjs";

const root = path.resolve(import.meta.dirname, "..");
const workflow = readFileSync(path.join(root, ".github/workflows/crime-or-die.yml"), "utf8");
const rules = rulesIn(workflow);
const isTest = (file) => /\.test\.\w+$/.test(file);

/** A game of made-up files, by their names in it. */
const made = (texts) =>
  new Map(Object.entries(texts).map(([name, text]) => [`${GAME}${name}`, text]));
/** Names here are of files of the game. With a `/` in front it is one of the repository. */
const at = (name) => (name.startsWith("/") ? name.slice(1) : GAME + name);
/**
 * The tests that run in that game when `changes` came in: `{ "src/a.ts": "how it was" }`, with undefined for what is new. As
 * `src/a.test.ts, src/b.test.ts`, or `all: src/a.ts`.
 */
function runs(texts, changes, looks = {}) {
  const files = made(texts);
  const changed = new Map(Object.entries(changes).map(([name, was]) => [at(name), was]));
  const gone = [...changed.keys()].filter((file) => file.startsWith(GAME) && !files.has(file));
  const found = choose({ graph: graphOf(files, gone, looks), changed, rules, isTest });
  if (found.all) return `all: ${found.all.replace(GAME, "")}`;
  return [...found.chosen.keys()]
    .map((file) => file.slice(GAME.length))
    .sort()
    .join(", ");
}

/** `town` uses `shop`, and `shop` uses a type of `car`. */
const GAMES = {
  "vitest.config.ts": 'import { split } from "./cli/split";\nimport times from "./times.json";',
  "times.json": "{}",
  "cli/split.ts": "export const split = 1;",
  "src/car.ts": "export type Car = 1;\nexport const car = 1;",
  "src/shop.ts": 'import type { Car } from "./car";\nexport const shop = 1 as Car;',
  "src/town.ts": 'import { shop } from "./shop";\nexport const town = shop;',
  "src/car.test.ts": 'import { car } from "./car";',
  "src/shop.test.ts": 'import { shop } from "./shop";',
  "src/town.test.ts": 'import { town } from "./town";',
};

describe("which tests run", () => {
  test("those that reach the change, in whatever folder they are", () => {
    assert.equal(runs(GAMES, { "src/town.ts": "old" }), "src/town.test.ts");
    assert.equal(runs(GAMES, { "src/shop.ts": "old" }), "src/shop.test.ts, src/town.test.ts");
  });

  test("not those that only take a type: nothing of that is there when they run", () => {
    assert.equal(runs(GAMES, { "src/car.ts": "old" }), "src/car.test.ts");
  });

  test("a test itself, also a new one", () => {
    assert.equal(runs(GAMES, { "src/car.test.ts": undefined }), "src/car.test.ts");
    // Its comments count: `@vitest-environment` is one.
    const was = `// @vitest-environment jsdom\n${GAMES["src/car.test.ts"]}`;
    assert.equal(runs(GAMES, { "src/car.test.ts": was }), "src/car.test.ts");
  });

  test("none when only comments and types changed", () => {
    const was = 'import type { Car } from "./cars";\n/** Old. */\nexport const shop = 1 as Car;';
    assert.equal(runs(GAMES, { "src/shop.ts": was }), "");
    assert.equal(runTheSame("export const a = 1;", "export const a = 2;"), false);
    // This one loads the other file, so it can do something.
    assert.equal(runTheSame("export {};", 'import { type A } from "./a";\nexport {};'), false);
  });
  const runTheSame = (before, after) => runsTheSame("src/a.ts", before, after);

  test("those that reach any way to load a file", () => {
    for (const line of [
      'export * from "./new";',
      'import "./new.ts";',
      'const all = () => import("./new");',
      'new Worker(new URL("./new.ts", import.meta.url), { type: "module" });',
      'vi.mock("./new", () => ({}));',
      'vi.mock(import("./new"));',
      'const old = await vi.importActual("./new");',
      'const all = import.meta.glob("./n*.ts");',
      'const all = import.meta.glob(["./*.ts", "!./a.test.ts"], { query: "?raw" });',
      'import text from "./new?raw";',
    ]) {
      const files = { "src/a.test.ts": line, "src/b.test.ts": "", "src/new.ts": "export {};" };
      assert.equal(runs(files, { "src/new.ts": "old" }), "src/a.test.ts", line);
    }
  });

  test("a glob does not see what it leaves out, nor what that one uses", () => {
    const files = {
      "src/a.test.ts": 'import.meta.glob(["./**/*.ts", "!./**/*.test.ts"], { query: "?raw" });',
      "src/deep/b.test.ts": 'import "../../cli/new";',
      "src/deep/c.ts": "",
      "cli/new.ts": "export {};",
    };
    assert.equal(runs(files, { "cli/new.ts": "old" }), "src/deep/b.test.ts");
    assert.equal(runs(files, { "src/deep/c.ts": "old" }), "src/a.test.ts");
  });

  test("whoever looks at the text of a file, when only a comment in it changed", () => {
    const files = {
      "src/a.test.ts": 'import.meta.glob("./n*.ts", { query: "?raw" });',
      "src/b.test.ts": 'import "./new";',
      "src/new.ts": "export {};",
    };
    assert.equal(runs(files, { "src/new.ts": "// Old.\nexport {};" }), "src/a.test.ts");
  });

  test("data and style sheets count for who uses them", () => {
    const files = {
      "src/a.test.ts": 'pinsIn(new URL("./a.json", import.meta.url));',
      "src/b.test.ts": 'import "./b.css";',
      "src/c.test.ts": "",
      "src/a.json": "{}",
      "src/b.css": '@import "./slices/c.css";\n@import url("slices/d.css");',
      "src/slices/c.css": "",
      "src/slices/d.css": "",
    };
    assert.equal(runs(files, { "src/a.json": undefined }), "src/a.test.ts");
    assert.equal(runs(files, { "src/slices/c.css": undefined }), "src/b.test.ts");
    assert.equal(runs(files, { "src/slices/d.css": undefined }), "src/b.test.ts");
  });

  test("a file that is gone counts for who still names it, whatever answers to that name now", () => {
    const files = {
      "src/a.test.ts": 'import "./a";',
      "src/b.test.ts": "",
      "src/a/index.ts": "export {};",
    };
    assert.equal(runs(files, { "src/a.ts": "export {};" }), "src/a.test.ts");
  });

  test("files that use each other in a circle", () => {
    const files = {
      "src/a.ts": 'import "./b";',
      "src/b.ts": 'import "./a";',
      "src/a.test.ts": 'import "./a";',
      "src/c.test.ts": "",
    };
    assert.equal(runs(files, { "src/b.ts": "old" }), "src/a.test.ts");
  });
});

describe("when it is not sure", () => {
  const blind = {
    "a file it reads": 'import { readFileSync } from "node:fs";',
    "a program it starts": 'import { spawn } from "child_process";',
    "a path that is worked out": "const all = (name) => import(name);",
    "a template": "const all = (name) => import(`./${name}.ts`);",
    "a URL that is worked out": "new URL(name, import.meta.url);",
    "a glob that is worked out": "import.meta.glob(names);",
    "a glob from another folder": 'import.meta.glob("./a*.ts", { base: "../data" });',
    "a glob with options from elsewhere": 'import.meta.glob("./a*.ts", options);',
    "a mock that is worked out": "vi.mock(name);",
    "its own folder": "const here = import.meta.dirname;",
    "a require": 'const all = require("./new");',
    "a file that is not there": 'import "./nowhere";',
    "the package of the game": 'import "@games/crime-or-die/map";',
    "a name of the package": 'import "#new";',
  };
  for (const [what, line] of Object.entries(blind)) {
    test(`the tests of who uses ${what} always run`, () => {
      const files = {
        "src/helper.ts": line,
        "src/a.test.ts": 'import "./helper";',
        "src/b.test.ts": "",
        "src/new.ts": "",
      };
      assert.equal(runs(files, { "src/new.ts": "old" }), "src/a.test.ts");
      assert.equal(runs(files, { "/docs/a.md": undefined }), "src/a.test.ts");
    });
  }

  test("a line that says what a file reads takes its place", () => {
    const files = {
      "src/a.test.ts": blind["a file it reads"],
      "src/b.test.ts": "",
      "src/c.ts": "",
    };
    const looks = { "src/a.test.ts": [/^src\/data\//] };
    assert.equal(runs(files, { "src/c.ts": "old" }, looks), "");
    assert.equal(runs(files, { "src/data/new.ts": "gone" }, looks), "src/a.test.ts");
  });

  test("everything runs for what every test uses", () => {
    for (const file of ["vitest.config.ts", "cli/split.ts", "times.json", "package.json"])
      assert.equal(runs(GAMES, { [file]: GAMES[file] }), `all: ${file}`);
  });

  test("everything runs for a file that has no place", () => {
    for (const file of ["src/odd.json", "src/odd.css", "vitest.setup.ts", "new/a.ts", ".env"])
      assert.equal(runs(GAMES, { [file]: undefined }), `all: ${file}`);
  });

  test("everything runs for what is shared, and nothing for what the game does not see", () => {
    for (const file of [
      ...["package-lock.json", "package.json", "tsconfig.base.json", "turbo.json", ".npmrc"],
      ...["packages/game/src/index.ts", "packages/new/src/a.ts"],
      ...[".github/workflows/crime-or-die.yml", "scripts/tests-to-run.mjs"],
      // A test plays the lines of this one.
      ".github/workflows/crime-or-die-pictures.yml",
    ])
      assert.equal(runs(GAMES, { [`/${file}`]: undefined }), `all: ${file}`);
    for (const file of ["docs/a.md", "apps/web/a.ts", "games/uno/src/a.ts", "AGENTS.md"])
      assert.equal(runs(GAMES, { [`/${file}`]: undefined }), "", file);
    assert.equal(runs(GAMES, { "src/README.md": undefined, "structure.json": undefined }), "");
  });
});

test("an import that is only text is no import", () => {
  const uses = usesOf("a.ts", '// import "./a";\nconst b = \'import "./b"\';');
  assert.deepEqual(uses, { runs: [], reads: [], globs: [], blind: [] });
});

test("takes as few machines as are ready in time, and never more than there are", () => {
  const work = (seconds) => machinesFor((n) => seconds / n, 4);
  assert.deepEqual([1, 200, 201, 400, 401, 600, 601, 5000].map(work), [1, 1, 2, 2, 3, 3, 4, 4]);
});

describe("what it says", () => {
  const tests = ["a", "b", "c"].map((name) => `${GAME}src/${name}.test.ts`);
  test("how many run, why, and what is skipped", () => {
    const chosen = new Map([[tests[0], `${GAME}src/a.ts`]]);
    const { line, page } = tell({ chosen, tests, machines: 1, share: 0.314 });
    assert.match(line, /^1 of 3 test files run \(31% of the time\), on 1 machine\. 2 are skipped/);
    assert.match(page, /\| `src\/a\.ts` \| 1 \|/);
    assert.match(page, /Skipped: 2<\/summary>\n\n- `src\/b\.test\.ts`\n- `src\/c\.test\.ts`/);
  });
  test("that nothing runs, or why everything does", () => {
    const none = tell({ chosen: new Map(), tests, machines: 0, share: 0 });
    assert.match(none.line, /^Skipped: all 3 test files/);
    const all = tell({ all: "package-lock.json", tests, machines: 4, share: 1 });
    assert.equal(all.line, "All 3 test files run, because of package-lock.json");
  });
  test("a name cannot write a line of its own in the log", () => {
    const all = tell({ all: "a\n::error::`b`", tests, machines: 4, share: 1 });
    assert.equal(all.line, "All 3 test files run, because of a?::error::?b?");
  });
});

describe("the real game", async () => {
  const files = filesIn(root);
  const graph = graphOf(files);
  /** What a change of these files runs, by their names in the game. */
  const change = async (...names) => {
    for (const name of names)
      assert.ok(name.startsWith("/") || files.has(at(name)), `${name} moved: change its name here`);
    const found = await plan(root, new Map(names.map((name) => [at(name), undefined])));
    return found.all ? found : [...found.chosen.keys()].map((file) => file.slice(GAME.length));
  };
  const texts = [...files].map(([file, text]) => [file.slice(GAME.length), text]);
  const tests = texts.filter(([name]) => isTest(name));

  test("no test is blind: a line in LOOKS says what it reads", () => {
    const seen = new Set(graph.blind.keys());
    for (const file of seen) for (const by of graph.runBy.get(file) ?? []) seen.add(by);
    assert.deepEqual(
      [...seen].filter(isTest).map((file) => [file, graph.blind.get(file)]),
      [],
    );
    for (const name of Object.keys(graph.looks)) assert.ok(files.has(GAME + name), name);
  });

  test("the file that makes a city runs every test that makes one", async () => {
    const chosen = new Set(await change("src/map/code.ts"));
    const makers = tests.filter(([, text]) => /\bmakeCity\(/.test(text)).map(([name]) => name);
    assert.ok(makers.length > 0, "no test makes a city: change what is looked for here");
    assert.deepEqual(
      makers.filter((name) => !chosen.has(name)),
      [],
    );
  });

  test("a casino game runs its own tests, and of the map only what looks at the game too", async () => {
    const chosen = await change("src/casino/blackjack.ts");
    assert.ok(chosen.includes("src/casino/blackjack.test.ts"), chosen.join());
    const ofMap = tests.filter(([name]) => name.startsWith("src/map/"));
    // Some tests of the map look at what is drawn, and that uses the rules.
    const alone = ofMap.filter(([, text]) => !/from "\.\.\//.test(text)).map(([name]) => name);
    assert.ok(
      alone.length > 0,
      "every test of the map uses other folders: change what is looked for here",
    );
    assert.deepEqual(
      alone.filter((name) => chosen.includes(name)),
      [],
    );
  });

  test("the town runs what takes a value from it, and not everything", async () => {
    const chosen = new Set(await change("src/play/town.ts"));
    // Who takes the town itself, and who opens a room: a host runs a town in there.
    const users = tests.filter(([, text]) =>
      /^import \{(?! type).*from "[^"]*\/(town|testroom)";$/m.test(text),
    );
    assert.ok(users.length > 0, "no test uses the town: change what is looked for here");
    assert.deepEqual(
      users.map(([name]) => name).filter((name) => !chosen.has(name)),
      [],
    );
    assert.ok(chosen.size < tests.length);
    assert.ok(!chosen.has("src/map/code.test.ts"));
  });

  test("pins run their own test, and hardly any other", async () => {
    for (const [pins, own] of [
      ["src/designer/hud.json", "src/designer/hud.test.tsx"],
      ["src/designer/input.json", "src/designer/input.test.tsx"],
      ["src/room/packets.json", "src/room/packets.test.ts"],
      ["src/draw/frames.json", "src/draw/frames.test.ts"],
    ]) {
      const chosen = await change(pins);
      // Somebody can play on the page of the map maker, so its tests have that whole screen on it too.
      const others = chosen.filter((name) => !name.startsWith("src/maker/"));
      assert.ok(chosen.includes(own) && others.length < 6, `${pins}: ${chosen}`);
    }
  });

  test("a file that nobody imports runs the test that reads its folder", async () => {
    // The first one only looks like text.
    for (const [file, own] of [
      ["src/scenes/pictures/notes.md.mjs", "src/scenes/pictures/pictures.test.mjs"],
      ["src/scenes/road/nobody.ts", "src/scenes/scenes.test.ts"],
      ["src/scenes/road/nobody.tsx", "src/scenes/scenes.test.ts"],
    ]) {
      assert.ok(!files.has(at(file)), `${file} is there now: take another name here`);
      const chosen = await change(`/${at(file)}`);
      assert.ok(!chosen.all && chosen.includes(own), `${file}: ${chosen.all ?? chosen}`);
    }
  });

  test("text runs nothing, and the lockfile everything", async () => {
    const documents = [...files.keys()].filter((file) => file.endsWith(".md"));
    assert.ok(documents.length > 0, "the game has no documents: change what is looked for here");
    const text = [...documents.map((file) => `/${file}`), "structure.json", "/docs/testing.md"];
    assert.deepEqual(await change(...text), []);
    for (const file of ["/package-lock.json", "test-times.json", "cli/split.ts"])
      assert.equal((await change(file)).all, at(file));
  });
});
