import { expect, test } from "vitest";
import times from "../test-times.json";
import { splitByTime, timeOf } from "./split";

const files = import.meta.glob(["../src/**/*.test.{ts,tsx}", "../cli/**/*.test.ts"], {});
const all = Object.keys(files).map((f) => (f.startsWith("./") ? `cli/${f.slice(2)}` : f.slice(3)));

test("every test file runs on one machine, and on only one", () => {
  expect(all.length).toBeGreaterThan(200);
  for (const count of [1, 2, 3, 5]) {
    const parts = splitByTime(all, times, count);
    expect(parts).toHaveLength(count);
    expect(parts.flat().sort()).toEqual([...all].sort());
  }
});

test("every machine works out the same, in whatever order it finds the files", () => {
  const other = [...all].reverse();
  expect(splitByTime(other, times, 3)).toEqual(splitByTime(all, times, 3));
});

test("the machines are ready at about the same moment", () => {
  const seconds = splitByTime(all, times, 3).map((part) =>
    part.reduce((sum, name) => sum + timeOf(name, times), 0),
  );
  expect(Math.max(...seconds) - Math.min(...seconds)).toBeLessThan(10);
});

test("a new file, that nobody timed yet, runs as well", () => {
  expect(splitByTime(["src/new.test.ts", "src/map/map.test.ts"], times, 2).flat()).toContain(
    "src/new.test.ts",
  );
});
