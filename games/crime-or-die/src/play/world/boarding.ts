/**
 * Getting in and out: what they could get into from where they stand, the wheel of it, a crane, and where they come out. What the one key
 * does first when there is more than one thing for it: `use` in `world.ts`. No screen.
 */
import { inBox, speedOf, type Box } from "../../drive/car";
import { ON_ROUND, TRAMCAR, isBoat, vehicleOf } from "../../drive/vehicles";
import { CRAFT } from "../../traffic/ferries";
import { LEAPS, ashore, boxOfRound } from "../afloat";
import { isTank } from "../army";
import { TRACTOR, boxOfTractor, boxesOf, boxesOfHauler } from "../boxes";
import { placeOf } from "../garage";
import { carOf } from "../guest";
import { APART } from "../height";
import { JUMP, SLOW, type Loose } from "../loose";
import { Machines } from "../machines";
import { boxOfKerb } from "../nearby";
import { BODY } from "../shove";
import { fellIn } from "../sinking";
import { isShip } from "../vessel";
import type { World } from "../world";

/** Something they can get into. */
export interface Door {
  label: string;
  get: () => Loose | null;
  /** Somebody else has the wheel, so they sit down beside them. */
  along: boolean;
  /** It is a bus that drives by a timetable. */
  line: boolean;
  /** It is the wheel of a ship they stand on. */
  helm?: boolean;
  /** The team bought it. */
  ours?: boolean;
}

  /** The crane they can climb into from here. */
  export function craneHere(me: World): ReturnType<Machines["near"]> {
    const { x, y, down, z } = me.hero;
    if (carOf(me.hero) || down > 0 || z > 0 || me.away || me.held) return null;
    return me.machines.run ? null : me.machines.near(x, y);
  }
  /** What they could get into from here. */
  export function within(me: World): Door | null {
    const { x, y, down, z, h } = me.hero;
    const { town } = me;
    // In a shop there only is one when somebody drove in.
    const drovenIn = me.inside?.open === true;
    if (carOf(me.hero) || down > 0 || z > 0 || me.machines.run) return null;
    if (me.held || (me.away && !drovenIn)) return null;
    let [best, least] = [null as Door | null, 1.9];
    const try_ = (
      b: Box,
      label: string,
      get: Door["get"],
      along = false,
      line = false,
      leaps = 0,
      ours = false,
    ) => {
      const [dx, dy, c, s] = [x - b.x, y - b.y, Math.cos(b.dir), Math.sin(b.dir)];
      const far = Math.hypot(
        Math.max(0, Math.abs(dx * c + dy * s) - b.long / 2),
        Math.max(0, Math.abs(dy * c - dx * s) - b.wide / 2),
      );
      const out = Math.max(0, far - leaps);
      if (out < least) [best, least] = [{ label, get, along, line, ours }, out];
    };
    for (const c of me.loose) {
      if (Machines.isBox(c) || town.isHeld(c) || c.vehicle.name === TRAMCAR) continue;
      const own = town.ships.of(c);
      if (isShip(c) || (own?.carries(h) && own.holds(x, y))) {
        // On its deck: only at its wheel, and with nobody there yet.
        const there = own?.carries(h) && own.atHelm(x, y);
        if (!there || town.driverOf(c) || !town.hasSeat(c)) continue;
        return { label: c.vehicle.label, get: () => c, along: false, line: false, helm: true };
      }
      const floats = isBoat(c);
      // Out of the water they climb in under a bridge too.
      const level = (floats && me.hero.swims) || Math.abs(c.h - h) < APART;
      if (c.damage >= 100 || !level || !town.hasSeat(c)) continue;
      const along = town.driverOf(c) !== null;
      // Nobody climbs on top of a tank that drives.
      if ((along || isTank(c)) && speedOf(c) > SLOW) continue;
      const ours = placeOf(c.from) >= 0;
      try_(c, c.vehicle.label, () => c, along, false, floats ? LEAPS : 0, ours);
    }
    if (drovenIn) return best;
    // At the wheel of a ferry that sails by itself.
    const ferry = me.transit.ferry();
    if (ferry && town.ships.atWheel(ferry.n, x, y)) {
      const { label } = vehicleOf(CRAFT.name);
      const get = () => town.offLine(ferry.n);
      return { label, get, along: false, line: false, helm: true };
    }
    for (const r of town.tractors(x, y)) {
      try_(boxOfTractor(r), TRACTOR.label, () => town.offField(r));
    }
    for (const r of h > -APART || me.hero.swims ? town.floaters(x, y) : []) {
      const { label } = vehicleOf(ON_ROUND[r.boat ?? ""] ?? "splashback");
      try_(boxOfRound(r), label, () => town.offRound(r), false, false, LEAPS);
    }
    for (const r of town.haulers(x, y)) {
      if (Math.abs(r.h - h) > APART) continue;
      const label = vehicleOf(r.vehicle).label;
      try_(boxesOfHauler(r)[0] as Box, label, () => town.outOfYard(r));
    }
    for (const k of me.near.kerbs) {
      if (k.what !== "car" || Math.abs(k.h - h) > APART) continue;
      const v = town.stands.vehicleAt(k);
      const leaps = v.family === "boat" ? LEAPS : 0;
      try_(boxOfKerb(k, v), v.label, () => town.unpark(k), false, false, leaps);
    }
    for (const b of me.flow.bodies) {
      if (!b.vehicle || b.v > SLOW || Math.abs(b.x - x) + Math.abs(b.y - y) > 30) continue;
      if (Math.abs(b.h - h) > APART) continue;
      const v = b.vehicle;
      const line = b.service !== undefined;
      for (const box of boxesOf(b)) try_(box, v.label, () => town.outOfTraffic(b), false, line);
    }
    return best;
  }
  /** Into the car next to them. */
  export function getIn(me: World): boolean {
    const near = me.within();
    const car = near?.get();
    if (!car) return false;
    if (near?.along) me.town.rideAlong(me, car);
    else me.drives(car);
    return true;
  }
  export function workCrane(me: World): boolean {
    const crane = craneHere(me);
    if (!crane) return false;
    me.machines.start(crane.machine);
    Object.assign(me.hero, { v: 0, dx: crane.machine.dx, dy: crane.machine.dy });
    return true;
  }
  export function drives(me: World, car: Loose) {
    me.town.board(me, car);
    Object.assign(me.hero, { car, rides: null, swims: false });
    me.last = car;
  }

  /** Whether the car they sit in has nobody at the wheel any more. Then they can drive on. */
  export function canTakeWheel(me: World): boolean {
    const { rides } = me.hero;
    if (me.held) return false;
    return rides !== null && rides.damage < 100 && !me.town.driverOf(rides);
  }
  export function takeWheel(me: World): boolean {
    const { rides } = me.hero;
    if (!rides || !canTakeWheel(me)) return false;
    me.drives(rides);
    return true;
  }

  export function getOut(me: World): boolean {
    const { hero } = me;
    const car = carOf(hero);
    if (!car) return false;
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const v = speedOf(car);
    const drove = car === hero.car;
    const at = me.beside(car, drove);
    if (!at) return false;
    const { x, y, side, swims, deck } = at;
    const h = deck ?? (isBoat(car) ? 0 : car.h);
    Object.assign(hero, { x, y, car: null, rides: null, dx: c, dy: s, v: 0, h, swims });
    // From its middle to its wheel can be many metres, and nobody sent them there.
    if (deck !== undefined) me.was = { x, y };
    // Out of a boat they jump in the water, however fast it goes. And from the wheel of a ship they step on its deck.
    if (v <= JUMP || swims || deck !== undefined) return true;
    // Out of a car that drives: over the ground beside it, while the car goes on without them.
    const keep = Math.min(0.85, 15 / v);
    const [vx, vy] = [car.vx * keep - s * side * 3, car.vy * keep + c * side * 3];
    Object.assign(hero, { vx, vy, vz: 1.6, z: 0.05, down: 0.5 + Math.min(0.9, v * 0.05) });
    hero.flails = false;
    me.shake = Math.max(me.shake, Math.min(0.3, v / 60));
    if (drove) car.wild = true;
    return true;
  }
  /** Beside their own door, or the one on the other side when there is a wall. */
  export function beside(me: World, 
    car: Loose,
    drove: boolean,
  ): { x: number; y: number; side: number; swims: boolean; deck?: number } | null {
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const walls = me.near.wallsAt(car.h).filter((w) => !w.bar);
    const ship = me.town.ships.of(car);
    /** On its own deck, at the wheel. */
    const stays = () => {
      if (!ship) return null;
      const { helm, deck } = ship.plan;
      const [x, y] = ship.toMap(helm.a, helm.b);
      return { x, y, side: 1, swims: false, deck };
    };
    if (isShip(car)) return stays();
    if (isBoat(car) || fellIn(car)) {
      const free = (x: number, y: number) => !walls.some((w) => inBox(w, x, y, BODY));
      const { x, y, dry } = ashore(car, me.town.ground, free);
      // At a pier they step off it. At sea they stay on board, if there is room to stand. Out of a car that sinks they swim.
      return (dry ? null : stays()) ?? { x, y, side: -1, swims: !dry };
    }
    for (const side of drove ? [-1, 1] : [1, -1]) {
      const off = side * (car.wide / 2 + 0.6);
      const [x, y] = [car.x - s * off, car.y + c * off];
      if (!walls.some((w) => inBox(w, x, y, BODY))) return { x, y, side, swims: false };
    }
    return null;
  }

  /** Leaves the trailer behind. Only when they stand still. */
  export function drop(me: World): boolean {
    const { car } = me.hero;
    return car !== null && me.town.uncouple(car);
  }
