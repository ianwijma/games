/**
 * The lands beside the city on a map of the phone, over the sea of `squares.ts`: coast, rivers and what kind of forest it is, out of the same
 * lines as the land itself. Its squares count from the middle of the land, so they are the squares of its pieces.
 */
import type { LandPart, Soil } from "../map/land";
import { SOILS } from "../map/land";
import { type KnownLand, makerOf } from "../map/lands";
import type { LandHelp } from "./landhelp";
import { type At, type Look, type Part, PIXELS, sheetOf, Tiles } from "./tiles";

/** What each soil looks like on a map, as red, green and blue. Rivers and sand are as in the city: see `INK` in `squares.ts`. */
export const INKS: Readonly<Record<Soil, number>> = {
  ...{ shallow: 0x25457a, sand: 0xc9b88a, grass: 0x3d6a48, rock: 0x5d5a68 },
  ...{ jungle: 0x25553a, dense: 0x1b4330, river: 0x2a4c86, mud: 0x6b573f, flooded: 0x27504e },
};
/** What is less clear than this is not drawn: on a map shallow water has an edge. */
const CLEAR = 90;
/** Metres in a pixel for a land that has no levels: it is small, and looks the same from everywhere. */
const SMALL = 4;

/** So many dots to a side of a square: two to a pixel, so its edges are soft. */
const DOTS = PIXELS * 2;
/** One for all squares, from the first one on: it is made clean before every use. */
let sheet: Int32Array | null = null;

/**
 * Lays one triangle in the dots that have their middle in it. Two that share a side never leave a dot between them open. The corners are in dots.
 */
function lays(dots: Int32Array, ink: number, xs: readonly number[], ys: readonly number[]) {
  const first = Math.max(0, Math.ceil(Math.min(...ys) - 0.5));
  const last = Math.min(DOTS, Math.ceil(Math.max(...ys) - 0.5));
  for (let row = first; row < last; row++) {
    const y = row + 0.5;
    let [from, to] = [Infinity, -Infinity];
    for (let n = 0; n < 3; n++) {
      const [ay, by] = [ys[n] as number, ys[(n + 1) % 3] as number];
      if (ay <= y === by <= y) continue;
      const [ax, bx] = [xs[n] as number, xs[(n + 1) % 3] as number];
      // From the same end each time, so the triangle on the other side of it finds the very same spot.
      const x =
        ay < by ? ax + ((y - ay) / (by - ay)) * (bx - ax) : bx + ((y - by) / (ay - by)) * (ax - bx);
      [from, to] = [Math.min(from, x), Math.max(to, x)];
    }
    const [x0, x1] = [Math.max(0, Math.ceil(from - 0.5)), Math.min(DOTS, Math.ceil(to - 0.5))];
    if (x1 > x0) dots.fill(ink, row * DOTS + x0, row * DOTS + x1);
  }
}
/**
 * All that lies flat in a square of the map, as red, green, blue and how clear it is for every pixel. Not with the shapes of the canvas: those
 * took ten times as long for thousands of triangles, and two next to each other show a line. `x0`, `y0`: its corner, from where the part counts.
 */
export function pixelsOf(
  { ground, soil, clear }: LandPart,
  { x0, y0, sharp }: Part,
): Uint8ClampedArray<ArrayBuffer> {
  sheet ??= new Int32Array(DOTS * DOTS);
  const dots = sheet.fill(-1);
  const k = sharp * (DOTS / PIXELS);
  const [xs, ys] = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let t = 0; t < soil.length; t++) {
    if (Math.max(...clear.subarray(t * 3, t * 3 + 3)) < CLEAR) continue;
    for (let n = 0; n < 3; n++) {
      xs[n] = ((ground[t * 6 + n * 2] as number) - x0) * k;
      ys[n] = ((ground[t * 6 + n * 2 + 1] as number) - y0) * k;
    }
    lays(dots, INKS[SOILS[soil[t] as number] ?? "rock"], xs, ys);
  }
  const out = new Uint8ClampedArray(PIXELS * PIXELS * 4);
  // This runs for 65,000 pixels, so without a list for each of them.
  for (let p = 0; p < PIXELS * PIXELS; p++) {
    const at = (p >> 8) * 2 * DOTS + (p & 255) * 2;
    let r = 0;
    let g = 0;
    let b = 0;
    let many = 0;
    for (let n = 0; n < 4; n++) {
      const ink = dots[at + (n & 1) + (n >> 1) * DOTS] as number;
      if (ink < 0) continue;
      r += ink >> 16;
      g += (ink >> 8) & 255;
      b += ink & 255;
      many++;
    }
    if (many === 0) continue;
    out[p * 4] = r / many;
    out[p * 4 + 1] = g / many;
    out[p * 4 + 2] = b / many;
    out[p * 4 + 3] = (many * 255) / 4;
  }
  return out;
}

/** One land on a map. */
export class LandSquares {
  private readonly tiles: Tiles;
  private isAsked = false;
  constructor(
    readonly known: KnownLand,
    /** Who makes its plan, now. Null: this page. */
    private readonly helps: () => LandHelp | null,
  ) {
    const { reach } = known.land;
    this.tiles = new Tiles(
      (part, at) => this.make(part, at),
      (side, i, j) => {
        const off = (k: number) => Math.max(0, k * side, -(k + 1) * side);
        return off(i) ** 2 + off(j) ** 2 < reach * reach;
      },
    );
  }

  /** As `Tiles.paint`, in places of the world. */
  paint(
    c: CanvasRenderingContext2D,
    look: Look,
    isBusy: boolean,
  ): { made: boolean; missing: boolean } {
    const { middle, reach } = this.known.land;
    const [left, top] = [look.left - middle.x, look.top - middle.y];
    if (left > reach || top > reach || left + look.wide / look.k < -reach)
      return { made: false, missing: false };
    if (top + look.high / look.k < -reach) return { made: false, missing: false };
    if (!this.isReady()) return { made: false, missing: true };
    return this.tiles.paint(c, { ...look, left, top }, isBusy);
  }

  /** The plan takes too long for a picture, so a worker makes it when there is one. */
  private isReady(): boolean {
    const { known } = this;
    const help = this.helps();
    if (known.isPlanned || !help || makerOf(known.land.key) === null) return true;
    if (this.isAsked) return false;
    this.isAsked = true;
    help.ask(
      { land: known.land, of: "plan" },
      (made) => {
        if ("plan" in made) known.takes(made.plan);
        help.rests();
      },
      // Then this page makes it after all.
      () => void known.plan,
    );
    return false;
  }

  private make(part: Part, at: At): HTMLCanvasElement {
    const { el, c } = sheetOf(part);
    const { known } = this;
    const made = known.levels === 0 ? known.far(SMALL) : known.flat(at);
    const { middle } = known.land;
    const [x0, y0] = [part.x0 + middle.x - made.from.x, part.y0 + middle.y - made.from.y];
    const image = c?.createImageData(PIXELS, PIXELS);
    image?.data.set(pixelsOf(made, { ...part, x0, y0 }));
    if (image) c?.putImageData(image, 0, 0);
    return el;
  }
}
