/** The prison: you get into every room and out again, everybody can do their work, and there is a free cell for who plays. */
import { describe, expect, it, vi } from "vitest";
import { DESIGNS } from "../map/designs";
import { finderOf, type House } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { BUILDING, BUILDING_STRIDE, type City } from "../map/types";
import { civicFloors, civicOf, civicRoom } from "./civic";
import { civicSiteOf, DOORS } from "./civicsite";
import { isDue, LIES } from "./duty";
import { roomOf } from "./floors";
import { Inside } from "./inside";
import type { Point } from "./layout";
import { FREE, spotOf } from "./plan";
import { PRISON_KIT } from "./prisonkit";
import { PRISON } from "./prisonplans";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

/** A city with a prison out at sea, where nothing stands beside it. */
function withPrison(): { city: City; house: House } {
  const off = { "nature-island": false, "boat-islands": "none", railway: false };
  const city = makeCity({ ...defaults(), "island-count": 1, ...off });
  const [main] = city.islands;
  if (!main) throw new Error("No island");
  const last = main.buildingKind.length - 1;
  const buildings = main.buildings.slice();
  const put = (at: number, v: number) => {
    buildings[last * BUILDING_STRIDE + at] = v;
  };
  put(BUILDING.x, main.x + 9000);
  put(BUILDING.y, main.y);
  put(BUILDING.ux, 1);
  put(BUILDING.uy, 0);
  put(BUILDING.width, 78);
  put(BUILDING.depth, 61);
  put(BUILDING.height, 7);
  const buildingKind = main.buildingKind.slice();
  buildingKind[last] = DESIGNS.findIndex((d) => d.name === "prison");
  const own = { ...city, islands: [{ ...main, buildings, buildingKind }] };
  const house = [...finderOf(own).everyHouse()].find((h) => h.index === last);
  if (!house) throw new Error("No house");
  return { city: own, house };
}
const { city, house } = withPrison();
const mall = civicOf(city, house);
const site = civicSiteOf(city, house);
if (!mall || !site) throw new Error("It is shut");
const [unit] = civicFloors(mall);
if (!unit) throw new Error("No floor");
const room = civicRoom(unit);
const plan = site.plans[0] as readonly string[];
const crew = room.halls?.crew ?? [];

/** Everywhere somebody gets on foot from a spot, in steps of a quarter of a metre. */
function flood(inside: Inside, from: Point): Set<string> {
  const seen = new Set<string>();
  const queue: Point[] = [from];
  for (let head = 0; head < queue.length; head++) {
    const p = queue[head] as Point;
    for (const [da, db] of [
      [0.25, 0],
      [-0.25, 0],
      [0, 0.25],
      [0, -0.25],
    ] as const) {
      const q = { a: p.a + da, b: p.b + db };
      const key = `${Math.round(q.a * 4)},${Math.round(q.b * 4)}`;
      if (seen.has(key) || q.a < 0 || q.b < 0 || !inside.holds(q)) continue;
      if (q.a > room.wide || q.b > room.deep) continue;
      const pushed = inside.push(q, 0.3);
      if (Math.hypot(pushed.a - q.a, pushed.b - q.b) > 0.12) continue;
      seen.add(key);
      queue.push(q);
    }
  }
  return seen;
}
const isNear = (seen: Set<string>, p: Point): boolean => {
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      if (seen.has(`${Math.round(p.a * 4) + i},${Math.round(p.b * 4) + j}`)) return true;
    }
  }
  return false;
};

describe("the drawing", () => {
  it("is whole, and every sign means something", () => {
    const [first] = PRISON.floors;
    const text = first?.plan ?? [];
    expect(text).toHaveLength(61);
    for (const [n, line] of text.entries()) expect(line.length, `line ${n}`).toBe(78);
    const known = new Set([...Object.keys(PRISON_KIT.signs), ...`#=VGTx${FREE}${DOORS}`]);
    expect([...new Set(text.join(""))].filter((c) => !known.has(c))).toEqual([]);
  });

  it("has a name for every bit of floor, and no name twice", () => {
    const lost: string[] = [];
    plan.forEach((text, line) => {
      [...text].forEach((c, column) => {
        if (c === FREE && !room.halls?.placeAt?.(spotOf(plan, site, line, column))) {
          lost.push(`${line},${column}`);
        }
      });
    });
    expect(lost).toEqual([]);
    const names = PRISON.floors.flatMap((f) => f.rooms.map((r) => r[2]));
    expect(new Set(names).size).toBe(names.length);
    // Every rack belongs to a room that is there.
    for (const name of Object.keys(PRISON_KIT.racks)) expect(names).toContain(name);
    expect(new Set(room.halls?.racks?.map((r) => r.unit.title?.name)).size).toBe(4);
  });
});

describe("the prison", () => {
  it("lets you walk into every room and out of every door", () => {
    const inside = new Inside(unit, room);
    inside.people.length = 0;
    const exits = room.halls?.exits ?? [];
    expect(exits.length).toBeGreaterThan(10);
    const [front] = exits;
    if (!front) throw new Error("No door");
    const seen = flood(inside, { a: front.a - front.da, b: front.b - front.db });
    const shut: string[] = [];
    plan.forEach((text, line) => {
      [...text].forEach((c, column) => {
        if (c !== FREE && !DOORS.includes(c)) return;
        if (!isNear(seen, spotOf(plan, site, line, column))) shut.push(`${line},${column}`);
      });
    });
    expect(shut).toEqual([]);
    for (const e of exits) {
      expect(isNear(seen, { a: e.a - e.da * 0.6, b: e.b - e.db * 0.6 })).toBe(true);
    }
  });

  it("has everybody at work by day, and most of them asleep at night", () => {
    const at = (hour: number) => crew.filter((c) => isDue(c.when, hour));
    const inmates = (hour: number) => at(hour).filter((c) => c.who === "prisoner");
    expect(at(10).length).toBeGreaterThan(38);
    // More than on the fullest floor of a hospital, and a phone gets slow.
    expect(at(15).length).toBeLessThan(65);
    expect(inmates(10).length).toBeGreaterThan(20);
    const lies = inmates(2).filter((c) => c.round.stops.every((s) => LIES.has(s.pose)));
    expect(lies.length).toBeGreaterThan(12);
    expect(at(2).filter((c) => c.who === "guard").length).toBeGreaterThan(3);
  });

  it("lets everybody walk only over the floor, and stand where there is room", () => {
    const inside = new Inside(unit, room);
    inside.people.length = 0;
    const wrong: string[] = [];
    for (const [n, c] of crew.entries()) {
      expect(c.round.long, `${n} ${c.who}`).toBeLessThan(400);
      for (let t = 0; t < c.round.long; t += 0.5) {
        const m = c.round.at(t);
        if (m.v <= 0 || m.pose === "gone") continue;
        const inWall = room.walls.some((w) => m.a > w.a0 && m.a < w.a1 && m.b > w.b0 && m.b < w.b1);
        if (inWall) wrong.push(`${n} ${c.who} at ${m.a.toFixed(1)}, ${m.b.toFixed(1)}`);
      }
      for (const s of c.round.stops) {
        if (LIES.has(s.pose) || ["sit", "desk", "gone"].includes(s.pose)) continue;
        const pushed = inside.push(s, 0.2);
        const off = Math.hypot(pushed.a - s.a, pushed.b - s.b);
        if (off > 0.25) wrong.push(`${n} ${c.who} stands in something: ${s.pose} ${s.a}, ${s.b}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("has free cells for eight who play, also at night", () => {
    const beds = room.halls?.care?.beds.filter((b) => b.wakes) ?? [];
    const taken = (p: Point) =>
      crew.some((c) =>
        c.round.stops.some((s) => LIES.has(s.pose) && Math.hypot(s.a - p.a, s.b - p.b) < 1),
      );
    const free = beds.filter((b) => !taken(b));
    expect(free.length).toBeGreaterThanOrEqual(8);
    const inside = new Inside(unit, room);
    inside.people.length = 0;
    for (const bed of free) {
      for (const out of bed.outs) {
        const pushed = inside.push(out, 0.3);
        expect(Math.hypot(pushed.a - out.a, pushed.b - out.b)).toBeLessThan(0.3);
      }
    }
  });

  it("is the same on every device", () => {
    const [again] = civicFloors(civicOf({ ...city }, house) ?? mall);
    expect(JSON.stringify(again && roomOf(again))).toBe(JSON.stringify(room));
  });
});
