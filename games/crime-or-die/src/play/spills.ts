/**
 * What a container ship that is lost does to the town (feedback 316 to 318, rows 483 to 486): the oil it leaks and the fire on that,
 * the ship that burns and explodes, its containers that float away, and everything that lies in the flames. How it is lost, in
 * numbers: see `shipwreck.ts`. See docs/crime-or-die/ships.md. No screen.
 */
import { type Box, inBox, STEP, speedOf } from "../drive/car";
import { BOX_PAINT, isBoat, isCargo, vehicleOf } from "../drive/vehicles";
import { hash, unit } from "../map/num";
import type { Find } from "../shops/finds";
import { isOn, type Plank } from "../traffic/planks";
import { AFLOAT, boxOfRound, LEAPS } from "./afloat";
import type { Bang } from "./bang";
import { SWIMS } from "./effects";
import { carOf, type Guest } from "./guest";
import type { Loose } from "./loose";
import { Oil, type Patch, REMAINS, reachOf } from "./oil";
import {
  BLASTS,
  FIRES,
  FLOATS,
  HOLES,
  isBroken,
  isDoomed,
  JUMPS,
  LEAKS,
  timeOf,
} from "./shipwreck";
import { isSinking } from "./sinking";
import type { Town } from "./town";
import { isShip, SHIP } from "./vessel";

const { abs, cos, hypot, max, min, PI, sin } = Math;

/** Explosions and bumps alone never do more than this to it: only fire ends it. And how much damage a ship on fire has. */
const [MOST_HOLES, ON_FIRE] = [84, 90] as const;
/** What burning oil at its side does to a ship that does not leak yet, a second. */
const SINGES = 2;
/** Metres between its side and a patch that still burns it. */
const AT_ITS_SIDE = 3;
/** Metres of oil that a ship with holes leaves behind: how wide each patch gets, with little and with a lot of damage. */
const [DRIPS, POURS] = [3, 6] as const;
/** The same of one that lies still: that patch grows on, so many metres a second up to this. */
const [GROWS, PUDDLE] = [0.12, 12] as const;
/** Seconds between two looks at what lies in the fire, and at the piers in it. */
const [EVERY, PIERS] = [0.2, 1] as const;
/** What fire does to a boat, a second, and to somebody: in the water or on foot, in a boat, and on the deck of a ship. */
const [CHARS, BURNS, SWEATS, ROASTS] = [15, 16, 5, 14] as const;
/** Seconds that a piece of a wooden pier stands in it, at least and how much longer some of them do. */
const [HOLDS, LONGER] = [9, 14] as const;
/** Seconds until the last of its fires burns, and that each needs to come up. */
const [ALL_LIT, COMES] = [17, 3] as const;
/** Metres from the side of a ship that explodes at which nobody has to worry much any more. */
const FAR_ENOUGH = 38;
/** Seconds that a container floats before it goes under. */
const FLOATS_FOR = 420;
/** What is in one, when it is not cash: something to shoot with. */
const ARMS_IN_IT: readonly Find[] = ["smg", "rocket", "grenade", "rifle", "launcher", "shotgun"];
/** How often that is, and the least and the most dollars in all the others. */
const [ARMED, LEAST, MOST] = [0.4, 200, 500] as const;
/** So wanted is whoever lost it (question 278). */
const HEAT = 4;

type Spot = { x: number; y: number };

/** Whether it is a container that floats. On land none of them ever lies that low. */
export const bobs = (c: Pick<Loose, "vehicle" | "h">): boolean => isCargo(c.vehicle) && c.h < -0.5;

export class Spills {
  readonly oil = new Oil();
  /** Since when each ship burns, on this device. */
  private readonly since = new WeakMap<Loose, number>();
  /** How many of its blasts went off, the last patch it left, and whether it broke. */
  private readonly blown = new WeakMap<Loose, number>();
  private readonly trail = new WeakMap<Loose, Patch>();
  private readonly broken = new WeakSet<Loose>();
  /** Seconds that each container floats. */
  private readonly afloat = new WeakMap<Loose, number>();
  /** Seconds that a piece of a pier stands in the fire. */
  private readonly charred = new Map<string, number>();
  private ticks = 0;
  private drips = 0;

  constructor(private readonly town: Town) {}

  // --- On every page ---

  /** Before anybody moves. */
  begin() {
    const { town, since } = this;
    for (const c of town.loose) {
      if (!isShip(c)) continue;
      if (!isDoomed(c) && !isSinking(c)) since.delete(c);
      else if (!since.has(c)) since.set(c, town.now);
    }
  }
  /** Seconds since this ship caught fire, or below zero. */
  burnsFor(ship: Loose): number {
    const at = this.since.get(ship);
    return at === undefined ? -1 : this.town.now - at;
  }
  /** How big number so much of `FIRES` is on its deck now, from 0 to 1. */
  fireOf(ship: Loose, k: number): number {
    const from = (k / FIRES.length) * ALL_LIT;
    return max(0, min(1, (this.burnsFor(ship) - from) / COMES));
  }
  /** How much health the fire costs somebody there, a second. */
  heat({ x, y, h }: Spot & { h: number }, inBoat: boolean): number {
    const { ships } = this.town;
    const ship = ships.under(x, y, h);
    // On the deck of a yacht or a ferry it is as in any other boat.
    if (ship && !isShip(ship.car)) return this.oil.fireAt(x, y) ? SWEATS : 0;
    if (ship) {
      const car = ship.car as Loose;
      if (this.burnsFor(car) < 0) return 0;
      const [a, b] = ship.toShip(x, y);
      const near = ([fa, fb, size]: (typeof FIRES)[number], k: number) =>
        hypot(fa - a, fb - b) < size * 0.45 * this.fireOf(car, k);
      return FIRES.some(near) ? ROASTS : 0;
    }
    // On a bridge nobody feels it.
    if (h > 1.5 || !this.oil.fireAt(x, y)) return 0;
    return inBoat ? SWEATS : BURNS;
  }
  /** Somebody is on a ship that explodes in a moment, or too close to it: which part of the time is left, from 1 to 0. */
  danger({ hero, away }: Pick<Guest, "hero" | "away">): { left: number; aboard: boolean } | null {
    if (away) return null;
    const { x, y } = hero;
    const ship = this.town.loose.find((c) => isDoomed(c) && inBox(c, x, y, FAR_ENOUGH));
    if (!ship) return null;
    const aboard = carOf(hero) === ship || this.town.ships.under(x, y, hero.h) !== null;
    return { left: max(0, 1 - this.burnsFor(ship) / JUMPS), aboard };
  }
  /** The container beside the boat that somebody sits in. */
  beside(who: Guest): Loose | null {
    const boat = carOf(who.hero);
    if (!boat || !isBoat(boat) || isShip(boat)) return null;
    const [c, s] = [cos(boat.dir), sin(boat.dir)];
    const near = (o: Loose) =>
      [-0.4, 0, 0.4].some((k) => {
        const a = k * boat.long;
        return inBox(o, boat.x + c * a, boat.y + s * a, boat.wide / 2 + LEAPS);
      });
    return this.town.loose.find((o) => bobs(o) && near(o)) ?? null;
  }

  // --- Only on the device of the owner ---

  /** An explosion close to a ship makes a hole in it. */
  hit(ship: Loose, x: number, y: number, bang: Bang, by: Guest | null) {
    if (ship.damage >= ON_FIRE || !inBox(ship, x, y, bang.wrecks)) return;
    ship.by = by ?? ship.by;
    const much = bang.wrecks * HOLES * (bang.pierces ?? 1);
    ship.damage = min(MOST_HOLES, ship.damage + much);
  }
  step() {
    const { town, oil } = this;
    oil.step(STEP);
    for (const c of [...town.loose]) {
      if (isShip(c)) this.sails(c);
      else if (bobs(c)) this.bobsOn(c);
    }
    this.ticks++;
    if (!oil.all.some((p) => p.lit > 0.4)) {
      this.charred.clear();
      return;
    }
    const [often, seldom] = [Math.round(EVERY / STEP), Math.round(PIERS / STEP)];
    if (this.ticks % often === 0) this.scorches();
    if (this.ticks % seldom === 0) this.chars();
  }

  private sails(ship: Loose) {
    if (ship.damage >= 100) {
      this.falls(ship);
      return;
    }
    const { fuse } = ship;
    if (fuse === Number.POSITIVE_INFINITY) {
      ship.damage = min(MOST_HOLES, ship.damage);
      const fire = this.atItsSide(ship);
      if (fire && ship.damage < LEAKS) ship.damage += SINGES * STEP;
      else if (fire) this.catches(ship, fire.by);
    } else {
      ship.damage = max(ship.damage, ON_FIRE);
      ship.fuse = fuse - STEP;
      if (ship.fuse <= 0) {
        this.explodes(ship);
        return;
      }
    }
    if (ship.damage >= LEAKS) this.leaks(ship);
  }
  /** The oil that burns against its hull. */
  private atItsSide(ship: Loose): Patch | null {
    const at = (p: Patch) => p.lit >= 0 && inBox(ship, p.x, p.y, reachOf(p) * 0.8 + AT_ITS_SIDE);
    return this.oil.all.find(at) ?? null;
  }
  /** From here on nobody can save it, except with a lot of water. */
  private catches(ship: Loose, by: Guest | null) {
    [ship.damage, ship.fuse, ship.by] = [ON_FIRE, JUMPS, by ?? ship.by];
    this.town.flow.people.alarm(ship.x, ship.y, SHIP.long);
  }
  /** A trail behind it while it sails, and a puddle round its stern when it lies still. */
  private leaks(ship: Loose) {
    const { town, oil, trail } = this;
    const vessel = town.ships.of(ship);
    if (!vessel) return;
    const part = min(1, (ship.damage - LEAKS) / (MOST_HOLES - LEAKS));
    const wide = DRIPS + (POURS - DRIPS) * part;
    const last = trail.get(ship);
    // Never in one straight line.
    const [x, y] = vessel.toMap(-SHIP.long / 2 + 1, sin(this.drips * 2.4) * 1.6);
    const far = last ? hypot(last.x - x, last.y - y) : Number.POSITIVE_INFINITY;
    if (last && oil.all.includes(last) && far < wide * 0.8 + 2) {
      if (speedOf(ship) > 1 || last.lit >= 0) return;
      last.wide = min(PUDDLE, last.wide + GROWS * STEP);
      last.old = min(last.old, 20);
      return;
    }
    if (!town.ground.wet(x, y)) return;
    this.drips++;
    trail.set(ship, oil.spill(x, y, wide * (0.85 + 0.3 * this.dice(3))));
  }
  private dice(k: number): number {
    return unit(hash(this.drips, this.ticks, k, 317));
  }

  private explodes(ship: Loose) {
    const { town } = this;
    [ship.damage, ship.fuse, ship.sunk] = [100, -2, 0];
    town.ships.letGo(ship);
    this.blown.set(ship, 0);
    this.falls(ship);
  }
  /** One blast after the other, from its stern to its bow. The last one breaks it. */
  private falls(ship: Loose) {
    const { town, blown } = this;
    for (let n = blown.get(ship) ?? 0; n < BLASTS.length; n++) {
      const blast = BLASTS[n];
      if (!blast || blast.at > timeOf(ship)) break;
      blown.set(ship, n + 1);
      const [c, s] = [cos(ship.dir), sin(ship.dir)];
      const at = { x: ship.x + c * blast.a - s * blast.b, y: ship.y + s * blast.a + c * blast.b };
      town.burst({ ...at, h: 0 }, blast.bang, ship.by, ship);
      this.oil.light(at.x, at.y, blast.bang.wrecks, ship.by);
    }
    if (isBroken(ship) && !this.broken.has(ship)) this.breaks(ship);
  }
  private breaks(ship: Loose) {
    const { town, oil } = this;
    this.broken.add(ship);
    [ship.vx, ship.vy, ship.spin] = [0, 0, 0];
    const [c, s] = [cos(ship.dir), sin(ship.dir)];
    const onMap = (a: number, b: number) =>
      [ship.x + c * a - s * b, ship.y + s * a + c * b] as const;
    // Who still stood on deck, and the bags that lay there.
    const { people } = town.flow;
    for (const w of [...people.walkers]) {
      if (w.low < SHIP.deck - 1.5 || !inBox(ship, w.x, w.y, 1)) continue;
      people.leave(w);
      town.flash("plunge", w.x, w.y, SWIMS + w.look.dice);
    }
    for (const bag of town.supplies.all) {
      if (abs(bag.h - SHIP.deck) < 1.5 && inBox(ship, bag.x, bag.y, 1)) bag.h = 0;
    }
    // All the oil that was still in it.
    const more = { lit: 0, by: ship.by };
    for (let k = 0; k < 22; k++) {
      const [way, far] = [k * 2.4, 4 + 9.4 * Math.sqrt(k)];
      const [x, y] = onMap(cos(way) * (far + 14), sin(way) * far * 0.85);
      if (!town.ground.wet(x, y)) continue;
      const burns = REMAINS * (1 - 0.35 * this.dice(k)) * (k < 9 ? 1 : 0.8);
      oil.spill(x, y, 7 + 5 * this.dice(k + 40), { ...more, burns });
    }
    for (let k = 0; k < FLOATS; k++) {
      const side = k % 2 === 0 ? 1 : -1;
      const a = -38 + ((k >> 1) + 0.2 + 0.6 * this.dice(k + 80)) * 15;
      const b = side * (SHIP.wide / 2 + 5 + 9 * this.dice(k + 120));
      const [x, y] = onMap(a, b);
      if (town.ground.wet(x, y)) this.floats(x, y, k, { vx: -s * side * 4, vy: c * side * 4 });
    }
    if (ship.by && !ship.by.police && town.policed()) town.police.accuse(ship.by, HEAT);
  }
  /** One of its containers comes up beside it. */
  private floats(x: number, y: number, k: number, goes: { vx: number; vy: number }) {
    const { town } = this;
    const paint = BOX_PAINT[Math.floor(this.dice(k + 160) * BOX_PAINT.length)] ?? [128, 124, 136];
    const dir = this.dice(k + 200) * PI * 2;
    const box = town.free(vehicleOf("steelbox1"), paint, this.dice(k + 240), x, y, dir);
    Object.assign(box, { ...goes, h: AFLOAT, driven: false, aboard: [] });
    this.afloat.set(box, 0);
  }
  private bobsOn(box: Loose) {
    const { town, afloat } = this;
    if (town.isHeld(box)) return;
    const old = (afloat.get(box) ?? 0) + STEP;
    afloat.set(box, old);
    if (old < FLOATS_FOR) return;
    town.flash("plunge", box.x, box.y);
    town.remove(box);
  }
  /** Somebody pulls it open from their boat: cash, or something to shoot with (row 484). Then it goes under. */
  opens(by: Guest, box: Loose) {
    const { town } = this;
    if (!bobs(box) || !town.loose.includes(box)) return;
    this.drips++;
    const { x, y } = box;
    const at = { id: 0, x, y, h: 0, much: 0, from: "", shop: 0 };
    town.show({ kind: "shatter", x, y, h: 0, vx: 1, vy: 1, made: "metal" });
    town.flash("plunge", x, y);
    town.remove(box);
    const what = ARMS_IN_IT[Math.floor(this.dice(1) * ARMS_IN_IT.length)] ?? "smg";
    // Who can not carry any more of that finds cash too.
    if (this.dice(2) < ARMED && by.takes({ ...at, what })) return;
    const much = LEAST + Math.round((this.dice(3) * (MOST - LEAST)) / 50) * 50;
    if (by.takes({ ...at, what: "crate", much })) town.earn(by, much, x, y);
  }

  // --- What lies in the fire ---

  /** Boats, whoever steers them, and people on a pier (row 485). */
  private scorches() {
    const { town, oil } = this;
    const { flow, stands } = town;
    const inIt = (b: Box) => {
      const [c, s] = [cos(b.dir), sin(b.dir)];
      for (const k of [0, -0.32, 0.32]) {
        const fire = oil.fireAt(b.x + c * k * b.long, b.y + s * k * b.long, b.wide * 0.3);
        if (fire) return fire;
      }
      return null;
    };
    const lit = oil.all.filter((p) => p.lit > 0.4);
    // First those that nobody took yet: then they are boats like all others.
    for (const p of lit) {
      const far = reachOf(p);
      for (const r of flow.rounds.at(flow.time, p.x - far, p.y - far, p.x + far, p.y + far)) {
        if (r.boat && r.boat !== "boxship" && inIt(boxOfRound(r))) town.offRound(r);
      }
      for (const k of stands.kerbsNear(p.x, p.y)) {
        if (k.what !== "car" || stands.taken.has(k.key)) continue;
        if (hypot(k.x - p.x, k.y - p.y) > far + 1) continue;
        if (isBoat({ vehicle: stands.vehicleAt(k) })) town.unpark(k);
      }
      for (const w of flow.people.walkers) {
        if (w.low > 1.5 || w.indoors || hypot(w.x - p.x, w.y - p.y) > far * 0.9) continue;
        town.torch(w, w.x - p.x, w.y - p.y, p.by);
      }
    }
    for (const c of town.loose) {
      if (c.h > 1.5 || c.damage >= 100 || isShip(c) || isCargo(c.vehicle)) continue;
      const fire = inIt(c);
      if (!fire) continue;
      c.damage = min(100, c.damage + CHARS * EVERY);
      c.by = fire.by ?? c.by;
    }
  }
  /** Wooden piers, whole and floating, fall apart one piece after the other. */
  private chars() {
    const { town, oil, charred } = this;
    const { ground, rafts, stands } = town;
    const burns = (p: Plank, x: number, y: number, by: Guest | null) => {
      const so = (charred.get(p.key) ?? 0) + PIERS;
      charred.set(p.key, so);
      if (so < HOLDS + LONGER * unit(hash(Math.round(x), Math.round(y), 5, 318))) return;
      charred.delete(p.key);
      town.splinter(p, 0, 0, by);
    };
    const done = new Set<string>();
    for (const p of oil.all.filter((o) => o.lit > 0.4)) {
      const far = reachOf(p);
      for (const q of ground.planks.near(p.x, p.y, far)) {
        if (done.has(q.key) || stands.taken.has(q.key) || ground.planks.isAshore(q)) continue;
        if (!isOn(q, p.x, p.y, far * 0.7) || town.isSturdy(q)) continue;
        done.add(q.key);
        burns(q, q.x, q.y, p.by);
      }
      for (const raft of [...rafts.all]) {
        if (hypot(raft.x - p.x, raft.y - p.y) > raft.far + far) continue;
        for (const q of [...raft.planks.values()]) {
          const [x, y] = raft.toMap(q.x, q.y);
          if (done.has(q.key) || hypot(x - p.x, y - p.y) > far) continue;
          done.add(q.key);
          burns(q, x, y, p.by);
        }
      }
    }
  }
}
