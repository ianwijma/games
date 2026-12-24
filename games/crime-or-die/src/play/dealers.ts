/**
 * Who buys what you stole, in the harbour: a crane that puts cars on a ship, a press that turns any wreck
 * into a cube, and a shed that takes lorries and machines with all that is on them. Each has a mat on the
 * ground you drive on to. No screen in here. The prices are a first try.
 */
import type { Vehicle } from "../drive/vehicles";
import { type City, holds, PATH, polyAt, SPOT, SPOT_STRIDE } from "../map/index";
import type { Machine, Works } from "../traffic/works";
import type { Loose } from "./world";

export type Dealer = "export" | "press" | "loads";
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
}
/** Something that is being taken away now. */
export interface Deal {
  pad: Pad;
  car: Loose;
  t: number;
  /** For the press: metres between its jaws. */
  gap: number;
}

const NAMES: Record<Dealer, readonly [name: string, slogan: string]> = {
  export: ["Overseas & Out of Sight", "One way. No questions. Sea view."],
  press: ["Cube Your Enthusiasm", "Bring a car. Leave with a paperweight."],
  loads: ["Fell Off a Lorry Ltd", "So did the lorry."],
};
/** Metres between two of the same, at least, and the most of them on an island. */
const [APART, MOST] = [420, 3];
/** Metres from the middle of a crane to its mat, and from the middle of a shed. */
const [BEHIND, BESIDE] = [-19.5, 21];
/** How far from its middle a mat still counts, in metres. */
export const MAT = 3.4;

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
/** What a car brings in the press, whatever it was. */
const SCRAP = 90;
/** The next one of the same kind brings less, down to a third. */
const [LESS, LEAST] = [0.8, 0.34];

/** Seconds of each part of the crane's work: down to the car, up, out to sea, down, and back. */
const [HOOKS, LIFTS, SEA, ABOARD] = [2.5, 5.5, 10, 13];
const [HIGH, SHIP, ROOF] = [19, 24, 7];
/** The press closes, and the cube comes out. The shed swallows a lorry. */
export const [CLOSE, CUBE] = [2.6, 4.2];
const SWALLOW = 5;

export class Dealers {
  private pads: Pad[] | null = null;
  now: Deal | null = null;
  /** How many of each vehicle they sold already. */
  readonly sold = new Map<string, number>();
  /** Cubes that lie beside a press, with their colour. */
  readonly cubes: { x: number; y: number; colour: Loose["colour"]; turn: number }[] = [];

  constructor(
    private readonly city: City,
    private readonly works: Works,
    private readonly time: () => number,
  ) {}

  /** Another day: they are done with everything, and want a bit more of what they had enough of (row 143). */
  overnight() {
    this.now = null;
    this.cubes.length = 0;
    for (const [name, times] of this.sold) {
      if (times > 1) this.sold.set(name, times - 1);
      else this.sold.delete(name);
    }
  }

  /** Where they all are. Worked out when somebody asks for the first time. */
  get all(): readonly Pad[] {
    if (this.pads) return this.pads;
    const { works, city } = this;
    const out: Pad[] = [];
    const add = (what: Dealer, x: number, y: number, dx: number, dy: number, crane?: Machine) => {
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
    this.pads = out;
    return out;
  }

  /** The mat a car stands on. */
  at(car: Loose): Pad | null {
    if (Math.abs(car.h) > 1) return null;
    return this.all.find((p) => Math.hypot(p.x - car.x, p.y - car.y) < MAT) ?? null;
  }

  /** What they pay for it, or why they do not want it. */
  offer(pad: Pad, car: Loose): { price: number } | { no: string } {
    const { vehicle, damage } = car;
    if (pad.what === "press") return { price: this.less(vehicle, SCRAP) };
    const heavy = isHeavy(vehicle);
    if (pad.what === "loads" && !heavy) return { no: "They only take lorries, vans and machines" };
    if (pad.what === "export" && heavy) return { no: "Too heavy for the ship" };
    if (damage >= DENTED) return { no: "Too dented. Try the press" };
    const load = car.trailer ? 1.5 : 1;
    const whole = (WORTH[vehicle.worth] * (heavy ? 1.3 : 1) * load * (100 - damage)) / 100;
    return { price: this.less(vehicle, whole) };
  }
  private less(v: Vehicle, price: number): number {
    const part = Math.max(LEAST, LESS ** (this.sold.get(v.name) ?? 0));
    return Math.max(10, Math.round((price * part) / 10) * 10);
  }

  start(pad: Pad, car: Loose) {
    const { name } = car.vehicle;
    this.sold.set(name, (this.sold.get(name) ?? 0) + 1);
    this.now = { pad, car, t: 0, gap: 7 };
    Object.assign(car, { vx: 0, vy: 0, spin: 0, wild: false });
  }

  /** What they have in their hands stands still for everybody else. */
  has = (car: Loose): boolean => this.now?.car === car;

  /** One step of the work. True when the car is gone for good. */
  step(dt: number): boolean {
    const { now: d } = this;
    if (!d) return false;
    d.t += dt;
    const { pad, car, t } = d;
    if (pad.what === "export") return this.ship(d);
    if (pad.what === "loads") {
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
      if (t < SWALLOW) return false;
      this.now = null;
      return true;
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
    this.now = null;
    return true;
  }

  private ship({ pad, car, t }: Deal): boolean {
    const crane = pad.crane as Machine;
    const { works } = this;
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
    works.mine.set(crane.key, { hook: { turn: 0, out, high, load: null }, left: this.time() });
    this.now = null;
    return true;
  }
}

const rank = (m: Machine) => (m.job === "alone" ? 0 : 1);
/** A dealer of another kind may be twice as close. */
const half = (x: number, y: number) => (p: Pad) => ({
  x: x + (p.x - x) * 2,
  y: y + (p.y - y) * 2,
});
