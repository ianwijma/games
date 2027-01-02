/**
 * The lands beside the city, as far as somebody looks at them. What a land is: `map/land.ts`. It works on `shores` of the view.
 *
 * **First rough, then sharp.** A land is there at once as it looks from far away, and the pieces that are close by come over it, a few in
 * every picture. So there is never a hole where a piece is not ready. What nobody sees for a while goes away again.
 *
 * A big land has pieces of many levels (`levels` of its maker): the further away the camera, the bigger and the less sharp they are. So
 * there are never more than some dozens of them on a screen, from one street up to all of it.
 *
 * In a world with only the city this does nothing.
 */
import { HANGS, type LandPart, SQUARE, type Square } from "../map/land";
import type { KnownLand } from "../map/lands";
import { type Bounds, dropMesh, type Hills, makeMesh } from "./gl";
import { fillSheet } from "./hillsheet";
import { listsOfPart } from "./landlists";
import { GROUND_FIELDS, LEAF_FIELDS, SOLID_FIELDS } from "./viewfields";
import type { DrawnLand, DrawnPart, Viewed } from "./viewstate";

/** From fewer metres in a pixel than this there are pieces, and from more of them on a land is rough. For one without levels. */
const [CLOSE, ROUGH] = [0.6, 4];
/** Up to so many metres in a pixel a big land has pieces of level 0. Each next level is for twice as many. */
const SHARP = 0.3;
/** So many new pieces in one picture, of all lands together, and how many pictures one stays that nobody sees. So does a whole land. */
const [AT_ONCE, STAYS] = [2, 120];

/** Puts a part of a land on the card. */
function lay(me: Viewed, known: KnownLand, part: LandPart, hills: Hills, level = 0): DrawnPart {
  const { gl, kit } = me;
  const lists = listsOfPart(part, (x, y) => known.high(x, y), level);
  const { from, bounds, leafy } = lists;
  const ground = makeMesh(gl, lists.ground, GROUND_FIELDS, undefined, from);
  const solids = makeMesh(gl, lists.solids, SOLID_FIELDS, kit.box, from);
  const leaves = makeMesh(gl, lists.leaves, LEAF_FIELDS, kit.square, from);
  const shades = makeMesh(gl, lists.shades, LEAF_FIELDS, kit.square, from);
  for (const mesh of [ground, solids, leaves, shades]) mesh.hills = hills;
  return {
    ...{ ground: { mesh: ground, bounds }, solids: { mesh: solids, bounds } },
    ...{ leaves: { mesh: leaves, bounds: leafy }, shades: { mesh: shades, bounds: leafy } },
    ...{ level, used: 0 },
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

/** How a land looks from far away. */
function farOf(me: Viewed, known: KnownLand, drawn: DrawnLand, rough: boolean): DrawnPart {
  if (drawn.far?.rough === rough) return drawn.far.part;
  if (drawn.far) drop(me, drawn.far.part);
  // As sharp as it has to be for the closest look of that kind. So it does not depend on where somebody came from.
  const part = lay(me, known, known.far(rough ? ROUGH : CLOSE), drawn.hills, Infinity);
  drawn.far = { rough, part };
  return part;
}

/** How much of a picture is left for new pieces. */
interface Spare {
  left: number;
  readonly until: number;
}
/** The pieces of one level on the screen, those that are still missing too: as many of those are made as fit in this picture. */
function piecesOf(
  me: Viewed,
  known: KnownLand,
  drawn: DrawnLand,
  { view, level, more, spare }: { view: Bounds; level: number; more: number; spare: Spare },
): { all: DrawnPart[]; isWhole: boolean } {
  const { patches, camera } = me;
  const { middle, reach } = known.land;
  const size = SQUARE * 2 ** level;
  const cell = (v: number) => Math.floor(v / size);
  const keyOf = ({ i, j }: Square) => (known.levels ? `${level}: ${i} ${j}` : `${i} ${j}`);
  const all: DrawnPart[] = [];
  const missing: (Square & { far: number })[] = [];
  for (let i = cell(view.x0 - middle.x - more); i <= cell(view.x1 - middle.x + more); i++) {
    for (let j = cell(view.y0 - middle.y - more); j <= cell(view.y1 - middle.y + more); j++) {
      // Open sea: nothing of this land can be there.
      const off = (k: number) => Math.max(0, k * size, -(k + 1) * size);
      if (Math.hypot(off(i), off(j)) > reach) continue;
      const own = drawn.pieces.get(keyOf({ level, i, j }));
      if (own) {
        own.used = patches.frame;
        all.push(own);
        continue;
      }
      const dx = middle.x + (i + 0.5) * size - camera.x;
      const dy = middle.y + (j + 0.5) * size - camera.y;
      missing.push({ level, i, j, far: dx * dx + dy * dy });
    }
  }
  // What is closest comes first.
  missing.sort((a, b) => a.far - b.far);
  let made = 0;
  for (const at of missing) {
    // One always comes, or a slow device never gets there. The next one only when this picture still has time for it.
    if (spare.left <= 0 || (spare.left < AT_ONCE && performance.now() > spare.until)) break;
    spare.left--;
    made++;
    const own = lay(me, known, known.piece(at), drawn.hills, level);
    own.used = patches.frame;
    drawn.pieces.set(keyOf(at), own);
    all.push(own);
  }
  return { all, isWhole: made === missing.length };
}

/** Looks up what of the other lands is on the screen, and makes what is missing. `mpp`: metres in a pixel. */
export function findLands(me: Viewed, view: Bounds, mpp: number) {
  const { shores, patches, camera } = me;
  const all = shores.world?.all;
  // Only the city: then there never was anything of this either.
  if (!all?.length) return;
  [shores.seen, shores.hills] = [[], undefined];
  let closest = Infinity;
  const spare: Spare = {
    left: me.spare === Infinity ? Infinity : AT_ONCE,
    until: performance.now() + me.spare,
  };
  for (const known of all) {
    const { middle, reach } = known.land;
    if (middle.x + reach < view.x0 || middle.x - reach > view.x1) continue;
    if (middle.y + reach < view.y0 || middle.y - reach > view.y1) continue;
    const drawn = drawnOf(me, known);
    drawn.used = patches.frame;
    const away = Math.hypot(middle.x - camera.x, middle.y - camera.y) - reach;
    if (away < closest) [closest, shores.hills] = [away, drawn.hills];
    const { levels } = known;
    if (levels === 0) {
      shores.seen.push(farOf(me, known, drawn, mpp > ROUGH));
      if (mpp > CLOSE) continue;
      shores.seen.push(...piecesOf(me, known, drawn, { view, level: 0, more: HANGS, spare }).all);
      continue;
    }
    let level = 0;
    while (level < levels && mpp > SHARP * 2 ** level) level++;
    if (level === levels) {
      shores.seen.push(farOf(me, known, drawn, true));
      continue;
    }
    // Only what stands there hangs over the edge of its square, and from high above nothing stands there.
    const own = piecesOf(me, known, drawn, { view, level, more: level < 3 ? HANGS : 0, spare });
    if (!own.isWhole) {
      // Under what is missing lies what there is of it already, from another height too. The sharpest of that on top.
      const others = [...drawn.pieces.values()].filter((p) => p.level !== level);
      others.sort((a, b) => b.level - a.level);
      shores.seen.push(farOf(me, known, drawn, true), ...others);
    }
    shores.seen.push(...own.all);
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
