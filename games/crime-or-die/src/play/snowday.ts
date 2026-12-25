/**
 * The job "Snow Day": somebody keeps sacks of "washing powder" in a warehouse without a washing machine. Fetch the van of a
 * bakery, get in past the guards, open the big door from inside, drive in and load. Friends of the owner come to have a look.
 * The more you take, the more it pays, but with more than enough the van does not shut any more. It goes to a launderette. See
 * docs/crime-or-die/jobs.md. No screen.
 */
import { HANDS_OFF, type Steering } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { roomOf } from "../shops/floors";
import { doorOf, type Rect } from "../shops/layout";
import { frontKey, stuffKey } from "../shops/pieces";
import { inUnit, onMapOf, type Unit, unitsOf } from "../shops/units";
import { beforeGate, type Depot, warehousesOf } from "../shops/warehouse";
import { between, Cargo, type Haul, Hold, isFree, type Spot } from "./cargo";
import { type Guard, goHome, guardAt, type Minds } from "./guards";
import { type Does, type JobSight, type JobStep, type Jobs, type Running, TICK } from "./jobs";
import { Rivals } from "./rivals";
import type { Guest, Loose, Town } from "./town";

/** Metres to the hall from the crew at least, and how many of the closest ones it can be. */
const [FAR_HALL, CHOICE] = [280, 5] as const;
/** Metres from somebody in the crew that the van waits, at least and at most. */
const [CLOSE_VAN, FAR_VAN] = [90, 330] as const;
/** Metres from the hall to the launderette at least, and how far it looks for one. */
const [FAR_WASH, LOOKS] = [260, [600, 1200, 2400]] as const;
/** Metres round the launderette that count as there. */
const WASH = 7;
/** Seconds to open the big door, and metres from its chain. */
const [OPENS, AT_CHAIN] = [8, 1.6] as const;
/** So many sacks in a pile, and metres in which somebody can take one. */
const [PILE, PICKS] = [5, 2] as const;
/** For so many in the crew: guards in all, and how many of them only come once the first are down. */
const GUARDS = [4, 4, 6, 8, 10, 12, 13, 14, 15] as const;
const LATER = 0.4;
/** Seconds after the door until the first car with friends comes, and from one to the next. */
const [FIRST, EVERY] = [26, 40] as const;
/** Metres round the hall in which somebody counts as there, and seconds without anybody until that was it. */
const [ROUND, EMPTY] = [70, 25] as const;

interface Pile extends Spot {
  n: number;
}

export class SnowDay implements Running, Haul {
  readonly drop: Haul["drop"];
  readonly hall: Unit;
  private readonly depot: Depot;
  private readonly cargo: Cargo;
  private readonly chain = new Hold(OPENS);
  private readonly piles: Pile[] = [];
  private readonly racks: Rect[];
  private van: Loose;
  private again = true;
  private fetched = false;
  private readonly guards: Guard[] = [];
  private readonly minds: Minds = { calm: true };
  private later: number;
  private raids: Rivals[] = [];
  private opened = Number.POSITIVE_INFINITY;
  private empty = 0;

  constructor(
    private readonly town: Town,
    private readonly jobs: Jobs,
    private readonly total: number,
    private readonly enough: number,
  ) {
    this.hall = this.picks();
    const { stands } = town;
    this.depot = roomOf(this.hall).halls?.depot as Depot;
    this.racks = stands.roomIn(this.hall).room.things.filter((t) => t.thing === "rack");
    this.cargo = new Cargo(town, jobs, this);
    // From now on it is a part of the street, so everybody sees the same guards in there. Its big door is still shut.
    stands.take(frontKey(this.hall), this.hall.x, this.hall.y);
    this.fills();
    this.van = this.parks();
    this.drop = this.washes();
    const { length: crew } = jobs.members;
    const many = GUARDS[Math.min(crew, GUARDS.length - 1)] ?? 4;
    this.later = Math.round(many * LATER);
    this.stand(many - this.later);
  }

  // --- Where it all is ---

  private at = (a: number, b: number): Spot => {
    const [x, y] = onMapOf(this.hall, a, b);
    return { x, y };
  };
  private get least() {
    const crew = this.jobs.members.map((g) => g.hero);
    return (s: Spot) => Math.min(...crew.map((h) => between(h, s)));
  }
  /** One of the closest halls that nobody broke into yet. */
  private picks(): Unit {
    const { town, least } = this;
    const all = warehousesOf(town.flow.city).map((u) => {
      const [x, y] = beforeGate(u, 5);
      return { u, far: least({ x, y }) };
    });
    all.sort((p, q) => p.far - q.far);
    const shut = all.filter(({ u }) => !town.stands.isOpen(u));
    const good = shut.filter(({ far }) => far > FAR_HALL).slice(0, CHOICE);
    const list = good.length > 0 ? good : shut.length > 0 ? shut : all;
    const one = list[Math.floor(this.jobs.dice() * list.length)] ?? list[0];
    if (!one) throw new Error("No warehouse in this city");
    return one.u;
  }
  /** What is enough lies close to the van, and the rest is a walk. */
  private fills() {
    const { depot, hall, total, enough } = this;
    const { bay, office, lane } = depot;
    const mid = (bay.a0 + bay.a1) / 2;
    const near = [0, 3.4, 6.8].flatMap((b) => [
      [mid - 2.7, bay.b1 + 2 + b] as const,
      [mid + 2.7, bay.b1 + 2 + b] as const,
    ]);
    const other = office.a0 > mid ? 2.6 : hall.wide - 2.6;
    const far = [
      [(office.a0 + office.a1) / 2 + (office.a0 > mid ? 1.6 : -1.6), office.b0 + 2.4],
      [other, hall.deep - 4],
      [other, hall.deep / 2],
      [office.a0 > mid ? lane.a0 - 7 : lane.a1 + 7, hall.deep - 4],
    ] as const;
    const lay = (spots: readonly (readonly [number, number])[], many: number) => {
      const count = Math.min(spots.length, Math.ceil(many / PILE));
      for (let k = 0; k < count; k++) {
        const n = Math.floor(many / count) + (k < many % count ? 1 : 0);
        const [a, b] = spots[k] as readonly [number, number];
        this.piles.push({ ...this.at(a, b), n });
      }
    };
    lay(near, enough);
    lay(far, total - enough);
  }
  /** The van of a bakery, on the place of a parked car. */
  private parks(): Loose {
    const { town, jobs, least } = this;
    const { stands } = town;
    const [me] = jobs.members;
    const vehicle = vehicleOf("breadbox");
    const make = (x: number, y: number, dir: number) => {
      const car = town.free(vehicle, [232, 112, 156], jobs.dice(), x, y, dir);
      return Object.assign(car, { driven: false, aboard: [] });
    };
    const { x = 0, y = 0 } = me?.hero ?? {};
    for (let k = 0; k < 40; k++) {
      const [way, far] = [jobs.dice() * Math.PI * 2, CLOSE_VAN + jobs.dice() * 180];
      const from = { x: x + Math.cos(way) * far, y: y + Math.sin(way) * far };
      const spot = stands
        .kerbsNear(from.x, from.y)
        .find(
          (o) =>
            o.what === "car" &&
            Math.abs(o.h) < 0.3 &&
            !stands.taken.has(o.key) &&
            least(o) > CLOSE_VAN * 0.7 &&
            least(o) < FAR_VAN,
        );
      if (!spot) continue;
      stands.clearWay(spot, 4, 4);
      return make(spot.x, spot.y, Math.atan2(spot.dy, spot.dx));
    }
    const at = this.at((this.depot.gate.a0 + this.depot.gate.a1) / 2, -12);
    return make(at.x, at.y, Math.atan2(this.hall.uy, this.hall.ux));
  }
  /** The closest launderette that is a bit of a drive away. When there is none, a chop shop takes it. */
  private washes(): Haul["drop"] {
    const { town } = this;
    const { finder, city } = town.flow;
    const { x, y } = this.hall;
    for (const reach of LOOKS) {
      let [best, least] = [null as Spot | null, Number.POSITIVE_INFINITY];
      for (const h of finder.housesIn(x - reach, y - reach, x + reach, y + reach)) {
        for (const u of unitsOf(city, h)) {
          if (u.kind.id !== "laundry" || u.face !== "front") continue;
          const [px, py] = onMapOf(u, doorOf(u.kind, u.wide, u.seed).door, -4.5);
          const far = between({ x: px, y: py }, this.hall);
          if (far > FAR_WASH && far < least) [best, least] = [{ x: px, y: py }, far];
        }
      }
      if (best) return { ...best, wide: WASH };
    }
    const [pad] = town.dealers.all
      .filter((p) => p.what === "chop")
      .sort((a, b) => between(a, this.hall) - between(b, this.hall));
    return pad ? { x: pad.x, y: pad.y, wide: WASH } : null;
  }
  /** Two outside, and the others in there, between the racks. Nobody knows of anything yet. */
  private stand(many: number) {
    const { town, jobs, depot, hall, minds, guards } = this;
    const { gate, lane } = depot;
    const out = Math.atan2(-hall.ux, hall.uy);
    const mid = (gate.a0 + gate.a1) / 2;
    const spots: [a: number, b: number, way: number][] = [
      [gate.a0 - 4.6, -1.4, out],
      [gate.a1 + 1.6, -1.6, out],
      [lane.a0 - 0.9, 7.6, 0],
      [lane.a1 + 0.9, 12.9, Math.PI],
      [mid, lane.b1 - 1, out],
      [lane.a0 - 0.9, 18.2, 0],
      [lane.a1 + 0.9, 18.2, Math.PI],
      [lane.a1 + 0.9, 7.6, Math.PI],
      [mid - 5, hall.deep - 3, out],
    ];
    const along = Math.atan2(hall.uy, hall.ux);
    for (const [a, b, way] of spots.slice(0, many)) {
      const spot = this.at(a, b);
      const faces = b < 0 || way === out ? out : along + way;
      const guard = guardAt(town, spot, spot, Math.floor(jobs.dice() * 1e6), { minds, faces });
      if (guard) guards.push(guard);
    }
  }
  /** Those who sat in the office come out, once the first ones are down. */
  private wakes() {
    const { town, jobs, depot, hall, guards, later } = this;
    const { office, lane } = depot;
    this.later = 0;
    const right = office.a0 > lane.a0;
    const door = this.at(right ? office.a0 + 1.2 : office.a1 - 1.2, office.b0 - 0.8);
    for (let k = 0; k < later; k++) {
      // One behind a rack, one in the lane, and so on.
      const post =
        k % 2 === 0
          ? this.at(right ? lane.a1 + 0.9 : lane.a0 - 0.9, 23.5 - (k % 4) * 5.3)
          : this.at((lane.a0 + lane.a1) / 2, hall.deep - 9);
      const minds = { calm: false };
      const seed = Math.floor(jobs.dice() * 1e6);
      const from = { x: door.x + jobs.dice() * 0.8, y: door.y + jobs.dice() * 0.8 };
      const guard = guardAt(town, from, post, seed, { minds });
      if (guard) guards.push(guard);
    }
  }

  get step(): JobStep {
    const { cargo, jobs } = this;
    const here = jobs.members.some((g) => between(g.hero, this.front) < ROUND);
    if (this.opened === Number.POSITIVE_INFINITY) {
      if (here) return "gate";
      return this.fetched ? "drive" : "fetch";
    }
    const away = [...cargo.loads.keys()].some((c) => between(c, this.front) > 45);
    const left = this.left > 0 && !away;
    return left || !cargo.moves ? "load" : "bring";
  }
  /** Before its big door. */
  private get front(): Spot {
    const [x, y] = beforeGate(this.hall, 0);
    return { x, y };
  }
  private get left(): number {
    return this.piles.reduce((n, p) => n + p.n, 0);
  }
  get brought(): number {
    return this.cargo.brought;
  }
  get lost(): number {
    return this.cargo.lost;
  }
  get done(): boolean {
    return this.brought + this.lost >= this.total || this.empty > EMPTY;
  }

  // --- Every look ---

  tick() {
    const { town, jobs, minds, guards, van } = this;
    if (!town.loose.includes(van) || van.damage >= 100) this.replaces();
    else if (jobs.members.some((g) => g.hero.car === van)) this.fetched = true;
    // Whoever is calm sees one of them lie there.
    if (minds.calm && guards.some((g) => guards.some((o) => g.finds(o, this.clear)))) {
      minds.calm = false;
    }
    const busy = new Map<Guest, number>();
    const all = [...guards, ...this.raids.flatMap((r) => r.guards)];
    for (const g of all) g.tick(town, jobs.members, busy, TICK, jobs.dice, this.clear);
    const up = guards.filter((g) => !g.out).length;
    if (this.later > 0 && !minds.calm && up <= Math.max(1, guards.length * 0.4)) this.wakes();
    if (this.chain.tick((g) => this.atChain(g))) this.opens();
    this.visits();
    this.cargo.tick();
    this.leaves();
  }
  /** What stands between two of them: the walls, and the racks that are still there. */
  private clear = (p: Spot, q: Spot): boolean => {
    const { town, hall, racks } = this;
    if (!town.police.clear(p, q)) return false;
    const [from, to] = [inUnit(hall, p.x, p.y), inUnit(hall, q.x, q.y)];
    const { taken } = town.stands;
    return !racks.some((r) => crosses(r, from, to) && !taken.has(stuffKey(hall, hall, r)));
  };
  /** The van is a wreck. Before anything is in it there is another one, once. */
  private replaces() {
    if (!this.again || this.opened < Number.POSITIVE_INFINITY) return;
    [this.again, this.fetched] = [false, false];
    this.van = this.parks();
  }
  /** Up it goes, and everybody in the street hears it. */
  private opens() {
    const { town, hall, minds } = this;
    town.liftGate(null, hall);
    this.opened = town.now;
    minds.calm = false;
    town.police.reported(this.front, true);
  }
  /** Friends of whoever this belongs to, as long as there is something to protect. */
  private visits() {
    const { town, jobs, raids } = this;
    for (const r of raids) r.tick(TICK);
    const next = this.opened + FIRST + raids.length * EVERY;
    const most = 2 + Math.floor(jobs.members.length / 3);
    if (town.now < next || raids.length >= most || this.left === 0) return;
    if (!jobs.members.some((g) => between(g.hero, this.front) < ROUND)) return;
    const mid = (this.depot.gate.a0 + this.depot.gate.a1) / 2;
    const many = Math.min(4, 1 + Math.ceil(jobs.members.length / 2));
    const posts = [this.at(mid - 1.4, 0.6), this.at(mid + 1.4, 0.6), this.at(mid, -2.5)];
    raids.push(new Rivals(town, many, this.at(mid, -8), posts, jobs.dice));
  }
  /** Nobody is there any more, and nothing is on its way: that was it. */
  private leaves() {
    const { cargo, jobs } = this;
    const { length: lying } = cargo.ground;
    const idle = cargo.brought > 0 && !cargo.moves && lying === 0;
    const away = jobs.members.every((g) => between(g.hero, this.front) > ROUND);
    this.empty = idle && away ? this.empty + TICK : 0;
  }

  // --- What the crew does ---

  private atChain(g: Guest): boolean {
    const { chain } = this.depot;
    return isFree(this.town, g) && between(g.hero, this.at(chain.a, chain.b)) < AT_CHAIN;
  }
  private pileBy({ hero }: Guest): Pile | null {
    return this.piles.find((p) => p.n > 0 && between(p, hero) < PICKS) ?? null;
  }
  source(who: Guest, take: boolean): boolean {
    const pile = this.pileBy(who);
    if (pile && take) pile.n--;
    return pile !== null;
  }
  isShut(car: Loose): boolean {
    return this.has(car);
  }
  /** Whoever wants more than enough drives with the doors open. */
  leaks(_car: Loose, n: number): boolean {
    return n > this.enough;
  }
  does(who: Guest, what: Does, on: boolean) {
    if (what === "work") this.chain.set(who, on);
    else this.cargo.does(who, what);
  }

  // --- For the pages, and for the town ---

  sight(who: Guest): JobSight {
    const { van, drop, cargo, piles, chain } = this;
    const marks: JobSight["marks"] = [];
    const isShut = this.opened === Number.POSITIVE_INFINITY;
    const { x, y } = this.front;
    if (!this.fetched) marks.push(["goal", van.x, van.y]);
    if (this.left > 0) marks.push(["place", x, y]);
    if (drop && (cargo.moves || cargo.brought > 0)) marks.push(["drop", drop.x, drop.y]);
    marks.push(...cargo.marks());
    const own = cargo.can(who);
    const can = own === "none" && isShut && this.atChain(who) ? "work" : own;
    const hook = this.at(this.depot.chain.a, this.depot.chain.b);
    if (isShut && between(who.hero, this.front) < ROUND) marks.push(["door", hook.x, hook.y]);
    const near = between(who.hero, this.front) < ROUND;
    return {
      ...cargo.sight(who),
      marks: marks.slice(0, 12),
      piles: near ? piles.flatMap((p) => (p.n > 0 ? [[p.x, p.y, p.n] as const] : [])) : [],
      ...{ looks: "powder", part: chain.part, can },
      work: can === "work" ? "open the big door" : null,
    };
  }
  has(car: Loose): boolean {
    return this.raids.some((r) => r.car === car);
  }
  keeps(car: Loose): boolean {
    return car === this.van || this.has(car) || this.cargo.in(car) > 0;
  }
  readonly locked = 0;
  drives(car: Loose): Steering {
    return this.raids.find((r) => r.car === car)?.wish ?? HANDS_OFF;
  }
  loses(who: Guest) {
    this.chain.set(who, false);
    this.cargo.drops(who);
  }
  end() {
    goHome([...this.guards, ...this.raids.flatMap((r) => r.guards)]);
    this.raids = [];
  }
}

/** Whether a straight way goes through a rectangle. */
function crosses(r: Rect, p: { a: number; b: number }, q: { a: number; b: number }): boolean {
  let [from, to] = [0, 1];
  for (const [at, way, lo, hi] of [
    [p.a, q.a - p.a, r.a0, r.a1],
    [p.b, q.b - p.b, r.b0, r.b1],
  ] as const) {
    if (Math.abs(way) < 1e-6) {
      if (at < lo || at > hi) return false;
      continue;
    }
    const [one, two] = [(lo - at) / way, (hi - at) / way];
    from = Math.max(from, Math.min(one, two));
    to = Math.min(to, Math.max(one, two));
  }
  return from <= to;
}
