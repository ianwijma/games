import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import type { Body } from "./body";
import { Flow } from "./flow";
import { Rides } from "./rides";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity({ ...defaults(), "transit-mix": "tram-and-express" });
const around = (x: number, y: number, r = 170) => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });
/** The middle of a main tram line: everything meets there. */
const busy = (() => {
  const { transit, x, y } = city.islands[0] as City["islands"][0];
  const stop = transit.stops
    .filter((s) => s.system === "tram")
    .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
  if (!stop) throw new Error("No tram on this map");
  return stop;
})();

function start(cars = 30, walkers = 40): { flow: Flow; rides: Rides } {
  const rides = Rides.of(city);
  const flow = new Flow(city, rides.street());
  rides.live = flow;
  Object.assign(flow, { cars, walkers, hour: 17 });
  return { flow, rides };
}

/** The four corners of every part of a vehicle, a bit smaller than it is. */
function rects(b: Body) {
  const parts = Math.max(1, Math.round(b.long / 6));
  const spot = { x: 0, y: 0 };
  return Array.from({ length: parts }, (_, k) => {
    const s = b.s - b.long / 2 + ((k + 0.5) * b.long) / parts;
    b.locate(s - 0.8, spot);
    const [px, py] = [spot.x, spot.y];
    b.locate(s + 0.8, spot);
    const len = Math.hypot(spot.x - px, spot.y - py) || 1;
    return {
      x: (px + spot.x) / 2,
      y: (py + spot.y) / 2,
      dx: (spot.x - px) / len,
      dy: (spot.y - py) / len,
      long: b.long / parts / 2 - 0.25,
      wide: b.wide / 2 - 0.2,
    };
  });
}
type Rect = ReturnType<typeof rects>[number];
function overlap(a: Rect, b: Rect): boolean {
  for (const [ux, uy] of [
    [a.dx, a.dy],
    [-a.dy, a.dx],
    [b.dx, b.dy],
    [-b.dy, b.dx],
  ] as const) {
    const reach = (r: Rect) =>
      Math.abs(r.dx * ux + r.dy * uy) * r.long + Math.abs(-r.dy * ux + r.dx * uy) * r.wide;
    if (Math.abs((a.x - b.x) * ux + (a.y - b.y) * uy) > reach(a) + reach(b)) return false;
  }
  return true;
}

describe("traffic", () => {
  test("nobody drives through anybody, and it keeps moving", () => {
    const { flow } = start();
    const view = around(busy.x, busy.y);
    const [seconds, step] = [150, 0.1];
    let [touching, looked, moving] = [0, 0, 0];
    const kinds = new Set<string>();
    const bad: string[] = [];
    // Four moments of the day one after the other: with only one it depends on luck. Two of them in the morning, because then
    // most lorries drive, and it goes on until one came by.
    for (let k = 0; k * step < seconds * (kinds.size < 4 ? 10 : 4); k++) {
      const round = Math.floor((k * step) / seconds);
      flow.hour = round < 2 ? 17 : 9;
      flow.advance(100 + round * 50 + k * step, view);
      if (k % 5 !== 0 || (k * step) % seconds < 5) continue;
      const list = flow.bodies.map((b) => ({ b, own: rects(b) }));
      for (let i = 0; i < list.length; i++) {
        const { b, own } = list[i] as (typeof list)[0];
        kinds.add(b.kind);
        looked++;
        if (b.v > 1 || b.service) moving++;
        for (let j = i + 1; j < list.length; j++) {
          const o = list[j] as (typeof list)[0];
          if (Math.abs(o.b.x - b.x) + Math.abs(o.b.y - b.y) > 60) continue;
          if (!own.some((p) => o.own.some((q) => overlap(p, q)))) continue;
          touching++;
          if (bad.length < 12) {
            bad.push(
              `${b.kind} and ${o.b.kind} at ${b.x.toFixed()}, ${b.y.toFixed()} after ${(k * step).toFixed(1)} s`,
            );
          }
        }
      }
    }
    expect([...kinds].sort()).toEqual(["bus", "car", "heavy", "tram"]);
    expect(looked).toBeGreaterThan(8000);
    // Nearly all of it is two that squeeze past each other where two wide roads fork at a small angle.
    // See the known gaps in docs/crime-or-die/map-generator.md.
    expect(touching / looked, `touching: ${bad.join("; ")}`).toBeLessThan(0.01);
    expect(moving / looked, "part that moves").toBeGreaterThan(0.45);
    // The lights of this junction, the biggest of the map, take 85 seconds to go round.
    const stuck = flow.bodies.filter((b) => b.still > 120);
    expect(stuck.length / flow.bodies.length, "part that is stuck").toBeLessThan(0.05);
  });

  test("the same map starts with the same cars, wherever you looked first", () => {
    const names = (flow: Flow) =>
      flow.bodies
        .filter((b) => b.car && Math.abs(b.x - busy.x) < 150 && Math.abs(b.y - busy.y) < 150)
        .map((b) => `${b.id} ${b.vehicle?.name} ${b.colour.join()} ${b.x.toFixed(1)}`)
        .sort();
    const [a, b] = [start().flow, start().flow];
    a.advance(500, around(busy.x, busy.y));
    b.advance(400, around(busy.x + 2500, busy.y - 800));
    b.advance(500, around(busy.x, busy.y));
    expect(names(a).length).toBeGreaterThan(15);
    expect(names(b)).toEqual(names(a));
  });

  test("trams and buses keep to their timetable, also in busy traffic", () => {
    const { flow, rides } = start(35);
    const view = around(busy.x, busy.y, 260);
    const late: number[] = [];
    for (let k = 0; k < 3000; k++) {
      flow.advance(1000 + k * 0.1, view);
      if (k < 600 || k % 50 !== 0) continue;
      for (const s of rides.street()) {
        for (let n = 0; n < s.count; n++) {
          const real = flow.riding(s.id, n, flow.now);
          const plan = s.place(n, flow.now);
          if (!real || !plan || real.leg !== plan.leg) continue;
          const off = Math.abs(plan.at - real.at);
          late.push(Math.min(off, Math.abs((s.legs[real.leg]?.long ?? 0) - off)));
        }
      }
    }
    late.sort((p, q) => p - q);
    expect(late.length).toBeGreaterThan(80);
    // It differs a lot from stop to stop: on twelve maps it lay between 22 and 240, and 138 on average.
    expect(late[Math.floor(late.length / 2)], "metres off, the middle one").toBeLessThan(260);
  });

  test("nobody walks over a road where cars have green, and people get over", () => {
    const { flow } = start(20, 90);
    const view = around(busy.x, busy.y);
    let [over, run] = [0, 0];
    for (let k = 0; k < 900; k++) {
      flow.advance(50 + k * 0.1, view);
      for (const w of flow.people.walkers) {
        if (w.state !== "cross") continue;
        over++;
        for (const b of flow.bodies) {
          if (b.v < 1) continue;
          const [dx, dy] = [w.x - b.x, w.y - b.y];
          const [on, side] = [dx * b.dx + dy * b.dy, dy * b.dx - dx * b.dy];
          if (Math.abs(on) < b.long / 2 && Math.abs(side) < b.wide / 2) run++;
        }
      }
    }
    expect(flow.people.walkers.length).toBeGreaterThan(40);
    expect(over).toBeGreaterThan(300);
    expect(run / over, "part of the steps under a car").toBeLessThan(0.004);
  });

  test("a person who is hit flies, lies down, gets up and walks on", () => {
    const { flow } = start(0, 90);
    const view = around(busy.x, busy.y);
    flow.advance(50, view);
    const w = flow.people.walkers.find((o) => o.state === "walk");
    if (!w) throw new Error("Nobody walks");
    const [x, y] = [w.x, w.y];
    expect(flow.people.hit(w, 14, 0, true)).toBe(true);
    expect(flow.people.hit(w, 14, 0, true)).toBe(false);
    const states = new Set<string>();
    let far = 0;
    for (let k = 1; k < 300; k++) {
      flow.advance(50 + k * 0.1, view);
      states.add(w.state);
      if (w.state === "lie") far = Math.hypot(w.x - x, w.y - y);
    }
    expect([...states]).toEqual(expect.arrayContaining(["fly", "lie", "back"]));
    expect(far).toBeGreaterThan(7);
    expect(far).toBeLessThan(26);
    expect(["fly", "lie"]).not.toContain(w.state);
  });

  test("roads are as full when you race through the city as when you stand still", () => {
    const { flow } = start(30, 0);
    const [from, to] = [-900, 900];
    let [seen, count] = [0, 0];
    const wide = { x: 90, y: 60 };
    for (let k = 0; k < 600; k++) {
      const x = busy.x + from + ((to - from) * k) / 600;
      const view = { x0: x - wide.x, y0: busy.y - wide.y, x1: x + wide.x, y1: busy.y + wide.y };
      flow.advance(100 + k * 0.1, view);
      if (k < 50) continue;
      // Per kilometre of road, because the roads differ from place to place.
      const road = flow.roads.stretchesIn(view.x0, view.y0, view.x1, view.y1).reduce((sum, s) => {
        let long = 0;
        const spot = { x: 0, y: 0 };
        for (let d = 0; d < s.line.long; d += 5) {
          s.line.locate(d, spot);
          if (Math.abs(spot.x - x) < wide.x && Math.abs(spot.y - busy.y) < wide.y) long += 5;
        }
        return sum + (long / 1000) * ([0, 2.6, 2.4, 2, 1][s.road] as number);
      }, 0);
      count += road * 30;
      seen += flow.bodies.filter(
        (b) => b.car && Math.abs(b.x - x) < wide.x && Math.abs(b.y - busy.y) < wide.y,
      ).length;
    }
    expect(seen / count, "part of the cars there should be").toBeGreaterThan(0.62);
  });

  test("a car that drove out of sight is still there when you turn round", () => {
    const { flow } = start(30, 0);
    const [here, there] = [around(busy.x, busy.y, 60), around(busy.x + 420, busy.y, 60)];
    for (let k = 0; k < 60; k++) flow.advance(100 + k * 0.1, here);
    const before = new Set(flow.bodies.filter((b) => b.car).map((b) => b.id));
    for (let k = 60; k < 110; k++) flow.advance(100 + k * 0.1, there);
    flow.advance(111.1, here);
    const back = flow.bodies.filter((b) => b.car && before.has(b.id)).length;
    expect(back / before.size).toBeGreaterThan(0.5);
  });

  test("a car that was taken leaves an empty place for a while", () => {
    const { flow } = start(40, 0);
    const view = around(busy.x, busy.y);
    flow.advance(50, view);
    const b = flow.bodies.find((o) => o.car) as Body;
    flow.take(b);
    for (let k = 1; k < 400; k++) flow.advance(50 + k * 0.1, view);
    expect(flow.bodies.some((o) => o.id === b.id)).toBe(false);
  });
});
