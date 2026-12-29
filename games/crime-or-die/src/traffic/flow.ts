/**
 * Everything that drives on the streets near the camera: cars that go where they like, and the trams
 * and buses of the timetable. All of them look ahead on their own way, keep their distance, stop for
 * red and ask before they go over a junction. Far away nothing is worked out: there the trams and buses
 * are where the timetable says.
 *
 * What drives where follows from the map. Every lane has fixed places, and the seed says which car
 * belongs to each. So the same map starts with the same cars, wherever you look first.
 *
 * It knows nothing about drawing, so the game can run it as it is.
 */
import {
  colourOf,
  type Rgb,
  TRAILERS,
  type TrailerName,
  trafficIn,
  trailerOf,
  type Vehicle,
  vehicleOf,
} from "../drive/vehicles";
import {
  type City,
  DIRT_ROAD,
  type Finder,
  finderOf,
  finish,
  hash,
  Rng,
  ROAD,
  unit,
  type ZoneName,
} from "../map/index";
import { Carts } from "../shops/carts";
import { type Blaze, Brigade } from "./brigade";
import { Crowd } from "./crowd";
import { Decks } from "./decks";
import { Ferries } from "./ferries";
import { Freight } from "./freight";
import { Hollows } from "./hollows";
import { type Crossing, Junctions, type Light, lightOf, type Mover } from "./junctions";
import { type Dot, Line } from "./line";
import { Overpasses } from "./overpasses";
import { People, type Walker } from "./people";
import { Rescue, type Route } from "./rescue";
import { type Junction, type Lane, Roads, type Stretch, type Turn } from "./roads";
import { Rounds } from "./rounds";
import { Works } from "./works";

export interface Area {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
/** Whether a spot lies in one of these, or so many metres beside it. */
export const within = (list: readonly Area[], x: number, y: number, more = 0): boolean =>
  list.some((a) => x > a.x0 - more && x < a.x1 + more && y > a.y0 - more && y < a.y1 + more);
/** The same areas, so many metres bigger on every side. */
export const wider = (list: readonly Area[], more: number): Area[] =>
  list.map(({ x0, y0, x1, y1 }) => ({
    x0: x0 - more,
    y0: y0 - more,
    x1: x1 + more,
    y1: y1 + more,
  }));
/** What a search gives for all of them together, everything once. */
export function together<T>(list: readonly Area[], find: (a: Area) => Iterable<T>): T[] {
  const [first] = list;
  if (first && list.length === 1) return [...find(first)];
  return [...new Set(list.flatMap((a) => [...find(a)]))];
}

interface Phase {
  time: number;
  leg: number;
  from: number;
  to: number;
}
/** A line of trams or buses with its timetable. */
export interface Service {
  /** Its own number, for `riding`. */
  id: number;
  kind: "tram" | "bus";
  colour?: Rgb;
  /** The whole thing, all cars together. */
  long: number;
  wide: number;
  count: number;
  /** Seconds until one is back where it was. */
  round: number;
  legs: { long: number; ring: boolean; spot: (s: number) => readonly number[] }[];
  /** It stands still when `from` and `to` are the same. In order of time. */
  phases: Phase[];
  /** How far one is in its round, in seconds. */
  timeOf: (number: number, now: number) => number;
  /** Where the timetable wants it. */
  place: (number: number, now: number) => { leg: number; at: number } | null;
}

/** Metres per second by class of road: nothing, highway, boulevard, avenue, street, and a dirt road. */
export const SPEED = [0, 21, 14, 12.5, 9, 8];
/** How many cars there are, compared with a street. */
const BUSY = [0, 2.6, 2.4, 2, 1, 0.5];
/** The longest that may drive there on its own. */
const LONGEST = [0, 17, 17, 17, 10, 10];
const PACE: Record<"car" | "heavy" | "bus" | "tram", { top: number; gain: number; brake: number }> =
  {
    car: { top: 0, gain: 2.4, brake: 2.8 },
    heavy: { top: 0, gain: 1.1, brake: 1.9 },
    bus: { top: 11, gain: 1.1, brake: 1.4 },
    tram: { top: 12.5, gain: 1.1, brake: 1.3 },
  };

/** Seconds per step. What you see lies in between two steps. */
export const TICK = 0.1;
/** Metres round the screen where everything still drives. */
const ROUND = 90;
/** Metres outside of the picture where a tram that comes in can still be seen: half its length. */
const EDGE = 16;
/** More than this many seconds at once: everything starts again. */
const GAP = 1.6;
const MOST_CARS = 900;
/** Metres from one place in a lane to the next. Together 60 on a kilometre of street. */
const PLACE = 33;
/** Metres outside the area where junctions are worked out ahead, and seconds a car that left is remembered. */
const [AHEAD, REMEMBER] = [130, 60];
/** Seconds the place of a car that was taken or wrecked stays empty. */
const EMPTY = 150;

interface Piece {
  line: Line;
  /** Where on the way it starts, and how far along the line that is. */
  start: number;
  skip: number;
  lane?: Lane;
}

/** One car, tram or bus. */
export class Body implements Mover {
  s = 0;
  /** Where it was one step ago. */
  was = 0;
  v = 0;
  /** How fast it wants to go. */
  top = 10;
  /** The junctions it comes to, the first one first. */
  crossings: Crossing[] = [];
  /** Its middle and where it looks. */
  x = 0;
  y = 0;
  dx = 1;
  dy = 0;
  /** Metres above the street. */
  h = 0;
  /** Who it waits for, and for how many seconds it stands still. */
  behind: Body | Walker | null = null;
  gap = Infinity;
  still = 0;
  braking = false;
  /** It may squeeze past this one, because they wait for each other. */
  past: Body | Walker | null = null;
  pieces: Piece[] = [];
  /** For trams and buses. */
  service: Service | undefined;
  number = 0;
  phase = 0;
  leg = -1;
  stood = 0;
  changing = 0;
  /** How many junctions it chose a way at: the dice of the next one follow from it. */
  turns = 0;
  /** For an ambulance on its way: where it has to be. It keeps to its way and drives through red. */
  stop: number | null = null;
  /** For a lorry in a yard: where it stands still, without a siren. */
  halt: number | null = null;
  /** For cars: what it is. */
  vehicle: Vehicle | undefined;
  colour: Rgb = [200, 200, 200];
  trailer: TrailerName | null = null;
  /** For something that is only in the crowd: the loose car it stands for. See `Town.tell`. */
  loose: object | null = null;
  /** And whoever drives that leans on the horn, so whoever is before it steps aside. */
  horns = false;
  constructor(
    /** For a car the number of its place, so it is the same car on every device. */
    readonly id: number,
    readonly kind: "car" | "heavy" | "tram" | "bus",
    readonly long: number,
    readonly wide: number,
    /** 0 to 1, for its small differences. */
    readonly dice: number,
  ) {}
  get car(): boolean {
    return this.service === undefined;
  }
  locate(s: number, out: Dot): Dot {
    const { pieces } = this;
    let i = pieces.length - 1;
    while (i > 0 && (pieces[i] as Piece).start > s) i--;
    const p = pieces[i] as Piece;
    return p.line.locate(s - p.start + p.skip, out);
  }
  /** Metres above the street at a spot on its way. */
  highAt(s: number): number {
    const { pieces } = this;
    let i = pieces.length - 1;
    while (i > 0 && (pieces[i] as Piece).start > s) i--;
    const p = pieces[i] as Piece;
    return p.line.highAt(s - p.start + p.skip);
  }
  get end(): number {
    const p = this.pieces[this.pieces.length - 1] as Piece;
    return p.start + p.line.long - p.skip;
  }
}

/** One leg of a tram or bus line, with the junctions it comes over. */
interface Way {
  line: Line;
  crossings: Crossing[];
}

/** Below zero, so it is never the number of a car. */
const busId = (service: number, number: number) => -(service * 1000 + number + 1);

/** What stands or drives in the way of one body. */
interface Ahead {
  gap: number;
  who: Body | Walker | null;
}

/** Something that is not in here but stands in the way, such as the car of a player. */
export interface Obstacle {
  x: number;
  y: number;
  r: number;
  who: Body;
  /** Metres above the street. */
  h?: number;
}

export class Flow {
  readonly roads: Roads;
  readonly finder: Finder;
  readonly junctions = new Junctions();
  readonly crowd = new Crowd<Body | Walker>();
  readonly people: People;
  readonly rescue: Rescue;
  readonly brigade: Brigade;
  /** What burns now. Whoever plays sets it. */
  blazes: readonly Blaze[] = [];
  bodies: Body[] = [];
  /** The time of the last step, in seconds. */
  now = Number.NaN;
  /** The moment somebody looks at: a bit after that step. */
  time = 0;
  /** Tractors at work and boats. */
  readonly rounds: Rounds;
  /** The ferries, on their timetable. */
  readonly ferries: Ferries;
  readonly carts: Carts;
  /** Where roads go over water. */
  readonly decks: Decks;
  /** Highways on legs. */
  readonly highways: Overpasses;
  /** Storm drains and quarries: ground below the street. */
  readonly hollows: Hollows;
  /** Cranes, diggers, yard tractors and who works there. */
  readonly works: Works;
  /** Lorries that turn in at the gates of the harbour. */
  readonly freight: Freight;
  /** Cars per kilometre of street, people per kilometre of pavement, and the hour of the day. */
  cars = 25;
  walkers = 0;
  hour = 12;
  others: Obstacle[] = [];
  /** Where everything drives: round everybody who plays. */
  area: readonly Area[] = [];
  /** What they see: nobody appears or goes in there. */
  view: readonly Area[] = [];
  private near: Stretch[] = [];
  private known = new Set<number>();
  private wanted = 0;
  private readonly rng: Rng;
  private readonly seed: number;
  private readonly live = new Map<string, Body>();
  /** The places whose car drives around, and those that stay empty for a while. */
  private readonly out = new Set<number>();
  private readonly gone = new Map<number, number>();
  private readonly memory = new Map<number, { b: Body; until: number }>();
  /**
   * Says that this picture had enough work. Then the cars of roads that just came near, and the trams and
   * buses there, come a moment later. Who draws sets it. Without it everything comes at once: the town of a
   * room runs in a worker, with no picture to hold up.
   */
  enough: () => boolean = () => false;
  /** Roads that came near and have no cars yet, with the part of the area that took part already. */
  private due = new Map<Stretch, readonly Area[] | null>();
  /** What is worked out bit by bit before somebody needs it. */
  private soon: Stretch[] = [];
  private chores: Generator<void> | null = null;
  /** Trams and buses whose way over the junctions is not worked out yet. */
  protected readonly lines: [Service, number][];
  private readonly zones = new Map<number, ZoneName | "highway">();
  private readonly ways = new Map<string, Way>();
  private readonly spot: Dot = { x: 0, y: 0 };
  private ticks = 0;

  constructor(
    readonly city: City,
    private readonly services: Service[] = [],
  ) {
    this.roads = new Roads(city);
    this.finder = finderOf(city);
    this.seed = hash(city.thingSeed, 90, 1, 1);
    this.rng = new Rng(this.seed, 91);
    this.people = new People(this);
    this.rescue = new Rescue(this);
    this.brigade = new Brigade(this);
    this.decks = new Decks(city);
    this.highways = new Overpasses(city);
    this.hollows = new Hollows(city);
    this.works = new Works(city, this.finder, this.hollows);
    this.freight = new Freight(this);
    this.rounds = new Rounds(city, this.finder, this.decks);
    this.ferries = new Ferries(city);
    this.carts = new Carts(city, this.finder);
    this.lines = services.flatMap((s) => s.legs.map((_, leg): [Service, number] => [s, leg]));
  }

  /** Forgets everybody. They come back by the seed. */
  restart() {
    this.now = Number.NaN;
  }

  private reset(now: number) {
    this.now = now;
    this.bodies = [];
    this.live.clear();
    this.out.clear();
    this.junctions.clear();
    this.people.clear();
    this.rescue.clear();
    this.brigade.clear();
    this.freight.clear();
    this.crowd.clear();
    this.known.clear();
    this.due.clear();
    this.near = [];
    this.memory.clear();
    this.area = [];
  }

  /** Brings everything to this moment, for what lies in and round `view`: one for everybody who plays. */
  advance(now: number, view: Area | readonly Area[]) {
    this.time = now;
    if (!(now - this.now < GAP && now >= this.now - TICK)) this.reset(now);
    this.view = "x0" in view ? [view] : view;
    this.look();
    this.bringCars();
    this.people.bring();
    this.prepare();
    while (this.now + TICK <= now) this.step();
  }

  /**
   * Does one bit of what somebody needs later: the ways of trams and buses, the rounds of boats and tractors,
   * and the work in the yards. What comes out is the same whenever it happens. False when nothing is left.
   */
  ahead(): boolean {
    this.chores ??= this.work();
    return this.chores.next().done !== true;
  }
  private *work(): Generator<void> {
    for (let line = this.lines.pop(); line; line = this.lines.pop()) yield* this.layWay(...line);
    yield* this.rounds.work();
    yield* this.works.work();
  }

  /** From 0 to 1: how far the moment you look at lies between the last two steps. */
  part(now: number): number {
    return Math.min(1, Math.max(0, (now - this.now) / TICK));
  }

  /** Where one tram or bus is on its leg, when it is close enough to be worked out here. */
  riding(service: number, number: number, now: number): { leg: number; at: number } | null {
    const b = this.live.get(`${service}:${number}`);
    if (!b) return null;
    return { leg: b.leg, at: b.was + (b.s - b.was) * this.part(now) };
  }
  /**
   * Whether everything that drives at a spot is known here. A tram that the timetable has there and this has not is late,
   * or finds its place taken. Whoever would draw it there anyway draws it through the traffic (feedback 179 and 180).
   */
  covers(x: number, y: number, now: number): boolean {
    return Math.abs(now - this.now) < 1 && within(this.view, x, y, EDGE);
  }

  /** Takes a car out of the traffic, because somebody hit it or drives off with it. */
  take(b: Body) {
    this.drop(b);
    this.gone.set(b.id, this.now + (b.service ? b.service.round : EMPTY));
    this.bodies = this.bodies.filter((o) => o !== b);
  }

  /** Everything that was taken and does not drive again yet, with until when: for a save. */
  away(): [id: number, until: number][] {
    return [...this.gone].filter(([, until]) => until > this.now);
  }
  /** The same from a save, or each of them would be there twice. */
  keepAway(list: readonly (readonly [id: number, until: number])[]) {
    for (const [id, until] of list) this.gone.set(id, until);
  }

  /** The buses of the timetable that are not there now. */
  stolen(): { service: number; number: number }[] {
    const out: { service: number; number: number }[] = [];
    for (const [id, until] of this.gone) {
      // Below zero are only buses, and what was sent out with a siren: that has no timetable.
      if (id >= 0 || id < -1e8 || until <= this.now) continue;
      out.push({ service: Math.floor((-id - 1) / 1000), number: (-id - 1) % 1000 });
    }
    return out;
  }
  /** Whether a bus of the timetable is not there, because somebody drove off with it. */
  missing(service: number, number: number): boolean {
    return (this.gone.get(busId(service, number)) ?? 0) > this.now;
  }

  /** Which roads take part now. New ones get their cars at once. */
  private look() {
    const before = this.area;
    const want = wider(this.view, ROUND);
    const stays = want.every((w, i) => {
      const a = before[i];
      if (!a) return false;
      const [across, down] = [
        Math.max(Math.abs(w.x0 - a.x0), Math.abs(w.x1 - a.x1)),
        Math.max(Math.abs(w.y0 - a.y0), Math.abs(w.y1 - a.y1)),
      ];
      return Math.max(across, down) < ROUND / 3;
    });
    if (stays && want.length === before.length) return;
    this.area = want;
    const roadsIn = (list: readonly Area[]) =>
      together(list, (a) => this.roads.stretchesIn(a.x0, a.y0, a.x1, a.y1));
    this.near = roadsIn(want);
    const known = new Set(this.near.map((s) => s.id));
    this.bodies = this.bodies.filter((b) => this.keep(b));
    this.mark();
    this.board();
    this.recall();
    this.wanted = 0;
    // In a fixed order, so it does not matter from where you came.
    this.near.sort((p, q) => p.id - q.id);
    const due: Flow["due"] = new Map();
    for (const s of this.near) {
      this.wanted += (s.line.long / 1000) * this.cars * (BUSY[s.road] as number);
      // Of a long road only a part lay in the area. The rest gets its cars when you come there.
      const waits = this.due.get(s);
      due.set(s, waits === undefined ? (this.known.has(s.id) ? before : null) : waits);
    }
    this.due = due;
    this.known = known;
    this.bringCars();
    this.people.look();
    this.soon = roadsIn(wider(want, AHEAD)).filter((s) => !known.has(s.id));
  }

  /** The roads that came near get their cars: all of them, or as many as there is time for now. */
  private bringCars() {
    for (const [s, before] of this.due) {
      this.due.delete(s);
      this.populate(s, before);
      if (this.enough()) return;
    }
  }

  /**
   * Works out a bit of what comes next: the way of one tram or bus line, and the junctions of a few roads
   * just outside the area. Otherwise it would all come at once, and you would feel a hiccup.
   */
  private prepare() {
    if (this.enough()) return;
    const line = this.lines.pop();
    if (line) this.wayOf(...line);
    for (let k = 0; k < 2; k++) {
      const s = this.soon.pop();
      if (!s) return;
      for (const way of [1, -1] as const) {
        for (const lane of this.roads.lanesOf(s, way)) this.roads.turns(lane);
      }
    }
  }

  /** Cars that drove out of the area a moment ago are still there when you turn round. */
  private recall() {
    for (const [id, m] of this.memory) {
      if (m.until < this.now) this.memory.delete(id);
      else if (within(this.area, m.b.x, m.b.y) && !this.out.has(id)) {
        this.memory.delete(id);
        const { b } = m;
        const { spot } = this;
        let free = !within(this.view, b.x, b.y, 4);
        for (let d = -b.long / 2; d <= b.long / 2 && free; d += 1.5) {
          b.locate(b.s + d, spot);
          if (this.crowd.hit(spot.x, spot.y, 1.1, () => false, b.h)) free = false;
        }
        // On a junction it would stand in the way of whoever drives there now.
        const nose = b.s + b.long / 2;
        if (!free || b.crossings.some((c) => c.from < nose)) continue;
        for (const c of b.crossings) [c.granted, c.since] = [false, Infinity];
        [b.was, b.v, b.still, b.behind, b.past] = [b.s, 0, 0, null, null];
        this.bodies.push(b);
        this.out.add(id);
        this.put(b);
      }
    }
  }

  private keep(b: Body): boolean {
    if (within(this.area, b.x, b.y, 40)) return true;
    if (b.car && b.id >= 0) this.memory.set(b.id, { b, until: this.now + REMEMBER });
    this.drop(b);
    return false;
  }

  private drop(b: Body) {
    for (const c of b.crossings) this.junctions.leave(b, c);
    if (b.service) this.live.delete(`${b.service.id}:${b.number}`);
    else this.out.delete(b.id);
  }

  private step() {
    this.now += TICK;
    this.ticks++;
    this.mark();
    if (this.ticks % 5 === 0) {
      this.board();
      this.fill();
    }
    for (const b of this.bodies) this.drive(b);
    if (this.bodies.some((b) => !within(this.area, b.x, b.y, 40))) {
      this.bodies = this.bodies.filter((b) => this.keep(b));
    }
    this.people.step();
    this.rescue.step();
    this.brigade.step();
    this.freight.step();
    this.duty?.();
  }
  /** The police, who know the town and not only the traffic. Whoever keeps the town sets it. */
  duty: (() => void) | null = null;

  /** Every lane at street level in the area. */
  lanesNear(): Lane[] {
    return this.near
      .filter((s) => !s.deck)
      .flatMap((s) => [...this.roads.lanesOf(s, 1), ...this.roads.lanesOf(s, -1)]);
  }
  /** Whether something so long can appear in a lane: nobody sees it, and nobody is there. */
  unseen(lane: Lane, s: number, long: number): boolean {
    const { spot } = this;
    lane.line.locate(s, spot);
    if (!within(this.area, spot.x, spot.y) || within(this.view, spot.x, spot.y, 12)) return false;
    for (let d = -long / 2 - 3; d <= long / 2 + 5; d += 1.5) {
      lane.line.locate(s + d, spot);
      if (this.crowd.hit(spot.x, spot.y, 1.2, () => false)) return false;
    }
    return true;
  }
  /** Sends something with a siren along a way of its own. */
  dispatch(name: string, { lane, s, turns, stop }: Route): Body {
    const vehicle = vehicleOf(name);
    const b = new Body(-1e9 - ++this.sent, "car", vehicle.long, vehicle.wide, 0.5);
    b.vehicle = vehicle;
    b.colour = colourOf(vehicle, 0.5);
    b.pieces = [{ line: lane.line, start: 0, skip: 0, lane }];
    [b.s, b.was, b.v, b.top] = [s, s, 9, 17];
    for (const turn of turns) this.append(b, turn);
    b.stop = (b.pieces[b.pieces.length - 1] as Piece).start + stop;
    this.extend(b);
    this.bodies.push(b);
    this.put(b);
    return b;
  }
  private sent = 0;

  /**
   * Sends a car off its lane, `at` metres along it, over a way of its own, and back on at `back`. Says where
   * on its way that begins, or null when it is not in that lane or is there too soon.
   */
  detour(b: Body, lane: Lane, at: number, way: Line, back: number): number | null {
    const i = b.pieces.findIndex(
      (p, k) => p.start <= b.s && b.s < (b.pieces[k + 1]?.start ?? Infinity),
    );
    const own = b.pieces[i];
    if (own?.lane !== lane) return null;
    const start = own.start + at - own.skip;
    if (start - b.s < b.long / 2 + 22) return null;
    b.pieces.length = i + 1;
    b.pieces.push({ line: way, start, skip: 0 });
    b.pieces.push({ line: lane.line, start: start + way.long, skip: back, lane });
    for (const c of b.crossings) this.junctions.leave(b, c);
    b.crossings = [];
    this.extend(b);
    return start;
  }
  /** The same, but it does not come back: at the end of that way something else happens to it. */
  turnOff(b: Body, lane: Lane, at: number, way: Line): number | null {
    // It can still be before the junction where it comes into that lane.
    const i = b.pieces.findIndex(
      (p) => p.lane === lane && p.start + at - p.skip - b.s >= b.long / 2 + 22,
    );
    const own = b.pieces[i];
    if (!own) return null;
    const start = own.start + at - own.skip;
    b.pieces.length = i + 1;
    b.pieces.push({ line: way, start, skip: 0 });
    for (const c of b.crossings) if (c.from >= start) this.junctions.leave(b, c);
    b.crossings = b.crossings.filter((c) => c.from < start);
    return start;
  }
  /** A car that stood somewhere joins the traffic: over a way of its own, `s` metres along it, and then into a lane at `back`. */
  joins(
    { vehicle, colour, dice }: { vehicle: Vehicle; colour: Rgb; dice: number },
    /** A lane: then it is there already. */
    way: Line | Lane,
    s: number,
    then: { lane: Lane; back: number } | null,
  ): Body {
    const b = new Body(-1e9 - ++this.sent, "car", vehicle.long, Math.min(vehicle.wide, 2.6), dice);
    [b.vehicle, b.colour, b.s, b.was] = [vehicle, colour, s, s];
    b.top = this.topOf(vehicle, 4, dice);
    if ("line" in way) {
      b.pieces = [{ line: way.line, start: 0, skip: 0, lane: way }];
      this.extend(b);
    } else b.pieces = [{ line: way, start: 0, skip: 0 }];
    if (then && !("line" in way)) {
      const { lane, back } = then;
      b.pieces.push({ line: lane.line, start: way.long, skip: back, lane });
      this.extend(b);
    }
    this.bodies.push(b);
    this.put(b);
    return b;
  }
  /** Whether a piece of a lane is empty, but for one. */
  isFree(b: Body | null, line: Line, from: number, to: number): boolean {
    for (let s = from; s < to; s += 1.6) {
      line.locate(s, this.spot);
      if (this.crowd.hit(this.spot.x, this.spot.y, 1.1, (who) => who === b)) return false;
    }
    return true;
  }

  /** Puts everybody in the crowd again. */
  private mark() {
    const { crowd } = this;
    crowd.clear();
    for (const b of this.bodies) this.put(b);
    for (const o of this.others) crowd.add(o.x, o.y, o.r, o.who, o.h);
    this.people.mark();
  }

  private put(b: Body) {
    const { spot } = this;
    const r = b.wide / 2;
    const [from, to] = [b.s - b.long / 2 + r, b.s + b.long / 2 - r];
    const parts = Math.max(1, Math.ceil((to - from) / 1.7));
    b.h = b.highAt(b.s);
    for (let k = 0; k <= parts; k++) {
      b.locate(from + ((to - from) * k) / parts, spot);
      this.crowd.add(spot.x, spot.y, r, b, b.h);
    }
    const half = Math.min(1.2, b.long / 3);
    b.locate(b.s - half, spot);
    const [px, py] = [spot.x, spot.y];
    b.locate(b.s + half, spot);
    const len = Math.hypot(spot.x - px, spot.y - py) || 1;
    [b.dx, b.dy] = [(spot.x - px) / len, (spot.y - py) / len];
    [b.x, b.y] = [(spot.x + px) / 2, (spot.y + py) / 2];
  }

  /** The first one on the way of a body, from its nose on. */
  private scan(b: Body, from: number, to: number, slow = Infinity): Ahead {
    const { spot } = this;
    const r = b.wide / 2 + 0.08;
    const skip = (who: Body | Walker) => who === b || who === b.past || who.v > slow;
    for (let s = from; s <= to; s += 1.5) {
      b.locate(s, spot);
      const who = this.crowd.hit(spot.x, spot.y, r, skip, b.highAt(s));
      if (who) return { gap: s - from, who };
    }
    return { gap: Infinity, who: null };
  }

  private drive(b: Body) {
    b.was = b.s;
    const { gain, brake } = PACE[b.kind];
    if (b.car) this.extend(b);
    else if (!this.schedule(b)) return;
    const nose = b.s + b.long / 2;
    const { v } = b;
    let limit = b.top;
    let pull = gain;
    /** The nearer something is, and the faster you get closer to it, the harder you brake. */
    const mind = (gap: number, speed: number, room: number) => {
      const wish = room + Math.max(0, v * 1.1 + (v * (v - speed)) / (2 * Math.sqrt(gain * brake)));
      pull = Math.min(pull, gain * (1 - (wish / Math.max(0.05, gap)) ** 2));
    };

    for (const c of b.crossings) {
      const far = c.from - nose;
      if (far > 90) break;
      const most = c.speed ?? Infinity;
      // The whole length has to be through the bend before it speeds up again.
      limit = Math.min(limit, Math.sqrt(most * most + 2 * brake * 0.8 * Math.max(0, far)));
      if (nose > c.from + 0.6) continue;
      if (!this.may(b, c, far, brake)) {
        mind(far + 0.6, 0, 0.6);
        // Nobody goes over the line by a few centimetres.
        if (far < 0.25) limit = 0;
        break;
      }
    }

    // A car keeps the speed of the road where it began, but not on dirt. Whoever has a siren does not mind.
    for (const p of b.car && b.stop === null ? b.pieces : []) {
      if (p.lane?.stretch.road !== DIRT_ROAD || b.s > p.start + p.line.long - p.skip) continue;
      const most = (SPEED[DIRT_ROAD] as number) * (0.86 + b.dice * 0.26);
      const far = Math.max(0, p.start - nose);
      limit = Math.min(limit, Math.sqrt(most * most + 2 * brake * 0.8 * far));
      break;
    }

    const reach = Math.min(90, Math.max(9, v * 1.6 + (v * v) / (2 * brake) + 7));
    // Looking far ahead is most of the work, so it does not happen in every step: less often out of
    // sight, but always when somebody is close.
    const often = within(this.view, b.x, b.y, 10) ? 2 : 4;
    const again = b.gap < 14 || (this.ticks + b.id) % often === 0 || !b.car;
    const ahead = again
      ? this.scan(b, nose, nose + reach)
      : { who: b.behind, gap: b.gap - (v - (b.behind?.v ?? 0)) * TICK };
    b.behind = ahead.who;
    b.gap = ahead.gap;
    if (ahead.who) {
      const same = ahead.who.dx * b.dx + ahead.who.dy * b.dy;
      mind(ahead.gap, Math.max(0, ahead.who.v * same), 1.6);
      if (ahead.gap < 1.5) limit = Math.min(limit, ahead.gap < 0.7 ? 0 : 0.8);
    }

    if (b.service) {
      const { to } = b.service.phases[b.phase] as Phase;
      limit = Math.min(limit, Math.sqrt(2 * brake * 0.75 * Math.max(0, to - b.s)) + 0.06);
    }
    const stop = b.halt ?? b.stop;
    if (stop !== null) {
      const left = stop - b.s;
      limit = left < 0.3 ? 0 : Math.min(limit, Math.sqrt(2 * brake * 0.75 * left) + 0.06);
    }
    if (v > limit) pull = Math.min(pull, (limit - v) / TICK, -0.01);
    else pull = Math.min(pull, gain * (1 - (v / Math.max(0.1, limit)) ** 4));
    const hard = Math.max(-7.5, pull);
    b.braking = hard < -0.6 || (v < 0.3 && hard < 0.2);
    b.v = Math.max(0, Math.min(v + hard * TICK, Math.max(limit, v - 7.5 * TICK)));
    if (ahead.who) b.v = Math.min(b.v, Math.max(0, (ahead.gap + 0.4) / TICK));
    b.s += b.v * TICK;
    b.still = b.v < 0.15 ? b.still + TICK : 0;
    if (b.still > 2) this.untangle(b);
    // Not before it is really past, or it would stop again halfway.
    else if (b.v > 2 && b.past && this.clearOf(b, b.past)) b.past = null;

    const tail = b.s - b.long / 2;
    while (b.crossings[0] && tail > b.crossings[0].to) {
      this.junctions.leave(b, b.crossings.shift() as Crossing);
    }
    if (b.car) this.maybeChange(b);
  }

  /** Whether it can go over the next junction now. */
  private may(b: Body, c: Crossing, far: number, brake: number): boolean {
    const stop = (b.v * b.v) / (2 * brake);
    const { junction } = c;
    if (b.v < 0.4 && far < 6 && c.since === Infinity) c.since = this.now;
    // A tram has a light of its own, and a siren needs none: they go as soon as the junction is free.
    const { light, left } =
      junction.lit && b.kind !== "tram" && b.stop === null
        ? lightOf(junction, c.arm.group, this.now)
        : { light: "green" as Light, left: 60 };
    if (c.granted) {
      // It got green, but never came to it.
      const late = far > 0 && ((light !== "green" && stop < far - 0.5) || b.still > 3);
      if (!late) return true;
      this.junctions.leave(b, c);
      return false;
    }
    if (far > stop + 11) return far > stop * 1.4 + 22;
    // In a queue: it is the turn of the one in front.
    if (b.behind && b.gap < far - 0.5 && b.behind.v < 1.5) return false;
    if (light === "red" || (light === "amber" && stop < far)) return false;
    if (light === "green" && left < 0.6 && stop < far) return false;
    if (!this.room(b, c)) {
      if (b.car && b.stop === null && b.still > 5 && far < 3) this.elsewhere(b, c);
      return false;
    }
    if (!this.junctions.ask(b, c, this.now)) return false;
    // From now on it has to go. How long it waited for this does not count: a bus does not get away in one step.
    b.still = 0;
    return true;
  }

  /** The road it wants is full. It takes one with room instead, or cars would block each other in a circle. */
  private elsewhere(b: Body, c: Crossing) {
    const at = b.pieces.findIndex((p) => p.line === c.line);
    const lane = b.pieces[at - 1]?.lane;
    if (!lane) return;
    const turns = this.roads.turns(lane).filter((t) => t.line !== c.line);
    const first = turns.length > 0 ? this.rng.int(turns.length) : 0;
    const [pieces, crossings] = [b.pieces, b.crossings];
    for (let k = 0; k < turns.length; k++) {
      const turn = turns[(first + k) % turns.length] as Turn;
      if (b.long > (LONGEST[turn.to.stretch.road] as number)) continue;
      b.pieces = pieces.slice(0, at);
      b.crossings = [];
      this.append(b, turn);
      const own = b.crossings[0] as Crossing;
      if (!this.room(b, own)) continue;
      for (const o of crossings) this.junctions.leave(b, o);
      own.since = c.since;
      this.extend(b);
      return;
    }
    [b.pieces, b.crossings] = [pieces, crossings];
  }

  /** Nobody drives onto a junction that they cannot leave again. */
  private room(b: Body, c: Crossing): boolean {
    let need = Math.min(b.long, 22) + 2.4;
    for (const { who, crossing } of this.junctions.holders(c.junction)) {
      if (who === b || crossing.out !== c.out) continue;
      if (who.s - who.long / 2 < crossing.to) need += who.long + 2.4;
    }
    return this.scan(b, c.to + 0.5, c.to + need, 2.2).who === null;
  }

  private clearOf(b: Body, o: Body | Walker): boolean {
    return Math.hypot(b.x - o.x, b.y - o.y) > (b.long + o.long) / 2 + 1;
  }

  /** Two that wait for each other: the one that came first goes, and a tram or bus before a car. */
  private untangle(b: Body) {
    const o = b.behind;
    if (!(o instanceof Body) || o.behind !== b || o.still < 1.5) return;
    const first = b.car === o.car ? b.id < o.id : !b.car;
    if (first) b.past = o;
  }

  // --- Cars ---

  /** Always knows its way for the next hundred metres. */
  private extend(b: Body) {
    while (b.end - b.s < 110) {
      const last = b.pieces[b.pieces.length - 1] as Piece;
      if (!last.lane) return;
      const turns = this.roads.turns(last.lane);
      if (turns.length === 0) return;
      this.append(b, this.choose(b, turns));
    }
    while (b.pieces.length > 1 && (b.pieces[1] as Piece).start < b.s - b.long) b.pieces.shift();
  }

  private append(b: Body, turn: Turn) {
    const from = b.end;
    const to = from + turn.line.long;
    b.pieces.push({ line: turn.line, start: from, skip: 0 });
    b.pieces.push({ line: turn.next.line, start: to, skip: 0, lane: turn.next });
    const { junction, line, speed } = turn;
    const out = `lane ${turn.next.id}`;
    const arm = turn.from;
    const own = { granted: false, since: Infinity, speed: b.long > 9 ? speed * 0.75 : speed };
    b.crossings.push({ junction, arm, line, from, to, out, ...own });
  }

  /** Mostly straight on, and rather a main road than a small street. A long one stays off small streets. */
  private choose(b: Body, turns: Turn[]): Turn {
    const fits = turns.filter((t) => b.long <= (LONGEST[t.to.stretch.road] as number));
    const list = fits.length > 0 ? fits : turns;
    const weights = list.map(
      (t) => (t.speed > 20 ? 2.2 : 1) * Math.sqrt(BUSY[t.to.stretch.road] as number),
    );
    const roll = unit(hash(this.seed, 205, b.id, b.turns++));
    let left = roll * weights.reduce((p, q) => p + q, 0);
    for (let i = 0; i < list.length; i++) {
      left -= weights[i] as number;
      if (left <= 0) return list[i] as Turn;
    }
    return list[list.length - 1] as Turn;
  }

  private zoneOf(s: Stretch): ZoneName | "highway" {
    let zone = this.zones.get(s.id);
    if (!zone) {
      const i = s.line.x.length >> 1;
      const [x, y] = [s.line.x[i] as number, s.line.y[i] as number];
      zone = s.road === ROAD.highway ? "highway" : (this.finder.zoneAt(x, y) ?? "suburbs");
      this.zones.set(s.id, zone);
    }
    return zone;
  }

  /** All cars that belong on a stretch, where they are at this moment. */
  private populate(s: Stretch, before: readonly Area[] | null) {
    for (const way of [1, -1] as const) {
      for (const lane of this.roads.lanesOf(s, way)) {
        const places = Math.floor((lane.line.long + PLACE / 2) / PLACE);
        for (let k = 0; k < places; k++) this.enter(lane, k, false, before);
      }
    }
  }

  /**
   * The car of one place in a lane, when there is one. `hidden`: only where nobody sees it appear.
   * `before`: the part that took part already, where nobody comes new.
   */
  private enter(
    lane: Lane,
    place: number,
    hidden: boolean,
    before: readonly Area[] | null = null,
  ): boolean {
    const { stretch, line } = lane;
    if (line.long < 14 || this.bodies.length >= MOST_CARS) return false;
    const id = ((stretch.id * 2 + (lane.way > 0 ? 0 : 1)) * 8 + lane.index) * 64 + (place & 63);
    if (this.out.has(id) || (this.gone.get(id) ?? 0) > this.now) return false;
    const roll = (question: number) => unit(hash(this.seed, question, id, place >> 6));
    const lanes = this.roads.lanesOf(stretch, 1).length + this.roads.lanesOf(stretch, -1).length;
    const perPlace = (this.cars * (BUSY[stretch.road] as number) * PLACE) / 1000 / lanes;
    if (roll(201) >= perPlace) return false;

    const zone = this.zoneOf(stretch);
    const most = Math.min(LONGEST[stretch.road] as number, zone === "downtown" ? 13.5 : 99);
    const vehicle = trafficIn(zone, most, this.hour, [roll(202), roll(203)]);
    const trailer = trailerOf(vehicle, zone, roll(206));
    const long = trailer ? 16.5 : vehicle.long;
    const dice = roll(207);
    const top = this.topOf(vehicle, stretch.road, dice);
    // Everything in a lane has moved on alike since the clock began, so nobody stands on somebody else.
    const free = line.long - 10;
    const at =
      (place * PLACE + 6 + roll(208) * 12 + (SPEED[stretch.road] as number) * this.now) % free;
    const s = 5 + at;
    const { spot } = this;
    line.locate(s, spot);
    if (!within(this.area, spot.x, spot.y)) return false;
    if (before && within(before, spot.x, spot.y)) return false;
    if (hidden && within(this.view, spot.x, spot.y, 14)) return false;
    for (let d = -long / 2 - 4; d <= long / 2 + 6; d += 1.5) {
      line.locate(s + d, spot);
      if (this.crowd.hit(spot.x, spot.y, 1.2, () => false, line.highAt(s + d))) return false;
    }
    const kind = vehicle.long > 6.9 ? "heavy" : "car";
    const b = new Body(id, kind, long, Math.min(vehicle.wide, 2.6), dice);
    b.vehicle = vehicle;
    b.colour = colourOf(vehicle, roll(204));
    b.trailer = trailer;
    b.pieces = [{ line, start: 0, skip: 0, lane }];
    [b.s, b.was] = [s, s];
    b.top = top;
    b.v = Math.min(top * 0.6, 8);
    this.extend(b);
    this.bodies.push(b);
    this.out.add(id);
    this.put(b);
    return true;
  }

  private topOf(v: Vehicle, road: number, dice: number): number {
    const own = v.drive === "tractor" ? 7 : v.long > 6.9 ? 15 : v.drive === "scooter" ? 10 : 99;
    return Math.min(own, (SPEED[road] as number) * (0.86 + dice * 0.26));
  }

  /** Keeps the number of cars right, out of sight. */
  private fill() {
    if (this.near.length === 0) return;
    const cars = this.bodies.filter((b) => b.car);
    const want = Math.min(MOST_CARS, this.wanted);
    for (let k = 0; k < 16 && cars.length + k < want; k++) {
      const s = this.near[this.rng.int(this.near.length)] as Stretch;
      // A deck has one direction only.
      const lanes = this.roads.lanesOf(s, this.rng.next() < 0.5 || s.deck ? 1 : -1);
      const lane = lanes[this.rng.int(lanes.length)] as Lane;
      this.enter(lane, this.rng.int(Math.max(1, Math.floor(lane.line.long / PLACE))), true);
    }
    // Too many, or stuck for good: they go when nobody looks.
    let spare = cars.length - want * 1.15;
    for (const b of cars) {
      if ((spare <= 0 && b.still < 45) || b.stop !== null) continue;
      if (within(this.view, b.x, b.y, 14)) continue;
      this.drop(b);
      this.bodies.splice(this.bodies.indexOf(b), 1);
      spare--;
    }
  }

  /** Goes to the lane next to it when the one in front is slow. */
  private maybeChange(b: Body) {
    b.changing -= TICK;
    if (b.changing > 0 || b.v < 2 || b.long > 9 || b.stop !== null) return;
    b.changing = 1.2 + b.dice;
    const i = b.pieces.findIndex((p, k) => {
      const end = b.pieces[k + 1]?.start ?? Infinity;
      return p.lane && p.start <= b.s && b.s < end;
    });
    const own = b.pieces[i];
    const [lane, first] = [own?.lane, b.crossings[0]];
    if (!own || !lane || lane.count < 2 || lane.fixed || !first || first.granted) return;
    const slow = b.behind !== null && b.behind.v < b.top * 0.55;
    if (!slow && this.rng.next() > 0.03) return;
    const long = Math.max(15, b.v * 2.4);
    if (first.from - b.s < long + 22) return;
    const { spot } = this;
    b.locate(b.s, spot);
    const { x, y } = spot;
    for (const side of this.rng.next() < 0.5 ? [1, -1] : [-1, 1]) {
      const to = this.roads.lanesOf(lane.stretch, lane.way)[lane.index + side];
      if (!to) continue;
      const { s } = to.line.nearest(x, y);
      if (s + long + 4 > to.line.long || !this.gapIn(b, to.line, s, long)) continue;
      const [ux, uy] = [b.dx, b.dy];
      const [vx, vy] = to.line.way(s + long);
      to.line.locate(s + long, spot);
      const [px, py, ph]: [number[], number[], number[]] = [[], [], []];
      const pull = long * 0.42;
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        const w = 1 - t;
        const [c0, c1, c2, c3] = [w * w * w, 3 * w * w * t, 3 * w * t * t, t * t * t];
        px.push(x * c0 + (x + ux * pull) * c1 + (spot.x - vx * pull) * c2 + spot.x * c3);
        py.push(y * c0 + (y + uy * pull) * c1 + (spot.y - vy * pull) * c2 + spot.y * c3);
        ph.push(to.line.highAt(s + long * t));
      }
      const line = new Line(px, py, undefined, to.line.high ? ph : null);
      b.pieces.length = i + 1;
      b.pieces.push({ line, start: b.s, skip: 0 });
      b.pieces.push({ line: to.line, start: b.s + line.long, skip: s + long, lane: to });
      for (const c of b.crossings) this.junctions.leave(b, c);
      b.crossings = [];
      this.extend(b);
      return;
    }
  }

  /** Room for a car in another lane, with nobody close behind it. */
  private gapIn(b: Body, line: Line, s: number, long: number): boolean {
    for (let d = -b.v * 1.2 - 7; d < long + 6; d += 1.6) {
      line.locate(s + d, this.spot);
      const { x, y } = this.spot;
      if (this.crowd.hit(x, y, 1.05, (who) => who === b, line.highAt(s + d))) return false;
    }
    return true;
  }

  // --- Trams and buses ---

  /** Trams and buses that come near leave the timetable and drive for real. */
  private board() {
    for (const service of this.services) {
      for (let number = 0; number < service.count; number++) {
        if (this.live.has(`${service.id}:${number}`) || this.missing(service.id, number)) continue;
        const place = service.place(number, this.now);
        const spot = place && service.legs[place.leg]?.spot(place.at);
        if (!spot || !within(this.area, spot[0] as number, spot[1] as number)) continue;
        this.launch(service, number, place);
        // The others go on by the timetable, and come next time.
        if (this.enough()) return;
      }
    }
  }

  private launch(service: Service, number: number, place: { leg: number; at: number }) {
    const { kind, long, wide, phases } = service;
    const b = new Body(busId(service.id, number), kind, long, wide, 0.5);
    b.colour = service.colour ?? b.colour;
    b.service = service;
    b.number = number;
    b.top = PACE[kind].top;
    if (kind === "bus") b.vehicle = vehicleOf("citybus");
    const time = service.timeOf(number, this.now);
    let phase = phases.length - 1;
    while (phase > 0 && (phases[phase] as Phase).time > time) phase--;
    b.phase = phase;
    const { from, to } = phases[phase] as Phase;
    this.enterLeg(b, place.leg, place.at);
    const touch = (car: boolean): Body | null => {
      for (let s = b.s - long / 2; s <= b.s + long / 2 + 1; s += 1.5) {
        b.locate(s, this.spot);
        const skip = (o: Body | Walker) => !(o instanceof Body) || o.car !== car;
        const who = this.crowd.hit(this.spot.x, this.spot.y, wide / 2, skip);
        if (who) return who as Body;
      }
      return null;
    };
    // Where another one is already, it waits behind it.
    while (touch(false)) {
      if (b.s - 4 < from) return;
      b.s -= 4;
    }
    for (let car = touch(true); car && this.bodies.includes(car); car = touch(true)) {
      this.drop(car);
      this.bodies.splice(this.bodies.indexOf(car), 1);
      this.mark();
    }
    b.was = b.s;
    this.join(b);
    b.v = from === to ? 0 : Math.min(b.top * 0.7, Math.sqrt(1.5 * Math.max(0, to - b.s)));
    this.bodies.push(b);
    this.live.set(`${service.id}:${number}`, b);
    this.put(b);
  }

  private wayOf(service: Service, leg: number): Way {
    return this.ways.get(`${service.id}:${leg}`) ?? finish(this.layWay(service, leg));
  }

  /** The junctions of a leg, in order. For a ring they go on after the end. In small bites: it is a lot. */
  private *layWay(service: Service, leg: number): Generator<void, Way> {
    const key = `${service.id}:${leg}`;
    const { long, ring, spot } = service.legs[leg] as Service["legs"][number];
    const more = ring ? 160 : 0;
    const [x, y, at]: [number[], number[], number[]] = [[], [], []];
    for (let s = -more; ; s = Math.min(long + more, s + 2)) {
      const p = spot(ring ? ((s % long) + long) % long : s);
      x.push(p[0] as number);
      y.push(p[1] as number);
      at.push(s);
      if (s >= long + more) break;
    }
    const crossings: Crossing[] = [];
    let open: { junction: Junction; first: number } | null = null;
    const close = (from: { junction: Junction; first: number }, last: number) => {
      const { junction, first } = from;
      if (last - first < 2) return;
      const part = (list: number[]) => list.slice(first, last + 1);
      const line = new Line(part(x), part(y));
      const arm = this.roads.onJunction(junction, x[first] as number, y[first] as number);
      const to = this.roads.onJunction(junction, x[last] as number, y[last] as number);
      if (!arm) return;
      const out = `${service.kind} ${to?.stretch.id}:${to?.end}`;
      const own = { from: at[first] as number, to: at[last] as number, out };
      crossings.push({ junction, arm, line, ...own, granted: false, since: Infinity });
    };
    for (let i = 0; i < x.length; i++) {
      if (i % 50 === 49) yield;
      const [px, py] = [x[i] as number, y[i] as number];
      let here: Junction | null = null;
      for (const j of this.roads.junctionsIn(px - 70, py - 70, px + 70, py + 70)) {
        if ((j.x - px) ** 2 + (j.y - py) ** 2 > j.reach * j.reach) continue;
        if (!this.roads.onJunction(j, px, py)) continue;
        here = j;
        if (j === open?.junction) break;
      }
      if (open && open.junction !== here) {
        close(open, i - 1);
        open = null;
      }
      if (here && !open) open = { junction: here, first: i };
    }
    if (open) close(open, x.length - 1);
    // One that came near in the meantime worked it out already.
    const made = this.ways.get(key) ?? { line: new Line(x, y, at), crossings };
    this.ways.set(key, made);
    return made;
  }

  private enterLeg(b: Body, leg: number, at: number) {
    const { line } = this.wayOf(b.service as Service, leg);
    b.leg = leg;
    b.s = at;
    b.was = at;
    const start = line.at[0] as number;
    b.pieces = [{ line, start, skip: start }];
  }

  /** Looks up the junctions from where it is. The ones it stands on are its own at once. */
  private join(b: Body) {
    for (const c of b.crossings) this.junctions.leave(b, c);
    b.crossings = [];
    const [tail, nose] = [b.s - b.long / 2, b.s + b.long / 2];
    for (const c of this.wayOf(b.service as Service, b.leg).crossings) {
      if (c.to < tail) continue;
      const own = { ...c, granted: false, since: Infinity };
      b.crossings.push(own);
      if (own.from < nose) this.junctions.take(b, own);
    }
  }

  /** What the timetable says: stand, or drive on. False when it stands still at a stop. */
  private schedule(b: Body): boolean {
    const { service } = b;
    if (!service) return true;
    const { phases, round } = service;
    const phase = phases[b.phase] as Phase;
    const next = phases[b.phase + 1]?.time ?? round;
    const time = service.timeOf(b.number, this.now);
    /** Seconds until the next thing should happen. Less than zero: it is late. */
    let left = (((next - time) % round) + round) % round;
    if (left > round / 2) left -= round;
    if (phase.from === phase.to) {
      b.v = 0;
      b.still = 0;
      b.behind = null;
      b.braking = true;
      b.stood += TICK;
      if (left > 0 || b.stood < 4) return false;
      this.nextPhase(b);
      return true;
    }
    const far = phase.to - b.s;
    if (far < 0.2 && b.v < 0.5) {
      b.s = phase.to;
      this.nextPhase(b);
      return false;
    }
    const { top } = PACE[service.kind];
    // Early: take it easy. Late: a bit faster.
    b.top = Math.min(top, Math.max(top * 0.6, far / Math.max(1, left - 5)));
    return true;
  }

  private nextPhase(b: Body) {
    const service = b.service as Service;
    const before = service.phases[b.phase] as Phase;
    b.stood = 0;
    b.phase = (b.phase + 1) % service.phases.length;
    const { leg, from } = service.phases[b.phase] as Phase;
    if (leg !== before.leg) {
      this.enterLeg(b, leg, from);
      this.join(b);
    } else if (Math.abs(b.s - from) > 1) {
      // Round on a ring: the same spot has a lower number now.
      const back = b.s - from;
      b.s -= back;
      b.was -= back;
      this.join(b);
    }
  }

  /** The junctions with lights in the area, for who wants to draw them. */
  lights(): Junction[] {
    const all = together(this.area, (a) => this.roads.junctionsIn(a.x0, a.y0, a.x1, a.y1));
    return all.filter((j) => j.lit);
  }
}

export { TRAILERS };
