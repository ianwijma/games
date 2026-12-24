/** What counts as news on the phone. */
import { expect, test } from "vitest";
import { unreadIn } from "./news";

const line = (id: string, from: string, at: number) => ({ id, from, at, name: from, text: "hi" });
const ALL = [
  line("1", "bea", 10),
  line("2", "ann", 20),
  line("3", "bea", 30),
  line("4", "cal", 40),
];

test("messages of others after the last one you saw", () => {
  expect(unreadIn(ALL, null, "ann", 0)).toBe(3);
  expect(unreadIn(ALL, "1", "ann", 0)).toBe(2);
  expect(unreadIn(ALL, "4", "ann", 0)).toBe(0);
  expect(unreadIn([], null, "ann", 0)).toBe(0);
});

test("what was said before you came in is no news, and neither is what you say yourself", () => {
  expect(unreadIn(ALL, null, "ann", 25)).toBe(2);
  expect(unreadIn(ALL, "3", "cal", 0)).toBe(0);
});

test("the last one you saw is so long ago that this device forgot it: all of it is newer", () => {
  expect(unreadIn(ALL, "gone", "ann", 0)).toBe(3);
});
