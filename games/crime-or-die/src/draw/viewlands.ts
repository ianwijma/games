/**
 * The lands beside the city, as far as somebody looks at them. What a land is: `map/land.ts`. It works on `shores` of the view.
 *
 * **First rough, then sharp.** All of a land lies there as it looks from far away, and the pieces that are close by come over it, a few in
 * every picture. So there is never a hole where a piece is not ready. What nobody sees for a while goes away again.
 *
 * In a world with only the city this does nothing.
 */
import { HANGS, type LandPart, SQUARE } from "../map/land";
import type { KnownLand } from "../map/lands";
import { type Bounds, dropMesh, type Hills, makeMesh } from "./gl";
import { fillSheet } from "./hillsheet";
import { listsOfPart } from "./landlists";
import { GROUND_FIELDS, LEAF_FIELDS, SOLID_FIELDS } from "./viewfields";
import type { DrawnLand, DrawnPart, Viewed } from "./viewstate";

/** From fewer metres in a pixel than this there are pieces, and from more of them on a land is rough. */
const [CLOSE, ROUGH] = [0.6, 4];
/** So many new pieces in one picture, of all lands together, and how many pictures one stays that nobody sees. So does a whole land. */
const [AT_ONCE, STAYS] = [2, 120];

/** Puts a part of a land on the card. */
function lay(me: Viewed, known: KnownLand, part: LandPart, hills: Hills): DrawnPart {
  const { gl, kit } = me;
  const lists = listsOfPart(part, (x, y) => known.high(x, y));
  const { from, bounds, leafy } = lists;
  const ground = makeMesh(gl, lists.ground, GROUND_FIELDS, undefined, from);
  const solids = makeMesh(gl, lists.solids, SOLID_FIELDS, kit.box, from);
  const leaves = makeMesh(gl, lists.leaves, LEAF_FIELDS, kit.square, from);
  const shades = makeMesh(gl, lists.shades, LEAF_FIELDS, kit.square, from);
  for (const mesh of [ground, solids, leaves, shades]) mesh.hills = hills;
  return {
    ...{ ground: { mesh: ground, bounds }, solids: { mesh: solids, bounds } },
    ...{ leaves: { mesh: leaves, bounds: leafy }, shades: { mesh: shades, bounds: leafy } },
    used: 0,
  };
}
function drop(me: Viewed, { ground, solids, leaves, shades }: DrawnPart) {
  for (const { mesh } of [ground, solids, leaves, shades]) dropMesh(me.gl, mesh);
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
  const until = performance.now() + me.spare;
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
      // One always comes, or a slow device never gets there. The next one only when this picture still has time for it.
      if (left <= 0 || (left < AT_ONCE && performance.now() > until)) break;
      left--;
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
