/**
 * Boat races (row 471): against boats of the game, against friends in the room, and against the clock. They begin in the ring on
 * the water at the race harbour. Only the town on the owner's device runs one; every page gets what it has to show: `RaceSight`.
 * Where the lap runs: see `course.ts`. No screen.
 */
import { HANDS_OFF, inBox, STEP, type Steering, speedOf, turnTo } from "../drive/car";
import { colourOf, DRIVES, type Vehicle } from "../drive/vehicles";
import { hash, unit } from "../map/num";
import { hullsBy } from "./afloat";
import { type Course, courseOf, type Mark, partOf, passes, RING, type Spot } from "./course";
import type { Guest } from "./guest";
import type { Kerb } from "./kerb";
import type { Loose } from "./loose";
import { boxOfKerb } from "./nearby";
import { skipper } from "./riders";
import type { Day } from "./theday";
import type { Town } from "./town";

/** - race: against boats of the game, and against whoever joins. clock: alone, one lap, as fast as they can. */
export const RACES = ["race", "clock"] as const;
export type RaceKind = (typeof RACES)[number];
/** What somebody wants: begin or join one, begin at once without waiting for the rest, or stop. */
export const RACE_ASKS = ["race", "clock", "go", "stop"] as const;
export type RaceAsk = (typeof RACE_ASKS)[number];
/** - asks: somebody waits for friends. counts: three, two, one. on: they race. over: how it ended. */
export type RacePhase = "asks" | "counts" | "on" | "over";
/** What the time of a lap is worth, from nothing to gold. */
export const MEDALS = ["none", "bronze", "silver", "gold"] as const;
export type Medal = (typeof MEDALS)[number];

/** What one page has to show of it. */
export interface RaceSight {
  phase: RacePhase;
  kind: RaceKind;
  /** They are in it themselves. If not, somebody else asks them to join. */
  mine: boolean;
  /** Who began it, by their name on the list of players. */
  by: string;
  /** Seconds until this phase ends, or since the start when they race. */
  time: number;
  /** Which lap they are in, from 1, of how many, and which mark comes next: its number in `Course.marks`. */
  lap: number;
  laps: number;
  next: number;
  /** Which place they have, of how many. */
  place: number;
  of: number;
  /** Seconds that gold, silver and bronze are worth with this boat, and the best time they had with it before. */
  medals: readonly [gold: number, silver: number, bronze: number];
  best: number;
  /** The numbers of the boats they race against. */
  foes: readonly number[];
  /** How it ended for them: their time, what it paid, and what it was worth. */
  end: { place: number; time: number; pay: number; medal: Medal; record: boolean } | null;
}

/** Seconds that somebody waits for friends, that it counts down, and that the end stays on the screen. */
const [ASKS, COUNTS, ENDS] = [15, 3.6, 9] as const;
/** Seconds after the first one who plays is there that the rest has, and that a race lasts at most. */
const [LATE, MOST] = [40, 420] as const;
/** So many boats start together, and at least so many of the game. */
const [GRID, LEAST] = [5, 2] as const;
/** From this top speed on, in metres per second, a race is two laps. And no boat longer than this takes part. */
const [QUICK, LONGEST] = [20, 17] as const;
/** What it pays by place, as a part of what the first day asks for, and what is left of it after every win of that day. */
const [PAYS, AGAIN] = [[0.09, 0.05, 0.025], 0.6] as const;
const FOR_MEDAL = { none: 0, bronze: 0.02, silver: 0.035, gold: 0.06 } as const;
/** Which part of its top speed a boat has over a whole lap, for gold, silver and bronze. */
const PACE = [0.86, 0.77, 0.66] as const;
/** How well the boats of the game sail, as a part of their top speed. The first one is the best. */
const SKILL = [0.93, 0.89, 0.85, 0.81] as const;
/** Metres outside a buoy that they pass it, from how close by they look at the next one, and how far inside they still count. */
const [BESIDE, LOOKS, LENIENT] = [9, 16, 45] as const;
/** Metres beside the middle of the line at which each of them crosses it. */
const LANES = [-12, 11, -20, 18, -28] as const;
/** Seconds that somebody can be out of their boat, and metres from every mark, before they are not in it any more. */
const [GONE, LOST] = [7, 420] as const;
/** Seconds between two looks. */
const TICK = 0.1;
/** Which way a boat of the game looks for free water, in radians from where it wants to go. At a dead end it turns round. */
const FEELERS = [
  ...[0, 0.18, -0.18, 0.4, -0.4, 0.75, -0.75, 1.2, -1.2],
  ...[1.8, -1.8, 2.5, -2.5, Math.PI],
] as const;

const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const cents = (v: number) => Math.round(v * 100) / 100;

interface Racer {
  /** Null: a boat of the game. */
  who: Guest | null;
  car: Loose;
  skill: number;
  /** How many marks it is past, and where it was in the last look. */
  passed: number;
  was: Spot;
  /** Seconds since the start at which it was there. Null: it still sails. */
  done: number | null;
  /** Seconds that nobody of the race has its wheel. */
  away: number;
  out: boolean;
  steers: Steering;
  end: RaceSight["end"];
}

export const mayRace = (v: Vehicle): boolean => v.family === "boat" && v.long <= LONGEST;
export const lapsFor = (v: Vehicle): number => (DRIVES[v.drive].top >= QUICK ? 2 : 1);
type Times = [gold: number, silver: number, bronze: number];
/** Seconds for a lap with this boat that are worth gold, silver and bronze. */
export function timesFor(v: Vehicle, { long }: Course): Times {
  const { top } = DRIVES[v.drive];
  const [gold, silver, bronze] = PACE.map((p) => Math.round((long / (top * p) + 2) * 2) / 2);
  return [gold ?? 0, silver ?? 0, bronze ?? 0];
}

export class Races {
  /** Dollars that this day asks for, or the first one of who roams free: what a race pays follows from it. */
  base = 5000;
  private phase: RacePhase | null = null;
  private kind: RaceKind = "race";
  private by = "";
  /** The clock of the town when this phase began, and when it ends by itself. */
  private since = 0;
  private until = 0;
  private racers: Racer[] = [];
  /** Boats of the game that are done. They sail off, and are gone when nobody sees them any more. */
  private leaving: Racer[] = [];
  private wait = 0;
  private thrown = 0;
  /** How often everybody won today, by their name, and which medals they were paid for. */
  private readonly wins = new Map<string, number>();
  private readonly medals = new Set<string>();
  /** The best lap of everybody with every kind of boat. It goes along into the next day. */
  best = new Map<string, number>();

  constructor(protected readonly town: Town) {}

  /** What a race pays follows from what the day asks for. At night there is none. */
  today({ asks, isOn }: Day) {
    this.base = asks;
    if (!isOn) this.stop();
  }
  inherits({ best }: Races) {
    this.best = best;
  }

  private dice = (): number => unit(hash(this.thrown++, Math.round(this.town.now * 10), 29, 471));
  get course(): Course | null {
    return courseOf(this.town.flow.city);
  }

  /** Whether they lie in the ring with a boat they steer, so one can begin. */
  inRing({ hero }: Guest): Loose | null {
    const { course } = this;
    const { car } = hero;
    if (!course || !car || !mayRace(car.vehicle) || car.damage >= 85) return null;
    return between(car, course.start) < RING ? car : null;
  }
  private of(who: Guest): Racer | undefined {
    return this.racers.find((r) => r.who === who);
  }

  /** They want to begin or join one, or to stop. False: not here, or not now. */
  asks(who: Guest, what: RaceAsk): boolean {
    if (what === "stop") {
      const own = this.of(who);
      if (!own || this.phase === "over") return false;
      own.out = true;
      this.tidies();
      return true;
    }
    if (what === "go") {
      if (this.phase !== "asks" || !this.of(who)) return false;
      this.counts();
      return true;
    }
    const car = this.inRing(who);
    if (!car) return false;
    if (this.phase === "asks") {
      if (this.of(who)) return false;
      this.racers.push(this.racer(who, car));
      if (this.racers.length >= this.town.guests.length) this.counts();
      return true;
    }
    if (this.phase === "counts" || this.phase === "on") return false;
    const { town } = this;
    this.leaves(this.racers);
    this.racers = [this.racer(who, car)];
    [this.kind, this.by] = [what, who.id ?? ""];
    // Against the clock everybody is alone, and alone there is nobody to wait for.
    if (what === "clock" || town.guests.length < 2) this.counts();
    else this.goes("asks", ASKS);
    return true;
  }
  private racer(who: Guest | null, car: Loose, skill = 1): Racer {
    const was = { x: car.x, y: car.y };
    const still = { passed: 0, was, done: null, away: 0, out: false };
    return { who, car, skill, ...still, steers: HANDS_OFF, end: null };
  }
  private goes(phase: RacePhase, seconds: number) {
    const { now } = this.town;
    [this.phase, this.since, this.until] = [phase, now, now + seconds];
  }

  /** Three, two, one: the boats of the game line up behind those who play. */
  private counts() {
    const { course, town, racers } = this;
    const [first] = racers;
    if (!course || !first) return;
    this.goes("counts", COUNTS);
    if (this.kind === "clock") return;
    const { vehicle } = first.car;
    const many = clamp(GRID - racers.length, LEAST, SKILL.length);
    const { dx, dy, start } = course;
    const [row, side] = [vehicle.long + 5, vehicle.wide + 2.6];
    for (let k = 0, made = 0; k < 18 && made < many; k++) {
      const [a, b] = [-RING - 3 - Math.floor(k / 3) * row, ((k % 3) - 1) * side];
      const x = start.x + dx * a - dy * b;
      const y = start.y + dy * a + dx * b;
      if (!this.isFree(x, y, vehicle.long / 2 + 1)) continue;
      const dice = this.dice();
      const car = town.free(vehicle, colourOf(vehicle, dice), dice, x, y, Math.atan2(dy, dx));
      Object.assign(car, { driven: true, aboard: [skipper(dice)], h: first.car.h });
      const skill = (SKILL[made] as number) + (this.dice() - 0.5) * 0.03;
      racers.push(this.racer(null, car, skill));
      made++;
    }
  }
  private isFree(x: number, y: number, r: number): boolean {
    const { town } = this;
    for (let k = 0; k < 8; k++) {
      const way = (k / 8) * Math.PI * 2;
      if (!town.ground.wet(x + Math.cos(way) * r, y + Math.sin(way) * r)) return false;
    }
    if (hullsBy(town.flow, x, y).some((h) => inBox(h, x, y, r))) return false;
    return !town.loose.some((c) => between(c, { x, y }) < c.long / 2 + r);
  }

  // --- While they race ---

  step() {
    this.wait -= STEP;
    if (this.wait > 0) return;
    this.wait += TICK;
    this.sails();
    const { phase, town } = this;
    if (!phase) return;
    const late = town.now >= this.until;
    for (const r of this.racers) this.looksAt(r);
    if (phase === "asks") {
      // Whoever sails away does not want to.
      for (const r of this.racers) if (r.who && !this.inRing(r.who)) r.out = true;
      this.tidies();
      if (late && this.phase === "asks") this.counts();
    } else if (phase === "counts") {
      this.tidies();
      if (late && this.phase === "counts") this.goes("on", MOST);
      for (const r of this.racers) r.was = { x: r.car.x, y: r.car.y };
    } else if (phase === "on") {
      this.races();
    } else if (late) {
      this.leaves(this.racers);
      [this.racers, this.phase] = [[], null];
    }
  }
  /** Who is not in it any more: out of their boat for too long, on fire, or somewhere else altogether. */
  private looksAt(r: Racer) {
    const { town, course } = this;
    if (r.done !== null || r.out) return;
    const { car, who } = r;
    const there = town.loose.includes(car) && car.damage < 100;
    const steers = who ? who.hero.car === car : car.driven && !town.driverOf(car);
    r.away = there && steers ? 0 : r.away + TICK;
    if (!there || r.away > (who ? GONE : 0.5)) r.out = true;
    if (who && !town.guests.includes(who)) r.out = true;
    const far = course?.marks.every((m) => between(m, car) > LOST);
    if (far && this.phase === "on") r.out = true;
  }
  /** Without anybody who plays there is no race. */
  private tidies() {
    const gone = this.racers.filter((r) => r.out);
    if (gone.length === 0) return;
    this.racers = this.racers.filter((r) => !r.out);
    this.leaves(gone);
    if (this.racers.some((r) => r.who)) return;
    this.leaves(this.racers);
    [this.racers, this.phase] = [[], null];
  }

  private races() {
    const { course, town } = this;
    if (!course) return;
    const time = town.now - this.since;
    const all = this.lapsOf() * course.marks.length;
    for (const r of this.racers) {
      // A boat of the game that is there sails on round the lap, out of the way of the rest.
      if (r.out || (r.done !== null && r.who)) continue;
      const { x, y } = r.car;
      const next = course.marks[r.passed % course.marks.length] as Mark;
      // One of the game that was pushed inside a buoy would go back for it, right against everybody else.
      const mark = r.who ? next : { ...next, inside: Math.max(next.inside, LENIENT) };
      if (passes(course, mark, r.was, r.car)) r.passed++;
      r.was = { x, y };
      if (r.passed < all || r.done !== null) continue;
      r.done = time;
      if (r.who) this.arrives(r, r.who);
    }
    this.tidies();
    if (this.phase !== "on") return;
    const own = this.racers.filter((r) => r.who);
    const [first] = own.flatMap((r) => (r.done === null ? [] : [r.done])).sort((a, b) => a - b);
    // Who is there waits for the rest, but not for ever.
    const waits = first !== undefined && time > first + LATE;
    if (own.every((r) => r.done !== null) || waits || town.now >= this.until) {
      this.goes("over", ENDS);
    }
  }
  private lapsOf(): number {
    const [first] = this.racers;
    return this.kind === "clock" || !first ? 1 : lapsFor(first.car.vehicle);
  }
  /** From the first to the last: who is there by their time, and the rest by how far they are. */
  private order(): Racer[] {
    const { course } = this;
    if (!course) return [];
    const { marks } = course;
    const far = (r: Racer) => r.passed + partOf(marks[r.passed % marks.length] as Mark, r.car);
    return [...this.racers].sort((a, b) => {
      if (a.done !== null || b.done !== null) return (a.done ?? 1e9) - (b.done ?? 1e9);
      return far(b) - far(a);
    });
  }
  private round(part: number): number {
    return Math.round((this.base * part) / 10) * 10;
  }
  /** Somebody who plays is there: what it was worth. */
  private arrives(r: Racer, who: Guest) {
    const { town, course } = this;
    if (!course || r.done === null) return;
    const own = who.id ?? "";
    const { vehicle, x, y } = r.car;
    const time = cents(r.done);
    const place = this.order().indexOf(r) + 1;
    let [pay, medal, record] = [0, "none" as Medal, false];
    if (this.kind === "race") {
      const wins = this.wins.get(own) ?? 0;
      const part = PAYS[place - 1] ?? 0;
      pay = this.round(part * AGAIN ** wins);
      // Only a place that pays makes the next one pay less.
      if (part > 0) this.wins.set(own, wins + 1);
    } else {
      const key = `${own}|${vehicle.name}`;
      // One medal for every time that they are faster than.
      medal = MEDALS[timesFor(vehicle, course).filter((t) => time <= t).length] ?? "none";
      const before = this.best.get(key);
      record = before === undefined || time < before;
      if (record) this.best.set(key, time);
      // Every medal pays once a day. With gold at once they get the others too.
      for (const m of MEDALS.slice(1, MEDALS.indexOf(medal) + 1)) {
        if (this.medals.has(`${key}|${m}`)) continue;
        this.medals.add(`${key}|${m}`);
        pay += this.round(FOR_MEDAL[m]);
      }
    }
    if (pay > 0) town.earn(who, pay, x, y);
    r.end = { place, time, pay, medal, record };
  }
  /** The day is over. Every morning has a town of its own, so then everything pays as at first again. */
  stop() {
    if (!this.phase && this.leaving.length === 0) return;
    for (const r of [...this.racers, ...this.leaving]) if (!r.who) this.town.remove(r.car);
    [this.racers, this.leaving, this.phase] = [[], [], null];
  }

  // --- The boats of the game ---

  /** Whether this one is theirs, so nobody else steers it. */
  has(car: Loose): boolean {
    return this.rival(car) !== undefined;
  }
  private rival(car: Loose): Racer | undefined {
    return [...this.racers, ...this.leaving].find((r) => !r.who && r.car === car && !r.out);
  }
  /** What the hands at its wheel do. */
  wishOf(car: Loose): Steering {
    return this.rival(car)?.steers ?? HANDS_OFF;
  }
  /** They are done: off the course, until nobody sees them. */
  private leaves(all: readonly Racer[]) {
    // One that somebody took, or that burns, is a boat as any other from now on.
    this.leaving.push(...all.filter((r) => !r.who && !r.out));
  }
  private sails() {
    const { course, town, phase } = this;
    if (!course) return;
    for (const r of [...this.leaving]) {
      this.looksAt(r);
      const near = town.closest(r.car.x, r.car.y);
      if (!r.out && (near?.far ?? Infinity) > 95) town.remove(r.car);
      else if (!r.out) {
        // Out to sea, away from whoever is closest.
        const way = near ? Math.atan2(r.car.y - near.guest.hero.y, r.car.x - near.guest.hero.x) : 0;
        const goal = { x: r.car.x + Math.cos(way) * 60, y: r.car.y + Math.sin(way) * 60 };
        r.steers = this.steersTo(r.car, goal, DRIVES[r.car.vehicle.drive].top * 0.6);
        continue;
      }
      this.leaving.splice(this.leaving.indexOf(r), 1);
    }
    const lead = Math.max(...this.racers.map((r) => (r.who ? this.farOf(r) : -Infinity)));
    for (const [n, r] of this.racers.entries()) {
      if (r.who) continue;
      if (phase !== "on") {
        const waits = { ...HANDS_OFF, brake: speedOf(r.car) > 1 ? 1 : 0 };
        r.steers = phase === "over" ? this.around(r, n, 0.5) : waits;
        continue;
      }
      // Never far away: a bit slower when they are well ahead of everybody who plays, and a bit faster behind them.
      const ahead = this.farOf(r) - lead;
      const holds = ahead > 0.5 ? 0.92 : ahead < -1 ? 1.06 : 1;
      r.steers = this.around(r, n, r.done === null ? Math.min(1, r.skill * holds) : 0.5);
    }
  }
  private farOf(r: Racer): number {
    const marks = this.course?.marks ?? [];
    const next = marks[r.passed % marks.length];
    return next ? r.passed + partOf(next, r.car) : 0;
  }
  /** Round the next mark, on the outside of it, with one eye on the one after that. Each has a line of its own. */
  private around(r: Racer, n: number, part: number): Steering {
    const { course } = this;
    if (!course) return HANDS_OFF;
    const { marks } = course;
    const at = (k: number): Spot => {
      const m = marks[k % marks.length] as Mark;
      // The line has no buoy to go round. Each crosses it somewhere else, and never in the middle: there somebody can lie.
      const off = m.outside < 100 ? (LANES[n % LANES.length] as number) : BESIDE + (n % 3) * 4;
      return { x: m.x + m.ux * off, y: m.y + m.uy * off };
    };
    const [goal, then] = [at(r.passed), at(r.passed + 1)];
    // On their line until they are right beside it. Whoever turns in too early cuts the buoy.
    const t = clamp(1 - between(r.car, goal) / LOOKS, 0, 1) * 0.4;
    const aim = { x: goal.x + (then.x - goal.x) * t, y: goal.y + (then.y - goal.y) * t };
    return this.steersTo(r.car, aim, DRIVES[r.car.vehicle.drive].top * part);
  }
  /** To a spot, round what lies in the way. `want`: metres per second. */
  private steersTo(car: Loose, goal: Spot, want: number): Steering {
    const { ground, flow, loose, stands } = this.town;
    const v = speedOf(car);
    const to = Math.atan2(goal.y - car.y, goal.x - car.x);
    const ahead = Math.min(12 + v * 0.9, between(car, goal) + 6);
    // Whoever lies still there too. Those that race along keep out of each other's way by themselves.
    const slow = (c: Loose) => c !== car && speedOf(c) < v - 9 && between(c, car) < ahead + 9;
    // And the boats that lie at a pier.
    const lies = (k: Kerb) => !stands.taken.has(k.key) && between(k, car) < ahead + 9;
    const tied = stands.moored.filter(lies).map((k) => boxOfKerb(k, stands.vehicleAt(k)));
    const hulls = [...hullsBy(flow, car.x, car.y), ...loose.filter(slow), ...tied];
    const clear = (way: number) =>
      [0.2, 0.4, 0.6, 0.8, 1].every((part) => {
        const [x, y] = [car.x + Math.cos(way) * ahead * part, car.y + Math.sin(way) * ahead * part];
        return ground.wet(x, y) && !hulls.some((h) => inBox(h, x, y, 3));
      });
    const off = FEELERS.find((f) => clear(to + f)) ?? 0;
    const turn = turnTo(car.dir, to + off);
    // In a sharp turn less gas, or it slides past the buoy.
    const goes = want * (1 - 0.45 * clamp((Math.abs(turn) - 0.35) / 1.2, 0, 1));
    // It only turns when its engine pushes.
    const gas = clamp(0.25 + (goes - v) * 0.4, Math.abs(turn) > 0.3 ? 0.4 : 0, 1);
    return { ...HANDS_OFF, gas, turn: clamp(turn * 2.2, -1, 1) };
  }

  // --- What everybody sees ---

  /** Whether the engine of somebody waits for the start. */
  holds(who: Guest): boolean {
    return this.phase === "counts" && this.of(who) !== undefined;
  }
  /** Null: there is nothing to show to them. */
  sight(who: Guest): RaceSight | null {
    const { phase, course, town, kind, by } = this;
    if (!phase || !course) return null;
    const own = this.of(who);
    if (!own && phase !== "asks") return null;
    const { vehicle } = (own ?? (this.racers[0] as Racer)).car;
    const { marks } = course;
    const laps = this.lapsOf();
    const passed = own?.passed ?? 0;
    const ends = own?.end ?? null;
    const runs = ends?.time ?? town.now - this.since;
    const time = cents(phase === "on" ? runs : Math.max(0, this.until - town.now));
    const lap = Math.min(laps, Math.floor(passed / marks.length) + 1);
    return {
      ...{ phase, kind, mine: own !== undefined, by, time },
      ...{ lap, laps, next: passed % marks.length },
      ...{ place: own ? this.order().indexOf(own) + 1 : 0, of: this.racers.length },
      medals: timesFor(vehicle, course),
      best: this.best.get(`${who.id ?? ""}|${vehicle.name}`) ?? 0,
      foes: this.racers.filter((r) => r !== own).map((r) => r.car.id),
      end: ends,
    };
  }
}
