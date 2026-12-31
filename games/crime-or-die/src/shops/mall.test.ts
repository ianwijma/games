import { describe, expect, test, vi } from "vitest";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { floorsOf, mallOf, mallPlan, mallRoom } from "./mall";
import { HIGH_END } from "./special";
import type { Mall } from "./unit";

vi.setConfig({ testTimeout: 60_000 });

const city = makeCity(defaults());
const malls = [...new Finder(city).everyHouse()].flatMap((h) => mallOf(city, h) ?? []);
const floors = malls.map((m) => floorsOf(m).map((unit) => ({ unit, room: mallRoom(unit) })));
const each = (check: (f: (typeof floors)[0][0], mall: Mall) => void) =>
  floors.forEach((list, k) => {
    for (const f of list) check(f, malls[k] as Mall);
  });

describe("malls", () => {
  test("there are a few on every island with a city: high ones downtown, low ones elsewhere", () => {
    expect(malls.length).toBeGreaterThan(12);
    const levels = (zone: string) => malls.filter((m) => m.zone === zone).map((m) => m.levels);
    expect(Math.min(...levels("downtown"))).toBeGreaterThanOrEqual(4);
    expect(levels("suburbs")).toContain(1);
    expect(levels("poor-side")).toContain(3);
    const shops = (m: Mall) =>
      (floors[malls.indexOf(m)] ?? []).reduce((n, f) => n + (f.room.halls?.stalls.length ?? 0), 0);
    const best = (zone: string) =>
      Math.max(...malls.filter((m) => m.zone === zone).map((m) => shops(m)));
    expect(best("downtown")).toBeGreaterThan(best("poor-side"));
    for (const m of malls) expect(shops(m), m.title.name).toBeGreaterThan(5);
  });

  test("from every door you can walk to every shop, every till and every escalator", () => {
    each(({ unit, room }) => {
      const { halls, grid } = room;
      if (!halls) throw new Error("No hall");
      const start = halls.exits[0]
        ? { a: halls.exits[0].a, b: 1.5 }
        : (halls.lifts[0]?.out as { a: number; b: number });
      const seen = grid.reach(start);
      const there = (p: { a: number; b: number }, what: string) => {
        const [i, j] = [grid.col(p.a), grid.row(p.b)];
        const near = [-1, 0, 1].some((di) =>
          [-1, 0, 1].some((dj) => seen[(j + dj) * grid.cols + i + di] === 1),
        );
        expect(near, `${what} in ${unit.key}`).toBe(true);
      };
      for (const t of room.tills) there(t.pay, `till of ${t.of?.kind.name}`);
      for (const e of halls.exits) there({ a: e.a - e.da * 1.5, b: e.b - e.db * 1.5 }, "door");
      for (const l of halls.lifts) there(l, "escalator");
      expect(halls.stalls.length).toBeGreaterThan(3);
      expect(new Set(room.tills.map((t) => t.of?.key)).size).toBe(halls.stalls.length);
    });
  });

  test("come in three shapes, and each has a food court with counters round shared tables", () => {
    const shapes = new Set(malls.map((m) => mallPlan(m, 0).shape));
    expect([...shapes].sort()).toEqual(["loop", "square", "straight"]);
    floors.forEach((list, k) => {
      const top = list[list.length - 1];
      const counters = top?.room.halls?.stalls.filter((s) => s.room.open) ?? [];
      expect(counters.length, malls[k]?.title.name).toBeGreaterThanOrEqual(5);
      for (const c of counters) expect(c.unit.kind.goods[0]?.does).toMatch(/snack|coffee/);
      const tables = top?.room.halls?.things.filter((t) => t.thing === "cafe") ?? [];
      expect(tables.length, malls[k]?.title.name).toBeGreaterThan(7);
      // Nowhere else in the mall is there another one.
      for (const f of list.slice(0, -1)) {
        expect(f.room.halls?.stalls.some((s) => s.room.open)).toBe(false);
      }
    });
  });

  test("shops lie next to each other, and hardly any comes twice in one mall", () => {
    floors.forEach((list) => {
      const on = list.map((f) => f.room.halls?.stalls.map((s) => s.unit.kind.id) ?? []);
      on.forEach((kinds, k) => {
        // In a very high one a shop can come back, but never on the same floor or the next.
        const both = [...kinds, ...(on[k + 1] ?? [])];
        expect(new Set(both).size).toBe(both.length);
      });
      const all = on.flat();
      if (list.length < 3) expect(new Set(all).size).toBe(all.length);
      else expect(new Set(all).size / all.length).toBeGreaterThan(0.6);
      for (const { room } of list) {
        const rects = room.halls?.stalls.map((s) => s.rect) ?? [];
        rects.forEach((p, i) => {
          for (const q of rects.slice(i + 1)) {
            const over =
              Math.min(p.a1, q.a1) - Math.max(p.a0, q.a0) > 0.01 &&
              Math.min(p.b1, q.b1) - Math.max(p.b0, q.b0) > 0.01;
            expect(over).toBe(false);
          }
        });
      }
    });
  });

  test("the escalators bring you up and down again, onto a free floor", () => {
    for (const list of floors) {
      for (const [level, { room }] of list.entries()) {
        const ways = room.halls?.lifts.map((l) => l.to).sort() ?? [];
        const want = [level - 1, level + 1].filter((l) => l >= 0 && l < list.length);
        expect(ways).toEqual(want);
        for (const l of room.halls?.lifts ?? []) {
          const { grid } = list[l.to]?.room ?? room;
          expect(grid.at(grid.col(l.out.a), grid.row(l.out.b))).not.toBe(1);
        }
      }
    }
  });

  test("shops for the rich are in malls of the rich, not in those of the poor", () => {
    const rich = new Set(HIGH_END.map((k) => k.id));
    const count = (zones: string[]) =>
      floors
        .filter((_, k) => zones.includes((malls[k] as Mall).zone))
        .flat()
        .flatMap((f) => f.room.halls?.stalls ?? [])
        .filter((s) => rich.has(s.unit.kind.id)).length;
    expect(count(["downtown", "rich-side"])).toBeGreaterThan(8);
    expect(count(["poor-side"])).toBe(0);
  });
});
