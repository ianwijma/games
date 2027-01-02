/**
 * Lets the streets live up to the moment of a picture, and hands all that lives to the graphics card. **The order counts:** the weather
 * before the traffic goes on, and the ferries after it. It fills `live` of the view.
 *
 * In here is only what is always there: the hour, the traffic and its people. What somebody who plays brings along is a drawer, with a
 * line in `drawers.ts`.
 */
import type { Middle } from "../map/middle";
import { numberOf } from "../map/settings";
import type { Inside } from "../shops/inside";
import { setBreeze } from "./breeze";
import type { Bounds } from "./gl";
import { drawPeek, drawPlay } from "./play";
import { SOLID_BYTES, TILTED_BYTES } from "./solids";
import { GLOW_BYTES } from "./viewfields";
import { levelOf, park } from "./viewrooms";
import type { Viewed } from "./viewstate";

/** From higher than this, in metres of map on the screen, trams, buses and all that lives in the streets are left out. */
export const RIDES = 1600;

/** Lets the streets live up to this moment, and hands them to the graphics card. `from`: where those lists count from. */
export function enliven(me: Viewed, view: Bounds, floor: number, from: Middle): boolean {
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
  alive.dolls = me.play?.town.systems.ragdolls ?? null;
  alive.strays = me.play?.town.strays ?? null;
  alive.mess = me.play?.mess ?? null;
  alive.shop = me.play?.inside ?? me.play?.hole ?? null;
  alive.hall = me.play?.hall ?? null;
  alive.sea = me.play?.town.sea ?? null;
  flow.advance(me.moment, view);
  // Not before the traffic: that works for so many milliseconds of the picture, and `park` can use up some of those. No test sees it,
  // because their clock stands still.
  park(me, me.play);
  // At the moment of the last step, as whoever stands on it.
  alive.sails = me.play?.town.systems.ships.clock ?? null;
  alive.countsFrom(from);
  alive.fill(flow, me.moment, view, camera.height, people);
  const { play, indoors } = me;
  if (play || indoors.peeked) {
    const level = (shop: Inside) => levelOf(me, shop);
    const looking = { life: alive, clock: me.moment, view, camera, indoors, level };
    if (play) {
      const { others, live } = me;
      const passed = Math.min(0.1, Math.max(0, me.moment - live.sprayed));
      live.sprayed = me.moment;
      drawPlay({ ...looking, world: play, others, passed, spray: live.spray });
    } else drawPeek(looking);
    // While nobody plays or looks into a shop the houses keep the holes they had.
    me.live.bites = alive.bites;
    me.refill(me.live.inner, alive.inner.out, SOLID_BYTES);
    me.refill(me.live.tipped.inner, alive.inner.tips, TILTED_BYTES);
  }
  me.refill(me.live.tipped.low, alive.low.tips, TILTED_BYTES);
  me.refill(me.live.tipped.living, alive.solids.tips, TILTED_BYTES);
  // Down in a quarry or a storm drain there is life without a player too.
  me.refill(me.live.low, alive.low.out, SOLID_BYTES);
  me.refill(me.live.ghost, alive.ghost.out, SOLID_BYTES);
  me.refill(me.live.above, alive.above.out, SOLID_BYTES);
  me.refill(me.live.living, alive.solids.out, SOLID_BYTES);
  me.refill(me.live.beams, alive.glows, GLOW_BYTES);
  me.stats.alive = flow.bodies.length + flow.people.walkers.length;
  me.stats.living = performance.now() - start;
  return true;
}
