/**
 * Firefighters in a building (feedback 267). Each of them takes a hose off the engine, runs in through a door, and puts out one
 * flame after the other, up the stairs too. The hose lies where they went, and when it is over they walk back along it. How the
 * fire goes on is in `spread.ts`, and how the engine gets there in `traffic/brigade.ts`. No screen, and no dice.
 */
import type { House } from "../map/finder";
import { hashText } from "../map/num";
import { shopId } from "../shops/company";
import { floorAt } from "../shops/floors";
import type { Lift } from "../shops/room";
import { around } from "../shops/sides";
import type { Unit } from "../shops/unit";
import { onMapOf } from "../shops/units";
import type { Hosing, Run } from "../traffic/brigade";
import type { Walker } from "../traffic/walker";
import { between, type Spot } from "./between";
import { Floor } from "./floor";
import type { Guest } from "./guest";
import { free } from "./patrol";
import type { Door } from "./premises";
import type { Flame } from "./spread";
import type { Town } from "./town";

const TICK = 0.1;
/** Metres per second with a hose behind them, and back along it. */
const [RUNS, WALKS] = [4.7, 3.6];
/**
 * Metres to a flame from where they spray it, those they look for a spot in, and to the middle of a door or the foot of the
 * stairs that count as there.
 */
const [SPRAYS, NEAR, THERE] = [5.2, 4.8, 0.9];
/** Seconds between two thoughts about the way, and about which flame is the closest. */
const [THINKS, PICKS] = [0.5, 1.2];
/**
 * Seconds that somebody stands still on their way, until they spray from where they are or are through the door: nobody stands
 * there for ever. And seconds that they get no closer to a door on the street, where a car can keep them busy.
 */
const [STUCK, ROUND] = [2.5, 8];
/**
 * How many metres a door or a flight of stairs is worth, for who picks the closest flame, the one they are on their way to, and a
 * door round the corner of the building.
 */
const [CLIMB, KEEPS, CORNER] = [22, 4, 14];
/** Metres they keep from the walls on their way round a building. */
const ASIDE = 2.4;
/** Seconds after which nobody waits any more for who is still on the way back. */
const LATE = 40;

/** A hose, or the part of it that is on the floor somebody looks at, and what the water comes down on. */
export interface HoseLine {
  line: Spot[];
  spray: Spot | null;
}
/** Where a hose bends. */
interface Knot extends Spot {
  /** Null: on the street. */
  floor: Floor | null;
}
interface Team {
  run: Run;
  w: Walker;
  floor: Floor | null;
  /** From the engine on, without where they are now. */
  line: Knot[];
  path: Spot[];
  end: Spot | null;
  thought: number;
  target: Flame | null;
  picked: number;
  sprays: boolean;
  /** When they moved last. And how close they got to a door on the street, and since when they get no closer. */
  moved: number;
  least: number;
  since: number;
  /** Back at the engine. */
  home: boolean;
  /** The first spot on their way along the street, and a flame that nobody can get at from the room they are in. */
  via: Spot | null;
  shut: Flame | null;
}

const towards = (a: Spot, b: Spot): [number, number] => {
  const far = between(a, b) || 1;
  return [(b.x - a.x) / far, (b.y - a.y) / far];
};
const levelOf = (floor: Floor | null): number => floor?.level ?? 0;
const isSame = (a: House | undefined, b: House): boolean =>
  a !== undefined && a.island === b.island && a.index === b.index;

export class Hoses implements Hosing {
  private teams: Team[] = [];
  private readonly floors = new Map<string, Floor>();
  /** Since when they are on their way back. */
  private readonly leaving = new Map<Run, number>();
  constructor(private readonly town: Town) {}

  private get now(): number {
    return this.town.flow.now;
  }
  private floorOf(unit: Unit): Floor {
    let own = this.floors.get(unit.key);
    if (!own) {
      own = new Floor(unit, shopId(hashText(unit.key)), this.town.stands);
      this.floors.set(unit.key, own);
    }
    return own;
  }
  /** Everybody who got out for this one, each with a hose of their own. */
  private teamsOf(run: Run): Team[] {
    const own = this.teams.filter((t) => t.run === run);
    if (own.length > 0) return own;
    const { b, crew } = run;
    const fresh = (crew ?? []).map((w): Team => {
      // Nothing makes them run off, and when they get up they go on.
      Object.assign(w, { duty: true, hired: true });
      const [at, off] = [b.x - b.dx * b.long * 0.2, b.y - b.dy * b.long * 0.2];
      const side = Math.sign((w.x - b.x) * -b.dy + (w.y - b.y) * b.dx) || 1;
      const reel = { x: at - b.dy * side * b.wide * 0.5, y: off + b.dx * side * b.wide * 0.5 };
      return {
        ...{ run, w, floor: null, line: [{ ...reel, floor: null }], path: [], end: null },
        ...{ thought: 0, target: null, picked: 0, sprays: false, home: false },
        ...{ via: null, shut: null },
        ...{ moved: this.now, least: Number.POSITIVE_INFINITY, since: this.now },
      };
    });
    this.teams.push(...fresh);
    return fresh;
  }
  /** Whether they can go on now. Null: never again. */
  private able({ w }: Team): boolean | null {
    if (!this.town.flow.people.walkers.includes(w)) return null;
    if (w.hurt) {
      [w.duty, w.hired] = [false, false];
      return null;
    }
    if (w.state === "work") return true;
    // Back on their feet, and on with the work.
    if (!["back", "walk", "stand"].includes(w.state) || w.dazed) return false;
    Object.assign(w, { state: "work", foe: null });
    return true;
  }

  // --- What the fire brigade asks for ---

  works(run: Run): boolean {
    let any = false;
    this.leaving.delete(run);
    for (const t of this.teamsOf(run)) {
      const able = this.able(t);
      t.sprays = false;
      if (able === null) continue;
      any = true;
      if (able) this.fights(t);
    }
    return any;
  }
  back(run: Run): boolean {
    const all = this.teams.filter((t) => t.run === run);
    const since = this.leaving.get(run) ?? this.now;
    this.leaving.set(run, since);
    let waits = false;
    for (const t of all) {
      t.sprays = false;
      const able = this.able(t);
      if (able === null || t.home) continue;
      if (able) this.returns(t);
      waits ||= !t.home;
    }
    if (waits && this.now - since < LATE) return false;
    for (const { w } of all) Object.assign(w, { indoors: null, duty: false, hired: false });
    this.teams = this.teams.filter((t) => t.run !== run);
    this.leaving.delete(run);
    this.known.clear();
    return true;
  }

  // --- At work ---

  private fights(t: Team) {
    const { w, floor } = t;
    const f = this.pick(t);
    if (!f) {
      w.v = 0;
      return;
    }
    const there = this.floorOf(f.in);
    if (floor === there && (this.isStuck(t) || (between(w, f) < SPRAYS && floor.clear(w, f)))) {
      [w.v, w.dx, w.dy] = [0, ...towards(w, f)];
      [t.sprays, t.path, t.end] = [true, [], null];
      this.town.systems.fire.spread.soak(f, TICK);
      return;
    }
    const to = this.next(t, there, f);
    const far = between(w, to);
    if (far < t.least - 0.15) [t.least, t.since] = [far, this.now];
    this.goes(t, to, RUNS);
    if (w.v > 0.5) t.moved = this.now;
  }
  /** They stand still. Or on the street: they get no closer. In a building the way there can lead away from it for a while. */
  private isStuck({ floor, moved, since }: Team): boolean {
    return this.now - moved > STUCK || (floor === null && this.now - since > ROUND);
  }
  /** The flame that is closest for them, and that nobody else is busy with. */
  private pick(t: Team): Flame | null {
    const { town, now } = this;
    const { house } = t.run.blaze;
    const burns = t.target !== null && town.systems.fire.spread.all.includes(t.target);
    if (burns && (t.sprays || now - t.picked < PICKS)) return t.target;
    const theirs = new Set(this.teams.filter((o) => o !== t && !o.w.hurt).map((o) => o.target));
    let [best, least] = [null as Flame | null, Number.POSITIVE_INFINITY];
    for (const f of town.systems.fire.spread.all) {
      if (!isSame(house, f.in.house)) continue;
      const there = this.floorOf(f.in);
      const steps = Math.abs(levelOf(there) - levelOf(t.floor));
      const other = there === t.floor || (t.floor === null && steps === 0) ? 0 : CLIMB;
      // Nobody turns back halfway for one that is only a step closer.
      const kept = f === t.target ? KEEPS : 0;
      const far = between(t.w, f) + other + steps * CLIMB + (theirs.has(f) ? 40 : 0) - kept;
      if (far < least) [best, least] = [f, far];
    }
    t.picked = now;
    if (best === t.target) return best;
    // One is out, so they can walk again.
    if (!burns) t.moved = now;
    t.target = best;
    return best;
  }
  /** Where to go first on the way to a flame. Through a door and on the stairs they are on the other side at once. */
  private next(t: Team, there: Floor, f: Flame): Spot {
    const { w, floor } = t;
    if (floor === there && t.shut !== f) return f;
    const near = (spot: Spot) => between(w, spot) < THERE || this.isStuck(t);
    if (!floor) {
      const { mall } = there.unit;
      const ground = (mall && floorAt(mall, 0)) || there.unit;
      const into = this.floorOf(ground);
      const here = into === there;
      const door = this.doorFor(w, into, here ? f : this.liftTo(f, into, there)?.from, here);
      if (!near(door.out)) return door.out;
      this.passes(t, door.out, into, door.in);
      return door.in;
    }
    const lift = floor === there ? null : this.liftTo(w, floor, there);
    if (!lift) {
      const door = floor.door(w);
      if (!near(door.in)) return door.in;
      this.passes(t, door.in, null, door.out);
      return door.out;
    }
    const { from, up, out } = lift;
    if (!near(from)) return from;
    this.passes(t, from, up, out);
    return out;
  }
  /** From one place to the next, with the hose behind them. */
  private passes(t: Team, last: Spot, floor: Floor | null, first: Spot) {
    const { w } = t;
    t.line.push({ x: last.x, y: last.y, floor: t.floor }, { ...first, floor });
    const fresh = { least: Number.POSITIVE_INFINITY, since: this.now, moved: this.now };
    Object.assign(t, { floor, path: [], end: null, via: null, shut: null, ...fresh });
    Object.assign(w, { x: first.x, y: first.y, indoors: floor });
  }
  private readonly known = new Map<string, readonly Door[]>();
  /** The doors from which somebody can get at a flame, or at the foot of the stairs. An ambulance hall can have its own gate. */
  private doorsTo(floor: Floor, to: Spot, burns: boolean): readonly Door[] {
    const key = `${floor.id} ${to.x.toFixed(0)} ${to.y.toFixed(0)}`;
    let own = this.known.get(key);
    if (!own) {
      const way = (d: Door) => (burns ? floor.wayNear(d.in, to, NEAR) : floor.way(d.in, to));
      own = floor.doors().filter((d) => way(d).length > 0);
      this.known.set(key, own);
    }
    return own;
  }
  /** The door that is best for that spot. One round the corner of the building is worth a few metres more. */
  private doorFor(w: Spot, floor: Floor, to: Spot | undefined, burns: boolean): Door {
    let [best, least] = [floor.door(w), Number.POSITIVE_INFINITY];
    for (const door of to ? this.doorsTo(floor, to, burns) : []) {
      const corner = this.walks(null, w, door.out) ? 0 : CORNER;
      const far = between(w, door.out) + between(door.in, to ?? w) + corner;
      if (far < least) [best, least] = [door, far];
    }
    return best;
  }
  /** The first spot on the way along the street: straight there, or round the corners of the building. */
  private viaTo({ w, run }: Team, to: Spot): Spot {
    const { house: h } = run.blaze;
    if (!h || this.walks(null, w, to)) return to;
    const [a, b] = [h.width / 2 + ASIDE, h.depth / 2 + ASIDE];
    const corners = [
      [a, b],
      [-a, b],
      [-a, -b],
      [a, -b],
    ].map(
      ([p = 0, q = 0]): Spot => ({ x: h.x + p * h.ux - q * h.uy, y: h.y + p * h.uy + q * h.ux }),
    );
    let [best, least] = [to, Number.POSITIVE_INFINITY];
    for (const [k, first] of corners.entries()) {
      if (!this.walks(null, w, first)) continue;
      // From there on, one way round or the other.
      for (const way of [1, 3]) {
        let [far, at] = [between(w, first), first];
        for (let n = 0; n < 3; n++) {
          if (this.walks(null, at, to)) {
            const all = far + between(at, to);
            if (all < least) [best, least] = [first, all];
            break;
          }
          const next = corners[(k + way * (n + 1)) % 4] as Spot;
          [far, at] = [far + between(at, next), next];
        }
      }
    }
    return best;
  }
  /** The closest stairs that lead towards that floor. Null: it is another building, or there are none. */
  private liftTo(w: Spot, floor: Floor, there: Floor) {
    const { mall } = floor.unit;
    if (!mall || !there.unit.mall || !isSame(there.unit.house, floor.unit.house)) return null;
    const [now, goal] = [levelOf(floor), levelOf(there)];
    const leads = ({ to }: Lift) => (goal > now ? to > now && to <= goal : to < now && to >= goal);
    const spot = (l: { a: number; b: number }, u: Unit): Spot => {
      const [x, y] = onMapOf(u, l.a, l.b);
      return { x, y };
    };
    const far = (l: Lift) => between(w, spot(l, floor.unit));
    const [lift] = floor.lifts.filter(leads).sort((a, b) => far(a) - far(b));
    const unit = lift && floorAt(mall, lift.to);
    if (!lift || !unit) return null;
    return { from: spot(lift, floor.unit), up: this.floorOf(unit), out: spot(lift.out, unit) };
  }
  /** Whether nothing big is in the way between two spots of the same place. */
  private walks(floor: Floor | null, from: Spot, to: Spot): boolean {
    if (floor) return floor.passes(from, to);
    const town = around(this.town.flow.city);
    const far = between(from, to);
    for (let k = 1; k < far; k++) {
      const part = k / far;
      if (town.built(from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * part))
        return false;
    }
    return true;
  }

  // --- One step ---

  private goes(t: Team, to: Spot, fast: number) {
    const { w, floor } = t;
    if (floor) {
      const moved = !t.end || between(t.end, to) > 0.7;
      if (moved && this.now - t.thought > THINKS) {
        const { target } = t;
        const burns = target === to;
        let way = burns ? floor.wayNear(w, to, NEAR) : floor.way(w, to);
        if (burns && way.length === 0) {
          // From here nobody gets there, but from another door they do. Or nobody sees it: then up to what is in between.
          if (this.doorsTo(floor, to, true).length > 0) t.shut = target;
          else way = floor.way(w, to);
        }
        [t.path, t.end, t.thought] = [way, { x: to.x, y: to.y }, this.now];
      }
      this.along(t, fast);
    } else {
      const { town } = this;
      const near = town.around(w.x, w.y);
      if (!t.via || this.now - t.thought > THINKS) {
        [t.via, t.thought] = [this.viaTo(t, to), this.now];
      }
      if (t.via !== to && between(w, t.via) < THERE) {
        t.line.push({ x: t.via.x, y: t.via.y, floor: null });
        t.via = this.viaTo(t, to);
      }
      const by = town.wayRound(w, t.via, near) ?? t.via;
      const far = between(w, by);
      const step = Math.min(far, fast * TICK);
      const [ux, uy] = towards(w, by);
      const cars = town.stands.vehicleAt.bind(town.stands);
      const wants: [number, number] = [w.x + ux * step, w.y + uy * step];
      const [x, y] = free(cars, near, town.loose, w.low, wants);
      this.moves(w, { x, y }, [ux, uy]);
    }
    this.pulls(t);
  }
  /** Along their way in there, with a bend in the hose at every corner. */
  private along(t: Team, fast: number) {
    const { w } = t;
    let left = fast * TICK;
    const from = { x: w.x, y: w.y };
    let way: [number, number] = [w.dx, w.dy];
    for (let next = t.path[0]; next && left > 0; next = t.path[0]) {
      const far = between(w, next);
      const part = far > left ? left / far : 1;
      if (far > 0.01) way = towards(w, next);
      [w.x, w.y] = [w.x + (next.x - w.x) * part, w.y + (next.y - w.y) * part];
      left -= far;
      if (part < 1) break;
      t.path.shift();
      t.line.push({ x: w.x, y: w.y, floor: t.floor });
    }
    const to = { x: w.x, y: w.y };
    [w.x, w.y] = [from.x, from.y];
    this.moves(w, to, way);
  }
  private moves(w: Walker, to: Spot, way: [number, number]) {
    const went = between(w, to);
    [w.x, w.y, w.v] = [to.x, to.y, went / TICK];
    if (went > 0.001) [w.dx, w.dy] = way;
    w.steps += went;
  }
  /** The hose behind them is never slack: a bend goes as soon as nothing is in the way any more. */
  private pulls({ line, floor, w }: Team) {
    while (line.length > 1) {
      const [before, last] = line.slice(-2) as [Knot, Knot];
      if (last.floor !== floor || before.floor !== floor || !this.walks(floor, before, w)) return;
      line.pop();
    }
  }
  /** Back along the hose to the engine. */
  private returns(t: Team) {
    const { w, line } = t;
    const last = line.at(-1);
    if (!last) {
      t.home = true;
      return;
    }
    if (last.floor !== t.floor) {
      // Through the same door, or down the same stairs.
      Object.assign(t, { floor: last.floor });
      Object.assign(w, { x: last.x, y: last.y, indoors: last.floor });
    }
    const far = between(w, last);
    const step = Math.min(far, WALKS * TICK);
    const [ux, uy] = towards(w, last);
    this.moves(w, { x: w.x + ux * step, y: w.y + uy * step }, [ux, uy]);
    if (far > 0.4) return;
    line.pop();
    if (line.length === 0) [t.home, w.v] = [true, 0];
  }

  // --- For who looks at it ---

  /** Whether they are on another floor than the ground floor: that is another picture. */
  isUp({ shop, hero }: Pick<Guest, "shop" | "hero">): boolean {
    if (shop === 0) return false;
    const { mall } = this.town.stands.unitOf(shop, hero.x, hero.y) ?? {};
    return mall !== undefined && !mall.den && (mall.level ?? 0) !== 0;
  }
  /** What somebody sees of all hoses. The street and a ground floor are one picture. */
  seenBy(who: Pick<Guest, "shop" | "hero">): HoseLine[] {
    if (this.teams.length === 0) return [];
    const own = this.isUp(who) ? who.shop : 0;
    const pictureOf = (floor: Floor | null) => (floor && floor.level !== 0 ? floor.id : 0);
    return this.teams.flatMap((t) => {
      const out: HoseLine[] = [];
      let part: Spot[] = [];
      for (const k of [...t.line, { x: t.w.x, y: t.w.y, floor: t.floor }]) {
        if (pictureOf(k.floor) === own) part.push({ x: k.x, y: k.y });
        else {
          if (part.length > 1) out.push({ line: part, spray: null });
          part = [];
        }
      }
      const { target } = t;
      const spray = t.sprays && target ? { x: target.x, y: target.y } : null;
      if (part.length > 1 || (part.length > 0 && spray)) out.push({ line: part, spray });
      return out;
    });
  }
}
