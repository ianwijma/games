/**
 * The two lists of marks on the maps: every entry has a line in each list that it belongs in. What the maps do with them is in
 * `designer/marks.test.tsx`.
 */
import { expect, test } from "vitest";
import { BIG, SMALL } from "./mapmarks";
import type { MarkPart } from "./markpart";

/** Every entry that somebody wrote, also one that is in no list. */
const files: Readonly<Record<string, Record<string, MarkPart>>> = import.meta.glob(
  ["./mapmarks/*.ts", "../features/*/marks.ts"],
  { eager: true },
) as never;
const WRITTEN = Object.values(files).flatMap((all) => Object.values(all));
const ALL = [...new Set<MarkPart>([...SMALL, ...BIG, ...WRITTEN])];
const names = (parts: readonly MarkPart[]) => parts.map((m) => m.id).sort();

test("every entry that somebody wrote has a place on a map", () => {
  expect(names(WRITTEN)).toEqual(names([...new Set<MarkPart>([...SMALL, ...BIG])]));
});
test("what has a place on a map stands in the list of that map, and once", () => {
  expect(names(SMALL)).toEqual(names(ALL.filter((m) => m.small)));
  expect(names(BIG)).toEqual(names(ALL.filter((m) => m.big)));
});
test("no two have the same name", () => {
  expect(new Set(names(ALL)).size).toBe(ALL.length);
});
