/**
 * Coloured boxes and beams with a real height: cranes, containers, ships, the towers and cables of a
 * bridge. Everything is one box, stretched between two ends that may differ in height.
 */
import { HOME, type Middle } from "../map/middle";
import { Packer, type Tile } from "./gl";

export type Colour = readonly [number, number, number];

export const PATTERN = {
  plain: 0,
  /** Ribbed steel, like a container. */
  ribs: 1,
  /** Open steelwork you can see through. */
  lattice: 2,
  /** Gives light by itself. */
  light: 3,
  /** Every other metre white. */
  stripes: 4,
  /** Rows of lit windows. */
  windows: 5,
  planks: 6,
  /** Sleepers with the street showing between them. */
  ties: 7,
  /** Floors: square tiles, a chess board, waves in two colours, a dark band round it, and stars. */
  tiles: 8,
  check: 9,
  waves: 10,
  border: 11,
  stars: 12,
  /** A puff of fire or smoke with a rough edge. Its colour says how hot it is instead: see `blast.ts`. */
  blaze: 13,
  /** Oil on water, with a rough edge and a thin shine of colours. Its colour says nothing, but blue is another number for each. */
  oil: 14,
} as const;
/** On top of a pattern: whatever is below the water of the sea fades away in it. */
export const DROWNS = 64;
/** Where a direction goes to when something is turned in space. */
type Way = (x: number, y: number, z: number) => [number, number, number];
/** How much bigger the box of a puff is than the puff. */
export const PUFF_ROOM = 1.3;

export class Solids {
  readonly out = new Packer();
  /** How high the ground is under the thing that is being built. */
  private base = 0;
  /** `from`: where its lists count from. For a thing that may be far from home, a middle close to it. */
  constructor(
    private readonly ground: (x: number, y: number) => number = () => 0,
    from = HOME,
  ) {
    this.countsFrom(from);
  }
  private x = 0;
  private y = 0;
  private dx = 1;
  private dy = 0;
  private floor = 0;
  /** Boxes with their middle there are left out: what sails under a bridge. */
  covered: ((x: number, y: number) => boolean) | null = null;
  /** What follows goes under water: see `DROWNS`. */
  drowns = false;
  /** How black what follows is burnt, from 0 to 1. */
  soot = 0;
  private burnt(colour: Colour): Colour {
    if (this.soot === 0) return colour;
    const [k, to] = [1 - this.soot, 34 * this.soot];
    return [colour[0] * k + to, colour[1] * k + to * 0.9, colour[2] * k + to];
  }

  /**
   * What follows is placed from here: `a` metres along the direction, `b` metres to its side, and
   * heights from the floor it stands on.
   */
  at(x: number, y: number, dx = 1, dy = 0, floor = 0): this {
    this.x = x;
    this.y = y;
    this.dx = dx;
    this.dy = dy;
    this.floor = floor;
    this.base = this.ground(x, y);
    return this;
  }

  /** Boxes that do not stand straight up. They take more bytes, so they have a list of their own. */
  readonly tips = new Packer();
  /** From where both lists count: see `map/middle.ts`. Whoever builds something in here still says where it is in the world. */
  countsFrom(middle: Middle) {
    this.out.from = middle;
    this.tips.from = middle;
  }
  private turned: { x: number; y: number; z: number; weight: number; way: Way } | null = null;
  /**
   * What follows is built as if it stood on the street, and drawn turned in space: `way` gives where a direction of
   * it goes to. It turns round its weight, `weight` metres above its wheels, and that is `z` above the street.
   * `straight` ends it. `floor`: how high what it stands on is, when that lies below the street. The shader keeps every corner of it above
   * its floor, so without this a car on the tracks of the railway was pressed flat at the height of the street (feedback 362).
   */
  tilt(x: number, y: number, z: number, weight: number, way: Way, floor = 0): this {
    this.at(x, y);
    this.base += floor;
    [this.x, this.y] = [0, 0];
    this.turned = { x, y, z: z - floor, weight, way };
    return this;
  }
  straight() {
    this.turned = null;
  }
  /** One box, turned: the line through its middle, and which way its side and its top are. */
  private tilted(
    { x, y, z, weight, way }: NonNullable<Solids["turned"]>,
    [x0, y0, x1, y1]: [number, number, number, number],
    [a, b, c, d]: [number, number, number, number],
    width: number,
    colour: Colour,
    pattern: number,
  ) {
    const p = way(x0, y0, (a + b) / 2 - weight);
    const q = way(x1, y1, (c + d) / 2 - weight);
    const long = Math.hypot(x1 - x0, y1 - y0) || 1;
    const side = way((-(y1 - y0) / long) * width, ((x1 - x0) / long) * width, 0);
    const top = way(0, 0, (b - a + d - c) / 2);
    const [from, to] = [z + p[2], z + q[2]];
    this.tips.at(x + p[0], y + p[1]);
    this.tips.at(x + q[0], y + q[1]);
    this.tips.f(from, from, to, to, width, this.base);
    this.tips.f(...side, ...top);
    const [red, green, blue] = this.burnt(colour);
    this.tips.b(red, green, blue, pattern + (this.drowns ? DROWNS : 0));
  }

  private world(a: number, b: number): [number, number] {
    return [this.x + a * this.dx - b * this.dy, this.y + a * this.dy + b * this.dx];
  }

  private push(
    ends: [number, number, number, number],
    heights: [number, number, number, number],
    width: number,
    colour: Colour,
    pattern: number,
  ) {
    if (this.turned) {
      this.tilted(this.turned, ends, heights, width, colour, pattern);
      return;
    }
    if (this.covered?.((ends[0] + ends[2]) / 2, (ends[1] + ends[3]) / 2)) return;
    const [a, b, c, d] = heights;
    const { floor } = this;
    this.out.at(ends[0], ends[1]);
    this.out.at(ends[2], ends[3]);
    this.out.f(a + floor, b + floor, c + floor, d + floor, width, this.base);
    const [red, green, blue] = this.burnt(colour);
    this.out.b(red, green, blue, pattern + (this.drowns ? DROWNS : 0));
  }

  /** A pitched roof over a box, with its ridge along the direction. */
  gable(
    [a0, a1]: readonly [number, number],
    [b0, b1]: readonly [number, number],
    [z0, z1]: readonly [number, number],
    colour: Colour,
    pattern: number = PATTERN.plain,
  ) {
    const a = (a0 + a1) / 2;
    const middle = this.world(a, (b0 + b1) / 2);
    for (const b of [b0, b1]) {
      const ends = [...this.world(a, b), ...middle] as [number, number, number, number];
      this.push(ends, [z0, z0 + 0.1, z0, z1], a1 - a0, colour, pattern);
    }
  }

  /** A heap: rounds on top of each other, each smaller than the one below. */
  heap(a: number, b: number, r: number, high: number, colour: Colour) {
    for (let k = 0; k < 4; k++) {
      const shade = 0.82 + k * 0.1;
      const c: Colour = [colour[0] * shade, colour[1] * shade, colour[2] * shade];
      this.round(a, b, r * (1 - k * 0.24), [(high * k) / 4, (high * (k + 1)) / 4], c);
    }
  }

  /** From a0 to a1, from b0 to b1, from height z0 to z1. `far` is the top at the a1 end. */
  box(
    [a0, a1]: readonly [number, number],
    [b0, b1]: readonly [number, number],
    [z0, z1]: readonly [number, number],
    colour: Colour,
    pattern: number = PATTERN.plain,
    far = z1,
  ) {
    // Patterns run along the long side.
    if (b1 - b0 > a1 - a0 && far === z1) {
      const a = (a0 + a1) / 2;
      const ends = [...this.world(a, b0), ...this.world(a, b1)] as [number, number, number, number];
      this.push(ends, [z0, z1, z0, z1], a1 - a0, colour, pattern);
      return;
    }
    const b = (b0 + b1) / 2;
    const ends = [...this.world(a0, b), ...this.world(a1, b)] as [number, number, number, number];
    this.push(ends, [z0, z1, z0, far], b1 - b0, colour, pattern);
  }

  /** A bar from one point to another, `thick` metres wide and `high` metres high. */
  beam(
    [a0, b0, z0]: readonly [number, number, number],
    [a1, b1, z1]: readonly [number, number, number],
    thick: number,
    colour: Colour,
    pattern: number = PATTERN.plain,
    high = thick,
  ) {
    const h = high / 2;
    if ((a1 - a0) * (a1 - a0) + (b1 - b0) * (b1 - b0) < 0.01) {
      const t = thick / 2;
      const top = Math.max(z0, z1);
      this.box([a0 - t, a0 + t], [b0 - t, b0 + t], [Math.min(z0, z1), top], colour, pattern);
      return;
    }
    const ends = [...this.world(a0, b0), ...this.world(a1, b1)] as [number, number, number, number];
    this.push(ends, [z0 - h, z0 + h, z1 - h, z1 + h], thick, colour, pattern);
  }

  /** A round tower or tank, made of four boxes that together have eight sides. */
  round(
    a: number,
    b: number,
    r: number,
    [z0, z1]: readonly [number, number],
    colour: Colour,
    pattern: number = PATTERN.plain,
  ) {
    for (let k = 0; k < 4; k++) {
      const angle = (k * Math.PI) / 4;
      const [c, s] = [Math.cos(angle) * r, Math.sin(angle) * r];
      const ends = [...this.world(a - c, b - s), ...this.world(a + c, b + s)] as [
        number,
        number,
        number,
        number,
      ];
      this.push(ends, [z0, z1, z0, z1], r * 0.828, colour, pattern);
    }
  }
}

export const SOLID_BYTES = 44;
/** The same for one that is turned in space. */
export const TILTED_BYTES = 68;

/** Metres that a shadow reaches at most, at any hour: see `lightAt`. It can fall onto the screen from outside. */
const SHADOW = 45;

/**
 * Cuts boxes into square tiles, so those off the screen are not drawn. Each box goes to the tile of its
 * middle, and in a tile they keep their order.
 */
export function* solidTiles(data: Uint8Array<ArrayBuffer>, side: number): Generator<Tile> {
  const step = SOLID_BYTES / 4;
  const all = new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4);
  const tiles = new Map<number, number[]>();
  for (let i = 0; i < all.length; i += step) {
    const [x0, y0, x1, y1] = all.subarray(i, i + 4) as unknown as [number, number, number, number];
    const key = Math.floor((x0 + x1) / 2 / side) * 65_536 + Math.floor((y0 + y1) / 2 / side);
    const list = tiles.get(key);
    if (list) list.push(i);
    else tiles.set(key, [i]);
  }
  for (const list of tiles.values()) {
    const own = new Uint8Array(list.length * SOLID_BYTES);
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    list.forEach((i, k) => {
      own.set(data.subarray(i * 4, i * 4 + SOLID_BYTES), k * SOLID_BYTES);
      const more = (all[i + 8] as number) / 2 + SHADOW;
      for (const at of [i, i + 2]) {
        const [x, y] = [all[at] as number, all[at + 1] as number];
        [b.x0, b.y0] = [Math.min(b.x0, x - more), Math.min(b.y0, y - more)];
        [b.x1, b.y1] = [Math.max(b.x1, x + more), Math.max(b.y1, y + more)];
      }
    });
    yield { data: own, bounds: b };
  }
}
