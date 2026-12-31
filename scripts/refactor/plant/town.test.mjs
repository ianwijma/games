// Run with `node --test scripts/refactor/plant/town.test.mjs`. In `npm run check` for as long as the cuts lean on it.
//
// Real runs of Vitest, on the tiny files in `planted/`.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { planted } from "../plant.mjs";
import { townSees } from "./town.mjs";
import { NONE, readTurns, turnsOf } from "./turns.mjs";

const root = join(import.meta.dirname, "../planted");
/** What the tests of a tiny file see of all its mistakes. `at`: the number of one. */
function asks(file, names, tests, more = {}) {
  const { all } = planted(readFileSync(join(root, "src", file), "utf8"), names);
  const at = (was, what) => {
    const k = all.findIndex((m) => m.was === was && m.what === what);
    assert.notEqual(k, -1, `${was} -> ${what}`);
    return k;
  };
  const mistakes = [...all.keys()];
  return { at, ...townSees({ file, names, tests, mistakes, root, ...more }) };
}

test("a test is green without a mistake first, last and in between", () => {
  assert.deepEqual(turnsOf([]), [NONE]);
  assert.deepEqual(turnsOf([7]), [NONE, 7, NONE]);
  assert.deepEqual(turnsOf([1, 2, 3], 2), [NONE, 1, 2, NONE, 3, NONE]);
  assert.deepEqual(turnsOf([1, 2], 2), [NONE, 1, 2, NONE]);
});
test("a red turn is a mistake that is seen, until one without a mistake is red", () => {
  const turns = [NONE, 1, 2, NONE, 3, 4, NONE, 5, NONE];
  const read = (red, many = turns.length) =>
    readTurns(turns, Array.from({ length: many }, (_, n) => red.includes(n)));
  assert.deepEqual(read([]), { kills: [], again: [] });
  assert.deepEqual(read([1, 5]), { kills: [1, 4], again: [] });
  assert.deepEqual(read([1, 4, 5, 6]), { kills: [1], again: [3, 4, 5] });
  // Red from the start: another test left something behind.
  assert.deepEqual(read([0, 1]), { kills: [], again: [1, 2, 3, 4, 5] });
  // It stopped halfway, so nobody knows whether all was well.
  assert.deepEqual(read([1, 4], 5), { kills: [1], again: [3, 4, 5] });
});
test("every mistake is asked at once, by the tests where it matters", () => {
  const { at, seen, alone, many } = asks("tiny.ts", ["MOST", "most", "least"], ["src/tiny.test.ts"]);
  assert.equal(many, 2);
  assert.equal(seen.get(at("n > MOST", "false")), "src/tiny.test.ts > it stops at three");
  assert.equal(seen.has(at("n < 0 ? 0 : n", "(n)")), false, "nobody looks at what it says");
  // A constant is there before any test begins.
  assert.equal(seen.has(at("3", "(3 * 1.3)")), false);
  assert.deepEqual(alone, [at("3", "(3 * 1.3)")]);
});
test("what a mistake leaves behind does not count, and one that goes on for ever does", () => {
  const { at, seen, alone } = asks("keeps.ts", ["keeps", "counts", "ends"], ["src/keeps.test.ts"], {
    minutes: 0.15,
  });
  const forgets = at("kept.length = 0;", "(gone)");
  // It cannot tell which of these it was.
  assert.ok(alone.includes(forgets) && !seen.has(forgets));
  assert.match(seen.get(at("k += 1;", "(gone)")), /does not end/);
  // The tests after that one still play.
  assert.equal(
    seen.get(at("n === LAST", "(n !== LAST)")),
    "src/keeps.test.ts > it knows the last one",
  );
});
test("it stops when the tests say nothing", () => {
  const names = ["MOST"];
  assert.throws(() => asks("tiny.ts", names, ["src/red.test.ts"]), /red without a mistake/);
  assert.throws(() => asks("tiny.ts", names, ["src/none.test.ts"]), /There is no/);
});
