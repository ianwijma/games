/** Whoever plays here, when they are on their own feet, in a bed or on board of something. */
import { heightAt } from "../map/terrain";
import { isTank } from "../play/army";
import { carOf } from "../play/guest";
import type { World } from "../play/world";
import { lookFor } from "../shops/jobs";
import { liftAt } from "./afloat";
import { drawAim, drawFlame } from "./arms";
import { drawDoll } from "./doll";
import { bagOn } from "./duffel";
import { drawPerson } from "./folk";
import type { Blow, Pose } from "./folk/pose";
import type { Life } from "./life";
import { BUNK, HERO, inGown, lookOfMe } from "./looks";
import { arrow, peeks } from "./marks";
import type { Other } from "./other";
import { metroOf } from "./others";
import { sackOn } from "./sack";
import { drawLean, seatOfMine } from "./seats";
import { type Colour, PATTERN } from "./solids";

const YELLOW: Colour = [255, 224, 80];
/** Who patches them up. */
const NURSE = lookFor("nurse", 12);

/** How far their arm is with a blow or a throw. What they hold back to throw it is behind their shoulder. */
function swingOf({ fight: { blow, arm, winds, spun } }: World): Blow | null {
  if (blow) return { part: blow.t / arm.every, side: blow.side };
  // The barrels of a minigun turn already, faster and faster.
  if (spun > 0) return { part: 1 + spun * spun * 40, side: 1 };
  return winds ? { part: 0, side: 1 } : null;
}

/** Whoever plays, when they are on their own feet or on board of something. */
export function drawMyself(life: Life, world: World, clock: number) {
  const { hero, flow } = world;
  const s = life.solids;
  const sits = world.seat && !world.seat.place.stands ? "sit" : stateOf(hero);
  const state = world.tending ? "kneel" : world.arrested ? "hands" : sits;
  const pose = { x: hero.x, y: hero.y, dx: hero.dx, dy: hero.dy, steps: hero.steps, pace: hero.v };
  const look = lookOfMe(world);
  if (world.aboard) {
    // An arrow over the train or the tram they are in.
    const { level } = world.travels ?? {};
    const up = level ? level.high - heightAt(world.flow.city.terrain, hero.x, hero.y) : 0;
    const z = up + 4.8 + Math.sin(clock * 4) * 0.15;
    const own = life.below ? life.inner : s;
    arrow(own.at(hero.x, hero.y, hero.dx, hero.dy), z, YELLOW);
    return;
  }
  const { armed, blow } = world.fight;
  const hits = swingOf(world);
  const flinch = world.mess.flinching(hero);
  /** What they do with their hands: where it goes, and the fire that comes out. */
  const acts = (h: number) => {
    drawAim(life, flow, world);
    const from = blow && { x: hero.x, y: hero.y, h, dir: blow.dir };
    if (from) drawFlame(life, flow, world, from, armed, clock);
  };
  if (world.inBed) {
    const { shop, bed, mends } = world.inBed;
    const own: Colour = [...(world.style.top ?? world.colour ?? HERO.top)];
    // In a cell there is no blanket in a colour of your own.
    const blanket = world.gown === "suit" ? BUNK : own;
    const lies = world.gown === "suit" ? look : inGown(look);
    drawPerson(life.inner, lies, { ...pose, z: 0.05, clock, state: "bed", blanket });
    if (mends === null) return;
    // Somebody is busy with them.
    const [{ a, b }] = bed.outs;
    const [x, y] = shop.toMap(a, b);
    const far = Math.hypot(hero.x - x, hero.y - y) || 1;
    const [dx, dy] = [(hero.x - x) / far, (hero.y - y) / far];
    const nurse = { x, y, dx, dy, steps: 0, pace: 0, z: 0.05, clock, state: "busy" } as const;
    drawPerson(life.inner, NURSE, nurse);
    return;
  }
  if (world.inside) {
    const up = world.between?.up ?? 0;
    const hands = { arm: armed, blow: hits, flinch };
    drawPerson(life.inner, look, { ...pose, z: 0.05 + up, clock, state, ...hands });
    acts(0);
    return;
  }
  if (hero.swims && world.flow.decks.over(hero.x, hero.y)) {
    // Under a bridge you do not see them. An arrow on the deck says where they are.
    const z = 0.6 + Math.sin(clock * 4) * 0.15;
    const o = s.at(hero.x, hero.y, hero.dx, hero.dy);
    for (const b of [-1, 1]) {
      o.beam([-0.4, b * 0.45, z], [0.4, 0, z], 0.2, YELLOW, PATTERN.light, 0.1);
    }
    return;
  }
  const h = hero.h + liftAt(world, hero.x, hero.y, hero.h, clock);
  if (world.binned) {
    const layer = life.layer(flow, hero.x, hero.y, h);
    peeks(layer.at(hero.x, hero.y, hero.dx, hero.dy, h), look, clock);
    life.glow(hero.x, hero.y, 5, [255, 214, 120, 20 + 50 * life.dark], h);
    return;
  }
  const z = h + (hero.swims ? 0 : hero.z + world.above);
  const part = world.climbPart;
  const hands = { arm: hero.swims ? 0 : armed, blow: hits, flinch };
  const own: Pose = { ...pose, z, clock, state: hero.swims ? "swim" : state, ...hands };
  const how = part === null ? own : { ...own, state: "climb" as const, part };
  const doll = world.town.systems.ragdolls.of(hero);
  if (doll) {
    const dizzy = doll.asleep && world.vitals.condition === "up" ? clock : null;
    drawDoll(life.layer(flow, doll.x, doll.y, doll.floor.z), look, doll, false, dizzy);
  } else {
    const layer = life.layer(flow, hero.x, hero.y, h);
    drawPerson(layer, look, how);
    const back = layer.at(hero.x, hero.y, hero.dx, hero.dy);
    if (world.hauls) sackOn(back, z, world.job?.looks);
    else if (world.flashy && !hero.swims) bagOn(back, z, clock);
  }
  acts(h);
  life.glow(hero.x, hero.y, 5, [255, 214, 120, 20 + 50 * life.dark], h);
}

function stateOf({ z, vz, down, v, vx, vy, flails }: World["hero"]) {
  // As long as they go fast over the ground they roll, or slide on when they were thrown out of a car.
  if (z > 0 || vz > 0 || (down > 0 && Math.hypot(vx, vy) > 2)) return flails ? "flail" : "fly";
  if (down > 0) return "lie";
  return v > 5.5 ? "run" : v > 0.2 ? "walk" : "stand";
}

/**
 * Whoever plays, in the picture of the street: out of the window of their car, in the cab of a crane, or on foot. These are one
 * drawer, because each of them ends it: who sits in a car is not drawn on foot as well.
 */
export function drawMe(life: Life, others: readonly Other[], world: World, clock: number) {
  const s = life.solids;
  const { hero } = world;
  const { flow } = world;
  // The camera stays with your car, and its lamps and windscreen say which side is the front.
  const car = carOf(hero);
  if (car) {
    const { leans, armed } = world.fight;
    if (leans === null) return;
    drawAim(life, flow, world);
    // Nobody leans out of a tank: its turret does that.
    if (isTank(car)) return;
    const seat = hero.rides ? seatOfMine(world, others, car) : 0;
    drawLean(life, world, car, leans, lookOfMe(world), armed, swingOf(world), clock, seat);
    return;
  }
  const { run } = world.machines;
  if (run) {
    // They sit in the cab. A round of light on the ground shows where the hook comes down.
    const { x, y } = world.focus();
    const o = s.at(x, y, 1, 0);
    const wide = world.machines.holds ? 2.6 : 1.6;
    for (let k = 0; k < 8; k++) {
      const way = (k / 8) * Math.PI * 2 + clock * 0.6;
      const [a, b] = [Math.cos(way) * wide, Math.sin(way) * wide];
      o.box(
        [a - 0.16, a + 0.16],
        [b - 0.16, b + 0.16],
        [0.06, 0.12],
        [255, 214, 90],
        PATTERN.light,
      );
    }
    life.glow(x, y, wide * 5, [255, 214, 120, 60 + 90 * life.dark]);
    return;
  }
  // The metro is drawn on its own.
  if (metroOf(world) === null) drawMyself(life, world, clock);
}
