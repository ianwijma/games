/** The stalls in stations: every kiosk sells something, whoever stands at it can buy it, and nowhere else. */
import { expect, test, vi } from "vitest";
import { parkedIn } from "../drive/parked";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { onMap } from "../map/stations";
import type { City, Station } from "../map/types";
import { STALL, STALLS } from "../shops/kiosks";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity(defaults());
const rides = Rides.of(city);

/** Somebody in a station, at a spot of it that is `off` metres before the front of a kiosk. */
function standAt(island: number, s: Station, off: number, part = 0.5) {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const world = new World(flow, 0, 0, parkedIn, undefined, rides);
  const { travels, hero } = world;
  const kiosk = s.things.find((t) => t.kind === "kiosk");
  if (!travels || !kiosk) throw new Error("no kiosk");
  const floor = s.floors.findIndex(
    (f) =>
      Math.abs(f.z - kiosk.z) < 0.4 &&
      f.a[0] <= kiosk.a[0] &&
      f.a[1] >= kiosk.a[1] &&
      f.b[0] <= kiosk.b[0] &&
      f.b[1] >= kiosk.b[1],
  );
  const a = kiosk.a[0] + (kiosk.a[1] - kiosk.a[0]) * part;
  const [x, y] = onMap(s, a, kiosk.b[1] + off);
  const z = s.ground + (s.floors[floor]?.z ?? 0);
  Object.assign(hero, { x, y });
  const walk = travels.walkOf(island, s.stop);
  travels.now = {
    ...{ kind: "station", island, stop: s.stop, walk },
    at: { on: { kind: "floor", station: s, floor }, z },
  };
  return { world, kiosk };
}
const all = city.islands.flatMap(({ transit }, n) =>
  transit.stations
    .filter((s) => s.things.some((t) => t.kind === "kiosk"))
    .map((s) => ({ n, s, system: transit.lines[s.line]?.system })),
);

test("in every kind of station somebody sells coffee, food or papers", () => {
  expect(new Set(all.map((o) => o.system)).has("train")).toBe(true);
  const names = new Set<string>();
  for (const { n, s } of all) {
    const { world } = standAt(n, s, 0.8);
    const offer = world.offer();
    expect(offer?.goods.length, `${s.plan}`).toBeGreaterThan(1);
    names.add(offer?.shop ?? "");
    expect(world.place()?.name).toBe(offer?.shop);
  }
  for (const name of names) expect(STALLS.map((o) => o.name)).toContain(name);
});

test("you pay for it and it does something, and a few steps away nobody sells anything", () => {
  const { s, n } = all.find((o) => o.s.plan === "central") as (typeof all)[0];
  const { world } = standAt(n, s, 0.8);
  world.vitals.health = 50;
  const goods = world.offer()?.goods ?? [];
  const food = goods.findIndex((g) => g.does === "snack");
  const before = world.score;
  expect(world.buy(food)).toBe(true);
  expect(world.score).toBe(before - (goods[food]?.price ?? 0));
  expect(world.vitals.health).toBeGreaterThan(50);
  expect(standAt(n, s, 3).world.offer()).toBeNull();
  world.hero.down = 1;
  expect(world.offer(), "from the floor").toBeNull();
});

test("a long kiosk is a few stalls, and each sells something else", () => {
  const long = all.find(({ s }) => {
    const k = s.things.find((t) => t.kind === "kiosk");
    return k && k.a[1] - k.a[0] > STALL * 1.6;
  });
  if (!long) throw new Error("no long kiosk");
  const [left, right] = [0.1, 0.9].map((p) => standAt(long.n, long.s, 0.8, p).world.offer()?.shop);
  expect(left).not.toBe(right);
});
