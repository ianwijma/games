import { describe, expect, test, vi } from "vitest";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { Carts, VENDORS } from "./carts";
import { doorOf } from "./layout";
import { unitsOf } from "./units";

vi.setConfig({ testTimeout: 60_000 });

const city = makeCity(defaults());
const finder = new Finder(city);
const all = new Carts(city, finder).near(-9000, -9000, 9000, 9000);
const units = [...finder.everyHouse()].flatMap((h) => unitsOf(city, h));

describe("food carts", () => {
  test("every kind stands somewhere, and most of all where it is busy", () => {
    const kinds = new Set(all.map((c) => c.vendor.id));
    expect(kinds.size).toBe(VENDORS.length);
    expect(all.length).toBeGreaterThan(150);
    expect(all.length).toBeLessThan(1500);
    expect(new Set(all.map((c) => c.key)).size).toBe(all.length);
    const zones = new Map<string, number>();
    for (const c of all) {
      const zone = finder.blockAt(c.x, c.y)?.zone ?? "beach";
      zones.set(zone, (zones.get(zone) ?? 0) + 1);
    }
    expect(zones.get("downtown") ?? 0).toBeGreaterThan(zones.get("suburbs") ?? 0);
    expect(zones.get("beach") ?? 0, "on the sand").toBeGreaterThan(10);
  });

  test("a sausage sizzle stands in front of every hardware shop", () => {
    const hardware = units.filter((u) => ["hardware", "homedespot"].includes(u.kind.id));
    const sizzles = all.filter((c) => c.key.startsWith("sizzle:"));
    expect(hardware.length).toBeGreaterThan(5);
    expect(sizzles.length).toBe(hardware.length);
  });

  test("never in a building, and never before the door of a shop", () => {
    const doors = units.map((u) => {
      const { door } = doorOf(u.kind, u.wide, u.seed);
      return { x: u.x + door * u.ux + 1.5 * u.uy, y: u.y + door * u.uy - 1.5 * u.ux };
    });
    let blocked = 0;
    for (const c of all) {
      for (const h of finder.housesIn(c.x - 1, c.y - 1, c.x + 1, c.y + 1)) {
        const [dx, dy] = [c.x - h.x, c.y - h.y];
        const [a, b] = [dx * h.ux + dy * h.uy, dy * h.ux - dx * h.uy];
        const inside = Math.abs(a) < h.width / 2 - 0.1 && Math.abs(b) < h.depth / 2 - 0.1;
        expect(inside, `${c.vendor.name} at ${c.x.toFixed()}, ${c.y.toFixed()}`).toBe(false);
      }
      if (doors.some((d) => Math.hypot(d.x - c.x, d.y - c.y) < 2)) blocked++;
    }
    expect(blocked).toBe(0);
  });

  test("the same map has the same carts, wherever you look from", () => {
    const again = new Carts(city, finder);
    for (const c of all.slice(0, 60)) {
      const [same] = again.near(c.x - 1, c.y - 1, c.x + 1, c.y + 1).filter((o) => o.key === c.key);
      expect(same).toEqual(c);
    }
  });
});
