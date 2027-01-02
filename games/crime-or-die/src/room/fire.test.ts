/** Rockets, burning bottles and the flamethrower: what they do to the town, and to who plays. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { shells } from "../features/shells/sound";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { armOf, NONE, numberOfArm } from "../people/arms";
import { FOLK, lookOf } from "../people/folk";
import { FULL } from "../people/health";
import type { Kind } from "../people/look";
import { FLAME, POOL, POOL_BURNS, type Pool } from "../play/flying";
import { testSpot } from "../play/testspot";
import type { Hearing } from "../sound/part";
import type { Walker } from "../traffic/walker";
import type { PageHost } from "./part";
import { type Page, TestRoom } from "./testroom";
import { POOLS } from "./wire/pools";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

// Hardly anybody on the street. With nobody at all the people do not even move.
const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
  railway: false,
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
const [MOLOTOV, ROCKET, FLAMER] = [
  numberOfArm("molotov"),
  numberOfArm("rocket"),
  numberOfArm("flamer"),
];
let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const inTown = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v;
};
beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  room.live.guests.forEach((v) => {
    Object.assign(v.hero, { x: HERE.x, y: HERE.y });
  });
  room.run(1);
  // The second one stands well out of the way.
  put(0, 0);
  put(1, -20);
  room.run(0.5);
});
/** On the road, so many metres to the east, looking that way. */
function put(n: number, x: number, y = 0) {
  const still = { y: HERE.y + y, h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0, dx: 1, dy: 0 };
  Object.assign(at(n).hero, { x: HERE.x + x, ...still });
}
/** Gets a weapon and holds the button for so many seconds. `far`: where a mouse points. */
function use(n: number, id: "molotov" | "rocket" | "flamer", seconds: number, far?: number) {
  at(n).fight.wear([0, 0, NONE, NONE, NONE, NONE, NONE, NONE]);
  at(n).finds(id);
  room.run(0.3);
  (pages[n] as Page).wish = {
    fire: true,
    aim: 0,
    ...(far !== undefined && { exact: true, far }),
  };
  room.run(seconds);
  (pages[n] as Page).wish = {};
}
/** Somebody who stands there and waits, so many metres to the east. */
function bystander(x: number, y = 0): Walker {
  const { people } = room.live.flow;
  const kind = FOLK.find((k) => k.name === "walker") as Kind;
  const w = people.join(HERE.x + x, HERE.y + y, lookOf(kind, 7919), 77);
  if (!w) throw new Error("No room for anybody here");
  Object.assign(w, { state: "stand", left: 60, x: HERE.x + x, y: HERE.y + y });
  room.run(0.4);
  return w;
}
function carAt(x: number) {
  const { town } = room.live;
  const colour = [200, 60, 60] as [number, number, number];
  const car = town.free(vehicleOf("merrow"), colour, 0.4, HERE.x + x, HERE.y, Math.PI / 2);
  car.driven = false;
  room.run(0.6);
  return car;
}
const blasts = (n: number) => at(n).effects.filter((e) => e.kind === "blast");

describe("a rocket", () => {
  test("flies for a moment, and wrecks the car it hits. Everybody sees it", () => {
    const car = carAt(16);
    use(0, "rocket", 0.1);
    expect(at(0).fight.gear[ROCKET]).toBe((armOf(ROCKET).gun?.box ?? 0) - 1);
    room.run(0.12);
    expect(room.live.town.systems.shells.all).toHaveLength(1);
    expect((pages[1] as Page).mirror.systems.shells.all).toHaveLength(1);
    expect(car.damage).toBe(0);
    room.run(0.8);
    expect(room.live.town.systems.shells.all).toHaveLength(0);
    expect(car.damage).toBe(100);
    // Right where the car was, on both pages.
    for (const n of [0, 1]) {
      const [e] = blasts(n);
      expect(Math.hypot((e?.x ?? 0) - HERE.x - 15, (e?.y ?? 99) - HERE.y)).toBeLessThan(2.5);
    }
    room.run(1.5);
    // Then the car itself, and that pays.
    expect(blasts(0).length).toBeGreaterThan(1);
    expect(inTown(0).money).toBeGreaterThan(250);
    expect(at(0).vitals.health).toBe(FULL);
    expect((pages[0] as Page).mirror.systems.shells.all).toHaveLength(0);
  });

  test("with nothing in its way it goes off at the end, and close by it hurts you too", () => {
    use(0, "rocket", 0.1);
    room.run(2);
    const [e] = blasts(0);
    const wall = at(0).fight.sight(0).far;
    expect((e?.x ?? 0) - HERE.x).toBeCloseTo(Math.min(armOf(ROCKET).reach, wall), 0);
    expect(at(0).vitals.health).toBe(FULL);
    // Straight at a car right before you.
    put(0, 0);
    carAt(3);
    use(0, "rocket", 0.1);
    room.run(0.6);
    expect(at(0).vitals.health).toBeLessThan(FULL / 2);
  });

  test("a friend it knocks down keeps their cash", () => {
    put(1, 12);
    room.run(0.4);
    const { money } = inTown(1);
    use(0, "rocket", 0.1);
    room.run(8);
    expect(at(1).vitals.condition).toBe("down");
    expect(inTown(1).money).toBe(money);
    expect(room.live.town.systems.finds.marks).toHaveLength(0);
  });

  test("the town does not believe who has none", () => {
    const from = { x: HERE.x, y: HERE.y, h: 0, dir: 0 };
    (pages[0] as Page).mirror.systems.shells.shoots(at(0), ROCKET, from, 30);
    room.run(0.3);
    expect(room.live.town.systems.shells.all).toHaveLength(0);
  });
});

describe("a molotov", () => {
  test("lands where the mouse is, and burns there for everybody, for a while", () => {
    use(0, "molotov", 0.2, 9);
    room.run(1.2);
    const [pool] = room.live.town.systems.shells.pools;
    expect((pool?.x ?? 0) - HERE.x).toBeCloseTo(9, 0);
    for (const p of pages) {
      expect(p.mirror.systems.shells.pools).toHaveLength(1);
      expect(p.mirror.systems.shells.all).toHaveLength(0);
    }
    room.run(POOL_BURNS);
    expect(room.live.town.systems.shells.pools).toHaveLength(0);
    for (const p of pages) expect(p.mirror.systems.shells.pools).toHaveLength(0);
  });

  /** How often each of them heard a bottle break since this was called. `looks`: after every frame that they saw. */
  function listens() {
    const ears = pages.map((_, n) => {
      const ear = shells();
      const all: string[] = [];
      const hears = (first: boolean) => {
        const { hero } = at(n);
        const here = { x: hero.x, y: hero.y, indoors: false };
        const out = { play: (name: string) => all.push(name) };
        ear.listen({ world: at(n), here, out, first, dice: () => 0.5 } as unknown as Hearing);
      };
      hears(true);
      return { all, hears };
    });
    return {
      looks: () => {
        for (const e of ears) e.hears(false);
      },
      broke: () => ears.map(({ all }) => all.filter((name) => name === "molotov").length),
    };
  }
  test("is heard once by everybody, however long it burns (issue 693)", () => {
    const { looks, broke } = listens();
    use(0, "molotov", 0.2, 9);
    const burning = () => pages.map(({ mirror }) => mirror.systems.shells.pools[0]);
    room.run(1.2, looks);
    const fires = burning();
    room.run(2.8, looks);
    expect(broke()).toEqual([1, 1]);
    for (const [n, fire] of burning().entries()) expect(fire, `p${n}`).toBe(fires[n]);
    expect(fires).not.toContain(undefined);
    // Another one on that same spot, while the first one still burns there.
    const [pool] = room.live.town.systems.shells.pools;
    if (!pool) throw new Error("It does not burn any more");
    room.live.town.systems.shells.pools.push({ ...pool, left: POOL_BURNS });
    room.run(1, looks);
    expect(broke()).toEqual([2, 2]);
    // The first one goes out, and the second one is still the second one.
    room.run(4, looks);
    expect(broke()).toEqual([2, 2]);
  });
  test("is heard too when it breaks right beside one that burns, on the near side or the far side (issue 693)", () => {
    const { looks, broke } = listens();
    const { pools } = room.live.town.systems.shells;
    const drops = (x: number) => {
      const spot = { x: HERE.x + x, y: HERE.y, h: 0, shop: 0, wide: POOL };
      pools.push({ ...spot, left: POOL_BURNS, by: null });
      room.run(1.5, looks);
    };
    // The closest ones come first in every message, so a new one changes the order.
    for (const [n, x] of [10, 9.5, 10.5, 9.2].entries()) {
      drops(x);
      expect(broke(), `${x}`).toEqual([n + 1, n + 1]);
    }
  });
  test("is not heard by who only comes close when it burns there already (issue 693)", () => {
    put(1, -400);
    room.run(0.5);
    const { looks, broke } = listens();
    const spot = { x: HERE.x + 9, y: HERE.y, h: 0, shop: 0, wide: POOL };
    room.live.town.systems.shells.pools.push({ ...spot, left: POOL_BURNS, by: null });
    room.run(2, looks);
    expect(broke()).toEqual([1, 0]);
    put(1, -4);
    room.run(1.5, looks);
    expect((pages[1] as Page).mirror.systems.shells.pools).toHaveLength(1);
    expect(broke()).toEqual([1, 0]);
  });
  /** A page with nothing but fires, and what burns there after a message that left at `t`. The closest ones are in front. */
  function hearing() {
    const pools: Pool[] = [];
    const me = { shop: 0 };
    const page = { me, systems: { shells: { pools, over: () => {} } } } as unknown as PageHost;
    const hears = (t: number, ...told: [x: number, left: number, wide?: number][]) => {
      const near = told.map(([x, left, wide = POOL]) => {
        return { x, y: 0, h: 0, left, wide, mine: false };
      });
      POOLS.hear(page, { pools: near }, { t, onDeck: (o) => o });
      return [...pools];
    };
    return { me, hears };
  }
  test("stays the same thing on a page, also when a new one lands in front of it (issue 693)", () => {
    for (const later of [0.11, 1.5]) {
      const { hears } = hearing();
      const [old] = hears(0, [10, 6.83]);
      const [fresh, still] = hears(later, [9.5, 6.94], [10, 6.83 - later]);
      expect(still, `${later}`).toBe(old);
      expect(fresh, `${later}`).not.toBe(old);
    }
    const { hears } = hearing();
    const [near, far] = hears(0, [9.4, 6.5], [10, 5]);
    const all = hears(0.1, [9, 6.94], [9.4, 6.4], [10, 4.9]);
    expect(all[1]).toBe(near);
    expect(all[2]).toBe(far);
    expect([near, far]).not.toContain(all[0]);
  });
  test("is another thing than a floor that burns there, and water does not make it new (issue 693)", () => {
    const { me, hears } = hearing();
    const [floor] = hears(0, [10, 7, FLAME]);
    const [bottle] = hears(0.06, [9.5, 6.94], [10, 7, FLAME]);
    expect(bottle).not.toBe(floor);
    expect(hears(0.12, [9.5, 6.55])[0]).toBe(bottle);
    // Nor does the door of a shop that they walk in by, when it is seen from both sides.
    me.shop = 3;
    expect(hears(0.18, [9.5, 6.5])[0]).toBe(bottle);
    expect(bottle?.shop).toBe(3);
  });
  test("is still the same one after a step into a shop that it is not seen from (issue 693)", () => {
    const { hears } = hearing();
    const [bottle] = hears(0, [10, 6.94]);
    expect(hears(0.1)).toEqual([]);
    expect(hears(0.6, [10, 6.34])[0]).toBe(bottle);
    // Another one behind the wall there, that broke a moment later.
    expect(hears(0.67, [9.2, 6.34])[0]).not.toBe(bottle);
    // But not one that breaks there when it is out, or after the clock of the city began again.
    expect(hears(7)).toEqual([]);
    const [next] = hears(7.5, [10, 6.94]);
    expect(next).not.toBe(bottle);
    expect(hears(-20)).toEqual([]);
    expect(hears(0.5, [10, 6.94])[0]).not.toBe(next);
  });

  test("somebody in it runs around on fire, and goes down", () => {
    const w = bystander(9);
    const { money } = inTown(0);
    use(0, "molotov", 0.2, 9);
    room.run(1);
    expect(w.state).toBe("flee");
    expect(room.live.town.mess.burns(w)).toBe(true);
    room.run(2.2);
    expect(["fly", "lie"]).toContain(w.state);
    expect(w.hurt).toBe(true);
    expect(inTown(0).money).toBeGreaterThan(money);
  });

  test("a car that stands in it catches fire, and you had better not stand in it", () => {
    const car = carAt(9);
    use(0, "molotov", 0.2, 9);
    room.run(2.5);
    expect(car.damage).toBeGreaterThan(20);
    room.run(3);
    expect(car.fuse).toBeLessThan(10);
    // Somebody else's fire hurts as much as your own.
    put(1, -30);
    const { shells } = room.live.town.systems;
    const own = { h: 0, left: 5, by: null, shop: 0, wide: POOL };
    shells.pools.push({ x: HERE.x - 30, y: HERE.y, ...own });
    room.run(1);
    const { health } = at(1).vitals;
    expect(health).toBeLessThan(FULL - 10);
    expect(at(1).mess.burns(at(1).hero)).toBe(true);
    // Out of it they still burn for a moment.
    put(1, -30 - POOL - 3);
    room.run(1);
    expect(at(1).vitals.health).toBeLessThan(health);
  });

  test("a friend who goes down in it keeps their cash, until nobody helps them", () => {
    const { money } = inTown(1);
    const spot = { x: HERE.x - 20, y: HERE.y, h: 0, shop: 0, wide: POOL };
    put(1, -20);
    Object.assign(at(1).vitals, { health: 15 });
    room.live.town.systems.shells.pools.push({ ...spot, left: 6, by: inTown(0) });
    room.run(2.5);
    expect(at(1).vitals.condition).toBe("down");
    expect(inTown(1).money).toBe(money);
    at(1).giveUp();
    room.run(0.5);
    expect(inTown(1).money).toBe(0);
    expect(room.live.town.systems.finds.bags).toMatchObject([{ much: money }]);
  });

  test("the water of a fire engine puts it out", () => {
    const { town } = room.live;
    const own = { h: 0, left: 5, by: null, shop: 0, wide: POOL };
    town.systems.shells.pools.push({ x: HERE.x + 10, y: HERE.y, ...own });
    const engine = town.free(vehicleOf("fire-engine"), [200, 40, 40], 0.4, HERE.x, HERE.y, 0);
    for (let k = 0; k < 70; k++) town.systems.fire.spray(engine);
    expect(town.systems.shells.pools[0]?.left).toBeLessThan(0);
  });
});

describe("the flamethrower", () => {
  test("sets on fire who is close in front of you, and nobody else", () => {
    const [near, far, behind] = [bystander(4), bystander(14), bystander(-3)];
    use(0, "flamer", 0.6);
    room.run(0.2);
    const { mess } = room.live.town;
    expect(mess.burns(near)).toBe(true);
    expect(mess.burns(far)).toBe(false);
    expect(mess.burns(behind)).toBe(false);
    room.run(2.5);
    expect(["fly", "lie"]).toContain(near.state);
    // Ten a second.
    const used = (armOf(FLAMER).gun?.box ?? 0) - (at(0).fight.gear[FLAMER] ?? 0);
    expect(used).toBeGreaterThanOrEqual(5);
    expect(used).toBeLessThanOrEqual(7);
  });

  test("a car takes a few seconds, and a friend burns", () => {
    const car = carAt(5);
    use(0, "flamer", 1.5);
    room.run(0.3);
    expect(car.damage).toBeGreaterThan(25);
    expect(car.damage).toBeLessThan(60);
    put(0, -10);
    put(1, -6);
    room.run(0.4);
    use(0, "flamer", 0.5);
    room.run(0.3);
    expect(at(1).vitals.health).toBeLessThan(FULL - 5);
    expect(at(1).mess.burns(at(1).hero)).toBe(true);
    expect(at(0).vitals.health).toBe(FULL);
  });

  test("a tree burns", () => {
    const tree = at(0).near.kerbs.find((k) => k.what === "tree");
    if (!tree) throw new Error("No tree here");
    Object.assign(at(0).hero, { x: tree.x - 3, y: tree.y, h: 0, v: 0, dx: 1, dy: 0 });
    room.run(0.3);
    use(0, "flamer", 0.4);
    room.run(0.3);
    const burns = room.live.town.systems.fire.all.some((f) => f.tree?.key === tree.key);
    expect(burns).toBe(true);
    expect(at(1).town.systems.fire.all.length + at(0).town.systems.fire.all.length).toBeGreaterThan(
      0,
    );
  });
});

describe("what goes in it", () => {
  test("a box of bullets is not for these", () => {
    at(0).finds("molotov");
    expect(at(0).fight.needs).toBe(false);
    expect(at(0).finds("bullets")).toBe(false);
    expect(at(0).fight.gear[MOLOTOV]).toBe(armOf(MOLOTOV).gun?.box);
  });
});
