/**
 * Every loose boat: one step of one that sails, one that lies still in the wind, a wreck that goes down, and who tied which one up. And what the
 * sea hears of all boats before each step. How a boat moves by itself is in `drive/boat.ts` and `play/afloat.ts`. Where somebody can step into
 * one that still lies at its pier: `play/town/boats.ts`. No screen.
 */
import {
  type Boost,
  collide,
  HANDS_OFF,
  harm,
  ON_WATER,
  STEP,
  type Steering,
} from "../../drive/car";
import { drifts, LEE, type Moor } from "../../drive/drift";
import { isBoat, ON_ROUND, vehicleOf } from "../../drive/vehicles";
import { DRIVES } from "../../drive/vehicles/drives";
import { bank, boxOfRound, levelOf, rams, sail } from "../../play/afloat";
import type { Guest } from "../../play/guest";
import { APART } from "../../play/height";
import type { Loose } from "../../play/loose";
import { boxOfKerb } from "../../play/nearby";
import { isUnder, sinks } from "../../play/sinking";
import type { Town } from "../../play/town";
import { isShip } from "../../play/vessel";

/** Metres round whoever plays where boats on their round make waves. */
const AWASH = 150;
/** So many times as heavy as what bumps into it, and a boat does not feel that. */
const TOWERS = 15;
/** How much of a blow is left when a boat hits a quay or a ship. */
const SOFT = 0.7;
/** The damage of a race boat that goes over backwards. */
const OVER = 14;

export class Boats {
  /** The last boat that everybody tied up or left at anchor: that one stays for the day (row 480). */
  readonly moored = new Map<Guest, Loose>();
  /** Those that went over the water in this step by what somebody wants, or by how fast they went. */
  readonly sailed = new Set<object>();
  constructor(protected readonly town: Town) {}

  /** The sea, and what every boat leaves behind on it. */
  begin() {
    const { town, sailed } = this;
    const { sea, flow } = town;
    const near = (x: number, y: number, far: number) => (town.closest(x, y)?.far ?? far) < far;
    const boats = town.loose.filter(isBoat);
    const rounds = () =>
      town.guests.flatMap((g) => {
        const { x, y } = g.focus();
        return flow.rounds.at(flow.time, x - AWASH, y - AWASH, x + AWASH, y + AWASH);
      });
    const ferries = flow.ferries.all(town.systems.ships.clock ?? flow.time);
    sea.step(flow.time, boats, near, rounds, (car) => sailed.has(car), ferries);
    sailed.clear();
  }

  /** One step of a boat: the water, the shore, and everything it runs into. Nobody at the wheel: it glides on. */
  sails(car: Loose, wish: Steering, boost: Boost | null = null) {
    const { town } = this;
    const { ground, sea } = town;
    this.sailed.add(car);
    const manned = wish !== HANDS_OFF;
    const at = town.driverOf(car);
    if (at && manned && !isShip(car)) town.systems.rafts.ploughs(car, at);
    const loops = car.float?.loops ?? 0;
    const shore = sail(car, wish, { ground, decks: town.flow.decks, sea, manned, boost });
    // The wind got below it, and it went over backwards. Whoever steers it is strapped in.
    if ((car.float?.loops ?? 0) > loops) {
      car.damage = Math.min(100, car.damage + OVER);
      town.flash("shout", car.x, car.y);
    }
    // One on its round that feels a bump comes off it. Much bigger ones do not even notice.
    for (const r of town.floaters(car.x, car.y)) {
      const { mass } = DRIVES[vehicleOf(ON_ROUND[r.boat ?? ""] ?? "splashback").drive];
      if (mass > car.mass * TOWERS) continue;
      if (collide({ ...car }, boxOfRound(r)) > 1.5) town.offRound(r);
    }
    const adrift = town.systems.rafts.all.map((raft) => raft.meets(car));
    const hard = Math.max(shore, rams(car, town.flow), ...adrift);
    town.crash(car);
    const driver = town.driverOf(car);
    // Back on the water after a jump.
    const slam = car.float?.slam ?? 0;
    if (driver && slam > 1) driver.shake = Math.max(driver.shake, Math.min(0.3, slam * 0.05));
    if (hard < 2) return;
    if (isShip(car)) town.systems.ships.bumped(car, hard);
    // A bump against a quay costs less than one against a wall.
    driver?.bumped(hard * SOFT);
    car.damage = Math.min(100, car.damage + harm(hard * SOFT, car.mass, 0));
    if (driver) driver.shake = Math.min(0.35, driver.shake + hard * 0.014);
    if (hard > 7) town.flash("glass", car.x, car.y);
  }

  /** A boat that lies still: it goes with the wind, unless somebody tied it up (row 479). It bumps into nothing hard enough to break. */
  drifts(car: Loose) {
    const { town } = this;
    const { ground, sea, flow } = town;
    drifts(car, sea.windAt(car.x, car.y, LEE), STEP, car.moor ?? null);
    if (car.moor?.rope === 0) return;
    car.h = levelOf(car, flow.decks);
    bank(ground.wet, car);
    rams(car, flow);
    for (const raft of town.systems.rafts.all) raft.meets(car);
    for (const o of town.loose) {
      if (o === car || !isBoat(o) || town.isHeld(o) || isUnder(o) || isUnder(car)) continue;
      // What lies there tied up does not give way.
      if (Math.hypot(o.x - car.x, o.y - car.y) > (o.long + car.long) / 2) continue;
      collide(car, o.moor?.rope === 0 ? { ...o, vx: 0, vy: 0, spin: 0, mass: 0 } : o, ON_WATER);
    }
    for (const k of town.stands.kerbsNear(car.x, car.y)) {
      if (k.what !== "car" || town.stands.taken.has(k.key)) continue;
      if (Math.abs(k.h - car.h) > APART) continue;
      const box = boxOfKerb(k, town.stands.vehicleAt(k));
      if (Math.hypot(k.x - car.x, k.y - car.y) > (box.long + car.long) / 2) continue;
      collide(car, { ...box, vx: 0, vy: 0, spin: 0, mass: 0 });
    }
  }

  /** One step of a wreck that goes down. */
  goesUnder(car: Loose) {
    const { town } = this;
    const burnt = isUnder(car);
    if (sinks(car)) {
      town.flash("plunge", car.x, car.y);
      town.remove(car);
    } else if (!burnt && isUnder(car)) {
      // The water puts it out.
      car.doused = true;
      for (const f of town.systems.fire.all) if (f.car === car) f.left = 0;
    }
  }

  /**
   * Somebody ties a boat up, drops its anchor, or lets it go again: null. **Call `town.moors`, and below `town.slips`, never these:** the town of
   * the owner's device writes down there that every page has to hear how it is held now.
   */
  moors(who: Guest, car: Loose, moor: Moor | null) {
    car.moor = moor;
    if (moor) this.moored.set(who, car);
    else if (this.moored.get(who) === car) this.moored.delete(who);
  }
  /** What a boat was tied to is gone. */
  slips(car: Loose) {
    for (const [who, own] of this.moored) if (own === car) this.moored.delete(who);
    car.moor = null;
  }
}
