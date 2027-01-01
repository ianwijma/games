/** Fences: what stops you, what you drive through, and what you climb. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP, speedOf } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { around } from "../shops/sides";
import { FENCES, type Fence, fencesOf } from "../traffic/fences";
import { Flow } from "../traffic/flow";
import type { Wish } from "./wish";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity(defaults());
const { all } = fencesOf(city);
const town = around(city);
const built = (x: number, y: number) => town.built(x, y);
type Name = keyof typeof FENCES;

/** Stands `off` metres before the middle of a panel, on open ground on both sides. */
function setUp(name: Name, off: number, room: number) {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const free = (f: Fence, x: number, y: number) =>
    // No house on the way through, nor beside it.
    [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].every((t) =>
      [-1.6, 0, 1.6].every((s) => {
        const [out, along] = [t * room, s];
        return !built(x - f.dy * out + f.dx * along, y + f.dx * out + f.dy * along);
      }),
    ) &&
    [...fencesOf(city).near(x - room, y - room, x + room, y + room)].every((o) => {
      if (o === f) return true;
      const [ex, ey] = [x - o.x, y - o.y];
      const a = Math.max(0, Math.min(o.long, ex * o.dx + ey * o.dy));
      return Math.hypot(ex - o.dx * a, ey - o.dy * a) > room;
    });
  for (const f of all) {
    if (f.kind.name !== name || f.long < 6) continue;
    const at = (Math.floor(f.count / 2) + 0.5) * (f.long / f.count);
    const [x, y] = [f.x + f.dx * at, f.y + f.dy * at];
    if (!free(f, x, y)) continue;
    const [nx, ny] = [-f.dy, f.dx];
    // Inside a block, or with a road on one side. No water, and nothing of a storm drain.
    const sides = [-room, room].map((d) => [x + nx * d, y + ny * d] as const);
    const dry =
      sides.some(([a, b]) => flow.finder.blockAt(a, b)) &&
      sides.every(([a, b]) => flow.finder.zoneAt(a, b) && !flow.hollows.at(a, b));
    if (!dry) continue;
    const look = { x0: x - 40, y0: y - 30, x1: x + 40, y1: y + 30 };
    flow.advance(100, look);
    const world = new World(flow, x, y, parkedIn);
    Object.assign(world.hero, { x: x - nx * off, y: y - ny * off });
    const run = (seconds: number, wish: Partial<Wish>) => {
      for (let t = 0; t < seconds; t += STEP) {
        world.step({ ...HANDS_OFF, run: false, ...wish });
        // Only the fence counts here.
        [world.near.kerbs, world.near.walls] = [[], []];
      }
    };
    /** Metres past the fence. */
    const past = (o: { x: number; y: number }) => (o.x - x) * nx + (o.y - y) * ny;
    const car = (vehicle: string, v: number) => {
      const at = [x - nx * off, y - ny * off] as const;
      const c = world.town.free(vehicleOf(vehicle), [9, 9, 9], 0.5, ...at, 0);
      Object.assign(c, { dir: Math.atan2(ny, nx), vx: nx * v, vy: ny * v });
      world.hero.car = c;
      return c;
    };
    run(STEP, {});
    return { world, run, past, car, way: Math.atan2(ny, nx) };
  }
  throw new Error(`No free ${name}`);
}

describe("fences", () => {
  test("there are many of them, of every kind", () => {
    const names = new Map<string, number>();
    for (const f of all) names.set(f.kind.name, (names.get(f.kind.name) ?? 0) + 1);
    for (const name of ["picket", "hedge", "boards", "wire", "railing"]) {
      expect(names.get(name) ?? 0, name).toBeGreaterThan(40);
    }
  });

  test("a car goes through when it is fast enough, and stops when it is not", () => {
    for (const name of ["picket", "boards", "wire"] as const) {
      const { breaks } = FENCES[name];
      const slow = setUp(name, 4, 7);
      const a = slow.car("merrow", breaks * 0.55);
      slow.run(1.4, {});
      expect(slow.past(a), `${name}, slow`).toBeLessThan(0);
      const fast = setUp(name, 4, 7);
      const b = fast.car("merrow", breaks + 7);
      fast.run(0.7, { gas: 1 });
      expect(fast.past(b), `${name}, fast`).toBeGreaterThan(1);
      expect(speedOf(b)).toBeGreaterThan(3);
      expect([...fast.world.taken].some((k) => k.startsWith("fence:"))).toBe(true);
      expect(fast.world.mess.bits.length).toBeGreaterThan(3);
    }
  });

  test("on foot it stops you, and you climb over only when you ask for it", () => {
    for (const name of ["picket", "wire"] as const) {
      const { world, run, past, way } = setUp(name, 1.2, 5);
      const on = { toward: way, push: 0.7 };
      run(3, on);
      expect(past(world.hero), `${name} without asking`).toBeLessThan(0);
      expect(world.canClimb(), name).toBe(true);
      expect(world.climbOver(), name).toBe(true);
      expect(world.canClimb(), "while climbing").toBe(false);
      expect(world.climbPart).toBe(0);
      let highest = 0;
      let seconds = 0;
      while ((past(world.hero) < 0.3 || world.above > 0) && seconds < 6) {
        run(0.1, on);
        seconds += 0.1;
        highest = Math.max(highest, world.above);
      }
      expect(past(world.hero), name).toBeGreaterThan(0.25);
      expect(highest).toBeGreaterThan(FENCES[name].high * 0.8);
      expect(seconds).toBeGreaterThan(FENCES[name].climb * 0.8);
      run(1, {});
      expect(world.above).toBe(0);
      expect(world.climbPart).toBeNull();
      // Behind it, with your back to it, there is nothing to climb.
      run(0.3, on);
      expect(world.canClimb()).toBe(false);
    }
  });

  test("with a mouse you climb the fence you walk against, wherever you look", () => {
    const { world, run, way } = setUp("picket", 1.2, 5);
    run(3, { toward: way, push: 0.7, aim: way + Math.PI, exact: true });
    expect(Math.cos(Math.atan2(world.hero.dy, world.hero.dx) - way)).toBeCloseTo(-1);
    expect(world.canClimb()).toBe(true);
    expect(world.climbOver()).toBe(true);
  });

  test("walking along it you are not asked to climb", () => {
    const { world, run, past, way } = setUp("boards", 0.6, 5);
    run(0.5, { toward: way + Math.PI / 2, push: 0.7 });
    expect(world.canClimb()).toBe(false);
    expect(world.climbOver()).toBe(false);
    expect(world.above).toBe(0);
    expect(past(world.hero)).toBeLessThan(0);
  });
});
