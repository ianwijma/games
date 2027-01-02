/** Which squares of the flat map are made, and which stay. What is on them is in the pictures, and what lies over them in `maps.test.ts`. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { City } from "../map/types";
import { Squares } from "./squares";

/** Open sea: how many squares there are does not depend on what is on them. */
const SEA = { islands: [], bridges: [], widths: [] } as unknown as City;
let made = 0;
/** The squares that lay on the map in the last picture, each once. */
let laid = new Set<unknown>();
const pen = {
  ...{ fillRect() {}, setTransform() {} },
  drawImage: (square: unknown) => laid.add(square),
} as unknown as CanvasRenderingContext2D;
beforeEach(() => {
  made = 0;
  const createElement = () => {
    made++;
    return { getContext: () => pen };
  };
  vi.stubGlobal("document", { createElement });
});
afterEach(() => void vi.unstubAllGlobals());

/** Draws this view until there is no more to come, and says in how many pictures. */
function draws(squares: Squares, size: number, left: number): number {
  for (let pictures = 1; pictures < 500; pictures++) {
    laid = new Set();
    const before = made;
    const more = squares.paint(pen, [size, size], left, left, 1);
    // A phone never waits for more than one.
    expect(made - before).toBeLessThanOrEqual(1);
    if (!more) return pictures;
  }
  throw new Error("It is never done");
}

test.each([
  ["a phone", 700],
  ["a big screen, that takes more squares than are kept otherwise", 2600],
])("%s: at some moment all of it is there, and then nothing is made again", (_, size) => {
  const squares = new Squares(SEA);
  draws(squares, size, -size / 2);
  expect(laid.size).toBe((Math.ceil(size / 2 / 256) * 2) ** 2);
  const all = made;
  expect(draws(squares, size, -size / 2)).toBe(1);
  expect(made).toBe(all);
  // Somewhere else, and back again.
  draws(squares, size, 50_000);
  expect(draws(squares, size, 50_000)).toBe(1);
  draws(squares, size, -size / 2);
  expect(draws(squares, size, -size / 2)).toBe(1);
});
