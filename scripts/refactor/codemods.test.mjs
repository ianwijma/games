// Run with `node --test scripts/refactor/codemods.test.mjs`. In `npm run check` for as long as a move leans on `shared/`:
// the last cut takes it out again.
//
// A tiny game goes through the same move and the same proof as the real one. Then somebody makes a mistake in the result, and
// the proof has to name it.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import ts from "typescript";
import {
  besideStops,
  besideWrongs,
  copyOf,
  filesFrom,
  moveBeside,
  pathsOfSheet,
  sheetStops,
} from "./shared/files.mjs";
import { move } from "./shared/move.mjs";
import { compareOrder, loadingOf } from "./shared/order.mjs";
import { planOf } from "./shared/plan.mjs";
import { bareNamesOf, compareCode, mentionsOf } from "./shared/proof.mjs";
import { targetIn } from "./shared/tree.mjs";

const GAME = {
  "src/map/code.ts": `/** Of a city. */
export const diceOf = (code: string): number => code.length;
export const codeOf = (n: number): string => \`city\${n}\`;
`,
  "src/map/spotdice.ts": `/** Of a spot. */
export const diceOf = (x: number, y: number): number => x * 7 + y;
`,
  "src/map/journey.ts": `export type Kind = "walk" | "ride";
export const SPEED = 4;
`,
  "src/map/settings.ts": `import { SPEED } from "./journey";

export interface Settings {
  size: number;
}
export const defaults = (): Settings => ({ size: SPEED });
export { SPEED };
`,
  "src/map/index.ts": `/** The barrel. */
export { codeOf, diceOf } from "./code";
export { type Kind as TripKind, SPEED as PACE } from "./journey";
export * from "./settings";
`,
  "src/play/arms.ts": `/** Weapons. */
export type ArmId = "fists" | "bat";
export const ARMS: ArmId[] = ["fists", "bat"];
export const NONE = -1;
`,
  "src/play/travel.ts": `/** Going by train. */
import type { TripKind } from "../map/index";

export interface Standing {
  kind: TripKind;
}
export const rides = (s: Standing): boolean => s.kind === "ride";
`,
  "src/play/crew.ts": `import { diceOf } from "../map/index";
import { carOf, type Hero, type Town } from "./town";

export class Crew {
  constructor(readonly town: Town) {}
  car(h: Hero) {
    return [carOf(h), diceOf("a")];
  }
}
`,
  "src/play/town.ts": `/** The town. */
import { defaults, type Settings } from "../map/index";
import { ARMS, type ArmId } from "./arms";
import { Crew } from "./crew";

/** A trailer. */
export interface Standing {
  id: number;
  arm: ArmId;
}
export interface Hero {
  car: Standing | null;
}
/** How big. */
const BIG = 3;
export const isBig = (n: number): boolean => n > BIG;
/** The car they sit in. */
export const carOf = ({ car }: Hero): Standing | null => car;

export class Town {
  readonly crew = new Crew(this);
  readonly arms = ARMS;
  readonly settings: Settings = defaults();
  sits(h: Hero): boolean {
    return carOf(h) !== null && isBig(ARMS.length);
  }
}
`,
  "src/play/world.ts": `import { type Standing, Town } from "./town";
import { rides, type Standing as Waits } from "./travel";

export { type Hero, carOf } from "./town";
export const stands = (s: Standing, w: Waits): boolean => s.id > 0 && rides(w);
export const make = (): Town => new Town();
`,
  "src/play/world.test.ts": `import { test, vi } from "vitest";
import { PACE } from "../map/index";
import { diceOf } from "../map/spotdice";
import { make } from "./world";

vi.mock("./arms", async (load) => ({ ...(await load<typeof import("./arms")>()), NONE: PACE }));
test("it goes", () => {
  make();
  diceOf(1, 2);
});
`,
  "src/room/page.tsx": `"use client";
/** See \`play/arms.ts\`. */
import { ARMS } from "../play/arms";
import { stands } from "../play/world";
import "./page.css";
import { night } from "./night";

export const Page = () => <div title={ARMS[0]}>{String(stands) + night}</div>;
`,
  "src/room/night.ts": `import "./night.css";

export const night = "night";
`,
  "cli/page.ts": `import { codeOf } from "../src/map/index";

console.log(codeOf(2));
`,
};
const DOWN = planOf({
  name: "down",
  files: [["src/play/arms", "src/people/arms"]],
  moves: [
    {
      from: "src/play/travel",
      to: "src/traffic/departures",
      about: "Trains.",
      names: ["Standing"],
    },
  ],
  edits: [
    {
      file: "src/room/page",
      in: "top",
      was: "`play/arms.ts`",
      is: "`people/arms.ts`",
      why: "It moved.",
    },
  ],
});
const PAST = planOf({ name: "past", barrel: { file: "src/map/index", keeps: "cli/" } });
const OUT = planOf({
  name: "out",
  moves: [
    { from: "src/play/town", to: "src/play/loose", about: "Trailers.", names: ["Standing"] },
    { from: "src/play/town", to: "src/play/guest", about: "Who plays.", names: ["Hero", "carOf"] },
    { from: "src/play/town", to: "src/play/bang", about: "Bangs.", names: ["BIG", "isBig"] },
  ],
});

/** Two files give to one new file, and one gives to a file that is there. What was private there is not any more. */
const MIXED = planOf({
  name: "mixed",
  moves: [
    { from: "src/play/town", to: "src/play/parts", about: "Parts.", names: ["Hero", "Standing"] },
    { from: "src/map/code", to: "src/play/parts", names: ["codeOf"] },
    { from: "src/play/town", to: "src/play/arms", names: ["BIG", "isBig"] },
  ],
  exports: [{ file: "src/play/arms", name: "BIG", why: "Others need it." }],
});

const game = (more = {}) => filesFrom({ ...GAME, ...more });
/** Everything that is wrong with these files after that plan. */
function wrongs(before, after, plan) {
  const code = compareCode(before, after, plan);
  const order = compareOrder(loadingOf(before), loadingOf(after, true), plan);
  return [...code.wrong, ...order.wrong];
}
/** The move, and then somebody changes one text in one file. */
function planted(plan, name, was, is, before = game()) {
  const { files } = move(before, plan);
  assert.deepEqual(wrongs(before, files, plan), [], "without the mistake it is good");
  const bad = copyOf(files);
  const file = bad.get(name);
  assert.equal(file.text.split(was).length, 2, `${was} is once in\n${file.text}`);
  bad.set(name, { ...file, text: file.text.replace(was, () => is) });
  return wrongs(before, bad, plan);
}
/**
 * What the proof says when somebody made the move and did not see `src/draw/a`: the move without that file, and then the file as it
 * was. The move itself stops there.
 */
function provenWithout(before, plan) {
  const name = "src/draw/a";
  const rest = copyOf(before);
  rest.delete(name);
  const { files } = move(rest, plan);
  files.set(name, before.get(name));
  return compareCode(before, files, plan).wrong;
}
const has = (list, like) =>
  assert.ok(
    list.some((one) => like.test(one)),
    `${like} is not in:\n${list.join("\n") || "(nothing)"}`,
  );
const textOf = (files, name) => files.get(name).text;

/** What Node says when it really loads these files, with this one first. Undefined when all is well. */
const worlds = [];
async function thrownBy(files, first, what = "message") {
  const world = worlds.push(files) - 1;
  try {
    await import(`toy://${world}/${first}`);
  } catch (error) {
    return error[what];
  }
}
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("toy:")) return { url: specifier, shortCircuit: true };
    const [, world, from] = /^toy:\/\/(\d+)\/(.+)$/.exec(context.parentURL ?? "") ?? [];
    if (!world) return next(specifier, context);
    return {
      url: `toy://${world}/${targetIn(worlds[world], from, specifier)}`,
      shortCircuit: true,
    };
  },
  load(url, context, next) {
    const [, world, name] = /^toy:\/\/(\d+)\/(.+)$/.exec(url) ?? [];
    if (!world) return next(url, context);
    const compilerOptions = {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      verbatimModuleSyntax: true,
    };
    const { outputText } = ts.transpileModule(textOf(worlds[world], name), { compilerOptions });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});

describe("the move", () => {
  test("a whole file moves, and all that name it follow, also vi.mock and import types", () => {
    const { files } = move(game(), DOWN);
    assert.ok(!files.has("src/play/arms"));
    assert.equal(textOf(files, "src/people/arms"), GAME["src/play/arms.ts"]);
    const mocks = textOf(files, "src/play/world.test");
    assert.match(mocks, /vi\.mock\("\.\.\/people\/arms", async/);
    assert.match(mocks, /typeof import\("\.\.\/people\/arms"\)/);
    assert.match(
      textOf(files, "src/room/page"),
      /^"use client";\n\/\*\* See `people\/arms\.ts`\. \*\/\nimport \{ ARMS \} from "\.\.\/people\/arms";/,
    );
  });

  test("a whole file moves and gives something away too, as when a feature gets its folder with its types", () => {
    const before = game({
      "src/play/race.ts": `/** A race. */
import { ARMS } from "./arms";
import type { Town } from "./town";

/** What a page sees. */
export interface Sight {
  lap: number;
}
export const LAPS = 2;
/** The rules. */
export class Race {
  constructor(readonly town: Town) {}
  sight = (): Sight => ({ lap: LAPS + ARMS.length });
}
`,
      "src/play/race.test.ts": `import { LAPS, Race, type Sight } from "./race";

export const seen: Sight = new Race(null as never).sight();
export const laps = LAPS;
`,
      "src/room/list.test.ts":
        'export const all = Object.keys(import.meta.glob("../**/*.test.ts"));\n',
    });
    const plan = planOf({
      name: "race",
      files: [
        ["src/play/race", "src/features/race/rules"],
        ["src/play/race.test", "src/features/race/rules.test"],
      ],
      moves: [
        { from: "src/play/race", to: "src/features/race/types", about: "Types.", names: ["Sight"] },
      ],
    });
    const { files } = move(before, plan);
    assert.deepEqual(wrongs(before, files, plan), []);
    // What stays in the file that moved is not imported from the file itself.
    assert.equal(
      textOf(files, "src/features/race/rules").split("\n\n")[0],
      `/** A race. */
import { ARMS } from "../../play/arms";
import type { Town } from "../../play/town";
import type { Sight } from "./types";`,
    );
    assert.match(
      textOf(files, "src/features/race/rules.test"),
      /^import { LAPS, Race } from "\.\/rules";\nimport type { Sight } from "\.\/types";\n/,
    );
    assert.equal(files.has("src/play/race"), false);
    // A list of all tests finds a test at both places. One that only sees one of them would lose it, or get one more.
    const half = 'export const all = import.meta.glob("../play/*.test.ts");\n';
    const seesHalf = copyOf(before);
    seesHalf.set("src/room/list.test", { file: "src/room/list.test.ts", text: half });
    assert.throws(() => move(seesHalf, plan), /has a glob with src\/play\/race\.test in it/);
    // And code of the game is no test.
    const code = 'export const all = import.meta.glob("../**/*.ts");\n';
    const seesCode = copyOf(before);
    seesCode.set("src/room/list.test", { file: "src/room/list.test.ts", text: code });
    assert.throws(() => move(seesCode, plan), /has a glob with src\/\S+\/r\w+ in it/);
  });

  test("the pins of a test and a style sheet go along, and all that name them follow", () => {
    const more = {
      "src/room/race.tsx": 'import "./race.css";\n\nexport const line = "race";\n',
      "src/room/race.test.ts":
        'import { line } from "./race";\n\nconst PINS = new URL("./race.json", import.meta.url);\nexport const all = [PINS, line];\n',
      // Somebody else who loads that sheet, and one who reads those pins. Both stay where they are.
      "src/room/other.ts": 'import "./race.css";\n\nexport const other = 1;\n',
      "src/room/other.test.ts":
        'const PINS = new URL("./race.json", import.meta.url);\nexport const all = [PINS];\n',
    };
    const plan = planOf({
      name: "race",
      files: [
        ["src/room/race", "src/features/race/hud"],
        ["src/room/race.test", "src/features/race/hud.test"],
      ],
      beside: [
        ["src/room/race.css", "src/features/race/hud.css"],
        ["src/room/race.json", "src/features/race/hud.json"],
      ],
    });
    const { files } = move(game(more), plan);
    assert.deepEqual(wrongs(game(more), files, plan), []);
    assert.match(textOf(files, "src/features/race/hud"), /^import "\.\/hud\.css";/);
    assert.match(textOf(files, "src/features/race/hud.test"), /new URL\("\.\/hud\.json", import/);
    assert.match(textOf(files, "src/room/other"), /^import "\.\.\/features\/race\/hud\.css";/);
    assert.match(textOf(files, "src/room/other.test"), /URL\("\.\.\/features\/race\/hud\.json", /);
    // Somebody forgets one of them.
    const name = "src/features/race/hud";
    has(
      planted(plan, name, "./hud.css", "../../room/race.css", game(more)),
      /hud: should load import src\/features\/race\/hud\.css but loads import src\/room\/race\.css/,
    );
    has(
      planted(plan, `${name}.test`, "./hud.json", "../../room/race.json", game(more)),
      /hud\.test, statement 1, should be:/,
    );
    // A path that is no import, and a glob that would find it at one of the two places.
    const seen = (code) => () => move(game({ ...more, "src/draw/a.test.ts": `${code}\n` }), plan);
    assert.throws(
      seen('const all = ["../room/race.json"];\nexport { all };'),
      /has a path to src\/room\/race\.json that is no import/,
    );
    assert.throws(
      seen('import.meta.glob("../room/*.json");'),
      /has a glob with src\/room\/race\.json/,
    );
    // Also when it only finds the new one: that is one more than before.
    assert.throws(
      seen('import.meta.glob("../features/**/*.json");'),
      /has a glob with src\/features\/race\/hud\.json/,
    );
    const texts = [{ file: "structure.json", text: '"room/race.css",\n"room/race.tsx"' }];
    assert.deepEqual(
      mentionsOf(texts, plan).map(({ line, now }) => [line, now]),
      [
        [2, "features/race/hud.ts"],
        [1, "features/race/hud.css"],
      ],
    );
  });

  test("they go along byte for byte, once, and not over something that is there", () => {
    const folder = mkdtempSync(join(tmpdir(), "beside-"));
    const at = (name) => join(folder, name);
    const beside = [["src/room/race.css", "src/features/race/hud.css"]];
    const [[from, to]] = beside;
    try {
      assert.deepEqual(besideStops(beside, at), [`Too old: ${from} is gone`]);
      mkdirSync(at("src/room"), { recursive: true });
      const sheet = '.a {\r\n  background: url("data:,x") }';
      writeFileSync(at(from), sheet);
      assert.deepEqual(besideStops(beside, at), []);
      const wrongs = () => besideWrongs(beside, "HEAD", at, () => Buffer.from(sheet));
      assert.deepEqual(wrongs(), [`${from} is still there`]);
      moveBeside(beside, at);
      assert.equal(existsSync(at(from)), false);
      assert.equal(readFileSync(at(to), "utf8"), sheet);
      assert.deepEqual(wrongs(), []);
      // A second run changes nothing.
      assert.deepEqual(besideStops(beside, at), []);
      moveBeside(beside, at);
      assert.equal(readFileSync(at(to), "utf8"), sheet);
      // One byte is another one, such as the end of a line. Or it is lost.
      writeFileSync(at(to), sheet.replace("\r", ""));
      assert.deepEqual(wrongs(), [`${to} is not what ${from} was`]);
      rmSync(at(to));
      assert.deepEqual(wrongs(), [`${to} is not there`]);
      writeFileSync(at(to), sheet);
      writeFileSync(at(from), ".b {}");
      assert.deepEqual(besideStops(beside, at), [`Both ${from} and ${to} are there`]);
      // A path in a sheet begins at the sheet.
      rmSync(at(to));
      writeFileSync(at(from), "a { src: url(../b.woff2) }");
      assert.deepEqual(besideStops(beside, at), [`${from} has a path in it: ../b.woff2`]);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  test("a path in a style sheet is known in every form, and one that stays may not take one that goes", () => {
    const paths = {
      '@import "./b.css";': ["./b.css"],
      "@import 'b.css' layer(x);": ["b.css"],
      '@import url("b.css");': ["b.css"],
      "@import url( b.css );": ["b.css"],
      "a { background: url(x.png) }": ["x.png"],
      'a { background: URL( "img/x.png" ) }': ["img/x.png"],
      "a { src: url('../b.woff2') format('woff2') }": ["../b.woff2"],
      'a { background: image-set("a.png" 1x, url(b.png) 2x) }': ["b.png", "a.png"],
      'a { background: image-set("a.avif" type("image/avif")) }': ["a.avif"],
      'a { background: image-set(url("data:image/png;base64,AA/=") 1x, "a.png" 2x) }': ["a.png"],
    };
    for (const [text, ways] of Object.entries(paths))
      assert.deepEqual(pathsOfSheet(text), ways, text);
    for (const text of [
      "a { background: url(\"data:image/svg+xml;utf8,<svg fill='red'/>\") }",
      "a { background: url(data:image/png;base64,AA/+=) }",
      "a { background: url(https://example.com/a.png) url(//example.com/a.png) url(/a.png) }",
      "a { filter: url(#blur); content: 'b.css' }",
    ])
      assert.deepEqual(pathsOfSheet(text), [], text);

    const beside = [["src/a/sheet/hud.css", "src/features/hud/hud.css"]];
    const takes = (name, text) => sheetStops(beside, [[name, text]]);
    const said = ["takes src/a/sheet/hud.css, and that goes to src/features/hud/hud.css"];
    for (const [name, text] of [
      ["src/a/a.css", '@import "./sheet/hud.css";'],
      ["src/a/a.css", "@import url(sheet/hud.css?x);"],
      ["src/b/b.css", '@import "../a/sheet/hud.css";'],
    ])
      assert.deepEqual(
        takes(name, text),
        said.map((one) => `${name} ${one}`),
      );
    assert.deepEqual(takes("src/a/a.css", '@import "./sheet/map.css";'), []);
    assert.deepEqual(takes("src/b/b.css", '@import "./sheet/hud.css";'), []);
  });

  test("a path out of the game stays the same file, from any folder", () => {
    const engine = "packages/tumble/src/engine.wasm";
    const code = (up) =>
      `const ENGINE = new URL("${up}${engine}", import.meta.url);\nexport const all = [ENGINE];\n`;
    const plan = planOf({
      name: "cans",
      files: [["src/casino/cans.test", "src/features/cans/deep/rules.test"]],
    });
    const before = game({ "src/casino/cans.test.ts": code("../../../../") });
    const { files } = move(before, plan);
    assert.equal(textOf(files, "src/features/cans/deep/rules.test"), code("../../../../../../"));
    assert.deepEqual(wrongs(before, files, plan), []);
  });

  test("a test that a glob finds at both places goes, and a second run says nothing about it", () => {
    const list = (glob) => ({
      "cli/split.test.ts": `export const all = import.meta.glob(${glob});\n`,
    });
    const all = list('["../**/*.{test,spec}.*"], {}');
    const plan = (more = {}) =>
      planOf({ name: "x", files: [["src/play/world.test", "src/features/x/rules.test"]], ...more });
    const once = move(game(all), plan()).files;
    const { files: twice, notes } = move(once, plan());
    assert.deepEqual([...twice], [...once]);
    assert.deepEqual(notes, []);

    // The new place has the ending of the old one, before the run and after it.
    const screen = game({
      "src/room/page.test.tsx": "export const page = <p />;\n",
      ...list('"../**/*.test.tsx"'),
    });
    const goes = planOf({ name: "x", files: [["src/room/page.test", "src/features/x/hud.test"]] });
    move(move(screen, goes).files, goes);

    // One place of the two is a test more or less, also in a second run.
    const half = list('"../src/play/*.test.ts"');
    const hit = /has a glob with src\/\S+\.test in it/;
    assert.throws(() => move(game(half), plan()), hit);
    const later = copyOf(once);
    later.set("cli/split.test", { file: "cli/split.test.ts", text: half["cli/split.test.ts"] });
    assert.throws(() => move(later, plan()), hit);

    // A test that gives something away is another test.
    const gives = game({
      ...all,
      "src/play/town.test.ts": "export const HELP = 1;\n\nexport const seen = 2;\n",
    });
    const parts = planOf({
      name: "x",
      files: [["src/play/town.test", "src/features/x/town.test"]],
      moves: [{ from: "src/play/town.test", to: "src/play/help", about: "Help.", names: ["HELP"] }],
    });
    assert.throws(() => move(gives, parts), /has a glob with src\/\S+town\.test in it/);
  });

  test("a glob in a test that asks what a file gives goes on when it finds that file at both places", () => {
    // As the test of the actions does: whatever stands in a file of its own has a line in the list.
    const looks = (options = ", { eager: true }", globs = '["./arms.ts", "../people/*.ts"]') =>
      `const files = import.meta.glob(${globs}${options});\nexport const all = [files];\n`;
    const listed = (text, file = "src/play/lists.test.ts") => game({ [file]: text });
    for (const text of [looks(), looks(""), looks(", {}"), looks(', { import: "ARMS" }')]) {
      const { files } = move(listed(text), DOWN);
      assert.deepEqual(wrongs(listed(text), files, DOWN), [], text);
      assert.deepEqual([...move(files, DOWN).files], [...files], text);
    }
    const stops = (all) => {
      const why = /has a glob with src\/p\w+\/arms in it/;
      assert.throws(() => move(all, DOWN), why);
      has(compareCode(all, all, DOWN).wrong, why);
    };
    // Its text has other paths in it, and its address is another one. Nor when nobody can say what is asked.
    for (const options of ['{ query: "?raw" }', '{ query: "?url" }', '{ as: "raw" }', "options"])
      stops(listed(looks(`, ${options}`)));
    stops(listed(looks(", { eager: true, ...more }")));
    // At one place only, and in code of the game: nothing is red there when a name counts.
    stops(listed(looks(undefined, '"./*.ts"')));
    stops(listed(looks(undefined, '"../people/*.ts"')));
    stops(listed(looks(), "src/play/lists.ts"));
  });

  test("declarations move with their comment, and take the imports they need along", () => {
    const { files } = move(game(), OUT);
    assert.equal(
      textOf(files, "src/play/loose"),
      '/** Trailers. */\nimport type { ArmId } from "./arms";\n\n/** A trailer. */\nexport interface Standing {\n  id: number;\n  arm: ArmId;\n}\n',
    );
    assert.match(
      textOf(files, "src/play/guest"),
      /^\/\*\* Who plays\. \*\/\nimport type \{ Standing \} from "\.\/loose";\n\nexport interface Hero/,
    );
    assert.match(
      textOf(files, "src/play/bang"),
      /^\/\*\* Bangs\. \*\/\n\n\/\*\* How big\. \*\/\nconst BIG = 3;/,
    );
    const town = textOf(files, "src/play/town");
    assert.match(
      town,
      /import \{ ARMS \} from "\.\/arms";\nimport \{ isBig \} from "\.\/bang";\nimport \{ Crew \} from "\.\/crew";\nimport \{ carOf, type Hero \} from "\.\/guest";\n\nexport class Town/,
    );
    assert.match(
      textOf(files, "src/play/crew"),
      /import \{ carOf, type Hero \} from "\.\/guest";\nimport type \{ Town \} from "\.\/town";/,
    );
  });

  test("two files give to one new file, and what comes to a file that is there stands below what it has", () => {
    const { files } = move(game(), MIXED);
    assert.deepEqual(wrongs(game(), files, MIXED), []);
    assert.equal(
      textOf(files, "src/play/parts"),
      '/** Parts. */\nimport type { ArmId } from "./arms";\n\n/** A trailer. */\nexport interface Standing {\n  id: number;\n  arm: ArmId;\n}\nexport interface Hero {\n  car: Standing | null;\n}\nexport const codeOf = (n: number): string => `city${n}`;\n',
    );
    assert.equal(
      textOf(files, "src/play/arms"),
      `${GAME["src/play/arms.ts"]}/** How big. */\nexport const BIG = 3;\nexport const isBig = (n: number): boolean => n > BIG;\n`,
    );
    assert.deepEqual([...move(files, MIXED).files], [...files], "a second run changes nothing");
  });

  test("one new file out of two old ones: two types that name each other", () => {
    // `Tour` is made of two of `Line`, and a `Line` holds one. So neither can go alone.
    const files = game({
      "src/traffic/tour.ts": `/** Rounds. */
import type { Kind } from "../map/journey";
import type { Line } from "./line";

const two = 2;
/** Both ways. */
export class Tour {
  constructor(readonly a: Line, readonly kind: Kind) {}
  readonly long = this.a.long * two;
}
export const isLong = (n: number, kind: Kind): boolean => n > 9 && kind === "ride";
`,
      "src/traffic/line.ts": `/** Lines. */
import type { Kind } from "../map/journey";
import { isLong, Tour } from "./tour";

/** One line. */
export interface Line {
  long: number;
  kind: Kind;
  tour?: Tour;
}
export const tourOf = (a: Line) => (isLong(a.long, a.kind) ? new Tour(a, a.kind) : null);
`,
    });
    const both = { to: "src/traffic/both", about: "Lines and tours." };
    const moves = [
      { ...both, from: "src/traffic/line", names: ["Line"] },
      { ...both, from: "src/traffic/tour", names: ["two", "Tour"] },
    ];
    const plan = planOf({ name: "both", moves });
    const { files: after } = move(files, plan);
    assert.equal(
      textOf(after, "src/traffic/both"),
      `/** Lines and tours. */
import type { Kind } from "../map/journey";

/** One line. */
export interface Line {
  long: number;
  kind: Kind;
  tour?: Tour;
}

const two = 2;
/** Both ways. */
export class Tour {
  constructor(readonly a: Line, readonly kind: Kind) {}
  readonly long = this.a.long * two;
}
`,
    );
    assert.match(
      textOf(after, "src/traffic/line"),
      /^\/\*\* Lines\. \*\/\nimport \{ type Line, Tour \} from "\.\/both";\nimport \{ isLong \} from "\.\/tour";\n\nexport const tourOf/,
    );
    assert.deepEqual(wrongs(files, after, plan), []);
    assert.deepEqual([...move(after, plan).files], [...after], "a second run changes nothing");

    // The other order is another file, and a mistake in it is named.
    const turned = planOf({ name: "turned", moves: moves.toReversed() });
    has(wrongs(files, after, turned), /src\/traffic\/both, statement 1, should be/);
    has(
      planted(plan, "src/traffic/both", "const two = 2;", "const two = 3;", files),
      /src\/traffic\/both, statement 2, should be/,
    );

    const twice = [moves[0], { ...moves[1], about: "Tours." }];
    assert.throws(() => planOf({ name: "x", moves: twice }), /has two comments at its top/);
    const same = [moves[0], { ...moves[1], names: ["Line"] }];
    assert.throws(() => planOf({ name: "x", moves: same }), /gets two things with one name/);
    // The same name for two things that both sides bring along.
    const other = copyOf(files);
    other.set("src/traffic/tour", {
      file: "src/traffic/tour.ts",
      text: textOf(files, "src/traffic/tour").replace(
        '{ Kind } from "../map/journey"',
        '{ Settings as Kind } from "../map/settings"',
      ),
    });
    assert.throws(() => move(other, plan), /would have two things called Kind/);
  });

  test("it stops when code cannot come below other code, or the file it goes to is not as the plan says", () => {
    const one = (more) =>
      move(
        game(),
        planOf({ name: "x", moves: [{ from: "src/play/town", names: ["BIG", "isBig"], ...more }] }),
      );
    assert.throws(() => one({ to: "src/play/none" }), /Too old: src\/play\/none is gone/);
    assert.throws(() => one({ to: "src/play/arms", about: "Arms." }), /arms is there already/);
    // Nothing is above it in its file, but for the comment of that file.
    const first = { from: "src/map/spotdice", to: "src/play/arms", names: ["diceOf"] };
    assert.throws(() => one(first), /diceOf is the first of src\/map\/spotdice/);
  });

  test("a file that gets code takes the imports of it along, and drops those of what it got", () => {
    const plan = planOf({
      name: "back",
      moves: [{ from: "src/play/town", to: "src/play/crew", names: ["Hero", "carOf", "Standing"] }],
    });
    const { files } = move(game(), plan);
    assert.deepEqual(wrongs(game(), files, plan), []);
    assert.match(
      textOf(files, "src/play/crew"),
      /^import \{ diceOf \} from "\.\.\/map\/index";\nimport type \{ ArmId \} from "\.\/arms";\nimport type \{ Town \} from "\.\/town";\n\nexport class Crew/,
    );
  });

  test("past the barrel it is the file where a thing is made, under the name that the user knows", () => {
    const { files } = move(game(), PAST);
    assert.match(textOf(files, "src/play/crew"), /import \{ diceOf \} from "\.\.\/map\/code";/);
    assert.match(
      textOf(files, "src/play/travel"),
      /import type \{ Kind as TripKind \} from "\.\.\/map\/journey";/,
    );
    // A value that the barrel gives another name, and one that `settings.ts` only hands on.
    assert.match(
      textOf(files, "src/play/world.test"),
      /import \{ SPEED as PACE \} from "\.\.\/map\/journey";/,
    );
    assert.equal(textOf(files, "cli/page"), GAME["cli/page.ts"]);
    const speedy = game({
      "src/draw/a.ts": 'import { SPEED } from "../map/index";\n\nexport const a = () => SPEED;\n',
    });
    assert.match(
      textOf(move(speedy, PAST).files, "src/draw/a"),
      /^import \{ SPEED \} from "\.\.\/map\/journey";/,
    );
  });

  test("all three after each other are good, each again changes nothing, and any order gives the same", () => {
    const run = (plans) =>
      plans.reduce((before, plan) => {
        const { files } = move(before, plan);
        assert.deepEqual(wrongs(before, files, plan), []);
        const again = move(files, plan);
        assert.deepEqual([...again.files], [...files]);
        assert.deepEqual(again.notes, []);
        return files;
      }, game());
    const texts = (files) => Object.fromEntries([...files].sort(([a], [b]) => (a < b ? -1 : 1)));
    assert.deepEqual(texts(run([OUT, PAST, DOWN])), texts(run([DOWN, PAST, OUT])));
  });

  test("a file that came later and still names the old place is put right by a second run", () => {
    const { files } = move(game(), DOWN);
    files.set("src/draw/late", {
      file: "src/draw/late.ts",
      text: 'import { NONE } from "../play/arms";\nimport type { Standing } from "../play/travel";\n\nexport const a = (s: Standing) => [s, NONE];\n',
    });
    const again = move(files, DOWN).files;
    assert.match(
      textOf(again, "src/draw/late"),
      /from "\.\.\/people\/arms";\nimport type \{ Standing \} from "\.\.\/traffic\/departures";/,
    );
  });

  test("it stops when the plan no longer fits, or a move cannot be one", () => {
    const without = game({ "src/play/travel.ts": "export const rides = 1;\n" });
    assert.throws(() => move(without, DOWN), /Too old: src\/play\/travel has no Standing/);
    const other = game({
      "src/room/page.tsx": GAME["src/room/page.tsx"].replace("play/arms.ts", "play/guns.ts"),
    });
    assert.throws(() => move(other, DOWN), /Too old: src\/room\/page does not have this once/);
    const half = planOf({
      name: "half",
      moves: [{ from: "src/play/town", to: "src/play/bang", about: "Bangs.", names: ["isBig"] }],
    });
    assert.throws(() => move(game(), half), /src\/play\/bang would need BIG of src\/play\/town/);
    const star = game({
      "src/draw/a.ts": 'import * as map from "../map/index";\n\nexport const a = map.PACE;\n',
    });
    assert.throws(() => move(star, PAST), /src\/draw\/a takes the whole of src\/map\/index/);
    const lazy = game({ "src/draw/a.ts": 'export type A = typeof import("../map/index");\n' });
    assert.throws(() => move(lazy, PAST), /src\/draw\/a takes src\/map\/index in/);
  });

  test("a file may take the whole of one that gives a name away, as long as nobody reads that name there", () => {
    const plan = planOf({
      name: "hero",
      moves: [
        ...[{ from: "src/play/town", to: "src/play/hero", about: "Who.", names: ["Hero"] }],
        ...[{ from: "src/play/town", to: "src/play/stands", about: "It.", names: ["Standing"] }],
      ],
    });
    const door = 'export * as town from "../play/town";\n';
    const uses = (code) => ({
      "src/draw/door.ts": door,
      "src/draw/a.ts": `import type { town } from "./door";\n\n${code}\n`,
      "src/draw/b.ts": 'import * as town from "../play/town";\n\nexport const b = town.carOf;\n',
    });
    // Another name of it is fine, and one that is only called the same.
    const fine = game(uses("export type A = town.Town;\nexport type Hero = { Hero: 1 };"));
    const { files } = move(fine, plan);
    assert.equal(files.get("src/draw/door").text, door);
    assert.deepEqual(compareCode(fine, files, plan).wrong, []);
    // In a third file, through the door.
    const reads = game(uses("export type A = town.Hero;"));
    assert.throws(
      () => move(reads, plan),
      /takes the whole of src\/play\/town, and src\/draw\/a reads Hero there/,
    );
    // Without a name for the whole, all of it is handed on.
    const all = game({ "src/draw/door.ts": 'export * from "../play/town";\n' });
    assert.throws(() => move(all, plan), /src\/draw\/door takes the whole of src\/play\/town/);
  });

  test("what a file hands on stays a value, also when its own code only needs the type now", () => {
    const own = `import { Crew } from "../play/crew";

export { Crew } from "../play/crew";
export const isCrew = (o: unknown): boolean => o instanceof Crew;
export const same = (c: Crew): Crew => c;
`;
    const plan = planOf({
      name: "crew",
      moves: [{ from: "src/draw/own", to: "src/draw/is", about: "Is it?", names: ["isCrew"] }],
    });
    const before = game({ "src/draw/own.ts": own });
    const { files } = move(before, plan);
    assert.equal(
      textOf(files, "src/draw/own"),
      `import type { Crew } from "../play/crew";

export { Crew } from "../play/crew";

export const same = (c: Crew): Crew => c;
`,
    );
    assert.deepEqual(wrongs(before, files, plan), []);
  });

  test("a plan that hands everything on may take a name out of a whole", () => {
    const door = 'import * as town from "../play/town";\n\nexport const a = town.isBig(1);\n';
    const before = game({ "src/draw/a.ts": door });
    assert.throws(() => move(before, OUT), /src\/draw\/a reads isBig there/);
    const { files } = move(before, planOf({ ...OUT.data, handsOn: true }));
    assert.equal(textOf(files, "src/draw/a"), door);
  });

  test("when a value moves, nobody may use the whole of its file in another way than by a name", () => {
    const own = 'import * as town from "../play/town";';
    const door = 'import { town } from "./door";';
    const uses = (code, way = own) =>
      game({
        "src/draw/door.ts": 'export * as town from "../play/town";\n',
        "src/draw/a.ts": `${way}\n\n${code}\n`,
      });
    const types = planOf({
      name: "types",
      moves: [
        { from: "src/play/town", to: "src/play/who", about: "Who.", names: ["Hero", "Standing"] },
      ],
    });
    for (const [code, name] of [
      ["export const all = Object.values(town);", "all"],
      ["export const all = { town };", "all"],
      ["const it = town;\nexport const a = it.Town;", "all"],
      ["export const { Town, ...others } = town;", "all"],
      ["export const { isBig } = town;", "isBig"],
      ["export const { isBig: big } = town;", "isBig"],
      ['export const a = town["isBig"];', "isBig"],
      ["export const a = town.isBig(1);", "isBig"],
    ]) {
      for (const way of [own, door]) {
        const why = new RegExp(`src/draw/a reads ${name} there`);
        assert.throws(() => move(uses(code, way), OUT), why, code);
        has(provenWithout(uses(code, way), OUT), why);
      }
      // A type is not there when the game runs, so nobody finds one less.
      move(uses(code), types);
    }
    for (const code of ["town.Town", 'town["Town"]']) {
      move(uses(`export const a = new ${code}();\nexport type All = typeof town;`), OUT);
      move(uses(`export const a = new ${code}();`, door), OUT);
    }
    move(uses("export const { Town } = town;"), OUT);
  });

  test("also through the whole of a whole, and of a door that somebody gets as a parameter", () => {
    const plan = planOf({
      name: "deep",
      moves: [
        { from: "src/play/town", to: "src/play/who", about: "Who.", names: ["Hero", "Standing"] },
        { from: "src/play/town", to: "src/play/bang", about: "Bangs.", names: ["BIG", "isBig"] },
      ],
    });
    const uses = (code) =>
      game({
        "src/draw/door.ts": 'export * as town from "../play/town";\n',
        "src/draw/gate.ts": 'export * as door from "./door";\n',
        "src/draw/a.ts": `import * as door from "./door";\nimport * as gate from "./gate";\n\n${code}\n`,
      });
    const scene = (code) => `export const a = (on: typeof door) => {\n  ${code}\n};`;
    for (const [code, name] of [
      ["export type A = door.town.Hero;", "Hero"],
      ["export const a = door.town.isBig(1);", "isBig"],
      ["export type A = gate.door.town.Hero;", "Hero"],
      ["export const a = gate.door.town.isBig(1);", "isBig"],
      [scene("return on.town.isBig(1);"), "isBig"],
      [scene("const { isBig } = on.town;\n  return isBig(1);"), "isBig"],
      [scene("const { Town, isBig: big } = on.town;\n  return big(1) && Town;"), "isBig"],
      [scene('return on["town"]["isBig"](1);'), "isBig"],
      [scene("return Object.keys(on.town);"), "all"],
      ["export const a = ({ town }: typeof door) => town;", "all"],
    ]) {
      const why = new RegExp(`src/play/town, and src/draw/a reads ${name} there`);
      assert.throws(() => move(uses(code), plan), why, code);
      has(provenWithout(uses(code), plan), why);
    }
    for (const code of [
      "export type A = door.town.Town;\nexport const a = gate.door.town.Town;",
      scene("const { Town } = on.town;\n  return [Town, on.town.carOf];"),
      // Only called the same.
      "export const a = (on: { isBig: boolean }) => on.isBig;",
    ]) {
      const fine = uses(code);
      const { files } = move(fine, plan);
      assert.deepEqual(compareCode(fine, files, plan).wrong, [], code);
    }
  });

  test("it stops where nobody can say what is read of a whole, when a value moves", () => {
    const uses = (code) =>
      game({
        "src/draw/door.ts": 'export * as town from "../play/town";\nexport const other = 1;\n',
        "src/draw/a.ts": `import * as door from "./door";\n\n${code}\n`,
      });
    const scene = (code, type = "typeof door") =>
      `export const a = (on: ${type}, key: string) => {\n  ${code}\n};`;
    const types = planOf({
      name: "types",
      moves: [
        { from: "src/play/town", to: "src/play/who", about: "Who.", names: ["Hero", "Standing"] },
      ],
    });
    const helper = "const get = <T, K extends keyof T>(all: T, key: K): T[K] => all[key];\n";
    for (const [code, name] of [
      // It is `any` for this program, that has no library.
      [scene("return on.town.isBig(1);", "Readonly<typeof door>"), "isBig"],
      [scene("return on.isBig(1);", "any"), "isBig"],
      [scene("const { isBig } = on;\n  return isBig(1);", "any"), "isBig"],
      [scene('return on["isBig"](1);', "any"), "isBig"],
      [scene("return Object.keys(on.town);", "Readonly<typeof door>"), "all"],
      ["export const a = [door].map((one) => one.town.isBig(1));", "isBig"],
      ["export const a = [door].map((one) => ({ ...one.town }));", "all"],
      // A whole that comes out of the door by a key, or with all of them.
      [scene('const w = "town" as const;\n  return Object.keys(on[w]);'), "all"],
      [scene('const w = "town" as const;\n  return on[w][key];'), "all"],
      [scene("return Object.keys(on[key]);"), "all"],
      [helper + scene('return Object.keys(get(on, "town"));'), "all"],
      [scene("return Object.values(on).map((all) => Object.keys(all));"), "all"],
      ["export const a = Object.entries(door);", "all"],
      ["export const a = JSON.stringify({ all: [door] });", "all"],
      ["export const a = Reflect.ownKeys(door.town);", "all"],
      [scene("for (const k in on) return on[k];"), "all"],
      ["const own = { ...door, other: 2 };\nexport const a = own.town.isBig(1);", "isBig"],
      ["const all = { door };\nexport const a = Object.values(all);", "all"],
      [
        'class Up {\n  constructor(readonly down: Down) {}\n}\nclass Down {\n  constructor(\n    readonly up: Up,\n    readonly door: typeof import("./door"),\n  ) {}\n}\nexport const a = (up: Up, down: Down) => [Object.values(up.down.up), Object.keys(down)];',
        "all",
      ],
    ]) {
      const why = new RegExp(`src/play/town, and src/draw/a reads ${name} there`);
      assert.throws(() => move(uses(code), OUT), why, code);
      has(provenWithout(uses(code), OUT), why);
      move(uses(code), types);
    }
    // What has no whole of that file in it goes on, and so does everything when nobody takes one.
    for (const code of [
      scene("return Object.keys({ a: 1 })[0];"),
      scene('return [1, 2][Number(key)] + on.other + on["other"];'),
      "export const a = [...[1, 2]].map((n) => n);",
      scene("return new on.town.Town();"),
      // Each whole keeps its name, as in the tests of the scenes. And another thing can be called `town`.
      "const own = { ...door, other: 2 };\nexport const a = [own.town.Town, Object.keys(door)];",
      "export const a = (one: any) => [one.town, one.town.size, one.town[0]];",
    ]) {
      const fine = uses(code);
      const { files } = move(fine, OUT);
      assert.deepEqual(compareCode(fine, files, OUT).wrong, [], code);
    }
    const alone =
      "export const a = (one: any, k: string) => [one.isBig, one[k], Object.keys(one)];\n";
    move(game({ "src/draw/a.ts": alone }), OUT);
  });

  test("code with `import.meta` stays in its file", () => {
    const start = (code) =>
      game({
        "src/map/here.ts": `export const one = 1;\n${code}\n`,
        "src/map/there.ts": "export const two = 2;\n",
      });
    const to = (place) =>
      planOf({
        name: "meta",
        moves: [{ from: "src/map/here", to: `${place}/new`, about: "New.", names: ["HERE"] }],
      });
    for (const code of [
      "export const HERE = import.meta.url;",
      'export const HERE = import.meta.glob("./levels/*.json");',
      "export const HERE = import.meta.env.DEV;",
      // A path without `./`, the file itself, and a place in it.
      'export const HERE = new URL("pins.json", import.meta.url);',
      'export const HERE = new URL("", import.meta.url);',
      'export const HERE = new URL("#top", import.meta.url);',
    ]) {
      const why = /src\/map\/here takes import\.meta along to another file/;
      const files = start(code);
      for (const place of ["src/map", "src/play"]) {
        assert.throws(() => move(files, to(place)), why, code);
        has(compareCode(files, files, to(place)).wrong, why);
      }
      // Also when the whole file moves.
      const whole = planOf({ name: "x", files: [["src/map/here", "src/play/here"]] });
      assert.throws(() => move(files, whole), why, code);
      // What stands beside it can go.
      const beside = { from: "src/map/there", to: "src/play/new", about: "New.", names: ["two"] };
      move(files, planOf({ name: "x", moves: [beside] }));
    }
    // A path in it is fine as long as the folder is the same.
    const near = start('export const HERE = new URL("./pins.json", import.meta.url);');
    assert.deepEqual(wrongs(near, move(near, to("src/map")).files, to("src/map")), []);
    assert.throws(
      () => move(near, to("src/play")),
      /is in another folder than src\/map\/here, and gets a path: \.\/pins\.json/,
    );
  });

  test("a file behind an `export *` gives and gets nothing", async () => {
    const start = game({
      "src/map/f.ts": "export const NIL = 0;\nexport const BIG = 3;\n",
      "src/map/t.ts": "export const T = 1;\n",
      "src/map/other.ts": "export const BIG = 99;\n",
      "src/map/both.ts": 'export * from "./t";\nexport * from "./other";\n',
      "src/draw/a.ts":
        'import * as all from "../map/both";\n\nif (all["BIG"] !== 99) throw new Error("lost");\n',
    });
    const moves = [{ from: "src/map/f", to: "src/map/t", names: ["BIG"] }];
    const plan = planOf({ name: "star", moves });
    const why = /src\/map\/both takes the whole of src\/map\/t$/m;
    assert.throws(() => move(start, plan), why);
    // By hand: it is there twice now, so nobody gets one. The proof says so too.
    const byHand = copyOf(start);
    byHand.set("src/map/f", { file: "src/map/f.ts", text: "export const NIL = 0;\n" });
    byHand.set("src/map/t", {
      file: "src/map/t.ts",
      text: "export const T = 1;\nexport const BIG = 3;\n",
    });
    assert.equal(await thrownBy(start, "src/draw/a"), undefined);
    assert.equal(await thrownBy(byHand, "src/draw/a"), "lost");
    has(compareCode(start, byHand, plan).wrong, why);
    // The same for a word `export`, and for what goes away.
    const hidden = game({
      "src/map/t.ts": "export const T = 1;\nconst BIG = 3;\nexport const U = BIG;\n",
      "src/map/both.ts": 'export * from "./t";\n',
    });
    const opens = planOf({ name: "x", exports: [{ file: "src/map/t", name: "BIG" }] });
    assert.throws(() => move(hidden, opens), why);
    has(compareCode(hidden, hidden, opens).wrong, why);
    const away = planOf({
      name: "x",
      moves: [{ from: "src/map/t", to: "src/map/u", about: "U.", names: ["T"] }],
    });
    assert.throws(() => move(hidden, away), why);
    // And who walks through all of a file that gets a value would find one more.
    const walks = game({
      "src/map/f.ts": "export const NIL = 0;\nexport const BIG = 3;\n",
      "src/map/t.ts": "export const T = 1;\n",
      "src/draw/a.ts": 'import * as t from "../map/t";\n\nexport const all = Object.keys(t);\n',
    });
    assert.throws(() => move(walks, plan), /src\/map\/t, and src\/draw\/a reads all there/);
  });

  test("one name is enough to export a statement that makes more of them, also in a second run", () => {
    const before = game({
      "src/draw/marks.ts": `import { NONE } from "../play/arms";

const [LIGHT, NEXT] = [1, 2];
export const seen = [LIGHT, NEXT, NONE];
`,
    });
    const names = ["LIGHT", "NEXT"];
    const plan = planOf({
      name: "colours",
      moves: [{ from: "src/draw/marks", to: "src/draw/colours", about: "Colours.", names }],
      exports: [{ file: "src/draw/colours", name: "LIGHT", why: "Others need it." }],
    });
    const { files } = move(before, plan);
    assert.match(textOf(files, "src/draw/colours"), /\nexport const \[LIGHT, NEXT\] = \[1, 2\];\n/);
    assert.deepEqual(wrongs(before, files, plan), []);
    const again = move(files, plan);
    assert.deepEqual([...again.files], [...files]);
    assert.deepEqual(again.notes, []);
  });

  test("a word `export` is that word and nothing else, and an edit only changes a comment", () => {
    const { files } = move(game(), MIXED);
    assert.match(textOf(files, "src/play/arms"), /\/\*\* How big\. \*\/\nexport const BIG = 3;/);
    const edit = (was, is) =>
      planOf({
        name: "edit",
        edits: [{ file: "src/play/town", in: "BIG", was, is, why: "" }],
      });
    for (const [was, is] of [
      ["= 3", "= 4"],
      ["const BIG", "export const BIG"],
      ["const BIG", "let BIG"],
      ["/** How big. */", "/** How big. */ export"],
      ["3;", "3; // or 4\nmore();"],
    ]) {
      const why = /No comment in src\/play\/town, but code/;
      assert.throws(() => move(game(), edit(was, is)), why, is);
      const text = GAME["src/play/town.ts"].replace(was, () => is);
      const byHand = copyOf(game()).set("src/play/town", { file: "src/play/town.ts", text });
      assert.throws(() => compareCode(game(), byHand, edit(was, is)), why, is);
    }
    const good = edit("How big", "How big it is");
    const { files: after } = move(game(), good);
    assert.match(textOf(after, "src/play/town"), /\/\*\* How big it is\. \*\/\nconst BIG/);
    assert.deepEqual(wrongs(game(), after, good), []);
    assert.deepEqual([...move(after, good).files], [...after], "a second run changes nothing");
    // What is exported already was no secret, and what is not there cannot be.
    const twice = planOf({ name: "x", exports: [{ file: "src/play/town", name: "carOf" }] });
    assert.throws(() => compareCode(game(), game(), twice), /carOf .* is exported already/);
    const none = planOf({ name: "x", exports: [{ file: "src/play/town", name: "None" }] });
    assert.throws(() => move(game(), none), /src\/play\/town has no None/);
  });

  test("a file never makes something and imports another thing under that name", () => {
    const line = 'import { SPEED } from "../map/journey";\n\nexport const long = SPEED;\n';
    const made = "/** On a map. */\nexport interface Line {\n  long: number;\n}\n";
    const stop = "export interface Stop {\n  line: Line;\n}\n";
    const other = 'import type { Line } from "./other";\n';
    const start = (own = other, uses = stop) =>
      game({
        "src/traffic/line.ts": line + made,
        "src/traffic/other.ts": 'export const one = 1;\nexport type Line = "x";\n',
        "src/traffic/stop.ts": `${own}\n${uses}`,
      });
    const goes = { from: "src/traffic/line", names: ["Line"] };
    // What comes to a file that is there.
    const there = planOf({ name: "there", moves: [{ ...goes, to: "src/traffic/stop" }] });
    const two = /would have two things called Line: its own, and Line of src\/traffic\/other/;
    assert.throws(() => move(start(), there), two);
    const byHand = copyOf(start());
    byHand.set("src/traffic/line", { file: "src/traffic/line.ts", text: line });
    byHand.set("src/traffic/stop", {
      file: "src/traffic/stop.ts",
      text: `${other}\n${stop}${made}`,
    });
    has(
      compareCode(start(), byHand, there).wrong,
      /stop: makes Line itself, and imports one from src\/traffic\/other Line/,
    );
    // Two that come to a new file, in both orders.
    const to = { to: "src/traffic/both", about: "Both." };
    const both = [
      { ...goes, ...to },
      { ...to, from: "src/traffic/stop", names: ["Stop"] },
    ];
    for (const moves of [both, both.toReversed()]) {
      const plan = planOf({ name: "both", moves });
      assert.throws(() => move(start(), plan), two);
      const text = moves.map(({ names: [one] }) => (one === "Line" ? made : stop)).join("");
      const hand = copyOf(start());
      hand.set("src/traffic/line", { file: "src/traffic/line.ts", text: line });
      hand.set("src/traffic/stop", { file: "src/traffic/stop.ts", text: "" });
      hand.set("src/traffic/both", {
        file: "src/traffic/both.ts",
        text: `/** Both. */\n${other}\n${text}`,
      });
      has(compareCode(start(), hand, plan).wrong, /both: makes Line itself, and imports one from/);
    }
    // It was imported under another name. Nobody gives it that name any more.
    const called = start(
      'import type { Line as Track } from "./line";\n',
      stop.replace("line: Line", "line: Track"),
    );
    assert.throws(
      () => move(called, there),
      /stop would have Line itself, and its code calls that Track/,
    );
    // And the same one, under its own name, just comes home.
    const same = start(
      'import type { Line } from "./line";\nimport type { Kind } from "../map/journey";\n',
      `${stop}export type K = Kind;\n`,
    );
    const { files } = move(same, there);
    assert.deepEqual(compareCode(same, files, there).wrong, []);
    assert.ok(!textOf(files, "src/traffic/stop").includes("./line"));
  });

  test("it stops at a path that it cannot write new, and so does the proof", () => {
    const stops = (plan, code, why) => {
      const files = game({ "src/draw/a.test.ts": `import { vi } from "vitest";\n\n${code}\n` });
      assert.throws(() => move(files, plan), why, code);
      has(compareCode(files, files, plan).wrong, why);
    };
    const goes = (plan, code) => {
      move(game({ "src/draw/a.test.ts": `import { vi } from "vitest";\n\n${code}\n` }), plan);
    };
    const arms = /src\/draw\/a\.test has a path to src\/play\/arms that is no import/;
    // A mock behind a name, `require`, a list of paths.
    stops(DOWN, 'const ARMS = "../play/arms";\nvi.mock(ARMS);', arms);
    stops(DOWN, 'require("../play/arms");', arms);
    stops(DOWN, 'const all = ["../play/arms.ts"];\nexport { all };', arms);
    stops(DOWN, "vi.mock(process.argv[2] as string);", /gives vi\.mock a path that is worked out/);
    stops(
      DOWN,
      "const n = `arms`;\nimport(`../play/$" + "{n}`);",
      /gives import a path that is worked out/,
    );
    stops(
      DOWN,
      'require(["../play", "arms"].join("/"));',
      /gives require a path that is worked out/,
    );
    // A glob with a file that goes, or that gets one more.
    stops(DOWN, 'import.meta.glob("../play/*.ts");', /has a glob with src\/play\/arms in it/);
    stops(
      DOWN,
      'import.meta.glob(["../**/a*.{ts,tsx}"], { query: "?raw" });',
      /has a glob with src\/p\w+\/arms in it/,
    );
    stops(
      DOWN,
      'import.meta.glob("../traffic/*.ts");',
      /has a glob with src\/traffic\/departures in it/,
    );
    stops(OUT, 'import.meta.glob("/src/play/t*.ts");', /has a glob with src\/play\/town in it/);
    stops(
      DOWN,
      'const at = "x";\nimport.meta.glob(at + "/*.ts");',
      /has a glob that cannot be read/,
    );
    stops(DOWN, 'import.meta.glob("../play/[a-c]*.ts");', /has a glob that cannot be read/);
    // Only the property `query` says that it is text. Not a comment, and nothing that is worked out.
    for (const options of [
      '{ /* query: "?raw" */ eager: true }',
      '{ query: "?raw", ...more }',
      '{ query: "?raw", query: "" }',
      '{ query: "?raw", [name]: "" }',
      "{ import: 'query: \"?raw\"' }",
      "options",
    ])
      stops(
        PAST,
        `import.meta.glob("../map/*.ts", ${options});`,
        /has a glob with src\/map\/index/,
      );
    goes(PAST, `import.meta.glob("../map/*.ts", { eager: true, "query": '?raw' });`);
    // The barrel, but not when somebody only reads its text: that stays as it is.
    stops(PAST, 'import.meta.glob("../map/*.ts");', /has a glob with src\/map\/index in it/);
    stops(PAST, 'const MAP = "../map/index";\nvi.mock(MAP);', /has a path to src\/map\/index/);
    goes(
      PAST,
      'import.meta.glob(["../map/*.ts", "!../map/*.test.ts"], { query: "?raw", eager: true });',
    );
    // Nor when it reads the text of both files that code goes between. When it sees one of the two, it reads less than before.
    goes(OUT, 'import.meta.glob(["../play/*.ts", "!../play/*.test.ts"], { query: "?raw" });');
    stops(
      OUT,
      'import.meta.glob("../play/t*.ts", { query: "?raw" });',
      /has a glob with src\/play\/town in it/,
    );
    stops(OUT, 'import.meta.glob("../play/*.ts");', /has a glob with src\/play\/\w+ in it/);
    // What has nothing to do with it goes on.
    goes(DOWN, 'const CREW = "../play/crew";\nvi.mock(CREW);\nrequire("../play/town");');
    goes(DOWN, 'import.meta.glob(["../**/*.test.{ts,tsx}", "../../cli/**/*.test.ts"], {});');
    goes(DOWN, 'import.meta.glob(["../play/*.ts", "!../play/{arms,travel}.ts"]);');
  });

  test("what still names an old path is listed", () => {
    const found = mentionsOf(
      [{ file: "docs/a.md", text: "x\nsee `play/arms.ts`, and display/arms.ts" }],
      DOWN,
    );
    assert.deepEqual(found, [
      { file: "docs/a.md", line: 2, old: "play/arms.ts", now: "people/arms.ts" },
    ]);
    // With more of the path before it, and in a regular expression.
    for (const text of [
      '  "src/play/arms.ts": 63,',
      'const ALONE = ["src/play/arms.ts"];',
      '"./src/play/arms.ts"',
      "[it](../../games/crime-or-die/src/play/arms.ts#L3)",
      "[/^src\\/play\\/arms\\.ts$/]",
    ])
      assert.equal(mentionsOf([{ file: "a", text }], DOWN).length, 1, text);
    for (const text of ["src/display/play/arms.ts", "packages/bonk/src/play/arms.ts", "play/arms"])
      assert.equal(mentionsOf([{ file: "a", text }], DOWN).length, 0, text);
  });

  test("a name without its folder is listed when it means another file now", () => {
    const more = {
      // It goes to another folder, and its types go there too. What it names is beside its old place.
      "src/play/race.ts": `/** The lap is in \`lap.ts\`. Who plays: \`town.ts\`. How it is drawn: \`draw/race.ts\`. */
import type { Town } from "./town";

/** Worked out in \`lap.ts\`, for \`arms.ts\`. */
export interface Sight {
  town: Town;
}
export const lapsOf = (town: Town): number => (town ? 2 : 1);
`,
      "src/play/lap.ts":
        "/** For `race.ts`, and tested in `race.test.ts`. */\nexport const LAP = 1;\n",
      "src/play/race.test.ts": "/** Pins: `race.json`. */\nexport const seen = 1;\n",
      // Who stays, and speaks of those that went. In another folder that name is another file, or none.
      "src/play/crew.ts":
        "/** As in `race.ts`, and not as in `town.ts`. */\nexport const CREW = 1;\n",
      "src/draw/marks.ts": "/** As in `race.ts`, or `./race.ts`. */\nexport const MARK = 1;\n",
    };
    const plan = planOf({
      name: "race",
      files: [
        ["src/play/race", "src/features/race/rules"],
        ["src/play/lap", "src/features/race/rules-lap"],
        ["src/play/race.test", "src/features/race/rules.test"],
      ],
      beside: [["src/play/race.json", "src/features/race/rules.json"]],
      moves: [
        { from: "src/play/race", to: "src/features/race/types", about: "Types.", names: ["Sight"] },
      ],
    });
    const { files } = move(game(more), plan);
    const said = bareNamesOf(files, plan).map(({ file, old, now }) => `${file}: ${old} is ${now}`);
    assert.deepEqual(said.sort(), [
      "src/features/race/rules-lap.ts: race.test.ts is features/race/rules.test.ts",
      "src/features/race/rules-lap.ts: race.ts is features/race/rules.ts",
      "src/features/race/rules.test.ts: race.json is features/race/rules.json",
      "src/features/race/rules.ts: lap.ts is features/race/rules-lap.ts",
      "src/features/race/rules.ts: town.ts is play/town.ts",
      "src/features/race/types.ts: arms.ts is play/arms.ts",
      "src/features/race/types.ts: lap.ts is features/race/rules-lap.ts",
      "src/play/crew.ts: race.ts is features/race/rules.ts",
    ]);
    // Somebody writes them new, and then there is nothing left to say, also in a second run.
    const [lap, crew] = ["src/features/race/rules-lap", "src/play/crew"];
    const good = copyOf(files);
    good.set(lap, { file: `${lap}.ts`, text: "/** For `rules.ts`: `rules.test.ts`. */\n" });
    good.set(crew, { file: `${crew}.ts`, text: "/** As in `features/race/rules.ts`. */\n" });
    const left = bareNamesOf(good, plan).map(({ file }) => file);
    assert.ok(!left.includes(`${lap}.ts`) && !left.includes(`${crew}.ts`), left.join());
  });
});

/** A small repository with this tool in it. So a run and its proof are asked as somebody would, with all that is no code round it. */
function repository(plan, more = {}) {
  const top = realpathSync(mkdtempSync(join(tmpdir(), "moves-")));
  const at = (name) => join(top, name);
  const put = (name, text) => {
    mkdirSync(dirname(at(name)), { recursive: true });
    writeFileSync(at(name), text);
  };
  cpSync(join(import.meta.dirname, "shared"), at("scripts/refactor/shared"), { recursive: true });
  symlinkSync(join(import.meta.dirname, "../../node_modules"), at("node_modules"), "dir");
  const room = `${GAME_AT}/src/room`;
  const texts = {
    ".gitignore": "node_modules\n",
    "scripts/refactor/toy.mjs": `import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";
run(planOf(${JSON.stringify({ name: "toy", ...plan })}));
`,
    [`${room}/race.tsx`]: 'import "./race.css";\n\nexport const line = "race";\n',
    [`${room}/race.css`]: ".race {\n  color: red;\n}\n",
    [`${room}/race.json`]: '{ "a": 1 }\n',
    [`${room}/race.test.ts`]: `import { line } from "./race";

const PINS = new URL("./race.json", import.meta.url);
export const all = [PINS, line];
`,
    [`${room}/told.json`]: '{ "a": 1 }\n',
    [`${GAME_AT}/src/designer/designer.css`]: '@import "./sheet/hud.css";\n',
    [`${GAME_AT}/src/designer/sheet/hud.css`]: ".hud {\n  color: red;\n}\n",
    [`${GAME_AT}/cli/split.test.ts`]:
      'export const all = import.meta.glob(["../**/*.{test,spec}.*"], {});\n',
    [`${GAME_AT}/vitest.config.ts`]: 'export const ALONE = ["src/room/race.test.ts"];\n',
    [`${GAME_AT}/test-times.json`]: '{\n  "src/room/race.test.ts": 13\n}\n',
    "scripts/tests-to-run.mjs": "export const MORE = [/^src\\/room\\/race\\.json$/];\n",
    "scripts/check-structure.test.mjs": 'export const real = "room/race.tsx";\n',
    ...more,
  };
  for (const [name, text] of Object.entries(texts)) put(name, text);
  const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
  for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "NODE_TEST_CONTEXT"])
    delete env[name];
  const who = ["-c", "user.name=Toy", "-c", "user.email=toy@example.com"];
  const git = (...what) =>
    execFileSync("git", [...who, ...what], { cwd: top, env, encoding: "utf8" });
  const keep = () => {
    git("add", "-A");
    git("commit", "-q", "-m", "x");
  };
  const run = (...words) => {
    const all = [at("scripts/refactor/toy.mjs"), ...words];
    const { status, stdout, stderr } = spawnSync(process.execPath, all, {
      cwd: top,
      env,
      encoding: "utf8",
    });
    return { isGood: status === 0, says: stdout + stderr };
  };
  git("init", "-q");
  keep();
  const end = () => rmSync(top, { recursive: true, force: true });
  return { at, put, git, keep, run, texts, end };
}
const GAME_AT = "games/crime-or-die";
const RACE = {
  files: [
    ["src/room/race", "src/features/race/hud"],
    ["src/room/race.test", "src/features/race/hud.test"],
  ],
  beside: [
    ["src/room/race.css", "src/features/race/hud.css"],
    ["src/room/race.json", "src/features/race/hud.json"],
  ],
};

describe("on the command line", () => {
  test("a run, its proof, a second run, and what somebody still does by hand", () => {
    const toy = repository(RACE);
    try {
      const first = toy.run();
      assert.ok(first.isGood, first.says);
      for (const line of [
        `${GAME_AT}/vitest.config.ts:1 room/race.test.ts is features/race/hud.test.ts`,
        `${GAME_AT}/test-times.json:2 room/race.test.ts is features/race/hud.test.ts`,
        "scripts/tests-to-run.mjs:1 room/race.json is features/race/hud.json",
        "scripts/check-structure.test.mjs:1 room/race.ts is features/race/hud.ts",
      ])
        assert.ok(first.says.includes(`\n  ${line}\n`), `${line} is not in\n${first.says}`);
      toy.keep();
      const { isGood, says } = toy.run("--verify", "HEAD~1");
      assert.ok(isGood, says);
      assert.match(says, /^The same: /);
      assert.match(says, /\n2 pins and style sheets went along, byte for byte the same\.\n/);
      assert.doesNotMatch(says, /NOT LOOKED AT/);
      const again = toy.run();
      assert.ok(again.isGood, again.says);
      assert.match(again.says, /toy: wrote 0 files/);
      assert.equal(toy.git("status", "--porcelain"), "");
    } finally {
      toy.end();
    }
  });

  test("the proof stops at a pin or a sheet that is not the same, and at all else that changed", () => {
    const toy = repository(RACE);
    try {
      toy.run();
      toy.keep();
      const proof = (...more) => toy.run("--verify", "HEAD~1", ...more);
      const stops = (like, ...more) => {
        const { isGood, says } = proof(...more);
        assert.ok(!isGood, says);
        assert.match(says, like);
        assert.doesNotMatch(says, /The same: /);
      };
      const pins = `${GAME_AT}/src/features/race/hud.json`;
      toy.put(pins, '{ "a": 2 }\n');
      stops(/src\/features\/race\/hud\.json is not what src\/room\/race\.json was/);
      toy.git("restore", ".");

      // A pin that is not in the plan, a list of tests, a document, and one that git does not know.
      const told = `${GAME_AT}/src/room/told.json`;
      const config = `${GAME_AT}/vitest.config.ts`;
      toy.put(told, '{ "a": 2 }\n');
      toy.put(config, "export const ALONE = [];\n");
      toy.put("docs/a.md", "New.\n");
      stops(
        /nobody looked at it.*\n {2}docs\/a\.md\n {2}games\S+told\.json\n {2}games\S+config\.ts\n/,
      );
      const named = ["docs/a.md", told, config].flatMap((file) => ["--also", file]);
      stops(/Name it with --also:\n {2}docs\/a\.md\n/, ...named.slice(2));
      const { isGood, says } = proof(...named);
      assert.ok(isGood, says);
      assert.match(says, /^The same: /);
      for (const file of ["docs/a.md", told, config])
        assert.ok(says.includes(`\nNOT LOOKED AT, read it by hand: ${file}\n`), says);
      // Naming one that the proof compares does not switch that off.
      stops(/or the proof looks at it itself: \S+hud\.json/, ...named, "--also", pins);
      stops(/only --also <file>/, "--all", told);
      stops(/only --also <file>/, "--also");
    } finally {
      toy.end();
    }
  });

  test("a style sheet stays where it is when another one takes it, or when it has a path in it", () => {
    const [from, to] = ["src/designer/sheet/hud.css", "src/features/hud/hud.css"];
    const toy = repository({ beside: [[from, to]] });
    const drawn = repository(RACE, { [`${GAME_AT}/src/room/race.css`]: "a { src: url(x.png) }\n" });
    try {
      const takes = /src\/designer\/designer\.css takes src\/designer\/sheet\/hud\.css/;
      const first = toy.run();
      assert.ok(!first.isGood, first.says);
      assert.match(first.says, takes);
      // Somebody moves it by hand.
      mkdirSync(toy.at(`${GAME_AT}/src/features/hud`), { recursive: true });
      toy.git("mv", `${GAME_AT}/${from}`, `${GAME_AT}/${to}`);
      toy.keep();
      const { isGood, says } = toy.run("--verify", "HEAD~1");
      assert.ok(!isGood, says);
      assert.match(says, takes);

      const stopped = drawn.run();
      assert.ok(!stopped.isGood, stopped.says);
      assert.match(stopped.says, /src\/room\/race\.css has a path in it: x\.png/);
      // Nothing is half done.
      for (const one of [toy, drawn]) assert.equal(one.git("status", "--porcelain"), "");
    } finally {
      toy.end();
      drawn.end();
    }
  });
});

describe("the proof names a mistake", () => {
  test("in a file that got code: another text, another order, an export too many, an import that is gone", () => {
    const wrong = (was, is, name = "src/play/arms") => planted(MIXED, name, was, is);
    has(wrong("BIG = 3", "BIG = 4"), /src\/play\/arms, statement 4, should be/);
    has(wrong("NONE = -1", "NONE = -2"), /src\/play\/arms, statement 3, should be/);
    has(wrong("export const BIG", "const BIG"), /src\/play\/arms, statement 4, should be/);
    has(
      wrong("export interface Hero", "interface Hero", "src/play/parts"),
      /statement 2, should be/,
    );
    has(
      wrong('import type { ArmId } from "./arms";\n', "", "src/play/parts"),
      /src\/play\/parts: no import of ArmId/,
    );
    const { files } = move(game(), MIXED);
    const other = planOf({ ...MIXED.data, moves: MIXED.data.moves.toReversed() });
    has(wrongs(game(), files, other), /src\/play\/parts, statement 1, should be/);
  });

  test("another body, also in a file that moved whole", () => {
    has(
      planted(OUT, "src/play/bang", "n > BIG", "n >= BIG"),
      /src\/play\/bang, statement 2, should be/,
    );
    has(
      planted(DOWN, "src/people/arms", '["fists", "bat"]', '["bat", "fists"]'),
      /src\/people\/arms, statement 2/,
    );
  });

  test("another comment, or an edit of the plan that was not made", () => {
    has(
      planted(OUT, "src/play/guest", "/** The car they sit in. */", "/** The car. */"),
      /src\/play\/guest, statement 2/,
    );
    has(
      planted(DOWN, "src/room/page", "people/arms.ts", "play/arms.ts"),
      /src\/room\/page: another comment above the imports/,
    );
  });

  test("a line for a tool in a new file, above its imports, in them, below its code or without imports", () => {
    const [top, bare] = ["/** Trailers. */", "/** Bangs. */"];
    const comment = /another comment above the imports, or in one/;
    // `loose` has an import, `bang` has none.
    has(planted(OUT, "src/play/loose", top, `// @ts-nocheck\n${top}`), comment);
    has(planted(OUT, "src/play/loose", top, `${top}\n// biome-ignore-all lint: no`), comment);
    has(planted(OUT, "src/play/loose", top, "/** Cars. */"), comment);
    has(planted(OUT, "src/play/loose", "{ ArmId }", "{ /* no */ ArmId }"), comment);
    has(planted(OUT, "src/play/bang", bare, `// @ts-nocheck\n${bare}`), /src\/play\/bang/);
    has(
      planted(OUT, "src/play/bang", bare, `${bare}\n// @ts-nocheck`),
      /src\/play\/bang, statement 1/,
    );
    const last = "=> n > BIG;\n";
    has(
      planted(OUT, "src/play/bang", last, `${last}// no\n`),
      /src\/play\/bang: another text at the end/,
    );
    has(
      planted(OUT, "src/play/bang", last, `${last}\n`),
      /src\/play\/bang: another text at the end/,
    );
  });

  test("a line that only works above the imports, and stands below them now", () => {
    const { files } = move(game(), DOWN);
    const page = textOf(files, "src/room/page");
    const text = page
      .replace('"use client";\n', "")
      .replace("\n\nexport", '\n"use client";\n\nexport');
    has(
      wrongs(game(), copyOf(files).set("src/room/page", { file: "src/room/page.tsx", text }), DOWN),
      /src\/room\/page: should have imports below 1 statements but has imports below 0 statements/,
    );
  });

  test("two statements that changed places, and one that is gone", () => {
    const line = "export const NONE = -1;\n";
    has(planted(DOWN, "src/people/arms", line, ""), /src\/people\/arms, statement 3/);
    const { files } = move(game(), DOWN);
    const text = textOf(files, "src/people/arms")
      .replace(line, "")
      .replace("export const ARMS", `${line}export const ARMS`);
    has(
      wrongs(
        game(),
        copyOf(files).set("src/people/arms", { file: "src/people/arms.ts", text }),
        DOWN,
      ),
      /src\/people\/arms, statement 2/,
    );
  });

  test("the other thing with the same name: two diceOf, two Standing", () => {
    has(
      planted(PAST, "src/play/crew", "../map/code", "../map/spotdice"),
      /src\/play\/crew, Crew: diceOf should be src\/map\/code diceOf, but is src\/map\/spotdice diceOf/,
    );
    has(
      planted(OUT, "src/play/world", "./loose", "./travel"),
      /src\/play\/world, stands: Standing should be src\/play\/loose Standing, but is src\/play\/travel Standing/,
    );
    // And after the first run, when the other Standing lives in `traffic/`.
    const down = move(game(), DOWN).files;
    has(
      planted(OUT, "src/play/world", "./loose", "../traffic/departures", down),
      /should take Standing from src\/play\/loose Standing as a type but takes src\/traffic\/departures/,
    );
  });

  test("a thing that is still handed on from its old place, or taken there", () => {
    const again = 'import { Crew } from "./crew";';
    has(
      planted(OUT, "src/play/town", again, `${again}\nexport { carOf as sits } from "./guest";`),
      /src\/play\/town: exports sits = src\/play\/guest carOf/,
    );
    has(
      planted(
        OUT,
        "src/play/town",
        "\nexport class Town",
        "\nexport type { Hero };\nexport class Town",
      ),
      /src\/play\/town, statement 1/,
    );
    // Even when it works: this file goes by another one that hands it on.
    has(
      planted(OUT, "src/play/crew", "./guest", "./world"),
      /src\/play\/crew: should take carOf from src\/play\/guest carOf as a value but takes src\/play\/world carOf/,
    );
    has(
      planted(PAST, "src/play/crew", "../map/code", "../map/index"),
      /src\/play\/crew: should take diceOf from src\/map\/code/,
    );
  });

  test("a type that comes in as a value, and a value as a type", () => {
    has(
      planted(OUT, "src/play/crew", "import type { Town }", "import { Town }"),
      /src\/play\/crew: should take Town from src\/play\/town Town as a type/,
    );
    has(
      planted(OUT, "src/play/guest", "import type { Standing }", "import { type Standing }"),
      /src\/play\/guest: .* loads src\/play\/loose for types only/,
    );
    has(
      planted(OUT, "src/play/world", "{ Town }", "type { Town }"),
      /src\/play\/world: should take Town from src\/play\/town Town as a value/,
    );
  });

  test("a mock that no longer hits its file", () => {
    has(
      planted(DOWN, "src/play/world.test", 'vi.mock("../people/arms"', 'vi.mock("./arms"'),
      /src\/play\/world\.test, statement 1/,
    );
  });

  test("a value that is read before its file ran", () => {
    // A circle of two files. It is fine as long as nobody reads the other one while loading.
    const before = game({
      "src/draw/a.ts":
        'import { ONE } from "../map/one";\nimport { b } from "./b";\n\nexport const A = [ONE];\nexport const a = () => b();\n',
      "src/draw/b.ts": 'import { A } from "./a";\n\nexport const b = () => A;\n',
      "src/map/one.ts": "export const ONE = 1;\n",
    });
    assert.deepEqual(wrongs(before, before, planOf({ name: "nothing" })), []);
    const reads = (text) => {
      const bad = copyOf(before).set("src/draw/b", { file: "src/draw/b.ts", text });
      return compareOrder(loadingOf(before), loadingOf(bad, true), planOf({ name: "nothing" }))
        .wrong;
    };
    const early =
      /src\/draw\/b reads A of src\/draw\/a before that has run, with src\/draw\/a first/;
    has(
      reads('import { A } from "./a";\n\nexport const b = () => A;\nexport const c = A[0];\n'),
      early,
    );
    // Through a function that is called, one in a call, and a class that is made.
    has(
      reads('import { A } from "./a";\n\nexport const b = () => A;\nexport const c = b();\n'),
      early,
    );
    has(
      reads(
        'import { A } from "./a";\n\nexport const b = () => A;\nexport const c = [1].map(() => A);\n',
      ),
      early,
    );
    has(
      reads(
        'import { A } from "./a";\n\nclass C {\n  a = A;\n}\nexport const b = () => A;\nexport const c = new C();\n',
      ),
      early,
    );
  });

  test("a value that a file with code of others reads above the line that makes it", async () => {
    const early = async (texts, moves, why) => {
      const start = game(texts);
      const plan = planOf({ name: "ahead", moves });
      const { files } = move(start, plan);
      assert.equal(await thrownBy(start, "src/draw/x"), undefined);
      const thrown = await thrownBy(files, "src/draw/x");
      const { wrong } = compareOrder(loadingOf(start), loadingOf(files, true), plan);
      if (why) {
        assert.match(thrown, /Cannot access '\w+' before initialization/);
        has(wrong, why);
      } else assert.deepEqual([thrown, wrong], [undefined, []]);
    };
    const x = 'import "./t";\nimport "./f";\n\nexport const x = 1;\n';
    // What comes to a file that is there stands below what that reads while it loads.
    const there = [{ from: "src/draw/f", to: "src/draw/t", names: ["BIG"] }];
    const f = "export const KEEP = 1;\nexport const BIG = 3;\n";
    const t = 'import { BIG, KEEP } from "./f";\n\n';
    const above = /src\/draw\/t: X reads BIG above the line that makes it/;
    const uses = (code) => ({ "src/draw/x.ts": x, "src/draw/f.ts": f, "src/draw/t.ts": t + code });
    await early(uses("export const X = BIG + KEEP;\n"), there, above);
    await early(uses("const of = () => BIG;\nexport const X = of() + KEEP;\n"), there, above);
    await early(uses("export const X = [KEEP].map((n) => n + BIG);\n"), there, above);
    await early(uses("export const X = () => BIG + KEEP;\n"), there);
    // Two that come to a new file: the plan says which one is first.
    const to = { to: "src/draw/both", about: "Both." };
    const both = (a, b) => ({
      "src/draw/x.ts": 'import { X } from "./a";\n\nexport const x = X;\n',
      "src/draw/a.ts": `import { Y } from "./b";\n\n${a}\nexport const a = 1;\n`,
      "src/draw/b.ts": `/** B. */\nimport { SPEED } from "../map/journey";\n\n${b}\nexport const b = SPEED;\n`,
    });
    const first = { ...to, from: "src/draw/a", names: ["X"] };
    const second = { ...to, from: "src/draw/b", names: ["Y"] };
    const why = /src\/draw\/both: X reads Y above the line that makes it/;
    for (const texts of [
      both("export const X = Y + 1;", "export const Y = 1;"),
      both("export class X extends Y {}", "export class Y {}"),
      both("export class X {\n  static y = new Y();\n}", "export class Y {}"),
    ]) {
      await early(texts, [first, second], why);
      await early(texts, [second, first]);
    }
    // A `function` is there before any line runs.
    await early(both("export const X = Y();", "export function Y() {\n  return 1;\n}"), [
      first,
      second,
    ]);
  });

  test("a value outside of the circle, read by a function that a file of the circle calls while it loads", async () => {
    // `a` calls `f` of `b`, and `b` still waits for its imports then. `f` is there already, but what it reads is not.
    const toy = (first, second) => {
      const imports = { a: 'import { A } from "./a";\n', k: 'import { K } from "./k";\n' };
      return filesFrom({
        "src/play/a.ts": 'import { f } from "./b";\n\nexport const A = f();\n',
        "src/play/b.ts": `${imports[first]}${imports[second]}\nexport function f() {\n  return K;\n}\nexport const both = () => [A, K];\n`,
        "src/play/k.ts": "export const K = 1;\n",
        "src/play/main.ts":
          'import { both } from "./b";\n\nexport const main = () => both().length;\n',
      });
    };
    const [good, bad] = [toy("k", "a"), toy("a", "k")];
    assert.equal(await thrownBy(good, "src/play/main"), undefined);
    assert.match(await thrownBy(bad, "src/play/main"), /Cannot access 'K' before initialization/);
    const nothing = planOf({ name: "nothing" });
    assert.deepEqual(wrongs(good, good, nothing), []);
    has(
      wrongs(good, bad, nothing),
      /src\/play\/a reads K of src\/play\/k before that has run, with src\/play\/b first/,
    );
  });

  test("every value that Node itself finds read too early, the proof names", async () => {
    // Small games made by dice: five files that take values and functions from each other, and use some while they load.
    let dice = 7;
    const roll = (n) => {
      dice = (dice * 48271) % 2147483647;
      return dice % n;
    };
    let [thrown, fine] = [0, 0];
    for (let nr = 0; nr < 200; nr++) {
      const texts = {};
      for (let i = 0; i < 5; i++) {
        const others = [0, 1, 2, 3, 4].filter((k) => k !== i && roll(2) === 0);
        others.sort(() => roll(3) - 1);
        const one = () => {
          if (others.length === 0) return "1";
          const k = others[roll(others.length)];
          return roll(2) ? `K${k}` : `f${k}(d + 1)`;
        };
        const imports = others.map((k) => `import { K${k}, f${k} } from "./t${k}";\n`).join("");
        const now = roll(3) === 0 ? `((d) => ${one()})(0)` : "1";
        texts[`src/play/t${i}.ts`] =
          `${imports}\nexport function f${i}(d: number): unknown {\n  return d > 6 ? 0 : [${one()}, ${roll(2) ? one() : 1}];\n}\nexport const K${i}: unknown = ${now};\n`;
      }
      const files = filesFrom(texts);
      const early = loadingOf(files, true).early;
      for (const first of files.keys()) {
        const why = await thrownBy(files, first, "stack");
        if (why === undefined) {
          fine++;
          continue;
        }
        const [, value] = /Cannot access 'K(\d)' before initialization/.exec(why) ?? [];
        assert.ok(value, why);
        // The last line about these files is the one that was loading. When the value is its own, no order can help.
        const loading = why.match(/src\/play\/t\d/g).at(-1);
        if (loading === `src/play/t${value}`) continue;
        thrown++;
        assert.ok(
          early.some(
            (one) =>
              one.file === loading &&
              one.from === `src/play/t${value}` &&
              one.firsts.includes(first),
          ),
          `${first} first: ${why}, in\n${JSON.stringify(texts, null, 1)}`,
        );
      }
    }
    assert.ok(thrown > 50 && fine > 50, `${thrown} thrown, ${fine} fine`);
  });

  test("every move after which Node itself finds another game, the proof names", async () => {
    // Small games made by dice, with a move made by dice. Four files take things from the ones after them, under names that exist
    // more than once, and a last one shows all of it: by name, through a whole, a door with wholes and an `export *`.
    let dice;
    const roll = (n) => {
      dice = (dice * 48271) % 2147483647;
      return dice % n;
    };
    const pick = (list) => list[roll(list.length)];
    const mixed = (list) =>
      list
        .map((one) => [roll(1000), one])
        .sort((a, b) => a[0] - b[0])
        .map(([, one]) => one);
    const NAMES = [..."ABCDEFGHIJKLMNOPQRST"];
    const made = () => {
      const [texts, own] = [{}, {}];
      for (const i of [4, 3, 2, 1]) {
        const names = mixed(NAMES).slice(0, 3);
        const [imports, scope, taken] = [[], [], new Set(names)];
        for (let j = i + 1; j <= 4; j++) {
          const open = own[j].filter((one) => one.isOpen);
          const say = (one, as) => (one.isCalled ? `${as}()` : as);
          if (roll(25) === 0) {
            imports.push(`import * as w${j} from "./t${j}";`);
            for (const one of open)
              scope.push(say(one, pick([`w${j}.${one.name}`, `w${j}["${one.name}"]`])));
            if (roll(4) === 0) scope.push(`Object.keys(w${j}).length`);
            continue;
          }
          const list = open
            .filter(() => roll(2))
            .map((one) => {
              const as = taken.has(one.name) || roll(5) === 0 ? `${one.name}${j}` : one.name;
              taken.add(as);
              scope.push(say(one, as));
              return as === one.name ? as : `${one.name} as ${as}`;
            });
          if (list.length > 0) imports.push(`import { ${list.join(", ")} } from "./t${j}";`);
        }
        own[i] = names.map((name) => ({ name, isCalled: roll(3) === 0, isOpen: roll(4) > 0 }));
        const lines = own[i].map(({ name, isCalled, isOpen }, k) => {
          const later = own[i].slice(k + 1).filter((one) => !one.isCalled);
          const one = () =>
            isCalled && later.length > 0 && roll(3) === 0
              ? pick(later).name
              : (pick(scope) ?? '"-"');
          const value = `["t${i}.${name}", ${one()}, ${one()}]`;
          scope.push(isCalled ? `${name}()` : name);
          return `${isOpen ? "export " : ""}const ${name} = ${isCalled ? "() => " : ""}${value};`;
        });
        texts[`src/play/t${i}.ts`] =
          `/** File ${i}. */\n${[...imports, "", ...lines].join("\n").trim()}\n`;
      }
      const wholes = [1, 2, 3, 4].map((i) => `export * as w${i} from "./t${i}";\n`);
      texts["src/play/door.ts"] = wholes.join("");
      const [way, shows, lines] = [[], [], []];
      for (const i of [1, 2, 3, 4]) {
        const open = own[i].filter((one) => one.isOpen).map(({ name }) => name);
        if (open.length === 0) continue;
        way.push(
          `import { ${open.map((name) => `${name} as ${name}${i}`).join(", ")} } from "./t${i}";`,
        );
        shows.push(...open.map((name) => `${name}${i}`));
        if (roll(30) === 0) shows.push(`door.w${i}.${pick(open)}`);
        if (roll(60) === 0) shows.push(`Object.keys(door.w${i}).length`);
        if (roll(30) === 0) {
          const name = pick(open);
          lines.push(`const { ${name}: part${i} } = door.w${i};`);
          shows.push(`part${i}`);
        }
      }
      if (shows.some((one) => one.includes("door")) || lines.length > 0)
        way.unshift('import * as door from "./door";');
      if (roll(3) === 0) {
        const [a, b] = mixed([1, 2, 3, 4]);
        texts["src/play/star.ts"] = `export * from "./t${a}";\nexport * from "./t${b}";\n`;
        way.push('import * as star from "./star";');
        shows.push(...NAMES.map((name) => `star["${name}"]`));
      }
      const show =
        'const show = (x: unknown): unknown => (typeof x === "function" ? show(x()) : x);';
      texts["src/play/t0.ts"] =
        `${way.join("\n")}\n\n${show}\n${lines.join("\n")}\nexport const out = JSON.stringify([${shows.join(", ")}].map(show));\n`;
      return { texts, own };
    };
    const planned = (own) => {
      const to = roll(2) ? "src/play/fresh" : `src/play/t${1 + roll(4)}`;
      const moves = mixed([1, 2, 3, 4])
        .filter((i) => to !== `src/play/t${i}`)
        .slice(0, 1 + roll(2))
        .map((i) => ({
          from: `src/play/t${i}`,
          to,
          ...(to.endsWith("fresh") && { about: "New." }),
          names: mixed(own[i])
            .slice(0, 1 + roll(2))
            .map(({ name }) => name),
        }));
      const exports = moves.flatMap(({ from, names }) =>
        own[from.at(-1)]
          .filter(({ name, isOpen }) => !isOpen && names.includes(name))
          .map(({ name }) => ({ file: to, name })),
      );
      return { name: "dice", moves, exports };
    };
    /** What each file does when it is the first one: throws or not. And what the last one shows. */
    const playedBy = async (files, firsts) => {
      const thrown = [];
      for (const first of firsts) if (await thrownBy(files, first)) thrown.push(first);
      if (thrown.includes("src/play/t0")) return { thrown };
      const { out } = await import(`toy://${worlds.push(files) - 1}/src/play/t0`);
      return { thrown, out };
    };
    const seen = { stopped: 0, same: 0, sameButRed: 0, other: 0 };
    const sets = process.env.DICE ? [Number(process.env.DICE)] : [12, 13, 14];
    const GAMES = 1500;
    for (let nr = 0; nr < GAMES * sets.length; nr++) {
      if (nr % GAMES === 0) dice = sets[nr / GAMES];
      const { texts, own } = made();
      const files = filesFrom(texts);
      let after;
      let plan;
      try {
        plan = planOf(planned(own));
        after = move(files, plan).files;
      } catch (error) {
        // It stops with a sentence of its own, and not because it broke.
        assert.equal(error.constructor, Error, error.stack);
        seen.stopped++;
        continue;
      }
      const firsts = [...files.keys()];
      const was = await playedBy(files, firsts);
      // A game that did not run before says nothing.
      if (was.thrown.length > 0) continue;
      for (const [name, { file, text }] of after) {
        const { parseDiagnostics } = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022);
        assert.deepEqual(parseDiagnostics, [], `${name} is no code:\n${text}`);
      }
      const is = await playedBy(after, firsts);
      const wrong = wrongs(files, after, plan);
      if (is.thrown.length === 0 && was.out === is.out)
        seen[wrong.length > 0 ? "sameButRed" : "same"]++;
      else {
        seen.other++;
        const all = Object.fromEntries([...after].map(([name, { text }]) => [name, text]));
        assert.ok(
          wrong.length > 0,
          JSON.stringify({ texts, plan: plan.data, all, was, is }, null, 1),
        );
      }
    }
    if (process.env.DICE) console.log(seen);
    else assert.ok(seen.same > 150 && seen.other > 15, JSON.stringify(seen));
  });

  test("a style sheet that comes sooner, and a file that does something and no longer loads", () => {
    const { files } = move(game(), DOWN);
    const page = textOf(files, "src/room/page");
    const text = page
      .replace('import { night } from "./night";\n', "")
      .replace('import "./page.css";', 'import { night } from "./night";\nimport "./page.css";');
    has(
      wrongs(game(), copyOf(files).set("src/room/page", { file: "src/room/page.tsx", text }), DOWN),
      /With src\/room\/page first the loud files run in another order: src\/room\/page\.css was number 1/,
    );

    const loud = game({
      "src/map/index.ts": `${GAME["src/map/index.ts"]}export { seen } from "./seen";\n`,
      "src/map/seen.ts": "export const seen = window.addEventListener;\nwindow.name = `x`;\n",
    });
    has(
      wrongs(loud, move(loud, PAST).files, PAST),
      /With src\/play\/crew first the loud files run in another order: src\/map\/seen no longer/,
    );
  });
});
