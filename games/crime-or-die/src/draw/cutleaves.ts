/**
 * Takes what somebody cut out of the picture: bushes, ferns and what climbs over them, never a tree. Which dots of a land are cut is in
 * `play/paths.ts`, and how a forest gets on the card in `viewlands.ts`.
 *
 * A heap of leaves that is gone gets no size, right where it stands on the card. So nothing is made again for a cut, and after a night the
 * same heaps have their size back. Somebody who walks cuts a few times a second, so it only looks at what stands round the new dots.
 */
import { squareKey } from "../map/num";
import { DOT, type Patch, type Paths } from "../play/paths";
import type { Bounds, Mesh } from "./gl";
import { COLOUR_AT, HIGH_AT, LEAF_BYTES, LEAF_STEPS, OF_TREE, SIZE_AT } from "./leaves";

/** Metres: what is this high belongs to a tree. */
const TREE = 3;
/** A heap goes when this part of the way from its middle to its edge is cut, to any side. Less of it may hang over a path. */
const PART = 0.6;
/** From this level on a piece has no bushes. */
const ROUGH = 2;
/** Metres to one side of a cell in which heaps are filed. None reaches further than that for a cut: the widest is 6.2 m. */
const CELL = 4;
/** With more heaps than this at once all of them go to the card in one go. */
const FEW = 24;

/** One list of leaves on the card, and the low ones of it here. */
class Low {
  /** A copy of the last part of the list: the highest come first in there. */
  private readonly bytes: Uint8Array<ArrayBuffer>;
  private readonly places: Float32Array;
  private readonly sizes: Uint8Array;
  /** Where that part begins in the list. */
  private readonly first: number;
  /** Which heaps stand in a cell. Made with the first cut: most pieces never have one. */
  private cells: Map<number, number[]> | null = null;
  constructor(
    private readonly mesh: Mesh,
    all: Uint8Array,
  ) {
    let first = 0;
    while (first < all.length && (all[first + HIGH_AT] as number) >= TREE * LEAF_STEPS) {
      first += LEAF_BYTES;
    }
    this.first = first;
    this.bytes = new Uint8Array(all.subarray(first));
    this.places = new Float32Array(this.bytes.buffer);
    this.sizes = Uint8Array.from({ length: this.bytes.length / LEAF_BYTES }, (_, k) => {
      return this.bytes[k * LEAF_BYTES + SIZE_AT] as number;
    });
  }
  /** Where in the world a heap stands. */
  private at(k: number): [x: number, y: number] {
    const { from } = this.mesh;
    const at = (k * LEAF_BYTES) / 4;
    return [from.x + (this.places[at] as number), from.y + (this.places[at + 1] as number)];
  }
  private filed(): Map<number, number[]> {
    if (this.cells) return this.cells;
    const cells = new Map<number, number[]>();
    for (let k = 0; k < this.sizes.length; k++) {
      const [x, y] = this.at(k);
      const key = squareKey(Math.floor(x / CELL), Math.floor(y / CELL));
      const own = cells.get(key);
      if (own) own.push(k);
      else cells.set(key, [k]);
    }
    this.cells = cells;
    return cells;
  }

  /** Those dots are cut, in the world. `isCut` knows all others too. */
  trims(gl: WebGL2RenderingContext, dots: readonly (readonly [number, number])[], isCut: IsCut) {
    const cells = this.filed();
    const looked = new Set<number>();
    const gone: number[] = [];
    for (const [x, y] of dots) {
      const [i, j] = [Math.floor(x / CELL), Math.floor(y / CELL)];
      for (let n = 0; n < 9; n++) {
        const key = squareKey(i + (n % 3) - 1, j + Math.floor(n / 3) - 1);
        if (looked.has(key)) continue;
        looked.add(key);
        for (const k of cells.get(key) ?? []) {
          if (this.bytes[k * LEAF_BYTES + SIZE_AT] === 0 || !this.isOn(k, isCut)) continue;
          this.bytes[k * LEAF_BYTES + SIZE_AT] = 0;
          gone.push(k);
        }
      }
    }
    this.tells(gl, gone);
  }
  private isOn(k: number, isCut: IsCut): boolean {
    if (this.bytes[k * LEAF_BYTES + COLOUR_AT] === OF_TREE) return false;
    const [x, y] = this.at(k);
    const r = ((this.sizes[k] as number) / LEAF_STEPS / 2) * PART;
    return isCut(x, y) || isCut(x - r, y) || isCut(x + r, y) || isCut(x, y - r) || isCut(x, y + r);
  }
  /** All of it stands there again. */
  grows(gl: WebGL2RenderingContext) {
    const back: number[] = [];
    this.sizes.forEach((size, k) => {
      if (this.bytes[k * LEAF_BYTES + SIZE_AT] === size) return;
      this.bytes[k * LEAF_BYTES + SIZE_AT] = size;
      back.push(k);
    });
    this.tells(gl, back);
  }
  private tells(gl: WebGL2RenderingContext, heaps: readonly number[]) {
    if (heaps.length === 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh.buffer);
    const sends = (from: number, to: number) => {
      const part = this.bytes.subarray(from * LEAF_BYTES, to * LEAF_BYTES);
      gl.bufferSubData(gl.ARRAY_BUFFER, this.first + from * LEAF_BYTES, part);
    };
    if (heaps.length > FEW) sends(0, this.sizes.length);
    else for (const k of heaps) sends(k, k + 1);
  }
}
type IsCut = (x: number, y: number) => boolean;

/** All that is low in one piece of a land, and the shadows below it. */
export class CutLeaves {
  private readonly lists: readonly Low[];
  private paths: Paths | null = null;
  private stamp = 0;
  private clears = 0;
  /** How many dots of each piece of the land are out of the picture. */
  private readonly done = new Map<Patch, number>();
  constructor(
    /** Where in the world that is. */
    private readonly box: Bounds,
    ...lists: readonly (readonly [mesh: Mesh, bytes: Uint8Array])[]
  ) {
    this.lists = lists.map(([mesh, bytes]) => new Low(mesh, bytes));
  }
  /** In every picture that it is in. Only after something was cut there it does any work. */
  follows(gl: WebGL2RenderingContext, paths: Paths) {
    const isSame = this.paths === paths;
    if (isSame && this.stamp === paths.stamp) return;
    this.stamp = paths.stamp;
    // Another town can have the same numbers: when somebody else begins to play in this view.
    if (!isSame || this.clears !== paths.clears) {
      [this.paths, this.clears] = [paths, paths.clears];
      if (this.done.size > 0) for (const low of this.lists) low.grows(gl);
      this.done.clear();
    }
    const fresh: [number, number][] = [];
    const { x0, y0, x1, y1 } = this.box;
    for (const { patch, x, y } of paths.patchesIn(this.box)) {
      for (let n = this.done.get(patch) ?? 0; n < patch.dots.length; n++) {
        const [px, py] = patch.middleOf(patch.dots[n] as number);
        const at: [number, number] = [x + px, y + py];
        // A piece of the land can have much that is far away from here.
        const isNear = at[0] > x0 - DOT && at[0] < x1 + DOT && at[1] > y0 - DOT && at[1] < y1 + DOT;
        if (isNear) fresh.push(at);
      }
      this.done.set(patch, patch.dots.length);
    }
    if (fresh.length === 0) return;
    for (const low of this.lists) low.trims(gl, fresh, (x, y) => paths.isCut(x, y));
  }
}
/** Whether a piece of that level has anything low in it. */
export const hasLow = (level: number): boolean => level < ROUGH;
