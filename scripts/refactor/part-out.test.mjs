// Run with `node --test scripts/refactor/part-out.test.mjs`. In `npm run check` for as long as the cuts lean on it, as
// `codemods.test.mjs`: the last cut takes both out again.
//
// A tiny player goes through the move and the proof. Then somebody makes a mistake in the result, and the proof has to name it.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import ts from "typescript";
import {
  leftBelow,
  missedBy,
  moved,
  mustHaveTypes,
  mustMissNothing,
  readByHand,
  together,
  verify,
  writesIn,
} from "./part-out.mjs";
import { section } from "./part-plans-town.mjs";
import { describe } from "./suite.mjs";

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
    assert.throws(
      () => moved(WAS, { ...plan, names: ["high", "fly"], stays: {} }),
      /World has no fly/,
    );
    assert.throws(() => moved(WAS, { ...plan, stays: { walk: "" } }), /walk does not move/);
    assert.throws(() => moved(WAS, { ...plan, field: "hero" }), /has a hero already/);
    assert.throws(() => moved(WAS, { ...plan, through: ["land"] }), /land has to stay/);
    assert.throws(() => moved(WAS, { ...plan, after: "nobody" }), /World has no nobody/);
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
    assert.throws(() => moved(taking("...to: Spot[]"), plan), /takes any number/);
  });
  test("what is taken apart can have values for when nothing is given", () => {
    const taking = (what) => WAS.replace("jump(to: Spot, far = 1)", `jump(${what})`);
    const by = { ...plan, stays: { ...plan.stays, jump: { takes: ["spot", "far"] } } };
    const goes = (what) => {
      const was = taking(what);
      const { left, out } = moved(was, by);
      assert.match(verify(was, left, out, by), /^The same/);
      assert.ok(out.includes(`jump(${what})`), "the part takes it as before");
      assert.match(left, /return this\.jumps\.jump\(spot, far\);/);
      return /jump\((.*)\): boolean/.exec(left)[1];
    };
    // Inside: only in the part.
    assert.equal(goes("{ x = 1 }: Spot, far: number"), "spot: Spot, far: number");
    assert.equal(goes("{ x: [a = UP] = [] }: Spot, far: number"), "spot: Spot, far: number");
    // For the whole of it, and for another one: in both, and it cannot differ.
    assert.equal(goes("{ x }: Spot = {}, far = 1"), "spot: Spot = {}, far = 1");
  });
  test("such a value cannot come from something that has another name in the class", () => {
    const tries = (what, takes = ["spot", "far"]) => {
      const was = WAS.replace("jump(to: Spot, far = 1)", `jump(${what})`);
      return () => moved(was, { ...plan, stays: { ...plan.stays, jump: { takes } } });
    };
    assert.throws(tries("{ x }: Spot, far = x"), /jump works out x from what has another name/);
    assert.throws(tries("{ x: { a } }: Spot, far = a + 1"), /jump works out a \+ 1 from/);
    assert.throws(tries("to: Spot, far = to.x"), /jump works out to\.x from/);
    // The constant UP is hidden behind the name that the plan gives.
    assert.throws(tries("{ x }: Spot, far = UP", ["UP", "far"]), /jump works out UP from/);
    // The same name, or only that of a field, is no harm.
    assert.doesNotThrow(tries("to: Spot, far = to.x", ["to", "far"]));
    assert.doesNotThrow(tries("{ x }: Spot, far = DOWN.x"));
    assert.throws(tries("{ x }: Spot = next(), far: number"), /works out what it takes/);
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
  test("the lines that hand on come where the plan says, also when a field stands far above", () => {
    // The field at the top of the class, and the section below it.
    const field = "  /** How high they are. */\n  high = 0;\n";
    const was = WAS.replace(field, "").replace("  hero = {", `${field}  hero = {`);
    // In the place of the first the section would lose its own head.
    assert.throws(() => moved(was, plan), /canJump is the first of a section of its own/);
    const by = { ...plan, at: "canJump" };
    const { left, out } = moved(was, by);
    const at = (text) => {
      assert.ok(left.includes(text), text);
      return left.indexOf(text);
    };
    const order = ["hero = {", "Jumping: see", "canJump()", "get high()", "// --- Walking ---"];
    assert.deepEqual(
      order.map(at),
      order.map(at).toSorted((a, b) => a - b),
    );
    // Its old head made room for that line.
    assert.doesNotMatch(left + out, /--- Jumping ---/);
    assert.match(verify(was, left, out, by), /^The same/);
    assert.throws(() => moved(was, { ...plan, at: "walk" }), /walk does not move/);
    // Nor may the plan ask for the head that makes room: it does not go along.
    assert.throws(() => moved(was, { ...by, heads: ["Jumping"] }), /has this above it: Jumping/);
    // The field may not take a head with it that nobody named.
    const headed = was.replace(field, `  // --- How high ---\n\n${field}`);
    assert.throws(() => moved(headed, by), /high is the first of a section of its own/);
  });
  test("it says what stays below a heading that is not its own any more", () => {
    assert.equal(leftBelow(WAS, plan), undefined, "the whole section goes");
    assert.equal(leftBelow(WAS, { ...plan, at: "canJump" }), undefined, "nothing stands above it");
    const names = ["high", "canJump"];
    assert.equal(
      leftBelow(WAS, { ...plan, names }),
      'Of "Jumping" this stays, and stands below the new heading: jump, land',
    );
    assert.match(leftBelow(WAS, { ...plan, names: ["high", "walk"], at: "walk" }), /: tells$/);
  });
  test("what it uses of what stays becomes visible, and nothing else", () => {
    const was = WAS.replace("  tells(who", "  private tells(who").replace(
      "  walk()",
      "  private walk()",
    );
    const { left, out } = moved(was, plan);
    assert.match(left, /^ {2}tells\(who/m);
    assert.match(left, /^ {2}private walk\(\)/m);
    assert.match(
      verify(was, left, out, plan),
      /Visible now: tells\. For the class to use: land\.$/,
    );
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
const own = { high: 3 };
++me.high;
({ x: me.high } = own);
for (me.high of all);
Object.defineProperty(me, "high", { value: 1 });
Reflect.set(me, "high", 1);
spyOn(me, "jump", "get");
t.mock.method(me, "jump", next);
delete me.high;
me[key] = 1;
Object.assign(me, patch, key ? { land: 1 } : {});
Object.create(me);
Object.setPrototypeOf(own, me);
Object.assign(me, { [key]: 1 });`;
    const tree = ts.createSourceFile("it.ts", text, ts.ScriptTarget.ESNext, true);
    const found = writesIn(tree, plan.names).map(({ line, name, how }) => `${line} ${name} ${how}`);
    assert.deepEqual(found, [
      ...["1 high write", "2 high write", "3 high write", "4 high write", "5 high write"],
      ...["5 land write", "6 jump replace", "7 canJump replace", "10 high write", "11 high write"],
      ...["12 high write", "13 high replace", "14 high write", "15 jump replace"],
      ...["16 jump replace", "17 high write", "18 null write", "19 null write", "19 land write"],
      ...["20 null copy", "21 null copy", "21 null copy", "22 null write"],
    ]);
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
  test("what it cannot read stops it", () => {
    const taking = (line) =>
      WAS.replace("const { hero, high } = this;\n    if (!", `${line}\n    if (!`);
    for (const line of [
      "const { hero, high = 1 } = this;",
      "const { hero, high } = this, x = 1;",
    ]) {
      assert.throws(() => moved(taking(line), plan), /Cannot split/, line);
    }
    const imports = [
      'import * as all from "./all";',
      'import all from "./all";',
      'import "./all";',
    ];
    for (const line of [...imports, 'import all, { one } from "./all";']) {
      assert.throws(() => moved(`${line}\n${WAS}`, plan), /An import of another kind/, line);
    }
    const untyped = { ...plan, stays: { ...plan.stays, high: "" } };
    assert.throws(() => moved(WAS, untyped), /high is a field: say its type/);
  });
  test("a constant that others import does not go, and is not taken either", () => {
    const was = WAS.replace("const UP", "export const UP");
    assert.throws(() => moved(was, { ...plan, outside: ["DOWN"] }), /It needs UP, that stays/);
  });
  test("a class that is made in one of the files is only a type in the other", () => {
    /** `Crane` in what stays, and in what moves. */
    const using = (stays, goes) =>
      WAS.replace('import { Hideout } from "./bins";', 'import { Crane, Hideout } from "./bins";')
        .replace("hero = {", `${stays}\n  hero = {`)
        .replace("  private land() {", `  private land() {\n    ${goes}`);
    const [value, type] = [/^import \{.*\bCrane\b.*\} from/m, /^import .*\btype (\{ )?Crane\b/m];
    const swaps = (text) =>
      text.includes("type Crane")
        ? text.replace("type Crane", "Crane")
        : text.replace("import type { Crane }", "import { Crane }");
    for (const [was, isOnlyType] of [
      [using("crane = new Crane();", "const one: Crane = this.crane;"), "out"],
      [using("crane: Crane | null = null;", "this.crane = new Crane();"), "left"],
      // As the type of a type, and as what it promises to be.
      [using("crane = new Crane();", "const one = this.crane as Map<string, Crane[]>;"), "out"],
      [using("crane = new Crane();", "const one: typeof Crane = this.crane;"), "out"],
    ]) {
      const files = moved(was, plan);
      const other = isOnlyType === "out" ? "left" : "out";
      assert.match(files[isOnlyType], type);
      assert.match(files[other], value);
      assert.doesNotMatch(files[other], type);
      assert.match(verify(was, files.left, files.out, plan), /^The same/);
      // As it was: Biome would change that, and then it is not what the move made.
      const old = { ...files, [isOnlyType]: swaps(files[isOnlyType]) };
      assert.throws(() => verify(was, old.left, old.out, plan), /Where Crane comes from/);
      // And who makes one cannot do with a type.
      const wrong = { ...files, [other]: files[other].replace(/\bCrane\b/, "type Crane") };
      assert.throws(() => verify(was, wrong.left, wrong.out, plan), /Where Crane comes from/);
    }
    // Who extends it needs it, and who implements it or only another type does not.
    const above = (line) =>
      moved(
        using("crane = 1;", "this.crane = 2;").replace(
          "export class World",
          `${line}\n\nexport class World`,
        ),
        plan,
      ).left;
    assert.match(above("class Tower extends Crane {}"), value);
    assert.doesNotMatch(above("class Tower extends Crane {}"), type);
    assert.match(above("class Tower implements Crane {}"), type);
    assert.match(above("interface Tower extends Crane {}"), type);
    assert.match(above("class Tower extends Hideout<Crane> {}"), type);
    assert.match(above("class Tower extends higher(Crane) {}"), value);
    assert.doesNotMatch(above("class Tower extends higher(Crane) {}"), type);
    // What nobody used before stays as it is.
    assert.doesNotMatch(above(""), type);
  });
  test("the proof names another Part, and something else out of that file", () => {
    const { left, out } = moved(WAS, plan);
    const other = out.replace('"../part"', '"../parts"');
    assert.throws(() => verify(WAS, left, other, plan), /Where Part comes from/);
    const more = out.replace("{ Part }", "{ More, Part }");
    assert.throws(() => verify(WAS, left, more, plan), /Where More comes from/);
  });
  test("the proof names a part that calls itself the player", () => {
    const was = WAS.replace("this.tells(this);", "const own = this;\n    this.tells(own);");
    const { left, out } = moved(was, plan);
    assert.match(verify(was, left, out, plan), /^The same/);
    const wrong = out.replace("const own = this.me;", "const own = this;");
    assert.throws(() => verify(was, left, wrong, plan), /gives itself away/);
  });
  test("the proof names a name that the new file does not have", () => {
    const { left, out } = moved(WAS, plan);
    const wrong = left.replace("{ Jumps, UP }", "{ Gone, Jumps, UP }");
    assert.throws(() => verify(WAS, wrong, out, plan), /takes Gone, and it is not exported/);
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
  test("what somebody can replace on the player is called there, by both", () => {
    const was = WAS.replace("if (high > 0) this.land();", "if (this.canJump()) this.land();");
    const by = { ...plan, through: ["canJump"] };
    const { left, out } = moved(was, by);
    assert.match(out, /if \(!this\.me\.canJump\(\) \|\| high > 0\)/);
    assert.match(left, /return this\.jumps\.canJump\(\);/);
    assert.match(left, /if \(this\.canJump\(\)\) this\.jumps\.land\(\);/);
    assert.match(verify(was, left, out, by), /^The same/);
    // By hand it goes past the player again. Only the move made once more sees that.
    const past = out.replace("this.me.canJump()", "this.canJump()");
    assert.throws(() => verify(was, left, past, by), /Moved again, the new file is not the same/);
    const other = left.replace("if (this.canJump())", "if (this.jumps.canJump())");
    assert.throws(() => verify(was, other, out, by), /Moved again, the old file is not the same/);
    // And without it both ask the part.
    assert.match(moved(was, plan).left, /if \(this\.jumps\.canJump\(\)\) this\.jumps\.land\(\);/);
  });
  test("the proof names a part that gives itself in the place of the player", () => {
    const was = WAS.replace(
      "  private land() {",
      "  private land() {\n    if (this.high < 0) return this;",
    );
    const { left, out } = moved(was, plan);
    assert.match(out, /return this\.me;/);
    assert.match(verify(was, left, out, plan), /^The same/);
    const wrong = out.replace("return this.me;", "return this;");
    assert.throws(() => verify(was, left, wrong, plan), /gives itself away/);
  });
  test("the proof reads the code as a tree, and not only its words", () => {
    const was = WAS.replace("this.tells(this);", "const own = [,];\n    this.tells(this);").replace(
      "return this.high === 0;",
      "return this.high === 0; // Flat.",
    );
    const { left, out } = moved(was, plan);
    assert.match(verify(was, left, out, plan), /^The same/);
    const by = (from, to, says = /Moved again, the new file/) => {
      assert.ok(out.includes(from), from);
      assert.throws(() => verify(was, left, out.replace(from, to), plan), says, to);
    };
    by("return this.high === 0;", "return\nthis.high === 0;");
    by("[,]", "[]");
    by("[,]", "[,,]", /not the same/);
    by('from "../spots";', 'from "../spots" with { type: "json" };', /another kind/);
    by("import type { Spot }", 'import {} from "./effect";\nimport type { Spot }', /another kind/);
    by("import type { Spot }", 'import "./effect";\nimport type { Spot }', /another kind/);
    // With this one the file is loaded, though only for a type.
    by("import type { Spot }", "import { type Spot }");
    const lines = out.split("\n").filter((l) => l.startsWith("import "));
    const turned = out.replace(lines.join("\n"), [...lines].reverse().join("\n"));
    assert.notEqual(turned, out);
    assert.match(verify(was, left, turned, plan), /^The same/, "the formatter sorts them");
    const wide = out.replace("jump(to: Spot, far = 1)", "jump(\n    to: Spot,\n    far = 1,\n  )");
    assert.notEqual(wide, out);
    assert.match(verify(was, left, wide, plan), /^The same/, "the formatter adds a comma");
  });
  test("the proof names something else at the top of the old file", () => {
    const was = WAS.replace("export class", "const STAYS = 1;\nexport class");
    const { left, out } = moved(was, plan);
    const wrong = left.replace("STAYS = 1", "STAYS = 2");
    assert.throws(() => verify(was, wrong, out, plan), /What stands outside is not the same/);
  });
});

describe("what would do something else is not moved, and not called the same", () => {
  /** In `jump`, that moves, and in `walk`, that stays. */
  const inJump = (line) => WAS.replace("this.tells(this);", `${line}\n    this.tells(this);`);
  const inWalk = (line) =>
    WAS.replace("    if (high > 0) this.land();", `    ${line}\n    if (high > 0) this.land();`);
  const inPlace = (from, to) => {
    assert.ok(WAS.includes(from), from);
    return WAS.replace(from, to);
  };
  const cases = [
    ["a method in an object", inJump("const o = { f() { return this; } };"), /`this` of its own/],
    [
      "a getter in an object",
      inJump("const o = { get f() { return this; } };"),
      /`this` of its own/,
    ],
    ["a function in it", inJump("function f() { return this; }"), /`this` of its own/],
    [
      "a function as a value",
      inJump("const f = function () { return this; };"),
      /`this` of its own/,
    ],
    ["a class in it", inJump("const f = class { x = this; };"), /`this` of its own/],
    [
      "a super",
      inPlace("return this.high === 0", "return super.canJump()"),
      /canJump has a `super`/,
    ],
    [
      "an override without a line that stays",
      inPlace("private land", "override land"),
      /land has an `override`/,
    ],
    ["this as a type", inPlace("canJump(): boolean", "canJump(): this"), /`this` as a type/],
    ["arguments", inJump("round(arguments.length);"), /counts its `arguments`/],
    ["a static one", inPlace("  canJump()", "  static canJump()"), /is of the class/],
    [
      "one that is there twice",
      inPlace("canJump(): boolean {", "set canJump(x) {}\n  get canJump(): boolean {").replace(
        "set canJump(x) {}\n  get canJump(): boolean {\n    return this.high === 0;\n  }",
        "get canJump(): boolean {\n    return this.high === 0;\n  }\n  set canJump(x) {}",
      ),
      /there twice/,
    ],
    ["a setter", inPlace("canJump(): boolean {", "set canJump(x) {"), /only written/],
    [
      "one without a body",
      inPlace("  canJump()", "  abstract canJump(): boolean;\n  can()"),
      /has no body/,
    ],
    [
      "an async one that is handed on",
      inPlace("  jump(", "  async jump("),
      /gives something later/,
    ],
    ["a generator that is handed on", inPlace("  jump(", "  *jump("), /gives something later/],
    ["a call for what it takes", inPlace("far = 1", "far = next()"), /works out what it takes/],
    ["the player for what it takes", inPlace("far = 1", "far = this.hero.x"), /works out what/],
    ["something new for what it takes", inPlace("far = 1", "far = +new Date()"), /works out what/],
    ["a text with a tag for what it takes", inPlace("far = 1", "far = tag`1`"), /works out what/],
    ["bind", inJump("round(this.land.bind(this));"), /land is not only called/],
    ["call, in what stays", inWalk("this.land.call(this);"), /land is not only called/],
    ["a method taken out", inJump("const { canJump } = this;"), /canJump is not only called/],
    ["a method taken out, in what stays", inWalk("const { land } = this;"), /land is not only/],
    ["a name that is worked out", inJump("this[to.x]();"), /nobody can say where that is/],
    ["the same through a cast", inJump("(this as any)[to.x]();"), /nobody can say where/],
    ["the same in what stays", inWalk("(this as any)[hero.x]();"), /nobody can say where/],
    ["a name in quotes", inJump('this["land"]();'), /nobody can say where that is/],
    ["a cast on it", inJump("(this as World).land();"), /a cast on something that moves/],
    ["a copy of the player", inWalk("round({ ...this });"), /a copy of the player/],
    [
      "the rest of the player",
      inWalk("const { hero: h, ...rest } = this;"),
      /the rest of the player/,
    ],
    [
      "a first value that calls something",
      inPlace("high = 0", "high = next()"),
      /high works out its first value/,
      { after: "hero" },
    ],
    ...[
      ["something of something else", "settings.next"],
      ["another name", "FIRST"],
      ["a sum", "1 + next"],
      ["a list with a name in it", "[1, next]"],
      ["an object with a call in it", "{ x: next() }"],
      ["an object with a name in it", "{ x: 1, next }"],
      ["an object with another one in it", "{ ...next }"],
      ["an object with a key that is worked out", "{ [next()]: 1 }"],
      ["a text that is put together", "`${next}`"],
    ].map(([what, value]) => [
      `${what} as a first value`,
      inPlace("high = 0", `high = ${value}`),
      /high works out its first value/,
      { after: "hero" },
    ]),
    [
      "something of the player that is taken twice",
      inJump("const { hero: a, hero: b } = this;"),
      /hero is taken twice/,
    ],
    [
      "a first value that asks the player",
      inPlace("high = 0", "high = this.hero.x"),
      /high works out its first value/,
      { after: "hero" },
    ],
    [
      "a list that begins with something",
      inPlace("high = 0", "high = new Map(all)"),
      /high works out its first value/,
      { after: "hero" },
    ],
    [
      "a thing of its own",
      inPlace("high = 0", "high = new Samples()"),
      /high works out its first value/,
      { after: "hero" },
    ],
    [
      "a part that is made below it",
      WAS.replace("  tells(who", "  readonly last = 1;\n  tells(who").replace(
        "high = 0",
        "high = next()",
      ),
      /high works out its first value/,
      { after: "last" },
    ],
    [
      "a field that looks at it before it is there",
      inPlace("hero = { x: 0, z: 0 }", "hero = { x: this.high, z: 0 }"),
      /hero asks for something that moves/,
    ],
  ];
  for (const [what, was, says, more] of cases) {
    test(what, () => {
      assert.throws(() => moved(was, { ...plan, ...more }), says);
      // The proof looks at that before it looks at the result.
      assert.throws(() => verify(was, was, "", { ...plan, ...more }), says);
    });
  }

  const fine = [
    ["a function without a this", inJump("round(function () { return 1; });")],
    ["an arrow", inJump("round(() => this.land());")],
    ["another field in quotes", inJump('this["hero"].x = 1;')],
    ["a cast on what stays", inJump("(this as World).hero.x = 1;")],
    ["a super in what stays", inPlace("who.hero.z = 1", "super.tells(who)")],
    ["an async one that only the class calls", inPlace("private land", "private async land")],
    ["a constant for what it takes", inPlace("far = 1", "far = UP")],
    ["a call right below the part", inPlace("high = 0", "high = next()")],
    [
      "an empty list anywhere",
      inPlace("high = 0", "high = new Map<string, Spot>()"),
      { after: "hero" },
    ],
    [
      "a list with things in it that never change",
      inPlace(
        "high = 0",
        'high = [{ x: -1, all: ["a", null] }, Number.NEGATIVE_INFINITY, (true)] as X[]',
      ),
      { after: "hero" },
    ],
    [
      "a function as a first value",
      inPlace("high = 0", "high = () => next(this.hero)"),
      { after: "hero" },
    ],
  ];
  for (const [what, was, more] of fine) {
    test(`${what} may go`, () => {
      const by = { ...plan, ...more };
      const { left, out } = moved(was, by);
      assert.match(verify(was, left, out, by), /^The same/);
    });
  }
  test("in what stays, somebody else's this is left alone", () => {
    const was = inWalk("const o = { high: 1, f() { return this.high; } };");
    const { left, out } = moved(was, plan);
    assert.match(left, /f\(\) \{ return this\.high; \}/);
    assert.match(verify(was, left, out, plan), /^The same/);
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
  private own = 1;
  protected ours = 1;
}
export class Slot { high = 0; jump() {} }`,
  };
  const names = ["high", "low", "jump", "rests"];
  const usual = { from: "play/world.ts", of: "World", names, stays: { high: "number", rests: "" } };
  /** What it says when a test of the game has this in it. */
  const says = (text, more = {}, files = {}) =>
    missedBy({ ...usual, ...more }, programOf(text, files)).join("\n");
  const programOf = (text, files = {}) => {
    const all = { ...game, ...files, "/src/it.test.ts": `${HAS}\n${text}` };
    const host = ts.createCompilerHost({});
    host.getSourceFile = (name) =>
      name in all ? ts.createSourceFile(name, all[name], ts.ScriptTarget.ESNext, true) : undefined;
    host.fileExists = (name) => name in all;
    host.readFile = (name) => all[name];
    host.directoryExists = () => true;
    host.getCurrentDirectory = () => "/";
    const options = { noLib: true, module: ts.ModuleKind.ESNext, moduleResolution: 100, types: [] };
    return ts.createProgram(Object.keys(all), options, host);
  };
  test("by hand it stops, and otherwise says the reasons that the plan gives", () => {
    const written = programOf("const o = slot as { low?: 1 }; o.low = 1;");
    assert.throws(() => mustMissNothing(usual, written), /something else:\n {2}low needs a line/);
    const text = "const o = slot as { low?: 1 }; o.low = 1;";
    const others = [["low", "it.test.ts", text, "That of a slot."]];
    assert.deepEqual(mustMissNothing({ ...usual, others }, written), [
      `No harm, says the plan: low in it.test.ts, ${text}\n    That of a slot.`,
    ]);
    assert.deepEqual(mustMissNothing(usual, programOf("")), []);
  });
  test("a reason is for one line, and only as often as it says", () => {
    const [harmless, other] = [
      "(slot as { low?: 1 }).low = 1;",
      "(me as unknown as { low: 1 }).low = 1;",
    ];
    const reason = (...more) => ({ others: [["low", "it.test.ts", harmless, "a slot", ...more]] });
    assert.equal(says(harmless, reason()), "");
    // Another one in the same file.
    assert.match(says(`${harmless}\n${other}`, reason()), /^low needs a line .*it\.test\.ts:5/);
    // The same line once more, or on the same line.
    const twice = `${harmless}\n${harmless}`;
    assert.match(says(twice, reason()), /A reason for 1 of these, and there are 2: low it/);
    assert.equal(says(twice, reason(2)), "");
    assert.match(says(harmless, reason(2)), /A reason for 2 of these, and there are 1/);
    assert.match(says("", reason()), /A reason for 1 of these, and there are 0/);
  });
  test("the types of the whole game are asked too", () => {
    mustHaveTypes(programOf("me.jump();"));
    assert.throws(
      () => mustHaveTypes(programOf("me.gone();")),
      /wrong after the move, 1:\n {2}it\.test\.ts:4 .*gone/,
    );
    assert.throws(() => mustHaveTypes(programOf("me.jump(")), /The types are wrong after the move/);
  });
  test("what else changed is named, or it stops", () => {
    const own = ["world.ts", "world/jumps.ts"].map((f) => `games/crime-or-die/src/play/${f}`);
    const part = "games/crime-or-die/src/play/part.ts";
    const outside = ["scripts/refactor/part-plans-world.mjs", "docs/a.md"];
    assert.deepEqual(readByHand(plan, [...own, ...outside], []), []);
    assert.throws(
      () => readByHand(plan, [...own, part], []),
      /nobody looked at it.*\n.*play\/part\.ts/,
    );
    assert.throws(() => readByHand(plan, ["packages/stage/src/a.ts"], []), /nobody looked at it/);
    const says = [`NOT LOOKED AT, read it by hand: ${part}`];
    assert.deepEqual(readByHand(plan, [...own, part], [part]), says);
    assert.throws(() => readByHand(plan, own, [part]), /This did not change: .*part\.ts/);
  });
  test("a section that is out already does not go twice", () => {
    const tool = new URL("./part-out.mjs", import.meta.url).pathname;
    const { status, stderr } = spawnSync(process.execPath, [tool, "climbing"], {
      encoding: "utf8",
    });
    assert.equal(status, 1);
    assert.match(stderr, /climbing\.ts is there already/);
  });
  const HAS = `import { type Guest, Slot, World } from "./play/world";
declare const vi: { spyOn(o: object, name: string): void };
const [me, slot] = [new World(), new Slot()];`;
  /** As the tests of the screen do it: this puts all that is in it over a player. */
  const OVER =
    "type Over = { [K in keyof World]?: unknown }; declare function is(all: Over): void;";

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
      {
        others: [["low", "it.test.ts", "const o = slot as { low?: 1 }; o.low = 1;", "of a slot"]],
      },
    ],
    [
      "a reason for another file",
      "const o = slot as { low?: 1 }; o.low = 1;",
      /low needs/,
      { others: [["low", "a.ts", "const o = slot as { low?: 1 }; o.low = 1;", ""]] },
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
      "a method that is handed on, with another one put on it",
      "Object.assign(me, { jump: () => false });",
      /jump needs to be in `through`/,
      { stays: { ...usual.stays, jump: "" } },
    ],
    [
      "a getter spy on a field that is handed on",
      'vi.spyOn(me, "high");',
      /high needs to be in `th/,
    ],
    ["the same through the player", 'vi.spyOn(me, "high");', "", { through: ["high"] }],
    [
      "another line for a field",
      'Object.defineProperty(me, "high", {});',
      /high needs to be in `th/,
    ],
    ["a record over a player", `${OVER} is({ jump: 1 });`, /jump needs to be in `through`: it/],
    ["a field in a record", `${OVER} is({ high: 1 });`, /high needs to be in `through`: it/],
    [
      "the same through the player",
      `${OVER} is({ high: 1 });`,
      "",
      { through: ["high"], stays: usual.stays },
    ],
    ["a record without one of them", `${OVER} is({ score: 1 });`, ""],
    ["a record in a constant", `${OVER} const all: Over = { score: 1, jump: 2 };`, /jump needs to/],
    [
      "a record that can be nothing",
      `${OVER} declare function may(all: Over | null): void; may({ jump: 2 });`,
      /jump needs to/,
    ],
    [
      "a record that can be something else too",
      `${OVER} declare function may(all: Over | { much: number }): void; may({ jump: 2 });`,
      /jump needs to/,
    ],
    [
      "a record in a variable, for a method and by another name of its type",
      "type Later = More | null; type More = { [K in keyof World]?: unknown };\n" +
        "const studio = { puts(all: Later) {} }; const all = { jump: 1 }; studio.puts(all);",
      /jump needs to/,
    ],
    [
      "the same for a function that has a type of its own",
      "type Puts = (all: { [K in keyof World]?: unknown }) => void;\n" +
        "declare const puts: Puts; const all = { low: 1 }; puts(all);",
      /low needs to be in `through`/,
    ],
    [
      "the same for a function in a constant",
      "type Partial<T> = { [K in keyof T]?: T[K] };\n" +
        "const puts = (all: Partial<World>) => {}; const all = { low: 1 }; puts(all);",
      /low needs to be in `through`/,
    ],
    [
      "what only reads a few names of somebody",
      "type Pick<T, K extends keyof T> = { [P in K]: T[P] };\n" +
        'declare function reads(who: Pick<World, "jump" | "score">): void;\n' +
        "reads({ score: 1, jump: () => true }); reads(me);",
      "",
    ],
    [
      "a record that only has the names of all",
      "type Record<K extends keyof any, T> = { [P in K]: T };\n" +
        "declare function may(all: Record<keyof World, unknown>): void; may({ jump: 2 } as never);\n" +
        "const all: Record<keyof World, unknown> = { score: 1, jump: 2, high: 1, low: 2, rests: 3 };",
      /jump needs to/,
    ],
    [
      "a record with a name that runs there",
      `${OVER} declare const k: string; is({ [k]: 1 });`,
      /nobody says which name: it/,
    ],
    [
      "a record with a name that its type says",
      `${OVER} declare const k: "jump" | "score"; is({ [k]: 1 } as never); is({ [k]: 1 });`,
      /jump needs to/,
    ],
    [
      "a record with another one in it",
      `${OVER} declare const more: { jump: 1 }; is({ ...more });`,
      /jump needs to/,
    ],
    [
      "a record with anything in it",
      `${OVER} declare const more: { [k: string]: 1 }; is({ ...more });`,
      /nobody says which name/,
    ],
    ["a record in a variable", `${OVER} const all = { jump: 1 }; is(all);`, /jump needs to be/],
    ["one without any of them", `${OVER} const all = { score: 1 }; is(all);`, ""],
    [
      "a record that can be anything",
      `${OVER} declare const all: { [k: string]: 1 }; is(all as object);`,
      /nobody says which name/,
    ],
    [
      "who only gives a record on",
      `${OVER} function gives(all: Over) { is(all); } declare function to(who: World): void; to(me);`,
      "",
    ],
    [
      "a record of another class",
      "type Slots = { [K in keyof Slot]?: unknown }; const all: Slots = { jump: 1, high: 2 };",
      "",
    ],
    ["somebody else who is a guest", "const g: Guest = { high: 1, jump: () => true };", ""],
    ["a loop that writes it", "for (me.low of []);", /low needs a line/],
    ["a list of names", "declare const p: { low: number }; Object.assign(me, p);", /low needs a/],
    ["a list without one of them", "declare const p: { x: number }; Object.assign(me, p);", ""],
    [
      "a list that does not say",
      "declare const p: any; Object.assign(me, p);",
      /nobody says which/,
    ],
    ["a key that is one of them", 'declare const k: "low" | "x"; me[k] = 1;', /low needs a line/],
    ["a key that does not say", "declare const k: string; me[k] = 1;", /nobody says which name/],
    [
      "the same with a reason",
      "declare const k: string; me[k] = 1;",
      "",
      { others: [["?", "it.test.ts", "declare const k: string; me[k] = 1;", "only x"]] },
    ],
    ["a player in Object.keys", "Object.keys(me);", /a player goes in whole/],
    ["a player as text", "JSON.stringify([1], null, 2); JSON.stringify(me);", /goes in whole/],
    ["a copy that is deep", "structuredClone(me);", /a player goes in whole/],
    ["a player that is given to another one", "Object.assign({}, me);", /a player goes in whole/],
    ["a copy with dots", "const c = { ...me };", /a player goes in whole/],
    ["whether something is in it", '"x" in me;', /a player goes in whole/],
    ["a walk through it", "for (const k in me);", /a player goes in whole/],
    ["the same under another name", "const other = me; Object.keys(other);", /goes in whole/],
    ["something else", 'Object.keys(slot); structuredClone(slot); "x" in slot;', ""],
    ["whether it is the same one", "Object.is(me, me);", ""],
    ["a key of something else", "declare const k: string; slot[k] = 1;", ""],
    ["a key of a list", 'declare const k: "low"; const all = { low: 1 }; all[k] = 2;', ""],
    ["a function that gets both", 'fix(me, "jump", 1);', /jump needs to be in `through`/],
    ["the same with a key", "shows(me, { low: 1 });", /low needs to be in `through`/],
    ["the same for a field that stays", "shows(me, { high: 1 });", /high needs to be in `through`/],
    [
      "a part with the name of something below it",
      "",
      /World has a score already/,
      { field: "score" },
    ],
    ["a part with a name of its own", "", "", { field: "jumps" }],
    ["both in one list", 'ifs([["what", me, { low: 1 }]]);', /low needs to be in `through`/],
    ["another name for it", 'fix(me, "x", 1); shows(me, { x: 1 });', ""],
    ["the same for something else", 'fix(slot, "jump", 1); shows(slot, { low: 1 });', ""],
    [
      "a function that writes on anything",
      "function put(of: object, k: string) { Reflect.set(of, k, 1); }",
      /nobody says which name/,
    ],
    [
      "a function that writes on something else",
      "function put(of: Slot, all: Slot) { Object.assign(of, all); }",
      "",
    ],
    [
      "a key through a cast",
      "declare const k: string; (me as unknown as { [k: string]: number })[k] = 1;",
      /nobody says which name/,
    ],
    ["a spy that was taken out", 'const { spyOn } = vi; spyOn(me, "jump");', /jump needs to be in/],
    ["the spy of Node", 't.mock.method(me, "jump");', /jump needs to be in/],
    ["a player that is played", "({ low: 1 }) as unknown as World;", /low has to be in `stays`/],
    ["the same with what stays", "({ high: 1 }) as unknown as World;", ""],
    ["one made out of a player", "Object.create(me);", /another player is made out of one/],
    ["one on top of a player", "Object.setPrototypeOf({}, me);", /another player is made/],
    ["one made out of something else", "Object.create(slot);", ""],
  ];
  for (const [what, text, expected, more] of cases) {
    test(what, () => {
      if (expected === "") assert.equal(says(text, more), "");
      else assert.match(says(text, more), expected);
    });
  }
  test("the class itself, when it does not say `this.low = 1`", () => {
    const own = (line) => ({
      "/src/play/world.ts": game["/src/play/world.ts"].replace("this.high = 1;", line),
    });
    assert.equal(says("", {}, own("this.low = 1;")), "");
    assert.match(says("", {}, own("Object.assign(this, { low: 1 });")), /low needs a line/);
  });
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
    // The class on top of it takes `Indoors`, so that is a circle too.
    const above = `import { World } from "../world";\n${out.replace("Part<Indoors> {", "Part<Indoors> {\n")}`;
    assert.throws(() => verify(was, left, above, below), /Where World comes from/);
  });
});

describe("a section that may not know its class", () => {
  const PIECE = { base: { name: "Piece", from: "play/world/piece" }, self: "page" };
  const HOST = { host: { name: "ThisPage", from: "play/world/piece" }, self: "page" };
  test("a part extends another class, and has its player under the name of that", () => {
    const own = { ...plan, ...PIECE };
    const { left, out } = moved(WAS, own);
    assert.match(out, /^export class Jumps extends Piece \{$/m);
    assert.match(out, /^import \{ Piece \} from "\.\/piece";$/m);
    assert.match(out, /const \{ hero \} = this\.page;\s+const \{ high \} = this;/);
    assert.match(out, /this\.page\.tells\(this\.page\);/);
    assert.doesNotMatch(out, /World|\bme\b|play\/part/);
    assert.match(verify(WAS, left, out, own), /^The same: 4 members/);
    for (const [from, to, says] of [
      ["extends Piece", "extends Part", /What the part extends/],
      ["tells(this.page)", "tells(this)", /gives itself away/],
      ["this.page.tells(", "this.me.tells(", /jump is not the same/],
      ['"./piece"', '"./pieces"', /Where Piece comes from/],
    ]) {
      assert.ok(out.includes(from), from);
      assert.throws(() => verify(WAS, left, out.replace(from, to), own), says);
    }
  });
  test("functions get a type that says what they use, and not the class", () => {
    const own = { ...plan, ...HOST, as: "functions", names: ["jump", "land"], stays: { jump: "" } };
    const { left, out } = moved(WAS, own);
    assert.match(out, /^import type \{ ThisPage \} from "\.\/piece";$/m);
    assert.match(out, /function jump\(page: ThisPage, to: Spot, far = 1\): boolean \{/);
    assert.match(out, /function land\(page: ThisPage\) \{/);
    assert.doesNotMatch(out, /World/);
    assert.match(verify(WAS, left, out, own), /^The same: 2 members/);
    for (const [from, to, says] of [
      ["land(page: ThisPage)", "land(page: World)", /land does not begin with the player/],
      ["import type { ThisPage }", "import { ThisPage }", /takes a value of play\/world\/piece/],
      ['"./piece"', '"./pieces"', /Where ThisPage comes from/],
      ["{ ThisPage }", "{ Other as ThisPage }", /Where ThisPage comes from/],
    ]) {
      assert.ok(out.includes(from), from);
      assert.throws(() => verify(WAS, left, out.replace(from, to), own), says);
    }
  });
  test("only those functions may take that type: not the class that is left, and no part", () => {
    const own = { ...plan, ...HOST, as: "functions", names: ["jump", "land"], stays: { jump: "" } };
    const { left, out } = moved(WAS, own);
    const taken = `import type { ThisPage } from "./world/piece";\n${left}`;
    assert.throws(() => verify(WAS, taken, out, own), /Where ThisPage comes from/);
    const part = { ...plan, ...PIECE, ...HOST };
    const all = moved(WAS, part);
    const more = all.out.replace("import {", 'import type { ThisPage } from "./piece";\nimport {');
    assert.notEqual(more, all.out);
    assert.throws(() => verify(WAS, all.left, more, part), /Where ThisPage comes from/);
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
  test("the word me in a text or a comment is only a word", () => {
    const told = was.replace(
      "    this.counts();\n    this.tells",
      '    // Not by me.\n    this.counts();\n    round("me or this", { me: 1 });\n    this.tells',
    );
    const { left, out } = moved(told, own);
    assert.match(out, /\/\/ Not by me\.\n +counts\(me\);\n +round\("me or this", \{ me: 1 \}\);/);
    assert.match(verify(told, left, out, own), /^The same/);
    const wrong = out.replace("me or this", "me or me");
    assert.throws(() => verify(told, left, wrong, own), /sell is not the same/);
  });
  test("one that gives something later does so as a function", () => {
    const later = was
      .replace("private counts()", "private async counts()")
      .replace("private beside(pad: Pad)", "private *beside(pad: Pad)");
    const { left, out } = moved(later, own);
    assert.match(out, /export async function counts\(me: World\)/);
    assert.match(out, /export function\* beside\(me: World, pad: Pad\)/);
    assert.match(verify(later, left, out, own), /^The same/);
    const now = out.replace("async function counts", "function counts");
    assert.throws(() => verify(later, left, now, own), /counts is not the same/);
  });
  test("the proof names a call for somebody else, and another constructor", () => {
    const wrong = out.replace("counts(me);", "counts(sale);");
    assert.throws(() => verify(was, left, wrong, own), /sell is not the same/);
    const begun = was.replace(
      "  score = 0;",
      "  score = 0;\n  constructor() {\n    begin(1);\n  }",
    );
    const made = moved(begun, own);
    assert.match(verify(begun, made.left, made.out, own), /^The same/);
    const other = made.left.replace("begin(1)", "begin(2)");
    assert.throws(() => verify(begun, other, made.out, own), /undefined is not the same/);
  });
  test("the proof names functions that take the class of a part", () => {
    const wrong = `import { Part } from "../part";\n${out}`;
    assert.throws(() => verify(was, left, wrong, own), /Where Part comes from/);
  });
  test("the proof names a function that takes something else", () => {
    const other = out.replace("counts(me: World)", "counts(me: Other)");
    assert.throws(() => verify(was, left, other, own), /counts does not begin with the player/);
    const more = out.replace("price(me) - less", "price(me, 1) - less");
    assert.throws(() => verify(was, left, more, own), /price\(me, 1\) takes something/);
  });
  test("a plan that would make other code does not run", () => {
    const mine = was.replace("this.score += sale;", "const me = sale;\n    this.score += me;");
    assert.throws(() => moved(mine, own), /sell has a me of its own/);
    const maybe = was.replace("this.counts();\n    this.tells", "this.counts?.();\n    this.tells");
    assert.throws(() => moved(maybe, own), /counts is always there/);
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

describe("a section of the town", () => {
  const was = `import { round } from "../map/num";
import type { Loose } from "./loose";

const MOST = 9;

export class Town {
  readonly loose: Loose[] = [];

  // --- Cars ---

  /** One more. */
  free(x: number, dice = 0): Loose {
    const car = this.add(round(x), dice);
    if (this.loose.length > MOST) this.remove(car);
    return car;
  }
  private add(x: number, dice: number): Loose {
    this.worn.set(x, dice);
    return { x, dice };
  }
  private readonly worn = new Map<number, number>();
  remove(car: Loose) {
    this.loose.splice(this.loose.indexOf(car), 1);
    this.crush(car);
  }

  // --- Every step ---

  crush(car: Loose) {
    if (car.x > 3) this.remove(car);
  }
}
`;
  const cars = {
    ...{ to: "play/town/cars.ts", about: "/** Cars. */", outside: ["MOST"] },
    ...{ names: ["free", "add", "remove"], hidden: ["add"] },
    head: "  // --- Cars: see `town/cars.ts` ---",
  };
  const plan = section(cars);
  const { left, out } = moved(was, plan);

  test("its functions get the town, and go on calling what a page can replace", () => {
    assert.match(out, /^import type \{ Town \} from "\.\.\/town";$/m);
    assert.match(out, /export function free\(town: Town, x: number, dice = 0\): Loose \{/);
    assert.match(out, /if \(town\.loose\.length > MOST\) town\.remove\(car\);/);
    assert.match(out, /town\.crush\(car\);/);
    assert.doesNotMatch(out, /\bthis\b|\bme\b/);
  });
  test("what is hidden becomes a function that nobody else gets", () => {
    assert.match(out, /const car = add\(town, round\(x\), dice\);/);
    assert.match(out, /^ *function add\(town: Town, x: number, dice: number\): Loose \{$/m);
    assert.doesNotMatch(left, /\badd\b/);
  });
  test("each other name keeps its line, and what the section had for itself stays in the class", () => {
    assert.match(left, /free\(x: number, dice = 0\): Loose \{\s+return free\(this, x, dice\);/);
    assert.match(left, /remove\(car: Loose\) \{\s+return remove\(this, car\);/);
    assert.match(left, /if \(car\.x > 3\) this\.remove\(car\);/);
    assert.match(left, /^ {2}readonly worn = new Map/m);
    assert.match(left, /^import \{ free, remove \} from "\.\/town\/cars";$/m);
  });
  test("the proof agrees, and names what became visible", () => {
    const says = verify(was, left, out, plan);
    assert.match(says, /^The same: 3 members of Town .* 3 stayed, and 2 hand/);
    assert.match(says, /Visible now: worn\.$/);
  });

  const mistakes = [
    ["a function behind a method", "town.remove(car)", "remove(town, car)", /Moved again/],
    ["another town", "add(town,", "add(car,", /free is not the same/],
    ["a function that takes a player", "add(town: Town", "add(me: Town", /add does not begin/],
    ["somebody else in it", "town.crush(car)", "me.crush(car)", /remove is not the same/],
  ];
  for (const [what, from, to, says] of mistakes) {
    test(`the proof names ${what}`, () => {
      const wrong = out.replace(from, to);
      assert.notEqual(wrong, out, "the mistake is made");
      assert.throws(() => verify(was, left, wrong, plan), says);
    });
  }
  test("nothing else may be called town in there", () => {
    const local = was.replace("const car = this.add", "const town = 1;\n    const car = this.add");
    assert.throws(() => moved(local, plan), /free has a town of its own/);
    const brought = was.replace("{ round }", "{ round, town }");
    assert.throws(() => moved(brought, plan), /There is a town already/);
    const made = was.replace("const MOST = 9;", "const MOST = 9;\nconst town = 1;");
    assert.throws(() => moved(made, plan), /There is a town already/);
    const called = { ...plan, named: { add: "town" } };
    assert.throws(() => moved(was, called), /There is a town already/);
  });
  test("everything but what is hidden goes through the town", () => {
    assert.deepEqual(plan.through, ["free", "remove"]);
    assert.deepEqual(plan.stays, { free: "", remove: "" });
    const apart = section({ ...cars, takes: { remove: ["car"] } });
    assert.deepEqual(apart.stays, { free: "", remove: { takes: ["car"] } });
  });
  test("the proof names what was hidden and is not any more", () => {
    const says = (from, text) => {
      const by = section({ ...cars, ...from });
      const { left, out } = moved(text, by);
      return verify(text, left, out, by);
    };
    // With a line in the class anybody can call it.
    assert.match(says({ hidden: [] }, was), /hand something on\. Visible now: add, worn\.$/);
    // Without one, but the class that is left calls it.
    const used = was.replace("if (car.x > 3) this.remove(car);", "this.add(car.x, 1);");
    const { left, out } = moved(used, plan);
    assert.match(out, /export function add\(town: Town/);
    assert.match(verify(used, left, out, plan), /Visible now: worn\. For the class to use: add\.$/);
    // What was not hidden is not named.
    const open = was.replaceAll("private ", "");
    assert.match(says({}, open), /hand something on\.$/);
  });
  test("a plan that hides what a test listens to, or what does not move, is none", () => {
    const tries = (more) => () => section({ ...cars, ...more });
    const test = readFileSync(
      join(import.meta.dirname, "../../games/crime-or-die/src/play/townstep.test.ts"),
      "utf8",
    );
    const heard = ["waves", "rampsNear", "roll", "slide"];
    for (const name of [...heard, "burn", "empties", "blaze", "dirty", "tell"]) {
      const says = new RegExp(`${name} has to keep its line`);
      assert.throws(tries({ names: [name], hidden: [name] }), says);
      assert.ok(test.includes(`"${name}"`), `the test still listens to ${name}`);
    }
    const [, more] = /for \(const name of \[(.*)\]\) hears\(name, name\);/.exec(test);
    const all = [...test.matchAll(/hears\("(\w+)"/g), ...more.matchAll(/"(\w+)"/g)];
    assert.equal(new Set(all.map(([, name]) => name)).size, 9, "and to nobody else");
    assert.throws(tries({ hidden: ["gone"] }), /gone does not move/);
    assert.throws(tries({ takes: { gone: ["one"] } }), /gone does not move/);
  });
});
