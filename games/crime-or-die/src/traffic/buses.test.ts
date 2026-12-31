/** Buses to another island, in real traffic: over the bridge and back, and what happens when somebody takes one. */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { Flow } from "./flow";
import { type Crossing, Junctions } from "./junctions";
import { Line } from "./line";
import { Rides } from "./rides";
import type { Arm, Junction } from "./roads";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity(defaults());
const plan = Rides.of(city);
const around = (x: number, y: number, r = 170) => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });
type Spot = { x: number; y: number };
const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** Every half of a bus line that goes to another island, by its number in the list of what drives. */
const halves = (() => {
  let service = 0;
  return city.islands.flatMap(({ transit, name }, island) =>
    transit.lines.flatMap((line, l) => {
      const id = service++;
      if (line.system !== "bus" || line.to === undefined) return [];
      const last = transit.stops[line.stops[line.stops.length - 1] as number];
      return last ? [{ service: id, island, l, line, name, last }] : [];
    }),
  );
})();
const otherOf = (h: (typeof halves)[0]) =>
  halves.find((o) => o.name === h.line.to && o.line.to === h.name) as (typeof halves)[0];

/** A moment just before the first bus leaves the last stop here for the other island. */
function leaves(h: (typeof halves)[0]): number {
  const id = { service: h.service, number: 0 };
  const over = otherOf(h).last.name;
  for (let t = 100; t < 6000; t++) {
    const at = plan.where(id, t);
    if (!at || far(at, h.last) > 20) continue;
    if (plan.stands(id, t) && plan.ahead(id, t, 1)[0]?.name === over) return t;
  }
  throw new Error(`No bus leaves for ${h.line.to}`);
}

function start(cars: number) {
  const rides = Rides.of(city);
  const flow = new Flow(city, rides.street());
  rides.live = flow;
  Object.assign(flow, { cars, walkers: 10, hour: 14 });
  return { flow, rides };
}

describe("a bus to another island", () => {
  test("every one of them has a line on the other side that belongs to it", () => {
    expect(halves.length).toBeGreaterThan(2);
    for (const h of halves) {
      expect(otherOf(h), `${h.name} to ${h.line.to}`).toBeDefined();
      expect(plan.crosses(h.island, h.l)).toBe(true);
    }
    // For the traffic each pair is one line that goes round.
    const own = plan.street().filter((s) => halves.some((h) => h.service === s.id));
    expect(own).toHaveLength(halves.length / 2);
    for (const s of own) {
      expect(s.legs).toHaveLength(1);
      expect(s.phases[0]?.time).toBe(0);
      // Every part begins where the one before it ended, and the last one ends where the first begins.
      s.phases.forEach((p, k) => {
        const next = s.phases[k + 1];
        const end = next ? next.from : (s.phases[0]?.from ?? 0) + (s.legs[0]?.long ?? 0);
        expect(p.to).toBeCloseTo(end, 3);
        if (next) expect(next.time).toBeGreaterThan(p.time);
      });
    }
  });

  test("drives over the bridge in traffic, and stops on the other side", () => {
    for (const h of halves) {
      const other = otherOf(h);
      // Not at the busiest hour: this is about the bridge, and not about a jam before it.
      const { flow, rides } = start(8);
      const id = { service: h.service, number: 0 };
      const street = Math.min(h.service, other.service);
      const begin = leaves(h);
      let last = rides.where(id, begin) as Spot;
      flow.advance(begin, around(last.x, last.y));
      const planned = plan.ahead(id, begin, 1)[0]?.seconds ?? 0;
      let [most, stood, longest, there] = [0, 0, 0, 0];
      for (let k = 1; k < planned * 20; k++) {
        const now = begin + k * 0.1;
        flow.advance(now, around(last.x, last.y));
        const at = rides.where(id, now);
        if (!at) throw new Error(`Gone after ${k / 10} s, at ${last.x}, ${last.y}`);
        // It really is there in the traffic all the time, not only in the timetable.
        expect(flow.riding(street, 0, now), `after ${k / 10} s`).not.toBeNull();
        const step = far(at, last);
        most = Math.max(most, step);
        stood = step < 0.02 && far(at, h.last) > 40 ? stood + 1 : 0;
        longest = Math.max(longest, stood);
        last = at;
        if (far(at, other.last) < 20 && rides.stands(id, now)) {
          there = k / 10;
          break;
        }
      }
      const what = `${h.name} to ${h.line.to}`;
      expect(there, `${what}: seconds, ${Math.round(planned)} planned`).toBeGreaterThan(0);
      expect(there, what).toBeLessThan(planned * 1.5);
      // 11 metres a second is as fast as a bus goes. A step is a tenth of that.
      expect(most, `${what}: metres in one step`).toBeLessThan(1.7);
      expect(longest / 10, `${what}: seconds it stood still on the way`).toBeLessThan(45);
    }
  });

  test("buses and lorries get away from a junction as soon as it is their turn", () => {
    const { flow } = start(24);
    const busy = halves[0]?.last as Spot;
    /** Per one of them that has its turn: how many times in a row it stands before the line all the same. */
    const wasted = new Map<number, number>();
    let [turns, most] = [0, 0];
    for (let k = 0; k < 2400; k++) {
      flow.advance(500 + k * 0.1, around(busy.x, busy.y, 260));
      for (const b of flow.bodies) {
        const [c] = b.crossings;
        const before = c !== undefined && c.from - b.s - b.long / 2 > 0;
        if ((b.kind !== "bus" && b.kind !== "heavy") || !before || !c.granted) {
          wasted.delete(b.id);
          continue;
        }
        turns++;
        const stands = b.v < 0.15 && !b.behind ? (wasted.get(b.id) ?? 0) + 1 : 0;
        wasted.set(b.id, stands);
        most = Math.max(most, stands);
      }
    }
    expect(turns).toBeGreaterThan(100);
    expect(most, "tenths of a second").toBeLessThan(6);
  });

  test("who stands on a junction in the queue behind you does not keep you off it", () => {
    const junction = { id: 1 } as Junction;
    const across = (x: number[], y: number[], arm: number): Crossing => ({
      ...{ junction, arm: { stop: arm } as Arm, line: new Line(x, y), from: 0, to: 40 },
      ...{ out: String(arm), granted: false, since: 0 },
    });
    // A long lorry stands halfway over it. Its nose is behind a car that wants to cross its way.
    const lorry = { s: 12, v: 0, long: 16, behind: null as object | null };
    const [car, queue] = [
      { s: -4, v: 0, long: 4.6 },
      { s: 20, v: 0, long: 4.6, behind: null as object | null },
    ];
    const junctions = new Junctions();
    junctions.take(lorry, across([0, 40], [0, 0], 1));
    const own = across([20, 20], [-20, 20], 2);
    expect(junctions.ask(car, own, 20), "it drives on, so wait for it").toBe(false);
    [lorry.behind, queue.behind] = [queue, car];
    expect(junctions.ask(car, own, 5), "perhaps it sorts itself out").toBe(false);
    expect(junctions.ask(car, own, 21), "it waits for the car itself").toBe(true);
    junctions.leave(car, own);
    lorry.v = 3;
    expect(junctions.ask(car, own, 22), "it goes again").toBe(false);
  });

  test("whoever takes one takes it on both islands", () => {
    const [h] = halves as [(typeof halves)[0]];
    const other = otherOf(h);
    const { flow, rides } = start(0);
    const begin = leaves(h);
    const [a, b] = [h, other].map(({ service }) => ({ service, number: 0 })) as [
      { service: number; number: number },
      { service: number; number: number },
    ];
    const at = rides.where(a, begin) as Spot;
    flow.advance(begin, around(at.x, at.y));
    const bus = flow.bodies.find((o) => o.kind === "bus" && far(o, at) < 5);
    if (!bus) throw new Error("No bus here");
    flow.take(bus);
    const round = plan.run(h.island, h.l, 1)?.round ?? 0;
    for (let t = 1; t < round - 5; t += 20) {
      flow.advance(begin + t, around(at.x, at.y));
      expect(rides.where(a, begin + t), `after ${t} s`).toBeNull();
      expect(rides.where(b, begin + t), `after ${t} s`).toBeNull();
    }
    // A round later there is a new one.
    flow.advance(begin + round + 5, around(at.x, at.y));
    expect(rides.where(a, begin + round + 5)).not.toBeNull();
  });
});
