/**
 * What a page says of its player 30 times a second, as `controls` and `poseOf` of `Mirror` have it. Every value is another one, so two that
 * change places show. What goes up when, such as what waits after a break, is in `pagesays.test.ts` and `pagehears.test.ts`.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { giveHeft } from "../drive/heft";
import { withQuays } from "../map/quays";
import type { World } from "../play/world";
import { poseOf } from "./mirror/pose";
import { car, carLook, HERE, pierCity, quiet } from "./testnear";
import { Page } from "./testroom";
import { packNear } from "./wire";

const city = withQuays(pierCity(HERE.x + 20, HERE.y));

afterEach(() => {
  vi.restoreAllMocks();
});

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}

/** A page that heard of the cars 7 and 8, with its player on foot. */
function open() {
  const page = new Page("ann", city);
  const cars = [7, 8].map((id) => car(id, { look: carLook({ was: id, aboard: 0, mates: 0 }) }));
  page.hears(100, 100, packNear(quiet({ cars })).text, "", []);
  const { mirror, me, flow } = page;
  flow.advance(100, { x0: HERE.x, y0: HERE.y, x1: HERE.x, y1: HERE.y });
  /** Another answer of a getter of the player. */
  const so = (name: string, answer: unknown) =>
    Object.defineProperty(me, name, { configurable: true, get: () => answer, set() {} });
  return { mirror, me, hero: me.hero, flow, so, says: () => mirror.controls([61, 42]) };
}

test("nobody plays yet: only where they look, and what waits", () => {
  const { mirror, says } = open();
  mirror.send(["stats"]);
  mirror.me = null;
  expect(says()).toEqual({
    ...{ p: null, w: null, k: null, g: null, want: false, see: [61, 42] },
    ...{ n: 1, r: [["stats"]] },
  });
});

describe("how they are", () => {
  const body = { x: 11, y: 12, h: 1.25, z: 2, dx: 0, dy: -3, v: 4.5 };

  test("on foot: each thing in its own place, and nothing of a car", () => {
    const { mirror, me, hero, so, says } = open();
    Object.assign(hero, body);
    Object.assign(me.vitals, { health: 81, armour: 32, left: 7 });
    Object.assign(me.fight, { armed: 3, blows: 200 });
    Object.defineProperty(me.fight, "gear", { get: () => [0, 5, 6] });
    Object.assign(me, { above: 0.5, horn: true, radio: 4 });
    so("shop", 12345);
    expect(says()).toMatchObject({
      p: {
        ...{ x: 11, y: 12, h: 1.25, z: 2.5, dir: -1.571, v: 4.5, state: "fly", shop: 12345 },
        ...{ burns: false, sprays: false, helmet: false, health: 81, armour: 32, left: 7 },
        // Their horn is that of a car.
        ...{ arm: 3, blows: 200, sound: 0 },
      },
      ...{ w: null, k: null, g: [0, 5, 6], want: false, see: [61, 42], n: 1, r: [] },
    });
    expect(says()).not.toHaveProperty("at");
    // Three that are yes or no, one at a time.
    const flags = () => {
      const { burns, sprays, helmet } = must(says().p);
      return [burns, sprays, helmet];
    };
    mirror.mess.ignite({ x: 0, y: 0 }, 5);
    expect(flags()).toEqual([false, false, false]);
    mirror.mess.ignite(hero, 5);
    expect(flags()).toEqual([true, false, false]);
    mirror.mess.fires.clear();
    so("jet", {});
    expect(flags()).toEqual([false, true, false]);
    so("jet", null);
    me.helmet = true;
    expect(flags()).toEqual([false, false, true]);
  });

  test("on a platform: how high that lies above the street, and not above the sea", () => {
    const { hero, so, says } = open();
    Object.assign(hero, body);
    so("travels", { level: { high: 9 }, now: null });
    expect(must(says().p).h).toBe(9);
    // On the slope of the hill in this city: 0.75 metres halfway to the top, and a bit more further on.
    const { x, y } = city.terrain;
    Object.assign(hero, { x: x + 25, y });
    expect(must(says().p).h).toBe(8.25);
    hero.y = y + 25;
    expect(must(says().p).h).toBe(5.063);
    so("travels", { level: null, now: null });
    expect(must(says().p).h).toBe(1.25);
  });

  test("before the town said what they had, nothing of their guns goes up, and no report", () => {
    const { mirror, me, says } = open();
    Object.defineProperty(me.fight, "gear", { get: () => [0, 5, 6] });
    mirror.send(["stats"]);
    expect([says().g, says().r]).toEqual([[0, 5, 6], [["stats"]]]);
    mirror.forget();
    // After a break this page still knows what they have, and not whether the town does.
    expect([says().g, says().r, says().n]).toEqual([[0, 5, 6], [], 1]);
    const fresh = mirror as unknown as { arrives: boolean };
    fresh.arrives = true;
    expect(says().g).toBeNull();
  });
});

describe("what they drive", () => {
  const moves = { x: 1, y: 2, dir: 700, vx: 3, vy: 4, spin: 5, h: 0.5, vh: 6, steer: 0.7 };

  test("each thing in its own place", () => {
    const { mirror, me, hero, says } = open();
    const own = must(mirror.numbered(7));
    hero.car = own;
    Object.assign(own, { ...moves, damage: 130, mends: 259, heft: null, arm: 0.3, dim: true });
    Object.assign(own, { braking: false, burst: undefined, trailer: null });
    Object.assign(me, { horn: true, radio: 4 });
    const wheels = {
      // 700 less a hundred times round, no more than 100, and a byte.
      ...{ ref: "c:7", ...moves, dir: 71.681, damage: 100, mends: 3 },
      ...{ braking: false, burst: false, dim: true, tilt: null, arm: 0.3, trailer: null },
    };
    expect(says()).toMatchObject({ w: wheels, p: { state: "drive", sound: 9 } });
    Object.assign(own, { braking: true, burst: true, dim: undefined, arm: undefined, damage: 40 });
    Object.assign(own, { trailer: { x: 31, y: 32, dir: -700 } });
    expect(says().w).toEqual({
      ...{ ...wheels, braking: true, burst: true, dim: false, arm: null, damage: 40 },
      trailer: { x: 31, y: 32, dir: -71.681 },
    });
    // An arm that points straight ahead is one all the same.
    own.arm = 0;
    expect(must(says().w).arm).toBe(0);
    // On its wheels that is nothing to tell, and on its side it is.
    giveHeft(own);
    expect(must(says().w).tilt).toBeNull();
    giveHeft(own, [Math.SQRT1_2, Math.SQRT1_2, 0, 0]);
    expect(must(says().w).tilt).toEqual([Math.SQRT1_2, Math.SQRT1_2, 0, 0]);
  });

  test("one without a number goes by what it was, and who sits beside the driver says nothing of it", () => {
    const { mirror, hero, says } = open();
    const own = must(mirror.numbered(7));
    must(mirror.cars.get(own)).id = 0;
    own.from = "car:3:4";
    hero.car = own;
    expect(must(says().w).ref).toBe("car:3:4");
    Object.assign(hero, { car: null, rides: must(mirror.numbered(8)) });
    expect(says()).toMatchObject({ w: null, p: { state: "along", sound: 0 } });
  });
});

test("on a ferry it says of which moment that is: of who walks there, and of their car", () => {
  const { mirror, hero, flow, says } = open();
  const { ships } = mirror.systems;
  flow.time = 77;
  const under = vi.spyOn(ships, "ferryUnder").mockReturnValue({} as never);
  ships.clock = null;
  expect(says().at).toBe(77);
  expect(under.mock.calls.at(-1)?.[0]).toBe(hero);
  // A clock that stands at 0 is a clock.
  ships.clock = 0;
  expect(says().at).toBe(0);
  ships.clock = 66.5;
  hero.car = must(mirror.numbered(8));
  expect(says().at).toBe(66.5);
  expect(under.mock.calls.at(-1)?.[0]).toBe(hero.car);
  under.mockReturnValue(null);
  expect(says()).not.toHaveProperty("at");
});

test("what is on their hook comes from the docks", () => {
  const { mirror, me, says } = open();
  const rig = { crane: "spot:0:1", turn: 1, out: 2, high: 3, x: 4, y: 5, load: null };
  const asked = vi.spyOn(mirror.systems.docks, "rig").mockReturnValue(rig);
  expect(says().k).toEqual(rig);
  expect(asked.mock.calls.every(([who]) => who === me)).toBe(true);
});

describe("what somebody looks like from outside", () => {
  /** Somebody who stands on the street and does nothing. */
  const who = (more: Partial<Record<keyof World, unknown>> = {}, hero: object = {}) =>
    ({
      ...{ travels: null, machines: { run: null }, vitals: { condition: "up" }, arrested: false },
      ...{ tending: null, inBed: null, gown: null, seat: null, inside: null, hauls: false },
      ...{ binned: false, climbPart: null, ...more },
      hero: {
        ...{ car: null, rides: null, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 },
        ...{ flails: false, swims: false, ...hero },
      },
    }) as unknown as World;
  /** All that they can be at once, the first one that counts first. Each is one line here, so the order is in it. */
  const ALL: readonly [string, Partial<Record<keyof World, unknown>>, object?][] = [
    ["drive", {}, { car: {} }],
    ["along", {}, { rides: {} }],
    ["crane", { machines: { run: {} } }],
    ["down", { vitals: { condition: "down" } }],
    ["caught", { arrested: true }],
    ["ride", { travels: { now: { kind: "ride" } } }],
    ["help", { tending: {} }],
    ["bed", { inBed: {} }],
    ["plays", { seat: { place: {} } }],
    ["inside", { inside: {} }],
    ["bin", { binned: true }],
    ["climb", { climbPart: 0 }],
    ["lie", {}, { down: 1 }],
    ["swim", {}, { swims: true }],
    ["hauls", { hauls: true }],
  ];

  test("each of them, and of two the first one", () => {
    ALL.forEach(([pose, more, hero = {}], k) => {
      expect(poseOf(who(more, hero)), pose).toBe(pose);
      for (const [other, also, body = {}] of ALL.slice(k + 1)) {
        // A sack on their back shows in a shop, in the place of nothing.
        if (pose === "inside" && other === "hauls") continue;
        const both = who({ ...also, ...more }, { ...body, ...hero });
        expect(poseOf(both), `${pose} before ${other}`).toBe(pose);
      }
    });
  });

  test("how fast they walk, from just above it", () => {
    const at = (v: number) => poseOf(who({}, { v }));
    expect([0, 0.2, 0.21, 5.5, 5.51].map(at)).toEqual(["stand", "stand", "walk", "walk", "run"]);
  });

  test("in the air, and thrown over the street", () => {
    const flies = (hero: object) => poseOf(who({}, hero));
    expect([{ z: 0.1 }, { vz: 0.1 }].map(flies)).toEqual(["fly", "fly"]);
    expect(flies({ z: 1, flails: true })).toBe("flail");
    // Over the street they slide as long as they go faster than 2.
    expect([2, 2.01].map((vx) => flies({ down: 1, vx }))).toEqual(["lie", "fly"]);
    expect([2, -2.01].map((vy) => flies({ down: 1, vy }))).toEqual(["lie", "fly"]);
    expect(flies({ vx: 3 })).toBe("stand");
  });

  test("nobody is helped up or caught while they still fly", () => {
    const moving: readonly object[] = [{ z: 0.1 }, { vz: 0.1 }, { vx: 2.01 }, { vy: -2.01 }];
    for (const more of [{ vitals: { condition: "down" } }, { arrested: true }]) {
      for (const hero of moving) {
        const pose = poseOf(who(more, { down: 1, ...hero }));
        expect(pose).toBe("fly");
      }
      expect(["down", "caught"]).toContain(poseOf(who(more, { vx: 2, down: 1 })));
    }
    // On the way to the hospital they are not there to be helped.
    expect(poseOf(who({ vitals: { condition: "gone" } }))).toBe("stand");
  });

  test("in a shop, in a bed and at a table it is what they wear and how they sit", () => {
    const of = (more: Partial<Record<keyof World, unknown>>) => poseOf(who(more));
    expect([of({ inBed: {}, gown: "suit" }), of({ inBed: {}, gown: "gown" })]).toEqual([
      ...["bunk", "bed"],
    ]);
    expect(of({ seat: { place: { stands: true } } })).toBe("bets");
    expect(of({ inside: {}, gown: "gown", hauls: true })).toBe("gown");
    expect(of({ inside: {}, hauls: true })).toBe("hauls");
    expect(of({ travels: { now: { kind: "station" } } })).toBe("station");
  });
});
