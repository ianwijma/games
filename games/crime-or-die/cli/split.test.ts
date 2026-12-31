import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import times from "../test-times.json";
import {
  chosenOf,
  machinesIn,
  secondsOf,
  splitByTime,
  TEST_FILE,
  timeOf,
  warningsOf,
} from "./split";

const workflow = readFileSync(
  new URL("../../../.github/workflows/crime-or-die.yml", import.meta.url),
  "utf8",
);
const machines = machinesIn(workflow);

// In every folder of the game, as Vitest looks for them. Vite leaves `node_modules` out by itself.
const files = import.meta.glob(["../**/*.{test,spec}.*"], {});
const all = Object.keys(files)
  .filter((f) => TEST_FILE.test(f))
  .map((f) => (f.startsWith("./") ? `cli/${f.slice(2)}` : f.slice(3)));

test("every test file runs on one machine, and on only one", () => {
  expect(all.length).toBeGreaterThan(200);
  expect(all).toContain("src/scenes/pictures/pictures.test.mjs");
  for (const count of [1, 2, 3, machines, machines + 1]) {
    const parts = splitByTime(all, times, count);
    expect(parts).toHaveLength(count);
    expect(parts.flat().sort()).toEqual([...all].sort());
  }
});

test("the workflow says how many machines there are, and gives each of them its part of that", () => {
  const line = (list: string) => `        part: \${{ fromJSON(a.b || '${list}') }}\n`;
  expect(machinesIn(`      matrix:\n${line("[1, 2, 3, 4, 5]")}`)).toBe(5);
  for (const wrong of ["", line("[]"), line("[1, 3]"), line("[0, 1]"), "        part: [1, 2]\n"])
    expect(() => machinesIn(wrong)).toThrow("part: … || '[1, 2, …]'");
  expect(workflow).toContain("--shard=${{ matrix.part }}/${{ strategy.job-total }}\n");
});

test("runs all files, or only those that were chosen for a pull request", () => {
  expect(workflow).toContain("TESTS_TO_RUN: ${{ needs.what.outputs.files }}\n");
  expect(chosenOf(["a", "b"], undefined)).toEqual(["a", "b"]);
  expect(chosenOf(["a", "b"], "")).toEqual(["a", "b"]);
  expect(chosenOf(["a", "b"], '["b"]')).toEqual(["b"]);
  expect(() => chosenOf(["a", "b"], '["b", "c"]')).toThrow("run c,");
  expect(() => chosenOf(["a", "b"], "[]")).toThrow("run nothing");
});

test("every machine works out the same, in whatever order it finds the files", () => {
  const other = [...all].reverse();
  expect(splitByTime(other, times, machines)).toEqual(splitByTime(all, times, machines));
});

test("the machines are ready at about the same moment", () => {
  const seconds = splitByTime(all, times, machines).map((part) =>
    part.reduce((sum, name) => sum + timeOf(name, times), 0),
  );
  expect(Math.max(...seconds) - Math.min(...seconds)).toBeLessThan(10);
});

test("a machine is never ready before its slowest file", () => {
  expect(secondsOf(["a", "b"], { a: 90, b: 30 })).toBe(90);
  expect(secondsOf(["a", "b", "c"], { a: 90, b: 90, c: 90 })).toBe(90);
  expect(secondsOf(["a", "b", "c", "d"], { a: 60, b: 60, c: 60, d: 60 })).toBe(80);
});

test("says nothing about a list that is right", () => {
  expect(warningsOf(["a", "b", "c"], { a: 60, b: 60, c: 0 }, 2)).toEqual([]);
});

test("names the files that are new, gone or slow, and says when the parts are uneven", () => {
  const found = warningsOf(["a", "new", "b"], { a: 200, b: 5, old: 9 }, 2);
  expect(found).toHaveLength(4);
  expect(found[0]).toMatch(/^Not in .*: new$/);
  expect(found[1]).toMatch(/no such file: old$/);
  expect(found[2]).toMatch(/a \(200 s\)$/);
  expect(found[3]).toMatch(/200, 5 s$/);
});

test("a new file, that nobody timed yet, runs as well", () => {
  expect(splitByTime(["src/new.test.ts", "src/map/map.test.ts"], times, 2).flat()).toContain(
    "src/new.test.ts",
  );
});
