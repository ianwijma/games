/** Which squares of a flat map are made, and which stay: `tiles.ts`. What is on them is in the pictures, and what lies over them in `maps.test.ts`. */
import { beforeEach, expect, test } from "vitest";
import { Tiles } from "./tiles";

let made = 0;
const pen = { drawImage() {} } as unknown as CanvasRenderingContext2D;
beforeEach(() => {
  made = 0;
});
const tiles = () =>
  new Tiles(() => {
    made++;
    return {} as HTMLCanvasElement;
  });

interface View {
  size: readonly [number, number];
  /** Metres from the top of it to the bottom. */
  high: number;
  x?: number;
}
/** One picture of it, and whether there is more to come. `isBusy`: something else made one in this picture already. */
function paints(squares: Tiles, { size, high, x = 0 }: View, isBusy = false): boolean {
  const k = size[1] / high;
  const before = made;
  const look = { left: x - size[0] / k / 2, top: -high / 2, wide: size[0], high: size[1], k };
  const { missing } = squares.paint(pen, look, isBusy);
  // A phone never waits for more than one.
  expect(made - before).toBeLessThanOrEqual(isBusy ? 0 : 1);
  return missing;
}
/** Draws until there is no more to come. What lies under it, `also`, is drawn in every picture too. */
function draws(squares: Tiles, view: View, also?: View): number {
  for (let pictures = 1; pictures < 1200; pictures++) {
    if (also) paints(squares, also);
    if (!paints(squares, view)) return pictures;
  }
  throw new Error("It is never done");
}

const PHONE = [1170, 1500] as const;
const WIDE_PHONE = [1832, 1060] as const;
const SCREEN = [2560, 1300] as const;
/** From one street up to more than all of the biggest city with a land beside it. */
const HEIGHTS = [300, 900, 2600, 7000, 18_000, 34_000, 40_000, 47_000, 54_000, 90_000];

test.each([
  ["a phone", PHONE],
  ["a phone on its side", WIDE_PHONE],
  ["a screen", SCREEN],
  ["a big screen", [3840, 2160] as const],
])("%s: at some moment all of it is there, and then nothing is made again", (_, size) => {
  for (const high of HEIGHTS) {
    const squares = tiles();
    draws(squares, { size, high });
    const all = made;
    for (let k = 0; k < 40; k++) expect(paints(squares, { size, high })).toBe(false);
    expect(made, `${high} m`).toBe(all);
  }
});

test("the small map uses the same squares, and throws none of the big one away", () => {
  const small: View = { size: [264, 168], high: 200 };
  for (const high of HEIGHTS) {
    const squares = tiles();
    draws(squares, { size: WIDE_PHONE, high }, small);
    // They drive on, so the small map needs new ones. The big one stays whole meanwhile.
    for (let n = 1; n < 400; n++) {
      paints(squares, { ...small, x: n * 4 });
      expect(paints(squares, { size: WIDE_PHONE, high }), `${high} m`).toBe(false);
    }
  }
});

test("nothing goes while another map makes its squares first, however long that takes", () => {
  const view: View = { size: SCREEN, high: 47_000 };
  const squares = tiles();
  draws(squares, view);
  const all = made;
  for (let n = 0; n < 200; n++) expect(paints(squares, view, true)).toBe(false);
  draws(squares, { ...view, x: 20_000 }, view);
  const both = made;
  expect(both).toBeGreaterThan(all);
  expect([paints(squares, view), made]).toEqual([false, both]);
});

test("what nobody looks at any more goes again", () => {
  const squares = tiles();
  const { kept } = squares as unknown as { kept: Map<string, unknown> };
  draws(squares, { size: [3840, 2160], high: 2160 });
  expect(kept.size).toBeGreaterThan(64);
  for (let n = 1; n < 12; n++) draws(squares, { size: [264, 168], high: 200, x: n * 9000 });
  expect(kept.size).toBe(64);
});
