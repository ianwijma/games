/**
 * The lands beside the city, as far as somebody looks at them. What a land is: `map/land.ts`. It works on `shores` of the view.
 *
 * **First rough, then sharp.** A land is there at once as it looks from far away, and the pieces that are close by come over it, a few in
 * every picture. So there is never a hole where a piece is not ready. What nobody sees for a while goes away again.
 *
 * A big land has pieces of many levels (`levels` of its maker): the further away the camera, the bigger and the less sharp they are. So
 * there are never more than some dozens of them on a screen, from one street up to all of it.
 *
 * **A worker makes them,** when the page has one (`help`) and it knows the land: see `landhelp.ts`. Then this only asks, and puts what comes back
 * on the card. It asks before somebody is there: the plan and the rough look when a land comes close, and the pieces in the direction in which
 * the camera moves. Without a worker, and for a picture that has to be whole at once, the page makes all of it here.
 *
 * In a world with only the city this does nothing.
 */
import { HANGS, SQUARE, type Square } from "../map/land";
import { type KnownLand, type Lands, makerOf } from "../map/lands";
import { type Bounds, dropMesh, type Hills, makeMesh } from "./gl";
import { fillSheet } from "./hillsheet";
import { type LandWish, listsFor } from "./landhelp";
import type { PartLists } from "./landlists";
import { GROUND_FIELDS, LEAF_FIELDS, SOLID_FIELDS } from "./viewfields";
import type { Coming, DrawnLand, DrawnPart, Viewed } from "./viewstate";

/** From fewer metres in a pixel than this there are pieces, and from more of them on a land is rough. For one without levels. */
const [CLOSE, ROUGH] = [0.6, 4];
/** Up to so many metres in a pixel a big land has pieces of level 0. Each next level is for twice as many. */
const SHARP = 0.3;
/** So many new pieces in one picture, of all lands together, and how many pictures one stays that nobody sees. So does a whole land. */
const [AT_ONCE, STAYS] = [2, 120];
/** So many questions at once to the worker: one that it works on, and the next. What is closest can change before a third has its turn. */
const AT_WORK = 2;
/** From so many metres before a land on it is worked out. Nobody in the city is that close, and a fast boat needs half a minute for it. */
const AHEAD = 1500;
/** The pieces that the camera reaches in so many pictures, when it goes on like this, are asked for now. */
const SOON = 120;

/** Puts a part of a land on the card. */
function lay(me: Viewed, lists: PartLists, hills: Hills, level: number): DrawnPart {
  const { gl, kit } = me;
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
/** Forgets all of them. */
export function dropLands(me: Viewed) {
  const { shores } = me;
  for (const [key, drawn] of shores.lands) dropLand(me, key, drawn);
  [shores.seen, shores.hills] = [[], undefined];
  forget(me, () => true);
  rests(me);
}

/**
 * The lands of another city. One that is the same as it was stays on the card, with every piece that is there already: so who moves a slider in
 * the map maker that does not change a land sees it stay, and nobody makes it again.
 */
export function changeLands(me: Viewed, world: Lands) {
  const { shores } = me;
  for (const { land } of shores.world?.all ?? []) {
    const now = world.all.find((k) => k.land.key === land.key)?.land;
    const isSame =
      now?.seed === land.seed &&
      now.reach === land.reach &&
      now.middle.x === land.middle.x &&
      now.middle.y === land.middle.y;
    if (isSame) continue;
    const drawn = shores.lands.get(land.key);
    if (drawn) dropLand(me, land.key, drawn);
    forget(me, (_, name) => name.startsWith(`${land.key}, `));
    if (shores.taught === land.key) shores.taught = null;
  }
  // Already before the first picture, or who asks how high it is there makes the plan on the page.
  world.waits = shores.help !== null && me.spare !== Infinity;
  // The next picture looks up again what is in it.
  [shores.world, shores.seen, shores.hills] = [world, [], undefined];
  rests(me);
}

/** Drops what was asked, and what came back and is not on the card. */
function forget({ shores: { coming } }: Viewed, which: (c: Coming, name: string) => boolean) {
  for (const [key, own] of coming) {
    if (!which(own, key)) continue;
    own.drop();
    coming.delete(key);
  }
}
/** Nothing of any land is on the card or on its way: then the worker may go. */
function rests({ shores }: Viewed) {
  if (!shores.isHelped || shores.lands.size > 0 || shores.coming.size > 0) return;
  [shores.isHelped, shores.taught] = [false, null];
  shores.help?.rests();
}
/**
 * Asks the worker for something of a land, or looks whether it came. `takes` gets it, once: false when this picture has no time for it. Gives
 * back whether it was taken.
 */
function asks<Of extends LandWish>(
  me: Viewed,
  known: KnownLand,
  [name, of]: [name: string, of: Of],
  takes: (made: NonNullable<Coming["made"]>) => boolean,
): boolean {
  const { shores, patches } = me;
  const { land } = known;
  const key = `${land.key}, ${name}`;
  const old = shores.coming.get(key);
  if (old) {
    old.used = patches.frame;
    if (!old.made || !takes(old.made)) return false;
    shores.coming.delete(key);
    return true;
  }
  let busy = 0;
  for (const { made } of shores.coming.values()) if (!made) busy++;
  if (busy >= AT_WORK || !shores.help) return false;
  const own: Coming = { made: null, drop: () => {}, used: patches.frame };
  shores.coming.set(key, own);
  const isNew = known.isPlanned && shores.taught !== land.key;
  [shores.isHelped, shores.taught] = [true, land.key];
  own.drop = shores.help.ask(
    { land, of, ...(isNew && { plan: known.plan }) },
    (made) => {
      own.made = made;
    },
    () => {
      // It cannot do this here, and the next one can't either. From now on the page does it.
      shores.help = null;
      forget(me, () => true);
    },
  );
  return false;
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
  const part = lay(me, listsFor(known, rough ? ROUGH : CLOSE), drawn.hills, Infinity);
  drawn.far = { rough, part };
  return part;
}

/** How much of a picture is left for new pieces, and whether a worker makes them. */
interface Spare {
  left: number;
  readonly until: number;
  readonly isHelped: boolean;
}
/** The same look for a big land, which has only one. With a worker it can take a while: then there is nothing yet. */
function roofOf(me: Viewed, known: KnownLand, drawn: DrawnLand, spare: Spare): DrawnPart[] {
  if (!drawn.far && spare.isHelped) {
    asks(me, known, ["far", ROUGH], (made) => {
      if (!("lists" in made) || spare.left <= 0) return false;
      spare.left--;
      drawn.far = { rough: true, part: lay(me, made.lists, drawn.hills, Infinity) };
      return true;
    });
    return drawn.far ? [(drawn.far as NonNullable<DrawnLand["far"]>).part] : [];
  }
  return [farOf(me, known, drawn, true)];
}

/** Which squares are asked for. `soon`: so many metres the camera moves before they have to be there. */
interface Wanted {
  view: Bounds;
  level: number;
  more: number;
  soon: { x: number; y: number };
}
type Missing = Square & { far: number };
/** The pieces of one level on the screen, those that are still missing too: as many of those are made as fit in this picture. */
function piecesOf(
  me: Viewed,
  known: KnownLand,
  drawn: DrawnLand,
  { view, level, more, soon }: Wanted,
  spare: Spare,
): { all: DrawnPart[]; isWhole: boolean; later: () => void } {
  const { patches, camera } = me;
  const { middle, reach } = known.land;
  const size = SQUARE * 2 ** level;
  const cell = (v: number) => Math.floor(v / size);
  const keyOf = ({ i, j }: Square) => (known.levels ? `${level}: ${i} ${j}` : `${i} ${j}`);
  const all: DrawnPart[] = [];
  const missing: Missing[] = [];
  const ahead: Missing[] = [];
  const [x0, x1] = [view.x0 - middle.x - more, view.x1 - middle.x + more];
  const [y0, y1] = [view.y0 - middle.y - more, view.y1 - middle.y + more];
  const [i0, i1, j0, j1] = [cell(x0), cell(x1), cell(y0), cell(y1)];
  // One square further at most, whatever jump the camera made. The page itself makes nothing ahead: that would cost it pictures.
  const to = (v: number) => (spare.isHelped ? Math.max(-size, Math.min(size, v)) : 0);
  const [sx, sy] = [to(soon.x), to(soon.y)];
  for (let i = cell(x0 + Math.min(0, sx)); i <= cell(x1 + Math.max(0, sx)); i++) {
    for (let j = cell(y0 + Math.min(0, sy)); j <= cell(y1 + Math.max(0, sy)); j++) {
      // Open sea: nothing of this land can be there.
      const off = (k: number) => Math.max(0, k * size, -(k + 1) * size);
      if (Math.hypot(off(i), off(j)) > reach) continue;
      const isSeen = i >= i0 && i <= i1 && j >= j0 && j <= j1;
      const own = drawn.pieces.get(keyOf({ level, i, j }));
      if (own) {
        own.used = patches.frame;
        if (isSeen) all.push(own);
        continue;
      }
      const dx = middle.x + (i + 0.5) * size - camera.x;
      const dy = middle.y + (j + 0.5) * size - camera.y;
      (isSeen ? missing : ahead).push({ level, i, j, far: dx * dx + dy * dy });
    }
  }
  const puts = (at: Square, lists: PartLists) => {
    const own = lay(me, lists, drawn.hills, level);
    own.used = patches.frame;
    drawn.pieces.set(keyOf(at), own);
    return own;
  };
  const comes = (at: Missing, out?: DrawnPart[]) =>
    asks(me, known, [keyOf(at), { level, i: at.i, j: at.j }], (made) => {
      if (!("lists" in made) || spare.left <= 0) return false;
      spare.left--;
      const own = puts(at, made.lists);
      out?.push(own);
      return true;
    });
  // What is closest comes first.
  const closest = (a: Missing, b: Missing) => a.far - b.far;
  missing.sort(closest);
  let made = 0;
  for (const at of missing) {
    if (spare.isHelped) {
      if (comes(at, all)) made++;
      continue;
    }
    // One always comes, or a slow device never gets there. The next one only when this picture still has time for it.
    if (spare.left <= 0 || (spare.left < AT_ONCE && performance.now() > spare.until)) break;
    spare.left--;
    made++;
    all.push(puts(at, listsFor(known, at)));
  }
  const later = () => {
    for (const at of ahead.sort(closest)) comes(at);
  };
  return { all, isWhole: made === missing.length, later };
}

/** Looks up what of the other lands is on the screen, and makes what is missing. `mpp`: metres in a pixel. */
export function findLands(me: Viewed, view: Bounds, mpp: number) {
  const { shores, patches, camera } = me;
  const { world } = shores;
  // Only the city: then there never was anything of this either.
  if (!world?.all.length) return;
  [shores.seen, shores.hills] = [[], undefined];
  const soon = { x: (camera.x - shores.was.x) * SOON, y: (camera.y - shores.was.y) * SOON };
  shores.was = { x: camera.x, y: camera.y };
  let closest = Infinity;
  const isWholeAtOnce = me.spare === Infinity;
  const until = performance.now() + me.spare;
  let left = isWholeAtOnce ? Infinity : AT_ONCE;
  world.waits = shores.help !== null && !isWholeAtOnce;
  for (const known of world.all) {
    const { middle, reach } = known.land;
    const isHelped = world.waits && makerOf(known.land.key) !== null;
    const isSeen =
      middle.x + reach >= view.x0 &&
      middle.x - reach <= view.x1 &&
      middle.y + reach >= view.y0 &&
      middle.y - reach <= view.y1;
    if (!isSeen && !isHelped) continue;
    const away = Math.hypot(middle.x - camera.x, middle.y - camera.y) - reach;
    if (!isSeen && away > AHEAD) continue;
    if (isHelped && !known.isPlanned) {
      const takes = asks(me, known, ["plan", "plan"], (made) => {
        if ("plan" in made) known.takes(made.plan);
        return true;
      });
      if (!takes) continue;
    }
    const spare: Spare = { left, until, isHelped };
    const drawn = drawnOf(me, known);
    drawn.used = patches.frame;
    if (isSeen) {
      if (away < closest) [closest, shores.hills] = [away, drawn.hills];
      shores.seen.push(...seenOf(me, known, drawn, { view, mpp, soon }, spare));
    } else roofOf(me, known, drawn, spare);
    left = spare.left;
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
  if (!shores.isHelped) return;
  forget(me, isOld);
  rests(me);
}

/** What of one land is in this picture, in the order in which it lies over each other. */
function seenOf(
  me: Viewed,
  known: KnownLand,
  drawn: DrawnLand,
  { view, mpp, soon }: { view: Bounds; mpp: number; soon: Wanted["soon"] },
  spare: Spare,
): DrawnPart[] {
  const { levels } = known;
  if (levels === 0) {
    const far = farOf(me, known, drawn, mpp > ROUGH);
    if (mpp > CLOSE) return [far];
    return [far, ...piecesOf(me, known, drawn, { view, level: 0, more: HANGS, soon }, spare).all];
  }
  let level = 0;
  while (level < levels && mpp > SHARP * 2 ** level) level++;
  if (level === levels) return roofOf(me, known, drawn, spare);
  // Only what stands there hangs over the edge of its square, and from high above nothing stands there.
  const wanted = { view, level, more: level < 3 ? HANGS : 0, soon };
  const own = piecesOf(me, known, drawn, wanted, spare);
  const under: DrawnPart[] = [];
  if (!own.isWhole) {
    // Under what is missing lies what there is of it already, from another height too. The sharpest of that on top.
    const others = [...drawn.pieces.values()].filter(({ level: own, ground: { bounds: b } }) => {
      const isSeen = b.x1 >= view.x0 && b.x0 <= view.x1 && b.y1 >= view.y0 && b.y0 <= view.y1;
      return own !== level && isSeen;
    });
    others.sort((a, b) => b.level - a.level);
    // They stay as long as they are needed here.
    for (const p of others) p.used = me.patches.frame;
    under.push(...roofOf(me, known, drawn, spare), ...others);
  } else if (spare.isHelped) {
    // All that is on the screen is there. Now what comes next, and the rough look for when somebody is too fast.
    roofOf(me, known, drawn, spare);
    own.later();
  }
  return [...under, ...own.all];
}
