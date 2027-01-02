/**
 * All that stands on the ground, and what lives between it: shadows, trees, houses, cars, people, the words on shops and the light of
 * lamps. In which order that goes is in `passes.ts`. Here the depth says what hides what, but the order counts too: a shadow goes under
 * all, and what is see-through goes over it. Each says at its top what it leaves behind on the card for the next one.
 *
 * `finds` goes before all of them. It lets the streets live, looks up what is on the screen, and puts that in the `Frame`.
 */
import { isSeen } from "../map/floors";
import { animalsAt } from "../traffic/herds";
import { planesAt } from "../traffic/planes";
import { drawAnimal } from "./animals";
import { drawPoles } from "./breeze";
import { enliven } from "./enliven";
import type { Frame, Pass } from "./frame";
import type { Bounds, Mesh, Program } from "./gl";
import { drawBars } from "./guardpost";
import { drawPlane } from "./planes";
import { SOLID_BYTES } from "./solids";
import { visibleThings } from "./viewpatches";
import type { Layer, Viewed } from "./viewstate";
import { drawWorks } from "./works";

/** For what moves: it was picked for this screen already. */
const EVERYWHERE: Bounds = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
/** Milliseconds a new building takes to rise. */
const RISE = 900;
/** From higher than this, in metres of map on the screen, cranes and ships are left out. */
const BIG_THINGS = 9000;
/** The same for tram stops, poles and stairs. */
const STOPS = 2600;
/** The same for animals. */
const HERDS = 700;

/** How much of a building there is by now, from 0 to 1. */
function grow({ now }: Frame, born: number): number {
  const t = Math.min(1, Math.max(0, (now - born) / RISE));
  return 1 - (1 - t) * (1 - t) * (1 - t);
}
/** What drives on the floors that somebody wants, up to this moment. There is one list for that, so the next one who asks fills it anew. */
export function ride(me: Viewed, { view, middle }: Frame, wanted: (own: number) => boolean): Mesh {
  me.rides.countsFrom(middle);
  me.refill(me.drawn.riding, me.rides.at(me.moment, view, wanted), SOLID_BYTES);
  return me.drawn.riding;
}

/**
 * What stands on the screen, and all that moves. It draws nothing, but it fills the lists on the card for that. **The order counts:** first
 * the works, with the wind of this moment, then `enliven`, and the trains after it.
 *
 * `enliven` calls `park`. So from here on `indoors` has the car park of this picture, and for the ground it was that of the one before. It
 * always was like that: do not put it in the `Frame` to "repair" it.
 */
export const finds: Pass = (me, f) => {
  const { camera, sky } = me;
  const { view, floor, faint, riding, now } = f;
  const buildings = f.on("show-buildings")
    ? me.laid.buildings.filter((b) => f.visible(b.bounds))
    : [];
  const things = f.on("show-things") && faint > 0 ? visibleThings(me, view, now) : [];
  const solids: Layer[] = things.map((t) => ({ mesh: t.solids, bounds: t.bounds }));
  const stand = (list: readonly Layer[]) => {
    for (const l of list) if (f.visible(l.bounds)) solids.push(l);
  };
  const moves = (mesh: Mesh) => solids.push({ mesh, bounds: EVERYWHERE });
  if (f.on("show-things")) stand(me.shores.seen.map((p) => p.solids));
  if (f.on("show-things") && camera.height < BIG_THINGS) stand(me.laid.bigs);
  if (f.on("show-buildings") && faint > 0) {
    if (me.laid.bridges) stand(me.laid.bridges.solids);
    if (camera.height < BIG_THINGS) {
      stand(me.laid.crossings);
      // From below the street the railway above it is only in the way.
      stand(me.laid.viaducts.filter((v) => isSeen(v.floor, Math.max(0, floor))));
    }
  }
  if (f.on("show-things") && camera.height < STOPS) {
    stand(me.laid.stops.filter((s) => isSeen(s.floor, Math.max(0, floor))));
  }
  if (f.on("show-things") && camera.height < BIG_THINGS && me.flow) {
    const { works } = me.flow;
    const moving = me.moving.out;
    me.moving.countsFrom(f.middle);
    moving.clear();
    const gone = me.play?.taken ?? null;
    const { wind, swell = wind } = sky.weather;
    works.vane = Math.atan2(swell[1], swell[0]);
    drawWorks(me.moving, works, me.moment, sky.hour, view, camera.height, gone);
    if (me.city) {
      drawPoles(me.moving, me.city, view, camera.height, me.moment, gone);
      const { bodies, people } = me.flow;
      const who = [bodies, people.walkers, me.others, me.play ? [me.play.hero] : []].flat();
      drawBars(me.moving, me.city, view, camera.height, performance.now() / 1000, who);
    }
    if (camera.height < HERDS && me.city) {
      const area = [view.x0 - 4, view.y0 - 4, view.x1 + 4, view.y1 + 4] as const;
      const hero = me.play && !me.play.inside ? me.play.hero : null;
      for (const a of animalsAt(me.city, me.moment, area, hero)) drawAnimal(me.moving, a);
    }
    if (me.city) {
      // In the air it is drawn further out than it is, so look a bit beyond the edge.
      const more = 60 + camera.height * 0.2;
      const [x0, y0] = [view.x0 - more, view.y0 - more];
      for (const p of planesAt(me.city, me.moment, [x0, y0, view.x1 + more, view.y1 + more])) {
        drawPlane(me.moving, p, me.moment, me.known.terrain);
      }
    }
    me.refill(me.drawn.movers, moving, SOLID_BYTES);
    moves(me.drawn.movers);
  }
  const lively = enliven(me, view, floor, f.middle);
  if (riding && floor >= 0) {
    moves(ride(me, f, (own) => isSeen(own, floor)));
    me.refill(me.drawn.diving, me.rides.below(), SOLID_BYTES);
  }
  if (lively) moves(me.live.living);
  [f.buildings, f.things, f.solids, f.lively] = [buildings, things, solids, lively];
};

/** Of all that stands there. It leaves the depth empty, and colours that multiply. */
export const shadows: Pass = (me, f) => {
  const { gl, sky } = me;
  const { buildings, things, solids, lively } = f;
  // A shadow multiplies what is there. Two times, because the shader can only make things darker.
  if (f.on("show-shadows")) gl.blendFunc(gl.DST_COLOR, gl.SRC_COLOR);
  if (f.on("show-shadows")) {
    // All shadows lie at one height, so where two overlap it does not get darker.
    for (const program of [me.kit.programs.shadow, me.kit.programs.solidShadow]) {
      const p = f.begin(program);
      sky.shade(gl, p);
      if (program === me.kit.programs.solidShadow) {
        for (const { mesh } of solids) f.copies(mesh, me.kit.box.count);
        if (lively) f.copies(me.live.tipped.living, me.kit.wholeBox.count);
        continue;
      }
      for (const b of buildings) {
        gl.uniform1f(p.at("uGrow"), grow(f, b.born));
        f.copies(b.mesh, me.kit.box.count);
      }
    }
  }
  if (things.length > 0) {
    const p = f.begin(me.kit.programs.sprite);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, me.kit.sheet);
    gl.uniform1i(p.at("uSheet"), 0);
    gl.uniform1f(p.at("uGrow"), 1);
    sky.shade(gl, p);
    if (f.on("show-shadows")) for (const t of things) f.copies(t.shades, me.kit.square.count);
  }
  // Shadows lie at street level. Left in the depth they would hide what stands lower: in a storm
  // channel, or in a quarry.
  gl.clear(gl.DEPTH_BUFFER_BIT);
};

/** The railway in its cutting. It leaves the depth empty again. */
export const rails: Pass = (me, f) => {
  const { gl, camera } = me;
  const { floor, riding } = f;
  const shows = (l: Layer) => f.visible(l.bounds);
  const sunk = floor >= 0 && camera.height < BIG_THINGS ? me.laid.sunk.filter(shows) : [];
  if (sunk.length > 0) {
    // First what lies in the cutting, below everything on the street. A road over it is only a painting, so it says
    // here where nothing of that is seen.
    gl.disable(gl.BLEND);
    const p = f.begin(me.kit.programs.solid);
    f.seesThrough(false);
    gl.colorMask(false, false, false, false);
    for (const { mesh } of me.laid.lids.filter(shows)) f.copies(mesh, me.kit.box.count);
    gl.colorMask(true, true, true, true);
    f.seesThrough(true);
    for (const { mesh } of sunk) f.copies(mesh, me.kit.box.count);
    if (riding) {
      gl.uniform1f(p.at("uCover"), 0);
      f.copies(me.drawn.diving, me.kit.box.count);
    }
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
  }
};

/**
 * Trees, benches, parked cars: the pictures of small things. **It counts on the sheet with those pictures that `shadows` put on the card,**
 * so it comes after that one. From here on nothing is see-through, until a pass says so itself.
 */
export const smallThings: Pass = (me, f) => {
  const { gl } = me;
  const { things, mpp, now } = f;
  if (things.length > 0) {
    const p = f.begin(me.kit.programs.sprite);
    gl.uniform1i(p.at("uSheet"), 0);
    gl.disable(gl.BLEND);
    for (const t of things) {
      // Anything smaller than a pixel is left out.
      let count = 0;
      for (const u of t.upTo) if (u.size > mpp * 1.2) count = u.count;
      gl.uniform1f(p.at("uGrow"), Math.min(1, 0.4 + (now - t.born) / 500));
      f.copies(t.sprites, me.kit.square.count, count);
      me.stats.things += count;
    }
  }
  gl.disable(gl.BLEND);
};

/** Holes in the fronts of houses. */
function bites(me: Viewed, f: Frame, p: Program) {
  const { gl } = me;
  gl.uniform1i(p.at("uBiteCount"), me.live.bites.length);
  me.live.bites.forEach((b, i) => {
    f.spot(`uBites[${i}]`, (m) =>
      gl.uniform4f(p.at(`uBites[${i}]`), b.x - m.x, b.y - m.y, Math.cos(b.dir), Math.sin(b.dir)),
    );
    const high = b.high * f.share("building-height") + (b.through ? 1 : 0);
    gl.uniform3f(p.at(`uBiteSize[${i}]`), b.long / 2, b.wide / 2, high);
  });
}
export const houses: Pass = (me, f) => {
  const { gl, sky } = me;
  const { buildings } = f;
  if (buildings.length > 0) {
    const p = f.begin(me.kit.programs.building);
    bites(me, f, p);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, me.kit.looks);
    gl.uniform1i(p.at("uLooks"), 1);
    gl.uniform1f(p.at("uLit"), f.share("lit-windows") * sky.light.windows);
    for (const b of buildings) {
      gl.uniform1f(p.at("uGrow"), grow(f, b.born));
      f.copies(b.mesh, me.kit.box.count);
    }
  }
};

/** What is made of boxes: cranes, bridges, stops, trams, cars and people. */
export const boxes: Pass = (me, f) => {
  const { gl } = me;
  const { solids } = f;
  if (solids.length > 0) {
    const p = f.begin(me.kit.programs.solid);
    for (const { mesh } of solids) {
      // No snow stays on what drives and walks.
      const lives = mesh === me.live.living || mesh === me.drawn.riding;
      if (lives) {
        gl.uniform1f(p.at("uCover"), 0);
        f.seesThrough(false);
      }
      f.copies(mesh, me.kit.box.count);
      if (!lives) continue;
      gl.uniform1f(p.at("uCover"), 1);
      f.seesThrough(true);
    }
  }
};
/** What lives below the street, in a drain or under a bridge, and cars that lean, fly or lie on their roof. */
export const life: Pass = (me, f) => {
  const { gl } = me;
  if (f.lively) {
    const p = f.begin(me.kit.programs.solid);
    gl.uniform1f(p.at("uCover"), 0);
    f.seesThrough(false);
    f.copies(me.live.low, me.kit.box.count);
    f.copies(me.live.tipped.low, me.kit.wholeBox.count);
    f.copies(me.live.tipped.living, me.kit.wholeBox.count);
    if (me.live.ghost.count > 0) {
      // Below a bridge: through its deck, first only the depth so its boxes do not show each other.
      gl.colorMask(false, false, false, false);
      f.copies(me.live.ghost, me.kit.box.count);
      gl.colorMask(true, true, true, true);
      gl.enable(gl.BLEND);
      gl.blendColor(0, 0, 0, 0.55);
      gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
      gl.depthFunc(gl.LEQUAL);
      f.copies(me.live.ghost, me.kit.box.count);
      gl.depthFunc(gl.LESS);
      gl.disable(gl.BLEND);
    }
  }
};

/** On awnings, walls and roofs. */
export const words: Pass = (me, f) => {
  const { gl } = me;
  const { things } = f;
  if (things.length === 0) return;
  const p = f.begin(me.kit.programs.sign);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, me.kit.signs);
  gl.uniform1i(p.at("uSigns"), 3);
  gl.uniform1f(p.at("uClock"), me.moment % 3600);
  for (const t of things) f.copies(t.signs, me.kit.square.count);
};

/**
 * What hangs over who plays, once more: see-through, over everything else. Only for this `veiled` is on. **It counts on the looks of houses
 * that `houses` put on the card,** so it comes after that one.
 */
export const through: Pass = (me, f) => {
  const { gl, sky } = me;
  const { buildings, things, solids, seer } = f;
  if (seer) {
    // A second round for what they look through, over everything else.
    f.tells.veiled = true;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const by = 30;
    const over = ({ bounds: b }: { bounds: Bounds }) =>
      b.x1 > seer.x - by && b.x0 < seer.x + by && b.y1 > seer.y - by && b.y0 < seer.y + by;
    const close = buildings.filter(over);
    if (close.length > 0) {
      const p = f.begin(me.kit.programs.building);
      bites(me, f, p);
      gl.uniform1i(p.at("uLooks"), 1);
      gl.uniform1f(p.at("uLit"), f.share("lit-windows") * sky.light.windows);
      gl.uniform1f(p.at("uGrow"), 1);
      for (const b of close) f.copies(b.mesh, me.kit.box.count);
    }
    f.begin(me.kit.programs.solid);
    for (const { mesh } of solids.filter(over)) {
      if (mesh !== me.live.living && mesh !== me.drawn.riding) f.copies(mesh, me.kit.box.count);
    }
    words(me, f);
    if (things.length > 0) {
      const p = f.begin(me.kit.programs.sprite);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, me.kit.sheet);
      gl.uniform1i(p.at("uSheet"), 0);
      gl.uniform1f(p.at("uGrow"), 1);
      for (const t of things.filter(over)) f.copies(t.sprites, me.kit.square.count);
    }
    gl.disable(gl.BLEND);
    f.tells.veiled = false;
  }
};

/** The light of lamps, headlights and fire. It leaves see-through colours on, so whoever comes next says what it wants. */
export const glows: Pass = (me, f) => {
  const { gl, sky } = me;
  const { floor, dim, seen, things, lively } = f;
  const glow = f.share("lamp-glow") * dim * seen;
  if (glow > 0.01 && floor >= 0 && (things.length > 0 || lively)) {
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    const p = f.begin(me.kit.programs.glow);
    // On a wet street and in fog you see more of every lamp.
    const { wet, fog } = sky.weather;
    // First the light on what lies there, so the street keeps its own colours. Then the haze over it.
    for (const lifts of [1, 0]) {
      gl.blendFunc(lifts ? gl.DST_COLOR : gl.ONE, gl.ONE);
      gl.uniform1f(p.at("uLift"), lifts);
      const damp = lifts ? 1 : 1 + 0.25 * wet + 0.5 * fog;
      gl.uniform1f(p.at("uGlow"), glow * (0.55 + 0.45 * f.tells.dark) * damp);
      gl.uniform1f(p.at("uLamps"), f.tells.dark);
      if (f.tells.dark > 0.34) {
        for (const t of things) f.copies(t.glows, me.kit.square.count);
        for (const s of me.laid.stopGlows)
          if (f.visible(s.bounds)) f.copies(s.mesh, me.kit.square.count);
      }
      if (lively) {
        // It falls on the hills of the land in this picture. So close by there is never a second one in it, or the city.
        me.live.beams.hills = me.shores.hills;
        // Headlights and fire know themselves how bright they are.
        gl.uniform1f(p.at("uGlow"), glow);
        gl.uniform1f(p.at("uLamps"), 1);
        f.copies(me.live.beams, me.kit.square.count);
      }
    }
    gl.depthMask(true);
  }
};

/** What hangs in the air. */
export const above: Pass = (me, f) => {
  const { gl } = me;
  if (f.lively && f.floor >= 0 && me.live.above.count > 0) {
    // The police helicopter hangs over the roofs, and no roof hides it.
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const p = f.begin(me.kit.programs.solid);
    gl.uniform1f(p.at("uCover"), 0);
    f.seesThrough(false);
    f.copies(me.live.above, me.kit.box.count);
  }
};
