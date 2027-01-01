/**
 * Oil on the sea, out of a container ship that was hit too often (feedback 317 and 318). It lies still, in round patches that get
 * wider for a while. Fire runs from one patch to the next, so whoever lights the trail of a ship burns the ship. And what that fire does to
 * boats, people and piers that are in it, and to whoever plays (row 485).
 *
 * How a ship leaks it, and what it does to the ship itself, is up to the ships: see `features/ships/rules-spills.ts`. What those
 * ask of one patch is in `play/slick.ts`. See docs/crime-or-die/ships.md. No screen, no dice.
 */
import { type Box, STEP } from "../../drive/car";
import { isBoat, isCargo } from "../../drive/vehicles";
import { hash, unit } from "../../map/num";
import { boxOfRound } from "../../play/afloat";
import type { Guest } from "../../play/guest";
import { type Patch, reachOf } from "../../play/slick";
import type { Town } from "../../play/town";
import { isShip } from "../../play/vessel";
import { isOn, type Plank } from "../../traffic/planks";

const { cos, hypot, min, sin } = Math;

/** Metres per second that fire runs over it. A ship does not sail that fast, unless it has nitro. */
export const RUNS = 11;
/** Metres of water between two patches that fire still gets over. */
const LEAPS = 2.5;
/** Seconds that oil without fire stays, and that a trail burns. */
export const [STAYS, TRAIL] = [240, 50] as const;
/** The most patches in one town, and seconds after which the fire of one has gone on to the next for sure. */
export const MOST_PATCHES = 56;
const PASSED = 5;
/** Seconds between two looks at what lies in the fire, and at the piers in it. */
const [EVERY, PIERS] = [0.2, 1] as const;
/** What fire does to a boat, a second, and to somebody: in the water or on foot, and in a boat. */
const [CHARS, BURNS, SWEATS] = [15, 16, 5] as const;
/** Seconds that a piece of a wooden pier stands in it, at least and how much longer some of them do. */
const [HOLDS, LONGER] = [9, 14] as const;

export class Oil {
  readonly all: Patch[] = [];
  private stamps = 0;
  private made = 0;
  /** Seconds that a piece of a pier stands in the fire. */
  private readonly charred = new Map<string, number>();
  private ticks = 0;

  constructor(protected readonly town: Town) {}

  /** Something about it is new, and everybody has to hear of that. */
  private news(p: Patch) {
    this.stamps = (this.stamps % 65535) + 1;
    p.stamp = this.stamps;
  }

  /** Oil comes out. `wide`: how far this patch gets. */
  spill(x: number, y: number, wide: number, more: Partial<Patch> = {}): Patch {
    do this.made = (this.made % 65535) + 1;
    while (this.all.some((p) => p.id === this.made));
    const own = { id: this.made, stamp: 0, x, y, wide };
    const patch: Patch = { ...own, old: 0, lit: -1, burns: TRAIL, by: null, ...more };
    this.news(patch);
    this.all.push(patch);
    if (this.all.length > MOST_PATCHES) {
      // What burnt longest is missed least. A fire that only just began has to find the rest of the trail, so that can wait.
      const [old] = this.all.filter((p) => p.lit > PASSED).sort((a, b) => b.lit - a.lit);
      const runs = this.all.some((p) => p.lit >= 0) && this.all.length < MOST_PATCHES * 1.3;
      if (old) this.all.splice(this.all.indexOf(old), 1);
      else if (!runs) this.all.shift();
    }
    return patch;
  }
  /** Something burns or explodes there. True: that lights the oil. */
  light(x: number, y: number, reach: number, by: Guest | null): boolean {
    let some = false;
    for (const p of this.all) {
      if (p.lit >= 0 || hypot(p.x - x, p.y - y) > reach + reachOf(p)) continue;
      [p.lit, p.by, some] = [0, by, true];
      this.news(p);
    }
    return some;
  }
  /** The patch that burns there. `more`: metres round it. */
  fireAt(x: number, y: number, more = 0): Patch | null {
    if (this.all.length === 0) return null;
    // Its flames are not quite as wide as the oil.
    const holds = (p: Patch) => p.lit >= 0 && hypot(p.x - x, p.y - y) < reachOf(p) * 0.9 + more;
    return this.all.find(holds) ?? null;
  }
  /** The closest patch to a spot, and how far its edge is from there. */
  closest(x: number, y: number): { patch: Patch; off: number } | null {
    let best: { patch: Patch; off: number } | null = null;
    for (const patch of this.all) {
      const off = hypot(patch.x - x, patch.y - y) - reachOf(patch);
      if (!best || off < best.off) best = { patch, off };
    }
    return best;
  }
  /** How much health the fire costs somebody there, a second. */
  heat({ x, y, h }: { x: number; y: number; h: number }, inBoat: boolean): number {
    const { ships } = this.town.systems;
    const ship = ships.under(x, y, h);
    // On the deck of a yacht or a ferry it is as in any other boat.
    if (ship && !isShip(ship.car)) return this.fireAt(x, y) ? SWEATS : 0;
    // So high up only what burns on the deck itself counts.
    if (ship) return ships.spills.roasts(ship, x, y);
    // On a bridge nobody feels it.
    if (h > 1.5 || !this.fireAt(x, y)) return 0;
    return inBoat ? SWEATS : BURNS;
  }

  /** One step of `dt` seconds for all of it. `runs`: also the fire. On a page only the owner's device says where that goes. */
  step(dt: number, runs = true) {
    const { all } = this;
    for (let k = all.length - 1; k >= 0; k--) {
      const p = all[k] as Patch;
      p.old += dt;
      if (p.lit >= 0) p.lit += dt;
      if (p.lit < 0 ? p.old >= STAYS : p.lit >= p.burns) all.splice(k, 1);
    }
    if (!runs) return;
    for (const p of all) {
      if (p.lit < 0) continue;
      for (const o of all) {
        if (o.lit >= 0) continue;
        const far = hypot(o.x - p.x, o.y - p.y);
        if (far > reachOf(p) + reachOf(o) + LEAPS || p.lit * RUNS < far) continue;
        [o.lit, o.by] = [0, p.by];
        this.news(o);
      }
    }
  }

  // --- What lies in the fire. Only on the device of the owner ---

  /** The other half of a step, when the ships had theirs: what they just leaked and lit counts too. */
  burns() {
    this.ticks++;
    if (!this.all.some((p) => p.lit > 0.4)) {
      this.charred.clear();
      return;
    }
    const [often, seldom] = [Math.round(EVERY / STEP), Math.round(PIERS / STEP)];
    if (this.ticks % often === 0) this.scorches();
    if (this.ticks % seldom === 0) this.chars();
  }
  /** Boats, whoever steers them, and people on a pier (row 485). */
  private scorches() {
    const { town } = this;
    const { flow, stands } = town;
    const inIt = (b: Box) => {
      const [c, s] = [cos(b.dir), sin(b.dir)];
      for (const k of [0, -0.32, 0.32]) {
        const fire = this.fireAt(b.x + c * k * b.long, b.y + s * k * b.long, b.wide * 0.3);
        if (fire) return fire;
      }
      return null;
    };
    const lit = this.all.filter((p) => p.lit > 0.4);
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
    const { town, charred } = this;
    const { ground, stands } = town;
    const { rafts } = town.systems;
    const burns = (p: Plank, x: number, y: number, by: Guest | null) => {
      const so = (charred.get(p.key) ?? 0) + PIERS;
      charred.set(p.key, so);
      if (so < HOLDS + LONGER * unit(hash(Math.round(x), Math.round(y), 5, 318))) return;
      charred.delete(p.key);
      rafts.splinter(p, 0, 0, by);
    };
    const done = new Set<string>();
    for (const p of this.all.filter((o) => o.lit > 0.4)) {
      const far = reachOf(p);
      for (const q of ground.planks.near(p.x, p.y, far)) {
        if (done.has(q.key) || stands.taken.has(q.key) || ground.planks.isAshore(q)) continue;
        if (!isOn(q, p.x, p.y, far * 0.7) || rafts.isSturdy(q)) continue;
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
