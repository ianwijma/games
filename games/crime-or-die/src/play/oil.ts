/**
 * Oil on the sea, out of a container ship that was hit too often (feedback 317 and 318). It lies still, in round patches that get
 * wider for a while. Fire runs from one patch to the next, so whoever lights the trail of a ship burns the ship. What it does to
 * whoever is in it is for `town.ts` to say. See docs/crime-or-die/ships.md. No screen, no dice.
 */
import type { Guest } from "./guest";

const { hypot, max, min } = Math;

export interface Patch {
  /** Its number on the wire, and another one for all that everybody has to hear of it. Two bytes each. */
  id: number;
  stamp: number;
  x: number;
  y: number;
  /** Metres from its middle to its edge, once it is as wide as it gets. */
  wide: number;
  /** Seconds since it came out. */
  old: number;
  /** Seconds that it burns by now, or below zero: it does not. */
  lit: number;
  /** Seconds that it burns in all. */
  burns: number;
  /** Who lit it. */
  by: Guest | null;
}

/** Seconds until a patch is as wide as it gets, and which part of that it is at first. */
const [SPREADS, FIRST] = [18, 0.4] as const;
/** Metres per second that fire runs over it. A ship does not sail that fast, unless it has nitro. */
export const RUNS = 11;
/** Metres of water between two patches that fire still gets over. */
const LEAPS = 2.5;
/** Seconds that oil without fire stays, and that a trail burns. What is left of the ship itself: about five minutes (row 483). */
export const [STAYS, TRAIL, REMAINS] = [240, 50, 300] as const;
/** The most patches in one town, and seconds after which the fire of one has gone on to the next for sure. */
export const MOST_PATCHES = 56;
const PASSED = 5;
/** Seconds that a fire needs to come up, and to go out. */
const [COMES, DIES] = [1.6, 12] as const;

/** How far it reaches now, in metres. */
export const reachOf = ({ wide, old }: Pick<Patch, "wide" | "old">): number =>
  wide * (FIRST + (1 - FIRST) * min(1, old / SPREADS));
/** How high its flames are, from 0 to 1. */
export const flameOf = ({ lit, burns }: Pick<Patch, "lit" | "burns">): number =>
  lit < 0 ? 0 : max(0, min(1, 0.15 + lit / COMES, (burns - lit) / DIES));

export class Oil {
  readonly all: Patch[] = [];
  private stamps = 0;
  private made = 0;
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
}
