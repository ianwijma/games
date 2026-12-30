/** The cheats that need the owner's device, on the whole runtime. */
import type { RealtimeHandle } from "@games/realtime";
import { createRealtimeTable, type RealtimeTable } from "@games/realtime/testing";
import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import * as map from "../map/index";
import { hourAt, type LiveCity, weatherIn } from "../room/city";
import { type Config, tidyConfig } from "../room/config";
import { type Action, game, type Head } from "../room/game";
import { type Controls, NEUTRAL, type Snapshot, type TownEvent } from "../room/wire";
import { weatherAt } from "../sky/weather";
import { tools } from "./host";
import { CARS, HOURS, MOST_CASH, SKIES } from "./lists";
import { pageTools } from "./page";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

type Table = RealtimeTable<Head, Controls, Action, Config, Snapshot, TownEvent>;
type Handle = RealtimeHandle<Head, Controls, Action, Snapshot, TownEvent>;
function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
// Before `inKnownCity` puts something else in its place.
const { makeCity } = map;
const cities = new Map<string, map.City>();
// The next test file runs in the same process.
afterAll(() => cities.clear());
/**
 * The game makes its city by itself, and that takes long. Here the same map is made once for this file, and nobody gets that
 * one: every test gets a copy of all of it. So no test sees what another one did to its city, or what the game worked out
 * from it.
 */
function inKnownCity<T>(run: () => T): T {
  const spy = vi.spyOn(map, "makeCity").mockImplementation((settings) => {
    const key = JSON.stringify(settings);
    const known = cities.get(key) ?? makeCity(settings);
    cities.set(key, known);
    return structuredClone(known);
  });
  try {
    return run();
  } finally {
    spy.mockRestore();
  }
}
let t: Table;
let city: LiveCity;
async function begin(more: Partial<Config> = {}) {
  const world = must(game.world);
  const own = {
    ...game,
    world: {
      ...world,
      create: (input: Parameters<typeof world.create>[0]) => {
        city = inKnownCity(() => world.create(input));
        return city;
      },
    },
  };
  t = (await createRealtimeTable(own as typeof game, { players: 2, tools })) as Table;
  const config = tidyConfig({ map: "One island", seed: "h", ...more });
  await t.run(must(t.sessions[0]).configure(config));
  await t.start();
  await t.advance(400);
}
beforeEach(() => begin());
const idOf = (i: number) => must(must(t.sessions[i]).getSnapshot().me);
const ask = async (i: number, id: string, args: unknown) => {
  const answer = await t.run(must(t.sessions[i]).tool(id, args));
  await t.advance(400);
  return answer.outcome;
};
const hour = () => hourAt(city.settings, city.time, must(t.hostGame()).game.later);

describe("cheats", () => {
  test("cash is for who asked, also for a guest", async () => {
    expect(await ask(1, "cash", { n: 1000 })).toBe("accepted");
    expect(must(city.guests.get(idOf(1))).money).toBe(1250);
    expect(must(city.guests.get(idOf(0))).money).toBe(250);
    for (const n of [0, -5, 1.5, MOST_CASH + 1, "100", null]) {
      expect(await ask(1, "cash", { n }), String(n)).toBe("refused");
    }
    expect(must(city.guests.get(idOf(1))).money).toBe(1250);
  });

  test("the hour changes for everybody, and nothing else on the clock does", async () => {
    const { time } = city;
    for (const { value } of HOURS) {
      expect(await ask(0, "hour", { hour: value })).toBe("accepted");
      // A minute of the city is over in a second or so.
      const off = (hour() - Number(value) + 24) % 24;
      expect(off, value).toBeLessThan(0.5);
      const { later } = must(t.game(1)).game;
      expect(later).toBeCloseTo(must(t.hostGame()).game.later, 6);
    }
    expect(city.time - time).toBeLessThan(20);
    expect(await ask(0, "hour", { hour: "" })).toBe("refused");
    expect(await ask(0, "hour", { hour: "25" })).toBe("refused");
  });

  test("the weather changes for everybody. Every kind in the list is one the sky knows", async () => {
    for (const { value } of SKIES) {
      if (value === "changing" || value === "clear") continue;
      expect(weatherAt(value, 1, 500, 1), value).not.toEqual(weatherAt("clear", 1, 500, 1));
    }
    expect(await ask(1, "weather", { sky: "snow" })).toBe("accepted");
    for (const i of [0, 1]) expect(must(t.game(i)).game.sky).toBe("snow");
    expect(weatherIn(city.settings, city.time, city.mood.sky).snow).toBeGreaterThan(0.1);
    expect(await ask(1, "weather", { sky: "frogs" })).toBe("refused");
  });

  test("a car stands beside them, and not on top of them", async () => {
    for (const name of ["pipkin", "fire-engine"]) {
      const { hero } = must(city.guests.get(idOf(0)));
      const before = new Set(city.town.loose);
      expect(await ask(0, "car", { car: name })).toBe("accepted");
      const car = must(city.town.loose.find((c) => !before.has(c)));
      expect(car.vehicle.name).toBe(name);
      expect(city.town.driverOf(car)).toBeNull();
      const far = Math.hypot(car.x - hero.x, car.y - hero.y);
      expect(far).toBeGreaterThan(car.wide / 2 + 0.4);
      expect(far).toBeLessThan(8);
    }
    expect(await ask(0, "car", { car: "tramcar" })).toBe("refused");
    expect(await ask(0, "car", { car: "spaceship" })).toBe("refused");
  });

  test("a save keeps the clock and the sky, and a release puts them back", async () => {
    await ask(0, "weather", { sky: "fog" });
    await ask(0, "hour", { hour: "3" });
    const world = must(game.world);
    const head = must(t.hostGame()).game;
    const data = JSON.parse(JSON.stringify(world.toSave(head, city)));
    const back = world.fromSave(data, {} as never).head;
    expect(back.sky).toBe("fog");
    expect(back.later).toBeCloseTo(head.later, 6);
    must(world.withoutTools)(back, city);
    expect(back).toMatchObject({ later: 0, sky: null });
  });

  test("the panel offers what the owner's device knows", async () => {
    const ids = pageTools.tools.map((p) => p.id);
    expect(ids).toEqual(["cash", "bank", "left", "hour", "weather", "car"]);
    expect(CARS.length).toBeGreaterThan(30);
    expect(await ask(0, "fly", {})).toBe("refused");
    // Nobody who roams free has a day that could end.
    expect(await ask(0, "bank", { n: 100 })).toBe("refused");
    expect(await ask(0, "left", { left: "15" })).toBe("refused");
  });

  test("with a quota: money goes straight into the bank, and a day is over sooner", async () => {
    await begin({ mode: "quota" });
    const { x, y } = city.home;
    const still = { h: 0, z: 0, dir: 0, v: 0, shop: 0, burns: false, sprays: false, helmet: false };
    const p = { x, y, ...still, health: 100, armour: 0, left: 0, arm: 0, blows: 0, sound: 0 };
    for (const i of [0, 1]) t.setControls(i, { ...NEUTRAL, p: { ...p, state: "stand" } });
    await t.advance(400);
    // They all say where the day begins.
    for (const i of [0, 1]) {
      const h = must(t.sessions[i]).attach();
      await t.run((h as Handle).act({ type: "pick", place: 0 }));
    }
    await t.advance(2600);
    const run = () => must(must(t.game(1)).game.run);
    expect(run().phase).toBe("day");
    expect(await ask(1, "bank", { n: 6250 })).toBe("accepted");
    expect(run()).toMatchObject({ banked: 6250, total: 6250 });
    expect(must(city.guests.get(idOf(1))).tally).toMatchObject({ banked: 6250 });
    expect(await ask(0, "left", { left: "40" })).toBe("refused");
    expect(await ask(0, "left", { left: "15" })).toBe("accepted");
    expect(run().until - city.time).toBeLessThan(15.1);
    await t.advance(16_000);
    expect(run().phase).toBe("night");
    expect(await ask(0, "bank", { n: 100 })).toBe("refused");
  });
});
