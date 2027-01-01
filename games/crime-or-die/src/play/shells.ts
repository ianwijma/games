/**
 * What flies for a while before it does something: a rocket and a bottle that burns. And the fire that a bottle
 * leaves on the street. On every page they only fly; what they do is for the town to say. No screen.
 */
import { inBox, STEP } from "../drive/car";
import { armOf, type Gun } from "../people/arms";
import type { Walker } from "../traffic/walker";
import { isSoldier } from "./army";
import { BROAD } from "./chopper";
import { carOf, type Guest } from "./guest";
import type { Loose } from "./loose";
import type { Muzzle } from "./muzzle";
import type { Nearby } from "./nearby";
import { roundAhead, trace } from "./shots";
import type { Town } from "./town";

/** Metres per second. */
export const SPEED: Record<Shell["what"], number> = {
  ...{ rocket: 27, molotov: 13, grenade: 14 },
  ...{ bomb: 24, party: 19, shell: 62, teddy: 11 },
};
/** Seconds a grenade lies there before it goes off: long enough to run from it. A bear reaches further, so it waits longer. */
export const FUSE = 1.2;
const FUSES: Partial<Record<Gun["shot"], number>> = { grenade: FUSE, teddy: 2.4 };
/** The same for anything: 0 for what goes off where it lands. */
export const fuseOf = (what: Gun["shot"]): number => FUSES[what] ?? 0;
/** Seconds it stays where it came down on a page, until the news of the bang is there. */
const WAITS = 0.45;
export interface Shell extends Muzzle {
  /** `bomb`: out of a grenade launcher. `party`: fireworks. `shell`: out of a tank. */
  what: "rocket" | "molotov" | "grenade" | "bomb" | "party" | "shell" | "teddy";
  /** Seconds a grenade or a bear has been lying there. */
  lies: number;
  by: Guest | null;
  /** Metres it goes, and has gone. */
  far: number;
  gone: number;
  /** What stands round who shot it. */
  near: Nearby;
  /** Seconds since it came down. */
  rests: number;
  /** The shop it flies through, or 0. There `far` is already where it stops: only that page knows the room. */
  shop: number;
  /** The car it came out of, which it does not hit, and how much faster it goes because of that car. */
  out: Loose | null;
  rush: number;
}
/** How high something that comes down is, on that part of its way. Out of a tube it goes flatter than out of a hand. */
export function highAt(what: Gun["shot"], part: number, far: number): number {
  const flat = what === "bomb" || what === "party";
  return 1.3 * (1 - part) + Math.sin(part * Math.PI) * (flat ? 0.2 + far * 0.05 : 0.5 + far * 0.15);
}
/** How high the barrel of a tank lies. */
export const BARREL = 1.95;
/** Where it is now, and how high above the ground it began. */
export function spotOf(s: Shell): { x: number; y: number; z: number } {
  const part = s.far > 0 ? s.gone / s.far : 1;
  // It bounces twice where it comes down.
  const hop = Math.abs(Math.sin(s.lies * 9)) * Math.max(0, 0.32 - s.lies * 0.45);
  const flat = s.what === "rocket" ? 1.15 : s.what === "shell" ? BARREL : null;
  const z = flat ?? (s.lies > 0 ? 0.08 + hop : highAt(s.what, part, s.far));
  return { x: s.x + Math.cos(s.dir) * s.gone, y: s.y + Math.sin(s.dir) * s.gone, z };
}

/** Fire on the street. */
export interface Pool {
  x: number;
  y: number;
  h: number;
  /** Seconds it still burns. */
  left: number;
  by: Guest | null;
  /** The shop it burns in, or 0. */
  shop: number;
  /** Metres from its middle to its side. */
  wide: number;
  /** For who is outside of the building it burns in: what they see of it, and which way the wall there looks. */
  behind?: Outside;
  out?: number;
}
/** Smoke over the roof, or flames against a wall or over the edge of the roof (feedback 266). */
export const OUTSIDE = ["smoke", "wall", "roof"] as const;
export type Outside = (typeof OUTSIDE)[number];
/** Metres from its middle to its side, and seconds that it burns. */
export const [POOL, POOL_BURNS] = [2.6, 7];
/** The same for one thing in a shop that burns: see `spread.ts`. */
export const FLAME = 1.1;
/** How likely something in a shop begins to burn that stands in a pool, in one look. */
const LIGHTS = 0.05;
/** Metres from the middle of a pool to what it lights for sure when it goes out. */
const FINDS = 4.5;
/** Health a second for who stands in it, on top of what burning does. */
export const POOL_HURTS = 14;
/** Seconds between two times that it does something, and what it does to a car, a second. */
const [EVERY, CAR] = [0.1, 26];
const MOST_POOLS = 24;
/** What a rocket does: see `Bang` in `bang.ts`. It pays nothing itself, only for what explodes after it. */
export const ROCKET = { wrecks: 5.5, pushes: 10.5, spreads: false, pays: 0 };
/** The same for a grenade: smaller, or nobody would ever buy the rocket. */
const GRENADE = { wrecks: 3.4, pushes: 7.5, spreads: false, pays: 0 };
/**
 * Out of the launcher they are smaller again, because six of them come in three seconds. And fireworks mostly scare: they
 * dent a car, and never blow it up at once.
 */
const BOMB = { wrecks: 2.7, pushes: 6, spreads: false, pays: 0 };
const PARTY = { wrecks: 0, pushes: 3.8, spreads: false, pays: 0 };
/** Out of a tank: no bigger than a rocket, but made to go through armour. */
const SHELL = { wrecks: 4.6, pushes: 9, spreads: false, pays: 0, pierces: 2.2 };
/** Out of a bear: more than a rocket, because it is slow and nobody can buy one. */
const TEDDY = { wrecks: 6.5, pushes: 12, spreads: false, pays: 0 };
const BANGS: Record<Exclude<Shell["what"], "molotov">, typeof ROCKET & { pierces?: number }> = {
  ...{ rocket: ROCKET, grenade: GRENADE, bomb: BOMB, party: PARTY, shell: SHELL, teddy: TEDDY },
};
/** How far those reach between the walls of a shop. All the others: see `BOOM` in `bang.ts`. */
const INSIDE: Partial<Record<Shell["what"], number>> = { party: PARTY.pushes, teddy: 9 };
/** Metres round the spot where it comes down: the fire of a bottle, or what the bang wrecks. */
export const wideOf = (what: Gun["shot"]): number =>
  what in BANGS ? Math.max(1.2, BANGS[what as keyof typeof BANGS].wrecks) : POOL;
/** What a rocket does to the police helicopter, of the 100 it can take, and how big that looks up there. */
const [INTO_IT, IN_THE_AIR] = [50, 5];

export class Shells {
  readonly all: Shell[] = [];
  readonly pools: Pool[] = [];
  private ticks = 0;
  constructor(protected readonly town: Town) {}

  /** Somebody who plays sends off a rocket or a burning bottle, `far` metres. `out`: see `Town.launch`. */
  shoots(by: Guest, arm: number, from: Muzzle, far: number, out: boolean) {
    this.launch(by, arm, from, far, by.near, out ? 0 : by.shop, carOf(by.hero));
  }
  /** From now on it flies, whoever it is from. On a page too, when that heard of it. */
  launch(
    by: Guest | null,
    arm: number,
    from: Muzzle,
    far: number,
    near: Nearby,
    shop: number,
    out: Loose | null = null,
  ) {
    const { gun } = armOf(arm);
    if (!gun || gun.shot === "bullets" || gun.shot === "flame") return;
    const { x, y, h, dir } = from;
    // Nobody drives into their own rocket.
    const rush = out ? Math.max(0, out.vx * Math.cos(dir) + out.vy * Math.sin(dir)) : 0;
    const flies = { x, y, h, dir, far, gone: 0, lies: 0, rests: 0, rush };
    this.all.push({ what: gun.shot, by, near, shop, out, ...flies });
  }

  step() {
    this.moves(true);
  }
  /** One step of `STEP` seconds. `real`: this is the town itself, and not a page that only shows it. */
  protected moves(real: boolean) {
    for (const s of [...this.all]) {
      if (s.rests > 0) {
        s.rests += STEP;
        if (s.rests > WAITS) this.remove(s);
        continue;
      }
      if (s.lies === 0) {
        const from = s.gone;
        s.gone = Math.min(s.far, from + (SPEED[s.what] + s.rush) * STEP);
        if (this.climbs(s)) {
          if (real) this.bursts(s);
          else s.rests = STEP;
          continue;
        }
        const stop = this.stops(s, from);
        if (stop !== null) s.gone = stop;
        if (stop === null && s.gone < s.far) continue;
      }
      const fuse = fuseOf(s.what);
      if (fuse > 0) {
        s.lies += STEP;
        if (s.lies < fuse) continue;
      }
      if (real) {
        this.remove(s);
        this.lands(s);
      } else s.rests = STEP;
    }
    if (real) this.burn();
  }
  /** A rocket that passes below the police helicopter goes up into it. True when it does. */
  private climbs(s: Shell): boolean {
    const { town } = this;
    const { flying } = town;
    if (s.what !== "rocket" || s.shop !== 0 || !flying || flying.falls) return false;
    // It is their own.
    if (s.by?.police) return false;
    const { x, y } = spotOf(s);
    return Math.hypot(flying.x - x, flying.y - y) < BROAD;
  }
  /** On its way to the helicopter it goes over whatever stands in the street, as a bullet does. */
  private rises(s: Shell, x: number, y: number, left: number): boolean {
    const { flying } = this.town;
    if (s.what !== "rocket" || !flying || flying.falls || s.by?.police) return false;
    const far = roundAhead(flying, BROAD, x, y, Math.cos(s.dir), Math.sin(s.dir));
    return far !== null && far < left;
  }
  private bursts(s: Shell) {
    const { town } = this;
    const { x, y, h } = town.flying ?? { ...spotOf(s), h: 0 };
    this.remove(s);
    town.show({ kind: "blast", x, y, h, size: IN_THE_AIR });
    town.hitAir(INTO_IT, s.by);
  }
  private remove(s: Shell) {
    this.all.splice(this.all.indexOf(s), 1);
  }
  /** A page heard the bang, or sees the fire: what came down there is gone. */
  over(x: number, y: number, far: number) {
    // A page can be a bit behind, so a rocket can still be on its way there.
    const waits = (o: Shell) => (o.what === "molotov" ? FUSE : fuseOf(o.what));
    const late = (o: Shell) => waits(o) === 0 || o.lies > waits(o) - FUSE / 2;
    for (const s of this.all.filter((o) => o.rests > 0 || late(o))) {
      const at = spotOf(s);
      if (Math.hypot(at.x - x, at.y - y) < far) this.remove(s);
    }
  }

  /** How far it has gone when something stops it in this step, or null. */
  private stops(s: Shell, from: number): number | null {
    if (s.shop !== 0) return null;
    const { town } = this;
    const [x, y] = [s.x + Math.cos(s.dir) * from, s.y + Math.sin(s.dir) * from];
    if (this.rises(s, x, y, s.far - from)) return null;
    const around = { near: s.near, flow: town.flow, loose: town.loose, town };
    // Whoever shot it is right behind it in the beginning. What the army fires hits a player whatever the rules say, and goes
    // past their own soldiers: they stand all over the place.
    const theirs = s.by?.police === true;
    const others =
      theirs || town.friendlyFire
        ? town.guests.filter((g) => g !== s.by && !g.away && !g.hero.car && !g.hero.rides)
        : [];
    const folk = others.map(({ hero }) => ({ id: "", x: hero.x, y: hero.y, h: hero.h }));
    const goes = s.gone - from;
    const past = (w: Walker) => theirs && isSoldier(w.kind.name);
    const { far } = trace(around, { x, y, h: s.h, dir: s.dir }, goes, folk, s.out, past);
    return far < goes ? from + far : null;
  }
  private lands(s: Shell) {
    const { town } = this;
    const { x, y } = spotOf(s);
    if (s.what !== "molotov") {
      const party = s.what === "party";
      const { h, shop, by } = s;
      if (shop === 0) {
        if (party) town.show({ kind: "party", x, y, h, size: PARTY.pushes });
        if (party) town.throughWindow(x, y, h, by);
        town.burst({ x, y, h }, BANGS[s.what], by, null, s.out);
      } else town.boom(x, y, h, shop, by, INSIDE[s.what]);
      // Whatever is left there burns.
      if (party) town.spread.catches(x, y, h, shop, 4, by);
      return;
    }
    // Off the deck of a ship it falls down to the sea.
    const { ships } = town;
    const falls = s.shop === 0 && ships.under(s.x, s.y, s.h) && !ships.under(x, y, s.h);
    const h = falls ? 0 : s.h;
    this.pools.push({ x, y, h, left: POOL_BURNS, by: s.by, shop: s.shop, wide: POOL });
    if (this.pools.length > MOST_POOLS) this.pools.shift();
    if (s.shop !== 0) return;
    if (Math.abs(h) < 1.5) town.spills.oil.light(x, y, POOL, s.by);
    town.throughWindow(x, y, s.h, s.by);
    town.flash("glass", x, y);
    town.flow.people.alarm(x, y, 12);
    this.scorch(this.pools[this.pools.length - 1] as Pool);
  }

  /** Whether somebody stands in the fire here. `by`: only the fire of this one counts. */
  holds(x: number, y: number, h: number, shop: number, by: Guest | null = null): boolean {
    const near = (p: Pool) => Math.abs(p.h - h) < 1 && Math.hypot(p.x - x, p.y - y) < p.wide;
    const { town } = this;
    const theirs = (p: Pool) => !p.behind && (!by || p.by === by);
    return town.flames.some((p) => theirs(p) && near(p) && town.together(p.shop, shop, p.x, p.y));
  }
  private burn() {
    const now = ++this.ticks % Math.round(EVERY / STEP) === 0;
    for (const p of [...this.pools]) {
      p.left -= STEP;
      if (p.left <= 0) {
        this.pools.splice(this.pools.indexOf(p), 1);
        // On a bare floor it still finds something that burns.
        this.town.spread.catches(p.x, p.y, p.h, p.shop, FINDS, p.by);
      } else if (now) this.scorch(p);
    }
  }
  /** Everything that is in it burns. */
  private scorch(p: Pool) {
    const { town } = this;
    const near = (o: { x: number; y: number }, more = 0) =>
      Math.hypot(o.x - p.x, o.y - p.y) < POOL + more;
    town.spread.light(p.x, p.y, p.h, p.shop, p.wide * 0.6, LIGHTS, p.by);
    // The people in a shop burn on the page of who threw it: see `World`. But not who came in from the street.
    if (p.shop !== 0) {
      town.throwsDown(p.x, p.y, p.shop, POOL * 0.7, p.by);
      return;
    }
    for (const w of town.flow.people.walkers) {
      if (near(w) && Math.abs(w.low - p.h) < 1) town.torch(w, w.x - p.x, w.y - p.y, p.by);
    }
    const kerbs = town.closest(p.x, p.y)?.guest.near.kerbs ?? [];
    for (const k of [...kerbs]) {
      if (Math.abs(k.h - p.h) > 1) continue;
      if (k.what === "tree" && near(k, 0.5)) town.light(k);
      else if (k.what === "car" && near(k, 0.6)) town.unpark(k);
    }
    for (const b of [...town.flow.bodies]) {
      if (b.vehicle && b.kind !== "tram" && Math.abs(b.h - p.h) < 1 && near(b, 0.6)) {
        town.outOfTraffic(b);
      }
    }
    for (const c of town.loose) {
      if (c.damage < 100 && Math.abs(c.h - p.h) < 1 && inBox(c, p.x, p.y, POOL * 0.8)) {
        town.dent(c, CAR * EVERY, 0, 0, p.by);
      }
    }
  }
}
