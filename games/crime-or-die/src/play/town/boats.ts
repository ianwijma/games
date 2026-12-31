/**
 * Boats: a wreck that goes down, where somebody can step into one, the marinas, the hatches and the buyers by the water, one that lies still
 * in the wind, and one step of one that sails. How a boat moves is in `drive/boat.ts` and `play/afloat.ts`. No screen.
 */
import { HANDS_OFF, ON_WATER, STEP, collide, harm, type Boost, type Steering } from "../../drive/car";
import { LEE, drifts, type Moor } from "../../drive/drift";
import { DRIVES, ON_ROUND, isBoat, vehicleOf } from "../../drive/vehicles";
import type { House } from "../../map/finder";
import { denDoor, densOf } from "../../shops/den";
import { ashore, bank, boxOfRound, levelOf, rams, sail } from "../afloat";
import { docksOf, type Dock } from "../docks";
import type { Guest } from "../guest";
import { APART } from "../height";
import type { Kerb } from "../kerb";
import type { Loose } from "../loose";
import { marinasOf, type Marina } from "../marinas";
import { boxOfKerb } from "../nearby";
import { isUnder, sinks } from "../sinking";
import type { Spot } from "./piers";
import { isShip } from "../vessel";
import { type WaterDoor, waterDoorsOf } from "../waterdoor";
import type { Town } from "../town";

/** So many times as heavy as what bumps into it, and a boat does not feel that. */
const TOWERS = 15;
/** How much of a blow is left when a boat hits a quay or a ship. */
const SOFT = 0.7;
/** The damage of a race boat that goes over backwards. */
const OVER = 14;

  /** One step of a wreck that goes down. */
  export function goesUnder(town: Town, car: Loose) {
    const burnt = isUnder(car);
    if (sinks(car)) {
      town.flash("plunge", car.x, car.y);
      town.remove(car);
    } else if (!burnt && isUnder(car)) {
      // The water puts it out.
      car.doused = true;
      for (const f of town.fires) if (f.car === car) f.left = 0;
    }
  }
  /** Where somebody stands dry who wants to get in a boat at a pier. Null: only from the water. */
  export function berth(town: Town, k: Kerb): Spot | null {
    let at = town.berths.get(k.key);
    if (at === undefined) {
      const box = boxOfKerb(k, town.stands.vehicleAt(k));
      const { x, y, dry } = ashore(box, town.ground, () => true);
      at = dry ? { x, y } : null;
      town.berths.set(k.key, at);
    }
    return at;
  }
  /** The hatches by the water that go to a safehouse. */
  export function waterDoors(town: Town): readonly WaterDoor[] {
    if (town.byWater) return town.byWater;
    const { flow, ground, stands } = town;
    const inHouse = ({ x: hx, y: hy, ux, uy, width, depth }: House, x: number, y: number) => {
      const [ex, ey] = [x - hx, y - hy];
      const [along, deep] = [Math.abs(ex * ux + ey * uy), Math.abs(ey * ux - ex * uy)];
      return along < width / 2 + 0.6 && deep < depth / 2 + 0.6;
    };
    const blocked = (x: number, y: number) =>
      [...flow.finder.housesIn(x, y, x, y)].some((h) => inHouse(h, x, y)) ||
      stands
        .kerbsNear(x, y)
        .some((k) => k.what !== "car" && Math.hypot(k.x - x, k.y - y) < (k.round ?? 0.5) + 0.3) ||
      flow.roads
        .stretchesIn(x - 60, y - 60, x + 60, y + 60)
        .some((s) => s.line.nearest(x, y).off < s.half);
    const doors = densOf(flow.city).map((unit) => {
      const [x, y] = denDoor(unit);
      return [unit, { x, y }] as const;
    });
    const { moored } = stands;
    const shore = { moored, wet: ground.wet, blocked, berth: (k: Kerb) => town.berth(k) };
    town.byWater = waterDoorsOf(doors, shore);
    return town.byWater;
  }
  /** Where somebody buys boats: see `docks.ts`. */
  export function docks(town: Town): Dock[] {
    const { ground, stands, flow } = town;
    // Not where a crane or a ship is at work.
    const blocked = (x: number, y: number) => !flow.works.isClear(x, y, 6);
    // A boat of the most usual size, along the pier.
    const boat = { long: 7, wide: 2.4, vx: 0, vy: 0, spin: 0, mass: 1 };
    return docksOf({
      ...{ moored: stands.moored, wet: ground.wet, blocked },
      berth: (k) => town.berth(k),
      foot: (x, y, dir) => {
        const at = ashore({ x, y, dir, ...boat }, ground, () => true);
        return at.dry ? { x: at.x, y: at.y } : null;
      },
    });
  }
  /** The closest place at a pier with water under it, where somebody can step into a boat. */
  export function mooringNear(town: Town, x: number, y: number): Kerb | undefined {
    const { moored, taken } = town.stands;
    const far = (k: Kerb) => Math.hypot(k.x - x, k.y - y);
    return moored
      .filter((k) => !taken.has(k.key))
      .sort((p, q) => far(p) - far(q))
      .find((k) => town.ground.wet(k.x, k.y) && town.berth(k) !== null);
  }
  /** The closest boats at a pier that somebody can step into, and from where. What is easy to miss comes later. */
  export function boatsNear(town: Town, x: number, y: number, most: number): (Spot & { label: string; key: string })[] {
    const { stands } = town;
    const far = (k: Kerb) => Math.hypot(k.x - x, k.y - y);
    const all = stands.moored.filter((k) => !stands.taken.has(k.key));
    const out: ReturnType<Town["boatsNear"]> = [];
    for (const k of all.sort((p, q) => far(p) - far(q))) {
      const at = town.berth(k);
      if (at) out.push({ key: k.key, label: stands.vehicleAt(k).label, ...at });
      if (out.length >= most) break;
    }
    return out;
  }
  /** Where many boats lie together, the biggest ones first. */
  export function marinas(town: Town): readonly Marina[] {
    town.havens ??= marinasOf(town.stands.moored);
    return town.havens;
  }
  /** The boat of such a place that somebody can step into from the closest to a spot, and from where. */
  export function berthAt(town: Town, { boats }: Marina, x: number, y: number): (Spot & { key: string }) | null {
    const { taken } = town.stands;
    const far = (k: Kerb) => Math.hypot(k.x - x, k.y - y);
    for (const k of boats.filter((o) => !taken.has(o.key)).sort((p, q) => far(p) - far(q))) {
      const at = town.berth(k);
      if (at) return { ...at, key: k.key };
    }
    return null;
  }
  /** A boat that lies still: it goes with the wind, unless somebody tied it up (row 479). It bumps into nothing hard enough to break. */
  export function driftsOff(town: Town, car: Loose) {
    const { ground, sea, flow } = town;
    drifts(car, sea.windAt(car.x, car.y, LEE), STEP, car.moor ?? null);
    if (car.moor?.rope === 0) return;
    car.h = levelOf(car, flow.decks);
    bank(ground.wet, car);
    rams(car, flow);
    for (const raft of town.rafts.all) raft.meets(car);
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
  /** Somebody ties a boat up, drops its anchor, or lets it go again: null. */
  export function moors(town: Town, who: Guest, car: Loose, moor: Moor | null) {
    car.moor = moor;
    if (moor) town.moored.set(who, car);
    else if (town.moored.get(who) === car) town.moored.delete(who);
  }
  /** One step of a boat: the water, the shore, and everything it runs into. Nobody at the wheel: it glides on. */
  export function sails(town: Town, car: Loose, wish: Steering, boost: Boost | null = null) {
    const { ground, sea } = town;
    town.sailed.add(car);
    const manned = wish !== HANDS_OFF;
    const at = town.driverOf(car);
    if (at && manned && !isShip(car)) town.ploughs(car, at);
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
    const adrift = town.rafts.all.map((raft) => raft.meets(car));
    const hard = Math.max(shore, rams(car, town.flow), ...adrift);
    town.crash(car);
    const driver = town.driverOf(car);
    // Back on the water after a jump.
    const slam = car.float?.slam ?? 0;
    if (driver && slam > 1) driver.shake = Math.max(driver.shake, Math.min(0.3, slam * 0.05));
    if (hard < 2) return;
    if (isShip(car)) town.ships.bumped(car, hard);
    // A bump against a quay costs less than one against a wall.
    driver?.bumped(hard * SOFT);
    car.damage = Math.min(100, car.damage + harm(hard * SOFT, car.mass, 0));
    if (driver) driver.shake = Math.min(0.35, driver.shake + hard * 0.014);
    if (hard > 7) town.flash("glass", car.x, car.y);
  }
