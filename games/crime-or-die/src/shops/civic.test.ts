/**
 * Every police station and hospital of several cities: you get into every room and out again, and everybody can do their
 * work.
 */
import { describe, expect, it, vi } from "vitest";
import { DESIGNS } from "../map/designs";
import { finderOf, type House } from "../map/finder";
import { makeCity } from "../map/generate";
import { PRESETS } from "../map/presets";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { civicFloors, civicOf, civicRoom } from "./civic";
import { civicPlanOf, civicSiteOf, DOORS, levelsIn } from "./civicsite";
import { LIES } from "./duty";
import { doorsOf, roomOf } from "./floors";
import { HOSPITAL_PLANS } from "./hospitalplans";
import { Inside } from "./inside";
import { FREE, fitFloors, fitted, spotOf } from "./plan";
import { STARES } from "./shift";
import { around } from "./sides";
import type { Point } from "./spots";
import { STATION_PLANS } from "./stationplans";
import { onMapOf } from "./units";
import { walled } from "./walled";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

// Together these have a building for every plan. The hospital in the park is 76 metres wide in most, and 64 in one. The tower
// is narrow in the second, shallow in the sixth and both in the last. The sixth has all sorts of small hospitals.
const others = ["station-1", "station-2", "station-3", "d"].map((seed) => ({
  ...defaults(),
  seed,
}));
const special = (["Twelve islands", "Smoke and river"] as const).map((name) => ({
  ...defaults(),
  ...PRESETS.find((p) => p.name === name)?.settings,
  seed: `ward-${name}-3`,
}));
// With its railway this one has a police station that is much wider than it is deep.
const wide = { ...defaults(), seed: "station-3" };
const cities = [
  ...[defaults(), ...others, ...special].map((s) => makeCity({ ...s, railway: false })),
  makeCity(wide),
];
const PLANS = [...STATION_PLANS, ...HOSPITAL_PLANS];
const IDS = PLANS.map((p) => p.id);
const DRAWN = new Set(PLANS.map((p) => p.design));
const designOf = (city: City, h: House) =>
  DESIGNS[city.islands[h.island]?.buildingKind[h.index] ?? -1]?.name ?? "";
const all = cities.flatMap((city) =>
  [...finderOf(city).everyHouse()]
    .filter((h) => DRAWN.has(designOf(city, h)))
    .map((house) => ({ city, house, design: designOf(city, house) })),
);
const open = all.flatMap(({ city, house, design }) => {
  const mall = civicOf(city, house);
  const site = civicSiteOf(city, house);
  if (!mall || !site) return [];
  return [{ city, house, design, site, floors: civicFloors(mall) }];
});
const floors = open.flatMap((o) =>
  o.floors.map((unit, n) => {
    const { level = 0 } = unit.mall ?? {};
    return { ...o, unit, level, plan: o.site.plans[n] as readonly string[], room: civicRoom(unit) };
  }),
);
/** Without those that are the same drawing in the same size, with the same doors shut. */
const different = [
  ...new Map(
    floors.map((f) => {
      const { id, mirror, wide, deep } = f.site;
      return [[id, f.level, mirror, wide.toFixed(2), deep.toFixed(2), ...f.plan].join("\n"), f];
    }),
  ).values(),
];
/** A police station, and every hospital. */
const KINDS = ["police", ...HOSPITAL_PLANS.map((p) => p.id)];
/** One floor of the first one of these. */
const oneOf = (kind: string, level = 0) => {
  const own = floors.find((f) => [f.site.what, f.site.id].includes(kind) && f.level === level);
  if (!own) throw new Error(`No ${kind}`);
  return own;
};

/** Everywhere somebody gets on foot from a spot, in steps of a quarter of a metre. */
function flood(inside: Inside, from: Point): Set<string> {
  const STEP = 0.25;
  const seen = new Set<string>();
  const queue: Point[] = [from];
  for (let head = 0; head < queue.length; head++) {
    const p = queue[head] as Point;
    for (const [da, db] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const q = { a: p.a + da * STEP, b: p.b + db * STEP };
      const key = `${Math.round(q.a / STEP)},${Math.round(q.b / STEP)}`;
      if (seen.has(key) || q.a < -1 || q.b < -1) continue;
      if (q.a > inside.room.wide + 1 || q.b > inside.room.deep + 1 || !inside.holds(q)) continue;
      const pushed = inside.push(q, 0.3);
      if (Math.hypot(pushed.a - q.a, pushed.b - q.b) > 0.12) continue;
      seen.add(key);
      queue.push(q);
    }
  }
  return seen;
}
const near = (seen: Set<string>, p: Point, reach = 2): boolean => {
  const [i, j] = [Math.round(p.a / 0.25), Math.round(p.b / 0.25)];
  for (let di = -reach; di <= reach; di++)
    for (let dj = -reach; dj <= reach; dj++) if (seen.has(`${i + di},${j + dj}`)) return true;
  return false;
};

/** In which columns a flight of stairs of eight signs begins on this line. */
const flightsAt = (plan: readonly string[], line: number): number[] =>
  [...(plan[line] ?? "")].flatMap((_, c) => {
    const first = plan[line - 1]?.[c] !== "z" && plan[line]?.[c - 1] !== "z";
    return first && plan[line]?.slice(c, c + 8) === "zzzzzzzz" ? [c] : [];
  });

describe("the drawings", () => {
  it("are whole, and every floor has the same size", () => {
    for (const p of PLANS) {
      const [first] = p.floors;
      const wide = first?.plan[0]?.length ?? 0;
      for (const { plan } of p.floors) {
        expect(plan.length).toBe(first?.plan.length);
        for (const line of plan) expect(line.length, `${p.id}: ${line}`).toBe(wide);
      }
    }
  });

  it("fit on the floor below in every size, with the stairs above each other", () => {
    for (const p of PLANS) {
      const drawn = p.floors.map((f) => f.plan);
      const across = drawn[0]?.[0]?.length ?? 0;
      const down = drawn[0]?.length ?? 0;
      const { wide, deep } = p.stretch ?? { wide: [across, across], deep: [down, down] };
      const [w0, w1] = wide as [number, number];
      const [d0, d1] = deep as [number, number];
      for (let w = w0; w <= w1; w += 2) {
        for (let d = d0; d <= d1; d += 2) {
          // One that is drawn whole stays as it is.
          const fit = p.stretch
            ? fitFloors(drawn, w, d, p.stretch.behind, p.stretch.middle)
            : { lines: [...Array(down).keys()], columns: [...Array(across).keys()] };
          expect(fit, `${p.id}: ${w} x ${d}`).not.toBeNull();
          if (!fit) continue;
          const plans = drawn.map((f) => fitted(f, fit));
          // Every flight of stairs lies on both floors at the same spot, and the front door in the middle.
          const levels = levelsIn(p);
          for (const { line, column, from } of p.stairs) {
            const row = fit.lines.indexOf(line);
            const [low, high] = [from, from + 1].map((l) =>
              flightsAt(plans[levels.indexOf(l)] ?? [], row).filter(
                (c) => fit.columns[c] === (column ?? fit.columns[c]),
              ),
            );
            expect(low?.length, `${p.id}: stairs on line ${line}`).toBeGreaterThan(0);
            expect(high).toEqual(low);
          }
          const front = plans[0]?.find((text) => text.includes("D")) ?? "";
          const door = (front.indexOf("D") + front.lastIndexOf("D") + 1) / 2;
          expect(Math.abs(door - w / 2)).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it("have a name for every room, and mean something with every sign", () => {
    for (const { site, room, unit, plan } of floors) {
      const lost: string[] = [];
      // Only a porch that was put under the plan has none.
      const { stretch, porch: under } = civicPlanOf(site);
      const porch = stretch || under ? (site.outside[0]?.[0]?.b1 ?? 0) + 1 : 0;
      plan.forEach((text, line) => {
        [...text].forEach((c, column) => {
          if (c !== FREE) return;
          const p = spotOf(plan, site, line, column);
          if (p.b > porch && !room.halls?.placeAt?.(p)) lost.push(`${line},${column}`);
        });
      });
      expect(lost, `${unit.key}`).toEqual([]);
    }
    for (const { id, floors: drawn, kit } of PLANS) {
      const known = new Set([...Object.keys(kit.signs), ...`#=VmGTxzL ${FREE}${DOORS}`]);
      const strange = drawn.flatMap((f) => [...f.plan.join("")].filter((c) => !known.has(c)));
      expect([...new Set(strange)], id).toEqual([]);
    }
  });
});

describe("police stations and hospitals", () => {
  it("are there in every city, and the ones that fit a drawing are open", () => {
    expect(all.length).toBeGreaterThan(12);
    // A police station that is shut is too small for any of them. And there is one of every size.
    const least = Math.min(...STATION_PLANS.map((p) => p.stretch?.wide[0] ?? 0));
    const low = Math.min(...STATION_PLANS.map((p) => p.stretch?.deep[0] ?? 0));
    const shut = all.filter((s) => !open.some((o) => o.house === s.house && o.city === s.city));
    for (const { house, design } of shut) {
      expect(design).toBe("police-station");
      const room = Math.min(house.width / least, house.depth / low);
      expect(room, `${house.width} x ${house.depth}`).toBeLessThan(1.1);
    }
    expect(new Set(open.map((o) => o.site.id)).size).toBe(PLANS.length);
    // The tower in all its sizes, with the stairs and the lift at the same place on every floor.
    const towers = open.filter((o) => o.site.id === "tower");
    const signs = towers.map((o) => `${o.site.plans[0]?.[0]?.length} x ${o.site.plans[0]?.length}`);
    expect([...new Set(signs)].sort()).toEqual(["76 x 40", "76 x 58", "96 x 40", "96 x 58"]);
    for (const { site } of towers) {
      const lifts = site.plans.map((p) => p.findIndex((text) => text.includes("L")));
      expect(new Set(lifts).size).toBe(1);
      expect(new Set(site.plans.map((p) => p.length)).size).toBe(1);
    }
    for (const { house, site } of open) {
      const { stretch } = civicPlanOf(site);
      if (!stretch) continue;
      expect(house.width).toBeGreaterThan(stretch.wide[0] * 0.93);
      expect(house.depth).toBeGreaterThan(stretch.deep[0] * 0.93);
    }
  });

  it.each(IDS)("let you walk into every room, to the stairs and out of every door: %s", (id) => {
    for (const { site, unit, room, level, plan } of different.filter((f) => f.site.id === id)) {
      const inside = new Inside(unit, room);
      inside.people.length = 0;
      const { halls } = room;
      const [front] = halls?.exits ?? [];
      const [stairs] = halls?.lifts ?? [];
      // Upstairs a neighbour may stand against the only door. Then the stairs are the way in, and there is a spot before them.
      const [way, back] = front ? [front, [1.5]] : [stairs, [0.7, 0.5, 0.3, 0.1]];
      if (!way || !halls || (level === 0 && !front)) throw new Error("no door");
      const begins = back.map((far) => ({ a: way.a - way.da * far, b: way.b - way.db * far }));
      const begin = begins.find((p) => {
        const pushed = inside.push(p, 0.3);
        return Math.hypot(pushed.a - p.a, pushed.b - p.b) < 0.1;
      });
      const seen = flood(inside, begin ?? (begins[0] as Point));
      const what = `${unit.key} floor ${level}, ${unit.wide.toFixed(1)} x ${unit.deep.toFixed(1)}`;
      const shut: string[] = [];
      plan.forEach((text, line) => {
        [...text].forEach((c, column) => {
          if (c !== FREE && c !== "L" && !DOORS.includes(c)) return;
          // Stairs are eight metres long, also in a building that makes everything else a bit smaller.
          if (text[column - 1] === "z" || text[column + 1] === "z") return;
          if (!near(seen, spotOf(plan, site, line, column))) shut.push(`${line},${column}`);
        });
      });
      expect(shut, what).toEqual([]);
      for (const l of halls.lifts) expect(near(seen, l), `stairs of ${what}`).toBe(true);
      // Up and down, as far as there are floors.
      const levels = levelsIn(civicPlanOf(site));
      const to = [level + 1, level - 1].filter((l) => levels.includes(l));
      expect([...new Set(halls.lifts.map((l) => l.to))].sort(), what).toEqual(to.sort());
      for (const e of halls.exits) {
        const before = { a: e.a - e.da * 0.6, b: e.b - e.db * 0.6 };
        expect(near(seen, before), `a way out of ${what}`).toBe(true);
      }
    }
  });

  it("have two ways out that do not end against a wall", () => {
    for (const { city, site, unit, room, level } of floors) {
      const exits = room.halls?.exits ?? [];
      // A small hospital may lie in the middle of a much bigger building.
      const least = civicPlanOf(site).porch ? 2 : 3;
      expect(exits.length, `${unit.key} ${level}`).toBeGreaterThanOrEqual(level === 0 ? least : 0);
      for (const e of exits) {
        const [x, y] = onMapOf(unit, e.a + e.da * 1.2, e.b + e.db * 1.2);
        expect(around(city).built(x, y), `${unit.key} ${level}`).toBe(false);
      }
    }
  });

  it("are the same behind the same door on every device", () => {
    for (const kind of KINDS) {
      const { city, house, room } = oneOf(kind);
      const [again] = doorsOf(city, house);
      expect(JSON.stringify(again && roomOf(again))).toBe(JSON.stringify(room));
    }
  });
});

describe("the beds of a hospital", () => {
  it("are for whoever plays: nobody lies in them, and you can stand beside every one", () => {
    const wards = floors.filter((f) => f.site.what === "hospital" && f.level === 0);
    expect(wards.length).toBeGreaterThan(3);
    for (const { unit, room } of wards) {
      const { beds = [], desks = [] } = room.halls?.care ?? {};
      expect(beds.filter((b) => b.wakes).length).toBe(8);
      expect(beds.filter((b) => !b.wakes).length).toBe(2);
      expect(desks.length).toBeGreaterThan(0);
      const inside = new Inside(unit, room);
      // Whoever makes the bed may stand there. That is no furniture.
      inside.people.length = 0;
      for (const { a, b, da, db, outs } of beds) {
        for (const out of outs) {
          // Beside it or at its foot, on free floor.
          expect(Math.hypot(out.a - a, out.b - b)).toBeLessThan(2.4);
          const pushed = inside.push(out, 0.3);
          expect(Math.hypot(pushed.a - out.a, pushed.b - out.b), `${a}, ${b}`).toBeLessThan(0.25);
        }
        // On both of its long sides.
        const aside = outs.map((o) => (o.b - b) * da - (o.a - a) * db);
        expect(Math.max(...aside), `${a}, ${b}`).toBeGreaterThan(0.5);
        expect(Math.min(...aside), `${a}, ${b}`).toBeLessThan(-0.5);
        const taken = (room.halls?.crew ?? []).some((c) =>
          c.round.stops.some((s) => LIES.has(s.pose) && Math.hypot(s.a - a, s.b - b) < 1),
        );
        expect(taken).toBe(false);
      }
    }
  });
});

describe("who works there", () => {
  it("walks only over the floor, and is in time for whoever they meet", () => {
    for (const { unit, room, level } of floors) {
      const inside = new Inside(unit, room);
      const solid = room.things.filter((t) => t.thing === "wardcounter");
      for (const crew of room.halls?.crew ?? []) {
        const what = `${crew.who} of ${unit.key} ${level}`;
        if (crew.round.clock !== null) expect(crew.round.worst, what).toBe(0);
        expect(crew.round.long, what).toBeLessThan(400);
        for (let t = 0; t < crew.round.long; t += 0.25) {
          const at = crew.round.at(t);
          if (at.v === 0 || at.pose === "gone") continue;
          // On their way: never through a wall or a pillar of stone.
          const inWall = [...room.walls, ...solid].some(
            (w) => at.a > w.a0 && at.a < w.a1 && at.b > w.b0 && at.b < w.b1,
          );
          expect(inWall, `${what} at ${t}`).toBe(false);
        }
      }
      expect(inside.people.length).toBe(room.halls?.crew?.length);
    }
  });

  it("does not stand in the furniture", () => {
    // Whoever lies or sits is on it, and a hand may reach over it.
    for (const { unit, room, level } of floors.filter((f) => f.site.what === "hospital")) {
      const wrong: string[] = [];
      for (const crew of room.halls?.crew ?? []) {
        for (const s of crew.round.stops) {
          if (LIES.has(s.pose) || ["sit", "desk", "gone"].includes(s.pose)) continue;
          const hit = room.things.find(
            (t) => s.a > t.a0 + 0.12 && s.a < t.a1 - 0.12 && s.b > t.b0 + 0.12 && s.b < t.b1 - 0.12,
          );
          if (hit) wrong.push(`${crew.who} in a ${hit.thing}`);
        }
      }
      expect(wrong, `${unit.key} ${level}`).toEqual([]);
    }
  });

  it("is at the same place on two devices, wherever they begin to look", () => {
    for (const kind of KINDS) {
      const { unit, room } = oneOf(kind);
      const [one, two] = [new Inside(unit, room), new Inside(unit, room)];
      for (let t = 1000; t < 1090; t += 1 / 60) one.step(1 / 60, null, t, 12);
      for (let t = 1080; t < 1090; t += 1 / 60) two.step(1 / 60, null, t, 12);
      one.people.forEach((p, n) => {
        const q = two.people[n] as typeof p;
        const apart = Math.hypot(p.a - q.a, p.b - q.b);
        expect(apart, `${p.duty?.crew.who} ${n}`).toBeLessThan(0.1);
        expect(q.look).toEqual(p.look);
      });
    }
  });

  /** One floor, with a clock that runs. */
  const opened = ({ unit, room }: (typeof floors)[number], begin: number) => {
    const inside = new Inside(unit, room);
    let now = begin;
    const run = (seconds: number, hour = 12, hero: Point | null = null) => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        now += 1 / 60;
        inside.step(1 / 60, hero, now, hour);
      }
    };
    /** So many seconds in which nobody is on this floor. */
    const later = (seconds: number) => {
      now += seconds;
    };
    return { inside, run, later, clock: () => now };
  };

  it.each(KINDS)("goes home at night, and comes back in the morning: %s", (kind) => {
    const { inside, run } = opened(oneOf(kind), 500);
    const there = () => inside.people.filter((p) => p.duty?.here).length;
    run(1, 13);
    const day = there();
    run(90, 1);
    const night = there();
    // In the smallest hospital there are only a few.
    expect(night).toBeGreaterThan(3);
    expect(night).toBeLessThan(day * 0.75);
    run(60, 13);
    expect(there()).toBe(day);
  });

  it.each(KINDS)("gets up after a blow and goes on with their work: %s", (kind) => {
    const { inside, run, clock } = opened(oneOf(kind), 100);
    run(1);
    const hit = inside.people.filter((p) => p.pose !== "gone");
    for (const p of hit) inside.floor(inside.people.indexOf(p), 3, 1, false, false);
    run(3);
    expect(inside.people.filter((p) => p.down > 0).length).toBeGreaterThan(hit.length / 3);
    // Whoever ran away is back too, from the other end of the biggest building.
    run(90);
    for (const [n, p] of inside.people.entries()) {
      const { duty } = p;
      if (!duty) continue;
      expect(p.down, `${duty.crew.who} ${n}`).toBe(0);
      const at = duty.crew.round.at(clock());
      if (at.pose === "gone" || p.pose === "gone") continue;
      expect(Math.hypot(p.a - at.a, p.b - at.b), `${duty.crew.who} ${n}`).toBeLessThan(1.5);
    }
  });

  it.each(KINDS)("stays down when they are shot, also when nobody looks: %s", (kind) => {
    const { inside, run, later } = opened(oneOf(kind), 100);
    run(1);
    const hit = inside.people.filter((p) => p.pose !== "gone").slice(0, 6);
    expect(hit.length).toBe(6);
    const down = () => hit.filter((p) => p.down > 0).length;
    for (const p of hit) inside.floor(inside.people.indexOf(p), 3, 1, true, false);
    run(60);
    expect(down()).toBe(6);
    // Somebody goes to another floor, and comes back after a minute.
    later(60);
    run(1);
    expect(down()).toBe(6);
    expect(hit.every((p) => p.pose !== "gone")).toBe(true);
    // After five minutes somebody else is there for each of them.
    later(200);
    run(60);
    expect(down()).toBe(0);
    const there = hit.filter((p) => p.duty?.here && p.pose !== "gone");
    expect(there.length).toBeGreaterThan(0);
  });

  it.each(KINDS)("finds a way from right against every wall, and never through one: %s", (kind) => {
    const { room, plan, site } = oneOf(kind);
    const { walls, halls } = room;
    const clear = (p: Point, q: Point) => !walled(walls, p, q, true);
    const [front] = halls?.exits ?? [];
    if (!front) throw new Error("no door");
    const from = { a: front.a - front.da * 1.5, b: front.b - front.db * 1.5 };
    const floor = plan.flatMap((text, line) =>
      [...text].flatMap((c, column) =>
        c === FREE || DOORS.includes(c) ? [spotOf(plan, site, line, column)] : [],
      ),
    );
    let tried = 0;
    const wrong: string[] = [];
    for (const w of walls) {
      for (const part of [0.1, 0.5, 0.9]) {
        const [a, b] = [w.a0 + (w.a1 - w.a0) * part, w.b0 + (w.b1 - w.b0) * part];
        for (const p of [
          { a, b: w.b0 - 0.05 },
          { a, b: w.b1 + 0.05 },
          { a: w.a0 - 0.05, b },
          { a: w.a1 + 0.05, b },
        ]) {
          // Somebody can get there: there is floor on this side of it. Outside of the building there is none.
          const beside = (q: Point) => Math.hypot(q.a - p.a, q.b - p.b) < 1 && clear(p, q);
          if (!clear(p, p) || !floor.some(beside)) continue;
          tried++;
          for (const way of [halls?.way?.(p, from, clear), halls?.way?.(from, p, clear)]) {
            const isWrong = !way || way.some((q, k) => k > 0 && !clear(way[k - 1] as Point, q));
            if (isWrong) wrong.push(`${p.a.toFixed(2)}, ${p.b.toFixed(2)}`);
          }
        }
      }
    }
    expect(tried).toBeGreaterThan(40);
    expect(wrong).toEqual([]);
  });

  it("waits for you when you stand in the way, and then squeezes past", () => {
    const { inside, run } = opened(oneOf("police"), 200);
    // Somebody who walks at this moment.
    let who: (typeof inside.people)[number] | undefined;
    for (let k = 0; k < 400 && !who; k++) {
      run(0.5);
      who = inside.people.find((p) => p.v > 0 && p.pose !== "gone");
    }
    if (!who) throw new Error("Nobody walks");
    const hero = { a: who.a + who.da * 0.6, b: who.b + who.db * 0.6 };
    const from = { a: who.a, b: who.b };
    run(1.5, 12, hero);
    expect(Math.hypot(who.a - from.a, who.b - from.b)).toBeLessThan(0.3);
    run(12, 12, hero);
    expect(Math.hypot(who.a - from.a, who.b - from.b)).toBeGreaterThan(0.5);
  });

  it.each([
    ["park", "open"],
    ["cross", "spot"],
  ])("looks up with hands in the air when you walk into an operation: %s", (id, see) => {
    const above = oneOf(id, 1);
    const { site, plan, room } = above;
    const { inside, run } = opened(above, 1000);
    const name = "Operating room 1";
    // Just inside the door.
    const spots = plan.flatMap((text, line) =>
      [...text].flatMap((c, column) => (c === FREE ? [spotOf(plan, site, line, column)] : [])),
    );
    const hero = spots.filter((p) => room.halls?.placeAt?.(p) === name).pop();
    if (!hero) throw new Error("No theatre");
    const team = () => inside.people.filter((p) => p.duty?.crew.stares === name);
    expect(team().length).toBe(5);
    const inRoom = () => team().filter((p) => room.halls?.placeAt?.(p) === name);
    run(2);
    expect(inRoom().some((p) => p.pose === "hands")).toBe(false);
    run(1, 12, hero);
    const stares = inRoom().filter((p) => p.pose === "hands");
    expect(stares.length).toBeGreaterThan(2);
    for (const p of stares) {
      const far = Math.hypot(hero.a - p.a, hero.b - p.b);
      expect(((hero.a - p.a) * p.da + (hero.b - p.b) * p.db) / far).toBeGreaterThan(0.95);
    }
    // Who lies on the table has other things on their mind.
    expect(inside.people.some((p) => p.pose === see)).toBe(true);
    // They go on, and do not look up a second time as long as you stay.
    run(STARES + 6, 12, hero);
    expect(inRoom().some((p) => p.pose === "hands")).toBe(false);
    expect(inRoom().some((p) => p.pose === "busy")).toBe(true);
    // Out, and in again.
    run(2);
    run(1, 12, hero);
    expect(inRoom().some((p) => p.pose === "hands")).toBe(true);
  });
});
