/**
 * Shots and explosions: who hears one, what a rocket does in a shop, and what a bang on the street does to all that stands, drives and walks
 * there, one car after the other. Also a car that burns until it goes. How far each reaches is in `play/bang.ts`. No screen.
 */
import { inBox, STEP } from "../../drive/car";
import { blast, hasHeft } from "../../drive/heft";
import { isBoat, isCargo, TRAMCAR } from "../../drive/vehicles";
import { LOUD, PANIC } from "../../people/arms";
import { AFLOAT, BELOW } from "../afloat";
import { isSoldier, isTank } from "../army";
import { type Bang, BOOM, bangOf } from "../bang";
import { boxesOf } from "../boxes";
import { wreckOf } from "../combo";
import type { Guest } from "../guest";
import { APART } from "../height";
import type { Loose } from "../loose";
import { ARMOUR, STEEL } from "../policecars";
import type { Town } from "../town";
import { isShip, SHIP } from "../vessel";
import { CHAIN } from "./rubble";

/** Somebody shoots here. Whoever hears it runs. `by`: who plays and did that, also out of the window of a shop. */
export function bang(town: Town, x: number, y: number, by: Guest | null = null) {
  if (by && by.shop !== 0) town.police.bares(by);
  town.police.crime(by, "shots", x, y);
  if (by) town.systems.callers.loud(by, 0, x, y);
  town.lastBang = { x, y, at: town.now };
  // A whole burst is one fright.
  if (town.now - town.banged < 0.25) return;
  town.banged = town.now;
  town.flow.people.alarm(x, y, LOUD, PANIC, "shot", by);
}
/** A rocket goes off in a shop or a station. It stays between those walls. Fireworks are a smaller one. */
export function boom(
  town: Town,
  x: number,
  y: number,
  h: number,
  shop: number,
  by: Guest | null,
  size = BOOM,
) {
  town.show({ kind: "blast", x, y, h, size });
  if (size < BOOM) town.show({ kind: "party", x, y, h, size });
  for (const g of town.guests) {
    if (g.shop === shop && town.reaches(by, g)) g.blasted(x, y, size, null, shop);
  }
  by?.quake(x, y, size);
  town.tears(x, y, h, shop, size, by);
}
/** What that does to the shop it goes off in. */
export function tears(
  town: Town,
  x: number,
  y: number,
  h: number,
  shop: number,
  size: number,
  by: Guest | null,
) {
  town.systems.glass.blast(x, y, shop, size, by);
  town.systems.drivein.wrecks(x, y, h, shop, size, by);
}

// --- Fire and water ---

export function burn(town: Town, car: Loose) {
  // Steel does not burn. And a ship only burns when its oil does: see `features/ships/rules-spills.ts`.
  if (isCargo(car.vehicle)) car.damage = 0;
  if (isShip(car)) return;
  if (car.damage < 85) return;
  if (car.fuse === Infinity) {
    car.fuse = car.damage >= 100 ? 2.5 : 6;
    town.flee(car);
  }
  if (car.fuse < -1) return;
  if (isBoat(car)) town.systems.oil.light(car.x, car.y, car.long / 2, car.by);
  // In a shop it does not burn alone.
  town.systems.fire.spread.light(car.x, car.y, car.h, 0, car.long / 2 + 0.7, 0.2 * STEP, car.by);
  car.fuse -= STEP;
  if (car.damage >= 100 && car.fuse > 2.5) car.fuse = 2.5;
  if (car.fuse > 0) return;
  if (car.vehicle.name === TRAMCAR) {
    // Never two cars of a tram at once, or you would see one bang instead of three.
    const wait = town.lastTram + 0.4 - town.now;
    if (wait > 0) {
      car.fuse = wait;
      return;
    }
    town.lastTram = town.now;
  }
  explode(town, car);
}

/** Bang. How big, that says `bangOf`. Who caused it also gets the money for all that follows from it. */
function explode(town: Town, car: Loose) {
  const bang = bangOf(car);
  const tank = car.trailer?.kind === "tank";
  car.damage = 100;
  car.fuse = -2;
  town.systems.fire.kindle(null, car);
  const { x, y } = car.trailer && tank ? car.trailer : car;
  if (tank) car.trailer = null;
  town.burst({ x, y, h: car.h }, bang, car.by, car);
}
/** An explosion at a spot. `car`: what exploded there, or null for a rocket. `safe`: the tank that shot it takes no harm. */
export function burst(
  town: Town,
  at: { x: number; y: number; h: number },
  bang: Bang,
  by: Guest | null,
  car: Loose | null,
  safe: Loose | null = null,
) {
  const { wrecks, pushes, spreads, pays, pierces = 1 } = bang;
  const { x, y, h } = at;
  const own = car ? undefined : (by ?? undefined);
  // Of the army: it leaves their own soldiers and what they drive alone, or one rocket would be the end of a squad.
  const theirs = !car && by?.police === true;
  // A boat right beside a bridge lies below it too: the water does (decision 600). Every page hears this height, and no other one.
  const isBelow = car !== null && isBoat(car) && town.flow.decks.near(x, y, pushes).length > 0;
  const here = { x, y, h: isBelow ? BELOW : h };
  town.show({ kind: "blast", ...here, size: pushes }, car ?? undefined, own);
  const away = (px: number, py: number): [number, number, number] => {
    const [dx, dy] = [px - x, py - y];
    const far = Math.hypot(dx, dy) || 1;
    return [dx / far, dy / far, far];
  };
  /** The deck of a bridge lies in between, so nothing happens there (decision 600). Asked last: most of it is too far away. */
  const isShut = (to: { x: number; y: number }, high: number) =>
    town.floors.keepsApart(here, { x: to.x, y: to.y, h: high });
  for (const g of town.guests) {
    // A car that explodes is nobody's weapon, whoever began it.
    if (!car && !town.reaches(by, g)) continue;
    g.blasted(x, y, pushes, car, 0, here.h);
  }
  // Parked cars and those in traffic come loose first, then all of them fly.
  for (const k of town.roundOf(x, y, pushes)?.kerbs ?? []) {
    const [nx, ny, far] = away(k.x, k.y);
    if (far > pushes || isShut(k, k.h === AFLOAT ? BELOW : k.h)) continue;
    if (k.what === "car") town.unpark(k);
    else if (k.what === "tree") {
      if (far < wrecks * 1.3) town.systems.fire.kindle(k, null);
    } else if (k.what === "loose") {
      town.stands.take(k.key, k.x, k.y);
      if (k.pole) town.show({ kind: "topple", x: k.x, y: k.y, h: k.h, vx: nx, vy: ny });
    }
  }
  for (const b of [...town.flow.bodies]) {
    if (Math.abs(b.h - h) > 4) continue;
    if (b.kind === "tram") {
      // It is heavy: only fire right beside it, or a big one, throws it off its rails.
      const near = spreads ? pushes * 0.8 : wrecks;
      const isNear = boxesOf(b).some((o) => inBox(o, x, y, near));
      if (isNear && !isShut(b, b.h)) town.derail(b, by);
    } else if (away(b.x, b.y)[2] < pushes && b.vehicle && !isShut(b, b.h)) town.outOfTraffic(b);
  }
  if (Math.abs(h) < SHIP.deck + 3 && !isShut(here, BELOW))
    town.systems.oil.light(x, y, Math.max(1.5, wrecks), by);
  for (const c of town.loose) {
    if (c === car) continue;
    // A ship of a hundred metres does not move because of that, but it does get a hole.
    if (isShip(c)) {
      if (!isShut(c, BELOW)) town.systems.ships.spills.hit(c, x, y, bang, by);
      continue;
    }
    const [nx, ny, middle] = away(c.x, c.y);
    // Of something long the end can be close by.
    const far = Math.max(0, middle - Math.max(0, c.long / 2 - 2.5));
    if (far > pushes || isShut(c, isBoat(c) ? BELOW : c.h)) continue;
    // What has springs goes up on the side of the blast, and over when it is close.
    if (hasHeft(c)) blast(c, x, y, pushes);
    else {
      const force = Math.min(12, ((1 - far / pushes) * 16 * 1500) / c.mass + 1);
      c.vx += nx * force;
      c.vy += ny * force;
      c.spin += (c.dice - 0.5) * 6;
    }
    if ((!car && town.spares(c, by)) || (c === safe && isTank(c))) continue;
    if (theirs && town.police.owns(c)) continue;
    const steel = STEEL[c.vehicle.name];
    const armour = steel ?? ARMOUR[c.vehicle.name];
    if (town.police.owns(c)) town.police.provoked(by, c);
    if (armour && far < wrecks) {
      // It takes more than one.
      c.by = by ?? c.by;
      c.damage = Math.min(100, c.damage + 110 * armour * pierces);
      if (c.damage >= 100) c.fuse = Math.min(c.fuse, 0.4 + c.dice * 0.6);
    } else if (far < wrecks) {
      c.by = by ?? c.by;
      c.damage = 100;
      // One after the other, so you see it roll on.
      c.fuse = Math.min(c.fuse, 0.4 + far / 40 + c.dice * 0.6);
    } else if (spreads && !steel && !town.driverOf(c) && !isCargo(c.vehicle)) {
      // It flies away on fire. A moment later it goes too, somewhere else.
      c.by = by ?? c.by;
      c.damage = Math.max(c.damage, 92);
      c.fuse = Math.min(c.fuse, 1 + 1.6 * (far / pushes) + c.dice * 1.3);
    } else {
      c.by ??= by;
      c.damage = Math.min(Math.max(84, c.damage), c.damage + 30 * (armour ?? 1));
    }
  }
  // Whoever was still in there comes out burning, each to another side.
  if (car) {
    const stayed = car.aboard.splice(0).slice(0, 7);
    stayed.forEach((look, k) => {
      const turn = car.dir + 1.2 + (k * 6.28) / stayed.length;
      town.flow.people.join(car.x + Math.cos(turn) * 1.4, car.y + Math.sin(turn) * 1.4, look);
    });
  }
  for (const w of town.flow.people.walkers) {
    const [nx, ny, far] = away(w.x, w.y);
    if (far >= pushes || (theirs && isSoldier(w.kind.name)) || isShut(w, w.low)) continue;
    const counts = town.flow.people.hit(w, nx * 16, ny * 16);
    if (w.state === "fly") town.mess.ignite(w, 5.5);
    if (counts) town.fells(by, w.x, w.y, w.hurt ? w.kind.name : undefined);
  }
  if (by) town.chains.set(by, town.now + CHAIN);
  // On a bridge over it the street does not notice.
  const low = Math.abs(h) <= APART;
  if (low) town.systems.glass.blast(x, y, 0, pushes, by, car !== null);
  town.systems.drivein.wrecks(x, y, h, 0, pushes, by);
  if (low) town.systems.glass.lights(x, y, h, wrecks, by);
  town.flow.people.alarm(x, y, Math.max(LOUD, pushes * 2.4), PANIC);
  town.police.crime(by, "blast", x, y);
  const what = car ? wreckOf(car.vehicle.name) : "blast";
  if (pays > 0) town.harms(by, { what, much: pays }, x, y);
}
