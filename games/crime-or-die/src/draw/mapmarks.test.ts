/**
 * The two lists of marks on the maps: every entry has a line in each list that it belongs in. What the maps do with them is in
 * `designer/marks.test.tsx`.
 */
import { expect, test } from "vitest";
import { BIG, SMALL } from "./mapmarks";
import type { MarkPart } from "./markpart";

const ALL = [...new Set<MarkPart>([...SMALL, ...BIG])];
const names = (parts: readonly MarkPart[]) => parts.map((m) => m.id).sort();

test("what has a place on a map stands in the list of that map, and once", () => {
  expect(names(SMALL)).toEqual(names(ALL.filter((m) => m.small)));
  expect(names(BIG)).toEqual(names(ALL.filter((m) => m.big)));
});
test("no two have the same name", () => {
  expect(new Set(names(ALL)).size).toBe(ALL.length);
});
