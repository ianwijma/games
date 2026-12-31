// Run with `node --test scripts/refactor/part-out.test.mjs`. In `npm run check` for as long as the cuts lean on it, as
// `codemods.test.mjs`: part G3 takes both out again.
//
// A tiny player goes through the move and the proof. Then somebody makes a mistake in the result, and the proof has to name it.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import ts from "typescript";
import { missedBy, moved, together, verify, writesIn } from "./part-out.mjs";

const plan = {
  ...{ from: "play/world.ts", of: "World", to: "play/world/jumps.ts", part: "Jumps" },
  ...{ about: "/** Jumping. */", field: "jumps", after: "hideout", says: "/** Their jumps. */" },
  names: ["high", "canJump", "jump", "land"],
  // `World` goes on using the first of these.
  outside: ["UP", "DOWN"],
  stays: { canJump: "", jump: "", high: "number" },
  head: "  // --- Jumping: see `world/jumps.ts` ---",
};
const WAS = `import { STEP } from "../drive/car";
import { Hideout } from "./bins";
import type { Spot } from "./spots";

/** How fast. */
const UP = 4;
const DOWN = 2;

export class World {
  hero = { x: 0, z: 0 };
  readonly hideout = new Hideout(this);

  // --- Jumping ---

  /** How high they are. */
  high = 0;
  canJump(): boolean {
    return this.high === 0;
  }
  /** Up, that way. */
  jump(to: Spot, far = 1): boolean {
    const { hero, high } = this;
    if (!this.canJump() || high > 0) return false; // Not twice.
    this.high = UP;
    hero.x = to.x * far;
    this.tells(this);
    return true;
  }
  private land() {
    this.high = Math.max(0, this.high - DOWN * STEP);
  }

  // --- Walking ---

  walk() {
    const { hero, high } = this;
    if (high > 0) this.land();
    else hero.x += STEP;
    [this.high, hero.z] = [0, UP];
  }
  tells(who: World) {
    who.hero.z = 1;
  }
}
`;

describe("a section goes out as a part", () => {
  const { left, out } = moved(WAS, plan);

  test("what moved finds its player, and what stayed finds the part", () => {
    assert.match(out, /^import type \{ Spot \} from "\.\.\/spots";$/m);
    assert.match(out, /const \{ hero \} = this\.me;\s+const \{ high \} = this;/);
    assert.match(out, /this\.me\.tells\(this\.me\);/);
    assert.match(out, /^ {2}land\(\) \{$/m, "World calls it, so it is not private any more");
    assert.match(out, /^export const UP = 4;$/m);
    assert.match(out, /^const DOWN = 2;$/m);
    assert.match(left, /if \(high > 0\) this\.jumps\.land\(\);/);
    assert.match(left, /return this\.jumps\.jump\(to, far\);/);
    assert.match(left, /set high\(high: number\)/);
    assert.match(left, /^import \{ Jumps, UP \} from "\.\/world\/jumps";$/m);
  });
  test("the proof agrees", () => {
    assert.match(verify(WAS, left, out, plan), /^The same: 4 members .* 4 stayed, and 3 hand/);
  });

  const mistakes = [
    ["another number", "out", "far = 1", "far = 2", /jump is not the same/],
    ["a line that is gone", "out", "hero.x = to.x * far;", "", /jump is not the same/],
    ["another order", "out", "return this.high === 0", "return 0 === this.high", /canJump is not/],
    ["a comment that is gone", "out", " // Not twice.", "", /jump is not the same/],
    ["another constant", "out", "UP = 4", "UP = 5", /What went along/],
    ["the part instead of the player", "out", "tells(this.me)", "tells(this)", /gives itself away/],
    ["another file", "out", '"../spots"', '"../spot"', /Where Spot comes from/],
    ["something that stayed", "left", "who.hero.z = 1", "who.hero.z = 2", /tells is not the same/],
    ["a reset that is gone", "left", "[this.jumps.high, hero.z] = [0, UP];", "", /walk is not/],
    ["a wrong hand", "left", "return this.jumps.canJump()", "return true", /What is new/],
    ["one more member", "left", "  walk() {", "  runs = 1;\n  walk() {", /The list of members/],
  ];
  for (const [what, where, from, to, says] of mistakes) {
    test(`the proof names ${what}`, () => {
      const files = { left, out };
      assert.ok(files[where].includes(from), "the mistake is made");
      files[where] = files[where].replace(from, to);
      assert.throws(() => verify(WAS, files.left, files.out, plan), says);
    });
  }
  test("a plan that would lose something does not run", () => {
    assert.throws(() => moved(WAS, { ...plan, names: [...plan.names, "walk"] }), /section of its/);
    assert.throws(() => moved(WAS, { ...plan, names: ["high", "fly"] }), /World has no fly/);
    assert.throws(() => moved(WAS, { ...plan, stays: { walk: "" } }), /walk does not move/);
    assert.throws(() => moved(WAS, { ...plan, field: "hero" }), /has a hero already/);
    assert.throws(() => moved(WAS, { ...plan, through: ["land"] }), /land has to stay/);
    const above = WAS.replace("return this.high === 0", "return super.canJump()");
    assert.throws(() => moved(above, plan), /canJump has a `super`/);
    // What stays may have one.
    moved(WAS.replace("who.hero.z = 1", "super.tells(who)"), plan);
  });
  test("what it needs of the old file comes along, or it says so", () => {
    assert.throws(() => moved(WAS, { ...plan, outside: ["UP"] }), /It needs DOWN, that stays/);
    const typed = (word) =>
      WAS.replace("export class", `${word}interface Wish {}\nexport class`).replace(
        "jump(to: Spot,",
        "jump(to: Spot & Wish,",
      );
    assert.throws(() => moved(typed(""), plan), /needs Wish, that stays: .* or export it/);
    const { left, out } = moved(typed("export "), plan);
    assert.match(out, /^import type \{ Wish \} from "\.\.\/world";$/m);
    assert.match(verify(typed("export "), left, out, plan), /^The same/);
  });
  test("a field that nobody writes from outside is only read", () => {
    const by = { ...plan, stays: { ...plan.stays, high: { reads: "number" } } };
    const { left, out } = moved(WAS, by);
    assert.match(left, /get high\(\): number \{\n {4}return this\.jumps\.high;/);
    assert.doesNotMatch(left, /set high/);
    assert.match(verify(WAS, left, out, by), /^The same/);
    assert.throws(() => verify(WAS, left, out, plan), /What is new/);
  });
  test("what is taken apart gets a name in the line that hands it on", () => {
    const taking = (what) => WAS.replace("jump(to: Spot, far = 1)", `jump(${what})`);
    const was = taking("{ x, ...to }: Spot, far: number");
    const by = { ...plan, stays: { ...plan.stays, jump: { takes: ["spot", "far"] } } };
    const { left, out } = moved(was, by);
    assert.match(
      left,
      /jump\(spot: Spot, far: number\): boolean \{\n.*this\.jumps\.jump\(spot, far\);/,
    );
    assert.match(out, /jump\(\{ x, \.\.\.to \}: Spot, far: number\)/);
    assert.match(verify(was, left, out, by), /^The same/);
    const wrong = left.replace("jump(spot, far)", "jump(spot, 1)");
    assert.throws(() => verify(was, wrong, out, by), /What is new/);
    assert.throws(() => moved(was, plan), /jump takes something apart/);
    const less = { ...plan, stays: { ...plan.stays, jump: { takes: ["spot"] } } };
    assert.throws(() => moved(was, less), /jump takes 2, and the plan has a name for 1/);
    for (const what of ["{ x }: Spot = {}, far: number", "{ x = 1 }: Spot, far: number"]) {
      assert.throws(() => moved(taking(what), by), /with a value of its own/);
    }
    assert.throws(() => moved(taking("...to: Spot[]"), plan), /takes any number/);
  });
  test("more than one section goes only when the plan says so", () => {
    const was = WAS.replace("  private land()", "\n  // --- Landing ---\n\n  private land()");
    assert.throws(() => moved(was, plan), /land is the first of a section of its own/);
    assert.throws(() => moved(WAS, { ...plan, heads: ["Landing"] }), /has this above it: Landing/);
    const by = { ...plan, heads: ["Landing"] };
    const { left, out } = moved(was, by);
    assert.match(out, /^ {2}\/\/ --- Landing ---\n\n {2}land\(\)/m);
    assert.doesNotMatch(out, /Jumping ---/);
    assert.doesNotMatch(left, /Landing/);
    assert.match(verify(was, left, out, by), /^The same/);
    const without = out.replace("  // --- Landing ---\n", "");
    assert.throws(() => verify(was, left, without, by), /What stands above land/);
  });
  test("what it uses of what stays becomes visible, and nothing else", () => {
    const was = WAS.replace("  tells(who", "  private tells(who").replace(
      "  walk()",
      "  private walk()",
    );
    const { left, out } = moved(was, plan);
    assert.match(left, /^ {2}tells\(who/m);
    assert.match(left, /^ {2}private walk\(\)/m);
    assert.match(verify(was, left, out, plan), /Visible now: tells\.$/);
    const more = left.replace("private walk()", "walk()");
    assert.throws(() => verify(was, more, out, plan), /walk is not the same/);
  });
  test("it finds who writes one of the names from outside", () => {
    const text = `me.high = 1;
[me.x, me["high"]] = [1, 2];
(me as unknown as { high: number }).high += 1;
me.high++;
Object.assign(me, { high: 3 }, isIt && { ...{ land: 4 } });
vi.spyOn(me, "jump");
class Page extends World { override canJump() { return false; } }
const read = me.high + other.land();
const own = { high: 3 };`;
    const tree = ts.createSourceFile("it.ts", text, ts.ScriptTarget.ESNext, true);
    const found = writesIn(tree, plan.names).map(({ line, name }) => `${line} ${name}`);
    const all = ["1 high", "2 high", "3 high", "4 high", "5 high", "5 land", "6 jump", "7 canJump"];
    assert.deepEqual(found, all);
  });
  test("a constant in a list goes along, and the old file gets the ones that it still needs", () => {
    const lists = {
      "[UP, DOWN]": "const [UP, DOWN] = [4, 2];",
      "{ UP, a: DOWN }": "const { UP, a: DOWN } = { UP: 4, a: 2 };",
    };
    for (const [whole, line] of Object.entries(lists)) {
      const was = WAS.replace("const UP = 4;\nconst DOWN = 2;", line);
      for (const outside of [[whole], ["UP"], ["UP", "DOWN"]]) {
        const by = { ...plan, outside };
        const { left, out } = moved(was, by);
        assert.ok(out.includes(`\nexport ${line}\n`), whole);
        assert.match(left, /^import \{ Jumps, UP \} from "\.\/world\/jumps";$/m);
        assert.ok(!left.includes(line), "it is there once");
        assert.match(verify(was, left, out, by), /^The same/);
        // Somebody forgets one of the two.
        const without = left.replace("{ Jumps, UP }", "{ Jumps }");
        assert.throws(
          () => verify(was, without, out, by),
          /world\.ts needs UP, and does not import/,
        );
        const hidden = out.replace(`export ${line}`, line);
        assert.throws(() => verify(was, left, hidden, by), /takes UP, and it is not exported/);
      }
      assert.throws(() => moved(was, { ...plan, outside: [] }), /It needs UP, that stays/);
    }
  });
  test("what others import from the old file does not go along", () => {
    const was = WAS.replace("const UP", "export const UP");
    assert.throws(() => moved(was, plan), /UP is exported: it has to stay/);
  });
  test("a name of a function itself is not that of an import", () => {
    const was = WAS.replace("import { STEP }", "import { far, STEP }").replace(
      "    if (high > 0) this.land();",
      "    if (high > far) this.land();",
    );
    const { left, out } = moved(was, plan);
    assert.match(out, /^import \{ STEP \} from/m);
    assert.match(left, /^import \{ STEP, far \} from/m);
  });
  test("what somebody can replace on the player is called there", () => {
    const by = { ...plan, through: ["canJump"] };
    const { left, out } = moved(WAS, by);
    assert.match(out, /if \(!this\.me\.canJump\(\) \|\| high > 0\)/);
    assert.match(left, /return this\.jumps\.canJump\(\);/);
    assert.match(verify(WAS, left, out, by), /^The same/);
  });
});

describe("somebody who writes or replaces a name stops it", () => {
  const game = {
    "/src/play/indoors.ts": `export abstract class Indoors {
  score = 0;
  rests() { return 1; }
}`,
    "/src/play/world.ts": `import { Indoors } from "./indoors";
export interface Guest { high: number; jump(): boolean }
export class World extends Indoors implements Guest {
  high = 0;
  low = 0;
  jump() { this.high = 1; return true; }
  override rests() { return 2; }
}
export class Slot { high = 0; jump() {} }`,
  };
  const names = ["high", "low", "jump", "rests"];
  const usual = { from: "play/world.ts", of: "World", names, stays: { high: "number", rests: "" } };
  /** What it says when a test of the game has this in it. */
  const says = (text, more = {}, files = {}) => {
    const all = { ...game, ...files, "/src/it.test.ts": `${HAS}\n${text}` };
    const host = ts.createCompilerHost({});
    host.getSourceFile = (name) =>
      name in all ? ts.createSourceFile(name, all[name], ts.ScriptTarget.ESNext, true) : undefined;
    host.fileExists = (name) => name in all;
    host.readFile = (name) => all[name];
    host.directoryExists = () => true;
    host.getCurrentDirectory = () => "/";
    const options = { noLib: true, module: ts.ModuleKind.ESNext, moduleResolution: 100, types: [] };
    const program = ts.createProgram(Object.keys(all), options, host);
    return missedBy({ ...usual, ...more }, program).join("\n");
  };
  const HAS = `import { type Guest, Slot, World } from "./play/world";
declare const vi: { spyOn(o: object, name: string): void };
const [me, slot] = [new World(), new Slot()];`;

  const cases = [
    ["nothing", "me.jump();", ""],
    ["a field that stays", "me.high = 3; Object.assign(me, { high: 3 });", ""],
    ["a field that does not", "(me as unknown as { low: number }).low = 3;", /low needs a line/],
    [
      "a field that is only read",
      "me.high = 3;",
      /high needs a line/,
      { stays: { high: { reads: "number" }, rests: "" } },
    ],
    [
      "the same by what the class promises",
      "const g: Guest = me; g.high = 3;",
      /high needs a line/,
      { stays: { high: { reads: "number" }, rests: "" } },
    ],
    [
      "a constant with a cast",
      "const w = me as unknown as { low: number }; w.low = 3;",
      /low needs/,
    ],
    ["a spy", 'vi.spyOn(me, "jump");', /jump needs to be in `through`: it\.test\.ts:4/],
    ["a method put on it", "Object.assign(me, { jump: () => false });", /jump needs to be in/],
    [
      "the same through the player",
      'vi.spyOn(me, "jump");',
      "",
      { through: ["jump"], stays: { ...usual.stays, jump: "" } },
    ],
    ["another class with that name", 'slot.high = 3; vi.spyOn(slot, "jump");', ""],
    [
      "a class on top",
      "class Page extends World { override jump() { return false; } }",
      /jump needs to be in/,
    ],
    ["a class next to it", "class Other extends Slot { override jump() {} }", ""],
    [
      "something with a reason",
      "const o = slot as { low?: 1 }; o.low = 1;",
      "",
      { others: { "low it.test.ts": "of a slot" } },
    ],
    [
      "a reason for another file",
      "const o = slot as { low?: 1 }; o.low = 1;",
      /low needs/,
      { others: { "low a.ts": "" } },
    ],
    [
      "who only reads it with a cast",
      "(me as unknown as { low: number }).low;",
      /low has to be in `stays`: it/,
    ],
    [
      "who calls it with a cast",
      "const w = me as unknown as { jump(): void }; w.jump();",
      /jump has to be in/,
    ],
    ["who reads something else", "const w = { low: 1 }; w.low; (slot as { low?: 1 }).low;", ""],
    [
      "an override that does not stay",
      "",
      /rests has an `override`/,
      { stays: { high: "number" } },
    ],
  ];
  for (const [what, text, expected, more] of cases) {
    test(what, () => {
      if (expected === "") assert.equal(says(text, more), "");
      else assert.match(says(text, more), expected);
    });
  }
  test("the class on top replaces one of the class below", () => {
    const below = {
      from: "play/indoors.ts",
      of: "Indoors",
      names: ["rests"],
      stays: { rests: "" },
    };
    assert.match(says("", below), /rests needs to be in `through`: play\/world\.ts:7/);
    assert.equal(says("", { ...below, through: ["rests"] }), "");
  });
});

test("two plans may not have the same name", () => {
  assert.deepEqual(together({ a: 1 }, {}, { b: 2 }), { a: 1, b: 2 });
  assert.throws(() => together({ a: 1 }, { a: 2 }), /two plans called a/);
});

describe("a section of a class below it", () => {
  const below = { ...plan, from: "play/indoors.ts", of: "Indoors", to: "play/indoors/jumps.ts" };
  const was = WAS.replaceAll("World", "Indoors")
    .replace("class Indoors", "abstract class Indoors")
    .replace("  canJump()", "  override canJump()");
  const { left, out } = moved(was, below);

  test("is a part of that class, and never takes its value", () => {
    assert.match(out, /^export class Jumps extends Part<Indoors> \{$/m);
    assert.match(out, /^import type \{ Indoors \} from "\.\.\/indoors";$/m);
    assert.match(out, /^ {2}canJump\(\): boolean \{$/m, "there is nothing under a part to replace");
    assert.match(left, /^ {2}override canJump\(\): boolean \{\n {4}return this\.jumps\.canJump/m);
    assert.match(verify(was, left, out, below), /^The same: 4 members of Indoors/);
  });
  test("the proof names a part of the wrong class, and a circle", () => {
    const wrong = out.replace("Part<Indoors>", "Part");
    assert.throws(() => verify(was, left, wrong, below), /What the part extends/);
    const circle = out.replace("import type { Indoors }", "import { Indoors }");
    assert.throws(() => verify(was, left, circle, below), /takes a value of play\/indoors/);
  });
});

describe("a section without state becomes functions", () => {
  const own = {
    ...{ from: "play/world.ts", of: "World", to: "play/world/selling.ts", as: "functions" },
    about: "/** Selling. */",
    names: ["price", "sale", "sell", "counts", "beside"],
    outside: ["MOST"],
    stays: { sale: "", sell: "" },
    named: { sale: "saleAt" },
    head: "  // --- Selling: see `world/selling.ts` ---",
  };
  const was = `import type { Pad } from "./dealers";
import { round } from "./num";

const MOST = 9;

export class World {
  car = { worth: 1 };
  score = 0;

  // --- Selling ---

  /** What it brings. */
  private get price(): number {
    const { score, car } = this;
    return Math.min(MOST, round(car.worth + score));
  }
  /** Who would buy it. */
  sale(pad: Pad, less = 0): number | null {
    return this.beside(pad) ? this.price - less : null;
  }
  sell(pad: Pad): boolean {
    const sale = this.sale(pad);
    if (sale === null) return false; // Nobody there.
    this.score += sale;
    this.counts();
    this.tells(this);
    return true;
  }
  private counts() {
    this.car.worth = 0;
  }
  private beside(pad: Pad): boolean {
    return pad.x === this.price;
  }

  // --- Walking ---

  walk(pad: Pad) {
    const { car } = this;
    if (this.beside(pad)) this.counts();
    if (this.price > car.worth) this.sell(pad);
  }
  tells(who: World) {
    who.score = 1;
  }
}
`;
  const { left, out } = moved(was, own);

  test("each gets the player first, and they call each other", () => {
    assert.match(out, /^import type \{ World \} from "\.\.\/world";$/m);
    // The formatter puts them at the beginning of the line.
    assert.match(out, /^ *export function price\(me: World\): number \{$/m);
    assert.match(out, /const \{ score, car \} = me;/);
    assert.match(
      out,
      /^ *export function saleAt\(me: World, pad: Pad, less = 0\): number \| null \{$/m,
    );
    assert.match(out, /return beside\(me, pad\) \? price\(me\) - less : null;/);
    assert.match(out, /const sale = saleAt\(me, pad\);/);
    assert.match(out, /counts\(me\);\s+me\.tells\(me\);/);
    assert.doesNotMatch(out, /this/);
  });
  test("the class hands on what others call, and calls the rest itself", () => {
    assert.match(
      left,
      /sale\(pad: Pad, less = 0\): number \| null \{\s+return saleAt\(this, pad, less\);/,
    );
    assert.match(left, /if \(beside\(this, pad\)\) counts\(this\);/);
    assert.match(left, /if \(price\(this\) > car\.worth\) this\.sell\(pad\);/);
    assert.match(
      left,
      /^import \{ beside, counts, price, saleAt, sell \} from "\.\/world\/selling";$/m,
    );
    assert.doesNotMatch(left, /MOST|round/);
  });
  test("the proof agrees", () => {
    assert.match(verify(was, left, out, own), /^The same: 5 members .* 4 stayed, and 2 hand/);
  });

  const mistakes = [
    ["another number", "out", "less = 0", "less = 1", /sale is not the same/],
    ["a line that is gone", "out", "counts(me);", "", /sell is not the same/],
    ["another function", "out", "return beside(me, pad)", "return counts(me, pad)", /sale is not/],
    ["a comment that is gone", "out", " // Nobody there.", "", /sell is not the same/],
    ["somebody else", "out", "me.tells(me)", "me.tells(sale)", /sell is not the same/],
    [
      "one more function",
      "out",
      "export function sell",
      "function own() {}\nfunction sell",
      /went along/,
    ],
    [
      "a function that is gone",
      "out",
      /export function counts[\s\S]*?\n {2}\}/,
      "",
      /The list of the part/,
    ],
    [
      "the wrong one behind a name",
      "left",
      "return sell(this, pad)",
      "return beside(this, pad)",
      /new/,
    ],
    [
      "the wrong call",
      "left",
      "beside(this, pad)) counts",
      "beside(this, pad)) price",
      /walk is not/,
    ],
    ["a value of the player", "out", "import type { World }", "import { World }", /takes a value/],
    ["another name for one", "left", "saleAt, sell }", "saleAt, price as sell }", /is called sell/],
  ];
  for (const [what, where, from, to, says] of mistakes) {
    test(`the proof names ${what}`, () => {
      const files = { left, out };
      files[where] = files[where].replace(from, to);
      assert.notEqual(files[where], { left, out }[where], "the mistake is made");
      assert.throws(() => verify(was, files.left, files.out, own), says);
    });
  }
  test("the class can stand in another folder, and have something that is called Part", () => {
    const view = { ...own, from: "draw/view.ts", of: "CityView", to: "draw/view/selling.ts" };
    const drawn = was
      .replaceAll("World", "CityView")
      .replace(
        'import type { Pad } from "./dealers";',
        'import type { Pad, Part } from "../play/dealers";',
      )
      .replace("private counts()", "private counts(what?: Part)");
    const { left, out } = moved(drawn, view);
    assert.match(out, /^import type \{ Pad, Part \} from "\.\.\/\.\.\/play\/dealers";$/m);
    assert.match(out, /^import type \{ CityView \} from "\.\.\/view";$/m);
    assert.match(out, /export function counts\(me: CityView, what\?: Part\)/);
    assert.match(left, /from "\.\/view\/selling";$/m);
    assert.match(verify(drawn, left, out, view), /^The same: 5 members of CityView/);
  });
  test("a plan that would make other code does not run", () => {
    const tries = (more) => () => moved(was, { ...own, ...more });
    assert.throws(tries({ named: {} }), /sell has a sale of its own/);
    assert.throws(tries({ named: { sale: "round" } }), /There is a round already/);
    assert.throws(tries({ names: ["score", ...own.names] }), /score is state/);
    const taken = was.replace("const { car } = this;", "const { car, price } = this;");
    assert.throws(() => moved(taken, own), /Cannot take price out of the player/);
    const given = was.replace(
      "this.counts();\n    this.tells",
      "round(this.counts);\n    this.tells",
    );
    assert.throws(() => moved(given, own), /counts is not only called/);
  });
});
