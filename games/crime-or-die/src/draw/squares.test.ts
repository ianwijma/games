/** Which squares of the flat map are made, and which stay. What is on them is in the pictures, and what lies over them in `maps.test.ts`. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { City } from "../map/types";
import { Squares } from "./squares";

/** Open sea: how many squares there are does not depend on what is on them. */
const SEA = { islands: [], bridges: [], widths: [] } as unknown as City;
let made = 0;
const pen = {
  ...{ fillRect() {}, setTransform() {}, drawImage() {} },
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

interface View {
  size: readonly [number, number];
  /** Metres from the top of it to the bottom. */
  high: number;
  x?: number;
}
/** One picture of it, and whether there is more to come. */
function paints(squares: Squares, { size, high, x = 0 }: View): boolean {
  const k = size[1] / high;
  const before = made;
  const more = squares.paint(pen, size, x - size[0] / k / 2, -high / 2, k);
  // A phone never waits for more than one.
  expect(made - before).toBeLessThanOrEqual(1);
  return more;
}
/** Draws until there is no more to come. What lies under it, `also`, is drawn in every picture too. */
function draws(squares: Squares, view: View, also?: View): number {
  for (let pictures = 1; pictures < 1200; pictures++) {
    if (also) paints(squares, also);
    if (!paints(squares, view)) return pictures;
  }
  throw new Error("It is never done");
}

const PHONE = [1170, 1500] as const;
const WIDE_PHONE = [1832, 1060] as const;
const SCREEN = [2560, 1300] as const;
/** From one street up to more than all of the biggest city. */
const HEIGHTS = [300, 900, 2600, 7000, 18_000, 34_000, 40_000, 47_000, 54_000, 90_000];

test.each([
  ["a phone", PHONE],
  ["a phone on its side", WIDE_PHONE],
  ["a screen", SCREEN],
  ["a big screen", [3840, 2160] as const],
])("%s: at some moment all of it is there, and then nothing is made again", (_, size) => {
  for (const high of HEIGHTS) {
    const squares = new Squares(SEA);
    draws(squares, { size, high });
    const all = made;
    for (let k = 0; k < 40; k++) expect(paints(squares, { size, high })).toBe(false);
    expect(made, `${high} m`).toBe(all);
  }
});

test("the small map uses the same squares, and throws none of the big one away", () => {
  const small: View = { size: [264, 168], high: 200 };
  for (const high of HEIGHTS) {
    const squares = new Squares(SEA);
    draws(squares, { size: WIDE_PHONE, high }, small);
    // They drive on, so the small map needs new ones. The big one stays whole meanwhile.
    for (let n = 1; n < 400; n++) {
      paints(squares, { ...small, x: n * 4 });
      expect(paints(squares, { size: WIDE_PHONE, high }), `${high} m`).toBe(false);
    }
  }
});

test("what nobody looks at any more goes again", () => {
  const squares = new Squares(SEA);
  const { kept } = squares as unknown as { kept: Map<string, unknown> };
  draws(squares, { size: [3840, 2160], high: 2160 });
  const many = kept.size;
  expect(many).toBeGreaterThan(64);
  for (let n = 1; n < 12; n++) draws(squares, { size: [264, 168], high: 200, x: n * 9000 });
  expect(kept.size).toBe(64);
});
