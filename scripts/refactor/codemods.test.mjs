// Run with `node --test scripts/refactor/codemods.test.mjs`. Not in `npm run check`: the codemods run three times, and then
// never again.
//
// A tiny game goes through the same move and the same proof as the real one. Then somebody makes a mistake in the result, and
// the proof has to name it.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { describe, test } from "node:test";
import ts from "typescript";
import { copyOf, filesFrom } from "./shared/files.mjs";
import { move } from "./shared/move.mjs";
import { compareOrder, loadingOf } from "./shared/order.mjs";
import { planOf } from "./shared/plan.mjs";
import { compareCode, mentionsOf } from "./shared/proof.mjs";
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
  edits: [
    {
      file: "src/play/arms",
      in: "BIG",
      was: "const BIG",
      is: "export const BIG",
      why: "Others need it.",
    },
  ],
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
    for (const code of [
      "export const all = Object.values(town);",
      "export const { isBig } = town;",
      'export const a = town["isBig"];',
      "export const all = { town };",
    ]) {
      for (const way of [own, door])
        assert.throws(() => move(uses(code, way), OUT), /a reads all there/, code);
      // A type is not there when the game runs, so nobody finds one less.
      move(uses(code), types);
    }
    assert.throws(
      () => move(uses("export const a = town.isBig(1);"), OUT),
      /src\/draw\/a reads isBig there/,
    );
    move(uses("export const a = new town.Town();\nexport type All = typeof town;"), OUT);
    move(uses("export const a = new town.Town();", door), OUT);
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
