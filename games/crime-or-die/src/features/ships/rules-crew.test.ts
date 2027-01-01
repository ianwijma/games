/**
 * The crew of a container ship, on paper: who comes on deck and where, what each of them does when somebody is on board, and how they get off
 * a ship that burns. See `testships.ts`. In a real city: `crew.test.ts`, and for two players `crew-together.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { hash, hashText, unit } from "../../map/num";
import { CREW, lookOf } from "../../people/folk";
import type { Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import { BREAKS } from "../../play/shipwreck";
import { sinksFor } from "../../play/sinking";
import { halfAt, POSTS, SHIP, type Vessel } from "../../play/vessel";
import type { Walker } from "../../traffic/walker";
import { toSide, wayTo } from "./rules-crew";
import { paperShips } from "./testships";

const DIR = -2.2;
const [X, Y] = [40, -30] as const;
const near = (all: readonly number[]) => all.map((n) => expect.closeTo(n, 6));
/** The order in which the posts are taken, and where those without a gun walk. */
const FIRST = [2, 3, 4, 5, 1, 7, 8, 9, 0, 6];
const ROUNDS = [
  [-18, 9.6],
  [4, -9.6],
  [22, 9.6],
  [-24, -9.6],
  [16, -9.6],
] as const;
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

describe("those without a gun", () => {
  /** The first of them, and nobody else. */
  const alone = () => {
    const own = start();
    const { sea, ticks, crew } = own;
    ticks();
    const [w] = crew().plain as [Walker];
    for (const o of [...sea.walkers]) if (o !== w) sea.walkers.splice(sea.walkers.indexOf(o), 1);
    return { ...own, w, at: () => own.spots([w])[0] as [number, number] };
  };

  test("walk seven metres up and down along the railing, and stand still for a moment at each end", () => {
    const { ticks, at, w } = alone();
    const [a, b] = ROUNDS[0];
    expect(at()).toEqual(near([a + 0.12, b]));
    expect([w.v, w.state]).toEqual([expect.closeTo(1.2, 6), "work"]);
    const turns: [number, number][] = [];
    let [stood, last] = [0, at()[0]];
    for (let k = 0; k < 900; k++) {
      ticks();
      const now = at()[0];
      expect(at()[1]).toBeCloseTo(b, 6);
      if (Math.abs(now - last) < 1e-9) {
        stood++;
        expect(w.v).toBe(0);
      } else if (stood > 0) {
        turns.push([Math.round((last - a) * 2) / 2, stood]);
        stood = 0;
      }
      last = now;
    }
    expect(w.v === 0 || Math.abs(w.v - 1.2) < 1e-6).toBe(true);
    expect(turns.length).toBeGreaterThan(4);
    for (const [k, [far, looks]] of turns.entries()) {
      expect(far, `${k}`).toBe(k % 2 === 0 ? 7 : -7);
      expect(looks).toBeGreaterThan(19);
      expect(looks).toBeLessThan(84);
    }
    // By the dice, so not always as long. The first time it is the first roll of this town.
    expect(new Set(turns.map(([, looks]) => looks)).size).toBeGreaterThan(2);
    const first = (2 + 6 * unit(hash(0, 31, 7, 339))) * 10;
    expect(Math.abs((turns[0]?.[1] ?? 0) - first)).toBeLessThan(2);
  });

  test("with two on board it is the closest one that they run from, and the middle of the ship is the bow side", () => {
    const goes = (from: readonly [number, number], ...guests: number[]) => {
      const { ticks, at, w, aboard, puts } = alone();
      puts(w, ...from);
      for (const a of guests) aboard(a, 9.5);
      ticks(300);
      return at().map(Math.round);
    };
    // Until halfway between those two: there the other one is closer.
    expect(goes([22, 9.5], -20, 30)[0]).toBe(5);
    expect(goes([-12, 9.5], 30, -20)[0]).toBe(5);
    expect(goes([22, 9.5], 0.5)).toEqual([-50, 9]);
    expect(goes([22, 9.5], -0.5)).toEqual([44, 7]);
    // From nearly the middle of the deck to the right.
    expect(goes([32, 0.5], -20)).toEqual([44, 7]);
    expect(goes([32, -0.5], -20)).toEqual([44, -7]);
  });

  test("run to the end of the ship that is furthest from somebody, and come back when it is over", () => {
    for (const [at_, side, end] of [
      [-30, 1, [44, 6.8]],
      [-30, -1, [44, -6.8]],
      [30, 1, [-50, 8.6]],
      [30, -1, [-50, -8.6]],
    ] as const) {
      const { sea, ticks, at, w, aboard, puts } = alone();
      puts(w, 4, side * 9.5);
      aboard(at_, 9.5);
      // Of two it is the closest one along the ship that counts.
      aboard(at_ * 1.5, 0);
      ticks();
      expect(w.v).toBeCloseTo(4, 6);
      ticks(220);
      expect(at().map((n) => Math.round(n * 2) / 2)).toEqual(end.map((n) => Math.round(n * 2) / 2));
      expect(w.v).toBe(0);
      sea.guests.length = 0;
      ticks(140);
      expect(Math.abs(at()[0])).toBeGreaterThan(40);
      ticks(700);
      expect(Math.abs(at()[0] - ROUNDS[0][0])).toBeLessThan(7.3);
    }
  });

  test("and when nobody is there any more, but it is not over, to the end that is closest", () => {
    for (const [a, end] of [
      [0.5, 44],
      [-0.5, -50],
    ] as const) {
      const { sea, ticks, at, w, aboard, puts } = alone();
      aboard(0, 9.5);
      ticks();
      sea.guests.length = 0;
      puts(w, a, 9.5);
      ticks(140);
      expect(Math.round(at()[0])).toBe(end);
    }
  });

  test("not while they lie there", () => {
    const { ticks, at, w } = alone();
    const before = at();
    w.state = "lie";
    ticks(5);
    expect([at(), w.state]).toEqual([near(before), "lie"]);
  });
});

describe("off a ship that burns", () => {
  /** One of them at a spot of the deck, while it burns. */
  const burns = (a: number, b: number) => {
    const own = start();
    const { sea, car, ticks, crew, puts } = own;
    ticks();
    const [w] = crew().armed as [Walker];
    for (const o of [...sea.walkers]) if (o !== w) sea.walkers.splice(sea.walkers.indexOf(o), 1);
    ticks();
    puts(w, a, b);
    Object.assign(car, { damage: 90, fuse: 25, vx: 2, vy: -1 });
    sea.told.length = 0;
    return { ...own, w, at: () => own.spots([w])[0] as [number, number] };
  };
  /** Until they jump. Gives back after how many looks. */
  const jumps = ({ ticks, w }: { ticks: (n?: number) => void; w: Walker }) => {
    for (let k = 1; k < 200; k++) {
      ticks();
      if (w.state === "flee") return k;
    }
    return 0;
  };

  test("each after a moment of their own, over the closest side, as fast as they run", () => {
    for (const side of [1, -1]) {
      const own = burns(-23, side * 9.6);
      const { car, w, crew } = own;
      w.v = 3;
      own.ticks();
      expect([w.v, w.state]).toEqual([0, "work"]);
      const waits = jumps(own);
      expect(waits).toBeGreaterThan(4);
      expect(waits).toBeLessThan(91);
      const [dx, dy] = [-Math.sin(DIR) * side, Math.cos(DIR) * side];
      expect(w).toMatchObject({ round: false, left: 9, z: 0.01, vz: 2.8 });
      expect([w.dx, w.dy, w.vx, w.vy]).toEqual(
        near([dx, dy, dx * 4.2 + car.vx * 0.4, dy * 4.2 + car.vy * 0.4]),
      );
      expect(crew().armed).toEqual([]);
    }
  });

  test("the first after more than half a second, the last before nine", () => {
    const { sea, car, ticks, crew } = start();
    ticks();
    const all = [...crew().armed, ...crew().plain];
    Object.assign(car, { damage: 90, fuse: 25 });
    sea.told.length = 0;
    const began: number[] = [];
    const going = new Set<Walker>();
    for (let k = 1; k < 95; k++) {
      ticks();
      for (const w of all) {
        if (going.has(w) || (w.v === 0 && w.state !== "flee")) continue;
        going.add(w);
        began.push(k / 10);
      }
    }
    expect(going.size).toBe(all.length);
    expect(Math.min(...began)).toBeGreaterThan(0.5);
    expect(Math.max(...began)).toBeGreaterThan(5);
    expect(Math.max(...began)).toBeLessThan(9.3);
    // Exactly then: by the dice, one after the other, after those that they threw before.
    const rolls = Array.from({ length: 400 }, (_, n) => unit(hash(n, 31, 7, 339)));
    const moments = rolls.map((r) => 0.6 + r * 8.4);
    for (const t of began) {
      expect(moments.some((m) => t - m > 0 && t - m < 0.2)).toBe(true);
    }
  });

  test("from the gap between two rows they run to the railing first, and from between the containers they do not", () => {
    for (const side of [1, -1]) {
      const own = burns(-15.8, side * 4.9);
      const { ticks, at, w } = own;
      for (let k = 0; k < 95 && w.v === 0; k++) ticks();
      expect(w.v).toBeCloseTo(4, 6);
      expect(at()).toEqual(near([-15.8, side * 5.3]));
      // Ten steps of 40 centimetres, and then over it.
      expect(jumps(own)).toBe(11);
      expect(at()).toEqual(near([-15.8, side * 9.3]));
    }
    // As the game is today: from there they go right through the containers. An old mistake, and not one to repair in a move: issue #599.
    for (const b of [0.5, -0.5]) {
      const between = burns(-20, b);
      expect(jumps(between)).toBeGreaterThan(0);
      expect(between.at()).toEqual(near([-20, b]));
      const side = Math.sign(b);
      expect([between.w.dx, between.w.dy]).toEqual(
        near([-Math.sin(DIR) * side, Math.cos(DIR) * side]),
      );
    }
  });

  test("whoever lies there does not jump", () => {
    const own = burns(-23, 9.6);
    own.w.dazed = true;
    expect(jumps(own)).toBe(0);
    own.w.dazed = false;
    expect(jumps(own)).toBe(1);
  });

  test("they fall, and then swim away", () => {
    const own = burns(-23, 9.6);
    const { sea, ticks, w } = own;
    jumps(own);
    w.low = 0.61;
    ticks();
    expect([w.z, w.vz]).toEqual(near([0.01 + 0.28, 2.8 - 0.98]));
    // Never below the floor.
    Object.assign(w, { z: 0.1, vz: -4 });
    ticks();
    expect(w.z).toBe(0);
    expect(sea.told.filter(([what]) => what !== "take")).toEqual([]);
    w.low = 0.6;
    ticks();
    expect(sea.told).toEqual([
      ["flash", "plunge", w.x, w.y, 2 + w.look.dice],
      ["leaves", w.id],
    ]);
    ticks();
    expect(sea.told).toHaveLength(2);
  });

  test("whoever is hit on their way down flies by themselves", () => {
    const own = burns(-23, 9.6);
    jumps(own);
    Object.assign(own.w, { low: 3, state: "fly", z: 1, vz: 5 });
    own.ticks();
    expect([own.w.z, own.w.vz]).toEqual([1, 5]);
  });

  test("onto a quay they get up, and are somebody like all others", () => {
    const own = burns(-23, 9.6);
    jumps(own);
    own.sea.land.push({ x: own.w.x, y: own.w.y, r: 2 });
    own.w.low = 0;
    own.ticks();
    expect(own.w).toMatchObject({ duty: false, hired: false });
    expect([own.sea.walkers, own.sea.told]).toEqual([[own.w], []]);
    own.ticks(3);
    expect(own.sea.told).toEqual([]);
  });

  test("whoever jumped goes on falling when the ship is gone, and is nobody of a crew when they are gone", () => {
    const own = burns(-23, 9.6);
    const { sea, car, ticks, w } = own;
    jumps(own);
    w.low = 3;
    sea.town.remove(car);
    sea.told.length = 0;
    ticks();
    expect([sea.walkers, sea.told]).toEqual([[w], []]);
    w.low = 0;
    ticks();
    expect(sea.told.map(([what]) => what)).toEqual(["flash", "leaves"]);
    const other = burns(-23, 9.6);
    jumps(other);
    other.w.low = 0;
    other.sea.walkers.length = 0;
    other.ticks();
    expect(other.sea.told).toEqual([]);
  });

  test("the guards of a job jump too, each of them once, and not off a ship that nobody knows", () => {
    const sea = paperShips();
    const { car, vessel } = sea.ship(X, Y, DIR);
    sea.kept.add(car);
    sea.waits(0.1);
    sea.crews.tick();
    const [x, y] = vessel.toMap(-23, 9.6);
    const w = sea.walker(x, y, { low: SHIP.deck });
    Object.assign(car, { damage: 90, fuse: 25 });
    sea.crews.abandons({ car: sea.boat("debtor", 0, 0) } as unknown as Vessel, [w]);
    for (const _ of [1, 2]) sea.crews.abandons(vessel, [w]);
    expect(sea.crews.on(car)).toEqual({ armed: [], plain: [w] });
    for (let k = 0; k < 95; k++) {
      sea.waits(0.1);
      sea.crews.tick();
    }
    expect(w.state).toBe("flee");
    w.low = 0;
    sea.crews.tick();
    expect(sea.told.filter(([what]) => what === "leaves")).toEqual([["leaves", w.id]]);
    // They have no name in the crew, so nobody takes note when they are gone.
    const other = sea.walker(x, y, { low: SHIP.deck, hurt: true });
    sea.crews.abandons(vessel, [other]);
    sea.told.length = 0;
    sea.crews.tick();
    expect(sea.told).toEqual([]);
  });
});
