/**
 * At the wheel of a car: what somebody who drives it does to it in a step, who they drive over in a shop, and whether a blow throws them out
 * of it, or off a boat. How a car drives: `drive/car.ts`. At the wheel of a boat: `features/boats/player.ts`. No
 * screen.
 */
import { drive, driveOf, HANDS_OFF, inBox, STEP, speedOf } from "../../drive/car";
import { hasHeft } from "../../drive/heft";
import { isBoat, isSki } from "../../drive/vehicles";
import { painOf } from "../../people/health";
import { isTank } from "../army";
import { APART } from "../height";
import type { Loose } from "../loose";
import { HIT } from "../shove";
import { fellIn } from "../sinking";
import { gripOf } from "../tuning";
import type { Wish } from "../wish";
import type { World } from "../world";

/** Seconds on its side or its roof before a car with somebody in it catches fire. */
const BURNS_AFTER = 6;
/** Metres per second that somebody thrown by a car, or out of one, flies at most. */
export const FURTHEST = 18;
/** Metres per second a bike can go sideways before it slips away under you. */
const SLIP = 12;

export function steer(me: World, car: Loose, wish: Wish) {
  if (isBoat(car)) {
    me.mooring.helm(car, wish);
    return;
  }
  const { hero, town } = me;
  if (town.depths.takes(car) || fellIn(car)) {
    // No wheel and no pedal does a thing any more.
    town.depths.floats(car);
    town.depths.parts(car);
    car.idle = 0;
    [hero.x, hero.y, hero.h] = [car.x, car.y, 0];
    [hero.dx, hero.dy] = [Math.cos(car.dir), Math.sin(car.dir)];
    return;
  }
  const wreck = car.damage >= 100;
  const under = me.ground(car.x, car.y, car.h < -APART, car.h);
  me.help.street = town.ground.street(car);
  const rough = driveOf(car) && ["offroad", "pickup", "tractor"].includes(car.vehicle.drive);
  const tune = town.tuneOf(car);
  const grip = under.grip * town.grip * gripOf(tune);
  const drag = under.drag * (rough ? 0.4 : 1);
  const from = { x: car.x, y: car.y };
  const boost = me.bottles.burns(car, wish);
  const drives = () => {
    drive(car, wreck ? HANDS_OFF : wish, grip, drag, me.help, boost);
    if (!boost && (me.bottles.wild || tune.nitro > 0)) me.bottles.fades(car);
  };
  me.hardest = 0;
  if (hasHeft(car)) {
    const side = Math.sign(Math.sin(wish.toward - car.dir)) || 1;
    town.heave(car, drives, wish.push > 0 ? side : Math.sign(wish.turn));
    // Nobody lies there for ever: it begins to burn, and then they had better be out.
    if ((car.heft?.lies ?? 0) > BURNS_AFTER) car.damage = Math.max(car.damage, 85);
  } else {
    if (town.floors.flies(car)) {
      // In the air no wheel does a thing.
      car.x += car.vx * STEP;
      car.y += car.vy * STEP;
      car.dir += car.spin * STEP;
    } else drives();
    town.land(car, from.x, from.y);
  }
  car.idle = 0;
  [hero.x, hero.y, hero.h] = [car.x, car.y, car.h];
  [hero.dx, hero.dy] = [Math.cos(car.dir), Math.sin(car.dir)];
  const [vx, vy] = [car.vx, car.vy];
  town.crash(car);
  me.payouts.leaps(car);
  mows(me, car);
  town.couple(car);
  me.holdOn(car, vx, vy);
  // Who flies out of it feels nothing yet: that comes with what they land on.
  if (hero.car === car) me.hurt(painOf("crash", me.hardest), "crash");
}

/** Whoever stands in the way of their car in a shop they drove into. */
function mows(me: World, car: Loose) {
  const { hole, town } = me;
  const v = speedOf(car);
  if (!hole || v < HIT) return;
  hole.people.forEach((p, n) => {
    const [x, y] = hole.toMap(p.a, p.b);
    if (p.down > 0 || !inBox(car, x, y, 0.4)) return;
    town.systems.ragdolls.because(p, "car");
    const keep = Math.min(1, 14 / v);
    const shove = { vx: car.vx * keep, vy: car.vy * keep, hurts: v > 5, burns: false };
    town.brawl(hole, n, 100, shove, me);
    me.shake = Math.max(me.shake, 0.25);
  });
}

/** Too hard a blow throws them over the bonnet. Off a bike it takes a bit less, and a wild slide does it. */
export function holdOn(me: World, car: Loose, vx: number, vy: number) {
  const { hero, hardest } = me;
  if (hero.car !== car || isTank(car) || me.vitals.steady) return;
  const wheels = car.vehicle.family === "bike";
  const bike = wheels || isSki(car.vehicle);
  const slip = Math.abs(vy * Math.cos(car.dir) - vx * Math.sin(car.dir));
  const lost = Math.hypot(vx - car.vx, vy - car.vy);
  const chance = (hardest - (bike ? 9 : 12)) / (bike ? 14 : 16);
  const dice = Math.abs(Math.sin(me.town.now * 77.7 + car.dice * 40));
  if (chance <= dice * 0.9 && !(wheels && slip > SLIP)) return;
  const v = Math.hypot(vx, vy);
  if (v < 3) return;
  if (me.belted) {
    // It holds them back, and that they feel.
    me.shake = Math.max(me.shake, 0.4);
    return;
  }
  const keep = Math.min(0.75, FURTHEST / v);
  Object.assign(hero, { car: null, v: 0, x: car.x, y: car.y, dx: vx / v, dy: vy / v });
  Object.assign(hero, { vx: vx * keep, vy: vy * keep });
  const blow = Math.max(hardest, lost) > 2.2;
  Object.assign(hero, {
    z: blow ? 1.6 : 0.4,
    vz: blow ? Math.min(5, 1.5 + v * 0.14) : 0.5,
    down: 1.4,
    flails: true,
  });
  car.wild = speedOf(car) > 3;
  me.shake = Math.max(me.shake, 0.3);
  me.harm.throws("crash");
  me.town.flash("shout", car.x, car.y);
}
