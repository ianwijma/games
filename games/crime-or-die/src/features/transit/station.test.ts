/** From the street into a station, and on their feet in there: for two who travel over lines on paper, see `testtransit.ts`. */
import { describe, expect, test } from "vitest";
import { onMap } from "../../map/stations";
import { heightAt } from "../../map/terrain";
import type { City } from "../../map/types";
import { hallId } from "../../shops/company";
import { LINE, paperLines, STOP, stacked, traveller, tripsOn, type Who } from "./testtransit";

/** The same two stations, and the upper one was built first. So whoever stops at the first one they meet stops at the other one. */
const stackedLast = (city: City) => {
  stacked(city);
  for (const { transit } of city.islands) transit.stations.reverse();
};

const { paper, city, pair, streetAt, stationIn, under, walks, wayIn } = tripsOn(paperLines());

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

  test("where one station stands right above another, each has its own stairs and its own railing", () => {
    for (const change of [stacked, stackedLast]) {
      const [ann, bob] = tripsOn(paperLines(change)).pair();
      for (const [n, who] of [ann, bob].entries()) {
        const at = (a: number) => {
          who.stand(n, STOP.north, a, 0);
          const goesIn = who.travels.enter(who.me);
          return goesIn ? stationIn(who.travels.now).stop : null;
        };
        const isBlocked = (a: number) => {
          who.stand(n, STOP.north, a, 0);
          return who.travels.blocks(who.me.x, who.me.y);
        };
        expect([at(26.6), at(57.5), at(35)]).toEqual([STOP.north, STOP.lane, null]);
        expect([24, 56, 35].map(isBlocked)).toEqual([true, true, false]);
        who.stand(n, STOP.north, 0, 0);
        const halls = who.travels.hallsNear(who.me.x, who.me.y, 5).map((h) => h.id);
        expect(halls.sort()).toEqual([hallId(n, STOP.north), hallId(n, STOP.lane)].sort());
      }
    }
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
