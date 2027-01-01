/**
 * What the traffic and the people on the street have to stay away from: every loose car, trailer and player, as circles. The town is made
 * up, with the real circles. Which deck or highway carries something is an answer of the test.
 */
import { beforeEach, expect, test } from "vitest";
import { Body } from "../../traffic/body";
import type { Flow } from "../../traffic/flow";
import { Town } from "../town";

type Obstacle = Flow["others"][number];
/** Whether the traffic drives up there: on a highway, and on the deck of a ferry. */
interface Carries {
  highway: (x: number, y: number, h: number) => boolean;
  ferry: (o: { x: number; y: number; h: number }) => boolean;
}
function start() {
  const carries: Carries = { highway: () => false, ferry: () => false };
  const flow = {
    others: [] as Obstacle[],
    highways: { carries: (...at: [number, number, number]) => carries.highway(...at) },
  };
  const own = {
    ...{ flow, loose: [] as object[], trailers: [] as object[], guests: [] as object[] },
    systems: {
      ships: {
        ferryUnder: (o: { x: number; y: number; h: number }) => (carries.ferry(o) ? {} : null),
      },
    },
    shadows: new WeakMap(),
  };
  const town = Object.assign(Object.create(Town.prototype) as Town, own as unknown as Town);
  const tells = () => {
    (town as unknown as { tell(): void }).tell();
    return flow.others;
  };
  return { own, carries, tells };
}
let on: ReturnType<typeof start>;
beforeEach(() => {
  on = start();
});
const car = (more: object = {}) => ({
  ...{ x: 100, y: 50, h: 0, dir: 0, vx: 0, vy: 0, long: 4, wide: 2, trailer: null, ...more },
});
const guest = (hero: object = {}, more: object = {}) => ({
  away: false,
  hero: {
    ...{ x: 1, y: 2, h: 0, z: 0, v: 3, dx: 0.6, dy: 0.8, car: null, rides: null, ...hero },
  },
  ...more,
});
/** Where the circles are, as [x, y, r, h]. */
const spots = (all: readonly Obstacle[]) =>
  all.map(({ x, y, r, h }) => [x, y, r, h].map((v) => Number((v ?? Number.NaN).toFixed(3))));
const who = (o: Obstacle | undefined) => o?.who as Body;

test("a car is a row of circles from its back to its front, closer together than 1.8 metres", () => {
  const { own, tells } = on;
  own.loose.push(car());
  // 2 metres between the first and the last one, so there is one in the middle.
  expect(spots(tells())).toEqual([
    [99, 50, 1, 0],
    [100, 50, 1, 0],
    [101, 50, 1, 0],
  ]);
  // Turned, and with its nose down the other way.
  own.loose[0] = car({ dir: -Math.PI / 2, long: 3.8 });
  expect(spots(tells())).toEqual([
    [100, 50.9, 1, 0],
    [100, 49.1, 1, 0],
  ]);
  // A narrow one has small circles, and more of them.
  own.loose[0] = car({ long: 5, wide: 0.5 });
  expect(spots(tells())).toEqual([-2.25, -0.75, 0.75, 2.25].map((a) => [100 + a, 50, 0.25, 0]));
  // As wide as it is long: still two, on one spot.
  own.loose[0] = car({ long: 2 });
  expect(spots(tells())).toEqual([
    [100, 50, 1, 0],
    [100, 50, 1, 0],
  ]);
});

test("who it is: how fast it goes and which way, or the way it looks when it stands", () => {
  const { own, tells } = on;
  const [fast, slow] = [
    car({ vx: -6, vy: 8, long: 2 }),
    car({ vx: 0, vy: 1, dir: Math.PI, long: 2, wide: 1.5 }),
  ];
  own.loose.push(fast, slow);
  const all = tells();
  const [a, b] = [who(all[0]), who(all[2])];
  expect([a.v, a.dx, a.dy, a.loose === fast, a.horns]).toEqual([10, -0.6, 0.8, true, false]);
  expect([b.v, b.dx, b.loose === slow]).toEqual([1, -1, true]);
  expect(b.dy).toBeCloseTo(0, 9);
  // All circles of one car are of the same one, as big as it is, and nobody of the traffic.
  expect(who(all[1])).toBe(a);
  expect([a.id, a.kind, a.long, a.wide, b.wide, a.dice]).toEqual([-2e9, "car", 2, 2, 1.5, 0]);
  // Just faster than one metre per second it is the way it goes that counts.
  Object.assign(slow, { vy: 1.01 });
  expect([who(tells()[2]).dx, who(tells()[2]).dy]).toEqual([0, 1]);
});

test("the car of a player is the same one every step, and another one for each player", () => {
  const { own, tells } = on;
  const [first, second] = [car({ long: 2 }), car({ x: 200, long: 2 })];
  const [ann, bo] = [
    guest({ car: first }, { horn: true }),
    guest({ car: second }, { horn: false }),
  ];
  own.guests.push(ann, bo);
  own.loose.push(first, second);
  const once = tells();
  const [a, b] = [who(once[0]), who(once[2])];
  expect([a.horns, b.horns, a.loose === first, b.loose === second]).toEqual([
    ...[true, false, true, true],
  ]);
  expect(a).not.toBe(b);
  expect([a.id, a.kind, a.long, a.wide, a.dice]).toEqual([-1e9, "car", 4.5, 1.9, 0]);
  Object.assign(ann, { horn: false });
  const again = tells();
  expect([who(again[0]) === a, who(again[2]) === b, a.horns]).toEqual([true, true, false]);
  // Out of it, that car is nobody's, and a new one each time.
  ann.hero.car = null;
  const left = who(tells()[0]);
  expect([left.id, left === a, left === who(tells()[0])]).toEqual([-2e9, false, false]);
  // They change cars: it goes along with who drives, and not with the car.
  Object.assign(ann.hero, { car: second });
  Object.assign(bo.hero, { car: first });
  const changed = tells();
  expect([who(changed[0]) === b, who(changed[2]) === a]).toEqual([true, true]);
  expect([a.loose === second, b.loose === first]).toEqual([true, true]);
});

test("what hangs behind it is a part of it, as high as it is, and a trailer alone is for itself", () => {
  const { own, tells, carries } = on;
  carries.highway = () => true;
  const trailer = { x: 90, y: 50, dir: 0, long: 2, wide: 2 };
  own.loose.push(car({ h: 7, long: 2, trailer }));
  own.trailers.push({ x: 300, y: 1, dir: 0, long: 2, wide: 2.4, h: 9 });
  const all = tells();
  expect(spots(all)).toEqual([
    ...[...[100, 100].map((x) => [x, 50, 1, 7]), ...[90, 90].map((x) => [x, 50, 1, 7])],
    // One that nobody pulls stands on the street.
    ...[
      [300.2, 1, 1.2, 0],
      [299.8, 1, 1.2, 0],
    ],
  ]);
  expect(who(all[2])).toBe(who(all[0]));
  const alone = who(all[4]);
  expect([alone.id, alone.long, alone.wide, alone.dice]).toEqual([-2e9, 2, 2.4, 0]);
  expect(who(all[4])).not.toBe(who(all[0]));
});

test("up on a ramp or down in a drain nobody minds a car, but for where the traffic drives there too", () => {
  const { own, tells, carries } = on;
  const count = (h: number) => {
    own.loose.splice(0, 9, car({ h, long: 2 }), car({ x: 200, long: 2 }));
    return tells().length;
  };
  // The second car stands on the street, and is there each time.
  expect([0.25, -0.25, 0.26, -0.26].map(count)).toEqual([4, 4, 2, 2]);
  const asked: unknown[] = [];
  carries.highway = (x, y, h) => asked.push([x, y, h]) > 0 && h === 6;
  expect([6, 5].map(count)).toEqual([4, 2]);
  carries.highway = () => false;
  carries.ferry = ({ x, h }) => x === 100 && h === 5;
  expect([6, 5].map(count)).toEqual([2, 4]);
  expect(asked).toEqual([
    [100, 50, 6],
    [100, 50, 5],
  ]);
});

test("a player on foot is one small circle, and never faster than a car can brake for", () => {
  const { own, tells } = on;
  own.guests.push(guest(), guest({ x: 11, y: 12, v: 9, dx: -1, dy: 0, h: 0.2 }));
  const all = tells();
  expect(spots(all)).toEqual([
    [1, 2, 0.4, 0],
    [11, 12, 0.4, 0.2],
  ]);
  const [a, b] = all.map(who) as [Body, Body];
  expect([a.v, a.dx, a.dy, a.id, a.long, a.wide]).toEqual([3, 0.6, 0.8, -2e9, 0.7, 0.7]);
  expect([b.v, b.dx, b.dy]).toEqual([4, -1, 0]);
  expect(a).toBeInstanceOf(Body);
  expect([a.loose, a.dice]).toEqual([null, 0]);
});

test("not who sits in a car, is in a shop, flies, or is where no traffic is", () => {
  const { own, tells, carries } = on;
  const last = guest({ x: 11 });
  const count = (hero: object, more: object = {}) => {
    // Somebody behind them, who is there each time.
    own.guests.splice(0, 9, guest(hero, more), last);
    return tells().length - 1;
  };
  expect([{}, { car: {} }, { rides: {} }, { z: 0.1 }].map((h) => count(h))).toEqual([1, 0, 0, 0]);
  expect(count({}, { away: true })).toBe(0);
  expect([0.24, -0.24, 0.25, -0.25].map((h) => count({ h }))).toEqual([1, 1, 0, 0]);
  carries.highway = (x, y, h) => x === 1 && y === 2 && h === 6;
  expect([6, 5].map((h) => count({ h }))).toEqual([1, 0]);
  carries.highway = () => false;
  carries.ferry = ({ x, h }) => x === 1 && h === 5;
  expect([6, 5].map((h) => count({ h }))).toEqual([0, 1]);
});

test("first the cars, then the trailers, then who plays, and a new list each time", () => {
  const { own, tells } = on;
  own.guests.push(guest());
  own.trailers.push({ x: 300, y: 1, dir: 0, long: 2, wide: 2 });
  own.loose.push(car({ long: 2 }));
  const once = tells();
  expect(once.map(({ x }) => x)).toEqual([100, 100, 300, 300, 1]);
  own.loose.length = 0;
  const again = tells();
  expect(again.map(({ x }) => x)).toEqual([300, 300, 1]);
  // Who still holds the old one sees what it was.
  expect(once).toHaveLength(5);
});
