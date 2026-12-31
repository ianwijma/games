/**
 * Wooden piers that break: a piece with what stands on it, the part that nothing holds to the land any more, what goes along on one that
 * floats, and a boat that sails through them. Also somebody who drives through a food cart. How a pier is cut is in `traffic/planks.ts`,
 * and how a part of it floats in `play/rafts.ts`. No screen.
 */
import { STEP, speedOf, type Box } from "../../drive/car";
import { LEE } from "../../drive/drift";
import { isBoat } from "../../drive/vehicles";
import type { Cart } from "../../shops/carts";
import { isOn, type Plank } from "../../traffic/planks";
import { boxOfRound } from "../afloat";
import { SWIMS } from "../effects";
import type { Guest } from "../guest";
import type { Loose } from "../loose";
import { boxOfKerb } from "../nearby";
import { MOST_RAFTS, hangsOn, leansOn, type Raft } from "../rafts";
import { SMASHED, clamp } from "./rubble";
import type { Floating, Rider } from "../vessel";
import type { Town } from "../town";

/** Metres per second from which a boat breaks a pier: slower it only bumps against it, however heavy it is. */
const PLOUGHS = 2.2;
export type Spot = { x: number; y: number };

  export function isSturdy(town: Town, p: Plank): boolean {
    town.sturdy ??= [
      ...town.waterDoors,
      ...town.dealers.all.flatMap((d) => (d.what === "dock" && d.foot ? [d.foot] : [])),
    ];
    return town.sturdy.some((o) => isOn(p, o.x, o.y, 1.4));
  }
  /** A piece of a pier breaks, with what stands on it. Whoever stands there falls in the water. */
  export function splinter(town: Town, p: Plank, vx: number, vy: number, by: Guest | null) {
    const { stands, flow } = town;
    const { x, y, key } = p;
    if (stands.taken.has(key)) {
      const raft = town.rafts.of(key);
      if (!raft) return;
      // It floats somewhere else by now.
      const [mx, my] = raft.toMap(x, y);
      town.rubble(by, "pier", SMASHED.pier, mx, my);
      town.show({ kind: "shatter", x: mx, y: my, h: 0, vx, vy, made: "boards" });
      town.flash("plunge", mx, my);
      town.comesOff(key);
      return;
    }
    town.rubble(by, "pier", SMASHED.pier, x, y);
    stands.take(key, x, y);
    town.show({ kind: "shatter", x, y, h: 0, vx, vy, made: "boards" });
    town.flash("plunge", x, y);
    for (const k of stands.kerbsNear(x, y)) {
      if (k.what !== "car" && !stands.taken.has(k.key) && isOn(p, k.x, k.y)) {
        stands.take(k.key, k.x, k.y);
      }
    }
    for (const w of [...flow.people.walkers]) {
      if (Math.abs(w.low) > 1 || !isOn(p, w.x, w.y)) continue;
      flow.people.leave(w);
      town.flash("plunge", w.x, w.y, SWIMS + w.look.dice);
    }
    town.hangsLoose(p);
  }
  /** What nothing holds to the land any more floats away (feedback 305). Only the device of the owner says so. */
  export function hangsLoose(town: Town, p: Plank) {
    for (const part of town.ground.planks.loosenedBy(p)) {
      // What stays whatever happens stands on posts that hold the rest too.
      if (!part.some((o) => town.isSturdy(o))) castsOff(town, part);
    }
  }
  function castsOff(town: Town, part: readonly Plank[]) {
    const { stands, flow, ground, rafts } = town;
    rafts.launch(part);
    for (const { key, x, y } of part) stands.take(key, x, y);
    for (const p of part) {
      // The jolt throws over what stands on it.
      for (const k of stands.kerbsNear(p.x, p.y)) {
        if (k.what === "car" || stands.taken.has(k.key) || !isOn(p, k.x, k.y)) continue;
        stands.take(k.key, k.x, k.y);
        if (k.pole) town.show({ kind: "topple", x: k.x, y: k.y, h: k.h, vx: 1, vy: 1 });
      }
    }
    // And who walks there jumps off.
    for (const w of [...flow.people.walkers]) {
      if (Math.abs(w.low) > 1 || w.state === "lie" || !part.some((p) => isOn(p, w.x, w.y)))
        continue;
      flow.people.leave(w);
      town.flash("plunge", w.x, w.y, SWIMS + w.look.dice);
    }
    // The boats that were tied to it float freely now (feedback 306).
    const holds = (x: number, y: number) => !ground.wet(x, y);
    const isNear = ({ x, y }: Spot) => rafts.near(x, y, 60);
    for (const k of stands.moored) {
      if (stands.taken.has(k.key) || !isNear(k)) continue;
      if (hangsOn(boxOfKerb(k, stands.vehicleAt(k)), part, holds)) town.unpark(k);
    }
    for (const c of town.loose) {
      if (c.moor?.rope === 0 && isNear(c) && hangsOn(c, part, holds)) town.slips(c);
    }
    while (rafts.all.length > MOST_RAFTS) {
      const [least] = [...rafts.all].sort((a, b) => a.planks.size - b.planks.size);
      if (!least) break;
      const { x, y } = least;
      town.show({ kind: "shatter", x, y, h: 0, vx: 0, vy: 0, made: "boards" });
      rafts.drop(least);
    }
  }
  /** Whether that is still a ship, or a part of a pier, that somebody can stand on. */
  export function isAfloat(town: Town, on: Floating): boolean {
    return (
      (town.ships.decks as Floating[]).includes(on) || (town.rafts.all as Floating[]).includes(on)
    );
  }
  /** What a boat was tied to is gone. */
  export function slips(town: Town, car: Loose) {
    for (const [who, own] of town.moored) if (own === car) town.moored.delete(who);
    car.moor = null;
  }
  /** A piece breaks off one that floats. What is left can be two of them. */
  export function comesOff(town: Town, key: string) {
    town.rafts.loses(key);
  }
  /** One step for the parts of piers that float, with all that lies on them. */
  export function goesAdrift(town: Town) {
    const { rafts, rafted, stands, sea, ground } = town;
    if (rafts.all.length === 0) return;
    rafted.length = 0;
    for (const raft of rafts.all) {
      rafted.push({ raft, was: { x: raft.x, y: raft.y, dir: raft.dir } });
    }
    const riders = rafted.map(({ raft }) => liesOn(town, raft));
    // Those that somebody steers say themselves where they are.
    const steered: Box[] = town.loose.filter((c) => isBoat(c) && town.driverOf(c));
    // And those on their round never give way.
    for (const { x, y, far } of rafts.all) {
      const reach = far + 20;
      const { rounds, time } = town.flow;
      for (const r of rounds.at(time, x - reach, y - reach, x + reach, y + reach)) {
        if (r.boat) steered.push(boxOfRound(r));
      }
    }
    rafts.step(ground.wet, (x, y) => sea.windAt(x, y, LEE), steered);
    rafted.forEach(({ raft, was }, k) => {
      raft.carry(was, riders[k] ?? []);
    });
    // About once a second: against a boat at a pier, and then that one is loose too.
    if (town.now % 1 >= STEP) return;
    for (const k of stands.moored) {
      if (stands.taken.has(k.key) || !rafts.near(k.x, k.y, 40)) continue;
      const box = boxOfKerb(k, stands.vehicleAt(k));
      if (rafts.all.some((r) => leansOn(box, r))) town.unpark(k);
    }
  }
  /** What goes along with one because it lies there. Whoever plays does that on their own page: see `World.carried`. */
  function liesOn(town: Town, raft: Raft): Rider[] {
    const { mess, supplies, shells, flow } = town;
    const on = (o: Spot, h: number) => Math.abs(h) < 0.6 && raft.at(o.x, o.y) !== null;
    const cars = town.loose.filter((c) => !isBoat(c) && !town.driverOf(c) && on(c, c.h));
    return [
      ...[...mess.stains, ...shells.pools, ...supplies.all].filter((o) => on(o, o.h)),
      ...flow.people.walkers.filter((w) => on(w, w.low)),
      ...cars,
    ];
  }
  /** A boat goes through the pieces it hits, when it is heavy and fast enough. Those that hold stop it, as a quay does. */
  export function ploughs(town: Town, car: Loose, driver: Guest) {
    const { planks } = town.ground;
    const { rafts } = town;
    const tonnes = car.mass / 1000;
    if (speedOf(car) < PLOUGHS) return;
    const adrift = rafts.near(car.x, car.y, car.long / 2 + 2);
    if (!adrift && planks.near(car.x, car.y, car.long / 2 + 2).length === 0) return;
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const [rows, cols] = [Math.ceil(car.long / 1.4), Math.ceil(car.wide / 1.2)];
    for (let i = 0; i <= rows; i++) {
      const a = 0.5 - i / rows;
      // Its bow is narrow.
      const half = a > 0.2 ? 0.5 - (a - 0.2) * 1.3 : 0.5;
      for (let j = 0; j <= cols; j++) {
        const [along, side] = [a * car.long, (j / cols - 0.5) * 2 * half * car.wide];
        // A metre further: what is dry is known by the metre, so the pier would stop it before it hits the pier.
        const v = speedOf(car);
        const on = Math.max(1.2 / Math.max(v, 1), STEP * 2);
        const x = car.x + c * along - s * side + car.vx * on;
        const y = car.y + s * along + c * side + car.vy * on;
        const floats = adrift ? rafts.plankAt(x, y) : null;
        const p = floats?.plank ?? planks.at(x, y);
        // One that floats gives way, and that takes a part of the blow.
        const gives = floats ? floats.raft.mass / (floats.raft.mass + car.mass) : 1;
        const energy = 0.5 * tonnes * v * v * gives;
        if (!p || p.holds > energy || v < PLOUGHS) continue;
        if (!floats && (planks.isAshore(p) || town.isSturdy(p))) continue;
        town.splinter(p, car.vx * 0.5, car.vy * 0.5, driver);
        const part = p.holds / energy;
        const keeps = 1 - clamp(0.45 / (tonnes + 3) + part * 0.3, 0.005, 0.4);
        [car.vx, car.vy] = [car.vx * keeps, car.vy * keeps];
        car.damage = Math.min(100, car.damage + clamp(part * 10 + 8 / (tonnes + 2), 0.1, 12));
        driver.shake = Math.min(0.35, driver.shake + 0.1);
      }
    }
  }

  /** Somebody drives through a food cart. */
  export function trample(town: Town, { key, x, y }: Cart, vx: number, vy: number, by: Guest | null = null) {
    if (!town.flow.carts.smashed.has(key)) town.rubble(by, "cart", SMASHED.cart, x, y);
    town.stands.smashCart(key, x, y);
    for (const made of ["wood", "metal", "bags"]) {
      town.show({ kind: "shatter", x, y, h: 0, vx, vy, made });
    }
    town.flash("shout", x, y);
  }
