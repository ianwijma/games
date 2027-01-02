/**
 * The pictures of leaves, seen from above: worked out by code, as all small pictures of the game (`sprites.ts`). Those are 32 pixels wide,
 * and a crown of the jungle would fall apart in blocks with that. So these are finer, and they are grey: each plant brings its own green.
 *
 * It has no canvas and no dice of the browser, so it is the same everywhere and a test can look at it.
 */
import { cos, hash, sin, TAU, unit } from "../map/num";

/** Pixels of one picture, and how many there are next to each other and below each other. */
export const LEAF_CELL = 128;
export const [LEAF_COLUMNS, LEAF_ROWS] = [4, 2];

/** In the order of the sheet. */
const NAMES = ["broad", "small", "palm", "fern", "bush", "blades", "loose", "shade"] as const;
export type LeafPicture = (typeof NAMES)[number];
export const leafCell = (name: LeafPicture): number => NAMES.indexOf(name);

/** What is between the leaves. Not black: from far away the card mixes it with them. */
const BETWEEN = 96;

class Sheet {
  readonly data = new Uint8Array(LEAF_CELL * LEAF_COLUMNS * LEAF_CELL * LEAF_ROWS * 4);
  private cell = 0;
  constructor() {
    for (let k = 0; k < this.data.length; k += 4) this.data.fill(BETWEEN, k, k + 3);
  }
  on(name: LeafPicture) {
    this.cell = leafCell(name);
  }
  dot(x: number, y: number, light: number) {
    const [px, py] = [Math.floor(x), Math.floor(y)];
    // Nothing may spill into the picture next to it.
    if (px < 1 || py < 1 || px >= LEAF_CELL - 1 || py >= LEAF_CELL - 1) return;
    const column = (this.cell % LEAF_COLUMNS) * LEAF_CELL + px;
    const row = Math.floor(this.cell / LEAF_COLUMNS) * LEAF_CELL + py;
    const at = (row * LEAF_CELL * LEAF_COLUMNS + column) * 4;
    const v = Math.max(0, Math.min(255, Math.round(light)));
    this.data.set([v, v, v, 255], at);
  }
  /** One leaf with a fold in the middle: one half of it is lighter. `a`: which way it points. */
  leaf(x: number, y: number, a: number, long: number, wide: number, light: number) {
    const [c, s] = [cos(a), sin(a)];
    // The half that looks up and to the left catches the light.
    const bright = -s * -0.7 + c * -0.7 > 0 ? 1 : -1;
    const reach = Math.ceil(long / 2 + wide);
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const [u, v] = [(dx * c + dy * s) / (long / 2), dy * c - dx * s];
        if (Math.abs(u) > 1) continue;
        const half = (wide / 2) * (1 - u * u) * (1 - 0.35 * u);
        if (Math.abs(v) > half) continue;
        // A dark rim on one side, so every leaf stands out from the one below it.
        const rim = Math.abs(v) > half - 1 && v * bright < 0 ? 0.7 : 1;
        this.dot(x + dx, y + dy, light * rim * (v * bright > 0 ? 1.13 : 0.9));
      }
    }
  }
}

const die = (seed: number, k: number, n: number) => unit(hash(0x1eaf, seed, k, n));

interface Clump {
  seed: number;
  /** How many leaves, and how long and wide the biggest of them are. */
  many: number;
  long: number;
  wide: number;
  /** How much of the middle is open, from 0 to 1, and how far it goes. */
  open: number;
  reach: number;
}
/** A heap of leaves: the low ones first, dark and at the edge, and the light ones of the top over them. */
function clump(sheet: Sheet, { seed, many, long, wide, open, reach }: Clump) {
  const middle = LEAF_CELL / 2;
  for (let k = 0; k < many; k++) {
    const up = k / many;
    const a = die(seed, k, 1) * TAU;
    // The outline goes in and out in lobes, or every heap would be a round plate.
    const lobe = 1 + 0.13 * sin(a * 5 + seed) + 0.09 * sin(a * 8 + seed * 2);
    const r = reach * lobe * Math.sqrt(open + (1 - open) * die(seed, k, 2)) * (1 - up * 0.36);
    const [x, y] = [middle + cos(a) * r, middle + sin(a) * r];
    // The sun stands at the top left.
    const sun = (-(x - middle) - (y - middle)) / (reach * 2);
    const light = 88 + up * 104 + sun * 46 + (die(seed, k, 3) - 0.5) * 42;
    const size = (0.72 + die(seed, k, 4) * 0.5) * (1 - up * 0.18);
    // They point outwards, more or less.
    sheet.leaf(x, y, a + (die(seed, k, 5) - 0.5) * 2.2, long * size, wide * size, light);
  }
}

/** Long leaves out of one middle: a palm, a fern or a plant with big blades. */
function star(
  sheet: Sheet,
  {
    seed,
    arms,
    long,
    wide,
    feathers,
  }: Record<"seed" | "arms" | "long" | "wide" | "feathers", number>,
) {
  const middle = LEAF_CELL / 2;
  for (let round = 0; round < 2; round++) {
    for (let k = 0; k < arms; k++) {
      const n = round * 100 + k;
      const a = ((k + round * 0.5 + (die(seed, n, 1) - 0.5) * 0.5) / arms) * TAU;
      const far = long * (round === 0 ? 1 : 0.72) * (0.84 + die(seed, n, 2) * 0.2);
      const light = (round === 0 ? 112 : 168) + (cos(a) + sin(a)) * -24;
      if (feathers === 0) {
        const at = far * 0.52;
        sheet.leaf(middle + cos(a) * at, middle + sin(a) * at, a, far, wide, light);
        continue;
      }
      // It bends a bit to one side, and has narrow leaves along both of its sides.
      const bend = (die(seed, n, 3) - 0.5) * 0.5;
      for (let t = 0.1; t < 1; t += 1 / feathers) {
        const way = a + bend * t;
        const [x, y] = [middle + cos(way) * far * t, middle + sin(way) * far * t];
        const size = wide * (1.05 - Math.abs(t - 0.45) * 1.25);
        for (const side of [-1, 1]) {
          const own = way + side * 0.95;
          const shade = light * (side > 0 ? 0.86 : 1.08);
          sheet.leaf(x + cos(own) * size * 0.45, y + sin(own) * size * 0.45, own, size, 4.2, shade);
        }
        sheet.dot(x, y, light * 1.3);
      }
    }
  }
}

/** All pictures, as red, green, blue and alpha of every pixel. */
export function leafSheet(): Uint8Array {
  const sheet = new Sheet();
  sheet.on("broad");
  clump(sheet, { seed: 1, many: 420, long: 19, wide: 10, open: 0, reach: 53 });
  sheet.on("small");
  clump(sheet, { seed: 2, many: 900, long: 11, wide: 6, open: 0, reach: 55 });
  sheet.on("palm");
  star(sheet, { seed: 3, arms: 9, long: 60, wide: 22, feathers: 15 });
  sheet.on("fern");
  star(sheet, { seed: 4, arms: 8, long: 58, wide: 19, feathers: 11 });
  sheet.on("bush");
  clump(sheet, { seed: 5, many: 210, long: 27, wide: 15, open: 0, reach: 50 });
  sheet.on("blades");
  star(sheet, { seed: 6, arms: 7, long: 60, wide: 25, feathers: 0 });
  sheet.on("loose");
  clump(sheet, { seed: 7, many: 250, long: 16, wide: 8, open: 0.25, reach: 56 });
  sheet.on("shade");
  const middle = LEAF_CELL / 2;
  for (let y = 0; y < LEAF_CELL; y++) {
    for (let x = 0; x < LEAF_CELL; x++) {
      // Its edge falls apart in the same coarse grid as the shadows of the trees in the city.
      const [bx, by] = [Math.floor(x / 4), Math.floor(y / 4)];
      const r = Math.sqrt((x - middle) ** 2 + (y - middle) ** 2) / middle;
      if (r < 0.8 || (r < 0.94 && (bx + by) % 2 === 0)) sheet.dot(x, y, 20);
    }
  }
  return sheet.data;
}
