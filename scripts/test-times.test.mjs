// Run with `npm run check` (or `node --test scripts/test-times.test.mjs`).
import assert from "node:assert/strict";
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

const job = (part, conclusion = "success", started_at = "1") => ({
  name: `crime-or-die / crime-or-die (${part})`,
  status: conclusion ? "completed" : "in_progress",
  conclusion,
  started_at,
});

test("takes a run only when every machine was green, and none is still busy", () => {
  const three = [job(1), job(2), job(3)];
  assert.equal(greenJobs([...three, { name: "what to run", conclusion: "success" }]).length, 3);
  assert.equal(greenJobs([job(1), job(2)]).length, 0);
  assert.equal(greenJobs([job(1), job(2), job(3, "failure")]).length, 0);
  assert.equal(greenJobs([...three, job(1, null, "2")]).length, 0);
});

test("takes a machine of a second attempt only when it really ran again", () => {
  const first = [job(1), job(2), job(3, "failure")];
  const second = [job(1), job(2), job(3, "success", "2")];
  assert.equal(greenJobs([...first, ...second]).length, 3);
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
