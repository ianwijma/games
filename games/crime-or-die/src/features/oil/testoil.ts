/**
 * A sea of paper, for the tests of oil that burns: boats, people and piers that lie where the test puts them, and that write down what
 * fire does to them. There is no city and nothing moves by itself, so something can lie just in the flames, or just beside them.
 *
 * Piers, rafts and decks are those of the game. What a ship does when it burns is a feature of its own. The lists here give what the game gives: also what is too far away, as the town only looks up
 * what is about there.
 */
import { parked, STEP } from "../../drive/car";
import { ON_ROUND, type Vehicle, vehicleOf } from "../../drive/vehicles";
import type { City } from "../../map/types";
import type { Guest } from "../../play/guest";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import { SYSTEM_CLASSES } from "../../play/systems";
import type { Town } from "../../play/town";
import { Vessel } from "../../play/vessel";
import { type Plank, Planks } from "../../traffic/planks";
import type { Rounder } from "../../traffic/rounds";
import type { Walker } from "../../traffic/walker";
import { Oil } from "./rules";

/** Metres round a spot in which the game also gives what is not asked for: of boats on their round, and of what stands on a block. */
const [ABOUT, BLOCK] = [25, 60] as const;
type Spot = { x: number; y: number };

/** `decks`: wooden piers, each from a corner with its length along and its width across, and turned. They all stand in the water. */
export function paperSea(
  decks: readonly (Spot & { long: number; wide: number; dir?: number })[] = [],
) {
  /** What happened, in that order. */
  const told: unknown[][] = [];
  const [loose, vessels, walkers, kerbs]: [Loose[], Vessel[], Walker[], Kerb[]] = [[], [], [], []];
  const sails: Rounder[] = [];
  const land: (Spot & { r: number })[] = [];
  const taken = new Set<string>();
  /** Pieces that stand on more than a few posts. */
  const sturdy = new Set<string>();
  const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
  const wet = (x: number, y: number) => !land.some((l) => between(l, { x, y }) < l.r);
  const planks = new Planks(
    { islands: [] } as unknown as City,
    wet,
    decks.map(({ x, y, long, wide, dir = 0 }, k) => {
      const [c, s] = [Math.cos(dir), Math.sin(dir)];
      const corners = [
        [0, 0],
        [long, 0],
        [long, wide],
        [0, wide],
      ].map(([a = 0, b = 0]) => [x + c * a - s * b, y + s * a + c * b] as const);
      const poly = { x: corners.map((p) => p[0]), y: corners.map((p) => p[1]), tag: [0, 0, 0, 0] };
      return [`9:${k}`, poly] as const;
    }),
  );

  const free = (vehicle: Vehicle, x: number, y: number, dir: number): Loose => {
    const own = { id: 1 + loose.length, colour: [200, 60, 50], dice: 0.4, h: -1.1, driven: false };
    const more = { aboard: [], by: null, fuse: Number.POSITIVE_INFINITY };
    const car = { ...parked(vehicle, x, y, dir), ...own, ...more };
    loose.push(car as unknown as Loose);
    return car as unknown as Loose;
  };
  const town = {
    ...{ now: 100, loose, flow: { time: 7, people: { walkers }, rounds: {} } },
    ground: { wet, planks },
    stands: {
      taken,
      kerbsNear: (x: number, y: number) => kerbs.filter((k) => between(k, { x, y }) < BLOCK),
      vehicleAt: (k: Kerb) => vehicleOf(k.name ?? "bobber"),
    },
    systems: {
      ships: {
        // The same two questions as the real one asks.
        under: (x: number, y: number, h: number) =>
          h < 0.2 ? null : (vessels.find((v) => v.carries(h) && v.holds(x, y)) ?? null),
        /** What the fires on a deck cost somebody is up to the ships. Here that is where they stand, in metres of that one. */
        spills: { roasts: (ship: Vessel, x: number, y: number) => ship.toShip(x, y)[0] },
      },
    },
    // Nobody has anything on a hook here.
    isHeld: () => false,
    offRound(r: Rounder) {
      told.push(["offRound", r.id]);
      sails.splice(sails.indexOf(r), 1);
      return free(
        vehicleOf(ON_ROUND[r.boat ?? ""] ?? "splashback"),
        r.x,
        r.y,
        Math.atan2(r.dy, r.dx),
      );
    },
    unpark(k: Kerb) {
      told.push(["unpark", k.key]);
      taken.add(k.key);
      return free(vehicleOf(k.name ?? "bobber"), k.x, k.y, Math.atan2(k.dy, k.dx));
    },
    torch(w: Walker, dx: number, dy: number, by: Guest | null) {
      told.push(["torch", w.id, dx, dy, by]);
    },
  };
  // Those of the game, out of the list: a feature takes nothing from another one. Only what breaks and what holds is up to the test.
  const rafts = Object.assign(new SYSTEM_CLASSES.rafts(town as unknown as Town), {
    isSturdy: (p: Plank) => sturdy.has(p.key),
    splinter(p: Plank, vx: number, vy: number, by: Guest | null) {
      told.push(["splinter", p.key, vx, vy, by]);
      const raft = taken.has(p.key) ? rafts.all.find((r) => r.planks.has(p.key)) : undefined;
      if (raft) {
        raft.planks.delete(p.key);
        if (raft.planks.size === 0) rafts.all.splice(rafts.all.indexOf(raft), 1);
      } else taken.add(p.key);
    },
  });
  Object.assign(town.flow.rounds, {
    at: (now: number, x0: number, y0: number, x1: number, y1: number) => {
      if (now !== town.flow.time) throw new Error("That is another clock");
      const isAbout = ({ x, y }: Spot) =>
        x > x0 - ABOUT && x < x1 + ABOUT && y > y0 - ABOUT && y < y1 + ABOUT;
      return sails.filter(isAbout);
    },
  });
  const oil = new Oil(town as unknown as Town);
  Object.assign(town.systems, { oil, rafts });

  /** One step of all that the oil does, in the order of the game: see `BEFORE` in `play/systems.ts`. The ships leak and burn in between. */
  const step = () => {
    town.now += STEP;
    oil.step(STEP);
    oil.burns();
  };
  return {
    ...{ town, told, loose, walkers, kerbs, sails, land, taken, sturdy, planks, rafts },
    oil,
    step,
    /** That many steps. */
    steps(n: number) {
      for (let k = 0; k < n; k++) step();
    },
    /** What somebody there loses to it, a second. */
    heat: (x: number, y: number, h = 0, inBoat = false) => oil.heat({ x, y, h }, inBoat),
    boat: (name: string, x: number, y: number, dir = 0) => free(vehicleOf(name), x, y, dir),
    /** One with a deck that somebody can stand on. */
    vessel(name: string, x: number, y: number, dir = 0) {
      const car = free(vehicleOf(name), x, y, dir);
      const vessel = new Vessel(car);
      vessels.push(vessel);
      return { car, vessel };
    },
    round(id: string, boat: Rounder["boat"], x: number, y: number, dir = 0) {
      const r = { id, x, y, dx: Math.cos(dir), dy: Math.sin(dir), v: 0, dice: 0.4, boat };
      sails.push({ ...r, tractor: null });
    },
    kerb(key: string, more: Partial<Kerb>) {
      kerbs.push({
        key,
        dx: 1,
        dy: 0,
        dice: 0.4,
        zone: "harbour",
        what: "car",
        h: 0,
        ...more,
      } as Kerb);
    },
    walker(id: number, x: number, y: number, more: Partial<Walker> = {}) {
      walkers.push({ id, x, y, low: 0, indoors: null, ...more } as unknown as Walker);
    },
  };
}
