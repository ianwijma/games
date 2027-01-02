/**
 * All that lies flat: the sea, the land, the streets and what is painted on them. **It has no depth. What is painted later lies on top,** so
 * the order of `GROUND` is what the city looks like, and this list is the only place that says it. Swap two of them and
 * `frames.test.ts` or `viewmoments.test.ts` is red.
 *
 * - **Which shaders are on:** those that the last one began. `sea` begins those of the ground, and all up to `fences` count on that. From
 *   `courts` on each begins its own. So what comes between the first ones begins its shaders, and then those of the ground again.
 * - Each finds the depth off and see-through colours on, and leaves it like that. `torn` is the only one that needs some depth.
 * - **The car park they are in is still that of the picture before.** `enliven` puts the new one in `indoors`, and that comes after all
 *   this. So `begin` tells the ground the old one, and the houses the new one. It always did. Do not put it in the `Frame` to "repair" that.
 */
import type { Middle } from "../map/middle";
import { numberOf } from "../map/settings";
import { RIDES } from "./enliven";
import type { Frame, Pass } from "./frame";
import type { Bounds } from "./gl";
import { holeMesh, holesIn } from "./pierholes";
import { findLands } from "./viewlands";
import type { Viewed } from "./viewstate";
import { wakesOf } from "./water";

/** Too far away for small things: fences, and the containers in the harbour, are painted on the ground. */
const isFar = ({ camera, look }: Viewed, f: Frame): boolean =>
  !f.on("show-things") || camera.height > numberOf(look, "detail-distance");

const sea: Pass = (me, f) => {
  const { view, water } = f;
  me.drawn.waves.tell(f.begin(me.kit.programs.ground), water, view, me.camera.height, f.spot);
  fillSea(me, view, f.middle);
  f.triangles(me.drawn.sea);
};
/** It is as big as the screen. */
function fillSea(me: Viewed, view: Bounds, from: Middle) {
  const data = new ArrayBuffer(6 * 12);
  const f = new Float32Array(data);
  const b = new Uint8Array(data);
  const points = [
    [view.x0, view.y0],
    [view.x1, view.y0],
    [view.x1, view.y1],
    [view.x0, view.y0],
    [view.x1, view.y1],
    [view.x0, view.y1],
  ];
  points.forEach(([x, y], i) => {
    f[i * 3] = (x as number) - from.x;
    f[i * 3 + 1] = (y as number) - from.y;
    b.set([0, 255, 255, 0], i * 12 + 8);
  });
  me.drawn.sea.from = from;
  me.gl.bindBuffer(me.gl.ARRAY_BUFFER, me.drawn.sea.buffer);
  me.gl.bufferSubData(me.gl.ARRAY_BUFFER, 0, data);
}

/** What a bridge has in the water lies under the land, so it never comes over a street. */
const banks: Pass = (me, f) => {
  if (me.laid.bridges && f.faint > 0) f.layer([me.laid.bridges.banks]);
};
const coasts: Pass = (me, f) => f.layer(me.laid.coasts);
/** The lands beside the city. None of them comes near it, so it does not matter what of the two is first. */
const lands: Pass = (me, f) => {
  findLands(me, f.view, f.mpp);
  f.layer(me.shores.seen.map((p) => p.ground));
};
/** Dunes and rough grass behind some of the beaches. */
const bays: Pass = (me, f) => f.layer(me.laid.bays);
/** What is below the deck of a pier: under everything that lies higher, or you see one pier through another one. */
const piers: Pass = (me, f) => f.layer(me.laid.piers);
/** Asphalt under the hills. */
const hills: Pass = (me, f) => f.layer(me.laid.hills);
const blocks: Pass = (me, f) => f.layer(me.laid.blocks);
const lots: Pass = (me, f) => f.layer(me.laid.lots);
const paths: Pass = (me, f) => f.layer(me.laid.paths);
/** A fence is 0.3 m wide: with fewer than one pixel per two metres it only costs time. */
const marks: Pass = (me, f) => {
  if (f.mpp < 2) f.layer(me.laid.marks);
};
const fences: Pass = (me, f) => {
  if (f.mpp < 2 && isFar(me, f)) f.layer(me.laid.fences);
};

const courts: Pass = (me, f) => {
  const { gl } = me;
  const far = isFar(me, f);
  const lines = f.begin(me.kit.programs.field);
  gl.uniform1f(lines.at("uFar"), far && f.on("show-things") ? 1 : 0);
  for (const l of me.laid.fields) if (f.visible(l.bounds)) f.copies(l.mesh, me.kit.square.count);
};
const roads: Pass = (me, f) => {
  if (f.on("show-markings")) {
    f.begin(me.kit.programs.road);
    if (me.laid.bridges) f.layer([me.laid.bridges.coastRoads]);
    f.layer(me.laid.roads);
    f.layer(me.laid.tracks);
  }
};
/** Dirt roads, over the avenues that they were. */
const trails: Pass = (me, f) => {
  if (me.laid.trails.length > 0) {
    f.begin(me.kit.programs.ground);
    f.layer(me.laid.trails);
  }
};
/** Holes in piers, and the planks beside them. */
const torn: Pass = (me, f) => {
  const { gl, camera, play } = me;
  const { view, floor } = f;
  const planks = play && floor >= 0 && camera.height < RIDES ? play.town.ground.torn : null;
  const holes = planks ? holesIn(planks, view) : [];
  if (play && planks && holes.length > 0) {
    const { ground: under } = play.town;
    const { wakePack } = me.drawn;
    // From where the decks count that are round them, or the grain of the wood would not go on.
    wakePack.from = me.laid.paths[0]?.mesh.from ?? f.middle;
    const open = holeMesh(wakePack, holes, planks, (x, y) => under.isRiver(x, y));
    me.refill(me.drawn.torn, wakePack, 12);
    f.begin(me.kit.programs.ground);
    f.triangles(me.drawn.torn, 0, open);
    // On top of that the shallow water along the coast, only where the holes are: their depth says where that is.
    gl.enable(gl.DEPTH_TEST);
    gl.clearDepth(0);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(0, 64);
    gl.depthFunc(gl.ALWAYS);
    gl.colorMask(false, false, false, false);
    f.triangles(me.drawn.torn, 0, open);
    gl.colorMask(true, true, true, true);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.depthMask(false);
    gl.depthFunc(gl.LESS);
    f.layer(me.laid.coasts);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    f.triangles(me.drawn.torn, open, me.drawn.torn.count - open);
  }
};
/** What boats leave behind on the water, and the waves of the weather. */
const wakes: Pass = (me, f) => {
  const { camera, play } = me;
  const { view, water } = f;
  if (water && water.crests.length > 1 && camera.height < RIDES && play) {
    // A bridge hides what goes on below it, and a wake that runs up a beach is gone.
    const { ground: under } = play.town;
    const decks = me.flow?.decks;
    const bridged = (decks?.near(camera.x, camera.y, camera.height * 1.2).length ?? 0) > 0;
    const wet = (x: number, y: number) =>
      under.wet(x, y) && !(bridged && decks?.over(x, y) !== null);
    const { wakePack } = me.drawn;
    wakePack.from = f.middle;
    wakesOf(wakePack, water, view, wet);
    me.refill(me.drawn.washes, wakePack, 12);
    f.begin(me.kit.programs.ground);
    f.triangles(me.drawn.washes);
  }
};
const bridges: Pass = (me, f) => {
  if (me.laid.bridges && f.faint > 0) {
    f.begin(me.kit.programs.ground);
    f.layer([me.laid.bridges.decks]);
    if (f.on("show-markings")) {
      f.begin(me.kit.programs.road);
      f.layer([me.laid.bridges.lines]);
    }
  }
};

export const GROUND: readonly Pass[] = [
  sea,
  banks,
  coasts,
  lands,
  bays,
  piers,
  hills,
  blocks,
  lots,
  paths,
  marks,
  fences,
  courts,
  roads,
  trails,
  torn,
  wakes,
  bridges,
];
