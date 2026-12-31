// Run with `node --test scripts/refactor/part-out.test.mjs`. In `npm run check` for as long as the cuts lean on it, as
// `codemods.test.mjs`: the last cut takes both out again.
//
// A tiny player goes through the move and the proof. Then somebody makes a mistake in the result, and the proof has to name it.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { moved, verify } from "./part-out.mjs";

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
  });
});
