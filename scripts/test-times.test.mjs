// Run with `npm run check` (or `node --test scripts/test-times.test.mjs`).
import assert from "node:assert/strict";
import { test } from "node:test";
import { tidy, timesIn } from "./test-times.mjs";

const ESC = String.fromCharCode(27);
const log = [
  "2026-12-30T04:04:11.123Z  ✓ src/map/map.test.ts (80 tests) 159736ms",
  `2026-12-30T04:04:12.123Z  ${ESC}[32m✓${ESC}[39m ${ESC}[30m together ${ESC}[39m src/room/room.test.ts (24 tests | 1 skipped) 90400ms`,
  "2026-12-30T04:04:12.123Z    ✓ behind every bridge the road goes straight on into the city 8689ms",
  "2026-12-30T04:04:13.123Z  ✓ src/designer/flick.test.ts (3 tests) 5ms",
  "2026-12-30T04:04:14.123Z  Test Files  3 passed (3)",
].join("\n");

test("reads the seconds of every file, with or without the name of a project before it", () => {
  assert.deepEqual(timesIn(log), {
    "src/map/map.test.ts": 159.736,
    "src/room/room.test.ts": 90.4,
    "src/designer/flick.test.ts": 0.005,
  });
});

test("keeps the slow ones, in whole seconds and the slowest first", () => {
  const times = { "b.test.ts": 9.6, "a.test.ts": 0.2, "c.test.ts": 160, "d.test.ts": 9.6 };
  assert.deepEqual(Object.entries(tidy(times)), [
    ["c.test.ts", 160],
    ["b.test.ts", 10],
    ["d.test.ts", 10],
  ]);
});
