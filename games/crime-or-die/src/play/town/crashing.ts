/**
 * Driving into things: all that one car touches in a step, two that push each other away, and what that does to both and to who is in
 * them. Also a train that takes a car along, and somebody who beats one. How two boxes bounce is in `drive/car.ts`. No screen.
 */
import { knocked } from "../../drive/boat";
import {
  collide,
  collideTrailer,
  harm,
  harmAfloat,
  inBox,
  ON_WATER,
  speedOf,
} from "../../drive/car";
import { crashTips } from "../../drive/heft";
import { isBoat } from "../../drive/vehicles";
import { isTank } from "../army";
import { boxesOf, boxesOfHauler, boxOfTractor, onRampOf } from "../boxes";
import type { Guest } from "../guest";
import { APART } from "../height";
import type { Loose } from "../loose";
import { boxOfKerb } from "../nearby";
import { ARMOUR } from "../policecars";
import { isUnder } from "../sinking";
import type { Town } from "../town";
import { takesAlong } from "../tracks";
import { FALLS_IN } from "./cars";

/** How much a tram can take, in kilos of what hits it: less than it weighs, or nobody would ever do it. */
const TRAM_TOUGH = 6000;
/** Metres per second at most that somebody gets who is hit off a bike: then they land about twelve metres further. */
const OFF_BIKE = 11;
/** How much more it costs a car when it is a tank that drives into it. */
const CRUSHES = 2.5;
/** Metres from the middle of a trunk to its bark. Up to here a tree is a post for a car, and above it all of the trunk counts. */
const THICK = 0.5;

/** A train that runs into a car, or the other way round: how hard, or 0. Along its side you see and hear it scrape. */
export function rammed(town: Town, car: Loose): number {
  const { damage } = car;
  const hard = town.trains ? takesAlong(town.trains, car, town.flow.time) : 0;
  if (hard > 4) town.flash("glass", car.x, car.y);
  if (hard === 0 && car.damage > damage) town.grinds(car);
  return hard;
}

/** Everything one moving car runs into. */
export function crash(town: Town, car: Loose) {
  const driver = town.driverOf(car);
  const near = driver?.near ?? town.nearTo(car.x, car.y);
  if (!near) return;
  const v = speedOf(car);
  const floats = isBoat(car);
  const hurt = (hard: number, other: number) => {
    // Up in a truck you hardly feel a car that you push aside.
    const heavy = car.mass > 5000 && other > 0;
    driver?.bumped(heavy ? hard * Math.min(1, (2 * other) / (car.mass + other)) : hard);
    if (hard < 2) return;
    // A house does less to a tank than to anything else.
    const tough = isTank(car) ? 0.2 : 1;
    const much = floats && other > 0 ? harmAfloat : harm;
    car.damage = Math.min(100, car.damage + much(hard, car.mass, other) * tough);
    if (driver) driver.shake = Math.min(0.35, driver.shake + hard * 0.018);
    if (hard > 6) town.flash("glass", car.x, car.y);
  };
  if (!floats) town.systems.drivein.breakIn(car, near, driver);
  for (const w of near.wallsAt(car.h)) {
    if (w.bar && car.vehicle.high < 2.75) continue;
    if (w.low && town.systems.drivein.over(car, w, driver)) continue;
    // Of an open building that is a panel: see `ram` of `features/drivein/rules.ts`.
    if (w.piece) continue;
    const { vx, vy } = car;
    const hard = collide(car, w);
    hurt(hard, 0);
    if (hard > 4 && driver?.cracks) {
      // Whichever end of it hits the shop window.
      const end = (Math.sign(vx * Math.cos(car.dir) + vy * Math.sin(car.dir)) * car.long) / 2;
      const [ex, ey] = [car.x + Math.cos(car.dir) * end, car.y + Math.sin(car.dir) * end];
      driver.cracks(ex, ey, 1.3, vx * 0.5, vy * 0.5);
    }
    crashTips(car, car.vx - vx, car.vy - vy);
    if (car.trailer) hurt(collideTrailer(car, w) * 0.5, 0);
  }
  for (const c of near.carts) {
    if (v < 2 || !inBox(car, c.x, c.y, 0.9)) continue;
    // Lunch is over.
    town.trample(c, car.vx, car.vy, driver);
    if (driver) driver.shake = Math.min(0.35, driver.shake + 0.12);
    const keep = car.mass > 5000 ? 0.97 : 0.85;
    [car.vx, car.vy] = [car.vx * keep, car.vy * keep];
  }
  for (const k of near.kerbs) {
    if (Math.abs(k.x - car.x) + Math.abs(k.y - car.y) > car.long + 7) continue;
    if (Math.abs(k.h - car.h) > APART) continue;
    if (k.what === "car") {
      const probe = { ...car };
      if (collide(probe, boxOfKerb(k, town.stands.vehicleAt(k))) === 0) continue;
      town.meet(car, town.unpark(k), hurt);
      continue;
    }
    // A block is one of the walls.
    if (k.what === "block") continue;
    // No tree of the city is this thick. A giant of the jungle is as wide as a house.
    const thick = k.what === "tree" && (k.round ?? 0) > THICK ? (k.round ?? 0) : 0;
    if (!inBox(car, k.x, k.y, thick || (k.what === "tree" ? 0.3 : 0.15))) continue;
    if (k.what === "tree") {
      const still = { dir: 0, vx: 0, vy: 0, spin: 0, mass: 0 };
      const long = Math.max(0.7, thick * 1.8);
      hurt(collide(car, { x: k.x, y: k.y, long, wide: long, ...still }), 0);
    } else if (v > 2) {
      // It breaks, and costs a bit of speed. A lamp falls over.
      town.smash(k, car.vx, car.vy, driver);
      const keep = car.mass > 5000 ? 0.985 : 0.93;
      [car.vx, car.vy] = [car.vx * keep, car.vy * keep];
    }
  }
  if (!floats) town.systems.drivein.ram(car, near, driver, hurt);
  for (const o of [...town.loose]) {
    if (o !== car && !town.isHeld(o)) town.meet(car, o, hurt);
  }
  for (const r of town.haulers(car.x, car.y)) {
    if (Math.abs(r.h - car.h) > APART) continue;
    if (boxesOfHauler(r).some((b) => collide({ ...car }, b) > 0)) town.outOfYard(r);
  }
  for (const b of [...town.flow.bodies]) {
    // Over it or under it nothing touches.
    if (Math.abs(b.h - car.h) > APART) continue;
    if (Math.abs(b.x - car.x) + Math.abs(b.y - car.y) > (b.long + car.long) * 0.8 + 4) continue;
    if (onRampOf(b, car.x, car.y, car.h)) continue;
    const boxes = boxesOf(b);
    const hits = boxes.some((box) => {
      const own = { ...car };
      return collide(own, { ...box }) > 0 || (own.x !== car.x && b.kind !== "tram");
    });
    if (!hits) continue;
    if (b.kind === "tram") {
      // A tram does not give way: it pushes you along.
      let most = 0;
      for (const box of boxes) {
        const hard = collide(car, { ...box, mass: 0 });
        hurt(hard, 0);
        most = Math.max(most, hard);
      }
      town.batter(b, harm(most, TRAM_TOUGH, car.mass), driver ?? car.by, car.x, car.y);
      continue;
    }
    const other = town.outOfTraffic(b);
    if (other) town.meet(car, other, hurt);
  }
  // What follows is all at street level.
  if (Math.abs(car.h) > APART) return;
  for (const r of town.tractors(car.x, car.y)) {
    if (collide({ ...car }, boxOfTractor(r)) > 0) town.offField(r);
  }
  for (const p of town.planes(car.x, car.y)) hurt(collide(car, p), 0);
  for (const t of town.trailers) {
    if (town.fits(car, t)) continue;
    hurt(collide(car, t), t.mass);
    if (car.trailer) collideTrailer(car, t);
  }
  if (v < 3) return;
  for (const w of town.flow.people.walkers) {
    if (Math.abs(w.x - car.x) + Math.abs(w.y - car.y) > car.long + 2) continue;
    // On the deck of a ship, for one.
    if (Math.abs(w.low - car.h) > APART) continue;
    const boxes = car.trailer ? [car, car.trailer] : [car];
    if (!boxes.some((b) => inBox(b, w.x, w.y, 0.3))) continue;
    // Officers know where the others drive, and step aside.
    if (w.duty && town.police.has(car)) continue;
    if (!town.runDown(w, car.vx, car.vy, driver ?? car.by)) continue;
    const keep = car.mass / (car.mass + 75);
    [car.vx, car.vy] = [car.vx * keep, car.vy * keep];
  }
}
/** A blow lands on somebody who stays up: they shout, flinch and bleed a little. */
export function nick(town: Town, x: number, y: number, vx: number, vy: number, h: number) {
  town.flash("shout", x, y);
  town.show({ kind: "nick", x, y, h, vx, vy });
}
/** A car takes so much of its 100, as far as its armour lets that through. It does nothing else: nobody hears of it. */
export function wears(car: Loose, much: number) {
  car.damage = Math.min(100, car.damage + much * (ARMOUR[car.vehicle.name] ?? 1));
}
/** Somebody beats a car. Enough of it and it burns. */
export function dent(
  town: Town,
  car: Loose,
  much: number,
  vx: number,
  vy: number,
  by: Guest | null,
) {
  if (town.spares(car, by)) return;
  if (town.police.owns(car)) town.police.provoked(by, car);
  // It rocks a bit.
  const push = Math.min(0.2, 90 / car.mass);
  [car.vx, car.vy] = [car.vx + vx * push, car.vy + vy * push];
  wears(car, much);
  car.by = by;
  if (much >= 3) town.flash("glass", car.x, car.y);
  // A fist on the bonnet is a nudge, and a bat is not.
  if (by) town.systems.drivers.upset(car, by, much, by.shoots === true);
}

/**
 * One that was just pushed can stand against a wall. Then it cannot give way any more, and whatever pushed it
 * stops as if it hit that wall. Otherwise a lorry would drive right into it. Gives back how hard that was.
 */
function pins(town: Town, a: Loose, b: Loose): number {
  const near = town.driverOf(a)?.near ?? town.nearTo(b.x, b.y);
  if (!near || town.driverOf(b)) return 0;
  let stuck = false;
  for (const w of near.wallsAt(b.h)) {
    if (w.bar || w.low) continue;
    const { x, y } = b;
    collide(b, w);
    stuck ||= b.x !== x || b.y !== y;
  }
  return stuck ? collide(a, { ...b, vx: 0, vy: 0, spin: 0, mass: 0 }) : 0;
}
/** Two boats hit each other: both slide away over the water, and who stood on deck falls in. */
function bumps(town: Town, a: Loose, b: Loose, hard: number) {
  for (const [one, other] of [
    [a, b],
    [b, a],
  ] as const) {
    const share = other.mass / (one.mass + other.mass);
    if (one.float) knocked(one.float, hard, share);
    // Nobody on a ferry falls over because of a rubber boat.
    if ((one.mates ?? 0) > 0 && hard * Math.min(1, share * 2) > FALLS_IN) town.fallsIn(one, hard);
  }
}
/** Two that can both move run into each other. */
export function meet(town: Town, a: Loose, b: Loose, hurt: (hard: number, other: number) => void) {
  if (Math.abs(a.h - b.h) > APART || isUnder(a) || isUnder(b)) return;
  if (onRampOf(b, a.x, a.y, a.h) || onRampOf(a, b.x, b.y, b.h)) return;
  const [ax, ay, bx, by] = [a.vx, a.vy, b.vx, b.vy];
  const [px, py] = [b.x, b.y];
  const wet = isBoat(a) && isBoat(b);
  let hard = collide(a, b, wet ? ON_WATER : undefined);
  if (wet) bumps(town, a, b, hard);
  if (b.x !== px || b.y !== py) hard = Math.max(hard, pins(town, a, b));
  crashTips(a, a.vx - ax, a.vy - ay);
  crashTips(b, b.vx - bx, b.vy - by);
  if (a.trailer) hard = Math.max(hard, collideTrailer(a, b));
  if (b.trailer) hard = Math.max(hard, collide(a, b.trailer));
  if (hard <= 0) return;
  hurt(hard, b.mass);
  if (b.vehicle.family === "bike" && hard > 2) {
    // Whoever rides it falls off.
    const w = town.letOut(b, false);
    if (w) {
      const [wx, wy] = [a.vx * 0.9 + b.vx * 0.3, a.vy * 0.9 + b.vy * 0.3];
      // Close by, where you see them. At full speed they flew and slid forty metres, and looked gone (feedback 304).
      const less = Math.min(1, OFF_BIKE / (Math.hypot(wx, wy) || 1));
      town.flow.people.hit(w, wx * less, wy * less);
      town.splash(w.x, w.y, a.vx, a.vy, w.low);
    }
  }
  const driver = town.driverOf(a);
  /** What the police drive into themselves costs them less. */
  let tough = 1;
  if (driver && hard > 3 && town.police.owns(b)) {
    // Only when they drove into the police, and not the police into them.
    const [ex, ey] = [b.x - a.x, b.y - a.y];
    const far = Math.hypot(ex, ey) || 1;
    const [own, theirs] = [(ax * ex + ay * ey) / far, -(bx * ex + by * ey) / far];
    if (own > 4 && own > theirs * 1.3) town.police.provoked(driver, b);
    else tough = 0.25;
  }
  // Whoever chases somebody and pushes a car aside did not break it for money.
  if (!town.driverOf(b) && !town.police.has(b)) b.by = driver ?? a.by ?? b.by;
  const before = b.damage;
  // What a tank rolls over is worth nothing after that.
  if (isTank(a) && !isTank(b)) tough *= CRUSHES;
  b.damage = Math.min(100, b.damage + (wet ? harmAfloat : harm)(hard, b.mass, a.mass) * tough);
  if (driver && b.damage - before > 4) {
    town.harms(driver, { what: "dent", much: (b.damage - before) * 3 }, b.x, b.y);
  }
  if (driver) town.systems.drivers.upset(b, driver, hard, false);
}
