/** What somebody cut goes out of the picture, and nothing else does: see `cutleaves.ts`. In the view itself: `viewleaves.test.ts`. */
import { beforeEach, expect, test } from "vitest";
import { jungleBy, jungleMaker } from "../map/jungle/jungle";
import { type KnownLand, Lands } from "../map/lands";
import { PLANT } from "../map/plants";
import { Paths } from "../play/paths";
import { CutLeaves, hasLow } from "./cutleaves";
import { type Mesh, Packer } from "./gl";
import { listsFor } from "./landhelp";
import { Heaps, HIGH_AT, LEAF_BYTES, LEAF_STEPS, leavesOf, SIZE_AT } from "./leaves";

const SQUARE = 128;
const lands = new Lands();
const jungle: KnownLand = lands.join(jungleBy({ islands: [], thingSeed: 5 }), jungleMaker);
const { middle } = jungle.land;

/** A spot in dense forest, well within its piece. */
function dense() {
  for (let x = 40; x < 4000; x += 8) {
    const isIn = (v: number) => v % SQUARE > 20 && v % SQUARE < SQUARE - 20;
    for (let y = 40; isIn(x) && y < 1000; y += 8) {
      const at = { x: middle.x + x, y: middle.y + y };
      if (isIn(y) && jungle.soil(at.x, at.y) === "dense") return at;
    }
  }
  throw new Error("There is no dense forest");
}
const at = dense();
const lists = listsFor(jungle, {
  level: 0,
  i: Math.floor((at.x - middle.x) / SQUARE),
  j: Math.floor((at.y - middle.y) / SQUARE),
});

/** A card that only keeps what is in each list. */
let uploads: number[];
let bound: Uint8Array | null;
const gl = {
  ARRAY_BUFFER: 1,
  bindBuffer: (_: number, buffer: Uint8Array) => {
    bound = buffer;
  },
  bufferSubData: (_: number, to: number, data: Uint8Array) => {
    bound?.set(data, to);
    uploads.push(data.byteLength);
  },
} as unknown as WebGL2RenderingContext;
const mesh = (all: Uint8Array) =>
  ({ buffer: new Uint8Array(all), from: lists.from }) as unknown as Mesh;
const onCard = (m: Mesh) => m.buffer as unknown as Uint8Array;

/** Every heap in a list: where in the world it is, how high and how wide. */
function heaps(all: Uint8Array) {
  const places = new Float32Array(new Uint8Array(all).buffer);
  return Array.from({ length: all.length / LEAF_BYTES }, (_, k) => ({
    x: lists.from.x + (places[k * 4] as number),
    y: lists.from.y + (places[k * 4 + 1] as number),
    high: (all[k * LEAF_BYTES + HIGH_AT] as number) / LEAF_STEPS,
    size: (all[k * LEAF_BYTES + SIZE_AT] as number) / LEAF_STEPS,
  }));
}

let paths: Paths;
let leaves: Mesh;
let shades: Mesh;
let cut: CutLeaves;
beforeEach(() => {
  [uploads, bound] = [[], null];
  paths = new Paths(lands);
  [leaves, shades] = [mesh(lists.leaves), mesh(lists.shades)];
  cut = new CutLeaves(lists.leafy, [leaves, lists.leaves], [shades, lists.shades]);
});

test("bushes and ferns go where somebody cut, with their shadows, and all the rest stays", () => {
  for (let d = -12; d <= 12; d += 0.5) paths.cut(at.x + d, at.y, 3);
  cut.follows(gl, paths);
  const [before, after] = [heaps(lists.leaves), heaps(onCard(leaves))];
  let gone = 0;
  after.forEach((heap, k) => {
    const was = before[k] as (typeof before)[number];
    const isOn = paths.isCut(heap.x, heap.y);
    if (was.high >= 3) expect(heap).toEqual(was);
    else if (isOn) expect(heap.size).toBe(0);
    else if (Math.abs(heap.y - at.y) > 6 || Math.abs(heap.x - at.x) > 18) {
      expect(heap).toEqual(was);
    }
    if (heap.size === 0) gone++;
    // Only how wide it is changed.
    expect({ ...heap, size: 0 }).toEqual({ ...was, size: 0 });
  });
  expect(gone).toBeGreaterThan(10);
  const bare = heaps(onCard(shades)).filter(({ x, y }) => paths.isCut(x, y));
  expect(bare.length).toBeGreaterThan(5);
  for (const { size } of bare) expect(size).toBe(0);
});

test("the card hears nothing as long as nothing was cut in that piece", () => {
  cut.follows(gl, paths);
  paths.cut(at.x + 900, at.y, 3);
  cut.follows(gl, paths);
  expect(uploads).toEqual([]);
  paths.cut(at.x, at.y, 3);
  cut.follows(gl, paths);
  const { length } = uploads;
  expect(length).toBeGreaterThan(0);
  cut.follows(gl, paths);
  expect(uploads).toHaveLength(length);
});

test("after a night all of it stands there again", () => {
  paths.cut(at.x, at.y, 8);
  cut.follows(gl, paths);
  expect(onCard(leaves)).not.toEqual(lists.leaves);
  paths.clear();
  cut.follows(gl, paths);
  expect(onCard(leaves)).toEqual(new Uint8Array(lists.leaves));
  expect(onCard(shades)).toEqual(new Uint8Array(lists.shades));
});

test("who plays next in the same view has their own paths, also when those changed as often", () => {
  paths.cut(at.x, at.y, 8);
  cut.follows(gl, paths);
  const other = new Paths(lands);
  other.cut(at.x + 900, at.y, 8);
  expect(other.stamp).toBe(paths.stamp);
  cut.follows(gl, other);
  expect(onCard(leaves)).toEqual(new Uint8Array(lists.leaves));
  cut.follows(gl, paths);
  expect(onCard(leaves)).not.toEqual(lists.leaves);
});

test("a palm on the beach keeps its shadow when somebody cuts below it", () => {
  const [grown, under] = [new Heaps(), new Packer()];
  leavesOf(PLANT.beachpalm, 10, 10, 0.5, grown, under);
  leavesOf(PLANT.bush, 10, 10, 0.5, grown, under);
  const [crowns, dark] = [grown.done(), under.done()];
  const [onTop, below] = [mesh(crowns), mesh(dark)];
  const { x, y } = lists.from;
  const box = { x0: x, y0: y, x1: x + 20, y1: y + 20 };
  const beach = new CutLeaves(box, [onTop, crowns], [below, dark]);
  paths.cut(x + 10, y + 10, 12);
  beach.follows(gl, paths);
  const left = (m: Mesh) => heaps(onCard(m)).filter(({ size }) => size > 0).length;
  // Of the palm its crown and its shadow. Of the bush nothing.
  expect([left(onTop), left(below)]).toEqual([1, 1]);
});

test("from further away there are no bushes to take out", () => {
  expect([0, 1, 2, 3, Number.POSITIVE_INFINITY].map(hasLow)).toEqual([
    true,
    true,
    false,
    false,
    false,
  ]);
  // A piece of level 2 has nothing that is this low.
  const far = listsFor(jungle, { level: 2, i: 1, j: 1 });
  expect(heaps(far.leaves).every(({ high }) => high >= 3)).toBe(true);
});
