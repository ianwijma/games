/**
 * Everything that drives on the streets near the camera: cars that go where they like, and the trams
 * and buses of the timetable. All of them look ahead on their own way, keep their distance, stop for
 * red and ask before they go over a junction. Far away nothing is worked out: there the trams and buses
 * are where the timetable says.
 *
 * It knows nothing about drawing, so the game can run it as it is.
 */
import { type City, type Life, measureZone, type ZoneName, ZONES } from "../map/index";
import { hash, Rng } from "../map/num";
import { Crowd } from "./crowd";
import { type Crossing, Junctions, type Light, lightOf, type Mover } from "./junctions";
import { type Dot, Line } from "./line";
import { People, type Walker } from "./people";
import { type Junction, type Lane, ROAD_STREET, Roads, type Stretch, type Turn } from "./roads";

export interface Area {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** A line of trams or buses with its timetable. */
export interface Service {
  /** Its own number, for `riding`. */
  id: number;
  kind: "tram" | "bus";
  /** The whole thing, all cars together. */
  long: number;
  wide: number;
  count: number;
  /** Seconds until one is back where it was. */
  round: number;
  legs: { long: number; ring: boolean; spot: (s: number) => readonly number[] }[];
  /** It stands still when `from` and `to` are the same. In order of time. */
  phases: { time: number; leg: number; from: number; to: number }[];
  /** How far one is in its round, in seconds. */
  timeOf: (number: number, now: number) => number;
  /** Where the timetable wants it. */
  place: (number: number, now: number) => { leg: number; at: number } | null;
}

export const CAR_KINDS = ["car", "van", "pickup", "taxi"] as const;
export type CarKind = (typeof CAR_KINDS)[number];
export type Kind = CarKind | "tram" | "bus" | "person";
/** How long and wide the bodies are, in metres. The pictures have an edge of their own. */
const SIZE: Record<CarKind, readonly [long: number, wide: number]> = {
  car: [4.3, 1.9],
  van: [5.4, 2],
  pickup: [5, 1.95],
  taxi: [4.3, 1.9],
};

/** Metres per second by class of road: nothing, highway, boulevard, avenue, street. */
const SPEED = [0, 21, 14, 12.5, 9];
/** How many cars there are, compared with a street. */
const BUSY = [0, 2.6, 2.4, 2, 1];
const PACE: Record<"car" | "bus" | "tram", { top: number; gain: number; brake: number }> = {
  car: { top: 0, gain: 2.4, brake: 2.8 },
  bus: { top: 11, gain: 1.1, brake: 1.4 },
  tram: { top: 12.5, gain: 1.1, brake: 1.3 },
};

/** Seconds per step. What you see lies in between two steps. */
export const TICK = 0.1;
/** Metres round the screen where everything still drives. */
const ROUND = 90;
/** More than this many seconds at once: everything starts again. */
const GAP = 1.6;
const MOST_CARS = 1500;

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
  /** Its nose and where it looks. */
  x = 0;
  y = 0;
  dx = 1;
  dy = 0;
  /** Who it waits for, and for how many seconds it stands still. */
  behind: Body | Walker | null = null;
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
  /** Which of the crossings of its leg comes next, and what to add to where they lie. */
  next = 0;
  base = 0;
  changing = 0;
  constructor(
    readonly id: number,
    readonly kind: Kind,
    readonly long: number,
    readonly wide: number,
    /** 0 to 1, for its colour. */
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
  get end(): number {
    const p = this.pieces[this.pieces.length - 1] as Piece;
    return p.start + p.line.long - p.skip;
  }
}

/** What stands or drives in the way of one body. */
interface Ahead {
  gap: number;
  who: Body | Walker | null;
}

export class Flow {
  readonly roads: Roads;
  readonly junctions = new Junctions();
  readonly crowd = new Crowd<Body | Walker>();
  readonly people: People;
  bodies: Body[] = [];
  /** The time of the last step, in seconds. */
  now = Number.NaN;
  /** Cars per kilometre of street, and people per kilometre of pavement. */
  cars = 10;
  walkers = 0;
  /** What nobody may drive into, besides everything in here. The game puts its players here. */
  others: { x: number; y: number; r: number; who: Body | Walker }[] = [];
  private area: Area = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private view: Area = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private near: Stretch[] = [];
  private known = new Set<number>();
  private wanted = 0;
  private readonly rng: Rng;
  private ids = 1;
  private readonly live = new Map<string, Body>();
  private readonly ways = new Map<string, { line: Line; crossings: Crossing[] }>();
  private readonly spot: Dot = { x: 0, y: 0 };
  private ticks = 0;

  constructor(
    readonly city: City,
    private readonly services: Service[] = [],
  ) {
    this.roads = new Roads(city);
    this.rng = new Rng(hash(city.thingSeed, 90, 1, 1), 91);
    this.people = new People(this);
  }

  private reset(now: number) {
    this.now = now;
    this.bodies = [];
    this.live.clear();
    this.junctions.clear();
    this.people.clear();
    this.crowd.clear();
    this.known.clear();
    this.near = [];
    this.area = { x0: 0, y0: 0, x1: 0, y1: 0 };
  }

  /** Brings everything to this moment, for what lies in and round `view`. */
  advance(now: number, view: Area) {
    if (!(now - this.now < GAP && now >= this.now - TICK)) this.reset(now);
    this.view = view;
    this.look();
    while (this.now + TICK <= now) this.step();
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

  /** Which roads take part now. New ones get their cars at once. */
  private look() {
    const { view: v, area: a } = this;
    const want = { x0: v.x0 - ROUND, y0: v.y0 - ROUND, x1: v.x1 + ROUND, y1: v.y1 + ROUND };
    const off = Math.max(
      Math.abs(want.x0 - a.x0),
      Math.abs(want.y0 - a.y0),
      Math.abs(want.x1 - a.x1),
      Math.abs(want.y1 - a.y1),
    );
    if (off < ROUND / 3) return;
    this.area = want;
    this.near = this.roads.stretchesIn(want.x0, want.y0, want.x1, want.y1);
    const known = new Set(this.near.map((s) => s.id));
    this.bodies = this.bodies.filter((b) => this.keep(b));
    this.mark();
    this.board();
    this.wanted = 0;
    for (const s of this.near) {
      const much = this.busy(s);
      this.wanted += much;
      if (this.known.has(s.id)) continue;
      let count = Math.floor(much + this.rng.next());
      while (count-- > 0 && this.bodies.length < MOST_CARS) this.enter(s, false);
    }
    this.known = known;
    this.people.look(want);
  }

  /** How many cars belong on a stretch, as far as it lies in the area. */
  private busy(s: Stretch): number {
    return (s.line.long / 1000) * this.cars * (BUSY[s.road] as number);
  }

  private inside(x: number, y: number, a: Area, more = 0): boolean {
    return x > a.x0 - more && x < a.x1 + more && y > a.y0 - more && y < a.y1 + more;
  }

  private keep(b: Body): boolean {
    if (this.inside(b.x, b.y, this.area, 40)) return true;
    this.drop(b);
    return false;
  }

  private drop(b: Body) {
    for (const c of b.crossings) this.junctions.leave(b, c);
    if (b.service) this.live.delete(`${b.service.id}:${b.number}`);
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
    const gone = this.bodies.filter((b) => !this.keep(b));
    if (gone.length > 0) this.bodies = this.bodies.filter((b) => !gone.includes(b));
    this.people.step();
  }

  /** Puts everybody in the crowd again. */
  private mark() {
    const { crowd, spot } = this;
    crowd.clear();
    for (const b of this.bodies) {
      const r = b.wide / 2;
      const [from, to] = [b.s - b.long / 2 + r, b.s + b.long / 2 - r];
      const parts = Math.max(1, Math.ceil((to - from) / 1.7));
      for (let k = 0; k <= parts; k++) {
        b.locate(from + ((to - from) * k) / parts, spot);
        crowd.add(spot.x, spot.y, r, b);
      }
      b.locate(b.s - 1.2, spot);
      const [px, py] = [spot.x, spot.y];
      b.locate(b.s + 1.2, spot);
      const len = Math.hypot(spot.x - px, spot.y - py) || 1;
      [b.dx, b.dy] = [(spot.x - px) / len, (spot.y - py) / len];
      [b.x, b.y] = [(spot.x + px) / 2, (spot.y + py) / 2];
    }
    for (const o of this.others) crowd.add(o.x, o.y, o.r, o.who);
    this.people.mark();
  }

  /** The first one on the way of a body, from its nose on. */
  private scan(b: Body, from: number, to: number, slow = Infinity): Ahead {
    const { spot } = this;
    const r = b.wide / 2 + 0.08;
    const skip = (who: Body | Walker) => who === b || who === b.past || who.v > slow;
    for (let s = from; s <= to; s += 1.5) {
      b.locate(s, spot);
      const who = this.crowd.hit(spot.x, spot.y, r, skip);
      // The circles touch before the bodies do.
      if (who) return { gap: s - from, who };
    }
    return { gap: Infinity, who: null };
  }

  private drive(b: Body) {
    b.was = b.s;
    const { gain, brake } = PACE[b.car ? "car" : (b.kind as "bus" | "tram")];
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
      const turn = c as Partial<{ speed: number }> & Crossing;
      const most = turn.speed ?? Infinity;
      limit = Math.min(limit, Math.sqrt(most * most + 2 * brake * 0.8 * Math.max(0, far)));
      if (nose > c.from + 0.6) continue;
      if (!this.may(b, c, far, brake)) {
        mind(far + 0.6, 0, 0.6);
        // Nobody goes over the line by a few centimetres.
        if (far < 0.25) limit = 0;
        break;
      }
    }

    const reach = Math.min(90, Math.max(9, v * 1.6 + (v * v) / (2 * brake) + 7));
    const ahead = this.scan(b, nose, nose + reach);
    b.behind = ahead.who;
    if (ahead.who) {
      const same = ahead.who.dx * b.dx + ahead.who.dy * b.dy;
      mind(ahead.gap, Math.max(0, ahead.who.v * same), 1.6);
      if (ahead.gap < 1.5) limit = Math.min(limit, ahead.gap < 0.7 ? 0 : 0.8);
    }

    if (b.service) {
      const { to } = b.service.phases[b.phase] as Service["phases"][number];
      limit = Math.min(limit, Math.sqrt(2 * brake * 0.75 * Math.max(0, to - b.s)) + 0.06);
    }
    if (v > limit) pull = Math.min(pull, (limit - v) / TICK, -0.01);
    else pull = Math.min(pull, gain * (1 - (v / Math.max(0.1, limit)) ** 4));
    // Hard braking is for when it has to be.
    const hard = Math.max(-7.5, pull);
    b.braking = hard < -0.6 || (v < 0.3 && hard < 0.2);
    b.v = Math.max(0, Math.min(v + hard * TICK, Math.max(limit, v - 7.5 * TICK)));
    if (ahead.who) b.v = Math.min(b.v, Math.max(0, (ahead.gap + 0.4) / TICK));
    b.s += b.v * TICK;
    b.still = b.v < 0.15 ? b.still + TICK : 0;
    if (b.still > 2) this.untangle(b);
    else if (b.v > 2) b.past = null;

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
    const { light, left } = junction.lit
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
    if (light === "red" || (light === "amber" && stop < far)) return false;
    if (light === "green" && left < 0.6 && stop < far) return false;
    if (!this.room(b, c)) return false;
    return this.junctions.ask(b, c, this.now);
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
      const turn = this.choose(this.roads.turns(last.lane));
      this.append(b, turn);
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
    const c = { junction, arm: turn.from, line, from, to, out, granted: false, since: Infinity };
    b.crossings.push(Object.assign(c, { speed }));
  }

  /** Mostly straight on, and rather a main road than a small street. */
  private choose(turns: Turn[]): Turn {
    const weights = turns.map((t) => (t.speed > 9 ? 2.2 : 1) * (BUSY[t.to.stretch.road] as number));
    let pick = this.rng.next() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < turns.length; i++) {
      pick -= weights[i] as number;
      if (pick <= 0) return turns[i] as Turn;
    }
    return turns[turns.length - 1] as Turn;
  }

  /** Puts a new car on a stretch. `hidden`: only where nobody sees it appear. */
  private enter(stretch: Stretch, hidden: boolean): boolean {
    const { rng, spot } = this;
    const lanes = this.roads.lanesOf(stretch, rng.next() < 0.5 ? 1 : -1);
    const lane = lanes[rng.int(lanes.length)] as Lane;
    if (lane.line.long < 14) return false;
    const s = 5 + rng.next() * (lane.line.long - 10);
    lane.line.locate(s, spot);
    if (!this.inside(spot.x, spot.y, this.area)) return false;
    if (hidden && this.inside(spot.x, spot.y, this.view, 12)) return false;
    for (let d = -9; d <= 9; d += 1.5) {
      lane.line.locate(s + d, spot);
      if (this.crowd.hit(spot.x, spot.y, 1.2, () => false)) return false;
    }
    const dice = rng.next();
    const kind = kindIn(this.zoneAt(stretch), rng.next());
    const [long, wide] = SIZE[kind];
    const b = new Body(this.ids++, kind, long, wide, dice);
    b.pieces = [{ line: lane.line, start: 0, skip: 0, lane }];
    b.s = s;
    b.was = s;
    b.top = (SPEED[stretch.road] as number) * (0.86 + dice * 0.26);
    b.v = b.top * 0.6;
    this.extend(b);
    lane.line.locate(s, spot);
    [b.x, b.y] = [spot.x, spot.y];
    [b.dx, b.dy] = lane.line.way(s);
    this.bodies.push(b);
    for (const d of [-1.2, 0, 1.2]) {
      b.locate(s + d, spot);
      this.crowd.add(spot.x, spot.y, wide / 2, b);
    }
    return true;
  }

  private zoneAt(s: Stretch): ZoneName {
    const { x, y } = s.line;
    const i = x.length >> 1;
    return measureZone(this.city, x[i] as number, y[i] as number);
  }

  /** Keeps the number of cars right, out of sight. */
  private fill() {
    if (this.near.length === 0) return;
    const cars = this.bodies.filter((b) => b.car);
    const want = Math.min(MOST_CARS, this.wanted);
    for (let k = 0; k < 12 && cars.length + k < want; k++) {
      const s = this.near[this.rng.int(this.near.length)] as Stretch;
      if (this.rng.next() * 2.6 < (BUSY[s.road] as number)) this.enter(s, true);
    }
    // Too many, or stuck for good: they go when nobody looks.
    let spare = cars.length - want * 1.1;
    for (const b of cars) {
      const stuck = b.still > 50;
      if (spare <= 0 && !stuck) continue;
      if (this.inside(b.x, b.y, this.view, 12)) continue;
      this.drop(b);
      this.bodies.splice(this.bodies.indexOf(b), 1);
      spare--;
    }
  }

  /** Goes to the lane next to it when the one in front is slow. */
  private maybeChange(b: Body) {
    b.changing -= TICK;
    if (b.changing > 0 || b.v < 2) return;
    b.changing = 1.2 + b.dice;
    const i = b.pieces.findIndex((p, k) => {
      const end = b.pieces[k + 1]?.start ?? Infinity;
      return p.lane && p.start <= b.s && b.s < end;
    });
    const own = b.pieces[i];
    const [lane, first] = [own?.lane, b.crossings[0]];
    if (!own || !lane || lane.count < 2 || !first || first.granted) return;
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
      const [px, py]: [number[], number[]] = [[], []];
      const pull = long * 0.42;
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        const w = 1 - t;
        const [c0, c1, c2, c3] = [w * w * w, 3 * w * w * t, 3 * w * t * t, t * t * t];
        px.push(x * c0 + (x + ux * pull) * c1 + (spot.x - vx * pull) * c2 + spot.x * c3);
        py.push(y * c0 + (y + uy * pull) * c1 + (spot.y - vy * pull) * c2 + spot.y * c3);
      }
      const line = new Line(px, py);
      b.pieces.length = i + 1;
      b.pieces.push({ line, start: b.s, skip: 0 });
      b.pieces.push({ line: to.line, start: b.s + line.long, skip: s + long, lane: to });
      b.crossings = [];
      this.extend(b);
      return;
    }
  }

  /** Room for a car in another lane, with nobody close behind it. */
  private gapIn(b: Body, line: Line, s: number, long: number): boolean {
    for (let d = -b.v * 1.2 - 7; d < long + 6; d += 1.6) {
      line.locate(s + d, this.spot);
      if (this.crowd.hit(this.spot.x, this.spot.y, 1.05, (who) => who === b)) return false;
    }
    return true;
  }

  // --- Trams and buses ---

  /** Trams and buses that come near leave the timetable and drive for real. */
  private board() {
    for (const service of this.services) {
      for (let number = 0; number < service.count; number++) {
        if (this.live.has(`${service.id}:${number}`)) continue;
        const place = service.place(number, this.now);
        if (!place) continue;
        const spot = service.legs[place.leg]?.spot(place.at);
        if (!spot || !this.inside(spot[0] as number, spot[1] as number, this.area)) continue;
        this.launch(service, number, place);
      }
    }
  }

  private launch(service: Service, number: number, place: { leg: number; at: number }) {
    const { kind, long, wide, phases } = service;
    const b = new Body(this.ids++, kind, long, wide, 0.5);
    b.service = service;
    b.number = number;
    b.top = PACE[kind].top;
    const time = service.timeOf(number, this.now);
    let phase = phases.length - 1;
    while (phase > 0 && (phases[phase] as Service["phases"][number]).time > time) phase--;
    b.phase = phase;
    const { from, to } = phases[phase] as Service["phases"][number];
    this.enterLeg(b, place.leg, place.at);
    // Where another one is already, it waits behind it.
    const touch = (car: boolean): Body | null => {
      for (let s = b.s - long / 2; s <= b.s + long / 2 + 1; s += 1.5) {
        b.locate(s, this.spot);
        const skip = (o: Body | Walker) => !(o instanceof Body) || o.car !== car;
        const who = this.crowd.hit(this.spot.x, this.spot.y, wide / 2, skip);
        if (who) return who as Body;
      }
      return null;
    };
    while (touch(false)) {
      if (b.s - 4 < from) return;
      b.s -= 4;
    }
    for (let car = touch(true); car; car = touch(true)) {
      this.drop(car);
      this.bodies.splice(this.bodies.indexOf(car), 1);
      this.mark();
    }
    b.was = b.s;
    this.join(b);
    b.v = from === to ? 0 : Math.min(b.top * 0.7, Math.sqrt(1.5 * Math.max(0, to - b.s)));
    this.bodies.push(b);
    this.live.set(`${service.id}:${number}`, b);
    this.mark();
  }

  /** The junctions of a leg, in order. For a ring they go on after the end. */
  private wayOf(service: Service, leg: number): { line: Line; crossings: Crossing[] } {
    const key = `${service.id}:${leg}`;
    const old = this.ways.get(key);
    if (old) return old;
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
    const close = (last: number) => {
      if (!open) return;
      const { junction, first } = open;
      open = null;
      const part = (list: number[]) => list.slice(first, last + 1);
      if (last - first < 2) return;
      const line = new Line(part(x), part(y));
      const arm = this.roads.onJunction(junction, x[first] as number, y[first] as number);
      const to = this.roads.onJunction(junction, x[last] as number, y[last] as number);
      if (!arm) return;
      const [from, end] = [at[first] as number, at[last] as number];
      const out = `${service.kind} ${to?.stretch.id}:${to?.end}`;
      const c = { junction, arm, line, from, to: end, out, granted: false, since: Infinity };
      crossings.push(c);
    };
    for (let i = 0; i < x.length; i++) {
      const [px, py] = [x[i] as number, y[i] as number];
      let here: Junction | null = null;
      for (const j of this.roads.junctionsIn(px - 70, py - 70, px + 70, py + 70)) {
        if ((j.x - px) ** 2 + (j.y - py) ** 2 > j.reach * j.reach) continue;
        if (!this.roads.onJunction(j, px, py)) continue;
        here = j;
        if (j === (open as { junction: Junction } | null)?.junction) break;
      }
      const now = open as { junction: Junction; first: number } | null;
      if (now && now.junction !== here) close(i - 1);
      if (here && !open) open = { junction: here, first: i };
    }
    close(x.length - 1);
    const made = { line: new Line(x, y, at), crossings };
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
    const phase = phases[b.phase] as Service["phases"][number];
    const last = b.phase + 1 >= phases.length;
    const next = last ? round : (phases[b.phase + 1] as Service["phases"][number]).time;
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
    const before = service.phases[b.phase] as Service["phases"][number];
    b.stood = 0;
    b.phase = (b.phase + 1) % service.phases.length;
    const { leg, from } = service.phases[b.phase] as Service["phases"][number];
    if (leg !== before.leg) {
      this.enterLeg(b, leg, from);
      this.join(b);
      return;
    }
    // Round on a ring: the same spot has a lower number now.
    if (Math.abs(b.s - from) > 1) {
      const back = b.s - from;
      b.s -= back;
      b.was -= back;
      this.join(b);
    }
  }

  /** The lights of every junction in the area, for who wants to draw them. */
  lights(): Junction[] {
    const { x0, y0, x1, y1 } = this.area;
    return this.roads.junctionsIn(x0, y0, x1, y1).filter((j) => j.lit);
  }
}

/** Which car drives in a zone: a taxi in town, a van in industry, a pick-up on the land. */
function kindIn(zone: ZoneName, roll: number): CarKind {
  switch (zone) {
    case "downtown":
      return roll < 0.2 ? "taxi" : roll < 0.32 ? "van" : "car";
    case "industry":
      return roll < 0.45 ? "van" : roll < 0.7 ? "pickup" : "car";
    case "countryside":
      return roll < 0.5 ? "pickup" : roll < 0.65 ? "van" : "car";
    default:
      return roll < 0.12 ? "van" : roll < 0.24 ? "pickup" : roll < 0.3 ? "taxi" : "car";
  }
}

export { ROAD_STREET, ZONES };
export type { Life };
