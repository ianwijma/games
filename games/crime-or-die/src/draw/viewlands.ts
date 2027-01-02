/**
 * The lands beside the city, as far as somebody looks at them. What a land is: `map/land.ts`. It works on `shores` of the view.
 *
 * **First rough, then sharp.** All of a land lies there as it looks from far away, and the pieces that are close by come over it, a few in
 * every picture. So there is never a hole where a piece is not ready. What nobody sees for a while goes away again.
 *
 * In a world with only the city this does nothing.
 */
import { HANGS, type LandPart, SOILS, type Soil, SQUARE } from "../map/land";
import type { KnownLand } from "../map/lands";
import { SPOT, SPOT_STRIDE, type SpotName } from "../map/types";
import { type Bounds, boundsIn, dropMesh, type Hills, makeMesh, Packer } from "./gl";
import { fillSheet } from "./hillsheet";
import type { Prop } from "./palette";
import { SPOT_PROPS } from "./props";
import { Solids } from "./solids";
import { SURFACE } from "./surfaces";
import { GROUND_FIELDS, SOLID_FIELDS } from "./viewfields";
import type { DrawnLand, DrawnPart, Viewed } from "./viewstate";

const LOOK: Readonly<Record<Soil, number>> = {
  ...{ shallow: SURFACE.shallow, sand: SURFACE.sand },
  ...{ grass: SURFACE.meadow, rock: SURFACE.rock },
};
const PROPS = (Object.keys(SPOT) as SpotName[]).map((name): Prop => SPOT_PROPS[name]);
const NO_ZONE = 255;
/** From fewer metres in a pixel than this there are pieces, and from more of them on a land is rough. */
const [CLOSE, ROUGH] = [0.6, 4];
/** So many new pieces in one picture, of all lands together, and how many pictures one stays that nobody sees. So does a whole land. */
const [AT_ONCE, STAYS] = [2, 120];

/** Puts a part of a land on the card. `high`: how high the ground is at a place of that land in the world. */
function lay(me: Viewed, known: KnownLand, part: LandPart, hills: Hills): DrawnPart {
  const { gl } = me;
  const { from } = part;
  const flat = new Packer();
  for (let k = 0; k < part.clear.length; k++) {
    flat.f(part.ground[k * 2] as number, part.ground[k * 2 + 1] as number);
    const soil = SOILS[part.soil[Math.floor(k / 3)] as number] ?? "rock";
    flat.b(LOOK[soil], NO_ZONE, part.clear[k] as number, 0);
  }
  const boxes = new Solids((x, y) => known.high(from.x + x, from.y + y));
  for (let s = 0; s < part.spotKind.length; s++) {
    const at = (k: number) => part.spots[s * SPOT_STRIDE + k] as number;
    const dice = Math.abs(at(0) * 0.137 + at(1) * 0.291) % 1;
    const prop = PROPS[part.spotKind[s] as number];
    prop?.solids?.(boxes.at(at(0), at(1), at(2), at(3), at(4)), dice);
  }
  const ground = makeMesh(gl, flat.done(), GROUND_FIELDS, undefined, from);
  const solids = makeMesh(gl, boxes.out.done(), SOLID_FIELDS, me.kit.box, from);
  for (const mesh of [ground, solids]) mesh.hills = hills;
  // Where all of that is in the world, to leave out what is not on the screen.
  const all: Bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const b of [boundsIn(flat.done(), 12), boundsIn(boxes.out.done(), 44)]) {
    [all.x0, all.y0] = [Math.min(all.x0, b.x0), Math.min(all.y0, b.y0)];
    [all.x1, all.y1] = [Math.max(all.x1, b.x1), Math.max(all.y1, b.y1)];
  }
  const bounds = {
    ...{ x0: from.x + all.x0 - HANGS, y0: from.y + all.y0 - HANGS },
    ...{ x1: from.x + all.x1 + HANGS, y1: from.y + all.y1 + HANGS },
  };
  return { ground: { mesh: ground, bounds }, solids: { mesh: solids, bounds }, used: 0 };
}
function drop(me: Viewed, part: DrawnPart) {
  for (const { mesh } of [part.ground, part.solids]) dropMesh(me.gl, mesh);
}
function dropLand(me: Viewed, key: string, { hills, far, pieces }: DrawnLand) {
  me.gl.deleteTexture(hills.sheet);
  for (const part of [...(far ? [far.part] : []), ...pieces.values()]) drop(me, part);
  me.shores.lands.delete(key);
}
/** Forgets all of them, for another city. */
export function dropLands(me: Viewed) {
  const { shores } = me;
  for (const [key, drawn] of shores.lands) dropLand(me, key, drawn);
  [shores.seen, shores.hills] = [[], undefined];
}

/** What there is of a land on the card. Its hills come first: whoever stands there needs those too. */
function drawnOf(me: Viewed, known: KnownLand): DrawnLand {
  const { gl, shores } = me;
  const old = shores.lands.get(known.land.key);
  if (old) return old;
  const sheet = gl.createTexture();
  const terrain = known.plan.hills;
  gl.activeTexture(gl.TEXTURE2);
  fillSheet(gl, sheet, terrain);
  // `Frame` takes it that those of the city are still there.
  gl.bindTexture(gl.TEXTURE_2D, me.kit.landSheet);
  const hills = { from: known.land.middle, terrain, sheet };
  const made: DrawnLand = { hills, far: null, pieces: new Map(), used: 0 };
  shores.lands.set(known.land.key, made);
  return made;
}

/** Looks up what of the other lands is on the screen, and makes what is missing. `mpp`: metres in a pixel. */
export function findLands(me: Viewed, view: Bounds, mpp: number) {
  const { shores, patches, camera } = me;
  const all = shores.world?.all;
  // Only the city: then there never was anything of this either.
  if (!all?.length) return;
  [shores.seen, shores.hills] = [[], undefined];
  let [closest, left] = [Infinity, me.spare === Infinity ? Infinity : AT_ONCE];
  for (const known of all) {
    const { middle, reach } = known.land;
    if (middle.x + reach < view.x0 || middle.x - reach > view.x1) continue;
    if (middle.y + reach < view.y0 || middle.y - reach > view.y1) continue;
    const drawn = drawnOf(me, known);
    drawn.used = patches.frame;
    const away = Math.hypot(middle.x - camera.x, middle.y - camera.y) - reach;
    if (away < closest) [closest, shores.hills] = [away, drawn.hills];
    const rough = mpp > ROUGH;
    if (drawn.far?.rough !== rough) {
      if (drawn.far) drop(me, drawn.far.part);
      // As sharp as it has to be for the closest look of that kind. So it does not depend on where somebody came from.
      const part = lay(me, known, known.far(rough ? ROUGH : CLOSE), drawn.hills);
      drawn.far = { rough, part };
    }
    shores.seen.push(drawn.far.part);
    if (mpp > CLOSE) continue;
    const [i0, i1] = [view.x0 - middle.x - HANGS, view.x1 - middle.x + HANGS].map(
      (v) => v / SQUARE,
    );
    const [j0, j1] = [view.y0 - middle.y - HANGS, view.y1 - middle.y + HANGS].map(
      (v) => v / SQUARE,
    );
    const missing: { i: number; j: number; far: number }[] = [];
    for (let i = Math.floor(i0 as number); i <= Math.floor(i1 as number); i++) {
      for (let j = Math.floor(j0 as number); j <= Math.floor(j1 as number); j++) {
        // Open sea: nothing of this land can be there.
        if (Math.hypot(i + 0.5, j + 0.5) * SQUARE > reach + SQUARE) continue;
        const own = drawn.pieces.get(`${i} ${j}`);
        if (own) {
          own.used = patches.frame;
          shores.seen.push(own);
          continue;
        }
        const dx = middle.x + (i + 0.5) * SQUARE - camera.x;
        const dy = middle.y + (j + 0.5) * SQUARE - camera.y;
        missing.push({ i, j, far: dx * dx + dy * dy });
      }
    }
    // What is closest comes first.
    missing.sort((a, b) => a.far - b.far);
    for (const { i, j } of missing) {
      if (left-- <= 0) break;
      const own = lay(me, known, known.piece({ level: 0, i, j }), drawn.hills);
      own.used = patches.frame;
      drawn.pieces.set(`${i} ${j}`, own);
      shores.seen.push(own);
    }
  }
  const isOld = ({ used }: { used: number }) => used <= patches.frame - STAYS;
  for (const [name, drawn] of shores.lands) {
    if (isOld(drawn)) dropLand(me, name, drawn);
    else {
      for (const [key, part] of drawn.pieces) {
        if (!isOld(part)) continue;
        drop(me, part);
        drawn.pieces.delete(key);
      }
    }
  }
}
