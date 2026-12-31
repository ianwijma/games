// Run with `node --test scripts/refactor/plant.test.mjs`. In `npm run check` for as long as the cuts lean on it: part G3 takes it out.
//
// The code with all mistakes in it has to do the same as before while none is on, and something else with one.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import ts from "typescript";
import { planted } from "./plant.mjs";

const WAS = `const MOST = 3;
class World {
  far = 2;
  private wild = false;
  walk(steps: number, runs?: boolean): number {
    if (steps < 1 || this.wild) return 0;
    this.far = 5;
    for (let k = 0; k < 2; k++) steps += 1;
    const pace = runs && steps > 1 ? MOST : -1;
    return Math.min(this.far, steps * pace);
  }
  rest() {
    return 7;
  }
}
export const all = { World, MOST };
`;
const names = ["MOST", "wild", "walk"];
const { code, all } = planted(WAS, names);
const { outputText } = ts.transpileModule(code, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
});
/** What the little game does with this mistake on. -1: with none. */
function plays(on) {
  globalThis.planted = { on, met: new Set() };
  const module = { exports: {} };
  new Function("exports", outputText)(module.exports);
  const says = [
    [4, true],
    [4, false],
    [0, true],
  ].map(([steps, runs]) => {
    const one = new module.exports.all.World();
    return [one.walk(steps, runs), one.far, one.rest()];
  });
  return { says: JSON.stringify(says), met: globalThis.planted.met };
}
const of = (was, what) => all.findIndex((m) => m.was === was && m.what === what);

beforeEach(() => {
  delete globalThis.planted;
});

test("without a mistake it is the same game", () => {
  assert.equal(plays(-1).says, "[[5,5,7],[-6,5,7],[0,2,7]]");
});
test("every line has its mistakes, and only of the names that were asked for", () => {
  const expected = [
    ["3", "(3 * 1.3)"],
    ["false", "true"],
    ["steps < 1 || this.wild", "true"],
    ["steps < 1 || this.wild", "false"],
    ["steps < 1", "false"],
    ["this.far = 5;", "(gone)"],
    ["steps += 1;", "(gone)"],
    ["runs", "true"],
    ["steps * pace", "(steps / pace)"],
    ["-1", "(1)"],
  ];
  for (const [was, what] of expected) assert.notEqual(of(was, what), -1, `${was} -> ${what}`);
  assert.deepEqual(
    all.filter((m) => m.atLoad).map((m) => m.was),
    ["3"],
    "only a constant at the top asks while the file loads",
  );
  assert.equal(of("7", "(7 * 1.3)"), -1, "rest was not asked for");
  assert.equal(of("2", "(2 * 1.3)"), -1, "the head of a loop stays as it is");
  assert.equal(of("||", "false"), -1, "a sign is not a side");
});
test("a mistake that is met makes another game, and one that is not met does not", () => {
  const { says, met } = plays(-1);
  for (const k of all.keys()) {
    const now = plays(k).says;
    if (!met.has(k)) assert.equal(now, says, `${all[k].was} -> ${all[k].what} was not met`);
  }
  for (const [was, what] of [
    ["steps < 1", "false"],
    ["this.far = 5;", "(gone)"],
    ["runs", "true"],
    ["3", "(3 * 1.3)"],
  ]) {
    assert.ok(met.has(of(was, what)), `${was} is met`);
  }
  assert.notEqual(plays(of("this.far = 5;", "(gone)")).says, says);
  assert.notEqual(plays(of("runs", "true")).says, says);
});
test("a name that is not there stops it", () => {
  assert.throws(() => planted(WAS, ["fly"]), /There is no fly/);
});
