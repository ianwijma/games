/**
 * What the wind moves in the picture (row 482): where smoke drifts to, windsocks at the airports, and flags in the harbours and on
 * the big boats. The wind itself is that of the weather: see `sky/wind.ts`.
 */
import { vehicleOf } from "../drive/vehicles";
import { mooringsOf } from "../map/moorings";
import { type City, SPOT, SPOT_STRIDE } from "../map/types";
import type { Bounds } from "./gl";
import { type Colour, PATTERN, type Solids } from "./solids";

type Wind = readonly [x: number, y: number];
let blows: Wind = [1.6, 0.8];
/** The wind of this picture, without its gusts: smoke that hangs there already would jump. */
export const setBreeze = (wind: Wind) => {
  blows = wind;
};
/** Metres per second that smoke goes with it. Only this comment is new. */
export const smokeGoes = (): Wind => [blows[0] * 0.68, blows[1] * 0.68];

/** From this high up nobody sees a flag, and the most of them in one picture. */
const [SMALL, MOST] = [260, 40] as const;
interface Pole {
  x: number;
  y: number;
  /** How high it hangs, and which one of `CLOTHS` it is. A windsock: -1. */
  z: number;
  cloth: number;
  /** Of a boat, that somebody can take. */
  key?: string;
}
const CLOTHS: readonly (readonly [Colour, Colour])[] = [
  [
    [226, 64, 58],
    [240, 236, 228],
  ],
  [
    [52, 110, 196],
    [250, 206, 80],
  ],
  [
    [46, 150, 116],
    [240, 236, 228],
  ],
  [
    [240, 140, 46],
    [40, 50, 92],
  ],
];
/** Boats with a flag at their stern, and how high above the water. */
const FLIES: Readonly<Record<string, number>> = {
  ...{ "tax-haven": 6.4, "liquid-asset": 3.6, ferrywell: 5.4 },
};
/** Where a boat has it: metres from its middle, along it. */
const sternOf = (name: string) => -vehicleOf(name).long / 2 + 0.6;

const known = new WeakMap<City, Pole[]>();
function polesOf(city: City): Pole[] {
  const old = known.get(city);
  if (old) return old;
  const all: Pole[] = [];
  for (const { spots, spotKind, later } of city.islands) {
    for (let s = 0; s < spotKind.length; s++) {
      const kind = spotKind[s];
      const [x, y] = [spots[s * SPOT_STRIDE] as number, spots[s * SPOT_STRIDE + 1] as number];
      if (kind === SPOT.windsock) all.push({ x, y, z: 6.6, cloth: -1 });
      // Those of the harbours from `map/quays.ts`: with a lamp on top, and below that a flag.
      else if (kind === SPOT.mast && s >= (later?.spots ?? Infinity)) {
        all.push({ x, y, z: 15.4, cloth: s % CLOTHS.length });
      }
    }
  }
  mooringsOf(city).forEach(({ key, name, x, y, dx, dy }, n) => {
    const z = FLIES[name];
    if (z === undefined) return;
    const a = sternOf(name);
    all.push({ key, x: x + dx * a, y: y + dy * a, z, cloth: n % CLOTHS.length });
  });
  known.set(city, all);
  return all;
}

/** Cloth that hangs on a pole at one side: it waves in the wind, and hangs down when there is hardly any. */
function cloth(s: Solids, { x, y, z }: Pole, wind: Wind, now: number, of: readonly Colour[]) {
  const v = Math.hypot(wind[0], wind[1]);
  const [dx, dy] = v > 0.05 ? [wind[0] / v, wind[1] / v] : [1, 0];
  const o = s.at(x, y, dx, dy);
  const long = of.length === 1 ? 4.6 : 3.4;
  const tight = Math.min(1, v / 2.2);
  let [a, b, high] = [0, 0, z];
  const parts = 5;
  for (let k = 0; k < parts; k++) {
    const part = (k + 1) / parts;
    const step = long / parts;
    const a1 = a + step * (0.35 + 0.65 * tight);
    const b1 = Math.sin(now * (3 + v) - k * 1.1 + x) * 0.34 * part;
    const z1 = high - step * (1 - tight) * 0.9;
    // A sock gets narrower to its end, a flag does not.
    const thick = of.length === 1 ? 1.05 - part * 0.5 : 0.14;
    const deep = of.length === 1 ? thick : 1.9;
    const c = of.length === 1 ? (k % 2 ? PALE : (of[0] as Colour)) : (of[k < 2 ? 0 : 1] as Colour);
    o.beam([a, b, high], [a1, b1, z1], thick, c, PATTERN.plain, deep);
    [a, b, high] = [a1, b1, z1];
  }
}
const [SOCK, PALE, POLE]: [Colour, Colour, Colour] = [
  [232, 112, 46],
  [240, 236, 228],
  [186, 186, 198],
];

/** The pole of a flag on a boat. */
const staff = (s: Solids, { x, y, z }: Pick<Pole, "x" | "y" | "z">) =>
  s.at(x, y, 1, 0).beam([0, 0, z - 2.8], [0, 0, z + 1], 0.12, POLE);

/** Everything on a pole in the picture. `gone`: boats that somebody took. */
export function drawPoles(
  s: Solids,
  city: City,
  view: Bounds,
  height: number,
  now: number,
  gone: ReadonlySet<string> | null,
) {
  if (height > SMALL) return;
  let left: number = MOST;
  for (const p of polesOf(city)) {
    if (p.x < view.x0 - 8 || p.x > view.x1 + 8 || p.y < view.y0 - 8 || p.y > view.y1 + 8) continue;
    if (p.key !== undefined && gone?.has(p.key)) continue;
    if (left-- <= 0) return;
    if (p.key !== undefined) staff(s, p);
    cloth(s, p, blows, now, p.cloth < 0 ? [SOCK] : (CLOTHS[p.cloth] as readonly Colour[]));
  }
}
/** The flag of a boat that somebody sails: it feels the wind of its own way too. */
export function drawFlag(
  s: Solids,
  boat: { x: number; y: number; dir: number; vx: number; vy: number; id: number; name: string },
  now: number,
) {
  const z = FLIES[boat.name];
  if (z === undefined) return;
  const a = sternOf(boat.name);
  const [x, y] = [boat.x + Math.cos(boat.dir) * a, boat.y + Math.sin(boat.dir) * a];
  const wind: Wind = [blows[0] - boat.vx, blows[1] - boat.vy];
  staff(s, { x, y, z });
  cloth(s, { x, y, z, cloth: 0 }, wind, now, CLOTHS[boat.id % CLOTHS.length] ?? [SOCK]);
}
