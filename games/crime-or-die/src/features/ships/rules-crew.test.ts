/**
 * The crew of a container ship, on paper: who comes on deck and where, and what each of them does when somebody is on board. See
 * `testships.ts`. Those without a gun, and how they get off a ship that burns: `rules-crew-off.test.ts`. In a real city: `crew.test.ts`, and
 * for two players `crew-together.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { hash, hashText, unit } from "../../map/num";
import { CREW, lookOf } from "../../people/folk";
import type { Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import { BREAKS } from "../../play/shipwreck";
import { sinksFor } from "../../play/sinking";
import { halfAt, POSTS, SHIP } from "../../play/vessel";
import type { Walker } from "../../traffic/walker";
import { toSide, wayTo } from "./rules-crew";
import { paperShips } from "./testships";


const DIR = -2.2;
const [X, Y] = [40, -30] as const;
const near = (all: readonly number[]) => all.map((n) => expect.closeTo(n, 6));
/** The order in which the posts are taken, and where those without a gun walk. */
const FIRST = [2, 3, 4, 5, 1, 7, 8, 9, 0, 6];
const rollOf = (from: string) => (n: number) => unit(hash(hashText(from), n, 9, 339));
/** How many have a gun on the ship with this name, and how many have none. */
const manyOn = (from: string) => {
  const roll = rollOf(from);
  return [6 + Math.floor(roll(1) * 5), 3 + Math.floor(roll(2) * 3)] as const;
};
const broken = (car: Loose) => ({ damage: 100, fuse: -2, sunk: BREAKS / sinksFor(car) + 1e-6 });

/** A ship with its crew. Everywhere on its deck that containers can stand there are some. */
function start(from = "field:s1") {
  const sea = paperShips();
  const { car, vessel } = sea.ship(X, Y, DIR);
  car.from = from;
  vessel.stacks.length = 0;
  for (const a of [-23, -8.6, 5.8, 20.2]) {
    for (const b of [-7.2, -2.5, 0, 2.5, 7.2]) vessel.stacks.push({ a, b, high: 1, dice: 0 });
  }
  /** So many looks, ten in a second. */
  const ticks = (n = 1) => {
    for (let k = 0; k < n; k++) {
      sea.waits(0.1);
      sea.crews.tick();
    }
  };
  const spots = (all: readonly Walker[]) => all.map((w) => vessel.toShip(w.x, w.y));
  const aboard = (a: number, b: number, more: Partial<Guest> = {}) =>
    sea.guest(...vessel.toMap(a, b), { h: SHIP.deck }, more);
  const puts = (o: { x: number; y: number }, a: number, b: number) => {
    const [x, y] = vessel.toMap(a, b);
    Object.assign(o, { x, y });
  };
  return { sea, car, vessel, ticks, spots, aboard, puts, crew: () => sea.crews.on(car) };
}

describe("who comes on deck", () => {
  test("six to ten with a gun and three to five without, by the name of the ship, each at a place of its own", () => {
    const seen = new Set<string>();
    for (let n = 0; n < 24; n++) {
      const from = `field:s${n}`;
      const { sea, ticks, crew, spots } = start(from);
      ticks();
      const [many, more] = manyOn(from);
      const { armed, plain } = crew();
      expect([armed.length, plain.length], from).toEqual([many, more]);
      seen.add(`${many}`).add(`-${more}`);
      const posts = FIRST.slice(0, many).map((k) => POSTS[k] as (typeof POSTS)[number]);
      expect(spots(armed)).toEqual(posts.map(([a, b]) => near([a, b])));
      const roll = rollOf(from);
      for (const [k, w] of armed.entries()) {
        expect(w.look).toEqual(lookOf(CREW.deckguard, Math.floor(roll(k + 10) * 1e6)));
        expect(w).toMatchObject({ low: SHIP.deck, duty: true, hired: true, state: "work" });
      }
      for (const [k, w] of plain.entries()) {
        expect(w.look).toEqual(lookOf(CREW.sailor, Math.floor(roll(many + k + 10) * 1e6)));
      }
      const joins = sea.told.filter(([what]) => what === "joins");
      expect(joins).toEqual([
        ...Array(many).fill(["joins", "deckguard", 6000]),
        ...Array(more).fill(["joins", "sailor", 6000]),
      ]);
      // Once.
      ticks(3);
      expect(sea.walkers).toHaveLength(many + more);
    }
    expect([...seen].sort()).toEqual(["-3", "-4", "-5", "10", "6", "7", "8", "9"]);
  });

  test("they look the way of their post, as the ship lies", () => {
    const { sea, vessel, ticks, crew } = start();
    const ways: number[] = [];
    ticks();
    for (const [k, w] of crew().armed.entries()) {
      const [, , way] = POSTS[FIRST[k] ?? 0] as (typeof POSTS)[number];
      // From there they look to both sides: see `Guard.looks`.
      const off = Math.sin(sea.town.now * 0.55 + w.x) * 0.8;
      expect([w.dx, w.dy]).toEqual(
        near([Math.cos(vessel.car.dir + way + off), Math.sin(vessel.car.dir + way + off)]),
      );
      ways.push(way);
    }
    expect(new Set(ways).size).toBeGreaterThan(2);
  });

  test("whoever is dead does not come back, and the others have their own places", () => {
    const { sea, ticks, crew, spots } = start();
    const [many, more] = manyOn("field:s1");
    sea.taken.add("crew:field:s1:1").add(`crew:field:s1:${many}`);
    sea.taken.add("crew:field:s2:0");
    ticks();
    const { armed, plain } = crew();
    expect([armed.length, plain.length]).toEqual([many - 1, more - 1]);
    const [first] = spots(armed);
    expect(first).toEqual(near([POSTS[2][0], POSTS[2][1]]));
    expect(spots(armed)[1]).toEqual(near([POSTS[4][0], POSTS[4][1]]));
  });

  test("nobody on another boat, on a ship that burns, or on that of a job, also not when the job is over", () => {
    const sea = paperShips();
    sea.boat("tax-haven", 400, 0);
    const burns = sea.ship(0, 0).car;
    Object.assign(burns, { damage: 90, fuse: 25 });
    const job = sea.ship(0, 300).car;
    sea.kept.add(job);
    sea.crews.tick();
    expect(sea.walkers).toEqual([]);
    sea.kept.clear();
    sea.crews.tick();
    expect(sea.walkers).toEqual([]);
    expect(sea.crews.on(job)).toEqual({ armed: [], plain: [] });
    Object.assign(burns, { damage: 0, fuse: Number.POSITIVE_INFINITY });
    sea.crews.tick();
    expect(sea.walkers.length).toBeGreaterThan(8);
  });

  test("where there is no street at all nobody can come", () => {
    const { sea, ticks, crew } = start();
    sea.flow.people.join = () => null;
    ticks();
    expect(crew()).toEqual({ armed: [], plain: [] });
  });
});

describe("who is gone", () => {
  test("is known by name from then on, and whoever lies there stays until the ship goes", () => {
    const { sea, car, ticks, crew } = start();
    ticks();
    const { armed } = crew();
    const [shot, washed] = [armed[0], armed[2]] as [Walker, Walker];
    Object.assign(shot, { hurt: true, state: "lie" });
    sea.walkers.splice(sea.walkers.indexOf(washed), 1);
    sea.told.length = 0;
    ticks();
    expect(sea.told).toEqual([
      ["take", "crew:field:s1:0", shot.x, shot.y],
      ["take", "crew:field:s1:2", washed.x, washed.y],
    ]);
    expect(crew().armed).toHaveLength(armed.length - 2);
    expect(sea.walkers).toContain(shot);
    const left = sea.walkers.filter((w) => w !== shot).map((w) => w.id);
    sea.told.length = 0;
    sea.town.remove(car);
    sea.ships.begin();
    ticks();
    expect(sea.told.filter(([what]) => what === "leaves")).toEqual(
      [...left, shot.id].map((id) => ["leaves", id]),
    );
    expect(crew()).toEqual({ armed: [], plain: [] });
    // Once. And when that ship is there again, so is who is left of its crew.
    sea.told.length = 0;
    ticks();
    expect(sea.told).toEqual([]);
    sea.loose.push(car);
    sea.ships.begin();
    ticks();
    expect(crew().armed).toHaveLength(armed.length - 2);
  });

  test("somebody who is hurt does not count, before anybody looked", () => {
    const { ticks, crew } = start();
    ticks();
    const [first, ...others] = crew().armed as [Walker, ...Walker[]];
    first.hurt = true;
    expect(crew().armed).toEqual(others);
  });

  test("all of them when it broke, or when a job took the ship, but not when that one burns", () => {
    for (const [what, left] of [
      ["broke", false],
      ["job", false],
      ["burns", true],
    ] as const) {
      const { sea, car, ticks } = start();
      ticks();
      const many = sea.walkers.length;
      if (what === "broke") Object.assign(car, broken(car));
      else sea.kept.add(car);
      if (what === "burns") Object.assign(car, { damage: 90, fuse: 25 });
      ticks();
      expect(sea.walkers.length, what).toBe(left ? many : 0);
    }
  });

  test("on a ship that was lost there is a new crew, and only there", () => {
    const { sea } = start();
    for (const key of ["crew:field:s1:0", "crew:field:s1:7", "crew:field:s10:0", "tree:1"]) {
      sea.taken.add(key);
    }
    sea.crews.renews("field:s1", { x: 3, y: 4 });
    expect(sea.told).toEqual([
      ["gone", "back:crew:field:s1:0", 3, 4],
      ["gone", "back:crew:field:s1:7", 3, 4],
    ]);
    expect([...sea.taken]).toEqual(["crew:field:s10:0", "tree:1"]);
  });
});

describe("the way over the deck", () => {
  test("to the side: first out from between the containers", () => {
    const edge = (a: number) => Math.min(9.5, halfAt(a) - 1);
    for (const [from, to] of [
      [
        [-23, 5],
        [-15.8, 5],
      ],
      [
        [-15, 5],
        [-15.8, 5],
      ],
      [
        [-15.2, 5],
        [-15.2, 9.5],
      ],
      [
        [-23, 8.5],
        [-15.8, 8.5],
      ],
      [
        [-23, 8.7],
        [-23, 9.5],
      ],
      [
        [-23, -8.7],
        [-23, -9.5],
      ],
      [
        [-29.9, -2],
        [-31, -2],
      ],
      [
        [-30.1, -2],
        [-30.1, -9.5],
      ],
      [
        [28.4, 0],
        [29.5, 0],
      ],
      [
        [28.6, 0],
        [28.6, 9.5],
      ],
      [
        [-15.8, -0.1],
        [-15.8, -9.5],
      ],
      [
        [50, 1],
        [50, edge(50)],
      ],
    ] as const) {
      expect(toSide(from[0], from[1]), `${from}`).toEqual(near(to));
    }
    expect(edge(50)).toBeLessThan(8);
  });

  test("to somebody: straight when nothing is in the way, else along the railing and through the closest gap", () => {
    const { vessel } = start();
    const way = (a: number, b: number, to: readonly [number, number]) =>
      wayTo(vessel, { a, b }, { a: to[0], b: to[1] });
    expect(way(-20, 9.5, [20, 9.4])).toEqual([20, 9.4]);
    // Right beside a corner there is no room for somebody.
    expect(way(-20, 8.9, [20, 8.9])).toEqual([20, 8.9]);
    expect(way(-20, 8.8, [20, 8.8])).not.toEqual([20, 8.8]);
    const to = [20.2, -4.9] as const;
    expect(way(-23, 4.9, to)).toEqual([-15.8, 4.9]);
    expect(way(-15.8, 4.9, to)).toEqual([-15.8, 9.5]);
    expect(way(-15.8, 8.65, to)).toEqual([-15.8, 9.5]);
    expect(way(-15.8, 8.75, to)).toEqual([13, 9.5]);
    expect(way(-15.8, -8.75, [20.2, 4.9])).toEqual([13, -9.5]);
    expect(way(12.35, 9.4, to)).toEqual([13, -4.9]);
    expect(way(12.25, 9.4, to)).toEqual([13, 9.5]);
    expect(way(13.65, 9.4, [20.2, -10.5])).toEqual([13, -9.5]);
    expect(way(13.65, -9.4, [20.2, 10.5])).toEqual([13, 9.5]);
    // Behind the tower, and to the bow.
    expect(way(-31, 9.4, [-50, 0])).toEqual([-50, 9.5]);
    expect(way(-15.8, 9.4, [50, 0])[0]).toBe(44);
  });
});

describe("when somebody is on board", () => {
  test("until then everybody stays calm: those with a gun at their post, also when the ship sails on", () => {
    const { sea, car, ticks, crew, spots, vessel } = start();
    sea.guest(...vessel.toMap(0, SHIP.wide / 2 + 2), {});
    ticks();
    const before = spots(crew().armed);
    Object.assign(car, { x: X + 3, y: Y + 1, dir: DIR + 0.02 });
    ticks(60);
    for (const [k, [a, b]] of spots(crew().armed).entries()) {
      const [a0, b0] = before[k] as [number, number];
      expect(Math.hypot(a - a0, b - b0), `${k}`).toBeLessThan(0.41);
    }
    expect(crew().armed.every((w) => w.state === "work")).toBe(true);
    expect(sea.told.filter(([what]) => what === "shoots")).toEqual([]);
  });

  test("also in a town that only just began", () => {
    const sea = paperShips();
    sea.town.now = 0;
    const { vessel } = sea.ship(X, Y, DIR);
    sea.waits(0.1);
    sea.crews.tick();
    const all = sea.crews.on(vessel.car as Loose).plain.map((w) => w.v);
    // They walk, and do not run.
    expect(all).toEqual(near(all.map(() => 1.2)));
  });

  test("whoever does not come after them goes back to their own post, also when they cannot see anybody", () => {
    const { ticks, aboard, crew, puts, spots } = start();
    ticks();
    const [w] = crew().armed as [Walker];
    puts(w, -15.8, 9.5);
    aboard(-51, 0);
    ticks(40);
    const [a, b] = POSTS[2];
    const [[x, y]] = spots([w]) as [[number, number]];
    expect(Math.hypot(x - a, y - b)).toBeLessThan(0.31);
  });

  test("every second one with a gun comes closer, and the others shoot from where they are", () => {
    const { sea, ticks, crew, spots, aboard, vessel } = start();
    ticks();
    const was = spots(crew().armed);
    // At the stern nobody has them in sight.
    const who = aboard(-51, 0);
    ticks();
    const is = spots(crew().armed);
    for (const [k, [a = 0, b = 0]] of was.entries()) {
      const now = is[k] as [number, number];
      if (k % 2 === 0) {
        expect(now, `${k}`).toEqual(near([a, b]));
        continue;
      }
      const [ga, gb] = wayTo(vessel, { a, b }, { a: -51, b: 0 });
      const far = Math.hypot(ga - a, gb - b);
      expect(now, `${k}`).toEqual(near([a + ((ga - a) / far) * 0.29, b + ((gb - b) / far) * 0.29]));
      const w = crew().armed[k] as Walker;
      expect([w.v, w.steps]).toEqual(near([2.9, 0.29]));
      const [gx, gy] = vessel.toMap(ga, gb);
      const [wx, wy] = vessel.toMap(a, b);
      expect([w.dx, w.dy]).toEqual(near([(gx - wx) / far, (gy - wy) / far]));
    }
    // After a while they are there, and shoot.
    ticks(400);
    const shots = sea.told.filter(([what]) => what === "shoots");
    expect(shots.length).toBeGreaterThan(5);
    expect(shots.every(([, , , at]) => at === who)).toBe(true);
  });

  /** One with a gun who comes after them, and nobody else. They stand on the path along the railing. */
  const alone = () => {
    const own = start();
    const { sea, ticks, crew, puts } = own;
    ticks();
    const [, w] = crew().armed as [Walker, Walker];
    for (const o of [...sea.walkers]) if (o !== w) sea.walkers.splice(sea.walkers.indexOf(o), 1);
    puts(w, -10, 9.5);
    const at = () => own.spots([w])[0] as [number, number];
    return { ...own, w, at };
  };

  test("they stop nine metres away, as soon as they see them", () => {
    const moves = (a: number, b: number, more: Partial<Guest> = {}) => {
      const { ticks, aboard, at } = alone();
      aboard(a, b, more);
      ticks();
      return Math.hypot(at()[0] + 10, at()[1] - 9.5) > 0.01;
    };
    expect([moves(-1.1, 9.5), moves(-0.9, 9.5)]).toEqual([false, true]);
    expect(moves(-18.9, 9.5)).toBe(false);
    // Close by, behind a container.
    expect(moves(-8.6, 4.9)).toBe(true);
    // Nobody goes after who is down.
    expect(moves(20, 9.5, { helpless: true })).toBe(false);
  });

  test("and from there they shoot, but not while they are dazed", () => {
    const shots = (a: number, more: Partial<Walker> = {}) => {
      const { sea, ticks, aboard, w } = alone();
      aboard(a, 9.5);
      for (let k = 0; k < 20; k++) {
        Object.assign(w, more);
        ticks();
      }
      return sea.told.filter(([what]) => what === "shoots").length;
    };
    expect(shots(-1.1)).toBeGreaterThan(0);
    // Close enough to shoot, and not yet as close as they want to be.
    expect(shots(1, { dazed: true, state: "work" })).toBe(0);
  });

  test("they go for the closest of two, and stay where that ends", () => {
    const { sea, ticks, aboard, at, w } = alone();
    aboard(30, 9.5);
    const close = aboard(-30, 9.5);
    ticks();
    expect(at()).toEqual(near([-10.29, 9.5]));
    expect([w.dx, w.dy]).toEqual(near([-Math.cos(DIR), -Math.sin(DIR)]));
    sea.guests.splice(sea.guests.indexOf(close), 1);
    sea.guests.length = 0;
    // They are gone, but it is not over: they wait there.
    const before = at();
    ticks(140);
    expect(at()).toEqual(near(before));
    // After 15 seconds everybody is calm again, and goes back to their own place.
    ticks(20);
    expect(at()).not.toEqual(near(before));
    ticks(150);
    const [a, b] = POSTS[3];
    expect(Math.hypot(at()[0] - a, at()[1] - b)).toBeLessThan(0.5);
    expect(w.state).toBe("work");
  });

  test("who was hit does nothing for a moment", () => {
    for (const so of [{ dazed: true }, { state: "fly" }, { state: "lie" }] as const) {
      const { ticks, aboard, at, w } = alone();
      aboard(30, 9.5);
      Object.assign(w, so);
      ticks(3);
      expect(at(), JSON.stringify(so)).toEqual(near([-10, 9.5]));
      Object.assign(w, { dazed: false, state: "stand" });
      ticks();
      expect(at()).not.toEqual(near([-10, 9.5]));
      expect(w.state).toBe("work");
    }
  });

  test("whoever has the wheel is on board too, and whoever sits in a boat beside it is not", () => {
    const { sea, car, ticks, at, vessel, puts, w } = alone();
    // At their own post, where they stay as long as they are calm.
    const [a, b] = POSTS[3];
    puts(w, a, b);
    const boat = sea.boat("splashback", 0, 0);
    const who = sea.guest(...vessel.toMap(0, 0), { h: SHIP.deck, car: boat });
    ticks(3);
    expect(at()).toEqual(near([a, b]));
    Object.assign(who.hero, { car, h: 0 });
    ticks();
    expect(at()).not.toEqual(near([a, b]));
  });
});
