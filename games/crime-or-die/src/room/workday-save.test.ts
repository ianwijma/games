/** What a save keeps on the whole runtime, and which cities a world with Random goes to. See `workday.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { seedFrom } from "../level/seeds";
import { fromQuery } from "../map/link";
import { seedOf } from "./cities";
import { tidyConfig } from "./config";
import { game, lobbyOf } from "./game";
import type { Head } from "./head";
import type { Took } from "./saved";
import { begun, idOf, looseIn, must, open, runOf } from "./testtable";

vi.setConfig({ testTimeout: 60_000 });

// With another seed a saved world with Random goes on in other cities, and nothing else would tell.
test("the seeds of a world with Random never change", () => {
  const next = [2, 3, 4].map((nr) => seedOf({ seed: "dusk-4821", nr }));
  expect(next).toEqual(["saddle-6923", "thunder-6840", "thunder-9547"]);
  let calls = 0;
  const seeds = Array.from({ length: 18 }, (_, k) =>
    seedFrom(() => {
      calls++;
      return (k + 0.5) / 18;
    }),
  );
  expect(seeds.join(" ")).toBe(
    "dusk-1250 neon-1750 brick-2250 harbour-2750 copper-3250 velvet-3750 static-4250 thunder-4750 paper-5250 " +
      "cobalt-5750 cherry-6250 gravel-6750 lantern-7250 magnet-7750 pepper-8250 rocket-8750 saddle-9250 tunnel-9750",
  );
  expect(calls).toBe(2 * seeds.length);
});

describe("the days and the quota", () => {
  test("a save goes on in the middle of the day it was", async () => {
    const { t, city } = await begun(1);
    const world = must(game.world);
    must(city().guests.get(idOf(t, 0))).money = 333;
    await t.advance(5000);
    const { game: head } = must(t.hostGame());
    const data = JSON.parse(JSON.stringify(world.toSave(head, city())));
    const back = world.fromSave(data, {} as never);
    expect(back.head.run).toEqual(JSON.parse(JSON.stringify(head.run)));
    expect(back.head.later).toBe(head.later);
    expect(world.meta(back.head)).toMatchObject({ day: 1, mode: "Quota", money: 0 });
    const again = world.create({ config: tidyConfig({}), seed: 5, save: back.world });
    expect(again.join(idOf(t, 0)).money).toBe(333);
    expect(must(back.head.run).until - again.time).toBeCloseTo(runOf(t).until - city().time, 3);
  });
});

describe("a save", () => {
  test("comes back as the same city, with the money and what is gone", async () => {
    const { t, city } = await open(2);
    const world = must(game.world);
    const live = city();
    const [ann, bo] = [idOf(t, 0), idOf(t, 1)];
    const ups = { body: 2, vest: 0, aid: 1, bag: 1 };
    Object.assign(must(live.guests.get(bo)), { money: 777, ups });
    const lamp = must(must(live.guests.get(bo)).near.kerbs.find((k) => k.what === "loose"));
    live.town.stands.take(lamp.key, lamp.x, lamp.y);
    live.town.stands.gone("field:some:tractor", 5, 5);
    const bos = must(live.guests.get(bo));
    const car = live.town.free(vehicleOf("merrow"), [1, 2, 3], 0.5, bos.hero.x, bos.hero.y, 1);
    live.town.board(bos, car);
    bos.hero.car = car;
    await t.advance(300);
    const head = must(t.hostGame()).game;
    const data = JSON.parse(JSON.stringify(world.toSave(head, live)));
    const ctx = { gameVersion: 1, generatorVersion: 9 } as never;
    const saved = world.fromSave(data, ctx);
    // Bo comes back on another seat, under the same name.
    const fresh: Head = {
      ...head,
      players: { a: must(head.players[ann]), b: must(head.players[bo]) },
    };
    const { state, refused } = must(world.rejoin)(saved, fresh, { ...(ctx as object) } as never);
    expect(refused).toEqual([]);
    const config = tidyConfig({ map: "Old town", seed: "something else" });
    const again = world.create({ config, seed: 5, save: state.world });
    expect(again.city.code).toBe(live.city.code);
    expect(again.time).toBeCloseTo(live.time, 5);
    const back = again.join("b");
    expect(back.money).toBe(777);
    expect(back.ups).toEqual(ups);
    // In the car they sat in, also on another seat.
    expect(back.hero.car?.id).toBe(car.id);
    expect(back.hero.car?.colour).toEqual([1, 2, 3]);
    expect(again.town.stands.taken.has(lamp.key)).toBe(true);
    // Also in the save after that one.
    const names = again.log.map(([name]) => name);
    for (const name of [lamp.key, "field:some:tractor"]) expect(names).toContain(name);
  });

  test("who roams free with Random begins in another city at every Start, and keeps the rest", async () => {
    const { t, city } = await open(1, { random: true });
    const world = must(game.world);
    const live = city();
    const ann = idOf(t, 0);
    const own = must(live.guests.get(ann));
    own.money = 777;
    const { x, y } = live.home;
    live.town.free(vehicleOf("merrow"), [1, 2, 3], 0.5, x + 9, y, 1);
    live.town.stands.take("thing:1", x, y);
    await t.advance(300);
    const { game: head } = must(t.hostGame());
    const data = JSON.parse(JSON.stringify(world.toSave(head, live)));
    const next = seedOf({ seed: "h", nr: 2 });
    // The lobby shows the city they are about to go to.
    const shown = { mode: "roam", map: "One island", random: true, seed: next };
    expect(lobbyOf(data)).toMatchObject(shown);
    const back = (mode: "continue" | "recover") => {
      const saved = world.fromSave(data, {} as never);
      const { state } = must(world.rejoin)(saved, { ...head, start: 55 }, { mode } as never);
      const again = world.create({ config: tidyConfig({}), seed: 5, save: state.world });
      return { again, head: state.head };
    };
    const other = back("continue");
    expect(other.head.dice).toEqual({ seed: "h", nr: 2 });
    expect(other.again.city.code).not.toBe(live.city.code);
    expect(other.again.settings.seed).toBe(next);
    expect(fromQuery(other.head.map).settings.seed).toBe(next);
    // In the morning: the first tick puts the clock at the start.
    expect([other.again.time, other.head.start]).toEqual([-1, 55]);
    const { hero, money } = other.again.join(ann);
    expect(money).toBe(777);
    expect(Math.hypot(hero.x - other.again.home.x, hero.y - other.again.home.y)).toBeLessThan(8);
    expect([other.again.log, other.again.town.loose]).toEqual([[], []]);
    // After a reload in the middle of a round it is still the same one.
    const same = back("recover");
    expect(same.again.city.code).toBe(live.city.code);
    expect(same.head.dice).toEqual({ seed: "h", nr: 1 });
    expect(looseIn(same.again)).toHaveLength(1);
    // Those that somebody wants are where they were hidden.
    expect(same.again.town.loose.length).toBeGreaterThan(3);
  });

  test("the cities of a world with Random are always the same ones, and never one after itself", () => {
    const all = Array.from({ length: 40 }, (_, i) => seedOf({ seed: "dusk-4821", nr: i + 1 }));
    expect(all[0]).toBe("dusk-4821");
    expect(seedOf({ seed: "dusk-4821", nr: 7 })).toBe(all[6]);
    for (const seed of all) expect(seed).toMatch(/^[a-z]+-\d{4}$/);
    expect(new Set(all).size).toBe(all.length);
    expect(seedOf({ seed: "neon-1000", nr: 2 })).not.toBe(all[1]);
  });

  test("a save that was changed by hand is refused, not believed", () => {
    const world = must(game.world);
    const head = { map: "?seed=h", code: "ABCDEF", start: 1, players: {} };
    const good = { head, world: { time: 1, log: [] as Took[], kept: {} } };
    const ctx = {} as never;
    // Also one from before cars were in it.
    expect(world.fromSave(good as never, ctx).head.code).toBe("ABCDEF");
    // And from before friendly fire was a choice: then it was on. Nor was there Random.
    expect(world.fromSave(good as never, ctx).head).toMatchObject({ friendly: true, dice: null });
    const off = { ...good, head: { ...head, friendly: false } };
    expect(world.fromSave(off as never, ctx).head.friendly).toBe(false);
    const spot = { x: 1, y: 2, dir: 0, h: 0 };
    const state = { damage: 5, mends: 0, fuse: null, doused: false, trailer: null };
    const looks = { name: "merrow", colour: [1, 2, 3], dice: 0.5, from: "" };
    const car = { id: 3, ...looks, ...spot, ...state };
    const holds = (more: object) => ({ ...good, world: { ...good.world, ...more } });
    expect(() => world.fromSave(holds({ cars: [car] }) as never, ctx)).not.toThrow();
    for (const bad of [
      holds({ cars: {} }),
      holds({ cars: [null] }),
      holds({ cars: [{ ...car, id: 0 }] }),
      holds({ cars: [{ ...car, x: null }] }),
      holds({ cars: [{ ...car, damage: 900 }] }),
      holds({ cars: [{ ...car, fuse: "soon" }] }),
      // So far away that a step of one metre changes nothing: the town would look round there for ever.
      holds({ cars: [{ ...car, x: 1e300 }] }),
      holds({ kept: { a: { x: 1e300, y: 1, money: 2, car: 0 } } }),
      holds({ log: [["x", 1e300, 0]] }),
      holds({ time: 1e300 }),
      holds({ traffic: [[1]] }),
      holds({ yards: [[1, 2]] }),
      holds({ cars: [{ ...car, trailer: { kind: 4, dir: 0 } }] }),
      holds({ trailers: [{ id: 1.5, kind: "box", dice: 0, x: 0, y: 0, dir: 0 }] }),
      holds({ kept: { a: { x: 0, y: 1, money: 2, car: -1 } } }),
      holds({ kept: { a: { x: 0, y: 1, money: 2, ups: { body: 9 } } } }),
      null,
      [],
      { head },
      { ...good, head: { ...head, start: "soon" } },
      { ...good, head: { ...head, friendly: "maybe" } },
      { ...good, head: { ...head, dice: { seed: "h", nr: 0 } } },
      { ...good, head: { ...head, dice: { seed: 5, nr: 1 } } },
      { ...good, head: { ...head, dice: "random" } },
      { ...good, head: { ...head, players: { a: { name: 3 } } } },
      { ...good, world: { time: null, log: [], kept: {} } },
      { ...good, world: { time: 1, log: [["x"]], kept: {} } },
      { ...good, world: { time: 1, log: [], kept: { a: { x: "0", y: 1, money: 2 } } } },
    ]) {
      expect(() => world.fromSave(bad as never, ctx)).toThrow();
    }
  });
});
