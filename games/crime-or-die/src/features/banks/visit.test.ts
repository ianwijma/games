/** In at the front, cash to a teller, and out again. Unless the police want you: then no teller takes it. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { PLAIN } from "../../play/testspot";
import type { Wish } from "../../play/wish";
import { World } from "../../play/world";
import { TestRoom } from "../../room/testroom";
import type { Inside } from "../../shops/inside";
import type { Point } from "../../shops/spots";
import { Flow } from "../../traffic/flow";

vi.setConfig({ testTimeout: 60_000 });
const settings = { ...defaults(), ...PLAIN, "more-centres": "none" };
const city: City = makeCity(settings);

const put = (hero: World["hero"], s: Inside, p: Point) => {
  [hero.x, hero.y] = s.toMap(p.a, p.b);
};

/** Before the door of a bank, on a day with a quota. */
function start(name = "Mutual Distrust") {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const world = new World(flow, 0, 0, parkedIn);
  const { hero } = world;
  const unit = world.banks.find((u) => u.title.name === name);
  if (!unit) throw new Error("No such bank");
  const run = (seconds: number, wish: Partial<Wish> = {}) => {
    for (let t = 0; t < seconds; t += STEP) world.step({ ...HANDS_OFF, run: false, ...wish });
  };
  world.town.systems.banks.open = true;
  expect(world.visitMall(unit.key)).toBe(true);
  run(0.3);
  const walkIn = (seconds = 2.5) => {
    run(seconds, { toward: Math.atan2(unit.ux, -unit.uy), push: 1 });
    return world.inside;
  };
  const toTeller = () => {
    const s = world.inside;
    const [till] = s?.room.tills ?? [];
    if (!s || !till) throw new Error("No teller");
    put(hero, s, till.pay);
    run(0.1);
  };
  return { world, hero, unit, run, walkIn, toTeller };
}

describe("in a bank", () => {
  test("a teller takes all you have on you, and nobody else does", () => {
    const { world, unit, run, walkIn, toTeller } = start();
    world.score = 1234.6;
    expect(world.teller(), "on the street").toBeNull();
    expect(walkIn()?.unit.key).toBe(unit.key);
    expect(world.teller(), "at the door").toBeNull();
    expect(world.deposit()).toBe(false);
    expect(world.score).toBe(1234.6);
    toTeller();
    expect(world.teller()).toBe(1234);
    expect(world.deposit()).toBe(true);
    expect(world.score).toBeLessThan(1);
    expect(world.deposit(), "with empty pockets").toBe(false);
    run(0.1);
  });

  test("without a quota nobody asks for your cash", () => {
    const { world, walkIn, toTeller } = start();
    world.town.systems.banks.open = false;
    world.score = 500;
    walkIn();
    toTeller();
    expect(world.teller()).toBeNull();
    expect(world.deposit()).toBe(false);
    expect(world.score).toBe(500);
    world.law.heat = 4;
    expect(world.unwanted, "nor says that they have heat").toBeNull();
    world.town.systems.banks.open = true;
    expect(world.unwanted).toBe("wary");
  });

  test("with heat you walk in, but no teller takes your cash until the police forgot you", () => {
    const { world, hero, run, walkIn, toTeller } = start();
    world.score = 300;
    world.law.heat = 4;
    expect(walkIn()).not.toBeNull();
    expect(world.unwanted, "nobody minds at the door").toBeNull();
    toTeller();
    expect(world.unwanted, "they are told why").toBe("wary");
    expect(world.deposit()).toBe(false);
    world.law.heat = 0;
    run(0.1);
    expect(world.unwanted).toBeNull();
    expect(world.deposit()).toBe(true);
    // With empty pockets there is nothing to say about it, and not to somebody on the floor.
    world.law.heat = 1;
    world.score = 1;
    expect(world.unwanted).toBe("wary");
    hero.down = 1;
    expect(world.unwanted).toBeNull();
    hero.down = 0;
    world.score = 0.9;
    expect(world.unwanted).toBeNull();
  });

  test("who gets heat inside is not helped, but can leave", () => {
    const { world, hero, unit, run, walkIn, toTeller } = start();
    world.score = 700;
    walkIn();
    toTeller();
    world.law.heat = 3;
    expect(world.teller()).toBeNull();
    expect(world.deposit()).toBe(false);
    const s = world.inside as Inside;
    const [front] = s.room.halls?.exits ?? [];
    put(hero, s, { a: front?.a ?? 0, b: 1.2 });
    run(3, { toward: Math.atan2(-unit.ux, unit.uy), push: 1 });
    expect(world.inside).toBeNull();
    expect(world.score).toBe(700);
  });

  test("there is one of every kind to go to, the closest first", () => {
    const { world, hero } = start();
    const far = world.banks.map((u) => Math.hypot(u.x - hero.x, u.y - hero.y));
    expect(world.banks[0]?.title.name).toBe("Mutual Distrust");
    expect((far[0] ?? 99) < 40 && far.length > 4).toBe(true);
  });
});

describe("with others", () => {
  test("the town hears who stands at a teller, and nobody banks from the street", () => {
    const room = new TestRoom(city, { ...settings, traffic: 0 }, 2);
    room.run(0.5);
    const [a, b] = room.pages;
    if (!a || !b) throw new Error("Nobody there");
    for (const p of [a, b]) p.mirror.systems.banks.open = true;
    room.live.guests.get(b.id)?.earned(900);
    room.run(0.5);
    expect(b.me.score).toBeGreaterThan(0);
    b.mirror.systems.banks.deposit();
    room.run(0.5);
    expect(room.live.tellers, "from the street").toEqual([]);

    const [unit] = b.me.banks;
    if (!unit) throw new Error("No bank");
    b.me.visitMall(unit.key);
    room.run(0.5);
    b.wish = { toward: Math.atan2(unit.ux, -unit.uy), push: 1 };
    room.run(2.5);
    b.wish = {};
    const s = b.me.inside;
    const [till] = s?.room.tills ?? [];
    if (!s || !till) throw new Error("Not in the bank");
    put(b.me.hero, s, till.pay);
    room.run(0.5);
    expect(b.me.deposit()).toBe(true);
    room.run(0.5);
    expect(room.live.tellers).toEqual([b.id]);
  });
});
