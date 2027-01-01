/** Beaches with dunes, wild ones and those with fishing boats: the land there and what lies on it. See `map/beaches.ts`. */
import { type BeachKind, baysOf, duneFrom } from "../map/beaches";
import { FENCE, type Flotsam } from "../map/flotsam";
import { pieceOf } from "../map/shore";
import type { City, Island } from "../map/types";
import { Packer } from "./gl";
import { PROMENADE } from "./ground/coast";
import { NO_ZONE } from "./ground/triangles";
import { type Colour, PATTERN, type Solids } from "./solids";
import { SURFACE } from "./surfaces";

const WOOD: Colour = [128, 104, 82];
const GREY: Colour = [150, 141, 129];
const WEED: Colour = [66, 84, 58];
const STONE: Colour = [122, 117, 124];
const NET: Colour = [92, 128, 122];
const GRASS: readonly Colour[] = [
  [104, 112, 62],
  [128, 126, 72],
  [84, 100, 58],
];
const PAINTS: readonly Colour[] = [
  [198, 74, 62],
  [58, 118, 168],
  [236, 228, 208],
  [74, 142, 110],
  [230, 176, 72],
];
const pick = <T>(all: readonly T[], dice: number): T =>
  all[Math.floor(dice * 997) % all.length] as T;
const darker = ([r, g, b]: Colour, k: number): Colour => [r * k, g * k, b * k];

const DRAW: Record<Flotsam["what"], (o: Solids, k: number, dice: number) => void> = {
  // Two or three thorny bushes that grew into each other, some with orange berries.
  shrub(o, k, dice) {
    const c: Colour = dice < 0.5 ? [84, 98, 64] : [98, 104, 78];
    for (const [a, b, r] of [
      [0, 0, 1],
      [1.1, 0.5 - dice, 0.75],
      [-0.9, dice * 0.9, 0.62],
    ] as const) {
      o.round(a * k, b * k, r * k, [0, 0.7 * r * k], darker(c, 0.8));
      o.round(a * k, b * k, r * k * 0.66, [0.7 * r * k, 1.15 * r * k], c);
    }
    for (const a of dice > 0.7 ? [-0.5, 0.2, 0.9] : []) {
      o.round(a * k, 0.3, 0.12, [0.9 * k, 1.2 * k], [206, 112, 46]);
    }
  },
  // Slats on wire. They keep the sand where it is.
  fence(o, _, dice) {
    const long = FENCE / 2;
    const wire: Colour = [96, 78, 62];
    o.box([-long, long], [-0.06, 0.06], [0.55, 0.65], wire);
    for (let k = 0; k < 6; k++) {
      // Each of them leans a bit, or from above it is only a line.
      const [a, lean] = [((k + 0.5) / 3 - 1) * long, (k % 2 ? 0.16 : -0.16) * (0.7 + dice * 0.6)];
      o.beam([a, -lean, 0.35], [a, lean, 0.95], 0.2, k % 3 ? [158, 134, 104] : WOOD, 0, 0.7);
    }
  },
  tuft(o, k, dice) {
    for (let n = 0; n < 5; n++) {
      const t = n * 1.26 + dice * 6;
      const [a, b] = [Math.cos(t) * 0.42 * k, Math.sin(t) * 0.42 * k];
      const high = (1.1 + ((n * 0.37 + dice) % 0.5)) * k + 0.9;
      const c = pick(GRASS, dice + n * 0.013);
      o.beam([a * 0.4, b * 0.4, 0.4], [a * 2, b * 2, high], 0.16, c);
    }
  },
  log(o, k, dice) {
    const long = 2.4 * k;
    const c = dice < 0.6 ? GREY : WOOD;
    const branch = darker(c, 0.92);
    o.beam([-long, 0, 0.3], [long, 0.3, 0.42], 0.55 * k, c);
    o.beam([long * 0.3, 0.1, 0.4], [long * 0.75, 1.1 * k, 0.75], 0.24 * k, branch);
    if (dice > 0.4) o.beam([-long * 0.5, 0, 0.4], [-long * 0.8, -k, 0.6], 0.2 * k, branch);
  },
  weed(o, k, dice) {
    const c = darker(WEED, 0.85 + dice * 0.4);
    o.box([-k, 0.9 * k], [-0.34 * k, 0.3 * k], [0, 0.1], c);
    o.box([-0.2 * k, 1.5 * k], [0, 0.55 * k], [0, 0.07], darker(WEED, 0.75));
  },
  stone(o, k, dice) {
    const c = darker(STONE, 0.8 + dice * 0.35);
    o.box([-0.8 * k, 0.7 * k], [-0.6 * k, 0.55 * k], [0, 0.6 * k], c);
    o.box([-0.45 * k, 0.5 * k], [-0.35 * k, 0.4 * k], [0.6 * k, 0.95 * k], darker(c, 1.12));
  },
  // A small wooden boat, pulled up on the sand. Some lie upside down.
  hull(o, k, dice) {
    const c = pick(PAINTS, dice);
    const [long, wide] = [2.7 * k, 0.95 * k];
    if (dice < 0.35) {
      for (const [r, z] of [
        [1, 0],
        [0.68, 0.32],
        [0.3, 0.58],
      ] as const) {
        const [half, own] = [wide * r, darker(c, 1 - z * 0.3)];
        const bow = [long * 0.62, long * (0.72 + r * 0.24)] as const;
        o.box([-long * (0.5 + r * 0.5), long * 0.62], [-half, half], [z, z + 0.32], own);
        o.box(bow, [-half * 0.55, half * 0.55], [z, z + 0.32], own);
      }
      return;
    }
    const inside = wide * 0.82;
    o.box([-long, long * 0.6], [-inside, inside], [0.1, 0.3], WOOD, PATTERN.planks);
    for (const s of [-1, 1]) {
      o.box([-long, long * 0.6], [s * wide - 0.11, s * wide + 0.11], [0.1, 0.8], c);
      o.beam([long * 0.55, s * wide, 0.5], [long, s * 0.08, 0.62], 0.22, c, PATTERN.plain, 0.7);
    }
    o.box([-long - 0.12, -long + 0.12], [-wide, wide], [0.1, 0.8], c);
    // Two benches and an oar.
    for (const a of [long * -0.45, long * 0.2]) {
      o.box([a - 0.18, a + 0.18], [-wide, wide], [0.5, 0.62], [178, 156, 120]);
    }
    o.beam([-long * 0.6, -wide * 0.4, 0.72], [long * 0.5, wide * 0.5, 0.72], 0.1, [186, 170, 142]);
  },
  // Nets that dry between posts, with floats on top.
  net(o) {
    const long = FENCE / 2;
    for (const a of [-long, long]) o.beam([a, 0, 0], [a, 0, 2.1], 0.16, WOOD);
    o.box([-long, long], [-0.05, 0.05], [0.5, 1.95], NET, PATTERN.lattice);
    o.box([-long, long], [-0.95, -0.15], [0.03, 0.09], darker(NET, 0.92), PATTERN.lattice);
    for (const a of [-1, 0, 1]) {
      o.box([a - 0.12, a + 0.12], [-0.13, 0.13], [1.9, 2.08], [236, 140, 60]);
    }
  },
  hut(o, k, dice) {
    const [l, w] = [1.7 * k, 2 * k];
    const roof = darker([92, 78, 88], 0.9 + dice * 0.3);
    o.box([-l, l], [-w, w], [0, 2.3], pick(PAINTS, dice), PATTERN.planks);
    o.gable([-l - 0.2, l + 0.2], [-w - 0.3, w + 0.3], [2.3, 3.4], roof);
    // Its door looks at the sea, over a little deck.
    o.box([-0.55, 0.55], [-w - 0.08, -w], [0, 1.9], [240, 232, 214]);
    o.box([-l, l], [-w - 1.1, -w - 0.1], [0, 0.18], WOOD, PATTERN.planks);
  },
  pots(o, k, dice) {
    const many = 2 + Math.floor(dice * 4);
    for (let i = 0; i < many; i++) {
      const [a, b] = [(i % 2) * 0.95 * k - 0.4, Math.floor(i / 2) * 0.75 * k - 0.4];
      const z = i > 2 ? 0.5 : 0;
      const [wide, deep] = [[a - 0.42, a + 0.42] as const, [b - 0.3, b + 0.3] as const];
      o.box(wide, deep, [z, z + 0.5], [186, 128, 74], PATTERN.lattice);
    }
    o.round(-1.1 * k, 0.3, 0.26, [0, 0.42], [236, 96, 60]);
  },
  // Boards through the dunes, from the road to the sand. Its size is half of how long it is.
  walk(o, half) {
    o.box([-half, half], [-1.1, 1.1], [0, 0.14], [150, 126, 94], PATTERN.planks);
    for (const b of [-1.16, 1.16]) {
      o.box([-half, half], [b - 0.08, b + 0.08], [0, 0.26], [128, 106, 80]);
    }
  },
};

export function drawFlotsam(s: Solids, { what, x, y, dx, dy, size, dice }: Flotsam) {
  DRAW[what](s.at(x, y, dx, dy), size, dice);
}

/** Over how many points of the shore the land of a bay begins and ends. */
const RUNS_OUT = 4;
/** Metres from the water, and how much of that land there is, from 0 to 1. */
type Row = readonly [inland: number, much: number];
/** A corner of it: x, y, and how much. */
type Corner = readonly [x: number, y: number, much: number];
/**
 * What lies there, from the sea inland. `edge` is where the sand of the map ends in a straight line, `road` where the
 * pavement begins.
 */
const LANDS: Record<
  Exclude<BeachKind, "towels">,
  { surface: number; rows: (sand: number, edge: number, road: number) => Row[] }
> = {
  dunes: {
    surface: SURFACE.marram,
    rows: (sand, _, road) => [
      [duneFrom(sand), 0],
      [duneFrom(sand) + 11, 1],
      [road - 2, 1],
      [road, 0.45],
    ],
  },
  wild: {
    surface: SURFACE.rough,
    rows: (sand, edge, road) => [
      [sand * 0.72, 0],
      [edge + 1.5, 1],
      [edge + 9, 1],
      [road, 0.5],
    ],
  },
  // Only over the line where the sand ends.
  boats: {
    surface: SURFACE.rough,
    rows: (sand, edge) => [
      [sand * 0.82, 0],
      [edge + 1, 1],
      [edge + 3, 1],
      [edge + 11, 0],
    ],
  },
};
/** The dunes and the rough grass behind the sand of a whole city. A beach with towels has the lawn of the map. */
export function bayMesh(city: City): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  for (const bay of baysOf(city)) {
    if (bay.kind === "towels") continue;
    const { surface, rows } = LANDS[bay.kind];
    const last = bay.points.length - 1;
    // Per point of the shore its corners, from the sea inland.
    const points = bay.points.map((i, k): Corner[] => {
      const p = pieceOf(city.islands[bay.island] as Island, i);
      const much = Math.min(1, Math.min(k, last - k) / RUNS_OUT);
      const road = Math.max(0, p.deep - PROMENADE);
      let least = 0;
      return rows(p.sand, p.sand + p.rock, road).map(([d, part]) => {
        least = Math.min(road, Math.max(least, d));
        return [...p.at(least), part * much];
      });
    });
    for (let k = 0; k < last; k++) {
      const [a, b] = [points[k] as Corner[], points[k + 1] as Corner[]];
      for (let r = 0; r + 1 < a.length; r++) {
        for (const [x, y, much] of [a[r], a[r + 1], b[r + 1], a[r], b[r + 1], b[r]] as Corner[]) {
          out.f(x, y);
          out.b(surface, NO_ZONE, Math.round(much * 255), 0);
        }
      }
    }
  }
  return out.done();
}
