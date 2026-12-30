// Run with `npm run check` (or `node --test scripts/test-times.test.mjs`).
import assert from "node:assert/strict";
import { test } from "node:test";
import { listOf, middle, timesIn } from "./test-times.mjs";

test("reads the seconds of every file from the line that the tests print", () => {
  const log = [
    "2026-12-30T04:04:11.123Z  ✓ src/map/map.test.ts (80 tests) 159736ms",
    '2026-12-30T04:04:14.123Z Seconds per file: {"src/map/map.test.ts":161.2,"cli/split.test.ts":0}\r',
    "2026-12-30T04:04:14.123Z  Test Files  2 passed (2)",
  ].join("\n");
  assert.deepEqual(timesIn(log), { "src/map/map.test.ts": 161.2, "cli/split.test.ts": 0 });
  assert.equal(timesIn("2026-12-30T04:04:14.123Z  Test Files  2 passed (2)"), null);
});

test("reads an older log, without that line, from what Vitest prints", () => {
  const ESC = String.fromCharCode(27);
  const log = [
    `2026-12-30T04:04:12.123Z  ${ESC}[32m✓${ESC}[39m ${ESC}[30m together ${ESC}[39m src/room/room.test.ts (24 tests | 1 skipped) 90400ms`,
    "2026-12-30T04:04:12.123Z    ✓ behind every bridge the road goes straight on into the city 8689ms",
    "2026-12-30T04:04:13.123Z  ✓ src/designer/flick.test.ts (3 tests) 5ms",
  ].join("\n");
  assert.deepEqual(timesIn(log), {
    "src/room/room.test.ts": 90.4,
    "src/designer/flick.test.ts": 0.005,
  });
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
