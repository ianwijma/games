/** The job "Snow Day" on the town alone: the van, the guards, the big door, the sacks and the friends of the owner. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Loose } from "../../play/loose";
import { testSpot } from "../../play/testspot";
import { World } from "../../play/world";
import { roomOf } from "../../shops/floors";
import { stuffKey } from "../../shops/pieces";
import type { Depot } from "../../shops/roomparts";
import type { Unit } from "../../shops/unit";
import { inUnit, onMapOf } from "../../shops/units";
import { warehousesOf } from "../../shops/warehouse";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import type { JobSight } from "./types";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const city: City = makeCity(defaults());
const rides = Rides.of(city);
const SPOT = testSpot(city);

/** So many in the crew, and the job goes on. Nobody of them gets hurt unless a test says so. */
function starts(many = 2) {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  let all: World[] = [];
  const look = () => {
    const at = all[0]?.hero ?? SPOT;
    return { x0: at.x - 80, y0: at.y - 60, x1: at.x + 80, y1: at.y + 60 };
  };
  flow.advance(100, look());
  const first = new World(flow, SPOT.x, SPOT.y, parkedIn);
  all = [first];
  for (let k = 1; k < many; k++) {
    all.push(new World(flow, SPOT.x + k, SPOT.y, parkedIn, undefined, undefined, first.town));
  }
  for (const [k, w] of all.entries()) Object.defineProperty(w, "id", { value: `p${k}` });
  const { town } = first;
  town.police.strength = "off";
  let now = 100;
  let tough = true;
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look());
      town.begin();
      for (const w of all) {
        if (tough) w.vitals.health = 100;
        w.move({ ...HANDS_OFF, run: false });
      }
      town.step();
      each?.();
    }
  };
  const { jobs } = town.systems;
  for (const w of all) expect(jobs.join(w, "snow-day")).toBe(true);
  const [a, b] = all as [World, World];
  const sight = (w = a) => jobs.sight(w) as JobSight;
  const [, hx, hy] = sight().marks.find(([what]) => what === "place") as [string, number, number];
  const near = (u: Unit) => Math.hypot(u.x - hx, u.y - hy);
  const [hall] = [...warehousesOf(city)].sort((p, q) => near(p) - near(q)) as [Unit];
  const depot = roomOf(hall).halls?.depot as Depot;
  /** On their feet at a spot in the measures of the hall. */
  const put = (w: World, x: number, y: number) => {
    const [px, py] = onMapOf(hall, x, y);
    Object.assign(w.hero, { x: px, y: py, v: 0, vx: 0, vy: 0, down: 0, z: 0, h: 0, car: null });
  };
  const guards = () => flow.people.walkers.filter((w) => w.hired);
  const van = town.loose.find((c) => c.vehicle.name === "breadbox") as Loose;
  return {
    ...{ all, a, b, town, jobs, run, sight, hall, depot, put, guards, van, flow },
    hurts: () => {
      tough = false;
    },
  };
}
type Setup = ReturnType<typeof starts>;
/** All guards are down, and the door is open. */
function opened(many = 2) {
  const t = starts(many);
  const { chain } = t.depot;
  const there = () => {
    for (const [k, w] of t.all.entries()) t.put(w, chain.a + (k % 2) * 0.8 - 0.4, chain.b);
  };
  for (const w of t.guards()) w.hurt = true;
  t.run(0.4, there);
  for (const w of t.all) t.jobs.does(w, "work", true);
  t.run(4.4, there);
  // Those out of the office too.
  for (const w of t.guards()) w.hurt = true;
  return t;
}
const pilesOf = (t: Setup) => t.sight().piles;

describe("the beginning", () => {
  test("a hall that is shut, a pink van close by, and sacks that all lie in it", () => {
    const t = starts();
    expect(t.jobs.now).toMatchObject({ step: "fetch", total: 14, enough: 8 });
    const far = Math.hypot(t.van.x - SPOT.x, t.van.y - SPOT.y);
    expect(far).toBeGreaterThan(50);
    expect(far).toBeLessThan(400);
    expect(t.town.hasSeat(t.van)).toBe(true);
    // It is a part of the street already, but nobody drives in yet.
    expect(t.town.stands.isOpen(t.hall)).toBe(true);
    expect(t.town.stands.roomIn(t.hall).pieces.some((p) => p.gate)).toBe(true);
    // From the street they only know where it is. In there they see the piles.
    expect(pilesOf(t)).toHaveLength(0);
    t.put(t.a, t.depot.chain.a, -20);
    t.run(0.2);
    expect(pilesOf(t).reduce((n, [, , many]) => n + many, 0)).toBe(14);
    for (const [x, y] of pilesOf(t)) {
      const { a, b } = inUnit(t.hall, x, y);
      expect(a > 1 && a < t.hall.wide - 1 && b > 12 && b < t.hall.deep - 1).toBe(true);
    }
    expect(t.jobs.now?.step).toBe("gate");
  });

  test("there is a launderette to bring it to, and more of everything for more of them", () => {
    const t = starts(4);
    expect(t.jobs.now).toMatchObject({ total: 22, enough: 13 });
    expect(t.guards().length).toBeGreaterThan(4);
    t.a.hero.car = t.van;
    t.run(0.3);
    expect(t.jobs.now?.step).toBe("drive");
  });
});

describe("guards who know of nothing", () => {
  /** One of the two outside, the way they look, and somebody so far before or behind them. */
  const meets = (t: Setup, far: number) => {
    const [w] = t.guards() as [ReturnType<Setup["guards"]>[number]];
    const out = Math.atan2(-t.hall.ux, t.hall.uy);
    return () => {
      Object.assign(t.a.hero, { x: w.x + Math.cos(out) * far, y: w.y + Math.sin(out) * far });
      Object.assign(t.a.hero, { v: 0, down: 0, z: 0, h: 0 });
      t.put(t.b, 10, -60);
    };
  };
  const shoots = (t: Setup) => t.guards().some((w) => w.state === "fight");

  test("see who stands before them, and not who comes along the wall", () => {
    const front = starts();
    front.run(3.2, meets(front, 6));
    expect(shoots(front)).toBe(true);
    const wall = starts();
    // Right against the wall behind them.
    wall.run(3.2, meets(wall, -1.1));
    expect(shoots(wall)).toBe(false);
  });

  test("all know it as soon as one of them does, or when somebody shoots", () => {
    const t = starts();
    t.put(t.a, t.depot.chain.a, -30);
    t.run(1);
    expect(shoots(t)).toBe(false);
    t.town.bang(t.a.hero.x, t.a.hero.y, t.a);
    t.run(0.2);
    // Now it is enough to come into sight, also from behind.
    t.run(2, meets(t, 9));
    expect(shoots(t)).toBe(true);
  });

  test("cannot shoot through a rack, until it is gone, and go home when it is over", () => {
    const t = starts();
    const { lane } = t.depot;
    // Only the one beside the lane is left, between the first two rows.
    const all = t.guards();
    const one = all.find((w) => {
      const { a, b } = inUnit(t.hall, w.x, w.y);
      return b > 0 && b < 10 && a < lane.a0;
    });
    for (const w of all) if (w !== one) w.hurt = true;
    const behind = () => {
      t.put(t.a, lane.a0 - 5, 12.9);
      t.put(t.b, lane.a0 - 5, -60);
    };
    t.town.bang(t.a.hero.x, t.a.hero.y, null);
    t.run(2.5, behind);
    // The others are down, so those in the office came out. They are not part of this.
    for (const w of t.guards()) if (w !== one) w.hurt = true;
    t.run(2.5, behind);
    expect(one?.state).toBe("work");
    const { stands } = t.town;
    for (const o of roomOf(t.hall).things.filter((r) => r.thing === "rack")) {
      stands.take(stuffKey(t.hall, t.hall, o), t.hall.x, t.hall.y);
    }
    t.run(1, behind);
    expect(one?.state).toBe("fight");
    t.jobs.stop();
    expect(t.jobs.now?.phase).toBe("over");
    expect(t.guards().every((w) => !w.duty)).toBe(true);
  });
});

describe("the big door and the sacks", () => {
  test("two on the chain need four seconds, and then everybody hears it", () => {
    const t = starts();
    const reported = vi.spyOn(t.town.police, "reported");
    for (const w of t.guards()) w.hurt = true;
    const { chain } = t.depot;
    const there = () => {
      t.put(t.a, chain.a - 0.4, chain.b);
      t.put(t.b, chain.a + 0.4, chain.b);
    };
    t.run(0.4, there);
    expect(t.sight()).toMatchObject({ can: "work", work: "open the big door" });
    for (const w of t.all) t.jobs.does(w, "work", true);
    t.run(3.2, there);
    const { stands } = t.town;
    const gate = stands.roomIn(t.hall).pieces.filter((p) => p.gate);
    const gone = () => gate.filter((p) => stands.taken.has(p.key)).length;
    expect([t.jobs.now?.step, gone()]).toEqual(["gate", 0]);
    expect(t.sight().part).toBeGreaterThan(0.6);
    t.run(1.2, there);
    expect([t.jobs.now?.step, gone()], "up it goes").toEqual(["load", gate.length]);
    expect(reported).toHaveBeenCalledTimes(1);
    expect(t.sight().can).not.toBe("work");
  });

  test("a sack from a pile goes into the van, and with more than enough the van loses some", () => {
    const t = opened();
    const { van, a } = t;
    const { bay } = t.depot;
    const [vx, vy] = onMapOf(t.hall, (bay.a0 + bay.a1) / 2, (bay.b0 + bay.b1) / 2);
    const dir = Math.atan2(t.hall.ux, -t.hall.uy);
    const still = () => Object.assign(van, { x: vx, y: vy, dir, vx: 0, vy: 0, spin: 0, damage: 0 });
    const brings = () => {
      const [x, y] = pilesOf(t)[0] ?? [0, 0];
      Object.assign(a.hero, { x, y: y + 0.6, v: 0, down: 0 });
      still();
      t.run(0.15, still);
      expect(t.sight().can).toBe("take");
      t.jobs.does(a, "take");
      Object.assign(a.hero, { x: van.x - van.wide / 2 - 0.5, y: van.y });
      const side = { x: vx - Math.sin(dir) * (van.wide / 2 + 0.6), y: vy + Math.cos(dir) * 1.7 };
      Object.assign(a.hero, side);
      t.run(0.15, still);
      expect(t.sight()).toMatchObject({ can: "load", into: "Breadbox" });
      t.jobs.does(a, "load");
    };
    for (let k = 0; k < 8; k++) brings();
    expect(t.sight().loaded).toBe(8);
    const bends = () => {
      a.hero.car = van;
      const [sx, sy] = [Math.cos(van.dir) * 12, Math.sin(van.dir) * 12];
      Object.assign(van, { x: vx, y: vy, vx: sx, vy: sy, spin: 1.2, damage: 0 });
    };
    t.run(4, bends);
    expect(t.sight().loaded, "with enough it shuts").toBe(8);
    a.hero.car = null;
    brings();
    t.run(4, bends);
    expect(t.sight().loaded).toBe(8);
    expect(t.sight().lies.length).toBeGreaterThan(0);
    expect(t.jobs.now?.step).toBe("load");
  });

  test("at the launderette everybody is paid, and when nobody goes back that was it", () => {
    const t = opened();
    const { van, a, b } = t;
    // As if somebody loaded three.
    const [x, y] = pilesOf(t)[0] ?? [0, 0];
    for (let k = 0; k < 3; k++) {
      Object.assign(a.hero, { x, y, v: 0, down: 0 });
      Object.assign(van, { x: x + 3, y, vx: 0, vy: 0, dir: Math.PI / 2 });
      t.run(0.12);
      t.jobs.does(a, "take");
      Object.assign(a.hero, { x: x + 3 - van.wide / 2 - 0.6, y });
      t.run(0.12);
      t.jobs.does(a, "load");
    }
    a.hero.car = van;
    t.run(0.2);
    expect(t.sight().loaded).toBe(3);
    const [, dx, dy] = t.sight().marks.find(([what]) => what === "drop") ?? ["", 0, 0];
    const before = [a.score, b.score];
    const there = () => {
      Object.assign(van, { x: dx, y: dy, vx: 0, vy: 0, spin: 0, damage: 0 });
      Object.assign(b.hero, { x: dx + 4, y: dy, down: 0 });
    };
    t.run(2.5, there);
    expect(t.jobs.now).toMatchObject({ brought: 3, phase: "on" });
    const each = t.jobs.now?.each ?? 0;
    expect(each).toBeGreaterThan(0);
    expect([a.score, b.score].map((n, k) => n - (before[k] ?? 0))).toEqual([each, each]);
    t.run(26, there);
    expect(t.jobs.now?.phase).toBe("over");
  });

  test("friends of the owner come by car, get out and shoot, twice for two of them", () => {
    const t = opened();
    const { gate } = t.depot;
    const mid = (gate.a0 + gate.a1) / 2;
    const there = () => {
      t.put(t.a, mid - 1, 16);
      t.put(t.b, mid + 1, 16);
    };
    const cars = new Set<number>();
    let most = 0;
    t.run(110, () => {
      there();
      for (const c of t.town.loose) if (t.jobs.has(c)) cars.add(c.id);
      most = Math.max(most, t.guards().filter((w) => !w.hurt).length);
    });
    expect(cars.size).toBe(2);
    expect(most).toBeGreaterThanOrEqual(2);
    // Now those cars belong to nobody.
    expect(t.town.loose.some((c) => t.jobs.has(c))).toBe(false);
  });
});
