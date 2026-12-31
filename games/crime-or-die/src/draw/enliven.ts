/**
 * Lets the streets live up to the moment of a picture, and hands all that lives to the graphics card. **The order counts:** the weather
 * before the traffic goes on, and the ferries after it. It fills `live` of the view.
 */
import { numberOf } from "../map/settings";
import { cutOf, drawBite } from "./bites";
import { setBreeze } from "./breeze";
import { drawGarage } from "./den";
import type { Bounds } from "./gl";
import { drawRafts, drawStumps, holesIn } from "./piers";
import { drawOthers, drawPlay } from "./play";
import { drawHoles, drawInside } from "./room";
import { MOST_BITES } from "./shaders";
import { SOLID_BYTES, TILTED_BYTES } from "./solids";
import { drawOil, drawOilFire } from "./spill";
import { GLOW_BYTES } from "./viewfields";
import { levelOf, park } from "./viewrooms";
import { drawHatch } from "./waterdoor";
import type { CityView } from "./view";

/** From higher than this, in metres of map on the screen, trams, buses and all that lives in the streets are left out. */
export const RIDES = 1600;
/** Metres from which the holes of a shop are seen. */
const FAR_HOLES = 70;

  /** Lets the streets live up to this moment, and hands them to the graphics card. */
  export function enliven(me: CityView, view: Bounds, floor: number): boolean {
    const { flow, camera, look } = me;
    const { alive } = me.live;
    if (!flow || !alive || camera.height > RIDES) return false;
    if (floor < 0) {
      // Nobody sees the street from the metro. But officers come down from there, so it has to go on.
      if (me.play?.hall) flow.advance(me.moment, view);
      return false;
    }
    const [cars, people] = [look["show-cars"] === true, look["show-people"] === true];
    if (!cars && !people && !me.play && !me.indoors.peeked) return false;
    const start = performance.now();
    me.live.until = start + me.spare;
    const { hour } = me.sky;
    const day = hour < 5 ? 0.35 : hour < 7 ? 0.7 : hour < 21 ? 1 : 0.65;
    flow.cars = cars ? numberOf(look, "traffic") * day : 0;
    // Nobody can see a person from high up.
    flow.walkers = people && camera.height < 520 ? numberOf(look, "walkers") : 0;
    flow.hour = hour;
    flow.people.wet = me.sky.weather.rain;
    alive.dark = me.sky.dark;
    setBreeze(me.sky.weather.swell ?? me.sky.weather.wind);
    alive.calm = look.lightning !== true || !me.flashes;
    alive.gone = me.play?.taken ?? null;
    alive.dolls = me.play?.town.dolls ?? null;
    alive.strays = me.play?.town.strays ?? null;
    alive.mess = me.play?.mess ?? null;
    alive.shop = me.play?.inside ?? me.play?.hole ?? null;
    alive.hall = me.play?.hall ?? null;
    alive.sea = me.play?.town.sea ?? null;
    flow.advance(me.moment, view);
    park(me, me.play);
    // At the moment of the last step, as whoever stands on it.
    alive.sails = me.play?.town.ships.clock ?? null;
    alive.fill(flow, me.moment, view, camera.height, people);
    if (me.play || me.indoors.peeked) {
      const { shop } = me.indoors;
      if (shop) {
        const seen = (x: number, y: number) =>
          x > view.x0 - 5 && x < view.x1 + 5 && y > view.y0 - 5 && y < view.y1 + 5;
        // Their own one last, because the floor there is the one that all the rest stands on.
        for (const s of [...me.indoors.beside, shop]) {
          alive.level = levelOf(me, s);
          if (me.indoors.gone <= 0) continue;
          drawInside(alive.inner, s, me.moment, seen, alive.mess, alive.dolls);
        }
        const { play } = me;
        if (me.indoors.gone > 0 && play && shop.unit.mall?.den) {
          const { garage } = play.town;
          if (garage) drawGarage(alive.inner, shop.unit, garage.places);
          drawHatch(alive.inner, shop.unit, play);
        }
      }
      for (const s of me.play?.shops.values() ?? []) {
        if (s !== shop && !s.open) drawHoles(alive.solids, s.unit, s.broken);
      }
      if (me.play) {
        const { x, y } = me.play.hero;
        for (const { unit, broken } of me.play.town.stands.openNear(x, y, FAR_HOLES)) {
          if (unit.key !== shop?.unit.key) drawHoles(alive.solids, unit, broken);
        }
      }
      me.live.bites = [];
      if (me.play) {
        const { taken, town } = me.play;
        const near = town.stands.bitesNear(camera.x, camera.y, FAR_HOLES).slice(0, MOST_BITES);
        for (const b of near) drawBite(alive.solids, b, taken);
        me.live.bites = near.map((b) => cutOf(b, taken));
      }
      if (me.play) {
        const passed = Math.min(0.1, Math.max(0, me.moment - me.live.sprayed));
        me.live.sprayed = me.moment;
        if (passed > 0) me.live.spray.draw(alive.solids, me.play.town, camera, passed);
        const { ground, rafts, spills } = me.play.town;
        const { torn } = ground;
        drawOil(alive, spills, view);
        drawOilFire(alive, spills, view, me.moment);
        if (torn) drawStumps(alive, torn, holesIn(torn, view), me.moment, rafts.floated);
        drawRafts(alive, rafts, view);
      }
      if (me.play) drawPlay(alive, me.others, me.play, me.moment);
      if (me.play) drawOthers(alive, me.others, me.play, me.moment);
      me.refill(me.live.inner, alive.inner.out.done(), SOLID_BYTES);
      me.refill(me.live.tipped.inner, alive.inner.tips.done(), TILTED_BYTES);
    }
    me.refill(me.live.tipped.low, alive.low.tips.done(), TILTED_BYTES);
    me.refill(me.live.tipped.living, alive.solids.tips.done(), TILTED_BYTES);
    // Down in a quarry or a storm drain there is life without a player too.
    me.refill(me.live.low, alive.low.out.done(), SOLID_BYTES);
    me.refill(me.live.ghost, alive.ghost.out.done(), SOLID_BYTES);
    me.refill(me.live.above, alive.above.out.done(), SOLID_BYTES);
    me.refill(me.live.living, alive.solids.out.done(), SOLID_BYTES);
    me.refill(me.live.beams, alive.glows.done(), GLOW_BYTES);
    me.stats.alive = flow.bodies.length + flow.people.walkers.length;
    me.stats.living = performance.now() - start;
    return true;
  }
