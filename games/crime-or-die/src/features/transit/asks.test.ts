/** What the map and the phone ask of a trip: for two who travel over lines on paper, see `testtransit.ts`. */
import { describe, expect, test } from "vitest";
import { inStation, onMap } from "../../map/stations";
import type { System } from "../../map/types";
import type { Vehicles } from "../../traffic/departures";
import {
  LINE,
  momentOf,
  NAMES,
  paperLines,
  STOP,
  traveller,
  tripsOn,
  type Who,
} from "./testtransit";

const { paper, rides, pair, transitOf, labels, signs, act, stationIn, rideIn, bothIn } = tripsOn(
  paperLines(),
);

describe("what the map and the phone ask", () => {
  test("which floor to show, and how high that is", () => {
    const [ann, bob] = pair();
    const level = (who: Who) => who.travels.level;
    expect(level(ann)).toBeNull();
    const see = (stop: number, n: number, a: number, b: number, line?: number) => {
      ann.onFloor(0, stop, n, a, b, line);
      const { value, high } = level(ann) ?? { value: "", high: 0 };
      return [value, Math.round((high - ann.stationOf(0, stop, line).ground) * 100) / 100];
    };
    expect(see(STOP.market, 1, 5, 6, LINE.m1)).toEqual(["metro-1", -10]);
    expect(see(STOP.market, 0, 20, 3, LINE.m2)).toEqual(["metro-2", -15]);
    expect(see(STOP.market, 0, 0, 3, LINE.m1)).toEqual(["metro", -5]);
    expect(see(STOP.arch, 0, 5, 2)).toEqual(["trains", 8.4]);
    expect(see(STOP.halt, 0, 5, 5)).toEqual(["trains", -4.2]);
    // On the stairs from the street you see the hall that they go to.
    ann.stand(0, STOP.market, 26.5, 0, LINE.m1);
    ann.travels.enter(ann.me);
    expect(level(ann)?.value).toBe("metro");
    // Up in the train, and on the street in a tram.
    bob.onFloor(0, STOP.market, 1, 28, 6, LINE.m1);
    const on = momentOf((t) => labels(bob, t).length > 0);
    act(bob, on, labels(bob, on)[0] as string);
    bob.travels.step(bob.me, { ax: 0, ay: 0, v: 0 }, 0.1, on);
    const { ground } = bob.stationOf(0, STOP.market, LINE.m1);
    expect(level(bob)).toEqual({ value: "metro-1", high: expect.closeTo(ground - 11, 4) });
    bob.stand(0, STOP.elm, 2, 4);
    if (!signs(bob, 30)?.length) bob.stand(0, STOP.elm, 2, -4);
    const tram = momentOf((t) => labels(bob, t).length > 0);
    act(bob, tram, labels(bob, tram)[0] as string);
    expect(level(bob)).toBeNull();
  });

  test("two in two trains are as high as their own, also in the next one that they take", () => {
    const [ann, bob] = pair();
    const still = { ax: 0, ay: 0, v: 0 };
    /** On board of what stops at that platform, a moment later. */
    const boards = (who: Who, stop: number, n: number, a: number, b: number, line: number) => {
      who.onFloor(0, stop, n, a, b, line);
      const time = momentOf((t) => labels(who, t).length > 0);
      act(who, time, labels(who, time)[0] as string);
      who.travels.step(who.me, still, 0.1, time);
      return rides.where(rideIn(who.travels.now).id, time)?.high;
    };
    const low = boards(ann, STOP.market, 1, 28, 6, LINE.m1);
    const high = boards(bob, STOP.arch, 0, 5, 2, LINE.e1);
    expect([ann, bob].map((who) => who.travels.level)).toEqual([
      { value: "metro-1", high: low },
      { value: "trains", high },
    ]);
    expect((high ?? 0) - (low ?? 0)).toBeGreaterThan(15);
    const next = boards(ann, STOP.arch, 0, 5, 2, LINE.e1);
    expect(ann.travels.level).toEqual({ value: "trains", high: next });
  });

  test("the stairs from the street to the bridge over an elevated station show its trains, all the way from their foot", () => {
    const { travels, stationOf } = traveller(paper);
    const s = stationOf(0, STOP.arch);
    // As `map/overstation.ts` builds them: past the platform, up to the bridge.
    const way = { kind: "stairs", from: [58, 0, 0], to: [30, 0, 12.4], wide: 3, kerb: 4 } as const;
    const seen = [0, 8.4, 10.2, 10.4, 12.4].map((z) => {
      const at = { on: { kind: "way", station: s, way }, z: s.ground + z } as const;
      const walk = travels.walkOf(0, STOP.arch);
      travels.now = { kind: "station", island: 0, stop: STOP.arch, walk, at };
      return travels.level?.value;
    });
    expect(seen).toEqual(["trains", "trains", "trains", "all", "all"]);
  });

  test("the bridge over an elevated station lies above its trains, and the stairs of it too", () => {
    const { travels, onFloor, stationOf } = traveller(paper);
    onFloor(0, STOP.arch, 0, 5, 2);
    const now = stationIn(travels.now);
    const { ground } = stationOf(0, STOP.arch);
    const seen = [1.8, 2].map((up) => {
      travels.now = { ...now, at: { ...now.at, z: ground + 8.4 + up } };
      return travels.level?.value;
    });
    expect(seen).toEqual(["trains", "all"]);
    // In the metro the stairs to the hall belong to the platform for a bit longer.
    onFloor(0, STOP.north, 1, 5, 6);
    const low = stationIn(travels.now);
    const own = stationOf(0, STOP.north);
    const below = [2.3, 2.5].map((up) => {
      travels.now = { ...low, at: { ...low.at, z: own.ground - 10 + up } };
      return travels.level?.value;
    });
    expect(below).toEqual(["metro-1", "metro"]);
    // So it is on the stairs inside, all the way from the hall.
    const [, way] = own.ways;
    if (!way) throw new Error("no stairs");
    const onWay = [-5, -7.5, -7.7, -10].map((z) => {
      const on = { kind: "way", station: own, way } as const;
      travels.now = { ...low, at: { on, z: own.ground + z } };
      return travels.level?.value;
    });
    expect(onWay).toEqual(["metro", "metro", "metro-1", "metro-1"]);
    // The stairs of the railway lie under the same hall as its trains.
    const rail = stationOf(0, STOP.halt);
    const [stairs] = rail.ways;
    if (!stairs) throw new Error("no stairs");
    travels.now = {
      ...{ kind: "station", island: 0, stop: STOP.halt, walk: travels.walkOf(0, STOP.halt) },
      at: { on: { kind: "way", station: rail, way: stairs }, z: rail.ground },
    };
    expect(travels.level).toEqual({ value: "trains", high: rail.ground });
  });

  test("what comes next on board, and nothing for who rides nothing", () => {
    const [ann, bob] = pair();
    ann.onFloor(0, STOP.market, 1, 28, 6, LINE.m1);
    bob.onFloor(0, STOP.market, 2, 28, -6, LINE.m1);
    const both = momentOf(bothIn(ann, bob));
    act(ann, both, labels(ann, both)[0] as string);
    act(bob, both, labels(bob, both)[0] as string);
    const moves = both + 20;
    const next = (who: Who, many?: number) => who.travels.ahead(moves, many).map((s) => s.name);
    expect([next(ann)[0], next(bob)[0]]).toEqual(["Alder South", "Alder North"]);
    expect([next(ann, 2).length, next(ann).length > 2]).toEqual([2, true]);
    const { id } = rideIn(ann.travels.now);
    const asks: unknown[] = [];
    const listens: Vehicles = Object.create(rides, {
      ahead: { value: (...question: unknown[]) => void asks.push(question) },
    });
    const cleo = traveller(paper, listens);
    cleo.travels.now = ann.travels.now;
    cleo.travels.ahead(moves);
    cleo.travels.ahead(moves, 3);
    expect(asks).toEqual([
      [id, moves, 40],
      [id, moves, 3],
    ]);
    ann.travels.now = null;
    expect(next(ann)).toEqual([]);
  });

  test("the plans of trips are made once for each", () => {
    const [ann, bob] = pair();
    const { trips } = ann.travels;
    expect(ann.travels.trips).toBe(trips);
    expect(bob.travels.trips).not.toBe(trips);
    expect(trips.islandAt(...onMap(bob.stationOf(1, STOP.north), 0, 0))).toBe(1);
  });

  test("the closest stop of every kind, and never the one they stand at", () => {
    const { travels, me, stand, stationOf } = traveller(paper);
    const closest = (system: System) => {
      const to = travels.closest(system, me.x, me.y);
      if (!to) return null;
      const { kerbs, stops, stations, lines } = transitOf(0);
      const near = (o: { x: number; y: number }) => Math.hypot(o.x - to.x, o.y - to.y);
      const all =
        system === "tram" ? stations.filter((s) => lines[s.line]?.system === "tram") : kerbs;
      const [own] = [...all].sort((p, q) => near(p) - near(q));
      return own && { stop: stops[own.stop]?.name, far: Math.round(near(own) * 100) / 100 };
    };
    stand(0, STOP.elm, 0, 0);
    // On the pavement behind the kerb, and on the first platform of a tram.
    expect(closest("bus")).toEqual({ stop: "Alder Mill", far: 1.6 });
    const bus = travels.closest("bus", me.x, me.y);
    const mill = transitOf(0).stops[STOP.mill] as { x: number; y: number; dx: number; dy: number };
    // The first one that they meet, and they stand on the side of the houses.
    expect(inStation(mill, bus?.x ?? 0, bus?.y ?? 0)).toEqual([
      ...[expect.closeTo(0, 2), expect.closeTo(-9.6, 2)],
    ]);
    expect(closest("metro")?.stop).toBe("Alder Deep");
    expect(closest("express")?.stop).toBe("Alder Lane");
    expect(closest("train")?.stop).toBe("Alder Central");
    // From a station of the metro the closest tram is still a tram.
    stand(0, STOP.north, 0, 0);
    const tram = travels.closest("tram", me.x, me.y);
    expect(inStation(stationOf(0, STOP.elm), tram?.x ?? 0, tram?.y ?? 0)).toEqual([
      ...[expect.closeTo(1, 6), expect.closeTo(4.45, 6)],
    ]);
    // So close to its first platform that they are there already: then it is the other stop.
    const s = stationOf(0, STOP.elm);
    [me.x, me.y] = onMap(s, 1, 4.45 + 11.9);
    expect(closest("tram")?.stop).not.toBe("Alder Elm");
    [me.x, me.y] = onMap(s, 1, 4.45 + 12.1);
    const elm = travels.closest("tram", me.x, me.y);
    expect(inStation(s, elm?.x ?? 0, elm?.y ?? 0)).toEqual([
      ...[expect.closeTo(1, 6), expect.closeTo(4.45, 6)],
    ]);
    const bare = paperLines((c) => {
      for (const { transit: t } of c.islands) Object.assign(t, { kerbs: [], stations: [] });
    });
    const nobody = traveller(bare);
    expect((["tram", "bus"] as const).map((o) => nobody.travels.closest(o, 2000, 6000))).toEqual([
      ...[null, null],
    ]);
  });

  test("the closest stop is one of the island where they are, for each of two on two islands", () => {
    const both = pair();
    for (const [n, who] of both.entries()) {
      who.stand(n, STOP.oak, 0, 0);
      for (const system of ["bus", "tram", "metro", "express", "train"] as const) {
        const to = who.travels.closest(system, who.me.x, who.me.y);
        const far = Math.hypot((to?.x ?? 1e9) - who.me.x, (to?.y ?? 1e9) - who.me.y);
        expect(far, `${NAMES[n]} ${system}`).toBeLessThan(1300);
      }
    }
  });

  test("where to stand for one tram: in the middle of the right platform, or of the right half", () => {
    const { travels, stationOf } = traveller(paper);
    const spot = (island: number, stop: number, title: string, towards: string, line?: number) => {
      const at = travels.tramSpot(island, stop, title, towards, 30);
      return (
        at &&
        inStation(stationOf(island, stop, line), at.x, at.y).map(
          (n) => Math.round(n * 100) / 100 + 0,
        )
      );
    };
    expect(spot(0, STOP.cross, "T1", "Alder Kerb", LINE.t1)).toEqual([1, 4.45]);
    expect(spot(0, STOP.cross, "T1", "Alder Elm", LINE.t1)).toEqual([1, -4.45]);
    expect(spot(0, STOP.cross, "T2", "Alder Far", LINE.t2)).toEqual([1, -4.45]);
    expect(spot(1, STOP.cross, "T1", "Birch Kerb", LINE.t1)).toEqual([1, 4.45]);
    expect(spot(0, STOP.oak, "T1", "Alder Kerb")).toEqual([3, 1.6]);
    expect(spot(0, STOP.oak, "T1", "Alder Elm")).toEqual([3, -0.4]);
    expect(spot(0, STOP.bend, "T2", "Alder Far")).toEqual([2, 9.5]);
    expect(spot(0, STOP.bend, "T2", "Alder Cross")).toEqual([2, -9.5]);
    expect(spot(0, STOP.kerb, "T1", "Alder Elm")).toEqual([2, 9.5]);
    expect(spot(0, STOP.kerb, "T1", "Alder Kerb")).toBeNull();
    expect(spot(0, STOP.cross, "T1", "Birch Kerb", LINE.t1)).toBeNull();
    expect(spot(0, STOP.cross, "T3", "Alder Kerb", LINE.t1)).toBeNull();
  });
});
