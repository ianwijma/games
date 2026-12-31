/** The lists of what is on the screen of a room: their order, and that nobody forgot a line. What each of them shows: `board.test.tsx`. */
import { expect, test } from "vitest";
import { HUD } from "../designer/hudparts";
import { BESIDE, NEWS, OVER } from "./boardparts";
import { LINES } from "./lines";

type Part = { id: string };
const names = (parts: readonly Part[]) => parts.map((p) => p.id);
/** What a part of the screen has: something to show, or words about something that happened. */
const KINDS = ["Show", "Line", "says"];
/** Every part that somebody wrote in these files, with the name of its file. */
const writtenIn = (files: Readonly<Record<string, object>>) =>
  Object.entries(files).flatMap(([file, all]) =>
    Object.values(all)
      .filter((one) => typeof one === "object" && one !== null && KINDS.some((k) => k in one))
      .map((one: Part) => ({ file, one })),
  );

test("the order on the page", () => {
  expect(names(BESIDE)).toEqual(["lines", "message", "job call", "night line"]);
  // What only says something is nowhere on the page, so its place says nothing.
  expect(names(NEWS.filter((p) => p.Show))).toEqual(["notices", "friendly fire"]);
  expect(names(OVER)).toEqual(["saves", "report", "job talk", "morning"]);
  expect(names(LINES)).toEqual(["job", "boat race", "hit list"]);
});
test("every part of the board that somebody wrote is in one of the three lists, once", () => {
  const lists: readonly Part[] = [...BESIDE, ...NEWS, ...OVER];
  const files = import.meta.glob(["./boardparts/*.{ts,tsx}"], { eager: true });
  const written = writtenIn(files as never);
  expect(written.length).toBeGreaterThan(0);
  for (const { file, one } of written) {
    expect(lists.filter((p) => p === one).length, `${one.id} of ${file}, in the lists`).toBe(1);
  }
});
test("every part of the screen that a feature brings is in a list, also its second one", () => {
  const lists: readonly Part[] = [...HUD, ...LINES, ...BESIDE, ...NEWS, ...OVER];
  const written = writtenIn(import.meta.glob(["../features/*/hud.tsx"], { eager: true }) as never);
  expect(written.length).toBeGreaterThan(0);
  for (const { file, one } of written) {
    expect(lists.filter((p) => p === one).length, `${one.id} of ${file}, in the lists`).toBe(1);
  }
});
test("only what lies over the game can cover it", () => {
  expect([...BESIDE, ...NEWS].filter((p) => p.covers)).toEqual([]);
});
