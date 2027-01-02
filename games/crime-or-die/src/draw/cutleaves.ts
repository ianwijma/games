/**
 * Takes what somebody cut out of the picture: bushes, ferns and what climbs over them, never a tree. Which dots of a land are cut is in
 * `play/paths.ts`, and how a forest gets on the card in `viewlands.ts`.
 *
 * A heap of leaves that is gone gets no size, right where it stands on the card. So nothing is made again for a cut, and after a night the
 * same heaps have their size back.
 */
import type { Paths } from "../play/paths";
import type { Mesh } from "./gl";
import { HIGH_AT, LEAF_BYTES, LEAF_STEPS, SIZE_AT } from "./leaves";

/** Metres: what is this high belongs to a tree. */
const TREE = 3;
/** A heap goes when this part of the way from its middle to its edge is cut, to any side. Less of it may hang over a path. */
const PART = 0.6;
/** From this level on a piece has no bushes. */
const ROUGH = 2;

/** One list of leaves on the card, and the low ones of it here. */
class Low {
  /** A copy of the last part of the list: the highest come first in there. */
  private readonly bytes: Uint8Array<ArrayBuffer>;
  private readonly places: Float32Array;
  private readonly sizes: Uint8Array;
  private readonly first: number;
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
  trims(gl: WebGL2RenderingContext, paths: Paths) {
    const { bytes, places, sizes, mesh } = this;
    let [from, to] = [bytes.length, 0];
    for (let k = 0; k < sizes.length; k++) {
      const at = k * LEAF_BYTES;
      const size = sizes[k] as number;
      const x = mesh.from.x + (places[at / 4] as number);
      const y = mesh.from.y + (places[at / 4 + 1] as number);
      const r = (size / LEAF_STEPS / 2) * PART;
      const isGone =
        paths.isCut(x, y) ||
        paths.isCut(x - r, y) ||
        paths.isCut(x + r, y) ||
        paths.isCut(x, y - r) ||
        paths.isCut(x, y + r);
      const now = isGone ? 0 : size;
      if (bytes[at + SIZE_AT] === now) continue;
      bytes[at + SIZE_AT] = now;
      [from, to] = [Math.min(from, at), at + LEAF_BYTES];
    }
    if (to === 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, this.first + from, bytes.subarray(from, to));
  }
}

/** All that is low in one piece of a land, and the shadows below it. */
export class CutLeaves {
  private readonly lists: readonly Low[];
  private stamp = 0;
  private changes = 0;
  constructor(
    /** Where in the world that is. */
    private readonly box: { x0: number; y0: number; x1: number; y1: number },
    ...lists: readonly (readonly [mesh: Mesh, bytes: Uint8Array])[]
  ) {
    this.lists = lists.map(([mesh, bytes]) => new Low(mesh, bytes));
  }
  /** In every picture that it is in. Only after something was cut there it does any work. */
  follows(gl: WebGL2RenderingContext, paths: Paths) {
    if (this.stamp === paths.stamp) return;
    this.stamp = paths.stamp;
    const changes = paths.changesIn(this.box);
    if (this.changes === changes) return;
    this.changes = changes;
    for (const low of this.lists) low.trims(gl, paths);
  }
}
/** Whether a piece of that level has anything low in it. */
export const hasLow = (level: number): boolean => level < ROUGH;
