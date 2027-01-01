/** The job "Ship Happens" on the town alone: the guards on deck, the door, the wheel, rivals, bumps and the quay. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP, type Steering, speedOf } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Loose } from "../../play/loose";
import { JUMPS } from "../../play/shipwreck";
import { testSpot } from "../../play/testspot";
import { HELM, leftOf, SHIP, stacksOf, type Vessel } from "../../play/vessel";
import { World } from "../../play/world";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import type { JobSight } from "./types";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });
const city: City = makeCity(defaults());
const rides = Rides.of(city);
const SPOT = testSpot(city);

function starts(many = 2, of = city, spot = SPOT, ways = rides) {
  const flow = new Flow(of, ways.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  let all: World[] = [];
  const look = () => {
    const at = all[0]?.hero ?? spot;
    return { x0: at.x - 80, y0: at.y - 60, x1: at.x + 80, y1: at.y + 60 };
  };
  flow.advance(100, look());
  const first = new World(flow, spot.x, spot.y, parkedIn);
  all = [first];
  for (let k = 1; k < many; k++) {
    all.push(new World(flow, spot.x + k, spot.y, parkedIn, undefined, undefined, first.town));
  }
  for (const [k, w] of all.entries()) Object.defineProperty(w, "id", { value: `p${k}` });
  const { town } = first;
  town.police.strength = "off";
  const wishes = new Map<World, Partial<Steering> & { help?: boolean }>();
  let now = 100;
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look());
      town.begin();
      for (const w of all) {
        w.vitals.health = 100;
        w.hero.down = 0;
        w.move({ ...HANDS_OFF, run: false, ...wishes.get(w) });
      }
      town.step();
      each?.();
    }
  };
  const { jobs } = town.systems;
  for (const w of all) expect(jobs.join(w, "ship-happens")).toBe(true);
  if (many === 1) jobs.go(first, true);
  const sight = (w = first) => jobs.sight(w) as JobSight;
  run(0.2);
  const [ship] = town.systems.ships.all as [Vessel];
  const mark = (what: string, w = first) => sight(w).marks.find(([k]) => k === what);
  /** On its deck, without the walk. */
  const put = (w: World, a: number, b: number) => {
    const [x, y] = ship.toMap(a, b);
    Object.assign(w.hero, { x, y, h: SHIP.deck, z: 0, vz: 0, swims: false, car: null });
    const inner = w as unknown as { was: { x: number; y: number }; stood: unknown };
    [inner.was, inner.stood] = [{ x, y }, null];
  };
  const guards = () => flow.people.walkers.filter((w) => w.duty && w.hired);
  /** Nobody of them is in the way any more. */
  const clears = () => {
    for (const w of guards()) {
      Object.assign(w, { hurt: true, state: "lie" });
    }
  };
  const [a, b] = all as [World, World];
  return { all, a, b, town, jobs, run, sight, mark, ship, put, guards, clears, wishes, flow };
}

/** With the door open and the first one at the wheel. */
function steers(many = 2) {
  const t = starts(many);
  t.put(t.a, HELM.a, HELM.b);
  t.run(0.2);
  t.clears();
  t.wishes.set(t.a, { help: true });
  t.run(4.5, () => t.clears());
  t.run(4.5, () => t.clears());
  t.wishes.delete(t.a);
  t.run(0.2);
  expect(t.a.getIn()).toBe(true);
  t.run(0.2);
  expect(t.a.hero.car).toBe(t.ship.car);
  return t;
}

describe("getting there", () => {
  test("one ship is the one, and the line says to get a boat first", () => {
    const t = starts();
    expect(t.town.systems.ships.all).toHaveLength(1);
    expect(t.jobs.now).toMatchObject({ phase: "on", total: 8, enough: 5, got: 0 });
    // Twenty minutes, where the others have fourteen. A moment of it is gone already.
    const left = (t.jobs.now?.until ?? 0) - t.town.now;
    expect(Math.abs(left - 1199.8)).toBeLessThan(0.1);
    expect(t.sight().step).toBe("boat");
    const [, x, y] = t.mark("ship") ?? ["", 0, 0];
    expect(Math.hypot(x - t.ship.car.x, y - t.ship.car.y)).toBeLessThan(3);
    // Two boats at a pier, that somebody can step into.
    expect(t.sight().marks.filter(([what]) => what === "goal")).toHaveLength(2);
    // It sails on, also with nobody close by.
    const from = { x: t.ship.car.x, y: t.ship.car.y };
    t.run(12);
    expect(t.town.loose).toContain(t.ship.car);
    const far = Math.hypot(t.ship.car.x - from.x, t.ship.car.y - from.y);
    expect(far).toBeGreaterThan(40);
  });

  test("guards stand on its deck, go along with it, and know of nothing", () => {
    const t = starts();
    const all = t.guards();
    expect(all.length).toBeGreaterThan(2);
    const before = all.map((w) => t.ship.toShip(w.x, w.y));
    t.run(20);
    for (const [k, w] of all.entries()) {
      const [a, b] = t.ship.toShip(w.x, w.y);
      const [pa, pb] = before[k] as [number, number];
      expect(Math.hypot(a - pa, b - pb)).toBeLessThan(1);
      expect(w.low).toBeCloseTo(SHIP.deck, 1);
      expect(w.state).toBe("work");
    }
  });

  test("a shot wakes all of them, and then they come for whoever is there", () => {
    const t = starts();
    t.put(t.a, -49, 9);
    t.run(1);
    t.town.bang(t.a.hero.x, t.a.hero.y, t.a);
    let fights = 0;
    t.run(6, () => {
      fights = Math.max(fights, t.guards().filter((w) => w.state === "fight").length);
    });
    expect(fights).toBeGreaterThan(0);
    expect(t.sight().step).toBe("deck");
  });
});

describe("the wheel", () => {
  test("nobody has it before the door is open: eight seconds, or four with two of them", () => {
    const t = starts();
    t.put(t.a, HELM.a, HELM.b);
    t.put(t.b, HELM.a, HELM.b + 1);
    t.run(0.2);
    t.clears();
    expect(t.a.within()).toBeNull();
    expect(t.sight().can).toBe("work");
    for (const w of t.all) t.wishes.set(w, { help: true });
    t.run(2, () => t.clears());
    expect(t.sight().part).toBeGreaterThan(0.4);
    t.run(2.6, () => t.clears());
    t.wishes.clear();
    t.run(0.2);
    expect(t.jobs.now?.got).toBe(8);
    expect(t.a.within()?.helm).toBe(true);
    expect(t.sight().step).toBe("wheel");
  });

  test("the others come out of the tower when somebody is at the door", () => {
    const t = starts(4);
    t.put(t.a, HELM.a, HELM.b);
    t.run(0.2);
    const first = t.guards().length;
    t.wishes.set(t.a, { help: true });
    t.run(2.5);
    expect(t.guards().length).toBeGreaterThan(first);
  });

  test("whoever steers hears where to, and the others keep rivals off", () => {
    const t = steers();
    t.put(t.b, -47, 8);
    t.run(0.3);
    expect(["steer", "park"]).toContain(t.sight().step);
    expect(t.sight(t.b).step).toBe("watch");
    expect(t.mark("drop")).toBeDefined();
  });

  test("the quay is in water that the ship can reach, and not around the corner", () => {
    const t = steers();
    const [, x, y] = t.mark("drop") ?? ["", 0, 0];
    const { wet } = t.town.ground;
    for (let k = 0; k < 12; k++) {
      const way = (k / 12) * Math.PI * 2;
      expect(wet(x + Math.cos(way) * 40, y + Math.sin(way) * 40)).toBe(true);
    }
    const far = Math.hypot(x - t.ship.car.x, y - t.ship.car.y);
    expect(far).toBeGreaterThan(250);
    expect(far).toBeLessThan(4200);
  });
});

describe("on the way", () => {
  test("rivals come in a fast boat, climb up by a ladder, and shoot", () => {
    const t = steers();
    t.put(t.b, -47, 8);
    t.wishes.set(t.a, { gas: 1 });
    let [came, most] = [false, 0];
    t.run(75, () => {
      if (t.mark("foe")) came = true;
      most = Math.max(most, t.guards().length);
    });
    expect(came).toBe(true);
    expect(most).toBeGreaterThan(1);
    // They stand on the deck, and not in the water.
    for (const w of t.guards()) expect(t.ship.holds(w.x, w.y, 1)).toBe(true);
  });

  test("a hard bump costs one container, and a soft one nothing", () => {
    const t = steers();
    t.town.systems.ships.bumped(t.ship.car as Loose, 1.4);
    t.run(0.3);
    expect(t.jobs.now?.lost).toBe(0);
    t.town.systems.ships.bumped(t.ship.car as Loose, 3);
    t.run(0.3);
    expect(t.jobs.now).toMatchObject({ lost: 1, got: 7 });
    // Scraping along the same quay is still the same bump.
    t.town.systems.ships.bumped(t.ship.car as Loose, 3);
    t.run(0.3);
    expect(t.jobs.now?.lost).toBe(1);
    expect(t.sight().ship).toEqual([(t.ship.car as Loose).id, 1]);
  });

  test("a container that is gone is not on the ship any more", () => {
    const stacks = stacksOf(0.37);
    const count = (gone: number) => {
      const left = leftOf(stacks, gone);
      return stacks.reduce((n, s, k) => n + (left.get(k) ?? s.high), 0);
    };
    for (const n of [0, 1, 5, 13]) expect(count(n)).toBe(count(0) - n);
  });
});

describe("the end", () => {
  test("it only counts when the ship lies still there, and then everybody gets the same", () => {
    const t = steers();
    const [, x, y] = t.mark("drop") ?? ["", 0, 0];
    Object.assign(t.ship.car, { x, y, vx: 5, vy: 0 });
    t.run(0.2);
    expect(t.jobs.now?.brought).toBe(0);
    Object.assign(t.ship.car, { x, y, vx: 0, vy: 0 });
    const before = [t.a.score, t.b.score];
    t.run(5);
    expect(t.jobs.now).toMatchObject({ phase: "over", brought: 8, lost: 0 });
    const each = t.jobs.now?.each ?? 0;
    expect(each).toBeGreaterThan(500);
    expect([t.a.score, t.b.score].map((n, k) => n - (before[k] ?? 0))).toEqual([each, each]);
    // Nobody of the other side walks over the water now.
    expect(t.guards()).toHaveLength(0);
    // And the ship is still theirs to steer.
    expect(t.a.hero.car).toBe(t.ship.car);
    expect(speedOf(t.ship.car)).toBeLessThan(2);
  });

  test("a ship that explodes ends it, and what they brought before still counts (row 486)", () => {
    const t = steers();
    const [, x, y] = t.mark("drop") ?? ["", 0, 0];
    const car = t.ship.car as Loose;
    Object.assign(car, { x, y, vx: 0, vy: 0 });
    t.run(0.9);
    const brought = t.jobs.now?.brought ?? 0;
    expect(brought).toBeGreaterThan(0);
    expect(brought).toBeLessThan(8);
    // It lies with holes in it in oil that burns.
    car.damage = 60;
    t.town.systems.oil.spill(car.x, car.y, 9, { lit: 0 });
    t.run(0.2);
    expect(t.sight().step).toBe("jump");
    expect(car.fuse).toBeGreaterThan(JUMPS - 1);
    const more = t.jobs.now?.brought ?? 0;
    expect(more).toBeLessThan(8);
    // The cranes go on until the bang, so that comes a bit sooner here.
    car.fuse = 0.1;
    t.run(0.3);
    expect(car.damage).toBe(100);
    const now = t.jobs.now;
    expect(now?.phase).toBe("over");
    expect(now?.brought ?? 0).toBeGreaterThanOrEqual(more);
    expect(now?.brought ?? 8).toBeLessThan(8);
    expect(now?.lost).toBe(8 - (now?.brought ?? 0));
    expect(now?.each ?? 0).toBeGreaterThan(0);
    expect(t.guards()).toHaveLength(0);
  });

  test("when everybody leaves the ship behind, that was it", () => {
    const t = steers();
    t.a.leave();
    t.run(0.1);
    for (const w of t.all) Object.assign(w.hero, { x: SPOT.x, y: SPOT.y, h: 0 });
    t.run(48);
    expect(t.jobs.now?.phase ?? "over").toBe("over");
  });

  test("it ends at a real quay with a crane, and there is time enough to get there, in other cities too", () => {
    for (const seed of ["other-37", "other-111"]) {
      const other = makeCity({ ...defaults(), seed });
      const t = starts(2, other, testSpot(other), Rides.of(other));
      expect(t.town.systems.ships.all.length, seed).toBe(1);
      const { quay } = (t.jobs as unknown as { run: { quay: { x: number; y: number } } }).run;
      expect(t.town.ground.wet(quay.x, quay.y), seed).toBe(true);
      const cranes = t.town.systems.dealers.all.filter((p) => p.what === "export");
      const close = cranes.map((p) => Math.hypot(p.x - quay.x, p.y - quay.y));
      expect(Math.min(...close), seed).toBeLessThan(125);
      const far = Math.hypot(quay.x - t.ship.car.x, quay.y - t.ship.car.y);
      expect(far, seed).toBeLessThan(3000);
      expect((t.jobs.now?.until ?? 0) - t.town.now, seed).toBeGreaterThan(1100);
    }
  });
});
