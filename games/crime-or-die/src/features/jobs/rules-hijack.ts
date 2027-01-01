/**
 * The job "Ship Happens": the "Unsinkable Debt" sails round the islands, because nobody paid the harbour. Get a boat, climb on
 * board, fight or sneak to the bridge, take the wheel, keep rivals off the deck, and stop at the quay of somebody who does pay.
 * Every hard bump costs a container. See docs/crime-or-die/jobs.md. No screen.
 */
import { HANDS_OFF, inBox, type Steering, speedOf } from "../../drive/car";
import { isBoat, vehicleOf } from "../../drive/vehicles";
import { hullsBy } from "../../play/afloat";
import { between, type Spot } from "../../play/between";
import { type Guard, guardAt, type Minds } from "../../play/guards";
import { carOf, type Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import { isAboard, isClear } from "../../play/shipdeck";
import { isDoomed } from "../../play/shipwreck";
import type { Town } from "../../play/town";
import { HELM, HOUSE, LADDER, POSTS, SHIP, STEERS, type Vessel } from "../../play/vessel";
import type { Course } from "../../traffic/rounds";
import { Hold, isFree } from "./rules-cargo";
import { NO_SIGHT, TICK } from "./rules-consts";
import type { JobCrew, JobDef, Running } from "./rules-def";
import { leastOf } from "./rules-stage";
import type { Does, JobSight, JobStep } from "./types";

/** Seconds to force the door of the bridge. */
const FORCES = 8;
/** For so many in the crew: guards in all, and which part of them only comes out of the tower later. */
const GUARDS = [4, 4, 6, 8, 10, 12, 13, 14, 15] as const;
const LATER = 0.4;
/** Seconds with somebody at the wheel until rivals come, and until the next ones. How many boats at most. */
const [FIRST, EVERY, MOST] = [22, 48, 3] as const;
/** Metres from the ship that they come from, and metres per second they are faster than it. */
const [FROM, CLOSES] = [190, 7] as const;
/** Metres before the quay that the ship has to stop, how wide that spot is, and how slow that is. */
const [OFF, WIDE, SLOW] = [118, 46, 1.6] as const;
/** Metres that it sails to that quay at least, and metres per second of a boat and of the ship: which way takes the least time. */
const [NEAR, BOATS, SHIPS] = [800, 16, 8] as const;
/** For the way around corners: metres of one step, and the most spots it looks at for one quay. */
const [CELL, MOST_CELLS] = [70, 2600] as const;
/** The middle of something, and eight ways round it. */
const ROUND_IT = [
  [0, 0],
  ...Array.from({ length: 8 }, (_, k) => {
    return [Math.cos((k / 4) * Math.PI), Math.sin((k / 4) * Math.PI)] as const;
  }),
] as const;
/** Seconds that one container takes there. */
const UNLOADS = 0.5;
/** From this many metres per second a bump costs a container, and seconds before the next one can. */
const [BUMP, AGAIN] = [2.2, 4] as const;
/** Metres round the ship that count as there, and seconds without anybody until that was it. */
const [ROUND, EMPTY] = [170, 45] as const;

interface Raid {
  boat: Loose;
  side: 1 | -1;
  aboard: boolean;
  since: number;
}
/** A guard, and where on the ship that one belongs. */
interface Posted {
  guard: Guard;
  a: number;
  b: number;
}
/** The water before a quay, and the quay itself. */
type Quay = Spot & { land: Spot };
/** One that sails there, and how it becomes a real one when it is not yet. */
type Sailing = Spot & { course: Course | null; ship: () => Vessel | null };

const spotOf = ({ x, y }: Spot): Spot => ({ x, y });
/** How far along a round the spot lies that is closest to there. */
function closest(course: Course, { x, y }: Spot): number {
  let [best, least] = [0, Number.POSITIVE_INFINITY];
  for (let s = 0; s < course.long; s += 60) {
    const [px, py] = course.spot(s);
    const off = Math.hypot(px - x, py - y);
    if (off < least) [best, least] = [s, off];
  }
  return best;
}

export class Hijack implements Running {
  brought = 0;
  lost = 0;
  readonly ship: Vessel;
  /** The water before the quay, and the quay itself. */
  private readonly quay: Quay;
  private readonly door = new Hold(FORCES);
  private readonly posted: Posted[] = [];
  private readonly minds: Minds = { calm: true };
  private later: number;
  private opened = false;
  /** Since when somebody has the wheel for the first time. */
  private taken = Number.POSITIVE_INFINITY;
  private readonly raids: Raid[] = [];
  private bumped = Number.NEGATIVE_INFINITY;
  private boarded = false;
  private empty = 0;
  private unloads = 0;
  private there = false;

  constructor(
    private readonly town: Town,
    private readonly jobs: JobCrew,
    private readonly total: number,
  ) {
    const { ship, quay } = this.picks();
    this.ship = ship;
    this.quay = quay;
    const { length: crew } = jobs.members;
    const many = GUARDS[Math.min(crew, GUARDS.length - 1)] ?? 4;
    this.later = Math.round(many * LATER);
    for (const [a, b, way] of POSTS.slice(0, many - this.later)) this.stand(a, b, way, this.minds);
  }

  // --- Where it all is ---

  /** A container ship that nobody steers, and the quay for it: the two that take the least time together. */
  private picks(): { ship: Vessel; quay: Quay } {
    const { town, jobs } = this;
    const { flow } = town;
    const { ships } = town.systems;
    const least = leastOf(jobs);
    const real = ships.all.filter(({ car }) => ships.has(car as Loose));
    const all: Sailing[] = [
      ...real.map((ship) => {
        const course = ships.courseOf(ship.car as Loose);
        return { ...spotOf(ship.car), course, ship: () => ship };
      }),
      ...flow.rounds.ships(flow.time).map((r) => {
        const ship = () => {
          const car = ships.wake(r);
          return car && ships.of(car);
        };
        return { ...spotOf(r), course: flow.rounds.courseOf(r.id), ship };
      }),
    ].sort((p, q) => least(p) - least(q));
    // They all sail the same round.
    const quays = this.quays(all[0]?.course ?? null);
    let [best, quay, took] = [all[0], null as Quay | null, Number.POSITIVE_INFINITY];
    for (const p of all) {
      const { course } = p;
      if (!course) continue;
      const from = closest(course, p);
      for (const { at, out, s } of quays) {
        const along = Math.abs(from - s) % course.long;
        const far = out + Math.min(along, course.long - along);
        const time = least(p) / BOATS + far / SHIPS;
        if (far > NEAR && time < took) [best, quay, took] = [p, at, time];
      }
    }
    const ship = best?.ship();
    if (!ship) throw new Error("No ship sails here");
    return { ship, quay: quay ?? this.shore(ship, best?.course ?? null) };
  }
  /** Whether the ship fits there: water all round, and no bridge above it. */
  private fits(x: number, y: number, room: number): boolean {
    const { ground, flow } = this.town;
    return ROUND_IT.every(([c, s]) => {
      const [px, py] = [x + c * room, y + s * room];
      return ground.wet(px, py) && !flow.decks.over(px, py);
    });
  }
  /** Straight water between two spots, wide enough for a boat. */
  private open(p: Spot, q: Spot): boolean {
    const far = between(p, q);
    const [c, s] = [(q.x - p.x) / (far || 1), (q.y - p.y) / (far || 1)];
    for (let d = 0; d <= far; d += 18) if (!this.fits(p.x + c * d, p.y + s * d, 9)) return false;
    return true;
  }
  /** Metres over water from a spot to its round, around every corner. Null: a bridge or land is in between. */
  private wayOut(at: Spot, round: ReadonlySet<string>): (Spot & { far: number }) | null {
    const name = (i: number, j: number) => `${i},${j}`;
    const seen = new Set<string>([name(0, 0)]);
    let edge: [number, number][] = [[0, 0]];
    for (let steps = 0; edge.length > 0 && seen.size < MOST_CELLS; steps++) {
      const next: [number, number][] = [];
      for (const [i, j] of edge) {
        const [x, y] = [at.x + i * CELL, at.y + j * CELL];
        if (round.has(name(Math.round(x / CELL), Math.round(y / CELL)))) {
          return { far: steps * CELL, x, y };
        }
        for (const [di, dj] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const key = name(i + di, j + dj);
          if (seen.has(key)) continue;
          seen.add(key);
          if (this.fits(x + di * CELL, y + dj * CELL, 30)) next.push([i + di, j + dj]);
        }
      }
      edge = next;
    }
    return null;
  }
  /** The water before every quay with a crane that a ship can reach: how far that is from its round, and from where on it. */
  private quays(course: Course | null): { at: Quay; out: number; s: number }[] {
    const { town } = this;
    if (!course) return [];
    const round = new Set<string>();
    for (let s = 0; s < course.long; s += CELL / 2) {
      const [x, y] = course.spot(s);
      round.add(`${Math.round(x / CELL)},${Math.round(y / CELL)}`);
    }
    return town.systems.dealers.all.flatMap((p) => {
      if (p.what !== "export") return [];
      const [x, y] = [p.x + p.dx * OFF, p.y + p.dy * OFF];
      if (!this.fits(x, y, WIDE * 0.8)) return [];
      // Another ship can lie at that quay already, but then there has to be room beside it.
      if (hullsBy(town.flow, x, y).some((b) => inBox(b, x, y, 34))) return [];
      const at = { x, y, land: { x: p.x, y: p.y } };
      const out = this.wayOut(at, round);
      return out ? [{ at, out: out.far, s: closest(course, out) }] : [];
    });
  }
  /** No quay at all: then close to a shore on its way. */
  private shore(ship: Vessel, course: Course | null): Quay {
    const now = course ? closest(course, ship.car) : 0;
    for (let ahead = 900; course && ahead < 5000; ahead += 150) {
      const at = this.shoreBy(course, now + ahead);
      if (at) return at;
    }
    const [x, y] = ship.toMap(900, 0);
    return { x, y, land: { x, y } };
  }
  /** Straight from its round to the land, until there is just enough water left for the ship. */
  private shoreBy(course: Course, s: number): Quay | null {
    const [x, y] = course.spot(s);
    const [px, py] = course.spot(s + 20);
    const [dx, dy] = [(px - x) / 20, (py - y) / 20];
    // The land is on the left of its round.
    const at = (far: number) => ({ x: x - dy * far, y: y + dx * far });
    for (let far = 0; far < 1500; far += 30) {
      const spot = at(far);
      if (this.fits(spot.x, spot.y, WIDE)) continue;
      const last = at(far - 30);
      return far > 150 ? { ...last, land: at(far + 40) } : null;
    }
    return null;
  }
  private at(a: number, b: number): Spot {
    const [x, y] = this.ship.toMap(a, b);
    return { x, y };
  }
  private stand(a: number, b: number, way: number, minds: Minds, from: Spot = this.at(a, b)) {
    const { town, jobs, ship } = this;
    const seed = Math.floor(jobs.dice() * 1e6);
    const faces = ship.car.dir + way;
    const more = { low: SHIP.deck, minds, faces, far: 6000 };
    const guard = guardAt(town, from, this.at(a, b), seed, more);
    if (guard) this.posted.push({ guard, a, b });
  }
  /** Those who sat in the tower come out by its door, and take cover behind the first containers. */
  private wakes() {
    const { jobs, later } = this;
    this.later = 0;
    this.minds.calm = false;
    for (let k = 0; k < later; k++) {
      const side = k % 2 === 0 ? 1 : -1;
      const from = this.at(HELM.a, side * (1 + jobs.dice()));
      const post = [HOUSE.a1 + 3.4, side * (6.8 - (k >> 1) * 2.1)] as const;
      this.stand(...post, 0, { calm: false }, from);
    }
  }

  // --- Every look ---

  tick() {
    const { town, jobs, minds, posted, ship } = this;
    if (ship.car.damage >= 100) {
      // It is lost, with all that was still on it. What they brought before counts (row 486).
      this.lost = this.total - this.brought;
      return;
    }
    if (isDoomed(ship.car as Loose) && posted.length > 0) {
      // Nobody is paid for this. They jump like the rest of the crew (feedback 340).
      const all = posted.map((p) => p.guard.w);
      town.systems.ships.crews.abandons(
        ship,
        all.filter((w) => !w.hurt),
      );
      [posted.length, this.later] = [0, 0];
    }
    for (const p of posted) p.guard.post = this.at(p.a, p.b);
    const guards = posted.map((p) => p.guard);
    if (minds.calm && guards.some((g) => guards.some((o) => g.finds(o, this.clear)))) {
      minds.calm = false;
    }
    const busy = new Map<Guest, number>();
    for (const g of guards) g.tick(town, jobs.members, busy, TICK, jobs.dice, this.clear);
    const up = guards.filter((g) => !g.out).length;
    if (this.later > 0 && !minds.calm && up <= Math.max(1, guards.length * 0.4)) this.wakes();
    // Whoever begins at the door with some of them still in there hears them come out.
    if (this.later > 0 && this.door.part > 0.12) this.wakes();
    if (this.door.tick((g) => this.atDoor(g))) this.opened = true;
    if (jobs.members.some((g) => this.isOn(g))) this.boarded = true;
    if (this.opened && this.driver) this.taken = Math.min(this.taken, town.now);
    this.visits();
    this.bumps();
    this.parks();
    const away = jobs.members.every((g) => between(carOf(g.hero) ?? g.hero, ship.car) > ROUND);
    this.empty = this.boarded && away ? this.empty + TICK : 0;
  }
  private readonly clear = (p: Spot, q: Spot): boolean => isClear(this.ship, p, q);
  private get driver(): Guest | null {
    return this.town.driverOf(this.ship.car as Loose);
  }
  private isOn(g: Guest): boolean {
    return isAboard(this.ship, g);
  }
  private atDoor(g: Guest): boolean {
    const door = this.at(HELM.a, HELM.b);
    return isFree(this.town, g) && this.isOn(g) && between(g.hero, door) < STEERS;
  }

  /** How many of them sit in one boat. */
  private get raiders(): number {
    return Math.min(4, 1 + Math.ceil(this.jobs.members.length / 2));
  }
  /** Rivals in fast boats, as long as there is something to take. They use the same ladders. */
  private visits() {
    const { town, raids, ship } = this;
    const { car } = ship;
    const next = this.taken + FIRST + raids.length * EVERY;
    if (town.now > next && raids.length < MOST && !this.there) this.raid();
    for (const r of raids) {
      if (r.aboard) continue;
      const foot = this.at(LADDER.a, r.side * (SHIP.wide / 2 + 2));
      const gone = !town.loose.includes(r.boat) || r.boat.damage >= 70;
      if (gone || town.now - r.since > 90) {
        r.aboard = true;
        continue;
      }
      if (between(r.boat, foot) > 6) continue;
      r.aboard = true;
      const top = this.at(LADDER.a, r.side * (SHIP.wide / 2 - 1.4));
      for (let k = 0; k < this.raiders; k++) {
        const post = k % 2 === 0 ? ([-47, r.side * 9.2] as const) : ([-31, r.side * 9.2] as const);
        this.stand(post[0] + k * 0.7, post[1], 0, { calm: false }, top);
      }
      Object.assign(r.boat, { vx: car.vx, vy: car.vy });
    }
  }
  /** They come from behind, out of the dark, where nobody looks. */
  private raid() {
    const { town, jobs, ship, raids } = this;
    const side = jobs.dice() < 0.5 ? 1 : -1;
    for (const [a, b] of [
      [-FROM, side * 60],
      [-FROM, -side * 60],
      [-60, side * FROM],
      [-60, -side * FROM],
    ] as const) {
      const at = this.at(a, b);
      if (!this.open(at, this.at(LADDER.a, Math.sign(b) * 40))) continue;
      const { dir, vx, vy } = ship.car;
      const boat = town.free(vehicleOf("splashback"), [34, 32, 40], jobs.dice(), at.x, at.y, dir);
      Object.assign(boat, { vx, vy, driven: false, aboard: [], h: -1.1 });
      raids.push({ boat, side: b > 0 ? 1 : -1, aboard: false, since: town.now });
      return;
    }
    // Nowhere to come from: then these do not come.
    this.taken += EVERY;
  }
  /** Straight at the ladder on their side, and as fast as the ship once they are there. */
  private chases(r: Raid): Steering {
    const { car } = this.ship;
    const wide = SHIP.wide / 2 + 2;
    const [a, b] = this.ship.toShip(r.boat.x, r.boat.y);
    // First behind it and beside it, or they would run into its stern.
    const beside = b * r.side > SHIP.wide / 2 + 0.5;
    const goal = beside ? this.at(LADDER.a, r.side * wide) : this.at(LADDER.a - 16, r.side * 19);
    const far = between(r.boat, goal);
    const toward = Math.atan2(goal.y - r.boat.y, goal.x - r.boat.x);
    const want = speedOf(car) + Math.min(CLOSES, far * 0.35);
    const slow = beside && a > LADDER.a + 3;
    if (speedOf(r.boat) > want || slow) return { ...HANDS_OFF, toward, brake: 0.4 };
    return { ...HANDS_OFF, toward, push: 1 };
  }

  /** Whatever it ran into has one of the containers now. */
  private bumps() {
    const { town, ship } = this;
    const hard = town.systems.ships.bumpOf(ship.car as Loose);
    if (!this.opened || hard < BUMP || town.now - this.bumped < AGAIN) return;
    this.bumped = town.now;
    if (this.brought + this.lost < this.total) this.lost++;
    town.flash("glass", ship.car.x, ship.car.y);
  }
  /** It lies before the quay, and it lies still: the cranes take one after the other. */
  private parks() {
    const { town, jobs, ship, quay } = this;
    const { car } = ship;
    if (!this.opened) return;
    if (!this.there) {
      if (between(car, quay) > WIDE || speedOf(car) > SLOW) return;
      this.there = true;
      town.police.reported(quay.land, true);
    }
    this.unloads -= TICK;
    if (this.unloads > 0 || this.brought + this.lost >= this.total) return;
    this.unloads = UNLOADS;
    this.brought++;
    jobs.pays();
  }

  get step(): JobStep {
    return this.opened ? "steer" : "sea";
  }
  get got(): number {
    return this.opened ? Math.max(0, this.total - this.brought - this.lost) : 0;
  }
  get done(): boolean {
    return this.brought + this.lost >= this.total || this.empty > EMPTY;
  }

  // --- What the crew does and sees ---

  does(who: Guest, what: Does, on: boolean) {
    if (what === "work") this.door.set(who, on);
  }
  /** What this one has to do now. */
  private stepOf(who: Guest): JobStep {
    const { ship, opened, quay, driver } = this;
    const { hero } = who;
    if (isDoomed(ship.car as Loose)) return "jump";
    if (!this.isOn(who)) {
      const car = carOf(hero);
      const swims = hero.swims && between(hero, ship.car) < 80;
      if (!car || !isBoat(car)) return swims ? "climb" : "boat";
      return between(car, this.at(LADDER.a, 0)) < 45 ? "climb" : "sea";
    }
    if (!opened) {
      const near = this.posted.some(({ guard: g }) => !g.out && between(g.w, hero) < 40);
      return near ? "deck" : "bridge";
    }
    if (driver === who) return between(ship.car, quay) < 260 ? "park" : "steer";
    return driver ? "watch" : "wheel";
  }
  sight(who: Guest): JobSight {
    const { ship, quay, opened, town, door } = this;
    const { hero } = who;
    const marks: JobSight["marks"] = [];
    const isOn = this.isOn(who);
    if (!isOn) {
      marks.push(["ship", ship.car.x, ship.car.y]);
      const car = carOf(hero);
      if (!(car && isBoat(car)) && !hero.swims) {
        // One close by, and one close to the ship: for who would rather drive there.
        for (const o of [hero, ship.car]) {
          for (const { x, y } of town.boatsNear(o.x, o.y, 1)) marks.push(["goal", x, y]);
        }
      }
    } else {
      const { x, y } = this.at(HELM.a, HELM.b);
      if (!opened || !this.driver) marks.push(["door", x, y]);
    }
    if (opened) marks.push(["drop", quay.x, quay.y]);
    const coming = this.raids.filter((r) => !r.aboard);
    for (const { boat } of coming) marks.push(["foe", boat.x, boat.y]);
    const can: Does = !opened && this.atDoor(who) ? "work" : "none";
    return {
      ...NO_SIGHT,
      marks,
      part: door.part,
      can,
      work: can === "work" ? "force the door" : null,
      step: this.stepOf(who),
      ship: [(ship.car as Loose).id, this.lost + this.brought],
      raids: coming.map(({ boat }) => [boat.id, this.raiders] as const),
    };
  }

  // --- For the town ---

  has(car: Loose): boolean {
    return this.raids.some((r) => r.boat === car && !r.aboard);
  }
  drives(car: Loose): Steering {
    const raid = this.raids.find((r) => r.boat === car && !r.aboard);
    return raid ? this.chases(raid) : HANDS_OFF;
  }
  keeps(car: Loose): boolean {
    return car === this.ship.car || this.has(car);
  }
  /** Nobody has the wheel before the door is open. */
  get locked(): number {
    return this.opened ? 0 : (this.ship.car as Loose).id;
  }
  loses(who: Guest) {
    this.door.set(who, false);
  }
  /** Whoever still stands on that deck jumps overboard. */
  end() {
    for (const { guard } of this.posted) {
      guard.w.duty = false;
      this.town.flow.people.leave(guard.w);
    }
    this.posted.length = 0;
  }
}

export const SHIP_HAPPENS = {
  id: "ship-happens" as const,
  card: {
    ...{ name: "Ship Happens", size: "big", things: "containers", to: "to the quay" },
    about:
      "The “Unsinkable Debt” sails round the islands, because nobody paid the harbour. Take it over, and park it where somebody pays.",
    ...{ minutes: [9, 13], lasts: 1200 },
    loud: "Guards on deck, and rivals in fast boats",
    pays: 0.95,
    loot: (crew) => 6 + crew,
    says: {
      boat: "Steal a boat at the pier",
      sea: "Sail to the ship on your map",
      climb: "Climb up the ladder at its stern",
      deck: "Get past the guards, to the tower",
      bridge: "Force the door of the tower",
      wheel: "Take the wheel, on the yellow mat",
      steer: "Steer it to the quay. Hit nothing",
      watch: "Keep the rivals off the deck",
      park: "Slow down. Stop in the circle",
      jump: "It burns and will explode. Jump off!",
    },
  },
  aside: { watch: "steer", jump: "steer" },
  giver: {
    ...{ name: "Ann Kerr", at: "gate", where: "by a warehouse" },
    says: "There is a ship, and nobody to pay for it. Can you park?",
    ...{ top: [48, 58, 96], head: "hood", item: "cup" },
  },
  start: (town, jobs, total) => new Hijack(town, jobs, total),
} satisfies JobDef;
