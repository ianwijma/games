/**
 * Animals in wild land. A herd wanders round its block, and where it is follows from the clock alone, as
 * with the tractors: nobody keeps it up to date. Whoever comes close pushes them away, so nobody ever
 * hits one.
 */
import { diceOf } from "../map/code";
import { hash, Rng } from "../map/num";
import { extent, holds, type Poly, polyAt } from "../map/poly";
import { type City, type Island, PARK, PATH } from "../map/types";

export type AnimalName =
  | "horse"
  | "cow"
  | "sheep"
  | "deer"
  | "heron"
  | "zebra"
  | "giraffe"
  | "elephant"
  | "kangaroo"
  | "camel";
export interface Animal {
  what: AnimalName;
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** How fast it goes, and how far it came: for its legs. */
  v: number;
  steps: number;
  dice: number;
}
interface Herd {
  what: AnimalName;
  x: number;
  y: number;
  /** Metres it wanders from there, and seconds for one round. */
  r: number;
  round: number;
  seed: number;
  many: number;
  /** One behind the other, as camels do. */
  line: boolean;
}

/** Which ones live where, how many, and how often. */
const LIVES: Partial<Record<number, readonly [AnimalName, least: number, most: number][]>> = {
  [PARK.grassland]: [
    ["horse", 4, 8],
    ["cow", 6, 11],
    ["sheep", 9, 18],
  ],
  [PARK.woodland]: [["deer", 3, 6]],
  [PARK.wetland]: [["heron", 3, 6]],
  [PARK.savannah]: [
    ["zebra", 9, 18],
    ["elephant", 3, 6],
    ["giraffe", 2, 5],
  ],
  [PARK.bushland]: [["kangaroo", 4, 9]],
  [PARK.sandy]: [["camel", 5, 10]],
  [PARK.red]: [
    ["kangaroo", 4, 8],
    ["camel", 3, 6],
  ],
};
/** Metres between two of them. */
const APART: Record<AnimalName, number> = {
  horse: 4,
  cow: 4.6,
  sheep: 2.6,
  deer: 4,
  heron: 9,
  zebra: 3.8,
  giraffe: 8,
  elephant: 8.4,
  kangaroo: 5,
  camel: 4.4,
};
/** From how close they shy away, and how much of that they make good. */
const [SHY, AWAY] = [24, 0.8];
/** Square metres of block for every herd. */
const LAND = 130_000;

const known = new WeakMap<City, Herd[]>();
export function herdsOf(city: City): readonly Herd[] {
  let own = known.get(city);
  if (!own) {
    own = city.islands.flatMap((island, n) => findHerds(city, island, n));
    known.set(city, own);
  }
  return own;
}

function findHerds(city: City, island: Island, n: number): Herd[] {
  const out: Herd[] = [];
  const { lots, lotPark, lotPaths, paths } = island;
  for (let l = 0; l < lotPark.length; l++) {
    const lives = LIVES[lotPark[l] as number];
    if (!lives) continue;
    const land = polyAt(lots, l);
    const e = extent(land, 1, 0);
    const wet: Poly[] = [];
    for (let i = lotPaths[l * 2] as number; i < (lotPaths[l * 2 + 1] as number); i++) {
      if (paths.kind[i] === PATH.water || paths.kind[i] === PATH.ore) wet.push(polyAt(paths, i));
    }
    const rng = new Rng(hash(diceOf(city), n, l, 951), 1);
    // In a desert you meet them far less.
    const dry = (lotPark[l] as number) >= PARK.sandy ? 3 : 1;
    const wanted = ((e.u1 - e.u0) * (e.v1 - e.v0)) / (LAND * dry);
    const count = Math.floor(wanted) + (rng.next() < wanted % 1 ? 1 : 0);
    for (let k = 0; k < count; k++) {
      const [what, least, most] = lives[rng.int(lives.length)] as (typeof lives)[number];
      const many = least + rng.int(most - least + 1);
      const herd = {
        what,
        many,
        seed: rng.int(1e9),
        line: what === "camel" || what === "elephant",
      };
      for (let tries = 0; tries < 14; tries++) {
        const [x, y] = [rng.range(e.u0, e.u1), rng.range(e.v0, e.v1)];
        const r = rng.range(14, 46);
        const room = r + Math.sqrt(many) * APART[what] * 0.7 + 3;
        // All of its round lies on the block, and on dry land.
        const clear = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2).every((a) => {
          const [c, s] = [Math.cos(a), Math.sin(a)];
          if (!holds(land, x + c * room, y + s * room)) return false;
          return !wet.some((p) =>
            [r - 6, r, r + 6].some((far) => holds(p, x + c * far, y + s * far)),
          );
        });
        if (!clear) continue;
        out.push({ ...herd, x, y, r, round: (r * Math.PI * 2) / rng.range(0.35, 0.8) });
        break;
      }
    }
  }
  return out;
}

const dice = (seed: number, k: number): number => {
  const v = Math.sin(seed * 0.00137 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/** Every animal in a rectangle at a moment. `from`: who they shy away from. */
export function animalsAt(
  city: City,
  now: number,
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  from: { x: number; y: number } | null,
): Animal[] {
  const out: Animal[] = [];
  for (const h of herdsOf(city)) {
    const far = h.r + 40;
    if (h.x + far < x0 || h.x - far > x1 || h.y + far < y0 || h.y - far > y1) continue;
    const way = h.seed % 2 === 0 ? 1 : -1;
    for (let k = 0; k < h.many; k++) {
      const gap = APART[h.what];
      const own = dice(h.seed, k + 40);
      // They walk a bit, and stand and graze a bit: the same sum for all of them, so the herd stays one.
      const t = now + (h.line ? 0 : own * 5);
      const beat = 34 + (h.seed % 17);
      const part = (t / beat) % 1;
      const walk = Math.min(1, part / 0.55);
      const gone = (Math.floor(t / beat) + walk * walk * (3 - 2 * walk)) * beat;
      const v0 = part < 0.55 ? 6 * walk * (1 - walk) * (1 / 0.55) : 0;
      const pace = (h.r * Math.PI * 2) / h.round;
      const behind = h.line ? (k * gap) / h.r : 0;
      const angle = way * ((gone / h.round) * Math.PI * 2 - behind) + (h.seed % 628) / 100;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      // Loose round the middle of the herd.
      const a = k * 2.4 + own;
      const wide = h.line ? 0.5 * own : Math.sqrt(k + 0.4) * gap * 0.62;
      let x = h.x + c * h.r + Math.cos(a) * wide;
      let y = h.y + s * h.r + Math.sin(a) * wide;
      let [dx, dy] = [-s * way, c * way];
      let v = v0 * pace;
      if (v < 0.05 && !h.line) {
        // Whoever grazes looks where it likes.
        const look = own * 9 + Math.floor(t / beat) * 2;
        [dx, dy] = [Math.cos(look), Math.sin(look)];
      }
      if (from) {
        const [ex, ey] = [x - from.x, y - from.y];
        const d = Math.hypot(ex, ey) || 1;
        if (d < SHY) {
          const push = (SHY - d) * AWAY;
          [x, y] = [x + (ex / d) * push, y + (ey / d) * push];
          [dx, dy] = [ex / d, ey / d];
          v = 3 + push * 0.3;
        }
      }
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      const steps = v > 2.9 ? now * v : gone * pace;
      out.push({ what: h.what, x, y, dx, dy, v, steps, dice: own });
    }
  }
  return out;
}
