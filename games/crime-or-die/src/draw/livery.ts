/** What tells the police and the FBI apart from everybody else, on whatever they drive or sail: their lights and their letters. */
import { FBI_YELLOW } from "./folk/parts";
import { type Colour, PATTERN, type Solids } from "./solids";

const FRAME: Colour = [48, 44, 58];

/** Lights on a roof that go round, `a` metres along it. Red and blue unless you say so. No `clock`: they are off. */
export function beacon(
  s: Solids,
  { clock }: { clock?: number | undefined },
  a: number,
  w: number,
  z: number,
  one: Colour = [255, 50, 60],
  two: Colour = [70, 110, 255],
) {
  s.box([a - 0.16, a + 0.16], [-w, w], [z, z + 0.1], FRAME);
  const on = clock === undefined ? -1 : Math.floor(clock * 5) % 2;
  s.box([a - 0.14, a + 0.14], [-w, -0.08], [z + 0.1, z + 0.24], one, on === 0 ? PATTERN.light : 0);
  s.box([a - 0.14, a + 0.14], [0.08, w], [z + 0.1, z + 0.24], two, on === 1 ? PATTERN.light : 0);
}

/** One line of a letter, in a square of one by one: from and to, from its left side and from its top down. */
type Stroke = readonly [x0: number, x1: number, y0: number, y1: number];
const FBI: readonly (readonly Stroke[])[] = [
  [
    [0, 0.24, 0, 1],
    [0, 0.92, 0, 0.2],
    [0, 0.76, 0.42, 0.6],
  ],
  [
    [0, 0.24, 0, 1],
    [0, 0.8, 0, 0.2],
    [0, 0.84, 0.4, 0.6],
    [0, 0.8, 0.8, 1],
    [0.7, 0.94, 0.1, 0.44],
    [0.7, 0.94, 0.56, 0.9],
  ],
  [[0.36, 0.62, 0, 1]],
];
/** Big yellow letters on a roof `z` high, round `a`, each `k` metres high. You read them when the car looks to the right. */
export function letters(s: Solids, a: number, z: number, k: number) {
  FBI.forEach((strokes, n) => {
    const from = a + (n - 1.5) * k * 0.98 + (n === 2 ? -k * 0.12 : 0);
    for (const [x0, x1, y0, y1] of strokes) {
      s.box(
        [from + x0 * k * 0.82, from + x1 * k * 0.82],
        [(y0 - 0.5) * k, (y1 - 0.5) * k],
        [z, z + 0.03],
        FBI_YELLOW,
      );
    }
  });
}
/** Whether it is painted like the FBI does. Those in a police station are not. */
export const isBlack = (c: readonly number[]): boolean => Math.max(...c) < 60;
