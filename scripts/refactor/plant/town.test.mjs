// Run with `node --test scripts/refactor/plant/town.test.mjs`. In `npm run check` for as long as the cuts lean on it.
//
// Real runs of Vitest, on the tiny files in `planted/`.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { planted } from "../plant.mjs";
import { takesTooLong, townSees } from "./town.mjs";
import { NONE, readTurns, turnsOf } from "./turns.mjs";

const root = join(import.meta.dirname, "../planted");
/** What the tests of a tiny file see of all its mistakes. `at`: the number of one. */
async function asks(file, names, tests, more = {}) {
  const { all } = planted(readFileSync(join(root, "src", file), "utf8"), names);
  const at = (was, what) => {
    const k = all.findIndex((m) => m.was === was && m.what === what);
    assert.notEqual(k, -1, `${was} -> ${what}`);
    return k;
  };
  const mistakes = [...all.keys()];
  return { at, ...(await townSees({ file, names, tests, mistakes, root, ...more })) };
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
    readTurns(
      turns,
      Array.from({ length: many }, (_, n) => red.includes(n)),
    );
  assert.deepEqual(read([]), { kills: [], again: [] });
  assert.deepEqual(read([1, 5]), { kills: [1, 4], again: [] });
  assert.deepEqual(read([1, 4, 5, 6]), { kills: [1], again: [3, 4, 5] });
  // Red from the start: another test left something behind.
  assert.deepEqual(read([0, 1]), { kills: [], again: [1, 2, 3, 4, 5] });
  // It stopped halfway, so nobody knows whether all was well.
  assert.deepEqual(read([1, 4], 5), { kills: [1], again: [3, 4, 5] });
});
test("a turn is stuck when it takes too long, and not when it just ended", () => {
  const ago = (seconds) => () => ({ mtimeMs: Date.now() - seconds * 1000 });
  assert.equal(takesTooLong("now", 4, ago(5)), true);
  assert.equal(takesTooLong("now", 4, ago(3)), false);
  // The file can go at any moment, so there is no second look at it that could find nothing.
  let looks = 0;
  const gone = () => {
    looks++;
    return undefined;
  };
  assert.deepEqual([takesTooLong("now", 4, gone), looks], [false, 1]);
  assert.equal(takesTooLong(join(root, "there is no such file"), 4), false);
});
test("every mistake is asked at once, by the tests where it matters", async () => {
  const names = ["MOST", "most", "least"];
  const { at, seen, alone, many, broke } = await asks("tiny.ts", names, ["src/tiny.test.ts"]);
  assert.deepEqual([many, broke], [2, 0]);
  assert.equal(seen.get(at("n > MOST", "false")), "src/tiny.test.ts > it stops at three");
  assert.equal(seen.has(at("n < 0 ? 0 : n", "(n)")), false, "nobody looks at what it says");
  // A constant is there before any test begins.
  assert.equal(seen.has(at("3", "(3 * 1.3)")), false);
  assert.deepEqual(alone, [at("3", "(3 * 1.3)")]);
});
test("one that leaves something behind or breaks all has to be asked alone, and one that never ends is seen", async () => {
  const names = ["keeps", "counts", "breaks", "ends"];
  const tests = ["src/keeps.test.ts"];
  const { at, seen, alone, broke } = await asks("keeps.ts", names, tests, { seconds: 4 });
  // Everything after it is red as well, so it cannot tell which of them it was.
  const forgets = at("kept.length = 0;", "(gone)");
  const breaks = at("n > LAST", "true");
  for (const k of [forgets, breaks]) assert.ok(alone.includes(k) && !seen.has(k));
  assert.equal(broke, 1);
  assert.match(seen.get(at("k += 1;", "(gone)")), /does not end/);
  // The tests after those still play.
  assert.equal(
    seen.get(at("n === LAST", "(n !== LAST)")),
    "src/keeps.test.ts > it knows the last one",
  );
});
test("one that is only red because of the mistake before it is not seen", async () => {
  const tests = ["src/sticks.test.ts"];
  const said = [];
  const names = ["runs", "waits", "asks", "keeps"];
  const tells = (line) => said.push(line);
  const { at, seen, alone, met } = await asks("sticks.ts", names, tests, { tells });
  // `(n <= MOST)` makes the next call wrong, and nobody can see that this line does nothing.
  const [before, blamed] = [at("n > MOST", "(n <= MOST)"), at("void (n * 2);", "(gone)")];
  assert.ok(met.get(before) === 1 && met.get(blamed) === 1);
  assert.ok(!seen.has(blamed) && alone.includes(blamed));
  assert.ok(seen.has(at("return was ? 0 : n;", "(gives nothing back)")));
  // What is put on something for all tests stays there between the turns, and what one test puts there does not.
  assert.ok(seen.has(at("n + 1", "(n - 1)")) && !alone.includes(at("n + 1", "(n - 1)")));
  // One that counts is not red because the planter asks something too.
  assert.ok(seen.has(at("who.score + 1", "(who.score - 1)")));
  assert.match(said.join("\n"), /count what is asked.* once at most, .* > it asks only once$/);
  // The second time it knows the answer already, so it does not come there. Still it matters.
  assert.equal(met.get(at("who.score * 4", "(who.score / 4)")), 1);
});
test("nor when the mistake before it is red itself: the second time each has a turn without one before it", async () => {
  const { at, seen, alone } = await asks("sticks.ts", ["jumps"], ["src/sticks.test.ts"]);
  const blamed = at("void (n * 3);", "(gone)");
  assert.ok(!seen.has(blamed) && alone.includes(blamed));
  // It leaves something behind, so nobody trusts what was red with it. In a process of its own it is seen.
  assert.ok(alone.includes(at("n > MOST", "(n <= MOST)")));
});
test("it stops when the tests say nothing", async () => {
  const names = ["MOST"];
  await assert.rejects(asks("tiny.ts", names, ["src/red.test.ts"]), /red without a mistake/);
  await assert.rejects(asks("tiny.ts", names, ["src/none.test.ts"]), /There is no/);
});
