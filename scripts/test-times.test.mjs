// Run with `npm run check` (or `node --test scripts/test-times.test.mjs`).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { greenJobs, listOf, middle, timesIn } from "./test-times.mjs";

test("reads the seconds of every file from the line that the tests print", () => {
  const log = [
    "2026-12-30T04:04:11.123Z  ✓ src/map/map.test.ts (80 tests) 159736ms",
    '2026-12-30T04:04:14.123Z Seconds per file: {"src/map/map.test.ts":161.2,"cli/split.test.ts":0}\r',
    "2026-12-30T04:04:14.123Z  Test Files  2 passed (2)",
  ].join("\n");
  assert.deepEqual(timesIn(log), { "src/map/map.test.ts": 161.2, "cli/split.test.ts": 0 });
  assert.equal(timesIn("2026-12-30T04:04:14.123Z  Test Files  2 passed (2)"), null);
});

test("reads nothing from a machine that ran only some of the tests, for a pull request", () => {
  const config = readFileSync(
    new URL("../games/crime-or-die/vitest.config.ts", import.meta.url),
    "utf8",
  );
  assert.ok(config.includes('`Seconds per ${asked ? "chosen " : ""}file: ${'));
  assert.equal(timesIn('Seconds per chosen file: {"src/map/map.test.ts":161.2}'), null);
});

/** `started`: in which attempt it really ran. */
const job = (run_attempt, part, conclusion = "success", started = run_attempt) => ({
  name: `crime-or-die / crime-or-die (${part})`,
  run_attempt,
  conclusion,
  started_at: String(started),
});
const three = [job(1, 1), job(1, 2), job(1, 3)];

test("takes a run only when every machine was green, and none is still busy", () => {
  const other = { name: "what to run", run_attempt: 1, conclusion: "success" };
  assert.deepEqual(greenJobs([...three, other]), three);
  assert.deepEqual(greenJobs([job(1, 1), job(1, 3)]), []);
  assert.deepEqual(greenJobs([job(1, 1), job(1, 2), job(1, 3, "failure")]), []);
  assert.deepEqual(greenJobs([job(1, 1), job(1, 2), job(1, 3, null)]), []);
  assert.deepEqual(greenJobs([other]), []);
});

test("takes a run with as many machines as it had, also when CI uses more or fewer today", () => {
  const four = [...three, job(1, 4)];
  assert.deepEqual(greenJobs(four), four);
  for (const conclusion of ["failure", "cancelled", "skipped", null])
    assert.deepEqual(greenJobs([...three, job(1, 4, conclusion)]), []);
  assert.deepEqual(greenJobs([...four, job(2, 1), job(2, 2), job(2, 3)]), four);
});

test("takes only the newest attempt in which every machine was green", () => {
  const second = [job(2, 1), job(2, 2), job(2, 3)];
  assert.deepEqual(greenJobs([...three, ...second]), second);
  const red = [job(2, 1), job(2, 2), job(2, 3, "failure")];
  assert.deepEqual(greenJobs([...three, ...red]), three);
});

test("takes every machine once when only one of them ran again", () => {
  const first = [job(1, 1), job(1, 2), job(1, 3, "failure")];
  const second = [job(2, 1, "success", 1), job(2, 2, "success", 1), job(2, 3)];
  assert.deepEqual(greenJobs([...first, ...second]), second);
  assert.deepEqual(greenJobs([...three, ...second]), second);
});

test("takes the middle, so one slow machine changes little", () => {
  assert.equal(middle([10, 90, 12]), 12);
  assert.equal(middle([10, 90, 12, 14]), 13);
});

test("lists every file of today, in whole seconds and the slowest first", () => {
  const logs = [
    { "b.test.ts": 9.6, "a.test.ts": 0.2 },
    { "gone.test.ts": 50 },
    { "d.test.ts": 9.6 },
  ];
  const names = ["a.test.ts", "b.test.ts", "d.test.ts", "never-ran.test.ts"];
  assert.deepEqual(Object.entries(listOf(logs, names)), [
    ["b.test.ts", 10],
    ["d.test.ts", 10],
    ["a.test.ts", 0],
  ]);
});
