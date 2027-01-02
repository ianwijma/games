/** The coasts of a city while the rest of it is still made: each lies where the big map draws it once all of it is there. */
import { expect, test } from "vitest";
import { generate, makeCity } from "../map/generate";
import { withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import { PLAIN } from "../play/testspot";
import { BigMap } from "./bigmap";
import { type Coasts, drawCoasts } from "./coastmap";
import type { Squares } from "./squares";

const SETTINGS = { ...defaults(), ...PLAIN, "island-count": 2, "hub-size": 2.5, seed: "h" };

/** Every point of a line on this pen, in pixels. */
function pointsOf(draws: (c: CanvasRenderingContext2D) => void): number[] {
  const out: number[] = [];
  let [k, left, top] = [1, 0, 0];
  const at = (x: number, y: number) => void out.push(x * k + left, y * k + top);
  const pen = {
    setTransform: (a: number, _b: number, _c: number, _d: number, e: number, f: number) => {
      [k, left, top] = [a, e, f];
    },
    ...{ fillRect() {}, beginPath() {}, fill() {}, stroke() {}, moveTo: at, lineTo: at },
  };
  draws(pen as unknown as CanvasRenderingContext2D);
  return out;
}

test.each([
  ["wide", [800, 300]],
  ["high", [300, 800]],
] as const)("on a %s map, with its bridges", (_, size) => {
  const [first] = generate(SETTINGS);
  const coasts = first as Coasts;
  expect(coasts.bridges.length).toBeGreaterThan(0);
  const got = pointsOf((c) => drawCoasts(c, size, coasts));

  const big = new BigMap(withQuays(makeCity(SETTINGS)), {
    paint: () => false,
  } as unknown as Squares);
  const { x0, y0, x1, y1 } = big.bounds;
  Object.assign(big.camera, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, height: Infinity });
  // It learns its size from a picture. Nothing but the squares is drawn in this one.
  Object.assign(big, { labels: [], size });
  big.stay();
  const lines = coasts.coasts.flatMap(({ shore, city }) => [shore, city]);
  const spots = lines.flatMap((line) =>
    Array.from({ length: line.length / 2 }, (_, i) =>
      big.toScreen(line[i * 2] as number, line[i * 2 + 1] as number),
    ),
  );
  const wanted = spots.flat();
  expect(got.length).toBeGreaterThan(wanted.length);
  const off = wanted.map((v, i) => Math.abs(v - (got[i] as number)));
  expect(Math.max(...off)).toBeLessThan(0.01);
  // All of it is on the map.
  expect(Math.min(...got)).toBeGreaterThan(0);
});
