/**
 * The small things on the street, patch by patch: made when somebody comes near, a few milliseconds in every picture, and thrown away
 * when nobody saw them for a while. It works on `patches` of the view.
 */
import { numberOf } from "../map/settings";
import type { Life } from "../map/things";
import { dropMesh, makeMesh, type Bounds } from "./gl";
import { layPatch, type PatchEntry } from "./meshes";
import { GLOW_FIELDS, SIGN_FIELDS, SOLID_FIELDS, SPRITE_FIELDS } from "./viewfields";
import type { Things } from "./viewstate";
import type { CityView } from "./view";

const KEEP_PATCHES = 700;
/** From lower than this small things are made ahead, and how far from the middle of the screen, in metres. */
const [SOON, CLOSE] = [2600, 260];

  function dropPatch(me: CityView, t: Things) {
    for (const mesh of [t.sprites, t.shades, t.glows, t.solids, t.signs]) dropMesh(me.gl, mesh);
  }

  function dropThing(me: CityView, key: string) {
    const t = me.patches.things.get(key);
    if (t) dropPatch(me, t);
    me.patches.things.delete(key);
    me.patches.stale.delete(key);
  }

  export function dropThings(me: CityView) {
    for (const t of me.patches.things.values()) dropPatch(me, t);
    me.patches.things.clear();
    me.patches.stale.clear();
    me.patches.half = null;
  }

  /** The patches of small things on the screen. New ones are worked out a few per frame. */
  export function visibleThings(me: CityView, view: Bounds, now: number): Things[] {
    const { city, camera } = me;
    const { totals } = me.known;
    // Not close enough to see any yet: those in the middle of the screen are made ahead.
    const early = camera.height > numberOf(me.look, "detail-distance");
    if (!city || !totals || (early && camera.height > SOON)) return [];
    const examples: Life[] = [];
    if (me.look["show-cars"] === true) examples.push("cars");
    const { parked, ahead } = me.detail;
    // The places for people stay empty: those that walk about are real.
    const made = `${examples.join()} ${parked}`;
    if (made !== me.patches.examples) {
      me.patches.examples = made;
      // One by one, so the street is never empty in between.
      for (const key of me.patches.things.keys()) me.patches.stale.add(key);
      me.patches.half = null;
    }
    // Where something was taken or broken, the patch is made again.
    for (const c of me.play?.changed.splice(0) ?? []) {
      for (const [key, p] of me.known.index) {
        if (c.x < p.x0 - 3 || c.x > p.x1 + 3 || c.y < p.y0 - 3 || c.y > p.y1 + 3) continue;
        if (me.patches.things.has(key)) me.patches.stale.add(key);
        if (me.patches.half?.key === key) me.patches.half = null;
      }
    }
    const wanted: { key: string; far: number; p: PatchEntry }[] = [];
    // A bit of room for glows and tree tops that reach past the edge.
    const at = (v: number, edge: number, way: number) =>
      early ? v + CLOSE * way : edge + ahead * way;
    const [x0, x1] = [at(camera.x, view.x0, -1), at(camera.x, view.x1, 1)];
    const [y0, y1] = [at(camera.y, view.y0, -1), at(camera.y, view.y1, 1)];
    for (const [key, p] of me.known.index) {
      if (p.x1 < x0 || p.x0 > x1 || p.y1 < y0 || p.y0 > y1) continue;
      const dx = (p.x0 + p.x1) / 2 - camera.x;
      const dy = (p.y0 + p.y1) / 2 - camera.y;
      wanted.push({ key, far: dx * dx + dy * dy, p });
    }
    wanted.sort((a, b) => a.far - b.far);
    // What nobody sees is made again when somebody comes back.
    const seen = new Set(wanted.map((w) => w.key));
    for (const key of me.patches.stale) if (!seen.has(key)) dropThing(me, key);
    if (me.patches.half && !seen.has(me.patches.half.key)) me.patches.half = null;
    // First the one that is half done, then where something broke, then what is closest.
    const rank = (key: string) =>
      me.patches.half?.key === key ? 0 : me.patches.stale.has(key) ? 1 : 2;
    const missing = wanted.filter(
      ({ key }) => !me.patches.things.has(key) || me.patches.stale.has(key),
    );
    missing.sort((a, b) => rank(a.key) - rank(b.key));
    const until = performance.now() + me.spare;
    for (const { key, p: at } of missing) {
      me.patches.half ??= {
        key,
        work: layPatch(city, totals, me.known.index, key, examples, me.play?.taken, parked),
      };
      // At least one bite in every picture, so it always gets there.
      let step = me.patches.half.work.next();
      while (!step.done && performance.now() < until) step = me.patches.half.work.next();
      if (!step.done) break;
      me.patches.half = null;
      const p = step.value;
      const again = me.patches.things.has(key);
      dropThing(me, key);
      me.patches.things.set(key, {
        sprites: makeMesh(me.gl, p.sprites, SPRITE_FIELDS, me.kit.square),
        upTo: p.upTo,
        shades: makeMesh(me.gl, p.shades, SPRITE_FIELDS, me.kit.square),
        glows: makeMesh(me.gl, p.glows, GLOW_FIELDS, me.kit.square),
        solids: makeMesh(me.gl, p.solids, SOLID_FIELDS, me.kit.box),
        signs: makeMesh(me.gl, p.signs, SIGN_FIELDS, me.kit.square),
        bounds: { x0: at.x0 - 20, y0: at.y0 - 20, x1: at.x1 + 20, y1: at.y1 + 20 },
        used: 0,
        born: again ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
      });
      if (performance.now() >= until) break;
    }
    const out: Things[] = [];
    for (const { key } of wanted) {
      const t = me.patches.things.get(key);
      if (t) t.used = me.patches.frame;
      if (early) continue;
      if (t) {
        // They grow from the moment somebody sees them, or from before that when they are made ahead.
        if (t.born === Number.POSITIVE_INFINITY) t.born = now;
        const { x0, x1, y0, y1 } = t.bounds;
        if (x0 < view.x1 && x1 > view.x0 && y0 < view.y1 && y1 > view.y0) out.push(t);
      } else me.stats.waiting++;
    }
    if (me.patches.things.size > Math.max(KEEP_PATCHES, wanted.length * 2)) {
      for (const [key, t] of me.patches.things) {
        if (t.used <= me.patches.frame - 120) dropThing(me, key);
      }
    }
    return out;
  }
