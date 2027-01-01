/**
 * A sea of paper, for the tests of a boat race: a square lap, and boats that lie where the test puts them. There is no city and nothing
 * moves by itself, so a whole race takes a moment, and somebody can be exactly where it just counts, or just does not.
 *
 * The boats of the game do sail here, in a simple way: `drives` does what the hands at their wheel want.
 */
import { parked, STEP, speedOf } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { DRIVES } from "../../drive/vehicles/drives";
import type { Vehicle } from "../../drive/vehicles/kind";
import type { Guest } from "../../play/guest";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import type { Town } from "../../play/town";
import { Races } from "./rules";
import type { Course, Mark, Spot } from "./types";

const HALF = Math.SQRT1_2;
/** Round the middle of a square with sides of 200 metres. They leave the line to the east, so every buoy is on their right. */
const mark = (x: number, y: number, inside: number, outside: number): Mark => {
  return {
    x,
    y,
    ux: Math.sign(x - 100) * HALF,
    uy: Math.sign(y - 100) * HALF,
    inside,
    outside,
    long: 200,
  };
};
export const LAP: Course = {
  ...{ start: { x: 0, y: 0 }, dx: 1, dy: 0, long: 800, turn: 1 },
  marks: [
    mark(200, 0, 14, 130),
    mark(200, 200, 14, 130),
    mark(0, 200, 14, 130),
    mark(0, 0, 40, 34),
  ],
};
/** So far past a mark, and so far on its outside. Less than nothing: before it, or on its inside. */
export function past(n: number, metres: number, out = 0): Spot {
  const m = LAP.marks[n % LAP.marks.length] as Mark;
  return { x: m.x + m.ux * out - m.uy * metres, y: m.y + m.uy * out + m.ux * metres };
}

interface Earned {
  who: string | undefined;
  pay: number;
  at: [x: number, y: number];
}

export function paperSea() {
  const [loose, guests, earned]: [Loose[], Guest[], Earned[]] = [[], [], []];
  /** Where it is dry, what lies at a pier, what somebody took from there, and what sails its round. */
  const land: { x: number; y: number; r: number }[] = [];
  const [moored, taken]: [Kerb[], Map<string, unknown>] = [[], new Map()];
  const rounds: object[] = [];
  const asked: Spot[] = [];
  const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
  const town = {
    ...{ now: 100, loose, guests },
    flow: { city: { islands: [] }, time: 0, rounds: { at: () => rounds } },
    stands: { moored, taken, vehicleAt: (k: Kerb) => vehicleOf(k.name ?? "bobber") },
    ground: { wet: (x: number, y: number) => !land.some((l) => between(l, { x, y }) < l.r) },
    free(
      vehicle: Vehicle,
      colour: Loose["colour"],
      dice: number,
      x: number,
      y: number,
      dir: number,
    ) {
      const id = 1 + Math.max(0, ...loose.map((c) => c.id));
      const car = {
        ...parked(vehicle, x, y, dir),
        id,
        colour,
        dice,
        h: 0,
        driven: false,
        aboard: [],
      };
      loose.push(car as unknown as Loose);
      return car as unknown as Loose;
    },
    remove: (car: Loose) => void loose.splice(loose.indexOf(car), 1),
    driverOf: (car: Loose) => guests.find((g) => g.hero.car === car) ?? null,
    closest(x: number, y: number) {
      asked.push({ x, y });
      const all = guests.map((guest) => ({ guest, far: between(guest.hero, { x, y }) }));
      return all.sort((a, b) => a.far - b.far)[0] ?? null;
    },
    earn: (who: Guest, pay: number, x: number, y: number) => {
      earned.push({ who: who.id, pay, at: [x, y] });
    },
  };
  const races = new Races(town as unknown as Town);
  const lap: { now: Course | null } = { now: LAP };
  Object.defineProperty(races, "course", { get: () => lap.now });

  /** Somebody at the wheel of a boat that lies still. In the middle of the ring when nothing else is said. */
  const joins = (id: string, name = "splashback", at: Partial<Spot> = {}) => {
    const { x, y } = { ...LAP.start, ...at };
    const boat = town.free(vehicleOf(name), [200, 60, 50], 0.4, x, y, 0);
    const hero = { car: boat as Loose | null, x, y };
    const guest = { id, hero } as unknown as Guest;
    guests.push(guest);
    /** They lie somewhere else from now on. */
    const lies = (to: Spot) => {
      Object.assign(boat, { x: to.x, y: to.y });
      Object.assign(hero, { x: to.x, y: to.y });
    };
    return { guest, boat, hero, lies, sees: () => races.sight(guest) };
  };
  /** One step. `drives`: the boats of the game sail. */
  const step = (drives = false) => {
    town.now += STEP;
    races.step();
    if (!drives) return;
    for (const c of loose.filter((one) => races.has(one))) {
      const { gas, brake, turn } = races.wishOf(c);
      const goal = brake > 0 ? 0 : gas * DRIVES[c.vehicle.drive].top;
      const v = speedOf(c) + (goal - speedOf(c)) * 0.03;
      c.dir += turn * 0.03;
      Object.assign(c, { vx: Math.cos(c.dir) * v, vy: Math.sin(c.dir) * v });
      Object.assign(c, { x: c.x + c.vx * STEP, y: c.y + c.vy * STEP });
    }
  };
  /** So many seconds, to the step. */
  const run = (seconds: number, drives = false) => {
    for (let k = Math.round(seconds / STEP); k > 0; k--) step(drives);
  };
  /** The boats of the game that are in it now, or that sail off. */
  const rivals = () => loose.filter((c) => races.has(c));
  /** Past the next so many marks, one look at a time, from right before each to right behind it. */
  const passes = (who: ReturnType<typeof joins>, many: number, out = 0) => {
    for (let k = 0; k < many; k++) {
      const next = who.sees()?.next ?? 0;
      who.lies(past(next, -1, out));
      run(0.1);
      who.lies(past(next, 1, out));
      run(0.1);
    }
  };
  return {
    ...{ town, races, joins, step, run, rivals, passes, lap },
    ...{ loose, guests, earned, land, moored, taken, rounds, asked },
  };
}
