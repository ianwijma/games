/**
 * Cars and boats that come loose: out of a parking space, out of the traffic, off a field, a yard, a round or a timetable. From then on
 * they are in `town.loose`, each with a number of its own. Also who jumps off a boat, and what of the traffic is close by. No screen.
 */
import { deckOf } from "../../drive/boatseats";
import { hang, parked, type Box } from "../../drive/car";
import { ON_ROUND, TRAMCAR, colourOf, isBoat, type Rgb, type Vehicle, vehicleOf } from "../../drive/vehicles";
import { YARD_FOLK, lookOf, type Look } from "../../people/folk";
import type { Body } from "../../traffic/flow";
import type { Walker } from "../../traffic/people";
import { BODY_OF, planesAt } from "../../traffic/planes";
import { paintOf, type Rounder } from "../../traffic/rounds";
import type { Hauler } from "../../traffic/works";
import { ashore } from "../afloat";
import { TRACTOR, boxesOf } from "../boxes";
import { SWIMS } from "../effects";
import { placeOf } from "../garage";
import type { Guest } from "../guest";
import { aimed } from "../hitlist";
import type { Kerb } from "../kerb";
import { standing, type Loose, type Standing } from "../loose";
import { farmer, matesOn, ridersOf, skipper } from "../riders";
import { whichOf } from "../wanted";
import type { Town } from "../town";

/** Loose cars for every player: the ones that stood still longest go, when nobody is close. */
const MOST_LOOSE = 24;
/** From this hard on, in metres per second, people fall off the deck of a boat that is hit. */
export const FALLS_IN = 2.2;
/** So hard that nobody stays on deck. */
const ALL_OFF = 9;

  /** The next number for a car or a trailer. Two bytes on the wire, so one day it begins again. */
  export function number(town: Town): number {
    const used = (id: number) =>
      town.loose.some((c) => c.id === id) || town.trailers.some((t) => t.id === id);
    do town.made = (town.made % 65535) + 1;
    while (used(town.made));
    return town.made;
  }

  export function free(town: Town, 
    vehicle: Vehicle,
    colour: Rgb,
    dice: number,
    x: number,
    y: number,
    dir: number,
    from = "",
  ): Loose {
    const car = add(town, town.number(), vehicle, colour, dice, x, y, dir, from);
    if (town.loose.length > MOST_LOOSE * Math.max(1, town.guests.length)) {
      const far = town.loose
        .filter((c) => !town.driverOf(c) && !town.police.owns(c) && !town.stays(c))
        .filter((c) => (town.closest(c.x, c.y)?.far ?? Infinity) > 70)
        .sort((a, b) => b.idle - a.idle)[0];
      if (far) town.remove(far);
    }
    return car;
  }
  /** It is never tidied up, also when nobody is around: a part of a job, or somebody paid for it or is looking for it. */
  export function stays(town: Town, car: Loose): boolean {
    if (town.jobs.keeps(car) || town.passengers.has(car)) return true;
    if (car.moor && car.damage < 100 && [...town.moored.values()].includes(car)) return true;
    const { from } = car;
    return car.damage < 100 && (placeOf(from) >= 0 || whichOf(from) >= 0 || aimed(from) >= 0);
  }
  /** A car that was loose before, under the number it had: this town goes on from a save. */
  export function again(town: Town, 
    id: number,
    vehicle: Vehicle,
    state: Pick<Loose, "colour" | "dice" | "from" | "x" | "y" | "dir"> & Partial<Loose>,
  ): Loose {
    const { colour, dice, x, y, dir, from } = state;
    // New ones get other numbers than those that are known somewhere.
    town.made = Math.max(town.made, id);
    const car = Object.assign(add(town, id, vehicle, colour, dice, x, y, dir, from), state);
    car.driven = false;
    if (car.damage >= 100 && car.fuse < 0 && !car.doused) town.kindle(null, car);
    return car;
  }
  /** The same for a trailer that nobody pulls. */
  export function leaveAgain(town: Town, t: Standing) {
    town.made = Math.max(town.made, t.id);
    town.trailers.push(standing(t));
  }
  function add(town: Town, 
    id: number,
    vehicle: Vehicle,
    colour: Rgb,
    dice: number,
    x: number,
    y: number,
    dir: number,
    from: string,
  ): Loose {
    const car: Loose = Object.assign(parked(vehicle, x, y, dir), {
      id,
      from,
      colour,
      dice,
      fuse: Infinity,
      idle: 0,
      aboard: [] as Look[],
      next: 0.9,
      driven: true,
      scared: false,
      wild: false,
      h: 0,
      vh: 0,
      doused: false,
      by: null,
      broke: -9,
      walled: -9,
      mends: 0,
      heft: null,
    });
    town.loose.push(car);
    if (from) town.known.set(from, car);
    return car;
  }
  /** It is gone for good. */
  export function remove(town: Town, car: Loose) {
    const n = town.loose.indexOf(car);
    if (n >= 0) town.loose.splice(n, 1);
    if (town.known.get(car.from) === car) town.known.delete(car.from);
    town.putOut(car);
  }

  /** A parked car that is hit or taken. */
  export function unpark(town: Town, k: Kerb): Loose {
    town.stands.take(k.key, k.x, k.y);
    const { vehicle, colour } = k.name
      ? {
          vehicle: vehicleOf(k.name),
          // The same throw as in `draw/props.ts`.
          colour: colourOf(vehicleOf(k.name), (k.dice * 613 * 7) % 1),
        }
      : town.stands.look(k.zone, k.dice);
    const car = town.free(vehicle, colour, k.dice, k.x, k.y, Math.atan2(k.dy, k.dx), k.key);
    car.h = k.h;
    return car;
  }

  /** Somebody steps on a boat that lies at its pier. It stays tied up there, until somebody has the wheel. */
  export function boards(town: Town, k: Kerb): Loose {
    const boat = town.unpark(k);
    boat.moor = { x: boat.x, y: boat.y, rope: 0 };
    return boat;
  }
  /** What one in the traffic is called, for `Loose.from`. */
  export function refOf(town: Town, b: Body): string {
    return `body:${b.id}`;
  }
  /** A car or a bus out of the traffic. */
  export function outOfTraffic(town: Town, b: Body): Loose | null {
    const { vehicle } = b;
    if (!vehicle) return null;
    town.flow.take(b);
    const dir = Math.atan2(b.dy, b.dx);
    const back = b.trailer ? b.long / 2 - vehicle.long / 2 : 0;
    const [x, y] = [b.x + b.dx * back, b.y + b.dy * back];
    const car = town.free(vehicle, b.colour, b.dice, x, y, dir, town.refOf(b));
    [car.vx, car.vy, car.h] = [b.dx * b.v, b.dy * b.v, b.h];
    if (b.trailer) hang(car, b.trailer, dir);
    // The medics of an ambulance can be out already.
    if (!town.flow.rescue.isOut(b)) {
      const zone = town.flow.finder.zoneAt(b.x, b.y) ?? "suburbs";
      car.aboard = ridersOf(b, zone, town.flow.hour);
    }
    return car;
  }
  /** Something runs into a tram. It never gives way, until it has had enough: then it burns. */
  export function batter(town: Town, b: Body, much: number, by: Guest | null, x: number, y: number) {
    if (much <= 0) return;
    const worn = (town.worn.get(b.id) ?? 0) + much;
    town.worn.set(b.id, worn);
    if (worn < 85) return;
    const far = (c: Loose) => Math.hypot(c.x - x, c.y - y);
    const [hit] = town.derail(b, by).sort((p, q) => far(p) - far(q));
    if (hit) hit.damage = 100;
  }
  /** A tram leaves its rails. Each of its cars is on its own from here on. */
  export function derail(town: Town, b: Body, by: Guest | null): Loose[] {
    town.worn.delete(b.id);
    town.flow.take(b);
    const vehicle = vehicleOf(TRAMCAR);
    const zone = town.flow.finder.zoneAt(b.x, b.y) ?? "suburbs";
    return boxesOf(b)
      .reverse()
      .map((box, k) => {
        const from = k === 0 ? town.refOf(b) : `${town.refOf(b)}:${k}`;
        const car = town.free(vehicle, b.colour, b.dice, box.x, box.y, box.dir, from);
        [car.vx, car.vy, car.h, car.by] = [box.vx, box.vy, b.h, by];
        car.aboard = ridersOf(b, zone, town.flow.hour, vehicle, k);
        car.driven = k === 0;
        return car;
      });
  }

  /** Tractors at work close by. */
  export function tractors(town: Town, x: number, y: number): Rounder[] {
    const all = town.flow.rounds.at(town.flow.time, x - 15, y - 15, x + 15, y + 15);
    return all.filter((r) => r.tractor);
  }
  /** A tractor somebody takes or runs into. The machine behind it stays in the field. */
  export function offField(town: Town, r: Rounder): Loose {
    town.flow.rounds.take(r);
    const from = `field:${r.id}`;
    town.stands.took?.(from, r.x, r.y);
    const dir = Math.atan2(r.dy, r.dx);
    const car = town.free(TRACTOR, colourOf(TRACTOR, r.dice), r.dice, r.x, r.y, dir, from);
    [car.vx, car.vy] = [r.dx * r.v, r.dy * r.v];
    car.aboard = [farmer(r.dice)];
    return car;
  }

  /** Boats on their round close by. Not the big ships: see `ships.ts`. */
  export function floaters(town: Town, x: number, y: number): Rounder[] {
    const { rounds, time } = town.flow;
    const all = rounds.at(time, x - 25, y - 25, x + 25, y + 25);
    return all.filter((r) => r.boat && r.boat !== "boxship");
  }
  /** One that somebody takes or runs into. Whoever steers it sails on, until somebody else has the wheel. */
  export function offRound(town: Town, r: Rounder): Loose {
    const vehicle = vehicleOf(ON_ROUND[r.boat ?? ""] ?? "splashback");
    town.flow.rounds.leave(r);
    const from = `field:${r.id}`;
    town.stands.took?.(from, r.x, r.y);
    const car = town.free(vehicle, paintOf(r), r.dice, r.x, r.y, Math.atan2(r.dy, r.dx), from);
    [car.vx, car.vy] = [r.dx * r.v, r.dy * r.v];
    [car.aboard, car.driven, car.mates] = [[skipper(r.dice)], true, matesOn(vehicle, r.dice)];
    town.ships.sailsOn(car, r);
    return car;
  }
  /** A ferry that somebody takes the wheel of: it leaves its timetable. */
  export function offLine(town: Town, n: number): Loose {
    return town.ships.offLine(n);
  }
  /** Whoever steers a boat steps onto the closest pier, or dives off it. And so does everybody in a car that fell in the water. */
  export function overboard(town: Town, car: Loose): Walker | null {
    const look = car.aboard.shift();
    car.driven = false;
    if (!look) return null;
    const { x, y, dry } = ashore(car, town.ground, () => true);
    if (dry) return town.flow.people.join(x, y, look);
    // Out of a car they come one after the other, and each swims another way.
    town.flash("plunge", x, y, SWIMS + (isBoat(car) ? car.dice : look.dice));
    return null;
  }
  /** Somebody takes a boat with people on deck: they all jump. */
  export function allJump(town: Town, car: Loose) {
    if ((car.mates ?? 0) > 0) town.fallsIn(car, ALL_OFF);
  }

  /**
   * A boat is hit so hard that whoever is not at the wheel or in the cabin falls in the water, and swims off (feedback 302): some
   * of them, or all when it was hard. Off an open boat the skipper too. Only the owner's device says who.
   */
  export function fallsIn(town: Town, car: Loose, hard: number) {
    const all = car.mates ?? 0;
    const deck = deckOf(car.vehicle);
    const stay = hard > FALLS_IN * 2 ? 0 : Math.floor(all / 2);
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    /** Over the closest side, so many metres along the boat. */
    const dives = (a: number, b: number) => {
      const out = Math.sign(b || (hard * 7) % 1 || 1) * (car.wide / 2 + 0.9);
      const [x, y] = [car.x + c * a - s * out, car.y + s * a + c * out];
      town.flash("plunge", x, y, SWIMS + Math.abs((car.dice * 91 + a + b) % 1));
    };
    for (let n = stay; n < all; n++) {
      const at = deck[n];
      if (at) dives(at.a, at.b);
    }
    car.mates = stay;
  }

  /** Tractors and forklifts that go round in a yard close by. */
  export function haulers(town: Town, x: number, y: number): Hauler[] {
    const { works, time } = town.flow;
    return works.haulers(time, x - 22, y - 22, x + 22, y + 22);
  }
  export function outOfYard(town: Town, h: Hauler): Loose {
    town.flow.works.taken.set(h.id, town.flow.time);
    const from = `yard:${h.id}`;
    town.stands.took?.(from, h.x, h.y);
    const v = vehicleOf(h.vehicle);
    const dir = Math.atan2(h.dy, h.dx);
    const car = town.free(v, colourOf(v, h.dice), h.dice, h.x, h.y, dir, from);
    [car.vx, car.vy, car.h] = [h.dx * h.v, h.dy * h.v, h.h];
    if (h.trailer?.load != null) hang(car, "container", Math.atan2(h.trailer.dy, h.trailer.dx));
    car.aboard = [lookOf(YARD_FOLK.checker, Math.floor(h.dice * 1e6))];
    return car;
  }

  /** The bodies of planes on the ground close by that come and go, and how fast they move. */
  export function planes(town: Town, x: number, y: number): Box[] {
    return planesAt(town.flow.city, town.flow.time, [x - 40, y - 40, x + 40, y + 40])
      .filter((p) => p.z < 2)
      .map((p) => {
        const [long, wide] = p.small ? BODY_OF.small : BODY_OF.big;
        const [vx, vy] = [p.dx * p.v, p.dy * p.v];
        const dir = Math.atan2(p.dy, p.dx);
        return { x: p.x, y: p.y, dir, long, wide, vx, vy, spin: 0, mass: 0 };
      });
  }
