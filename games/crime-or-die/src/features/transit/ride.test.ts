/** Getting on and off, and a train that comes while they stand on its track: for two who travel over lines on paper, see `testtransit.ts`. */
import { describe, expect, test } from "vitest";
import { inStation, onMap } from "../../map/stations";
import type { Island, System } from "../../map/types";
import type { Vehicles } from "../../traffic/departures";
import { getOn } from "./rules";
import {
  LINE,
  momentOf,
  NAMES,
  numberOn,
  paperLines,
  STOP,
  traveller,
  tripsOn,
  turned,
  type Who,
} from "./testtransit";

const {
  paper,
  city,
  rides,
  pair,
  transitOf,
  labels,
  signs,
  act,
  stationIn,
  rideIn,
  under,
  bothIn,
} = tripsOn(paperLines());

test("what it says on the door, with and without a name on the front", () => {
  expect([getOn("M1", "North"), getOn("M1", "")]).toEqual(["Get on M1 to North", "Get on M1"]);
});

describe("getting on and off", () => {
  test("the one gets off where the other gets on", () => {
    const [ann, bob] = pair();
    ann.onFloor(0, STOP.north, 1, 5, 6);
    bob.onFloor(0, STOP.market, 1, 5, 6, LINE.m1);
    const on = "Get on M1 to Alder South";
    if (signs(ann, 30)?.length === 0) ann.onFloor(0, STOP.north, 2, 5, -6);
    const start = momentOf((t) => labels(ann, t).includes(on));
    expect(labels(bob, start)).not.toContain(on);
    act(ann, start, on);
    const ride = rideIn(ann.travels.now);
    expect([ride.title, ride.system, ride.line]).toEqual([
      "M1",
      "metro",
      transitOf(0).lines[LINE.m1],
    ]);
    // On board there is no sign and no station, and nothing to do until it stands.
    const moves = momentOf((t) => labels(ann, t).length === 0, start);
    expect([ann.travels.board(ann.me, moves), ann.travels.hall, ann.travels.high]).toEqual([
      ...[null, null, null],
    ]);
    const there = momentOf((t) => labels(ann, t).length > 0, moves);
    expect([labels(ann, there), labels(bob, there)]).toEqual([["Get off"], [on]]);
    act(bob, there, on);
    // In the same train, each with a way of their own.
    expect(rideIn(bob.travels.now).id).toEqual(ride.id);
    act(ann, there, "Get off");
    const now = stationIn(ann.travels.now);
    expect([now.island, now.stop, under(ann), ann.me.v]).toEqual([0, STOP.market, 1, 0]);
    expect(bob.travels.now?.kind).toBe("ride");
    // Out of the doors, and not where the train has its middle.
    const s = ann.stationOf(0, STOP.market, LINE.m1);
    const where = rides.where(ride.id, there);
    expect(ann.inside(s)[0]).toBeCloseTo(inStation(s, where?.x ?? 0, where?.y ?? 0)[0], 1);
    expect(ann.inside(s)[1]).toBeCloseTo(4.2, 1);
  });

  test("where two lines cross, each gets off on the platform of the line that they came with", () => {
    const [ann, bob] = pair();
    ann.onFloor(0, STOP.market, 1, 28, 6, LINE.m1);
    bob.onFloor(0, STOP.market, 0, 20, -3, LINE.m2);
    for (const [who, line, n, title] of [
      [ann, LINE.m1, 1, "M1"],
      [bob, LINE.m2, 0, "M2"],
    ] as const) {
      const time = momentOf((t) => labels(who, t)[0]?.startsWith(`Get on ${title} `) === true);
      act(who, time, labels(who, time)[0] as string);
      act(who, time, "Get off");
      const { on, z } = stationIn(who.travels.now).at;
      if (on.kind !== "floor") throw new Error(`They stand on ${on.kind}`);
      expect([on.station.line, on.floor], title).toEqual([line, n]);
      expect(z).toBeCloseTo(on.station.ground + (line === LINE.m1 ? -10 : -15), 6);
    }
  });

  test("how far to the doors: ten metres from a platform of the tram, and else three and a half", () => {
    const asks: unknown[] = [];
    const listens: Vehicles = Object.create(rides, {
      standing: {
        value: (...[, , reach, , systems]: unknown[]) => {
          asks.push([reach, systems]);
          return null;
        },
      },
    });
    const who = traveller(paper, listens);
    for (const [stop, a, b] of [
      [STOP.cross, 5, 4],
      [STOP.bridge, 0, 9],
      // On no stop at all.
      [STOP.cross, 100, 30],
    ] as const) {
      who.stand(0, stop, a, b, stop === STOP.cross ? LINE.t1 : undefined);
      labels(who, 30);
    }
    const street = ["tram", "bus"];
    expect(asks).toEqual([
      [10, street],
      [3.4, street],
      [3.4, street],
    ]);
  });

  test("with two trains at once each gets on the one before them, and off on that side", () => {
    const [ann, bob] = pair();
    // Not where the other line crosses below them.
    ann.onFloor(0, STOP.market, 1, 28, 6, LINE.m1);
    bob.onFloor(0, STOP.market, 2, 28, -6, LINE.m1);
    const both = momentOf(bothIn(ann, bob));
    expect([labels(ann, both), labels(bob, both)]).toEqual([
      ["Get on M1 to Alder South"],
      ["Get on M1 to Alder North"],
    ]);
    act(ann, both, "Get on M1 to Alder South");
    act(bob, both, "Get on M1 to Alder North");
    expect(rideIn(ann.travels.now).id).not.toEqual(rideIn(bob.travels.now).id);
    act(ann, both, "Get off");
    act(bob, both, "Get off");
    expect([under(ann), under(bob)]).toEqual([1, 2]);
  });

  test("on a platform between two tracks they can take both, the one on their own side first", () => {
    const [ann, bob] = pair();
    const at = (who: Who, a: number, b: number) => who.onFloor(0, STOP.arch, 0, a, b);
    const [on, back] = ["Get on E1 to Alder Pier", "Get on E1 to Alder Lane"];
    at(ann, 0, 1);
    at(bob, 0, -1);
    const first = momentOf((t) => labels(ann, t).length === 1);
    expect(labels(bob, first)).toEqual(labels(ann, first));
    // The trains of this line never stand there at once, so the other track gets one as well.
    const twice: Vehicles = Object.create(rides, {
      standing: {
        value: (x: number, y: number, reach: number, now: number, systems: System[]) => {
          const own = rides.standing(x, y, reach, now, systems);
          if (own) return own;
          const s = ann.stationOf(0, STOP.arch);
          if (Math.abs(inStation(s, x, y)[1]) > 4.5) return null;
          const towards = labels(ann, first)[0] === on ? "Alder Lane" : "Alder Pier";
          const id = { service: 99, number: 1 };
          return { id, title: "E1", towards, system: "express", island: 0, line: LINE.e1 };
        },
      },
    });
    const [cleo, dave] = pair(paper, twice);
    at(cleo, 0, 1);
    at(dave, 0, -1);
    expect([labels(cleo, first), labels(dave, first)]).toEqual([
      [on, back],
      [back, on],
    ]);
  });

  test("at the very end of a platform, where it is longer than the train, they still can", () => {
    const [ann, bob] = pair();
    ann.onFloor(0, STOP.market, 1, 54.4, 6, LINE.m1);
    bob.onFloor(0, STOP.market, 1, -54.4, 6, LINE.m1);
    const on = momentOf((t) => labels(ann, t).length > 0);
    expect(labels(bob, on)).toEqual(labels(ann, on));
    // Not from the hall above it, nor from the rails on the other side.
    bob.onFloor(0, STOP.market, 0, 0, 6, LINE.m1);
    expect(labels(bob, on)).toEqual([]);
    bob.onTrack(0, STOP.market, -1, 5, LINE.m1);
    expect(labels(bob, on)).toEqual([]);
  });

  test("a tram on their own side of the stop, and not the one that goes the other way", () => {
    const [ann, bob] = pair();
    ann.stand(0, STOP.oak, 2, 1);
    bob.stand(0, STOP.oak, 2, -1);
    const on = "Get on T1 to Alder Kerb";
    const back = "Get on T1 to Alder Elm";
    const goes = momentOf((t) => labels(ann, t).length > 0);
    expect([labels(ann, goes), labels(bob, goes)]).toEqual([[on], []]);
    const comes = momentOf((t) => labels(bob, t).length > 0);
    expect([labels(ann, comes), labels(bob, comes)]).toEqual([[], [back]]);
    expect(ann.travels.choices(ann.me, goes)[0]?.bus).toBe(false);
    act(ann, goes, on);
    act(bob, comes, back);
    // Off on the right of it, seen from how it drives.
    for (const [who, time] of [
      [ann, goes],
      [bob, comes],
    ] as const) {
      const at = rides.where(rideIn(who.travels.now).id, time);
      act(who, time, "Get off");
      expect(who.travels.now).toBeNull();
      if (!at) throw new Error("It is gone");
      expect(who.me).toMatchObject({
        ...{ x: expect.closeTo(at.x - at.dy * 2.7, 9), y: expect.closeTo(at.y + at.dx * 2.7, 9) },
        v: 0,
      });
    }
  });

  test("at the last stop it goes back, and leaves from the side where it came in", () => {
    const [ann, bob] = pair();
    ann.stand(0, STOP.elm, 2, 4);
    bob.stand(0, STOP.elm, 2, -4);
    // Only the side where it stands has something on its sign.
    expect([signs(ann, 30), signs(bob, 30)]).toEqual([[], ["T1 Alder Kerb"]]);
    const begins = momentOf((t) => labels(bob, t).length > 0);
    const turned = new Set<unknown>();
    for (let t = begins; t < begins + 25; t += 0.1) {
      expect(labels(ann, t)).toEqual([]);
      const can = labels(bob, t);
      // Not in the blink in which it turns round, and not once it is gone.
      if (can.length === 0) continue;
      expect(can).toEqual(["Get on T1 to Alder Kerb"]);
      turned.add(rides.standing(bob.me.x, bob.me.y, 3.4, t, ["tram"])?.back);
    }
    // First it is the one that comes in, and then the one that leaves.
    expect([...turned]).toEqual([false, true]);
  });

  test("where nothing is built for the tram they cross over to it from the pavement", () => {
    const [ann, bob] = pair();
    ann.stand(0, STOP.bend, 2, 9);
    bob.stand(0, STOP.bend, 2, -9);
    // Each only the one on their own side, also when both are there.
    const seen = new Set<string>();
    for (let t = 0.013; t < 400; t += 0.5) seen.add(`${labels(ann, t)} | ${labels(bob, t)}`);
    const [far, near] = ["Get on T2 to Alder Far", "Get on T2 to Alder Cross"];
    expect([...seen].sort()).toEqual([` | `, ` | ${near}`, `${far} | `, `${far} | ${near}`]);
  });

  test("between the tracks, on no platform, they can take the one before them, whichever way it goes", () => {
    const { travels, me, stand } = traveller(paper);
    const who = { travels, me } as Who;
    stand(0, STOP.cross, -15, 2.5, LINE.t1);
    expect(travels.board(me, 30)).toBeNull();
    const all = new Set<string>();
    for (let t = 0.013; t < 400; t += 1) for (const l of labels(who, t)) all.add(l);
    expect([...all].sort()).toEqual(["Get on T1 to Alder Elm", "Get on T1 to Alder Kerb"]);
  });

  test("only a tram has to go their way: a bus beside the platform takes them, and so does one that nobody can find", () => {
    const given = { system: "bus" as System, back: false, where: -1 };
    const close: Vehicles = Object.create(rides, {
      standing: {
        value: () => ({
          ...{ id: { service: 77, number: 3 }, title: "It", towards: "", island: 0, line: LINE.t1 },
          ...{ system: given.system, back: given.back },
        }),
      },
      where: {
        value: () => {
          const { dx, dy } = transitOf(0).stops[STOP.cross] as { dx: number; dy: number };
          const k = given.where;
          return k === 0 ? null : { x: 0, y: 0, high: 0, dx: dx * k, dy: dy * k };
        },
      },
    });
    const who = traveller(paper, close);
    who.stand(0, STOP.cross, 5, 4, LINE.t1);
    const can = (system: System, back: boolean, where: number) => {
      Object.assign(given, { system, back, where });
      return labels(who, 30).length;
    };
    expect([can("bus", false, -1), can("bus", true, 1)]).toEqual([1, 1]);
    expect([can("tram", false, -1), can("tram", false, 1)]).toEqual([0, 1]);
    expect([can("tram", true, -1), can("tram", true, 1)]).toEqual([1, 0]);
    expect([can("tram", false, 0), can("tram", true, 0)]).toEqual([1, 1]);
  });

  test("along a platform they look at both of its edges, never past the end of a train", () => {
    const asks: unknown[][] = [];
    let found: ({ service: number; number: number } | null)[] = [];
    const listens: Vehicles = Object.create(rides, {
      standing: {
        value: (...question: unknown[]) => {
          asks.push(question);
          const id = found.shift();
          const more = { title: "E1", system: "express", island: 0, line: LINE.e1 };
          return id ? { ...more, id, towards: `${id.service}/${id.number}` } : null;
        },
      },
    });
    const who = traveller(paper, listens);
    const s = who.stationOf(0, STOP.arch);
    const look = (a: number, b: number) => {
      asks.length = 0;
      who.onFloor(0, STOP.arch, 0, a, b);
      const can = labels(who, 30).map((l) => l.slice("Get on E1 to ".length));
      const spots = asks.map(([x, y, ...rest]) => {
        const [sa, sb] = inStation(s, x as number, y as number);
        return [Math.round(sa * 1e3) / 1e3, Math.round(sb * 1e3) / 1e3, ...rest];
      });
      return { can, spots };
    };
    const edge = (a: number, b: number) => [a, b, 2, 30, ["express"]];
    expect(look(10, 1).spots).toEqual([edge(10, 4), edge(10, -4)]);
    expect(look(35, -1).spots).toEqual([edge(28, -4), edge(28, 4)]);
    expect(look(-35, -1).spots).toEqual([edge(-28, -4), edge(-28, 4)]);
    // The same train on both sides is one, and another one of the same line is not, nor the same number of another line.
    for (const [other, sees] of [
      [{ service: 1, number: 2 }, ["1/2"]],
      [{ service: 1, number: 3 }, ["1/2", "1/3"]],
      [{ service: 4, number: 2 }, ["1/2", "4/2"]],
    ] as const) {
      found = [{ service: 1, number: 2 }, other];
      expect(look(10, 1).can).toEqual(sees);
    }
    found = [null, { service: 1, number: 2 }];
    expect(look(10, 1).can).toEqual(["1/2"]);
  });

  test("from a floor that is no platform they get on nothing, however close the train is", () => {
    const landing = paperLines((c) => {
      const s = transitOf(0, c).stations.find((o) => o.stop === STOP.south);
      Object.assign(s?.floors[1] as object, { kind: "landing" });
    });
    const [ann, bob] = [traveller(landing), traveller(paper)];
    ann.onFloor(0, STOP.south, 1, 5, 4.2);
    bob.onFloor(0, STOP.south, 1, 5, 4.2);
    const time = momentOf((t) => labels(bob, t).length > 0);
    expect(labels(ann, time)).toEqual([]);
  });

  test("who cannot find what they are in stays on board", () => {
    const lost: Vehicles = Object.create(rides, { where: { value: () => null } });
    const [ann, bob] = pair(paper, lost);
    ann.onFloor(0, STOP.market, 1, 28, 6, LINE.m1);
    const time = momentOf((t) => labels(ann, t).length > 0);
    act(ann, time, labels(ann, time)[0] as string);
    const before = [ann.travels.now, { ...ann.me }];
    act(ann, time, "Get off");
    expect([ann.travels.now, ann.me]).toEqual(before);
    expect(bob.travels.now).toBeNull();
  });

  test("a bus from the kerb, and from across the road only when nothing stops there", () => {
    const [ann, bob] = pair();
    ann.stand(0, STOP.bridge, 0, 8.5);
    const time = momentOf((t) => labels(ann, t).length > 0);
    expect(ann.travels.choices(ann.me, time)).toMatchObject([
      { label: "Get on Bus B1 to Alder Lock", bus: true },
    ]);
    bob.stand(0, STOP.bridge, 0, -8.5);
    expect(labels(bob, time)).toEqual([]);
    // At the end of the stop it says when it comes, and from there it is too far to its doors.
    bob.stand(0, STOP.bridge, 11.9, 8);
    expect([signs(bob, time), labels(bob, time)]).toEqual([["Bus B1 Alder Lock"], []]);
    const at = rides.standing(ann.me.x, ann.me.y, 9, time, ["bus"]);
    const { x = 0, y = 0 } = (at && rides.where(at.id, time)) ?? {};
    const s = transitOf(0).stops[STOP.bridge] as { x: number; y: number; dx: number; dy: number };
    const [, side] = inStation(s, x, y);
    // So far from its side, and no further.
    const reaches = [3, 5].map((far) => {
      bob.stand(0, STOP.bridge, 0, side - 1.3 - 2 - far);
      return labels(bob, time).length;
    });
    expect(reaches).toEqual([1, 0]);
  });

  test("whose bus is stolen stands on the street, and the other one rides on", () => {
    const gone = new Set<number>();
    const stolen: Vehicles = Object.create(rides, {
      where: {
        value: (id: { service: number; number: number }, now: number) =>
          gone.has(id.number) ? null : rides.where(id, now),
      },
    });
    const [ann, bob] = pair(paper, stolen);
    ann.stand(0, STOP.mill, 0, 8.5);
    bob.stand(0, STOP.bridge, 0, 8.5);
    const t1 = momentOf((t) => labels(ann, t).length > 0);
    act(ann, t1, "Get on Bus B1 to Alder Lock");
    const first = rideIn(ann.travels.now).id;
    const t2 = momentOf((t) => {
      const it = rides.standing(bob.me.x, bob.me.y, 3.4, t, ["bus"]);
      return it !== null && it.id.number !== first.number;
    });
    act(bob, t2, "Get on Bus B1 to Alder Lock");
    gone.add(first.number);
    const still = { ax: 0, ay: 0, v: 0 };
    const before = { ...ann.me };
    expect(ann.travels.step(ann.me, still, 0.1, t2 + 20)).toBe(false);
    expect([ann.travels.now, ann.me]).toEqual([null, before]);
    expect(bob.travels.step(bob.me, still, 0.1, t2 + 20)).toBe(true);
    const at = rides.where(rideIn(bob.travels.now).id, t2 + 20);
    expect(bob.me).toMatchObject({ x: at?.x, y: at?.y, dx: at?.dx, dy: at?.dy, v: 0 });
  });
});

describe("before a train", () => {
  /** Somebody on the track of the line at Market, and a moment when a train is over them. */
  const over = (who: Who, side: 1 | -1, a: number, moves: boolean) => {
    who.onTrack(0, STOP.market, side, a, LINE.m1);
    const time = momentOf((t) => {
      const train = rides.over(who.me.x, who.me.y, t, "metro");
      const v = train ? Math.hypot(train.vx, train.vy) : -1;
      return moves ? v > 3 : v >= 0 && v < 0.01;
    });
    return { time, train: rides.over(who.me.x, who.me.y, time, "metro") };
  };
  const still = { ax: 0, ay: 0, v: 0 };

  test("it throws them along, to the side of the platform", () => {
    const [ann, bob] = pair();
    const s = ann.stationOf(0, STOP.market, LINE.m1);
    for (const [who, side] of [
      [ann, 1],
      [bob, -1],
    ] as const) {
      const { time, train } = over(who, side, 20, true);
      expect(who.travels.step(who.me, still, 0.1, time)).toBe(true);
      const { hit } = who.travels;
      if (!hit || !train) throw new Error("It did not hit them");
      const v = Math.hypot(train.vx, train.vy);
      expect(hit).toMatchObject({ ux: train.vx / v, uy: train.vy / v, v });
      // To its own side: `side` is how far the middle of the platform lies to the left, seen from how it drives.
      const way = Math.sign(train.vx * s.dx + train.vy * s.dy);
      expect(hit.side * way * side).toBeCloseTo(6.35 - 2.2, 6);
      // One step later it is over.
      who.onFloor(0, STOP.market, 1, 5, 6, LINE.m1);
      who.travels.step(who.me, still, 0.1, time);
      expect(who.travels.hit).toBeNull();
    }
  });

  test("from so slow on that it still throws them", () => {
    const speed = { v: 0 };
    const slow: Vehicles = Object.create(rides, {
      over: { value: () => ({ vx: 0.6 * speed.v, vy: -0.8 * speed.v, high: 0 }) },
    });
    const who = traveller(paper, slow);
    const seen = [1.4, 1.6].map((v) => {
      speed.v = v;
      who.onTrack(0, STOP.market, 1, 20, LINE.m1);
      who.travels.step(who.me, still, 0.1, 30);
      return [who.travels.hit?.v ?? null, under(who)];
    });
    expect(seen).toEqual([
      [null, 1],
      [expect.closeTo(1.6, 9), "rails"],
    ]);
  });

  test("one that stands puts them back on the platform", () => {
    const [ann, bob] = pair();
    for (const [who, side, n] of [
      [ann, 1, 1],
      [bob, -1, 2],
    ] as const) {
      const { time } = over(who, side, 10, false);
      who.travels.step(who.me, still, 0.1, time);
      expect([under(who), who.travels.hit]).toEqual([n, null]);
      const [a, b] = who.inside(who.stationOf(0, STOP.market, LINE.m1));
      expect([a, b * side]).toEqual([expect.closeTo(10, 6), expect.closeTo(4.2, 6)]);
    }
    // On the platform nothing touches them, and neither does a train of the other line over their head.
    bob.onTrack(0, STOP.market, 1, 10, LINE.m2);
    const time = momentOf((t) => {
      const [s, { x, y }] = [ann.stationOf(0, STOP.market, LINE.m1), bob.me];
      const over = [1, -1].some((b) => rides.over(...onMap(s, 10, b * s.apart), t, "metro"));
      return over && !rides.over(x, y, t, "metro");
    });
    bob.travels.step(bob.me, still, 0.1, time);
    expect(under(bob)).toBe("rails");
  });

  test("who hears it come: in their own station, or on the street what drives in the open air", () => {
    const [ann, bob] = pair();
    ann.onFloor(0, STOP.market, 1, 5, 6, LINE.m1);
    const time = momentOf((t) => (ann.travels.drivesBy(ann.me, 60, t)?.v ?? 0) > 3);
    const it = ann.travels.drivesBy(ann.me, 60, time);
    expect(it).toEqual(rides.passing(ann.me.x, ann.me.y, 60, time, ["metro"]));
    // Right above it, on the street.
    bob.stand(0, STOP.market, 5, 6, LINE.m1);
    expect(bob.travels.drivesBy(bob.me, 60, time)).toBeNull();
    for (const [stop, system] of [
      [STOP.arch, "express"],
      [STOP.halt, "train"],
    ] as const) {
      bob.stand(0, stop, 5, 30);
      const passes = momentOf((t) => bob.travels.drivesBy(bob.me, 60, t) !== null);
      expect(bob.travels.drivesBy(bob.me, 60, passes), system).toEqual(
        rides.passing(bob.me.x, bob.me.y, 60, passes, [system]),
      );
    }
    bob.stand(0, STOP.elm, 5, 4);
    const tram = momentOf((t) => rides.passing(bob.me.x, bob.me.y, 20, t, ["tram"]) !== null);
    expect(bob.travels.drivesBy(bob.me, 20, tram)).toBeNull();
    // On board they only hear their own.
    const on = momentOf((t) => labels(ann, t).length > 0);
    act(ann, on, labels(ann, on)[0] as string);
    expect(ann.travels.drivesBy(ann.me, 60, on)).toBeNull();
    expect(ann.travels.comesAt({ service: 0, number: 0 }, ann.me, on, 130)).toBeNull();
  });

  test("how far it still is, for who stands on its track", () => {
    const [ann, bob] = pair();
    ann.onTrack(0, STOP.market, 1, 5, LINE.m1);
    // At the very edge, so close that the train itself would touch them.
    bob.onFloor(0, STOP.market, 1, 5, 3.7, LINE.m1);
    const id = { service: 0, number: 0 };
    const far = (who: Who, t: number) => who.travels.comesAt(id, who.me, t, 130);
    const time = momentOf((t) => (far(ann, t) ?? 0) > 50);
    expect(far(ann, time)).toBe(rides.nears(id, ann.me.x, ann.me.y, time, 130));
    expect(ann.travels.comesAt(id, ann.me, time, 20)).toBeNull();
    expect(rides.nears(id, bob.me.x, bob.me.y, time, 130)).not.toBeNull();
    expect(far(bob, time)).toBeNull();
    // Nor for who rides in another one, when that is over the same spot.
    const { transit } = city.islands[0] as Island;
    const line = transit.lines[LINE.m1] as (typeof transit.lines)[0];
    bob.travels.now = { kind: "ride", id, title: "M1", system: "metro", line };
    Object.assign(bob.me, { x: ann.me.x, y: ann.me.y });
    expect([far(bob, time), bob.travels.onRails]).toEqual([null, false]);
    // Out of a station it counts down in the cutting or up on the bridge, and not on the street.
    ann.travels.now = null;
    for (const [h, hears] of [
      [0.29, false],
      [-0.29, false],
      [0.31, true],
      [-5, true],
    ] as const) {
      ann.me.h = h;
      expect(far(ann, time) !== null, `${h}`).toBe(hears);
    }
  });
});

describe("on an island where every line has another number", () => {
  const own = tripsOn(paperLines(turned));
  const [m1, e1] = [LINE.m1, LINE.e1].map((n) => numberOn(1, n)) as [number, number];

  test("the trains of their own line stop there, and that is the one that they ride", () => {
    const [ann, bob] = own.pair();
    ann.onFloor(0, STOP.arch, 0, 5, 2, LINE.e1);
    bob.onFloor(1, STOP.arch, 0, 5, 2, e1);
    for (const [n, who] of [ann, bob].entries()) {
      const time = momentOf((t) => labels(who, t).length > 0);
      const [title = ""] = labels(who, time);
      expect(title).toMatch(new RegExp(`^Get on E1 to ${NAMES[n]} (Pier|Lane)$`));
      act(who, time, title);
      expect(rideIn(who.travels.now).line).toBe(own.transitOf(n).lines[numberOn(n, LINE.e1)]);
      expect(who.travels.level?.value).toBe("trains");
      act(who, time, "Get off");
      expect(stationIn(who.travels.now)).toMatchObject({ island: n, stop: STOP.arch });
    }
  });

  test("the map shows the floor of that line, and the bridge over an elevated one", () => {
    const [ann, bob] = own.pair();
    for (const [n, who] of [ann, bob].entries()) {
      who.onFloor(n, STOP.north, 1, 5, 6);
      expect(who.travels.level?.value, NAMES[n]).toBe("metro-1");
      who.onFloor(n, STOP.arch, 0, 5, 2);
      const now = stationIn(who.travels.now);
      who.travels.now = { ...now, at: { ...now.at, z: now.at.z + 5 } };
      expect(who.travels.level?.value, NAMES[n]).toBe("all");
    }
  });

  test("they hear the trains of their own line come, and only those hit them", () => {
    const still = { ax: 0, ay: 0, v: 0 };
    const [ann, bob] = own.pair();
    for (const [n, who] of [ann, bob].entries()) {
      who.onTrack(n, STOP.arch, 1, 10);
      const { x, y } = who.me;
      const time = momentOf((t) => {
        const train = own.rides.over(x, y, t, "express");
        return train !== null && Math.hypot(train.vx, train.vy) > 3;
      });
      expect(who.travels.drivesBy(who.me, 60, time), NAMES[n]).toEqual(
        own.rides.passing(x, y, 60, time, ["express"]),
      );
      who.travels.step(who.me, still, 0.1, time);
      expect(who.travels.hit?.v, NAMES[n]).toBeGreaterThan(3);
    }
  });

  test("the sign of a platform is about its own line", () => {
    const [ann, bob] = own.pair();
    ann.onFloor(0, STOP.market, 1, 28, 6, LINE.m1);
    bob.onFloor(1, STOP.market, 1, 28, 6, m1);
    expect([signs(ann, 30), signs(bob, 30)]).toEqual([["M1 Alder South"], ["M1 Birch South"]]);
    // Beside the spare tracks of the railway there is nothing, and that is no last stop.
    bob.onFloor(1, STOP.central, 2, 5, 17);
    expect(bob.travels.board(bob.me, 30)).toEqual({ name: "Birch Central", list: [] });
  });
});
