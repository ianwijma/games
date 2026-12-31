/**
 * How customers come into a shop, look round and leave again, and where everybody goes when something bangs or burns
 * (feedback 342). A customer runs out to the street, unless who scares them is between them and the door: then it is the
 * back room. Who works there goes to the back room, or ducks behind the counter when there is none. From fire everybody runs
 * outside. Afterwards it is quiet in there for a while. Who runs at all is in `nerves.ts`. No screen.
 */
import type { Look } from "../people/folk";
import type { Trouble } from "../people/temper";
import type { ShopFloor } from "./company";
import type { Person } from "./inside";
import type { Point, Room, Stand } from "./layout";
import type { Foe } from "./nerves";
import { busyAt, lookAt, type Visit, visitAt } from "./visits";

/** A way out of the room: the middle of a door, or of the escalator of a floor without one, and the way through it. */
export interface Door extends Stand {
  half: number;
}
/** All of them, in the same order on every page. */
export function doorsOf(room: Room): Door[] {
  const { halls, door, half } = room;
  if (!halls) return [{ a: door, b: 0, da: 0, db: -1, half }];
  if (halls.exits.length > 0) return halls.exits;
  return halls.lifts.map(({ a, b, da, db }) => ({ a, b, da, db, half: 0.5 }));
}
/** Whether those doors lead to the street. */
export const isOnStreet = ({ halls }: Room): boolean => !halls || halls.exits.length > 0;

/** `calls`: they run, and one of them tells the police. `runs`: they run, but somebody in there calls already. */
export type Haste = "walks" | "runs" | "calls";
export const HASTES: readonly Haste[] = ["walks", "runs", "calls"];
/** Somebody who went out of a door just now. */
export interface Leaver {
  /** Which place for a customer they had. Below zero: number -1 is the first of all the people in there, -2 the next one. */
  who: number;
  /** Which visit that was: see `visits.ts`. */
  trip: number;
  door: number;
  haste: Haste;
}
/** Somebody who comes in from the street. */
export interface Caller {
  slot: number;
  trip: number;
  look: Look;
}

/** A place for one customer. */
export interface Place {
  slot: number;
  /** The seat at a table that belongs to it. */
  sits: Stand | null;
  /** Which visit they are on now, and which was over before its time. */
  trip: number;
  over: number;
}
/** Something bad in here. Null: nobody knows where it is, but they want to get out of there. */
export interface Scare {
  at: Point | null;
  what: Trouble | "fire";
  /** Who did it, when anybody knows. */
  foe: Foe | null;
  haste: Haste;
}
/** What somebody runs from, and seconds until they do. */
export interface Fright {
  at: Point | null;
  fire: boolean;
  haste: Haste;
  left: number;
}
/** Everybody in the building hears it, and nobody comes in for a while. */
export const LOUD: ReadonlySet<Scare["what"]> = new Set(["shot", "blast", "fire"] as const);

/** Where they are when they are not in there. */
const NOWHERE = -999;
/** Seconds without a step after which everybody is where the clock says. */
const LOST = 3;
/** Seconds they run at most, and that they hide after they got somewhere. */
const [RUNS, HIDES] = [20, 22];
/** Nobody comes in for so many seconds after something bad happened, and so many more for each place. */
const [QUIET, EACH] = [90, 5];
/** Who works there is back after so many seconds, when they had to go outside. */
const BACK = 55;
/** So long people in a shop go on with it when nobody is in there or looks into it. */
const STIRRED = 50;
/** Seconds that a page waits for somebody from the street before it lets them in by itself, and the shortest visit. */
const [WAITS, SHORTEST] = [7, 20];
/**
 * Metres from a fire at a door where nobody gets past it, from somebody with a gun where nobody goes on hiding, and from the
 * door of the back room to where they hide in there.
 */
const [HOT, FOUND, ASIDE] = [1.8, 4, 3.5];
/** Metres from somebody with a gun that is far enough to run past them. */
const WELL_ROUND = 9;
/** Seconds before somebody makes up their mind again. */
const AGAIN = 1.5;

const far = (p: Point, q: Point): number => Math.hypot(p.a - q.a, p.b - q.b);
/** Metres from a spot to the straight way between two others. */
function offWay(p: Point, q: Point, at: Point): number {
  const [da, db] = [q.a - p.a, q.b - p.b];
  const long = da * da + db * db || 1;
  const t = Math.max(0, Math.min(1, ((at.a - p.a) * da + (at.b - p.b) * db) / long));
  return Math.hypot(at.a - p.a - da * t, at.b - p.b - db * t);
}

export class Comings {
  readonly doors: readonly Door[];
  /** Who went out since somebody asked last. */
  readonly left: Leaver[] = [];
  /** Who came in from the street, by their place: they look the same in here. */
  callers: ReadonlyMap<number, Caller> = new Map();
  /** Seconds that things still go on in here, also when nobody looks. */
  stirred = 0;
  private now = Number.NaN;
  private hero: Point | null = null;
  private busy = 1;
  private quiet = Number.NEGATIVE_INFINITY;
  private alarm: Scare | null = null;
  /** Where the last bad thing was, for who gets up again. */
  private worst: Point | null = null;
  constructor(private readonly shop: ShopFloor) {
    this.doors = doorsOf(shop.room);
  }

  /**
   * Something bangs or burns there. Who is in here now is only known in the next step, when nobody looked for a while: then
   * they get to hear it once more.
   */
  scares(scare: Scare) {
    this.worst = scare.at;
    this.stirred = STIRRED;
    if (!LOUD.has(scare.what)) return;
    if (this.alarm?.what !== "fire") this.alarm = scare;
    this.quiet = (Number.isNaN(this.now) ? 0 : this.now) + QUIET;
  }
  /** Somewhere else everybody ran out of here already. */
  empties() {
    if (this.stirred > 0) return;
    this.quiet = (Number.isNaN(this.now) ? 0 : this.now) + QUIET;
    this.emptied = true;
  }
  private emptied = false;

  // --- By the clock ---

  /** Before the people in here do their step. What those who are in here only now have to hear too, or null. */
  begin(dt: number, now: number, hour: number, hero: Point | null): Scare | null {
    // The clock of a room is set right now and then, so a small step back is nothing.
    const fresh = !(Math.abs(now - this.now) < LOST);
    // Another day, or a save: what happened before is about another clock.
    if (now < this.now - LOST) this.quiet = Number.NEGATIVE_INFINITY;
    [this.now, this.hero] = [now, hero];
    this.busy = busyAt(this.shop.unit.kind, hour);
    this.stirred = Math.max(0, this.stirred - dt);
    if (this.emptied) this.quiet = Math.max(this.quiet, now + QUIET);
    if (fresh || this.emptied) this.settle();
    this.emptied = false;
    const { alarm } = this;
    this.alarm = null;
    if (!alarm || !fresh) return null;
    this.quiet = now + QUIET;
    return alarm;
  }
  private visitOf({ slot, sits }: Place): Visit {
    return visitAt(this.shop.unit.seed, slot, this.now, this.busy, sits !== null);
  }
  /** Nobody saw them for a while, so everybody is where they should be by now. */
  private settle() {
    for (const p of this.shop.people) {
      const { place, post } = p;
      if (p.duty || p.down > 0 || p.up) continue;
      if (!place) {
        if (!post || !(p.gone || p.exit || p.hides !== undefined)) continue;
        forget(p);
        Object.assign(p, { ...post, gone: false, goal: post, path: [], v: 0, rush: 0 });
        p.wait = Number.POSITIVE_INFINITY;
        continue;
      }
      const { here, trip } = this.visitOf(place);
      if (!here || trip === place.over || this.now < this.quiet) {
        away(p);
        continue;
      }
      if (!p.gone && trip === place.trip) continue;
      const first = Number.isNaN(place.trip);
      place.trip = trip;
      p.look = this.lookOf(place);
      forget(p);
      // This is somebody else: what scared the one before them they still have to hear.
      p.rush = 0;
      // The first time they stand where they were put.
      if (first && !p.gone) continue;
      const at = place.sits ?? this.shop.browse();
      Object.assign(p, { ...at, gone: false, goal: at, path: [], v: 0, rush: 0, burns: 0 });
      p.wait = 1 + this.shop.rng.next() * 8;
    }
  }
  private lookOf({ slot, trip }: Place): Look {
    const own = this.callers.get(slot);
    return own?.trip === trip ? own.look : lookAt(this.shop.unit.seed, slot, trip);
  }

  // --- In and out ---

  /** Two spots in a door, on this side of it and on the other. */
  private through(n: number): { inner: Point; outer: Point; door: Door } {
    const door = this.doors[n] as Door;
    const { a, b, da, db, half } = door;
    const side = (this.shop.rng.next() * 2 - 1) * Math.max(0, half - 0.6);
    const at = (out: number) => ({ a: a + da * out - db * side, b: b + db * out + da * side });
    return { inner: at(-1.2), outer: at(0.8), door };
  }
  /** Somebody comes in from the street by this door. Whether that is news in here. */
  welcomes({ slot, trip, look }: Caller, door: number): boolean {
    const p = this.shop.people.find((q) => q.place?.slot === slot);
    if (!p?.place || !p.gone || trip === p.place.over || this.now < this.quiet) return false;
    // By the clock they are not due yet, or this is about somebody of long ago.
    const due = this.visitOf(p.place).trip;
    if (trip < due || trip > due + 1 || !this.doors[door]) return false;
    p.place.trip = trip;
    this.enters(p, door);
    p.look = look;
    return true;
  }
  private enters(p: Person, n = Math.floor(this.shop.rng.next() * this.doors.length)) {
    const { shop } = this;
    const { place, post } = p;
    const { inner, outer, door } = this.through(n);
    // Whoever plays may sit there by now.
    const seat = place?.sits;
    const free = seat && !(this.hero && far(this.hero, seat) < 0.8);
    const goal = post ?? (free ? seat : shop.browse());
    const way = shop.way(inner, goal) ?? [];
    const last = goal === post || goal === seat || goal.uses;
    const path = [inner, ...way, ...(last && way.length > 0 ? [{ a: goal.a, b: goal.b }] : [])];
    forget(p);
    const well = { rush: 0, burns: 0, down: 0, hurt: false, va: 0, vb: 0, v: 0, wait: 3 };
    Object.assign(p, { ...outer, da: -door.da, db: -door.db, gone: false, goal, path, ...well });
    if (place) p.look = this.lookOf(place);
  }
  /** On their way to that door. Whether they can get there. */
  private sends(p: Person, n: number, haste: Haste): boolean {
    const { inner, outer, door } = this.through(n);
    // Right before it, or already in it.
    const way = far(p, inner) < 1 ? [] : this.shop.way(p, inner);
    if (!way) return false;
    forget(p);
    p.exit = { door: n, haste };
    p.path = [...way, inner, outer];
    p.goal = { ...outer, da: door.da, db: door.db };
    p.wait = 3;
    return true;
  }
  /** They are outside. */
  private goes(p: Person) {
    const { place, exit } = p;
    if (!exit) return;
    const who = place ? place.slot : -1 - this.shop.people.indexOf(p);
    this.left.push({ who, trip: place?.trip ?? 0, ...exit });
    if (place) place.over = place.trip;
    else p.back = this.now + BACK * (0.8 + this.shop.rng.next() * 0.4);
    away(p);
  }
  /** For who is not in here: whether they come in now. */
  private returns(p: Person) {
    const { place } = p;
    if (!place) {
      if (this.now >= (p.back ?? 0)) this.enters(p);
      return;
    }
    const { here, trip, since, until } = this.visitOf(place);
    if (!here || trip === place.over || this.now < this.quiet + place.slot * EACH) return;
    // Somebody on the street may be on their way in.
    if (this.now - since < WAITS) return;
    if (until - this.now < SHORTEST) {
      place.over = trip;
      return;
    }
    place.trip = trip;
    this.enters(p);
  }
  /** Somebody lay there long enough, and is gone. Another one comes in for them: at once, or on their next visit. */
  replaces(p: Person) {
    if (p.place) p.place.over = p.place.trip;
    away(p);
    p.back = this.now;
  }
  /** They saw all of it. */
  private leaves(p: Person) {
    const { doors, now } = this;
    if (now < (p.back ?? 0)) return;
    let [best, least] = [0, Number.POSITIVE_INFINITY];
    doors.forEach((d, n) => {
      const own = far(p, d) * (0.7 + this.shop.rng.next() * 0.6);
      if (own < least) [best, least] = [n, own];
    });
    // Something is in the way: in a moment they try again.
    if (doors.length === 0 || !this.sends(p, best, "walks")) p.back = now + 5;
  }

  /** What somebody does before anything else in this step. False: they just walk and look round. */
  step(p: Person, dt: number): boolean {
    if (p.gone) {
      this.returns(p);
      return true;
    }
    const { scare, place } = p;
    if (scare) {
      p.v = 0;
      scare.left -= dt;
      if (scare.left > 0) return true;
      p.scare = undefined;
      this.flees(p, scare);
      return true;
    }
    if (p.path.length > 0) return false;
    if (p.exit) {
      this.goes(p);
      return true;
    }
    if (p.hides !== undefined) {
      [p.v, p.rush, p.pose] = [0, 0, "cower"];
      p.hides -= dt;
      if (p.hides > 0) return true;
      forget(p);
      p.wait = 0.5;
      if (place) place.over = place.trip;
    }
    if (!place) return false;
    const { here, trip } = this.visitOf(place);
    const over = place.over === place.trip || (trip === place.trip ? !here : trip > place.trip);
    if (over) {
      this.leaves(p);
      if (p.exit) return true;
    }
    // At a table they stay where they are.
    return p.goal === place.sits && this.sits(p, dt);
  }
  private sits(p: Person, dt: number): boolean {
    [p.v, p.wait] = [0, 1];
    if (p.rush === 0) this.shop.turns(p, p.goal, dt);
    return true;
  }

  // --- Away from it ---

  /** One of them hears or sees it. It takes everybody a moment. */
  startles(
    p: Person,
    { at, what, haste }: Pick<Scare, "at" | "what" | "haste">,
    left = this.shop.rng.next() * 0.45,
  ) {
    if (p.gone || p.down > 0 || p.up) return;
    const fire = what === "fire";
    if (p.scare) {
      p.scare.at = at;
      p.scare.fire ||= fire;
      return;
    }
    // Who runs already goes on, unless it is in their way now.
    const door = p.exit && this.doors[p.exit.door];
    if (p.rush > RUNS - AGAIN) return;
    if (door && p.rush > 0 && this.isFree(p, door, at, fire)) return;
    if (p.hides !== undefined && !fire && at && far(p, at) > FOUND) {
      p.hides = Math.max(p.hides, HIDES);
      return;
    }
    forget(p);
    Object.assign(p, { path: [], rush: RUNS, wait: 0 });
    p.scare = { at, fire, haste, left };
  }
  /** Whoever was just hit wants to get out of there too. */
  hurries(p: Person, at: Point | null = this.worst, left = 0) {
    p.rush = 0;
    this.stirred = STIRRED;
    this.startles(p, { at, what: "blow", haste: "runs" }, left);
  }
  /** Whether they get to that door before who scares them does. */
  private isFree(p: Person, door: Door, at: Point | null, fire: boolean): boolean {
    if (!at) return true;
    const foe = far(at, door);
    if (fire) return foe > HOT;
    const past = offWay(p, door, at);
    // In a big hall there is room enough to run round somebody.
    return past > WELL_ROUND || (foe > far(p, door) + 0.5 && past > 1.6);
  }
  private flees(p: Person, { at, fire, haste }: Fright) {
    if (p.place || fire) {
      const all = this.doors.map((d, n) => ({ n, d, own: far(p, d) }));
      for (const { n, d } of all.sort((c, o) => c.own - o.own)) {
        if (!this.isFree(p, d, at, fire)) continue;
        if (this.sends(p, n, haste)) return;
      }
    }
    this.covers(p, at);
  }
  /** Out of sight: to the back room, or as far away as the room goes. */
  private covers(p: Person, at: Point | null) {
    const { shop } = this;
    const { room, rng } = shop;
    p.hides = HIDES * (0.9 + rng.next() * 0.5);
    p.path = [];
    const door = { a: room.inner, b: room.split };
    const behind = at !== null && at.b > room.split;
    // Never towards who scares them, when they are far enough away where they are.
    const closer = at !== null && far(at, door) < Math.min(WELL_ROUND, far(p, at) - 1);
    const round = !at || (far(at, door) > 1.4 && (p.b > room.split || offWay(p, door, at) > 1.2));
    const back = !behind && !closer && round ? this.behind() : [];
    // Without a room behind it, who works here ducks behind the counter.
    if (back.length === 0 && p.post && far(p, p.post) < 1 && !(at && far(p, at) < 1.5)) return;
    const from = back.length > 0 ? back : room.spots;
    const others = shop.people.filter((q) => q !== p && q.hides !== undefined);
    const tries = Array.from({ length: 16 }, () => from[rng.int(Math.max(1, from.length))])
      .flatMap((s) => (s ? [s] : []))
      .map((s) => {
        const crowd = others.some((q) => far(q.goal, s) < 0.7) ? 8 : 0;
        if (back.length > 0) {
          // Behind the wall, a few steps from the door that they come in by, and not in it.
          const door = far(s, { a: room.inner, b: room.split });
          return { s, good: -Math.abs(door - ASIDE) - crowd };
        }
        // In the shop itself: as far away as they can, and out of sight.
        const seen = at && shop.sees(at, s) ? 6 : 0;
        return { s, good: (at ? far(at, s) : 0) - far(p, s) * 0.3 - crowd - seen };
      })
      .sort((s, t) => t.good - s.good);
    for (const { s } of tries.slice(0, 3)) {
      const way = shop.way(p, s);
      if (!way) continue;
      p.path = way;
      p.goal = { a: s.a, b: s.b, da: p.da, db: p.db };
      return;
    }
  }
  private rooms: readonly Point[] | null = null;
  /** Where somebody can stand in the room behind the shop. In a big building there is none that they get into. */
  private behind(): readonly Point[] {
    if (this.rooms) return this.rooms;
    const { grid, inner, split, deep, halls } = this.shop.room;
    const out: Point[] = [];
    this.rooms = out;
    if (halls || split >= deep) return out;
    // Only what they can get to through the door between them.
    const reach = grid.reach({ a: inner, b: split - 0.8 });
    const isFree = (i: number, j: number) => i < grid.cols && reach[j * grid.cols + i] === 1;
    for (let j = grid.row(split + 0.75); j < grid.rows - 1; j++) {
      for (let i = 0; i < grid.cols; i++) {
        const free = [i, i + 1].every((k) => isFree(k, j) && isFree(k, j + 1));
        if (free) out.push({ a: grid.a(i) + 0.25, b: grid.b(j) + 0.25 });
      }
    }
    return out;
  }
}

/** Whatever they were up to, they are not any more. */
export function forget(p: Person) {
  p.exit = p.hides = p.scare = p.back = p.nerve = undefined;
  if (!p.duty) p.pose = undefined;
}
/** Out of here. */
function away(p: Person) {
  const { back } = p;
  forget(p);
  p.back = back;
  const at = { a: NOWHERE, b: NOWHERE };
  // Whatever they came for is free for somebody else.
  const none = { ...at, goal: { ...at, da: 0, db: 1 }, path: [], v: 0, rush: 0, burns: 0 };
  Object.assign(p, { ...none, hurt: false, down: 0, gone: true });
}
