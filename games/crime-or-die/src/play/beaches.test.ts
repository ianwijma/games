/** Beaches: which kind lies where, what is on them, and what you bump into, break and drive through there. */
import { describe, expect, test, vi } from "vitest";
import { fieldsOf } from "../draw/bays";
import { bayMesh } from "../draw/beaches";
import { POINT } from "../draw/ground/triangles";
import { HANDS_OFF, STEP, speedOf } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import {
  type Bay,
  type BeachKind,
  bayAt,
  baysOf,
  inDunes,
  isOffBeach,
  isOffCourt,
} from "../map/beaches";
import { finderOf } from "../map/finder";
import { bulkOf, type Flotsam, flotsamOf } from "../map/flotsam";
import { makeCity } from "../map/generate";
import { PRESETS } from "../map/presets";
import { defaults } from "../map/settings";
import { pieceOf } from "../map/shore";
import { type City, FIELD_STRIDE, type Island, SPORT, SPOT, SPOT_STRIDE } from "../map/types";
import { Carts } from "../shops/carts";
import { Flow } from "../traffic/flow";
import { Ground } from "./ground";
import { type Wish, World } from "./world";

// One of them makes the city of every preset, and that takes long on a busy machine.
vi.setConfig({ testTimeout: 180_000 });
const cityOf = (name: string): City =>
  makeCity({ ...defaults(), ...PRESETS.find((p) => p.name === name)?.settings });
const city = cityOf("Safari coast");
const bays = baysOf(city);
const isle = (bay: Bay) => city.islands[bay.island] as Island;
const ofKind = (kind: BeachKind) => bays.filter((b) => b.kind === kind);
const all = bays.flatMap((bay) => flotsamOf(city, bay));

describe("which beach lies where", () => {
  test("a city with five beaches has every kind, and any city with a beach has one with towels", () => {
    for (const { name } of PRESETS) {
      const made = cityOf(name);
      // Those of an island without a bridge do not count.
      const own = baysOf(made).filter((b) => !made.islands[b.island]?.far);
      const kinds = new Set(own.map((b) => b.kind));
      if (own.length > 0) expect(kinds.has("towels"), name).toBe(true);
      if (own.length >= 5) expect(kinds.size, name).toBe(4);
    }
  });

  test("the same city always has the same ones, with the same things on them", () => {
    const again = cityOf("Safari coast");
    expect(baysOf(again)).toEqual(bays);
    expect(baysOf(again).flatMap((b) => flotsamOf(again, b))).toEqual(all);
    expect(new Set(all.map((f) => f.key)).size).toBe(all.length);
  });

  test("a spot on a beach is found again, with how far it is from the water", () => {
    for (const bay of bays) {
      for (const i of bay.points.slice(3, -3)) {
        const [p, q] = [pieceOf(isle(bay), i), pieceOf(isle(bay), i + 1)];
        for (const part of [0.02, 0.5, 0.97]) {
          // Halfway between two points of the shore.
          const [a, b] = [p.at(p.deep * part), q.at(q.deep * part)];
          const at = bayAt(city, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
          expect(at?.bay.seed).toBe(bay.seed);
          expect(Math.abs((at?.inland ?? 0) - ((p.deep + q.deep) / 2) * part)).toBeLessThan(3);
        }
      }
    }
  });

  test("nothing of it lies on a street or in a block, and nothing far out at sea", () => {
    const finder = finderOf(city);
    expect(all.length).toBeGreaterThan(3000);
    for (const f of all) {
      expect(finder.blockAt(f.x, f.y)).toBeNull();
      const at = bayAt(city, f.x, f.y);
      if (at) expect(at.inland).toBeLessThan(at.p.deep - 2);
    }
  });

  test("on the new ones nobody lies in the sun, and no court or cart is there", () => {
    const carts = new Carts(city, finderOf(city));
    for (const { spots, spotKind, fields } of city.islands) {
      for (let s = 0; s < spotKind.length; s++) {
        const [x, y] = [spots[s * SPOT_STRIDE] as number, spots[s * SPOT_STRIDE + 1] as number];
        const kind = bayAt(city, x, y)?.bay.kind ?? "towels";
        const gone = isOffBeach(city, spotKind[s] as number, x, y);
        if (kind === "towels") expect(gone).toBe(false);
        else if (spotKind[s] === SPOT.lounger || spotKind[s] === SPOT.palm) expect(gone).toBe(true);
      }
      const courts = (list: Float32Array) => {
        const out: string[] = [];
        for (let f = 0; f < list.length; f += FIELD_STRIDE) {
          if (list[f + 6] !== SPORT.volleyball) continue;
          out.push(bayAt(city, list[f] as number, list[f + 1] as number)?.bay.kind ?? "towels");
        }
        return out;
      };
      const isles = { fields, lots: city.islands[0]?.lots as Island["lots"] };
      const left = courts(fieldsOf(isles, (sport, x, y) => isOffCourt(city, sport, x, y)));
      expect(left).toEqual(courts(fields).filter((kind) => kind === "towels"));
    }
    for (const bay of [...ofKind("wild"), ...ofKind("boats")]) {
      for (const i of bay.points) {
        const [x, y] = pieceOf(isle(bay), i).at(12);
        for (const c of carts.near(x - 9, y - 9, x + 9, y + 9)) {
          expect(["wild", "boats"]).not.toContain(bayAt(city, c.x, c.y)?.bay.kind);
        }
      }
    }
  });

  test("the land behind them is laid in whole triangles", () => {
    const land = bayMesh(city);
    expect(land.length).toBeGreaterThan(0);
    expect(land.length % (POINT * 3)).toBe(0);
  });
});

/** Somebody `off` metres from the middle of something, looking at its long side. Nothing else is there. */
function facing(f: Flotsam, off: number) {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const [nx, ny] = [-f.dy, f.dx];
  const [x, y] = [f.x - nx * off, f.y - ny * off];
  const world = new World(flow, x, y, parkedIn);
  Object.assign(world.hero, { x, y });
  const way = Math.atan2(ny, nx);
  const only = () => {
    const { near } = world;
    near.kerbs = near.kerbs.filter((k) => k.key === f.key);
    near.walls = near.walls.filter((w) => Math.hypot(w.x - f.x, w.y - f.y) < 0.1);
    near.panels = near.panels.filter((p) => p.key === f.key);
  };
  const run = (seconds: number, wish: Partial<Wish>) => {
    for (let t = 0; t < seconds; t += STEP) {
      world.step({ ...HANDS_OFF, run: false, ...wish });
      only();
    }
  };
  const past = (o: { x: number; y: number }) => (o.x - f.x) * nx + (o.y - f.y) * ny;
  const car = (v: number) => {
    const c = world.town.free(vehicleOf("merrow"), [9, 9, 9], 0.5, x, y, 0);
    Object.assign(c, { dir: way, vx: nx * v, vy: ny * v });
    world.hero.car = c;
    return c;
  };
  run(STEP, {});
  return { world, run, past, car, way };
}
const some = (what: Flotsam["what"]): Flotsam => {
  // In the middle of the list, so not on the very edge of a beach. And of the city itself, where the beaches are long.
  const own = all.filter((f) => {
    const isFar = city.islands[Number(f.key.split(":")[1])]?.far;
    return f.what === what && !isFar && (what !== "log" || f.size > 1.2);
  });
  return own[own.length >> 1] as Flotsam;
};

describe("what lies there", () => {
  test("a hut, a boat, a big log and a big stone stop you and your car", () => {
    for (const what of ["hut", "hull", "log"] as const) {
      const f = some(what);
      const half = (bulkOf(f)?.[1] ?? 0) / 2;
      expect(half, what).toBeGreaterThan(0.2);
      const foot = facing(f, half + 2);
      foot.run(3, { toward: foot.way, push: 0.7 });
      expect(foot.past(foot.world.hero), what).toBeLessThan(-half);
      const drive = facing(f, half + 6);
      const car = drive.car(10);
      drive.run(1.2, {});
      expect(drive.past(car), what).toBeLessThan(0);
      expect(drive.world.taken.has(f.key)).toBe(false);
    }
  });

  test("a fence in the dunes and a net stop who walks, and a car goes through", () => {
    for (const what of ["fence", "net"] as const) {
      const f = some(what);
      const foot = facing(f, 1.5);
      foot.run(2, { toward: foot.way, push: 0.7 });
      expect(foot.past(foot.world.hero), what).toBeLessThan(0);
      expect(foot.world.canClimb(), what).toBe(true);
      const drive = facing(f, 6);
      const car = drive.car(12);
      drive.run(1, { gas: 1 });
      expect(drive.past(car), what).toBeGreaterThan(0.5);
      expect(drive.world.taken.has(f.key), what).toBe(true);
    }
  });

  test("crab pots break, and grass is only there to look at", () => {
    const pots = facing(some("pots"), 6);
    pots.car(9);
    pots.run(1, { gas: 1 });
    expect(pots.world.taken.has(some("pots").key)).toBe(true);
    const grass = facing(some("tuft"), 6);
    const car = grass.car(9);
    grass.run(1.5, { gas: 1 });
    expect(grass.past(car)).toBeGreaterThan(0);
    expect([...grass.world.taken].filter((key) => key.startsWith("bay:"))).toEqual([]);
  });

  test("the loose sand of the dunes slows a car down more than the beach before it", () => {
    const ground = new Ground(new Flow(city));
    let seen = 0;
    for (const bay of ofKind("dunes")) {
      for (const i of bay.points.slice(6, -6)) {
        const p = pieceOf(isle(bay), i);
        const [beach, back] = [p.at(p.sand * 0.3), p.at(p.deep - 8)];
        if (p.deep < 30 || !inDunes(city, ...back) || inDunes(city, ...beach)) continue;
        const [a, b] = [ground.at(...beach), ground.at(...back)];
        // A pier or a car park is neither.
        if (a.drag < 2 || b.drag < 2) continue;
        expect(b.drag).toBeGreaterThan(a.drag);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(50);
  });

  test("a car still gets out of the dunes", () => {
    const bay = ofKind("dunes")[0] as Bay;
    const p = pieceOf(isle(bay), bay.points[bay.points.length >> 1] as number);
    const [x, y] = p.at(p.deep - 12);
    const flow = new Flow(city);
    Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
    const world = new World(flow, x, y, parkedIn);
    const car = world.town.free(vehicleOf("merrow"), [9, 9, 9], 0.5, x, y, 0);
    Object.assign(car, { dir: Math.atan2(p.ay, p.ax), vx: 0, vy: 0 });
    world.hero.car = car;
    for (let t = 0; t < 4; t += STEP) {
      world.step({ ...HANDS_OFF, run: false, gas: 1 });
      [world.near.kerbs, world.near.walls, world.near.panels] = [[], [], []];
    }
    expect(speedOf(car)).toBeGreaterThan(4);
  });
});
