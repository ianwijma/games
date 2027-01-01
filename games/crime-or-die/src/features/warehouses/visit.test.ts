/** Warehouses you walk into, and their big door: see docs/crime-or-die/warehouses.md. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { actionsOf, wanted } from "../../play/actions";
import { PLAIN } from "../../play/testspot";
import type { Wish } from "../../play/wish";
import { World } from "../../play/world";
import { roomOf } from "../../shops/floors";
import { type Breaks, piecesOf } from "../../shops/pieces";
import type { Depot } from "../../shops/roomparts";
import type { Rect } from "../../shops/spots";
import type { Unit } from "../../shops/unit";
import { inUnit, onMapOf } from "../../shops/units";
import { warehousesOf } from "../../shops/warehouse";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const rides = Rides.of(city);
const ALL = warehousesOf(city);
const HALL = ALL[0] as Unit;
const depotOf = (u: Unit) => roomOf(u).halls?.depot as Depot;
const meets = (p: Rect, q: Rect) => p.a0 < q.a1 && p.a1 > q.a0 && p.b0 < q.b1 && p.b1 > q.b0;

/** Somebody before the front of this one, so many metres out of its big door. */
function begin(u = HALL, breaks: Breaks = "walls") {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const [x, y] = onMapOf(u, depotOf(u).chain.a, -3);
  let world: World | null = null;
  const look = () => {
    const at = world?.hero ?? { x, y };
    return { x0: at.x - 60, y0: at.y - 45, x1: at.x + 60, y1: at.y + 45 };
  };
  flow.advance(100, look());
  world = new World(flow, x, y, parkedIn);
  world.town.police.strength = "off";
  world.town.breaks = breaks;
  const me = world;
  let now = 100;
  const run = (seconds: number, wish: Partial<Wish> = {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look());
      me.step({ ...HANDS_OFF, run: false, ...wish });
    }
  };
  run(0.3);
  /** On their feet in there. */
  const stands = (a: number, b: number) => {
    const [px, py] = onMapOf(u, a, b);
    Object.assign(me.hero, { x: px, y: py, v: 0 });
    me.inside = me.shops.get(u.key) ?? null;
    run(0.1);
  };
  /** In a car so many metres before the big door, with the nose to it. */
  const drives = (name: string, v: number, far = 9) => {
    const { gate } = depotOf(u);
    const [px, py] = onMapOf(u, (gate.a0 + gate.a1) / 2, -far);
    const dir = Math.atan2(u.ux, -u.uy);
    const car = me.town.free(vehicleOf(name), [200, 200, 200], 0.5, px, py, dir);
    Object.assign(car, { driven: false, vx: Math.cos(dir) * v, vy: Math.sin(dir) * v });
    me.hero.car = car;
    return car;
  };
  return { me, town: me.town, run, stands, drives };
}
const gateOf = (u: Unit) => piecesOf(u, roomOf(u)).filter((p) => p.gate);

describe("the halls", () => {
  test("there are dozens in the industrial area, each with a name and a front that is free", () => {
    expect(ALL.length).toBeGreaterThan(20);
    expect(new Set(ALL.map((u) => u.title.name)).size).toBeGreaterThan(5);
    expect(new Set(ALL.map((u) => u.key)).size).toBe(ALL.length);
  });

  test("a van fits in the lane of every one, and nothing stands on top of something else", () => {
    for (const u of ALL) {
      const room = roomOf(u);
      const { lane, bay, office } = depotOf(u);
      expect(room.things.filter((t) => t.thing === "rack").length, u.key).toBeGreaterThan(4);
      const free = { ...lane, b1: lane.b1 - 1.5 };
      for (const t of room.things) {
        // The forklift may stand at its edge.
        if (t.thing !== "forklift") expect(meets(t, free), `${u.key} ${t.thing}`).toBe(false);
        expect(meets(t, bay), u.key).toBe(false);
        expect(t.a0 > 0.2 && t.a1 < u.wide - 0.2 && t.b1 < u.deep - 0.1, u.key).toBe(true);
        const other = room.things.find((o) => o !== t && meets(t, o));
        expect(other?.thing, `${t.thing} in ${u.key}`).toBeUndefined();
      }
      expect(office.b1 - office.b0).toBeGreaterThan(5);
    }
  });

  test("whoever works there can walk to the front door", () => {
    for (const u of ALL) {
      const room = roomOf(u);
      for (const p of room.halls?.posts ?? []) {
        const way = room.grid.path(p, { a: room.door, b: 1.4 });
        expect(way, `${u.key} from ${p.a.toFixed(1)}, ${p.b.toFixed(1)}`).not.toBeNull();
      }
    }
  });
});

describe("the big door", () => {
  test("is shut from the street, and opens from inside by the chain", () => {
    const { me, town, stands, run } = begin();
    const { chain } = depotOf(HALL);
    expect(me.gateHere()).toBeNull();
    stands(chain.a, chain.b);
    expect(me.inside?.unit.key).toBe(HALL.key);
    expect(wanted(actionsOf(me))?.label).toBe("Open the big door");
    expect(me.use()).toBe(true);
    for (const p of gateOf(HALL)) expect(town.stands.taken.has(p.key)).toBe(true);
    expect(town.stands.isOpen(HALL)).toBe(true);
    expect(me.gateHere()).toBeNull();
    // It costs nothing and pays nothing, and nobody in there runs.
    run(1.2);
    expect(me.score).toBe(250);
    expect(me.inside?.people.every((p) => p.rush === 0)).toBe(true);
  });

  test("open, a van drives in without a scratch", () => {
    const { me, stands, drives, run } = begin();
    const { chain, bay } = depotOf(HALL);
    stands(chain.a, chain.b);
    me.use();
    me.inside = null;
    const car = drives("vaultline", 7);
    run(2.4, { gas: 0.35 });
    const at = inUnit(HALL, car.x, car.y);
    expect(at.b).toBeGreaterThan(bay.b0);
    expect(car.damage).toBe(0);
  });

  test("shut, it takes a crash, and with the setting off not even that", () => {
    const crash = (breaks: Breaks, v: number) => {
      const t = begin(HALL, breaks);
      const car = t.drives("merrow", v);
      t.run(1.6, { gas: v > 8 ? 1 : 0.1 });
      return { deep: inUnit(HALL, car.x, car.y).b, damage: car.damage };
    };
    expect(crash("walls", 5).deep).toBeLessThan(0);
    for (const breaks of ["walls", "windows"] as const) {
      const hard = crash(breaks, 14);
      expect(hard.deep, breaks).toBeGreaterThan(1);
      expect(hard.damage).toBeGreaterThan(15);
    }
    expect(crash("nothing", 14).deep).toBeLessThan(0);
  });
});
