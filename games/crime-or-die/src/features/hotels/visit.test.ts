import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Wish } from "../../play/wish";
import { World } from "../../play/world";
import type { Inside } from "../../shops/inside";
import type { Point } from "../../shops/spots";
import { Flow } from "../../traffic/flow";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), "more-centres": "none" });

/** Before the door of the closest hotel with so many floors and a lift, and a way to walk about in it. */
function start(levels: number) {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const world = new World(flow, 0, 0, parkedIn);
  const { hero } = world;
  const all = (world as unknown as { towers: World["malls"] }).towers;
  const unit = all.find((u) => u.mall?.hotel && u.mall.levels >= levels);
  if (!unit) throw new Error("No such hotel");
  const run = (seconds: number, wish: Partial<Wish> = {}) => {
    for (let t = 0; t < seconds; t += STEP) world.step({ ...HANDS_OFF, run: false, ...wish });
  };
  expect(world.visitMall(unit.key)).toBe(true);
  run(0.5);
  const inside = () => {
    if (!world.inside) throw new Error("Not in the hotel");
    return world.inside;
  };
  /** Which way to push to go from here in a direction of the room. */
  const way = (da: number, db: number, push = 1): Partial<Wish> => {
    const [dx, dy] = inside().wayOnMap(da, db);
    return { toward: Math.atan2(dy, dx), push };
  };
  const put = (s: Inside, p: Point) => {
    [hero.x, hero.y] = s.toMap(p.a, p.b);
  };
  return { world, hero, unit, run, inside, way, put };
}

describe("in a hotel", () => {
  test("you walk in from the street, between the shops", () => {
    const { world, hero, unit, run, inside } = start(3);
    expect(world.inside).toBeNull();
    run(4, { toward: Math.atan2(hero.dy, hero.dx), push: 1 });
    expect(inside().unit.key).toBe(unit.key);
    expect(inside().toRoom(hero.x, hero.y).b).toBeGreaterThan(5);
  });

  test("the lift takes you to the floor you choose, and stays where it is", () => {
    const { world, hero, run, inside, put, unit } = start(4);
    const ground = [...world.shops.values()].find((s) => s.unit.key === unit.key) as Inside;
    world.inside = ground;
    const c = ground.room.halls?.cabin;
    if (!c) throw new Error("No lift");
    put(ground, { a: (c.a0 + c.a1) / 2, b: (c.b0 + c.b1) / 2 });
    run(0.1);
    const offer = world.offer()?.goods ?? [];
    expect(offer).toHaveLength((unit.mall?.levels ?? 0) - 1);
    const at = { x: hero.x, y: hero.y };
    const money = world.score;
    expect(world.buy(offer.findIndex((g) => g.name === "Floor 3"))).toBe(true);
    run(0.3);
    expect(world.offer(), "nothing to choose on the way").toBeNull();
    run(5);
    expect(inside().unit.mall?.level).toBe(2);
    expect(Math.hypot(hero.x - at.x, hero.y - at.y)).toBeLessThan(0.2);
    expect(world.score).toBe(money);
    // The floor you are on is not among them now, and the lobby is.
    expect(world.offer()?.goods.map((g) => g.name)).toContain("Lobby");
    expect(world.offer()?.goods.map((g) => g.name)).not.toContain("Floor 3");
  });

  test("stairs only bring you up when you walk", () => {
    const { world, run, inside, put, way, unit } = start(3);
    const ground = [...world.shops.values()].find((s) => s.unit.key === unit.key) as Inside;
    world.inside = ground;
    const [lift] = ground.room.halls?.lifts ?? [];
    if (!lift) throw new Error("No stairs");
    put(ground, { a: lift.a - lift.da * 0.6, b: lift.b });
    for (let k = 0; k < 60 && !world.between; k++) run(STEP, way(lift.da, 0));
    expect(world.between).not.toBeNull();
    run(3);
    expect(inside().unit.mall?.level).toBe(0);
    run(8, way(lift.da, 0));
    expect(world.between).toBeNull();
    expect(inside().unit.mall?.level).toBe(1);
  });

  test("you rent a room, and its door is open for you and no other", () => {
    const { world, run, put, unit } = start(3);
    const ground = [...world.shops.values()].find((s) => s.unit.key === unit.key) as Inside;
    world.inside = ground;
    const pay = ground.room.tills[0]?.pay;
    if (!pay) throw new Error("No desk");
    put(ground, pay);
    run(0.1);
    world.score = 5000;
    const goods = world.offer()?.goods ?? [];
    expect(world.buy(goods.findIndex((g) => g.does === "room"))).toBe(true);
    expect(world.score).toBeLessThan(5000);
    expect(world.place()?.slogan).toMatch(/Your room is \d+, on/);
    expect([...world.rooms.keys.values()]).toEqual(["key"]);
  });

  test("a locked door gives way when you keep pushing, and stays broken", () => {
    const { world, run, inside, put, way, unit } = start(3);
    const ground = [...world.shops.values()].find((s) => s.unit.key === unit.key) as Inside;
    world.inside = ground;
    const c = ground.room.halls?.cabin;
    if (!c) throw new Error("No lift");
    const cabin = { a: (c.a0 + c.a1) / 2, b: (c.b0 + c.b1) / 2 };
    put(ground, cabin);
    run(0.1);
    world.buy(world.offer()?.goods.findIndex((g) => g.name === "Floor 2") ?? 0);
    run(5);
    const floor = inside();
    const lock = floor.room.halls?.locks?.find((l) => !l.open);
    if (!lock) throw new Error("No locked door");
    floor.people.length = 0;
    put(floor, lock.before);
    run(0.5, way(0, lock.before.db));
    expect(floor.isOpen(lock)).toBe(false);
    run(2.5, way(0, lock.before.db));
    expect(floor.opened.get(lock.number)).toBe("kicked");
    const p = floor.toRoom(world.hero.x, world.hero.y);
    expect((p.b - lock.before.b) * lock.before.db).toBeGreaterThan(1.2);
    // Somebody comes back later: the floor is made again.
    world.shops.delete(floor.unit.key);
    const again = (world as unknown as { furnish: (u: Inside["unit"]) => Inside }).furnish(
      floor.unit,
    );
    expect(again.opened.get(lock.number)).toBe("kicked");
  });
});
