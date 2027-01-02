/** The dots of a piece as text, and back. */
import { expect, test } from "vitest";
import { Rng } from "../../map/num";
import { DOTS } from "../../play/paths";
import { packDots, readDots } from "./dots";

const every = (n: number) => Array.from({ length: Math.ceil(DOTS / n) }, (_, k) => k * n);
const dice = new Rng(5, 1);
const KINDS: Record<string, number[]> = {
  nothing: [],
  "the first one": [0],
  "the last one": [DOTS - 1],
  "all of it": every(1),
  "every other one": every(2),
  "every third one": every(3),
  "a wide gap": [3, 4, 5, 3000, 3001],
  "without any order": every(1).filter(() => dice.next() < 0.4),
};

test.each(Object.entries(KINDS))("%s", (_, dots) => {
  const text = packDots(dots);
  expect(readDots(text)).toEqual(dots);
  expect(text.length).toBeLessThanOrEqual(684);
});

test("in which order they were cut makes no difference", () => {
  expect(packDots([70, 3, 4, 69])).toBe(packDots([3, 4, 69, 70]));
});

test("a damaged text is refused", () => {
  // More than there are in a piece, a number that stops halfway, and what is no text of bytes at all.
  const long = btoa(String.fromCharCode(0, 255, 127));
  for (const text of [long, btoa(String.fromCharCode(3)), btoa(String.fromCharCode(200)), "?"]) {
    expect(() => readDots(text), text).toThrow();
  }
});
