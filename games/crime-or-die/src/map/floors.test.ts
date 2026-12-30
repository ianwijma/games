import { describe, expect, test, vi } from "vitest";
import { floorOf, floorOfLine, isSeen, landOn, storeysAt } from "./floors";
import { makeCity } from "./generate";
import { fromQuery, toQuery } from "./link";
import { PRESETS } from "./presets";
import { defaults, type Settings } from "./settings";
import type { Transit, TransitLine } from "./types";

vi.setConfig({ testTimeout: 60_000 });

const ALL: Settings = { "transit-mix": "tram-and-express-and-metro" };
const preset = (name: string): Settings => ({
  ...defaults(),
  ...PRESETS.find((p) => p.name === name)?.settings,
  ...ALL,
});
/** Many islands next to each other, so many lines through the sea. And one island with many lines. */
const cities = [
  makeCity({ ...defaults(), ...ALL }),
  makeCity({ ...preset("Twelve islands"), seed: "check-8" }),
  makeCity({ ...preset("City and county"), "metro-lines": 9 }),
];
const islands = cities.flatMap((c) => c.islands);
const metroOf = (t: Transit) => t.lines.filter((l) => l.system === "metro");
const around = (x: number, y: number, r: number) => ({
  x0: x - r,
  y0: y - r,
  x1: x + r,
  y1: y + r,
});

describe("floors", () => {
  test("no two metro lines of an island share a floor or a depth", () => {
    let most = 0;
    for (const { name, transit } of islands) {
      const lines = metroOf(transit);
      most = Math.max(most, lines.length);
      expect(new Set(lines.map(floorOfLine)).size, name).toBe(lines.length);
      expect(new Set(lines.map((l) => l.layer)).size, name).toBe(lines.length);
    }
    // More than the five that once were the limit.
    expect(most).toBeGreaterThan(7);
  });

  test("a tunnel through the sea is as deep on both sides, and has a stop on both", () => {
    let count = 0;
    for (const city of cities) {
      for (const { name, transit } of city.islands) {
        for (const line of metroOf(transit)) {
          if (line.to === undefined) continue;
          const there = city.islands.find((i) => i.name === line.to)?.transit as Transit;
          const back = metroOf(there).find((l) => l.to === name) as TransitLine;
          expect(back.layer, `${name} to ${line.to}`).toBe(line.layer);
          expect(line.stops.length, `${name} to ${line.to}`).toBeGreaterThan(0);
          count++;
        }
      }
    }
    expect(count).toBeGreaterThan(10);
  });

  test("the lift has one line per floor, and only those that run there", () => {
    for (const city of cities) {
      const all = city.islands.map((i) => i.transit);
      for (const t of all) {
        t.stops.forEach((s, n) => {
          if (s.system !== "metro") return;
          const view = around(s.x, s.y, 40);
          const metro = storeysAt(all, view, -1).find((o) => o.name === "Metro");
          const [halls, ...floors] = metro?.floors ?? [];
          expect(halls?.value).toBe("metro");
          for (const f of floors) expect(f.name).toMatch(/^(M\d+|To [^,]+)$/);
          expect(new Set(floors.map((f) => f.floor)).size).toBe(floors.length);
          // Every line that stops here is there, from the top down.
          const here = t.lines.filter((l) => l.stops.includes(n)).map(floorOfLine);
          for (const f of here) expect(floors.map((o) => o.floor)).toContain(f);
          expect(floors.map((f) => f.floor)).toEqual(
            floors.map((f) => f.floor).sort((a, b) => b - a),
          );
        });
      }
    }
  });

  test("outside it shows what hangs over the street there", () => {
    const [city] = cities as [(typeof cities)[number]];
    const all = city.islands.map((i) => i.transit);
    const names = (x: number, y: number, now = 3) =>
      storeysAt(all, around(x, y, 40), now)[0]?.floors.map((f) => f.name);
    const [t] = all as [Transit];
    const station = t.stops.find((s) => s.system === "express") as { x: number; y: number };
    expect(names(station.x, station.y)).toEqual(expect.arrayContaining(["Roofs", "Trains"]));
    expect(names(90_000, 90_000)).toEqual(["Street"]);
    // The floor you are on never disappears under you.
    expect(names(90_000, 90_000, 0)).toEqual(["Roofs", "Street"]);
    const deep = storeysAt(all, around(90_000, 90_000, 40), -4)[1]?.floors;
    expect(deep?.map((f) => f.floor)).toContain(-4);
  });

  test("a floor in a link comes back, however deep, and a map without it takes the deepest it has", () => {
    for (const [value, floor] of [
      ["all", 3],
      ["street", 0],
      ["metro", -1],
      ["metro-1", -2],
      ["metro-14", -15],
    ] as const) {
      const { settings } = fromQuery(toQuery({ ...defaults(), "show-level": value }));
      expect(settings["show-level"]).toBe(value);
      expect(floorOf(settings)).toBe(floor);
    }
    expect(fromQuery("?show-level=metro-0").settings["show-level"]).toBe("all");
    const at = (value: string) => ({ ...defaults(), "show-level": value });
    const t = islands.find((i) => metroOf(i.transit).length > 2)?.transit as Transit;
    const deepest = Math.min(...metroOf(t).map(floorOfLine));
    expect(floorOf(at(landOn([t], at("metro-99"))))).toBe(deepest);
    expect(landOn([t], at("metro-1"))).toBe("metro-1");
    expect(landOn([], at("metro-3"))).toBe("all");
    expect(landOn([], at("trains"))).toBe("trains");
  });

  test("what lies above your floor is gone, what lies below it is not", () => {
    expect([3, 2, 1, 0, -1, -2].map((own) => isSeen(own, 0))).toEqual([
      false,
      false,
      false,
      true,
      false,
      false,
    ]);
    expect([0, -1, -2, -3, -4].map((own) => isSeen(own, -3))).toEqual([
      false,
      false,
      false,
      true,
      true,
    ]);
    // From the halls you look down on all lines.
    expect([-1, -2, -9].every((own) => isSeen(own, -1))).toBe(true);
  });
});
