/**
 * What a plant of another land looks like: out of which pictures of `leafsheet.ts` it is put together, and its trunk. A crown is a few heaps
 * of leaves at different heights. So it leans as the houses do when you walk past it, and you look in between.
 *
 * One heap takes 16 bytes on the card, because a square of jungle has thousands of them: see `LEAF_FIELDS`.
 */
import { PLANTS, type PlantName, sizeOf } from "../map/plants";
import type { Packer } from "./gl";
import { type LeafPicture, leafCell } from "./leafsheet";
import type { Colour, Solids } from "./solids";

/** Bytes of one heap of leaves, and in how many steps of a metre its size and its height are written. */
export const LEAF_BYTES = 16;
export const LEAF_STEPS = 4;

/** Close to the trees of the city. A forest lives of many greens that hardly differ, and one bright one is a lamp in it. */
const GREENS: readonly Colour[] = [
  [45, 86, 52],
  [54, 94, 50],
  [40, 78, 55],
  [64, 99, 50],
  [47, 88, 61],
  [58, 90, 46],
];
const YOUNG: readonly Colour[] = [
  [76, 112, 56],
  [66, 106, 60],
  [86, 116, 58],
];
const PALMS: readonly Colour[] = [
  [70, 108, 56],
  [80, 114, 58],
  [60, 100, 60],
];
const FERNS: readonly Colour[] = [
  [56, 100, 52],
  [66, 108, 54],
  [50, 92, 58],
];
const CULMS: readonly Colour[] = [
  [98, 124, 54],
  [108, 128, 62],
  [86, 116, 54],
];
/** What a giant in flower looks like. */
const PETALS: readonly Colour[] = [
  [196, 150, 64],
  [136, 90, 146],
];
const BARK: Colour = [92, 74, 62];
const PALE: Colour = [128, 112, 96];

/** Another number for every `n`, out of one dice. */
const again = (dice: number, n: number): number => {
  const v = (dice + 0.137) * (n * 37.719 + 13.37);
  return v - Math.floor(v);
};
const oneOf = (list: readonly Colour[], dice: number): Colour =>
  list[Math.floor(dice * list.length) % list.length] as Colour;

/** One heap: where it is from the trunk, how wide, how high, which picture, and its colour. */
type Heap = (
  a: number,
  b: number,
  wide: number,
  high: number,
  picture: LeafPicture,
  colour: Colour,
  light: number,
) => void;

interface Crown {
  wide: number;
  high: number;
  /** How many heaps: the one on top, and then ring after ring. */
  rings: readonly number[];
  /** Metres from the top to the lowest ring. */
  deep: number;
  /** How wide one heap is, as a part of all of it. */
  part: number;
}
/** A crown: heaps in rings round the one on top. What is lower is darker, because less light gets there. */
function crown(
  heap: Heap,
  dice: number,
  { wide, high, rings, deep, part }: Crown,
  pictures: readonly LeafPicture[],
  colour: Colour,
) {
  const last = rings.length - 1;
  rings.forEach((many, n) => {
    const out = n / last;
    for (let k = 0; k < many; k++) {
      const own = (m: number) => again(dice, n * 41 + k * 7 + m);
      const turn = ((k + own(1) * 0.7) / many) * Math.PI * 2 + dice * 9 + n;
      const r = wide * 0.5 * (1 - part * 0.8) * out * (0.88 + own(2) * 0.2);
      const size = wide * part * (0.86 + own(3) * 0.32);
      const drop = deep * out * out * (0.75 + own(4) * 0.5);
      const picture = pictures[(n + k) % pictures.length] as LeafPicture;
      const light = 1.14 - out * 0.34 + (own(5) - 0.5) * 0.2;
      heap(Math.cos(turn) * r, Math.sin(turn) * r, size, high - drop, picture, colour, light);
    }
  });
}
/** Of a giant: no heap is so big that you see its pixels when it hangs right over you. */
const HUGE = { rings: [1, 7, 14, 22], deep: 11, part: 0.2 };

const LOOKS: Record<PlantName, (heap: Heap, dice: number, wide: number, high: number) => void> = {
  giant: (heap, dice, wide, high) =>
    crown(heap, dice, { wide, high, ...HUGE }, ["broad", "small", "broad"], oneOf(GREENS, dice)),
  bloom: (heap, dice, wide, high) =>
    crown(heap, dice, { wide, high, ...HUGE }, ["small"], oneOf(PETALS, dice)),
  tree: (heap, dice, wide, high) =>
    crown(
      heap,
      dice,
      { wide, high, rings: [1, 6], deep: 5, part: 0.48 },
      dice < 0.5 ? ["broad", "broad", "small"] : ["small", "small", "loose"],
      oneOf(GREENS, again(dice, 3)),
    ),
  slim: (heap, dice, wide, high) => {
    const own = { wide, high, rings: [1, 4], deep: 3, part: 0.52 };
    crown(heap, dice, own, ["small", "loose"], oneOf(YOUNG, again(dice, 3)));
  },
  palm: (heap, dice, wide, high) =>
    heap(0, 0, wide, high, "palm", oneOf(PALMS, again(dice, 3)), 1.1),
  beachpalm: (heap, dice, wide, high) =>
    heap(0, 0, wide, high, "palm", oneOf(PALMS, again(dice, 3)), 1.2),
  bush: (heap, dice, wide, high) => {
    const colour = oneOf(GREENS, again(dice, 3));
    heap(wide * 0.16, 0, wide * 0.8, high * 0.6, "bush", colour, 0.72);
    heap(-wide * 0.1, wide * 0.08, wide * 0.72, high, "bush", colour, 1);
  },
  bigleaf: (heap, dice, wide, high) =>
    heap(0, 0, wide, high, "blades", oneOf(YOUNG, again(dice, 3)), 0.92),
  fern: (heap, dice, wide, high) =>
    heap(0, 0, wide, high, "fern", oneOf(FERNS, again(dice, 3)), 0.86),
  tangle: (heap, dice, wide, high) => {
    const colour = oneOf(dice < 0.7 ? GREENS : YOUNG, again(dice, 3));
    heap(0, 0, wide, high * 0.55, "small", colour, 0.66);
    heap(wide * 0.2, -wide * 0.12, wide * 0.66, high * 0.85, "bush", colour, 0.9);
    heap(-wide * 0.18, wide * 0.15, wide * 0.55, high, "loose", colour, 1.06);
  },
  /** Every culm bends out over the side with leaves at its end, so the middle is open. */
  bamboo: (heap, dice, wide, high) => {
    const colour = oneOf(CULMS, again(dice, 3));
    for (let k = 0; k < 6; k++) {
      const a = ((k + again(dice, k)) / 6) * Math.PI * 2;
      const r = wide * (0.17 + again(dice, k + 9) * 0.14);
      const up = high * (0.72 + again(dice, k + 20) * 0.28);
      const light = 0.82 + again(dice, k + 31) * 0.34;
      heap(Math.cos(a) * r, Math.sin(a) * r, wide * 0.5, up, "loose", colour, light);
    }
  },
};

const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
/** Where in the 16 bytes of a heap its size and its height stand. */
export const [SIZE_AT, HIGH_AT] = [8, 9];
/** Where its colour begins, and what stands there in the shadow of a tree. No leaf is that dark. */
export const [COLOUR_AT, OF_TREE] = [12, 0];

/** Collects heaps of leaves for the card. A square of jungle has thousands of them, so they are numbers from the beginning. */
export class Heaps {
  private room = 4096;
  private bytes = new Uint8Array(this.room * LEAF_BYTES);
  private places = new Float32Array(this.bytes.buffer);
  count = 0;

  /** How far it is turned goes from 0 to 1, and so does how much it moves in the wind. */
  put(
    [x, y]: readonly [number, number],
    { size, high, way, stirs }: Record<"size" | "high" | "way" | "stirs", number>,
    picture: LeafPicture,
    [r, g, b]: Colour,
    light: number,
  ) {
    if (this.count === this.room) this.grow();
    const at = this.count++ * LEAF_BYTES;
    this.places[at / 4] = x;
    this.places[at / 4 + 1] = y;
    const { bytes } = this;
    bytes[at + SIZE_AT] = byte(size * LEAF_STEPS);
    bytes[at + HIGH_AT] = byte(high * LEAF_STEPS);
    bytes[at + 10] = byte(way * 255);
    bytes[at + 11] = leafCell(picture);
    bytes[at + 12] = byte(r * light);
    bytes[at + 13] = byte(g * light);
    bytes[at + 14] = byte(b * light);
    bytes[at + 15] = byte(stirs * 255);
  }
  private grow() {
    this.room *= 2;
    const bigger = new Uint8Array(this.room * LEAF_BYTES);
    bigger.set(this.bytes);
    this.bytes = bigger;
    this.places = new Float32Array(bigger.buffer);
  }
  /** All of them, the highest first: then the card does not have to work out what lies below. Those of one height keep their order. */
  done(): Uint8Array<ArrayBuffer> {
    const { bytes, count } = this;
    const start = new Uint32Array(257);
    const turned = (k: number) => 255 - (bytes[k * LEAF_BYTES + HIGH_AT] as number);
    for (let k = 0; k < count; k++) start[turned(k) + 1] = (start[turned(k) + 1] as number) + 1;
    for (let n = 0; n < 256; n++) start[n + 1] = (start[n + 1] as number) + (start[n] as number);
    const out = new Uint8Array(count * LEAF_BYTES);
    for (let k = 0; k < count; k++) {
      const n = turned(k);
      const to = start[n] as number;
      start[n] = to + 1;
      out.set(bytes.subarray(k * LEAF_BYTES, (k + 1) * LEAF_BYTES), to * LEAF_BYTES);
    }
    return out;
  }
}

/** All heaps of this plant, and the shadow right below it when it is low or stands alone. */
export function leavesOf(
  kind: number,
  x: number,
  y: number,
  dice: number,
  out: Heaps,
  shades: Packer,
) {
  const name: PlantName = PLANTS[kind]?.name ?? "bush";
  const { wide, high } = sizeOf(kind, dice);
  const turn = again(dice, 1);
  let n = 0;
  LOOKS[name](
    (a, b, size, up, picture, colour, light) => {
      const way = (turn + again(dice, 50 + n++)) % 1;
      const stirs = Math.min(1, 0.1 + up * 0.0275);
      out.put([x + a, y + b], { size, high: up, way, stirs }, picture, colour, light);
    },
    dice,
    wide,
    high,
  );
  // Under the high leaves it is dark anyway.
  const isLow = high < 3;
  if (!isLow && name !== "beachpalm") return;
  const far = isLow ? high * 0.35 : high * 0.5;
  shades.f(x + far, y + far * 1.2);
  shades.b(byte(wide * 0.95 * LEAF_STEPS), 0, 0, leafCell("shade"));
  // A shadow has no colour. So that says whose it is: one of a tree stays when somebody cuts what is low (`cutleaves.ts`).
  shades.b(isLow ? 255 : OF_TREE, 255, 255, 0);
}

/** From high above: one heap for a tree, and a few for a giant. In the colour that it has from close by. */
export function roughLeaf(kind: number, x: number, y: number, dice: number, out: Heaps) {
  const name = PLANTS[kind]?.name ?? "bush";
  const { wide, high } = sizeOf(kind, dice);
  const put: Heap = (a, b, size, up, picture, colour, light) => {
    const way = again(dice, 50 + a + b);
    out.put([x + a, y + b], { size, high: up, way, stirs: 0 }, picture, colour, light);
  };
  if (name === "giant" || name === "bloom") {
    const colour = oneOf(name === "giant" ? GREENS : PETALS, dice);
    crown(put, dice, { wide, high, rings: [1, 7], deep: 7, part: 0.46 }, ["small"], colour);
  } else if (name === "palm" || name === "beachpalm") LOOKS[name](put, dice, wide, high);
  else {
    const list = name === "slim" ? YOUNG : name === "bamboo" ? CULMS : GREENS;
    // The picture has room round it, and from here nobody sees its edge.
    put(0, 0, wide * 1.15, high, "small", oneOf(list, again(dice, 3)), 0.96);
  }
}

/** From so high on a trunk is in the shade of the leaves round it. */
const SHADED = 7;
/**
 * The trunk, all the way up into the leaves: then it rises past you, and its end is hidden by the edge of the opening. `s` stands at its
 * foot.
 */
export function trunkOf(s: Solids, kind: number, dice: number) {
  const { trunk, high } = sizeOf(kind, dice);
  if (trunk === 0) return;
  const tone = 0.82 + again(dice, 2) * 0.34;
  const shade = ([r, g, b]: Colour, k = 1): Colour => [r * tone * k, g * tone * k, b * tone * k];
  const top = high * 0.84;
  if (PLANTS[kind]?.name === "bamboo") {
    for (let k = 0; k < 5; k++) {
      const a = ((k + again(dice, k + 40) * 0.6) / 5) * Math.PI * 2;
      const [c, n] = [Math.cos(a), Math.sin(a)];
      const [r, far] = [trunk * 0.7, trunk * 1.6];
      s.beam([c * r, n * r, 0], [c * far, n * far, top * 0.9], 0.16, shade([142, 148, 84]));
    }
    return;
  }
  if (trunk < 1) {
    const colour = again(dice, 4) < 0.25 ? PALE : BARK;
    // Eight sides only where you can see them.
    if (trunk < 0.3) s.box([-trunk, trunk], [-trunk, trunk], [0, top], shade(colour, 0.92));
    else {
      s.round(0, 0, trunk * 1.25, [0, 0.7], shade(colour, 0.86));
      s.round(0, 0, trunk, [0.7, SHADED], shade(colour));
      const thin = trunk * 0.8;
      // A part of its own: right beside somebody it hangs over them, and turns see-through as a roof does.
      s.box([-thin, thin], [-thin, thin], [SHADED, top], shade(colour, 0.7));
    }
    return;
  }
  // A giant stands on roots like walls, that run out low.
  s.round(0, 0, trunk * 0.82, [0, SHADED], shade(PALE, 0.92));
  s.round(0, 0, trunk * 0.7, [SHADED, top * 0.7], shade(PALE, 0.7));
  const roots = 6 + Math.floor(dice * 3);
  for (let k = 0; k < roots; k++) {
    const a = ((k + again(dice, k) * 0.5) / roots) * Math.PI * 2;
    const [c, n] = [Math.cos(a), Math.sin(a)];
    const far = trunk * (1.7 + again(dice, k + 9) * 0.6);
    s.beam(
      [c * trunk * 0.6, n * trunk * 0.6, 1.5],
      [c * far, n * far, 0.2],
      0.42,
      shade(BARK),
      0,
      2.4,
    );
  }
}
