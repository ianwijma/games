/**
 * Which cars, trams and buses there are on the road and where they go, as it was on the day somebody stored it. All of it follows from the
 * seed and the clock, so everybody in a room meets the same ones. Red here means that two versions of the game fill the same road with
 * others. `flow.test.ts` says what has to be true of the traffic.
 */
import { describe, expect, test, vi } from "vitest";
import { type Vehicle, vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import { RAISED } from "../map/viaducts";
import type { Area } from "./areas";
import { type Body, busId, type Service } from "./body";
import { Flow } from "./flow";
import type { Lane } from "./lanes";
import { Line } from "./line";
import { Rides } from "./rides";
import { codeOf } from "./testfilm";

vi.setConfig({ testTimeout: 60_000 });
const holds = pinsIn(new URL("./driving.json", import.meta.url));
const city = makeCity({ ...defaults(), "transit-mix": "tram-and-express" });
const SERVICES: Service[] = Rides.of(city).street();
type Spot = { x: number; y: number };
const round = ({ x, y }: Spot, far = 60): Area => ({
  ...{ x0: x - far, y0: y - far, x1: x + far, y1: y + far },
});

/** A car at one moment, with its way and the junctions it comes to. */
const carOf = (b: Body) => [
  ...[b.id, b.kind, b.long, b.wide, b.dice, b.s, b.was, b.v, b.top, b.x, b.y, b.dx, b.dy, b.h],
  ...[b.vehicle?.name, b.colour, b.trailer, b.stop, b.halt, b.still, b.braking, b.turns],
  ...[b.number, b.phase, b.leg, b.stood, b.changing, b.behind !== null, b.past !== null],
  b.pieces.map((p) => [p.start, p.skip, p.line.long, p.lane?.id ?? null]),
  b.crossings.map((c) => [
    ...[c.from, c.to, c.out, c.speed, c.granted, c.since, c.junction.id, c.arm.stretch.id],
  ]),
];

/** Somebody looks at a road, with so many cars for each kilometre of it. */
function looks(at: Spot, { cars = 40, hour = 12, lines = false, now = 100, far = 60 } = {}) {
  const flow = new Flow(city, lines ? SERVICES : []);
  Object.assign(flow, { cars, walkers: 0, hour });
  flow.advance(now, round(at, far));
  return flow;
}
/** Lets it drive so many steps, and gives every car after each. */
function filmOf(flow: Flow, steps: number, view = flow.view) {
  const film: unknown[] = [];
  for (let k = 0; k < steps; k++) {
    flow.advance(flow.now + 0.1001, view);
    film.push(flow.bodies.map(carOf));
  }
  return film;
}

/** The middle of a road of every zone, and one on a highway. */
const ROADS = (() => {
  const flow = new Flow(city);
  const found = new Map<string, Spot>();
  for (const s of flow.roads.stretchesIn(-1e5, -1e5, 1e5, 1e5)) {
    const zone = flow["finder"].zoneAt(s.line.x[0] as number, s.line.y[0] as number) ?? "none";
    const name = s.road === 1 ? `highway${s.deck ? " on legs" : ""}` : zone;
    const at = { x: 0, y: 0 };
    if (s.line.long > 90 && !found.has(name)) found.set(name, s.line.locate(s.line.long / 2, at));
  }
  return [...found];
})();
const downtown = ROADS.find(([name]) => name === "downtown")?.[1] as Spot;

describe("which cars there are", () => {
  test("in every zone and on the highway", () => {
    expect(ROADS.length).toBeGreaterThan(8);
    holds(
      "roads",
      ROADS.map(([name, at]) => {
        const { bodies } = looks(at, { cars: 90 });
        return `${name} ${bodies.length} ${codeOf(bodies.map(carOf))}`;
      }),
    );
  });

  test("at another hour and another moment others, and never more than there is room for", () => {
    const own = [3, 8, 18, 23].map((hour) => looks(downtown, { cars: 60, hour }).bodies.map(carOf));
    const later = looks(downtown, { cars: 60, now: 4321.5 }).bodies.map(carOf);
    const full = looks(downtown, { cars: 4000, far: 700 }).bodies;
    expect(full.length).toBe(900);
    holds("hours", codeOf([own, later, full.map((b) => b.id)]));
  });

  test("where somebody looks next only new ones come, out of sight, and who left comes back", () => {
    const flow = looks(downtown, { cars: 90 });
    const own: unknown[] = [];
    for (const dx of [20, 40, 120, 320, 120, 40, 0]) {
      const at = { x: downtown.x + dx, y: downtown.y };
      own.push(filmOf(flow, 6, [round(at)]).at(-1));
    }
    holds("next", codeOf(own));
  });

  test("out of sight the number of them is kept right, up and down, and who is stuck goes", () => {
    const flow = looks(downtown, { cars: 20 });
    flow.cars = 90;
    // It counts them again when somebody looks at other roads.
    const aside = [round({ x: downtown.x + 45, y: downtown.y })];
    const more = filmOf(flow, 70, aside);
    const many = flow.bodies.length;
    // Forty-five seconds is just enough to be stuck for good.
    for (const [k, b] of flow.bodies.entries()) if (k % 5 < 2) b.still = k % 5 ? 46 : 43;
    const stuck = filmOf(flow, 6, aside);
    flow.cars = 8;
    const less = filmOf(flow, 60, [round(downtown)]);
    expect(flow.bodies.length).toBeLessThan(many);
    holds("number", codeOf([more, stuck, less]));
  });

  test("no lorry downtown, and nobody in a lane that is too short", () => {
    const own = [7, 9, 12].flatMap((hour) =>
      ROADS.map(([name, at]) => {
        const { bodies } = looks(at, { cars: 400, hour, far: 260 });
        const long = Math.max(0, ...bodies.map((b) => b.vehicle?.long ?? 0));
        const short = Math.min(...bodies.map((b) => b.pieces[0]?.line.long ?? 0));
        return [name, bodies.length, long, short, codeOf(bodies.map((b) => [b.id, b.long, b.s]))];
      }),
    );
    holds("lorries", codeOf(own));
  });

  test("they come and go out of sight on a highway too", () => {
    const at = ROADS.find(([name]) => name === "highway")?.[1] as Spot;
    const flow = looks(at, { cars: 5, far: 170 });
    flow.cars = 200;
    const view = [round({ x: at.x + 40, y: at.y }, 130)];
    const film = filmOf(flow, 50, view).map((all) => codeOf(all));
    holds("highway", codeOf([film, flow.bodies.map(carOf)]));
  });

  test("on a highway on legs, where every deck has one direction only", () => {
    // Another city: this one has none.
    const raised = makeCity({
      ...{ ...defaults(), ...RAISED },
      ...{ seed: "a", "more-centres": "none", railway: false },
      ...{ "nature-island": false, "boat-islands": "none" },
    });
    const flow = new Flow(raised);
    const deck = flow.roads.stretchesIn(-1e5, -1e5, 1e5, 1e5);
    const s = [...deck].find((one) => one.deck && one.line.long > 200);
    if (!s) throw new Error("No highway on legs");
    const at = s.line.locate(s.line.long / 2, { x: 0, y: 0 });
    Object.assign(flow, { cars: 30, walkers: 0, hour: 12 });
    flow.advance(100, round(at, 150));
    const first = flow.bodies.map(carOf);
    flow.cars = 200;
    const film = filmOf(flow, 60, [round({ x: at.x + 40, y: at.y }, 120)]).map((all) =>
      codeOf(all),
    );
    expect(flow.bodies.some((b) => b.h > 3)).toBe(true);
    holds("on legs", codeOf([first, film]));
  });

  test("whoever drove off with it: it is not there when somebody comes back, and later it is", () => {
    const flow = looks(downtown, { cars: 90 });
    const taken = flow.bodies.map((b) => b.id);
    for (const b of [...flow.bodies]) flow.take(b);
    const there = (now: number) => {
      flow.advance(now, round(downtown));
      return flow.bodies.filter((b) => taken.includes(b.id)).length;
    };
    expect([there(160), there(249)]).toEqual([0, 0]);
    expect(there(251.5)).toBeGreaterThan(0);
  });

  test("a place stays empty after somebody took its car, for two and a half minutes", () => {
    const flow = looks(downtown, { cars: 90 });
    const [b] = flow.bodies;
    if (!b) throw new Error("No car here");
    flow.take(b);
    expect(flow.bodies).not.toContain(b);
    const lane = b.pieces[0]?.lane as Lane;
    const place = b.id % 64;
    const back = (now: number) => {
      flow.now = now;
      flow.bodies = [];
      flow["out"].clear();
      flow.crowd.clear();
      return flow.lanesNear().includes(lane) && flow.away().some(([id]) => id === b.id);
    };
    expect([249.9, 250.1].map(back)).toEqual([true, false]);
    expect(place).toBeLessThan(64);
  });
});

describe("trams and buses", () => {
  const services = SERVICES;
  const legs = services.reduce((sum, s) => sum + s.legs.length, 0);

  test("over which junctions each of them comes", () => {
    const flow = new Flow(city, services);
    while (flow["ways"].size < legs && flow.ahead());
    const own = [...flow["ways"]].map(([key, { line, crossings }]) => {
      const all = crossings.map((c) => [
        ...[c.from, c.to, c.out, c.granted, c.since, c.junction.id, c.arm.stretch.id, c.arm.end],
        ...[c.line.long, c.line.x[0], c.line.y[0]],
      ]);
      return [key, line.long, line.at[0], line.x.length, all];
    });
    expect(own.length).toBe(legs);
    holds("ways", `${own.length} ${codeOf(own)}`);
  });

  /** A moment at which one of a line is at that time of its round. */
  const momentOf = (s: Service, number: number, time: number) => {
    const now = 200 + ((((time - s.timeOf(number, 200)) % s.round) + s.round) % s.round);
    expect(Math.abs(s.timeOf(number, now) - time)).toBeLessThan(0.01);
    return now;
  };
  const spotOf = (s: Service, number: number, now: number): Spot | null => {
    const place = s.place(number, now);
    const at = place && s.legs[place.leg]?.spot(place.at);
    return at ? { x: at[0] as number, y: at[1] as number } : null;
  };
  const some = ["tram", "bus"].flatMap((kind) => {
    const all = services.filter((s) => s.kind === kind && s.count > 0);
    return [all[0], all[1], all.at(-1)].filter((s) => s !== undefined);
  });

  test("leave the timetable when somebody comes near, wherever they are on their round", () => {
    const own = some.flatMap((s) =>
      [0.02, 0.3, 0.55, 0.8].map((part) => {
        const now = momentOf(s, 0, s.round * part);
        const at = spotOf(s, 0, now);
        if (!at) return null;
        const flow = looks(at, { cars: 30, lines: true, now });
        const all = flow.bodies.filter((b) => b.service);
        expect(all.length).toBeGreaterThan(0);
        return [all.map(carOf), flow.bodies.length];
      }),
    );
    expect(own.filter((one) => one !== null).length).toBeGreaterThan(12);
    holds("board", codeOf(own));
  });

  test("stop, go on, and turn round at the end of their line", () => {
    const own = some.map((s) => {
      // Where the next part of the round is on another leg, or begins at a lower number: round on a ring.
      const ends = s.phases.findIndex((p, k) => {
        const next = s.phases[(k + 1) % s.phases.length];
        return next && (next.leg !== p.leg || next.from < p.to - 1);
      });
      const last = s.phases[ends];
      if (!last) throw new Error("It never ends");
      const next = s.phases[ends + 1]?.time ?? s.round;
      const now = momentOf(s, 0, next - 4);
      const at = spotOf(s, 0, now);
      if (!at) return null;
      const flow = looks(at, { cars: 0, lines: true, now });
      // A tram at the end of its line lets go of the junctions that it does not come to any more.
      const leave = vi.spyOn(flow.junctions, "leave");
      const film = filmOf(flow, 130);
      return [s.kind, film, leave.mock.calls.map(([, c]) => c.from)];
    });
    expect(own.filter((one) => one !== null).length).toBeGreaterThan(3);
    holds("ends", codeOf(own));
  });

  test("wait behind another one, and a car that stands in their place goes", () => {
    const s = some[0] as Service;
    // Halfway a long stretch, so there is room behind it.
    const k = s.phases.findIndex(({ from, to }) => to - from > 120);
    const begins = s.phases[k]?.time as number;
    const now = momentOf(s, 0, begins + ((s.phases[k + 1]?.time ?? s.round) - begins) * 0.6);
    const at = spotOf(s, 0, now) as Spot;
    const flow = looks(at, { cars: 0, lines: true, now });
    const [tram] = flow.bodies.filter((b) => b.service === s && b.number === 0);
    if (!tram) throw new Error("No tram here");
    const alone = tram.s;
    const own: unknown[] = [];
    const places: number[] = [];
    for (const off of [0, 6, 30, 60]) {
      for (const car of [true, false]) {
        const again = new Flow(city, services);
        Object.assign(again, { cars: 0, walkers: 0 });
        again.advance(now, round({ x: 5e4, y: 5e4 }));
        // Something of the same kind, or a car, right in its place or a bit before it.
        const line = new Line(
          [tram.x - tram.dx * 60, tram.x + tram.dx * 60],
          [tram.y - tram.dy * 60, tram.y + tram.dy * 60],
        );
        const merrow = { vehicle: vehicleOf("merrow"), colour: [1, 2, 3] as const, dice: 0.5 };
        const joins = (where: number) =>
          again.joins({ ...merrow, colour: [...merrow.colour] }, line, where, null);
        const other = joins(60 + off);
        if (!car) other.service = { ...s, id: 777 };
        // Of cars there are two, one behind the other.
        else joins(54 + off);
        const drop = vi.spyOn(again.junctions, "leave");
        // Somebody comes near in the same step, so nobody has moved yet.
        again.advance(now + 0.01, round(at));
        own.push(again.bodies.map((b) => [b.id, b.s, b.was, b.v, b.phase, b.crossings.length]));
        own.push([...again["out"]], drop.mock.calls.length);
        const mine = again.bodies.find((b) => b.service === s && b.number === 0);
        if (!car && mine) places.push(mine.s);
      }
    }
    // Behind the other one it stands further back than when it is alone.
    expect(Math.min(...places)).toBeLessThan(alone - 3);
    holds("behind", codeOf(own));
  });

  test("one that somebody drove off with does not come, until its round is over", () => {
    const s = services.find((one) => one.kind === "bus" && one.count > 0) as Service;
    const now = momentOf(s, 0, s.round * 0.4);
    const at = spotOf(s, 0, now) as Spot;
    const flow = looks(at, { cars: 0, lines: true, now });
    const there = () => flow.bodies.some((b) => b.service === s && b.number === 0);
    const bus = flow.bodies.find((b) => b.service === s && b.number === 0);
    if (!bus) throw new Error("No bus here");
    flow.take(bus);
    expect(flow.missing(s.id, 0)).toBe(true);
    filmOf(flow, 12);
    expect(there()).toBe(false);
    flow.advance(now + s.round - 20, round(at));
    expect(there()).toBe(false);
    flow.advance(now + s.round + 2, round(at));
    expect(there()).toBe(true);
  });

  test("one that comes late to a stop still stands there for four seconds", () => {
    for (const s of some) {
      const k = s.phases.findIndex((p, i) => {
        const next = s.phases[i + 1];
        return p.from === p.to && next && next.leg === p.leg && next.to - next.from > 60;
      });
      const [stop, next] = [s.phases[k], s.phases[k + 1]];
      if (!stop || !next) throw new Error("It never stops");
      // It should have left eight seconds ago, and it only just got there.
      const now = momentOf(s, 0, next.time + 8);
      const flow = looks(spotOf(s, 0, now) as Spot, { cars: 0, lines: true, now });
      const late = flow.bodies.find((b) => b.service === s && b.number === 0);
      if (!late) throw new Error("It is not here");
      Object.assign(late, { phase: k, s: stop.to, was: stop.to, v: 0, stood: 0 });
      let steps = 0;
      for (; late.phase === k && steps < 100; steps++) filmOf(flow, 1);
      // A tenth of a second each, and the last digit of their sum can go either way.
      expect(Math.abs(steps - 40), s.kind).toBeLessThanOrEqual(1);
    }
  });

  test("a car that made room for one comes back to its own place later", () => {
    const s = some[0] as Service;
    const k = s.phases.findIndex(({ from, to }) => to - from > 120);
    const begins = s.phases[k]?.time as number;
    const now = momentOf(s, 0, begins + ((s.phases[k + 1]?.time ?? s.round) - begins) * 0.5);
    const at = spotOf(s, 0, now) as Spot;
    const flow = new Flow(city, services);
    Object.assign(flow, { cars: 90, walkers: 0, hour: 12 });
    // Until in a moment somebody else drives it.
    flow.keepAway([[busId(s.id, 0), now + 0.05]]);
    flow.advance(now, round(at));
    expect(flow.bodies.some((b) => b.service === s && b.number === 0)).toBe(false);
    const car = flow.bodies.find((b) => b.id >= 0);
    if (!car) throw new Error("No car here");
    const line = new Line([at.x - 30, at.x + 30], [at.y, at.y]);
    Object.assign(car, { pieces: [{ line, start: 0, skip: 0 }], crossings: [] });
    Object.assign(car, { s: 30, was: 30, v: 0, top: 0 });
    filmOf(flow, 5);
    expect(flow.bodies.some((b) => b.service === s && b.number === 0)).toBe(true);
    expect(flow.bodies).not.toContain(car);
    // Somebody looks away and back.
    flow.advance(flow.now + 0.1, round({ x: 5e4, y: 5e4 }));
    flow.advance(flow.now + 0.1, round(at));
    expect(flow.bodies.map((b) => b.id)).toContain(car.id);
  });

  test("one at a time when there is no time for more in this picture", () => {
    const at = spotOf(some[0] as Service, 0, 300) as Spot;
    const all = looks(at, { cars: 0, lines: true, now: 300, far: 900 }).bodies.length;
    const flow = new Flow(city, services);
    Object.assign(flow, { cars: 0, walkers: 0, enough: () => true });
    const view = [round(at, 900)];
    flow.advance(300, view);
    const counts = [flow.bodies.length];
    for (let k = 0; k < 3; k++) {
      filmOf(flow, 5, view);
      counts.push(flow.bodies.length);
    }
    expect(all).toBeGreaterThan(3);
    expect(counts).toEqual([1, 2, 3, 4]);
  });
});

describe("cars with a way of their own", () => {
  const empty = () => {
    const flow = looks(downtown, { cars: 0, far: 120 });
    const lanes = flow
      .lanesNear()
      // Not longer, or a car at its beginning has no next piece of its way yet, and no junction.
      .filter(({ line }) => line.long > 80 && line.long < 125)
      .filter((l) => flow.roads.turns(l).length > 0);
    expect(lanes.length).toBeGreaterThan(4);
    lanes.sort((a, b) => a.id - b.id);
    return { flow, lanes };
  };
  const car = (
    name: string,
  ): { vehicle: Vehicle; colour: [number, number, number]; dice: number } => ({
    ...{ vehicle: vehicleOf(name), colour: [9, 8, 7], dice: 0.3 },
  });
  /** Away from a lane to the side, and back. */
  const loop = (lane: Lane, at: number): Line => {
    const [dx, dy] = lane.line.way(at);
    const { x, y } = lane.line.locate(at, { x: 0, y: 0 });
    return new Line(
      [x, x + dx * 8 - dy * 6, x + dx * 16 - dy * 6, x + dx * 24],
      [y, y + dy * 8 + dx * 6, y + dy * 16 + dx * 6, y + dy * 24],
    );
  };

  test("with a siren, over a route of its own to where it has to be", () => {
    const own = ["ambulance", "fire-engine"].map((name, k) => {
      const { flow, lanes } = empty();
      const lane = lanes[k] as Lane;
      const first = flow.roads.turns(lane)[0];
      const turns = first ? [first, flow.roads.turns(first.next)[0]].filter((t) => !!t) : [];
      const b = flow.dispatch(name, { lane, s: 20, turns, stop: 25 });
      const near = flow.dispatch(name, { lane: lanes[k + 2] as Lane, s: 10, turns: [], stop: 60 });
      return [carOf(b), carOf(near), filmOf(flow, 60)];
    });
    holds("siren", codeOf(own));
  });

  test("off its lane and back on, when it is not there too soon", () => {
    const { flow, lanes } = empty();
    const [lane, other] = lanes as [Lane, Lane];
    const own: unknown[] = [];
    const leave = vi.spyOn(flow.junctions, "leave");
    for (const at of [20, 44, 46, 48, 50, 55, 70]) {
      const b = flow.joins(car("merrow"), lane, 22, null);
      const way = loop(lane, at);
      const start = flow.detour(b, lane, at, way, at + 24);
      own.push(start, carOf(b), flow.detour(b, other, at, way, 30));
      // Once more, from the middle of its way.
      b.s = (start ?? 30) + 1;
      own.push(flow.detour(b, lane, 75, way, 78), carOf(b), leave.mock.calls.length);
      // And again once it is back in its lane, that it now came into halfway.
      const back = flow.joins(car("merrow"), lane, 10, null);
      const first = flow.detour(back, lane, 36, loop(lane, 36), 40) as number;
      back.s = first + loop(lane, 36).long + 1;
      own.push(flow.detour(back, lane, 41 + at, way, 2), carOf(back));
      const off = flow.joins(car("merrow"), lane, 10, null);
      flow.detour(off, lane, 36, loop(lane, 36), 40);
      own.push(flow.turnOff(off, lane, 20 + at, way), carOf(off));
    }
    expect(leave).toHaveBeenCalled();
    holds("detour", codeOf(own));
  });

  test("off its lane for good, also from a lane that it only comes to", () => {
    const { flow, lanes } = empty();
    const own: unknown[] = [];
    const leave = vi.spyOn(flow.junctions, "leave");
    leave.mockImplementation((_, c) => void own.push(["leaves", c.from]));
    for (const lane of lanes.slice(0, 4)) {
      const next = flow.roads.turns(lane)[0]?.next as Lane;
      for (const at of [30, 46, 47.2, 48, 60]) {
        const b = flow.joins(car("merrow"), lane, 22, null);
        own.push(flow.turnOff(b, lane, at, loop(lane, at)), carOf(b));
        const far = flow.joins(car("cratewell"), lane, 22, null);
        for (const p of [...far.pieces]) {
          if (p.lane && p.lane !== lane) {
            own.push(flow.turnOff(far, p.lane, at / 4, loop(p.lane, at / 4)));
            break;
          }
        }
        own.push(carOf(far), flow.turnOff(far, next, 1e-3, loop(next, 1)));
      }
    }
    expect(own).toContain(null);
    holds("turn off", codeOf(own));
  });

  test("out of where it stood into the traffic", () => {
    const own = ["merrow", "cratewell", "zizzer", "clodhopper", "citybus"].map((name, k) => {
      const { flow, lanes } = empty();
      const lane = lanes[k] as Lane;
      const a = flow.joins(car(name), lane, 15, null);
      const b = flow.joins(car(name), loop(lane, 30), 2, { lane, back: 54 });
      const c = flow.joins(car(name), loop(lane, 50), 1, null);
      return [[a, b, c].map(carOf), filmOf(flow, 40)];
    });
    holds("joins", codeOf(own));
  });
});
