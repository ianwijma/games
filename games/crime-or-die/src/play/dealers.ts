/**
 * Who buys what you stole. All over the city there are chop shops, for cars and vans. The harbour pays more: a crane
 * that puts cars on a ship, a press that turns any wreck into a cube, and a shed that takes lorries and machines with
 * all that is on them. Each has a mat on the ground you drive on to. At a pier somebody buys boats, with a mat on the water.
 * No screen in here. The prices are a first try.
 */
import { STEP } from "../drive/car";
import { isBoat, type Vehicle } from "../drive/vehicles";
import { holds, polyAt } from "../map/poly";
import { PATH, SPOT, SPOT_STRIDE } from "../map/types";
import type { Machine } from "../traffic/atwork";
import { chopsOf, type Front } from "./chops";
import { docksIn, ON_WATER } from "./docks";
import { placeOf } from "./garage";
import type { Loose } from "./loose";
import type { Town } from "./town";
import { raised } from "./upgrades";
import { NOTHING_WANTED, paysFor, sellsOne, type Wanted, wishFor } from "./wanted";

export type Dealer = "export" | "press" | "loads" | "chop" | "dock";
export interface Pad {
  what: Dealer;
  name: string;
  slogan: string;
  x: number;
  y: number;
  /** Which way the sea or the shed lies. */
  dx: number;
  dy: number;
  /** The crane that does the work. */
  crane: Machine | null;
  /** What a chop shop looks like, and metres from the middle of its mat to the wall. */
  front?: Front;
  wall?: number;
  /** One on the water: where they stand on the pier. */
  foot?: { x: number; y: number };
}
/** Something that is being taken away now. */
export interface Deal {
  pad: Pad;
  car: Loose;
  t: number;
  /** For the press: metres between its jaws. */
  gap: number;
}

type Title = readonly [name: string, slogan: string];
const NAMES: Record<Exclude<Dealer, "chop">, Title> = {
  export: ["Overseas & Out of Sight", "One way. No questions. Sea view."],
  press: ["Cube Your Enthusiasm", "Bring a car. Leave with a paperweight."],
  loads: ["Fell Off a Lorry Ltd", "So did the lorry."],
  dock: ["Finders Keelers", "Whatever floats your loot."],
};
const CHOPS: Record<Front, Title> = {
  parts: ["Spare Me", "Every part belonged to somebody."],
  dads: ["Dad's Other Garage", "Mum does not know about this one."],
  valet: ["Valet Parking", "You get a ticket. You never get the car."],
  den: ["Safehouse Garage", "Drive in. Walk out. Forget about it."],
};
/** Metres between two of the same, at least, and the most of them on an island. */
const [APART, MOST] = [420, 3];
/** Metres from the middle of a crane to its mat, and from the middle of a shed. */
const [BEHIND, BESIDE] = [-19.5, 21];
/** How far from its middle a mat still counts, in metres. */
export const MAT = 3.4;

/** Metres of the longest boat that fits below their cover. */
const HIDES = 20;

const WORTH: Record<Vehicle["worth"], number> = { low: 200, mid: 500, high: 1200 };
const HEAVY = new Set<string>(["truck", "lorry", "coach", "van"]);
const MACHINES = new Set([
  "prongs",
  "boxgrabber",
  "quayhopper",
  "scrabbler",
  "earthmaw",
  "moleclaw",
]);
const isHeavy = (v: Vehicle) => HEAVY.has(v.family) || MACHINES.has(v.name);
/** From this damage on nobody overseas wants it. */
const DENTED = 60;
/** Dollars for one thing out of a yard that is on a truck, at the harbour. */
export const EACH = 80;
/** What a car brings in the press, whatever it was. */
const SCRAP = 90;
/** The next one of the same kind brings less, down to a third. */
const [LESS, LEAST] = [0.8, 0.34];
/** A chop shop is around the corner, so it pays less than the harbour. Its door is so many metres deep. */
const [NEARBY, DOOR] = [0.7, 8.5];

/** Seconds of each part of the crane's work: down to the car, up, out to sea, down, and back. */
const [HOOKS, LIFTS, SEA, ABOARD] = [2.5, 5.5, 10, 13];
const [HIGH, SHIP, ROOF] = [19, 24, 7];
/** The press closes, and the cube comes out. The shed swallows a lorry. */
export const [CLOSE, CUBE] = [2.6, 4.2];
const [SWALLOW, INDOORS] = [5, 3.2];
/** A cover goes over a boat, and a while later it is gone. */
export const [COVERS, GONE] = [2.4, 1.8];

export class Dealers {
  private pads: Pad[] | null = null;
  /** What they are busy with now, at most one on a mat. */
  readonly deals: Deal[] = [];
  /** How many of each vehicle they sold already. */
  readonly sold = new Map<string, number>();
  /** What they are looking for today: see `wanted.ts`. Whoever runs or shows the world says so. */
  wanted: Wanted = NOTHING_WANTED;
  /** How many times the team made a better deal with them: see `upgrades.ts`. */
  better = 0;
  /** Cubes that lie beside a press, with their colour. */
  readonly cubes: { x: number; y: number; colour: Loose["colour"]; turn: number }[] = [];

  constructor(protected readonly town: Town) {}

  /** Hands a car to a buyer. Who still sat in it gets out. Gives back what it pays, or null. */
  sell(car: Loose, pad: Pad): number | null {
    const { town } = this;
    const offer = this.offer(pad, car);
    if ("no" in offer || this.on(pad)) return null;
    while (car.aboard.length > 0) town.letOut(car, true);
    town.putOut(car);
    this.start(pad, car);
    return offer.price;
  }
  /** What is on it is sold, and they keep the truck. Gives back what that pays, or null. */
  unloads(car: Loose, pad: Pad): number | null {
    const price = this.loadOf(pad, car);
    if (price !== null) car.load = 0;
    return price;
  }
  /** Before anybody moves: what they are done with is gone. */
  step() {
    this.trade();
  }
  /** One step of all that they are busy with. A page does this too, in a step of its own. */
  protected trade() {
    const { town } = this;
    for (const { car, pad } of this.goesOn(STEP)) {
      town.remove(car);
      if (pad.what !== "press") continue;
      town.flash("glass", pad.x, pad.y, 2);
      for (const g of town.guests) {
        if (Math.hypot(g.hero.x - pad.x, g.hero.y - pad.y) < 25) g.shake = 0.4;
      }
    }
  }

  /** The next day in the same city: they know what they bought. */
  inherits({ sold }: Dealers) {
    for (const [name, times] of sold) this.sold.set(name, times);
    this.overnight();
  }
  /** Another day: they are done with everything, and want a bit more of what they had enough of (row 143). */
  overnight() {
    this.deals.length = 0;
    this.cubes.length = 0;
    for (const [name, times] of this.sold) {
      if (times > 1) this.sold.set(name, times - 1);
      else this.sold.delete(name);
    }
  }

  /** Where they all are. Worked out when somebody asks for the first time. */
  get all(): readonly Pad[] {
    if (this.pads) return this.pads;
    const { works, city } = this.town.flow;
    const out: Pad[] = [];
    const add = (
      what: keyof typeof NAMES,
      ...[x, y, dx, dy, crane]: [number, number, number, number, Machine?]
    ) => {
      const [name, slogan] = NAMES[what];
      out.push({ what, name, slogan, x, y, dx, dy, crane: crane ?? null });
    };
    const free = (list: readonly { x: number; y: number }[], x: number, y: number) =>
      list.every((p) => Math.hypot(p.x - x, p.y - y) > APART);
    const rails = city.islands.flatMap(({ paths }) =>
      Array.from({ length: paths.kind.length }, (_, i) => i)
        .filter((i) => paths.kind[i] === PATH.ballast)
        .map((i) => polyAt(paths, i)),
    );
    /** Room for the mat, and before it to drive on to it. No water there, and no trains. */
    const room = (x: number, y: number, dx: number, dy: number, but?: Machine) =>
      [0, 6, 12].every((back) => {
        const [px, py] = [x - dx * back, y - dy * back];
        const near = [-3, 0, 3].map((k) => [px - dy * k, py + dx * k] as const);
        const r = back === 0 ? 3.6 : 1.5;
        if (!works.isClear(px, py, r, but)) return false;
        return !near.some(([qx, qy]) => rails.some((shape) => holds(shape, qx, qy)));
      });
    // A crane that works alone is not in the way of the tractors.
    const cranes = works.machines.filter((m) => m.what === "gantry" && !m.grab);
    const ships: Pad[] = [];
    for (const m of [...cranes].sort((p, q) => rank(p) - rank(q))) {
      const [x, y] = [m.x + m.dx * BEHIND, m.y + m.dy * BEHIND];
      if (ships.length >= MOST * 2 || !free(ships, x, y) || !room(x, y, m.dx, m.dy, m)) continue;
      add("export", x, y, m.dx, m.dy, m);
      ships.push(out[out.length - 1] as Pad);
    }
    for (const island of city.islands) {
      const { spots, spotKind } = island;
      const own: Pad[] = [];
      for (let s = 0; s < spotKind.length && own.length < MOST * 2; s++) {
        if (spotKind[s] !== SPOT.hall) continue;
        const at = (k: number) => spots[s * SPOT_STRIDE + k] as number;
        // Presses and sheds in turns, on the side of the shed that is free.
        const what = own.length % 2 === 0 ? "loads" : "press";
        for (const side of [-1, 1]) {
          const [dx, dy] = [-at(3) * side, at(2) * side];
          const [x, y] = [at(0) - dx * BESIDE, at(1) - dy * BESIDE];
          const near = [...own.filter((p) => p.what === what), ...own.slice(-1).map(half(x, y))];
          if (!free(near, x, y) || !room(x, y, dx, dy)) continue;
          add(what, x, y, dx, dy);
          own.push(out[out.length - 1] as Pad);
          break;
        }
      }
    }
    // Every city has a press, also one with a small harbour: then it stands where a shed would be.
    const sheds = out.filter((p) => p.what === "loads");
    if (!out.some((p) => p.what === "press")) {
      const [name, slogan] = NAMES.press;
      Object.assign(sheds[sheds.length - 1] ?? {}, { what: "press", name, slogan });
    }
    const harbour = [...out];
    for (const { front, x, y, dx, dy, wall } of chopsOf(city, works)) {
      if (harbour.some((p) => Math.hypot(p.x - x, p.y - y) < 40)) continue;
      const [name, slogan] = CHOPS[front];
      out.push({ what: "chop", name, slogan, x, y, dx, dy, crane: null, front, wall });
    }
    for (const { x, y, dx, dy, foot } of docksIn(this.town)) {
      const [name, slogan] = NAMES.dock;
      out.push({ what: "dock", name, slogan, x, y, dx, dy, crane: null, foot });
    }
    this.pads = out;
    return out;
  }
  /** What happens on this mat now. */
  on(pad: Pad): Deal | null {
    return this.deals.find((d) => d.pad === pad) ?? null;
  }

  /** The mat a car stands on. */
  at(car: Loose): Pad | null {
    // A boat lies a bit below the street.
    const [floats, reach] = isBoat(car) ? [true, ON_WATER] : [false, MAT];
    if (Math.abs(car.h) > (floats ? 1.6 : 1)) return null;
    const near = (p: Pad) => Math.hypot(p.x - car.x, p.y - car.y) < reach;
    return this.all.find((p) => (p.what === "dock") === floats && near(p)) ?? null;
  }

  /** What they pay for it, or why they do not want it. */
  offer(pad: Pad, car: Loose): { price: number } | { no: string } {
    const { vehicle, damage } = car;
    // Nobody pays twice for the same car (row 109).
    if (placeOf(car.from) >= 0) return { no: "This one is yours. You paid for it" };
    if (pad.what === "press") return { price: this.less(vehicle, SCRAP) };
    const heavy = isHeavy(vehicle);
    const chop = pad.what === "chop";
    if (pad.what === "loads" && !heavy) return { no: "They only take lorries, vans and machines" };
    if (pad.what === "export" && heavy) return { no: "Too heavy for the ship" };
    // A safehouse takes trucks as well (row 398): its door is as deep as the hall behind it.
    if (chop && pad.front !== "den" && (vehicle.long > DOOR || car.trailer)) {
      return { no: "Too big for this door. Try the harbour" };
    }
    if (isBoat(car) && vehicle.long > HIDES) return { no: "Where would they hide that?" };
    if (damage >= DENTED) {
      return { no: pad.what === "dock" ? "It would sink on them" : "Too dented. Try the press" };
    }
    const wish = this.wish(car);
    if (wish !== null) return { price: wish };
    // A boat lies there for the taking, with nobody in it.
    const load = (car.trailer ? 1.5 : 1) * (chop || pad.what === "dock" ? NEARBY : 1);
    const whole = (WORTH[vehicle.worth] * (heavy ? 1.3 : 1) * load * (100 - damage)) / 100;
    return { price: this.less(vehicle, whole) };
  }
  /** What they pay for the supplies on it, without the truck itself (L7). Null: there is nothing on it, or they do not want that. */
  loadOf({ what }: Pad, { load = 0 }: Loose): number | null {
    if (load === 0 || (what !== "loads" && what !== "chop")) return null;
    const price = load * EACH * (what === "chop" ? NEARBY : 1);
    return Math.round(raised(price, this.better) / 10) * 10;
  }
  /** What all of them pay for a car that somebody wants today. Null: nobody asks for this one. */
  wish({ vehicle, damage, from }: Loose): number | null {
    const one = placeOf(from) < 0 ? wishFor(this.wanted, vehicle.name) : undefined;
    return one ? Math.round(raised(paysFor(one, damage), this.better) / 10) * 10 : null;
  }
  private less(v: Vehicle, price: number): number {
    const part = Math.max(LEAST, LESS ** (this.sold.get(v.name) ?? 0));
    return Math.max(10, Math.round(raised(price * part, this.better) / 10) * 10);
  }

  start(pad: Pad, car: Loose) {
    const { name } = car.vehicle;
    // One that somebody wanted is not one too many of its kind.
    if (pad.what !== "press" && wishFor(this.wanted, name)) {
      this.wanted = sellsOne(this.wanted, name);
    } else this.sold.set(name, (this.sold.get(name) ?? 0) + 1);
    this.deals.push({ pad, car, t: 0, gap: 7 });
    Object.assign(car, { vx: 0, vy: 0, spin: 0, wild: false });
  }

  /** What they have in their hands stands still for everybody else. */
  holds(car: Loose): boolean {
    return this.deals.some((d) => d.car === car);
  }

  /** So many seconds of the work. Gives back what is done: those cars are gone for good. */
  goesOn(dt: number): Deal[] {
    const done = this.deals.filter((d) => this.work(d, dt));
    for (const d of done) this.deals.splice(this.deals.indexOf(d), 1);
    return done;
  }
  /** True when it is done. */
  private work(d: Deal, dt: number): boolean {
    d.t += dt;
    const { pad, car, t } = d;
    if (pad.what === "export") return this.ship(d);
    if (pad.what === "dock") {
      // It drifts to the middle, and disappears under a cover. After that nobody has seen a boat.
      const part = Math.min(1, dt * 1.5);
      [car.x, car.y] = [car.x + (pad.x - car.x) * part, car.y + (pad.y - car.y) * part];
      return t >= COVERS + GONE;
    }
    if (pad.what === "loads" || pad.what === "chop") {
      // Somebody drives it in. It is never seen again.
      const away = Math.atan2(pad.dy, pad.dx);
      const turn = Math.atan2(Math.sin(away - car.dir), Math.cos(away - car.dir));
      car.dir += turn * Math.min(1, dt * 2.5);
      const v = Math.min(5, Math.max(0, (t - 0.8) * 3));
      car.x += pad.dx * v * dt;
      car.y += pad.dy * v * dt;
      if (car.trailer) {
        car.trailer.x += pad.dx * v * dt;
        car.trailer.y += pad.dy * v * dt;
      }
      return t >= (pad.what === "chop" && car.vehicle.long <= DOOR ? INDOORS : SWALLOW);
    }
    d.gap = Math.max(1.7, 7 - Math.max(0, t - 0.6) * 2.7);
    if (t < CUBE) return false;
    const k = this.cubes.length;
    const side = 5 + (k % 3) * 1.8;
    this.cubes.push({
      x: pad.x - pad.dy * side - pad.dx * (1 + Math.floor((k % 9) / 3) * 1.8),
      y: pad.y + pad.dx * side - pad.dy * (1 + Math.floor((k % 9) / 3) * 1.8),
      colour: car.colour,
      turn: k * 1.3,
    });
    if (this.cubes.length > 9) this.cubes.shift();
    return true;
  }

  private ship({ pad, car, t }: Deal): boolean {
    const crane = pad.crane as Machine;
    const { flow } = this.town;
    const { works } = flow;
    const top = car.vehicle.high + 0.7;
    const part = (from: number, to: number) => {
      const p = Math.min(1, Math.max(0, (t - from) / (to - from)));
      return p * p * (3 - 2 * p);
    };
    const out = BEHIND + (SHIP - BEHIND) * part(LIFTS - 0.8, SEA);
    const high =
      HIGH -
      (HIGH - top) * (part(0, HOOKS) - part(HOOKS + 0.3, LIFTS)) -
      (HIGH - ROOF) * part(SEA - 0.6, ABOARD);
    works.mine.set(crane.key, { hook: { turn: 0, out, high, load: null }, left: null });
    if (t > HOOKS) {
      car.x = crane.x + crane.dx * out;
      car.y = crane.y + crane.dy * out;
      car.h = Math.max(0, high - top);
      // It turns a bit in the wind, and then along the ship.
      car.dir += Math.sin(t * 1.7) * 0.004;
    }
    if (t < ABOARD) return false;
    works.mine.set(crane.key, { hook: { turn: 0, out, high, load: null }, left: flow.time });
    return true;
  }
}

const rank = (m: Machine) => (m.job === "alone" ? 0 : 1);
/** A dealer of another kind may be twice as close. */
const half = (x: number, y: number) => (p: Pad) => ({
  x: x + (p.x - x) * 2,
  y: y + (p.y - y) * 2,
});
