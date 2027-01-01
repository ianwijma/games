/**
 * Two who travel over lines on paper: see `testtransit.ts`. Each test has both of them where the one could be taken for the other: in one
 * station on two floors, on two islands at a stop with the same number, or the one gets off where the other gets on. In a real city:
 * `travel.test.ts` and `railway.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { inStation, onMap } from "../map/stations";
import { heightAt } from "../map/terrain";
import type { City, Island, System } from "../map/types";
import { hallId } from "../shops/company";
import type { Vehicles } from "../traffic/departures";
import { LINE, momentOf, NAMES, type Paper, paperLines, STOP, traveller } from "./testtransit";
import { getOn, type Travel, type Traveller } from "./travel";

const paper = paperLines();
const { city, rides } = paper;
const pair = (of: Paper = paper, vehicles?: Vehicles) =>
  [traveller(of, vehicles), traveller(of, vehicles)] as const;
type Who = ReturnType<typeof traveller>;

const streetAt = ({ x, y }: { x: number; y: number }) => heightAt(city.terrain, x, y);
const transitOf = (island: number, of: City = city) => (of.islands[island] as Island).transit;
const labels = ({ travels, me }: Who, time: number) => travels.choices(me, time).map((c) => c.label);
const signs = ({ travels, me }: Who, time: number) =>
  travels.board(me, time)?.list.map((d) => `${d.title} ${d.towards}`) ?? null;
const act = ({ travels, me }: Who, time: number, label: string) => {
  const own = travels.choices(me, time).find((c) => c.label === label);
  if (!own) throw new Error(`They cannot do that: ${label}, but ${labels({ travels, me } as Who, time)}`);
  own.act();
};
const stationIn = (now: Travel | null) => {
  if (now?.kind !== "station") throw new Error("They are in no station");
  return now;
};
const rideIn = (now: Travel | null) => {
  if (now?.kind !== "ride") throw new Error("They ride nothing");
  return now;
};
/** Which floor they stand on, or what else is under them. */
const under = ({ travels }: Who): string | number => {
  const { on } = stationIn(travels.now).at;
  return on.kind === "floor" ? on.floor : on.kind;
};
/** A moment without a train at North, so nobody who walks over its rails meets one. */
const EMPTY = momentOf((t) => {
  const s = traveller(paper).stationOf(0, STOP.north);
  return [1, -1].every((side) =>
    [0, 20, 40].every((a) => !rides.over(...onMap(s, a, side * s.apart), t, "metro")),
  );
}, 15);
/** Steps of a thirtieth of a second, until it is so. */
const walks = (who: Who, [ax, ay]: readonly number[], until: () => boolean, time = EMPTY) => {
  for (let k = 0; k < 2000; k++) {
    if (until()) return k;
    who.travels.step(who.me, { ax: ax as number, ay: ay as number, v: 4 }, 1 / 30, time);
  }
  throw new Error("They never get there");
};
/** A direction on the map: so much along a station, and to its left. */
const wayIn = (s: { dx: number; dy: number }, a: number, b: number) => [
  a * s.dx - b * s.dy,
  a * s.dy + b * s.dx,
];

test("what it says on the door, with and without a name on the front", () => {
  expect([getOn("M1", "North"), getOn("M1", "")]).toEqual(["Get on M1 to North", "Get on M1"]);
});

describe("from the street into a station", () => {
  test("on the first stair they are in it, each in that of their own island", () => {
    const [ann, bob] = pair();
    for (const [n, who] of [ann, bob].entries()) {
      // One step before the stairs begin, and beside them.
      for (const [a, b] of [
        [27.6, 0],
        [26, 1.6],
      ] as const) {
        who.stand(n, STOP.market, a, b, LINE.m1);
        expect(who.travels.enter(who.me), `${a}, ${b}`).toBe(false);
        expect(who.travels.now).toBeNull();
      }
      who.stand(n, STOP.market, 26.6, 0.3, LINE.m1);
      expect(who.travels.enter(who.me)).toBe(true);
      const now = stationIn(who.travels.now);
      expect([now.island, now.stop, now.at.on.kind]).toEqual([n, STOP.market, "way"]);
      expect(now.walk).toBe(who.travels.walkOf(n, STOP.market));
      expect(now.at.z).toBeLessThan(streetAt(who.me));
    }
  });

  test("up to an elevated one, and into the cutting of the railway", () => {
    const [ann, bob] = pair();
    ann.stand(0, STOP.arch, 57.5, 1);
    expect(ann.travels.enter(ann.me)).toBe(true);
    expect(stationIn(ann.travels.now).stop).toBe(STOP.arch);
    // Down there the floor of the cutting is the street, and the rails are on it.
    bob.stand(1, STOP.halt, 20, 2.1);
    expect(bob.travels.enter(bob.me)).toBe(true);
    expect([stationIn(bob.travels.now).island, under(bob)]).toEqual([1, "rails"]);
    // Under the elevated one, on a tram stop and at a bus there is only a street.
    for (const [stop, a, b] of [
      [STOP.arch, 0, 0],
      [STOP.elm, 0, 4],
      [STOP.mill, 0, 9],
    ] as const) {
      ann.stand(0, stop, a, b);
      expect(ann.travels.enter(ann.me), `${stop}`).toBe(false);
    }
  });

  test("nobody walks through the railing of the stairs, and beside them everybody does", () => {
    const { travels, me, stand } = traveller(paper);
    const blocked = (a: number, b: number, stop: number = STOP.market) => {
      stand(0, stop, a, b, stop === STOP.market ? LINE.m1 : undefined);
      return travels.blocks(me.x, me.y);
    };
    expect([blocked(24, 0), blocked(24, 0.8), blocked(24, 1.2), blocked(30, 0)]).toEqual([
      ...[true, true, false, false],
    ]);
    // Where the stairs up are still low. Further on they are over their head.
    expect([blocked(56, 0, STOP.arch), blocked(50, 0, STOP.arch)]).toEqual([true, false]);
  });
});

describe("the stations round somebody", () => {
  const idsAt = ({ travels, me }: Who, reach: number) =>
    travels.hallsNear(me.x, me.y, reach).map((h) => h.id);

  test("as far as they look, and only those with an inside", () => {
    const { stand, travels, me } = traveller(paper);
    const who = { travels, me } as Who;
    stand(0, STOP.market, 0, 0, LINE.m1);
    expect(idsAt(who, 0)).toEqual([hallId(0, STOP.market)]);
    const [, , x1] = travels.walkOf(0, STOP.north).box;
    const [, y0, , y1] = travels.walkOf(0, STOP.north).box;
    [me.x, me.y] = [x1 + 20, (y0 + y1) / 2];
    expect([idsAt(who, 19), idsAt(who, 21)]).toEqual([[], [hallId(0, STOP.north)]]);
    const [x0] = travels.walkOf(0, STOP.north).box;
    me.x = x0 - 20;
    expect([idsAt(who, 19), idsAt(who, 21)]).toEqual([[], [hallId(0, STOP.north)]]);
    [me.x, me.y] = [(x0 + x1) / 2, y1 + 20];
    expect([idsAt(who, 19), idsAt(who, 21)]).toEqual([[], [hallId(0, STOP.north)]]);
    me.y = y0 - 20;
    expect([idsAt(who, 19), idsAt(who, 21)]).toEqual([[], [hallId(0, STOP.north)]]);
    for (const stop of [STOP.elm, STOP.mill]) {
      stand(0, stop, 0, 0);
      expect(idsAt(who, 60), `${stop}`).toEqual([]);
    }
  });

  test("two lines at one stop are one station, and each player has people of their own in it", () => {
    const [ann, bob] = pair();
    ann.onFloor(0, STOP.market, 1, 5, 6, LINE.m1);
    bob.onFloor(0, STOP.market, 0, 20, 2, LINE.m2);
    expect([ann.travels.hall?.id, bob.travels.hall?.id]).toEqual([
      hallId(0, STOP.market),
      hallId(0, STOP.market),
    ]);
    // The same walls, other people. And the same ones at every look.
    expect(ann.travels.hall).not.toBe(bob.travels.hall);
    expect(ann.travels.hall?.walk).toBe(bob.travels.hall?.walk);
    expect(ann.travels.hall).toBe(ann.travels.hallsNear(ann.me.x, ann.me.y, 5)[0]);
    // On the other island it is another one, with the same number of the stop.
    bob.onFloor(1, STOP.market, 1, 5, 6, LINE.m1);
    expect(bob.travels.hall?.id).toBe(hallId(1, STOP.market));
  });

  test("the metro lies in the rock, and the height of who is there counts from the street", () => {
    const { travels, me, onFloor } = traveller(paper);
    onFloor(0, STOP.north, 1, 5, 6);
    const { hall } = travels;
    expect(hall?.deep).toBe(true);
    const somebody = { a: me.x, b: me.y, at: { z: 1 } } as never;
    expect(hall?.heightOf(somebody)).toBeCloseTo(1 - streetAt(me), 9);
    onFloor(0, STOP.arch, 0, 5, 2);
    expect(travels.hall?.deep).toBe(false);
    onFloor(0, STOP.halt, 0, 5, 5);
    expect(travels.hall?.deep).toBe(false);
    travels.now = null;
    expect(travels.hall).toBeNull();
  });
});

describe("on their feet in a station", () => {
  test("as high as what is under them", () => {
    const [ann, bob] = pair();
    expect(ann.travels.high).toBeNull();
    ann.onFloor(0, STOP.market, 1, 5, 6, LINE.m1);
    bob.onFloor(0, STOP.market, 0, 20, 2, LINE.m2);
    for (const [who, z] of [
      [ann, -10],
      [bob, -15],
    ] as const) {
      const { ground } = who.stationOf(0, STOP.market);
      expect(who.travels.high?.(who.me.x, who.me.y)).toBeCloseTo(ground + z - streetAt(who.me), 9);
    }
  });

  test("somebody who is pushed stays where there is a floor", () => {
    const { travels, me, stationOf, onFloor, inside, stand } = traveller(paper);
    const s = stationOf(0, STOP.market, LINE.m1);
    onFloor(0, STOP.market, 1, 20, 6, LINE.m1);
    const from = inside(s);
    const push = (a: number, b: number) => {
      const [dx, dy] = wayIn(s, a, b) as [number, number];
      travels.nudge(me, dx, dy);
      const [na, nb] = inside(s);
      return [na - from[0], nb - from[1]];
    };
    expect(push(0.2, -0.1)).toEqual([expect.closeTo(0.2, 9), expect.closeTo(-0.1, 9)]);
    // Also straight along one of the two sides of the map.
    for (const [dx, dy] of [
      [0.1, 0],
      [0, 0.1],
      [-0.1, -0.1],
    ] as const) {
      const [x, y] = [me.x, me.y];
      travels.nudge(me, dx, dy);
      expect([me.x - x, me.y - y]).toEqual([expect.closeTo(dx, 9), expect.closeTo(dy, 9)]);
    }
    // Not into the bench, nor into the wall behind it.
    expect(push(12, 2)).toEqual([expect.closeTo(0.2, 9), expect.closeTo(-0.1, 9)]);
    expect(push(0, 4)).toEqual([expect.closeTo(0.2, 9), expect.closeTo(-0.1, 9)]);
    const now = travels.now;
    travels.nudge(me, 0, 0);
    expect(travels.now).toBe(now);
    // Over the edge: then they are on the rails, and a bit lower.
    onFloor(0, STOP.market, 1, 20, 4.2, LINE.m1);
    travels.nudge(me, ...(wayIn(s, 0, -0.9) as [number, number]));
    expect([under({ travels } as Who), travels.onRails]).toEqual(["rails", true]);
    // On the street nobody is moved by a station, and out of the stairs neither.
    stand(0, STOP.market, 26.6, 0, LINE.m1);
    const [x, y] = [me.x, me.y];
    travels.nudge(me, 1, 1);
    expect([me.x, me.y]).toEqual([x, y]);
    expect(travels.enter(me)).toBe(true);
    const [dx, dy] = wayIn(s, 0.6, 0) as [number, number];
    travels.nudge(me, dx, dy);
    expect([me.x, me.y]).toEqual([x, y]);
  });

  test("they walk down to the platform, over the rails, and up again to the street", () => {
    const who = traveller(paper);
    const { travels, me, stationOf, stand, inside } = who;
    const s = stationOf(0, STOP.north);
    stand(0, STOP.north, 26.6, 0);
    travels.enter(me);
    const a = () => inside(s)[0];
    const b = () => inside(s)[1];
    walks(who, wayIn(s, -1, 0), () => a() < 3);
    expect(under(who)).toBe(0);
    walks(who, wayIn(s, 0, 1), () => b() > 6.4);
    walks(who, wayIn(s, 1, 0), () => a() > 20);
    expect(under(who)).toBe(1);
    expect(travels.onRails).toBe(false);
    const { at } = stationIn(travels.now);
    expect(at.z).toBeCloseTo(s.ground - 10, 6);
    walks(who, wayIn(s, 0, -1), () => b() < 2.2);
    expect([under(who), travels.onRails]).toEqual(["rails", true]);
    walks(who, wayIn(s, 0, 1), () => b() > 6.4);
    walks(who, wayIn(s, -1, 0), () => a() < 3);
    walks(who, wayIn(s, 0, -1), () => b() < 0.1);
    // The last step is out: it counts for the station, and after it they are on the street.
    let last = false;
    for (let k = 0; k < 2000 && travels.now; k++) {
      const [ax, ay] = wayIn(s, 1, 0) as [number, number];
      last = travels.step(me, { ax, ay, v: 4 }, 1 / 30, 30);
    }
    expect([last, travels.now, a() > 26.9]).toEqual([true, null, true]);
    expect(travels.step(me, { ax: 1, ay: 0, v: 4 }, 1 / 30, 30)).toBe(false);
  });

  test("as far as a step is long, and against a wall they stand still", () => {
    const { travels, me, stationOf, onFloor, inside } = traveller(paper);
    const s = stationOf(0, STOP.north);
    onFloor(0, STOP.north, 1, -20, 6);
    const [a0, b0] = inside(s);
    const [ax, ay] = wayIn(s, 1, 0) as [number, number];
    expect(travels.step(me, { ax, ay, v: 3 }, 0.1, 30)).toBe(true);
    expect(inside(s)).toEqual([expect.closeTo(a0 + 0.3, 9), expect.closeTo(b0, 9)]);
    expect([me.dx, me.dy, me.v]).toEqual([ax, ay, 3]);
    // Who stands still keeps looking that way.
    travels.step(me, { ax: 0, ay: 1, v: 0 }, 0.1, 30);
    expect([me.dx, me.dy, me.v]).toEqual([ax, ay, 0]);
    // However slowly they go.
    const [slow] = inside(s);
    travels.step(me, { ax, ay, v: 0.4 }, 0.1, 30);
    expect(inside(s)[0]).toBeCloseTo(slow + 0.04, 9);
    // Into the corner at the end of it, so far in one step that they cannot slide along a wall either.
    onFloor(0, STOP.north, 1, 54.6, 8.6);
    const at = [me.x, me.y];
    const [wx, wy] = wayIn(s, 0.7, 0.7) as [number, number];
    expect(travels.step(me, { ax: wx, ay: wy, v: 14 }, 0.1, 30)).toBe(true);
    expect([me.x, me.y, me.v, me.dx]).toEqual([...at, 0, wx]);
  });

  test("who flies through a station lands on what is there, and says how much higher that is", () => {
    const { travels, me, stationOf, onFloor, inside, stand } = traveller(paper);
    const s = stationOf(0, STOP.north);
    onFloor(0, STOP.north, 1, 20, 4.2);
    const flies = (a: number, b: number) =>
      travels.fly(me, ...(wayIn(s, a, b) as [number, number]));
    // Off the platform, on the rails, and back.
    expect(flies(0.1, -1.5)).toBeCloseTo(-0.88, 6);
    expect(under({ travels } as Who)).toBe("rails");
    expect(inside(s)).toEqual([expect.closeTo(20.1, 6), expect.closeTo(2.7, 6)]);
    expect(flies(0, 1.5)).toBeCloseTo(0.88, 6);
    expect(flies(0, 9)).toBeNull();
    expect(inside(s)[1]).toBeCloseTo(4.2, 6);
    stand(0, STOP.north, 26.6, 0);
    expect(flies(0, 0)).toBeNull();
    travels.enter(me);
    // Not out of the stairs to the street either.
    expect(flies(0.6, 0)).toBeNull();
  });

  test("the edge of an elevated station is one to jump off, where nothing else is before them", () => {
    const [ann, bob] = pair();
    const { travels, me, stationOf, onFloor, onTrack, inside } = ann;
    const s = stationOf(0, STOP.arch);
    const edge = (a: number, b: number) =>
      travels.ledge(me, ...(wayIn(s, a, b) as [number, number]));
    onFloor(0, STOP.arch, 0, -41.4, 0);
    const [x, y] = [me.x - 2 * s.dx, me.y - 2 * s.dy];
    expect(edge(-1, 0)).toBeCloseTo(s.ground + 8.4 - heightAt(city.terrain, x, y), 6);
    // Along the platform, and over the tracks beside it.
    expect([edge(1, 0), edge(0, 1)]).toEqual([null, null]);
    onTrack(0, STOP.arch, 1, 10);
    expect([edge(0, -1), edge(1, 0), edge(0, 1)]).toEqual([null, null, null]);
    // At the far side of that track there is nothing any more.
    [me.x, me.y] = onMap(s, 10, 7.4);
    expect(edge(0, -1)).toBeNull();
    expect(edge(0, 1)).toBeGreaterThan(7);
    // Right before the end, the third look is the one that finds it: two metres on.
    onFloor(0, STOP.arch, 0, -40.5, 0);
    expect(edge(-1, 0)).toBeNull();
    // On the stairs, down in the metro and in the cutting there is none, however high they still are.
    onFloor(0, STOP.arch, 0, 40.8, 0);
    walks(ann, wayIn(s, 1, 0), () => inside(s)[0] > 46);
    expect(under(ann)).toBe("way");
    expect([edge(0, 1), edge(0, -1)]).toEqual([null, null]);
    bob.onFloor(0, STOP.north, 1, -54.4, 6);
    const n = bob.stationOf(0, STOP.north);
    expect(bob.travels.ledge(bob.me, -n.dx, -n.dy)).toBeNull();
    bob.travels.now = null;
    expect(bob.travels.ledge(bob.me, 1, 0)).toBeNull();
  });

  test("for that they look at three spots ahead, and only from more than three metres high", () => {
    const { travels, me, stationOf, onFloor } = traveller(paper);
    const s = stationOf(0, STOP.arch);
    onFloor(0, STOP.arch, 0, -41.4, 0);
    const now = stationIn(travels.now);
    const looks: number[][] = [];
    const walk = {
      under: (x: number, y: number, from: unknown, reach: number) => {
        expect(from).toBe(stationIn(travels.now).at);
        looks.push([x - me.x, y - me.y, reach]);
        return null;
      },
    };
    const street = heightAt(city.terrain, me.x - 2 * 0.28, me.y + 2 * 0.96);
    const from = (up: number) => {
      travels.now = { ...now, walk: walk as never, at: { ...now.at, z: street + up } };
      return travels.ledge(me, -0.28, 0.96);
    };
    expect(from(3.1)).toBeCloseTo(3.1, 9);
    expect(looks).toEqual(
      [0.7, 1.3, 2].map((far) => [
        ...[expect.closeTo(-0.28 * far, 9), expect.closeTo(0.96 * far, 9), 3],
      ]),
    );
    expect(from(2.9)).toBeNull();
    // Not from its stairs, and under a hill the metro can lie higher than a street beside it: there is rock around it all the same.
    const [way] = s.ways;
    if (!way) throw new Error("no stairs");
    const high = { ...now, walk: walk as never, at: { ...now.at, z: street + 5 } };
    travels.now = { ...high, at: { on: { kind: "way", station: s, way }, z: street + 5 } };
    expect(travels.ledge(me, -0.28, 0.96)).toBeNull();
    const station = stationOf(0, STOP.north);
    travels.now = { ...high, at: { on: { kind: "floor", station, floor: 1 }, z: street + 5 } };
    expect(travels.ledge(me, -0.28, 0.96)).toBeNull();
  });
});

describe("the sign", () => {
  test("of a platform is about its own line, its own side and its own island", () => {
    const [ann, bob] = pair();
    for (const [n, name] of NAMES.entries()) {
      ann.onFloor(n, STOP.market, 1, 5, 6, LINE.m1);
      bob.onFloor(n, STOP.market, 2, 5, -6, LINE.m1);
      expect(ann.travels.board(ann.me, 30)?.name).toBe(`${name} Market`);
      expect([signs(ann, 30), signs(bob, 30)]).toEqual([[`M1 ${name} South`], [`M1 ${name} North`]]);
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

/** Each has a train of their own before them. With one train there they are both offered that one: see issue 645. */
const bothIn = (ann: Who, bob: Who) => (t: number) => {
  const [own, other] = [labels(ann, t)[0], labels(bob, t)[0]];
  return own !== undefined && other !== undefined && own !== other;
};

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
    expect([ride.title, ride.system, ride.line]).toEqual(["M1", "metro", transitOf(0).lines[LINE.m1]]);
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
      const all = system === "tram" ? stations.filter((s) => lines[s.line]?.system === "tram") : kerbs;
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

  test("where to stand for one tram: in the middle of the right platform, or of the right half", () => {
    const { travels, stationOf } = traveller(paper);
    const spot = (island: number, stop: number, title: string, towards: string, line?: number) => {
      const at = travels.tramSpot(island, stop, title, towards, 30);
      return at && inStation(stationOf(island, stop, line), at.x, at.y).map((n) => Math.round(n * 100) / 100 + 0);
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

/** What the tests above lean on: who travels is no more than this. */
const _shape: Traveller = { x: 0, y: 0, dx: 1, dy: 0, v: 0 };
void _shape;
