/**
 * Cars of the game that take the ferry (row 496). They turn in from the road, wait in the lanes of the landing, drive on board and stand
 * there for the whole crossing with everybody in them, and on the other side they go on into the traffic. They only take two of the three
 * lanes and never the first places of those, so there is always room for who plays, on the way on and on the way off.
 *
 * As long as they drive they are cars of the traffic, that brake for whatever is in the way. On deck each is a loose car, because that
 * goes along with the ship. So anybody can hit, rob or steal one at any moment, and then it is not one of these any more.
 * Only close to who plays: a ferry that nobody sees sails empty. No screen.
 */
import { colourOf, trafficIn } from "../../drive/vehicles";
import { hash, hashText, unit } from "../../map/num";
import { LANES } from "../../play/decks";
import type { Loose } from "../../play/loose";
import { ridersOf } from "../../play/riders";
import { isSinking } from "../../play/sinking";
import type { Town } from "../../play/town";
import { within } from "../../traffic/areas";
import type { Body } from "../../traffic/body";
import {
  CRAFT,
  type Ferries,
  type FerryLine,
  LIES,
  onDeckFrom,
  onMapFrom,
  RAMP,
  type Sailing,
} from "../../traffic/ferries";
import type { Flow } from "../../traffic/flow";
import type { Walker } from "../../traffic/walker";
import { type Gateway, gatewayOf, placeOf, SLOTS, type Slot } from "./rules-lanes";

/** Metres from somebody who plays to a landing and to a ship, where these cars are there. And where a ship is empty again. */
const [LANDS, SAILS, GONE] = [190, 280, 340] as const;
/** Metres per second in the drive and on deck, and how hard it brakes for that. */
const [SLOW, BRAKE] = [7.4, 1.8] as const;
/** Seconds between two that drive off, and between two that come from the road. */
const [NEXT_OFF, NEXT_ON] = [1.3, 2.5] as const;
/** Seconds before it leaves that the last one drives off, and that one may still begin to drive on: to its place, or to one further back. */
const [LAST_OFF, LAST_ON, TOO_LATE] = [7, 14.5, 12] as const;
/** Metres that one parks further back when it is late. */
const BACK = 19.2;
/** Seconds that somebody on deck stands still: until they are there. And what they do when nothing is the matter. */
const WAITS = 1e6;
const STROLLS = new Set<Walker["state"]>(["back", "walk", "wait", "cross", "stand"]);
/** The longest one, in metres, and how many there are at most. */
const [LONG, MOST] = [5.6, SLOTS.length] as const;

/** One that drives on, from the road to its place on deck. */
interface Waiting {
  b: Body;
  slot: Slot;
  /** Where the way of `Gateway.on` begins, along its own. */
  start: number;
  waits: number;
  foot: number;
  parks: number;
  top: number;
  /** It may drive on board. */
  goes: boolean;
}
interface Leaving {
  b: Body;
  looks: number;
  clear: number;
  long: number;
  top: number;
  /** It has a gap, and joins the traffic. */
  goes: boolean;
}
interface Aboard {
  car: Loose;
  slot: Slot;
  /** The landing where it drives off. Null: it missed that, and stays on board. */
  to: 0 | 1 | null;
}
interface Side {
  gateway: Gateway | null;
  near: boolean;
  queue: Waiting[];
  leaves: Leaving[];
  /** When the next one may come in from the road. */
  next: number;
}
interface Ship {
  aboard: Aboard[];
  /** The crossing that its cars belong to, or nothing when nobody was close. */
  trip: string;
  next: number;
}
const side = (): Side => ({ gateway: null, near: false, queue: [], leaves: [], next: 0 });
const isSame = (a: Slot, b: Slot) => a.lane === b.lane && a.row === b.row;

/** Those of all lines. On an island without a road for them nobody of the game drives on board. */
export class FerryCars {
  private known: { of: Ferries; lines: readonly LineCars[] } | null = null;
  constructor(private readonly town: Town) {}

  private get lines(): readonly LineCars[] {
    const { ferries, city } = this.town.flow;
    if (this.known?.of !== ferries) {
      const roads = ({ ferry }: FerryLine) =>
        ferry.landings.every((l) => (city.islands[l.island]?.streets.edges.length ?? 0) > 0);
      const lines = ferries.lines.filter(roads).map((l) => new LineCars(this.town, l));
      this.known = { of: ferries, lines };
    }
    return this.known?.lines ?? [];
  }
  /** One that stands on deck with its driver in it: nobody gets out, and it is never tidied up. */
  keeps(car: Loose): boolean {
    return this.lines.some((l) => l.keeps(car));
  }
  /** How many wait at each landing of the first line, and how many are on board of each of its ships: for the tests. */
  get counts(): LineCars["counts"] {
    return this.lines[0]?.counts ?? { waits: [0, 0], aboard: [] };
  }
  /** Once in every step of the traffic. */
  tick() {
    const { town } = this;
    const { flow } = town;
    if (flow.ferries.many === 0) return;
    for (const line of this.lines) line.tick();
    for (const w of [...flow.people.walkers]) if (w.low > 1) this.staysAboard(w);
  }

  /** Somebody who was thrown out of their car on deck. At sea there is nowhere to go, and at a landing they walk off over the ramp. */
  private staysAboard(w: Walker) {
    const { town } = this;
    const { flow } = town;
    const on = town.systems.ships.onFerry(w.x, w.y, w.low);
    if (!on || w.state === "fly" || w.state === "lie") return;
    const s = on.car;
    const open = town.systems.ships.downs(on).map((down) => down > 0.9);
    const [a, b] = onDeckFrom(s, w.x, w.y);
    const edge = CRAFT.long / 2 - 0.8;
    const [least, most] = [open[0] ? -Infinity : -edge, open[1] ? Infinity : edge];
    const { half } = LANES;
    const [x, y] = [Math.max(least, Math.min(most, a)), Math.max(-half, Math.min(half, b))];
    if (x !== a || y !== b) [w.x, w.y] = onMapFrom(s, x, y);
    const waits = w.state === "stand" && w.left > WAITS;
    if (open[0] || open[1]) {
      if (waits) flow.people.lands(w);
    } else if (!waits && STROLLS.has(w.state)) [w.state, w.left, w.v] = ["stand", WAITS * 2, 0];
  }
}

/** Those of one line. */
class LineCars {
  private readonly sides: readonly [Side, Side] = [side(), side()];
  private readonly ships = new Map<number, Ship>();

  constructor(
    private readonly town: Town,
    private readonly line: FerryLine,
  ) {}

  private get flow(): Flow {
    return this.town.flow;
  }
  /** One that stands on deck with its driver in it: nobody gets out, and it is never tidied up. */
  keeps(car: Loose): boolean {
    for (const { aboard } of this.ships.values()) {
      if (aboard.some((o) => o.car === car)) return this.isOurs(car);
    }
    return false;
  }
  /** How many wait at a landing, and how many are on board of each ship: for the tests. */
  get counts(): { waits: [number, number]; aboard: number[] } {
    const waits = this.sides.map((s) => s.queue.length) as [number, number];
    return { waits, aboard: [...this.ships.values()].map((s) => s.aboard.length) };
  }

  tick() {
    const { flow, town, line } = this;
    for (const [e, l] of line.ferry.landings.entries()) {
      const s = this.sides[e] as Side;
      const was = s.near;
      s.near = flow.cars > 0 && (town.closest(l.x, l.y)?.far ?? Infinity) < LANDS;
      if (s.near && !was) s.gateway = null;
      if (s.near) this.lines(e === 0 ? 0 : 1, s);
      else [s.queue, s.leaves] = [[], []];
    }
    for (const s of line.all(flow.now)) this.sails(s);
    for (const n of flow.ferries.taken) if (line.has(n)) this.stolen(n);
  }

  /**
   * Somebody took the wheel of this one. Whoever sits in a car on it stays there and hopes for the best. When it burns they get out, and
   * when it goes down they jump.
   */
  private stolen(n: number) {
    const { town, flow } = this;
    const ship = this.ships.get(n);
    if (!ship) return;
    ship.trip = "";
    ship.aboard = ship.aboard.filter(({ car }) => this.isOurs(car));
    const it = town.systems.ships.stolenOne(n);
    if (!it) {
      for (const { car } of ship.aboard) town.remove(car);
      ship.aboard = [];
      return;
    }
    if (it.damage < 100 && it.fuse === Infinity) return;
    for (const { car } of ship.aboard) [car.scared, car.next] = [true, 0.2 + car.dice];
    for (const w of [...flow.people.walkers]) {
      const [a, b] = onDeckFrom(it, w.x, w.y);
      if (w.low < 0.5 || Math.abs(a) > CRAFT.long / 2 || Math.abs(b) > CRAFT.wide / 2) continue;
      if (w.hurt || !isSinking(it)) continue;
      town.flash("plunge", w.x, w.y);
      flow.people.leave(w);
    }
  }

  // --- At a landing ---

  /** How many want to go with the ship that leaves then: the same ones on every device, fewer at night. */
  private wants(trip: string): number {
    const { hour } = this.flow;
    const roll = unit(hash(this.flow.city.thingSeed, 496, hashText(trip), 1));
    const busy = hour < 6 || hour >= 22 ? 0.35 : 1;
    return Math.min(MOST, Math.round((2 + roll * 4.4) * busy));
  }
  private lines(e: 0 | 1, s: Side) {
    const { flow } = this;
    const l = this.line.ferry.landings[e];
    const isNew = s.gateway === null;
    s.gateway ??= gatewayOf(flow, l);
    const { gateway } = s;
    if (!gateway) return;
    const lives = ({ b }: { b: Body }) => flow.bodies.includes(b);
    s.queue = s.queue.filter(lives);
    s.leaves = s.leaves.filter((v) => lives(v) && this.goesOff(v, gateway));
    for (const w of s.queue) this.drivesOn(w);
    const trip = this.nextTrip(e);
    const many = this.wants(trip);
    // In front of a lane there is never a hole: who comes later cannot get past.
    const waiting = s.queue.filter((w) => !w.goes);
    if (waiting.length >= many) return;
    const slot = SLOTS.find((o) => {
      const before = waiting.filter((w) => w.slot.lane === o.lane).map((w) => w.slot.row);
      return before.every((row) => row < o.row) && before.length === o.row;
    });
    const own = slot && gateway.on.find((o) => isSame(o.slot, slot));
    if (!own || !slot) return;
    const { line, waits, foot, parks } = own;
    const add = (b: Body, start: number) => {
      const spots = { waits: start + waits, foot: start + foot, parks: start + parks };
      s.queue.push({ b, slot, start, ...spots, top: b.top, goes: false });
      s.next = flow.now + NEXT_ON;
    };
    // They stood there already when somebody comes along.
    const spot = line.locate(waits, { x: 0, y: 0 });
    if (isNew || !within(flow.view, spot.x, spot.y, 40)) {
      if (!flow.isFree(null, line, waits - 3, waits + 3)) return;
      add(flow.joins(this.somebody(trip, waiting.length), line, waits, null), 0);
      if (isNew) this.lines(e, s);
      return;
    }
    if (flow.now < s.next) return;
    for (const b of flow.bodies) {
      const fits = b.kind === "car" && b.vehicle && b.long <= LONG && !b.trailer && b.id >= 0;
      if (!fits || b.stop !== null || b.halt !== null) continue;
      const start = flow.turnOff(b, gateway.lane, gateway.out, line);
      if (start !== null) return add(b, start);
    }
    // Nobody comes by. Then one is sent, from where nobody looks.
    if (flow.now < s.next + 4) return;
    for (let at = gateway.out - 40; at > 8; at -= 12) {
      if (!flow.unseen(gateway.lane, at, 5)) continue;
      const b = flow.joins(this.somebody(trip, waiting.length), gateway.lane, at, null);
      b.v = 6;
      const start = flow.turnOff(b, gateway.lane, gateway.out, line);
      if (start !== null) add(b, start);
      return;
    }
  }
  /** A car as they drive in that part of the city. */
  private somebody(trip: string, n: number) {
    const { flow } = this;
    const roll = (question: number) =>
      unit(hash(flow.city.thingSeed, 497 + question, hashText(trip), n));
    const [l] = this.line.ferry.landings;
    const zone = flow.finder.zoneAt(...l.gate) ?? "suburbs";
    const vehicle = trafficIn(zone, LONG, flow.hour, [roll(0), roll(1)]);
    return { vehicle, colour: colourOf(vehicle, roll(2)), dice: roll(3) };
  }

  /** Slowly in the drive, to its place in the lane, and when it may from there to its place on deck. */
  private drivesOn(w: Waiting) {
    const { b, start, waits, parks, goes } = w;
    const before = Math.max(0, start - b.s - b.long / 2);
    b.top = Math.min(w.top, Math.sqrt(SLOW * SLOW + 2 * BRAKE * before));
    b.halt = goes ? parks : waits;
  }
  /** Off the deck, down the drive, and into the traffic when there is a gap. False when it is on its way there. */
  private goesOff(v: Leaving, { lane, back }: Gateway): boolean {
    const { b, looks, long } = v;
    if (b.s > long + b.long) {
      b.top = v.top;
      return false;
    }
    b.top = Math.min(v.top, SLOW);
    if (v.goes) return true;
    b.halt = looks - b.long / 2;
    if (b.halt - b.s < 1.5 && this.flow.isFree(b, lane.line, back - 30, back + 8)) {
      [v.goes, b.halt] = [true, null];
    }
    return true;
  }

  // --- The ships ---

  /** One crossing: which ship, to which side, and how often it sailed before. While it lies there it is the one that comes. */
  private tripOf({ n, at, to, left }: Sailing, now = this.flow.now): string {
    const { every, cycle, first } = this.line;
    const then = at === null ? now : now + left + 1;
    const goes = at === null ? to : 1 - at;
    return `${n}:${goes}:${Math.floor((then + (n - first) * every) / cycle)}`;
  }
  /** The next crossing from a landing that somebody can still drive on for. */
  private nextTrip(e: 0 | 1): string {
    const { line } = this;
    const { now } = this.flow;
    const [first, next] = line.leaves(e, now);
    const then = now + (first > TOO_LATE ? first : next) + 1;
    const goes = line.all(then).filter((s) => s.at === null && s.to !== e);
    const [last] = goes.sort((a, b) => b.left - a.left);
    return last ? this.tripOf(last, then) : "";
  }
  /** Still as it stood there: nobody took it, hit it hard or pulled somebody out. */
  private isOurs(car: Loose): boolean {
    const { town } = this;
    const { loose } = town;
    if (!loose.includes(car) || !car.driven || car.aboard.length === 0) return false;
    if (car.damage > 30 || car.fuse !== Infinity || car.flat || car.scared) return false;
    return !town.driverOf(car) && !town.isHeld(car) && !town.systems.drivers.has(car);
  }

  private sails(s: Sailing) {
    const { town } = this;
    const ship = this.ships.get(s.n) ?? { aboard: [], trip: "", next: 0 };
    this.ships.set(s.n, ship);
    ship.aboard = ship.aboard.filter(({ car }) => this.isOurs(car));
    const far = town.closest(s.x, s.y)?.far ?? Infinity;
    if (far > GONE || this.flow.cars <= 0) {
      for (const { car } of ship.aboard) town.remove(car);
      [ship.aboard, ship.trip] = [[], ""];
      return;
    }
    if (s.at === null) this.atSea(s, ship, far);
    else this.lies(s, ship, s.at);
  }
  /** Somebody comes close to it, and then its cars were on it all along. */
  private atSea(s: Sailing, ship: Ship, far: number) {
    const from = this.sides[1 - s.to] as Side;
    this.settle(s, ship, from);
    const trip = this.tripOf(s);
    if (ship.trip !== "" || far > SAILS) return;
    ship.trip = trip;
    this.fill(s, ship, trip);
  }
  private fill(s: Sailing, ship: Ship, trip: string) {
    const { town } = this;
    const to = s.at === null ? s.to : s.at === 0 ? 1 : 0;
    for (const [k, slot] of SLOTS.slice(0, this.wants(trip)).entries()) {
      if (ship.aboard.some((o) => isSame(o.slot, slot))) continue;
      const { a, b } = placeOf(slot, to);
      const [x, y] = onMapFrom(s, a, b);
      // Somebody parked there.
      if (town.loose.some((c) => Math.hypot(c.x - x, c.y - y) < 2.8)) continue;
      const { vehicle, colour, dice } = this.somebody(trip, k);
      const dir = s.dir + (to === 1 ? 0 : Math.PI);
      const car = town.free(vehicle, colour, dice, x, y, dir);
      car.aboard = ridersOf({ id: car.id, dice, vehicle }, "suburbs", this.flow.hour);
      car.h = CRAFT.deck;
      ship.aboard.push({ car, slot, to });
    }
  }
  /** Whoever is on deck when its ramp goes up stands still there, and goes along. */
  private settle(s: Sailing, ship: Ship, from: Side) {
    const { town } = this;
    from.queue = from.queue.filter((w) => {
      if (!w.goes) return true;
      const { b, slot } = w;
      const [a] = onDeckFrom(s, b.x, b.y);
      if (Math.abs(a) > 31 - b.long / 2) return true;
      const car = town.outOfTraffic(b);
      if (!car) return false;
      [car.vx, car.vy, car.h] = [0, 0, CRAFT.deck];
      ship.aboard.push({ car, slot, to: s.at === null ? s.to : s.at === 0 ? 1 : 0 });
      return false;
    });
  }

  private lies(s: Sailing, ship: Ship, e: 0 | 1) {
    const { flow } = this;
    const own = this.sides[e] as Side;
    if (!own.near || !own.gateway) return;
    const trip = this.tripOf(s);
    if (ship.trip === "") {
      // Somebody comes along while it lies there. When it leaves soon they are on it by now.
      if (s.left < LAST_ON + 4) this.fill(s, ship, trip);
      ship.trip = trip;
    }
    if (LIES - s.left < RAMP.takes) return;
    // Those that are there stand still as soon as they are on their place.
    for (const w of own.queue) {
      if (!w.goes || w.parks - w.b.s > 0.5 || w.b.v > 0.3) continue;
      const parked = { ...own, queue: [w] };
      this.settle(s, ship, parked);
      own.queue = own.queue.filter((o) => o !== w || parked.queue.length > 0);
    }
    if (s.left < RAMP.takes + 1) {
      this.settle(s, ship, own);
      // Too late for the ramp: it waits before that for the next one.
      for (const w of own.queue) if (w.goes) [w.goes, w.waits] = [false, w.foot];
      for (const o of ship.aboard) if (o.to === e) o.to = null;
      ship.trip = trip;
      return;
    }
    const arrived = ship.aboard.filter((o) => o.to === e);
    if (arrived.length > 0) {
      this.unload(s, ship, own, arrived);
      return;
    }
    // Nobody drives on before the last one is off, and out of the way.
    if (own.leaves.some((v) => v.b.s < v.clear + v.b.long / 2)) return;
    // With little time left they park further back.
    const late = s.left < LAST_ON;
    for (const w of own.queue) {
      if (w.goes || s.left < TOO_LATE || w.waits - w.b.s > 1.2) continue;
      // The one before it in its lane goes first, and somebody can stand in the way.
      const first = own.queue.every(
        (o) => o === w || o.goes || o.slot.lane !== w.slot.lane || o.slot.row > w.slot.row,
      );
      const line = own.gateway.on.find((o) => isSame(o.slot, w.slot))?.line;
      const { b } = w;
      const parks = w.parks - (late ? BACK : 0);
      const free = line && flow.isFree(b, line, parks - w.start - 30, parks - w.start + 3);
      if (first && free) [w.goes, w.parks] = [true, parks];
    }
  }
  private unload(s: Sailing, ship: Ship, own: Side, arrived: Aboard[]) {
    const { flow, town } = this;
    if (flow.now < ship.next || s.left < LAST_OFF) return;
    // Whoever is closest to the ramp goes first.
    const all = arrived.flatMap((o) => {
      const way = own.gateway?.off[o.slot.lane];
      return way ? [{ o, way, at: way.line.nearest(o.car.x, o.car.y) }] : [];
    });
    const [first] = all.sort((p, q) => q.at.s - p.at.s);
    if (!first || !own.gateway) return;
    const { o: next, way, at } = first;
    const { car } = next;
    // Pushed aside: it stays where it is.
    if (at.off > 1.2) {
      next.to = null;
      return;
    }
    const { vehicle, colour, dice } = car;
    town.remove(car);
    const { lane, back } = own.gateway;
    const b = flow.joins({ vehicle, colour, dice }, way.line, at.s, { lane, back });
    const { looks, clear, line } = way;
    own.leaves.push({ b, looks, clear, long: line.long, top: b.top, goes: false });
    ship.aboard = ship.aboard.filter((o) => o !== next);
    ship.next = flow.now + NEXT_OFF;
  }
}
