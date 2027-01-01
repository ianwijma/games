/** What the sign says where somebody waits: for two who travel over lines on paper, see `testtransit.ts`. */
import { describe, expect, test } from "vitest";
import { onMap } from "../../map/stations";
import type { Vehicles } from "../../traffic/departures";
import { LINE, NAMES, paperLines, STOP, traveller, tripsOn, type Who } from "./testtransit";

const { paper, rides, pair, transitOf, signs } = tripsOn(paperLines());

describe("the sign", () => {
  test("of a platform is about its own line, its own side and its own island", () => {
    const [ann, bob] = pair();
    for (const [n, name] of NAMES.entries()) {
      ann.onFloor(n, STOP.market, 1, 5, 6, LINE.m1);
      bob.onFloor(n, STOP.market, 2, 5, -6, LINE.m1);
      expect(ann.travels.board(ann.me, 30)?.name).toBe(`${name} Market`);
      expect([signs(ann, 30), signs(bob, 30)]).toEqual([
        [`M1 ${name} South`],
        [`M1 ${name} North`],
      ]);
      // Two floors down, in the same station. That line begins here, and leaves from the side where it came in.
      bob.onFloor(n, STOP.market, 0, 20, -3, LINE.m2);
      expect(signs(bob, 30)).toEqual([`M2 ${name} Deep`]);
      expect(ann.travels.board(ann.me, 30)?.ends).toBe(false);
    }
  });

  test("in the hall, on the stairs from the street and before them it says all that comes", () => {
    const [ann, bob] = pair();
    const all = ["M1 Alder North", "M1 Alder South", "M2 Alder Deep"];
    ann.onFloor(0, STOP.market, 0, -5, 3, LINE.m1);
    expect(signs(ann, 30)?.sort()).toEqual(all);
    expect(ann.travels.board(ann.me, 30)?.name).toBe("Alder Market");
    bob.stand(0, STOP.market, 26, 0, LINE.m1);
    bob.travels.enter(bob.me);
    expect(signs(bob, 30)?.sort()).toEqual(all);
    for (const [a, sees] of [
      [33.9, all],
      [34.1, undefined],
    ] as const) {
      bob.stand(0, STOP.market, a, 0, LINE.m1);
      expect(signs(bob, 30)?.sort(), `${a}`).toEqual(sees);
    }
  });

  test("a big station is more stops with one name, but only those of its own kind", () => {
    const big = paperLines((c) => {
      for (const { transit: t } of c.islands) {
        for (const n of [STOP.north, STOP.deep, STOP.elm, STOP.lane]) {
          Object.assign(t.stops[n] as object, { name: "Union" });
        }
      }
    });
    const who = traveller(big);
    who.stand(0, STOP.north, 29, 0);
    const titles = who.travels.board(who.me, 30)?.list.map((d) => d.title);
    expect([...new Set(titles)].sort()).toEqual(["M1", "M2"]);
  });

  test("between two tracks it is that of the half they are on, and in the middle of the last one", () => {
    const [ann, bob] = pair();
    const [on, back] = [["E1 Alder Pier"], ["E1 Alder Lane"]];
    const at = (who: Who, b: number) => {
      who.onFloor(0, STOP.arch, 0, 5, b);
      return signs(who, 30);
    };
    // Who was nowhere yet sees what runs along with the line.
    expect(at(bob, 0.1)).toEqual(on);
    expect([at(ann, 2), at(ann, 0.3), at(ann, -0.3)]).toEqual([on, on, on]);
    expect([at(ann, -0.5), at(ann, 0.3), at(ann, 0.5)]).toEqual([back, back, on]);
    // The half of the one is not that of the other.
    at(ann, -2);
    expect([at(bob, 0.1), at(ann, 0.1)]).toEqual([on, back]);
  });

  test("on the stairs to such a platform it says both, and on the stairs to one side only that", () => {
    const [ann, bob] = pair();
    ann.onFloor(0, STOP.market, 0, 4, 1, LINE.m1);
    // From the hall onto the stairs down to the deep line.
    const s = ann.stationOf(0, STOP.market, LINE.m2);
    const way = s.ways[0];
    if (!way) throw new Error("no stairs");
    const onStairs = (who: Who, line: number, w: (typeof s.ways)[0], part: number) => {
      const station = who.stationOf(0, STOP.market, line);
      const spot = [0, 1, 2].map(
        (k) => (w.from[k] as number) + ((w.to[k] as number) - (w.from[k] as number)) * part,
      ) as [number, number, number];
      [who.me.x, who.me.y] = onMap(station, spot[0], spot[1]);
      who.travels.now = {
        ...{ kind: "station", island: 0, stop: STOP.market },
        walk: who.travels.walkOf(0, STOP.market),
        at: { on: { kind: "way", station, way: w }, z: station.ground + spot[2] },
      };
    };
    for (const part of [0.2, 0.9]) {
      onStairs(ann, LINE.m2, way, part);
      expect(signs(ann, 30), `${part}`).toEqual(["M2 Alder Deep"]);
    }
    const [, left, right] = bob.stationOf(0, STOP.market, LINE.m1).ways;
    if (!left || !right) throw new Error("no stairs");
    onStairs(bob, LINE.m1, left, 0.5);
    expect(signs(bob, 30)).toEqual(["M1 Alder South"]);
    onStairs(bob, LINE.m1, right, 0.5);
    expect(signs(bob, 30)).toEqual(["M1 Alder North"]);
  });

  test("down on the rails it is that of the platform beside them", () => {
    const [ann, bob] = pair();
    ann.onTrack(0, STOP.market, 1, 5, LINE.m1);
    bob.onTrack(0, STOP.market, -1, 5, LINE.m1);
    expect([signs(ann, 30), signs(bob, 30)]).toEqual([["M1 Alder South"], ["M1 Alder North"]]);
  });

  test("at the last stop the side where nothing goes on from says so", () => {
    const [ann, bob] = pair();
    for (const [stop, towards] of [
      [STOP.north, "South"],
      [STOP.south, "North"],
    ] as const) {
      ann.onFloor(0, stop, 1, 5, 6);
      bob.onFloor(0, stop, 2, 5, -6);
      const both = [ann, bob].map((who) => {
        const { list = [], ends } = who.travels.board(who.me, 30) ?? {};
        return { list: list.map((d) => d.towards), ends };
      });
      expect(both, towards).toHaveLength(2);
      expect(both.filter((b) => b.ends)).toEqual([{ list: [], ends: true }]);
      expect(both.filter((b) => !b.ends)).toEqual([{ list: [`Alder ${towards}`], ends: false }]);
    }
  });

  test("beside tracks that no train uses it is empty, and is no last stop", () => {
    const [ann, bob] = pair();
    ann.onFloor(0, STOP.central, 2, 5, 17);
    expect(ann.travels.board(ann.me, 30)).toEqual({ name: "Alder Central", list: [] });
    bob.onFloor(0, STOP.halt, 0, 5, 5);
    expect(signs(bob, 30)).toEqual(["Train Birch"]);
  });

  test("a train stops beside a platform when its track lies no more than 2.6 metres from the edge", () => {
    const seen = [1.22, 1.18].map((apart) => {
      const own = paperLines((c) => {
        const halt = transitOf(0, c).stations.find((s) => s.stop === STOP.halt);
        Object.assign(halt as object, { apart });
      });
      const who = traveller(own);
      who.onFloor(0, STOP.halt, 0, 5, 5);
      return signs(who, 30);
    });
    expect(seen).toEqual([["Train Birch"], []]);
  });

  test("of a tram: with one foot on its platform, and only there", () => {
    const [ann, bob] = pair();
    const at = (who: Who, stop: number, a: number, b: number, line?: number) => {
      who.stand(0, stop, a, b, line);
      return signs(who, 30);
    };
    const on = ["T1 Alder Kerb"];
    for (const [a, b, sees] of [
      [5, 4, on],
      [5, 2.9, on],
      [5, 2.7, null],
      [5, 6, on],
      [5, 6.2, null],
      [20.3, 4, on],
      [20.5, 4, null],
      [-18.3, 4, on],
      [-18.5, 4, null],
      [5, -4, ["T1 Alder Elm"]],
      [12, 12, null],
    ] as const) {
      expect(at(ann, STOP.cross, a, b, LINE.t1), `${a}, ${b}`).toEqual(sees);
    }
    // Two lines cross there, and each has platforms of its own. The second one begins here.
    expect([4, -4].map((b) => at(bob, STOP.cross, 0, b, LINE.t2))).toEqual([[], ["T2 Alder Far"]]);
    // The middle of this one does not lie in the middle of the tracks.
    const back = ["T1 Alder Elm"];
    expect([1.1, 0.5, 0.1, 0.5].map((b) => at(bob, STOP.oak, 5, b))).toEqual([on, on, back, back]);
    // On the pavement where nothing is built it is the side of the road, wherever they stood before.
    const [far, near] = [["T2 Alder Far"], ["T2 Alder Cross"]];
    expect([9, -9, 9].map((b) => at(ann, STOP.bend, 0, b))).toEqual([far, near, far]);
    expect([9, -9].map((b) => at(ann, STOP.kerb, 0, b))).toEqual([back, []]);
  });

  test("where nothing drives any more it is empty, and that is no last stop", () => {
    const quiet: Vehicles = Object.create(rides, { departures: { value: () => [] } });
    const [ann, bob] = [traveller(paper, quiet), traveller(paper)];
    ann.stand(0, STOP.cross, 5, 4, LINE.t1);
    expect(ann.travels.board(ann.me, 30)).toEqual({ name: "Alder Cross", list: [], ends: false });
    bob.stand(0, STOP.kerb, 0, -9);
    expect(bob.travels.board(bob.me, 30)).toEqual({ name: "Alder Kerb", list: [], ends: true });
  });

  test("two lines over one elevated station are both on its sign, also when the second has one of its own further on", () => {
    const shared = paperLines((c) => {
      const t = transitOf(0, c);
      const line = t.lines[LINE.e1] as (typeof t.lines)[0];
      const pier = t.stations.find((s) => s.stop === STOP.pier) as (typeof t.stations)[0];
      t.stations.push({ ...pier, line: t.lines.length });
      t.lines.push({ ...line, name: "E2" });
    });
    const [ann, bob] = pair(shared);
    ann.onFloor(0, STOP.arch, 0, 5, 2);
    expect(signs(ann, 30)?.sort()).toEqual(["E1 Alder Pier", "E2 Alder Pier"]);
    bob.onFloor(0, STOP.arch, 0, 5, -2);
    expect(signs(bob, 30)?.sort()).toEqual(["E1 Alder Lane", "E2 Alder Lane"]);
  });

  test("stairs belong to a platform when they end on it, or right beside it", () => {
    const { travels, me, stationOf } = traveller(paper);
    const station = stationOf(0, STOP.market, LINE.m1);
    const walk = travels.walkOf(0, STOP.market);
    /** What the sign says on stairs that end there. `turned`: they begin there. */
    const sees = (end: [number, number, number], turned: boolean) => {
      const up: [number, number, number] = [0, 0, 3];
      const [from, to] = turned ? [end, up] : [up, end];
      const on = { kind: "way", station, way: { kind: "stairs", from, to, wide: 1.6 } } as const;
      travels.now = { kind: "station", island: 0, stop: STOP.market, walk, at: { on, z: 0 } };
      return travels.board(me, 30)?.list.length;
    };
    for (const [end, own] of [
      [[20, 6, -10], true],
      [[55.7, 6, -10], true],
      [[55.9, 6, -10], false],
      [[-55.7, 6, -10], true],
      [[-55.9, 6, -10], false],
      [[20, 9.7, -10], true],
      [[20, 9.9, -10], false],
      [[20, 3, -10], true],
      [[20, 2.8, -10], false],
      [[20, 6, -9.7], true],
      [[20, 6, -9.5], false],
      [[20, 6, -10.3], true],
      [[20, 6, -10.5], false],
    ] as [[number, number, number], boolean][]) {
      // One of its own, or all three of the stop.
      expect([sees(end, false), sees(end, true)], `${end}`).toEqual(own ? [1, 1] : [3, 3]);
    }
  });

  test("on stairs from the street it is that of the whole stop, also when they go to the platform itself", () => {
    const who = traveller(paper);
    who.stand(0, STOP.deep, 54 + 15 * 2.1 - 1, 0);
    expect(who.travels.enter(who.me)).toBe(true);
    // A platform says whether it is the last stop. A whole stop does not.
    expect(who.travels.board(who.me, 30)).toEqual({
      name: "Alder Deep",
      list: [expect.objectContaining({ title: "M2", towards: "Alder Market" })],
    });
    // You see the platform that they go to, as high up as they still are.
    expect(who.travels.level).toMatchObject({ value: "metro-2" });
  });

  test("of a bus: on its own side of the road, as long as the stop is", () => {
    const [ann, bob] = pair();
    const at = (who: Who, a: number, b: number) => {
      who.stand(0, STOP.bridge, a, b);
      return signs(who, 30);
    };
    const [on, back] = [["Bus B1 Alder Lock"], ["Bus B1 Alder Mill"]];
    expect([at(ann, 0, 9), at(bob, 0, -9)]).toEqual([on, back]);
    for (const [a, b, sees] of [
      [11.9, 8, on],
      [12.1, 8, null],
      [-11.9, 8, on],
      [-12.1, 8, null],
      [0, 12.9, on],
      [0, 13.1, null],
      [0, 3.1, on],
      [0, 2.9, null],
      [0, 0, null],
    ] as const) {
      expect(at(ann, a, b), `${a}, ${b}`).toEqual(sees);
    }
    expect(ann.travels.board(ann.me, 30)).toBeNull();
  });

  test("of two stops close to each other it is the closest one, whichever was built first", () => {
    for (const shift of [6, -6]) {
      const close = paperLines((c) => {
        const { kerbs, stops } = transitOf(0, c);
        for (const k of kerbs.filter((o) => o.stop === STOP.bridge)) {
          const mill = stops[STOP.mill] as (typeof stops)[0];
          const side = k.dx * mill.dx + k.dy * mill.dy > 0 ? 1 : -1;
          [k.x, k.y] = onMap(mill, shift, side * 8);
        }
      });
      const who = traveller(close);
      who.stand(0, STOP.mill, shift * 0.3, 9);
      expect(who.travels.board(who.me, 30)?.name).toBe("Alder Mill");
      who.stand(0, STOP.mill, shift * 0.7, 9);
      expect(who.travels.board(who.me, 30)?.name).toBe("Alder Bridge");
    }
  });
});
