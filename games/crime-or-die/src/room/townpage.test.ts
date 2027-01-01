/**
 * What the rules of the town in `play/town/` ask of the town they get, on a guest's page and on the owner's device: those have methods of
 * their own, that know something else or tell the others. So a rule may never go past them. Every test also asks the town's own method,
 * because it says nothing when both give the same. What a page sends for each of these: `reports.test.ts`.
 */
import { afterEach, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import { FOLK } from "../people/folk";
import type { Pad } from "../play/dealers";
import { Town } from "../play/town";
import type { Company } from "../shops/company";
import { must, near, open, SEA, SHOP } from "./testreports";

vi.setConfig({ testTimeout: 60_000 });
afterEach(() => {
  vi.restoreAllMocks();
});
const own = Town.prototype;
const PAD = {
  ...{ what: "press", name: "", slogan: "", ...SEA },
  dx: 0,
  dy: 1,
  crane: null,
} as Pad;

test("a page spares the car of a friend, though only the owner's device knows who sits in it", () => {
  const { mirror, me, car } = open();
  mirror.friendlyFire = false;
  // Bo drives the second one, and is no guest on this page.
  expect(own.holdsOthers.call(mirror, car(2), me)).toBe(false);
  expect([1, 2].map((id) => mirror.spares(car(id), me))).toEqual([false, true]);
  mirror.friendlyFire = true;
  expect(mirror.spares(car(2), me)).toBe(false);
});

test("a page finds what something in the traffic became by the name that it has there", () => {
  const { mirror, car } = open();
  const tram = must(mirror.flow.bodies[0]);
  expect(own.refOf.call(mirror, tram)).not.toBe(mirror.refOf(tram));
  expect(mirror.looseFrom(tram)).toBe(null);
  mirror.known.set(mirror.refOf(tram), car(1));
  expect(mirror.looseFrom(tram)).toBe(car(1));
});

test("somebody in a shop goes down on a page: how much that pays only the owner's device knows", () => {
  const both = open();
  const { mirror, me } = both;
  const show = vi.spyOn(mirror, "show").mockImplementation(() => {});
  const HARD = { who: "clerk", hurts: true };
  const shown = () => show.mock.calls.map(([sight]) => sight);
  expect(mirror.tally(SHOP, 1, 100, me, HARD)).toEqual({ down: true, again: false });
  const at = { x: me.hero.x, y: me.hero.y };
  expect(shown()).toMatchObject([{ kind: "money", ...at, size: 1 }]);
  show.mockClear();
  own.harms.call(mirror, me, { what: "person", much: 25, who: "clerk" }, at.x, at.y);
  expect(shown().some((s) => "size" in s && s.size === 1)).toBe(false);
});

test("a car is sold on a page: it is told once, they get out of it, and nobody takes it a second time", () => {
  const { mirror, me, car } = open();
  me.hero.rides = car(1);
  const send = vi.spyOn(mirror, "send");
  expect([
    mirror.systems.dealers.sell(car(1), PAD),
    mirror.systems.dealers.sell(car(1), PAD),
  ]).toEqual([90, null]);
  expect(send.mock.calls).toEqual([[["sell"]]]);
  expect([me.hero.rides, mirror.isHeld(car(1)), mirror.isHeld(car(4))]).toEqual([
    null,
    true,
    false,
  ]);
});

test("when a buyer is done the car is gone on a page, and so is the number that the page knew it by", () => {
  const { mirror, car } = open();
  const [sold, next] = [car(1), car(4)];
  expect(mirror.systems.dealers.sell(sold, PAD)).toBe(90);
  const { dealers } = mirror.systems;
  // A step of the page is one step for the buyer, also with two of them at work: twice, and the car would be gone too early here.
  const times = () => dealers.deals.map((d) => d.t);
  dealers.follows();
  expect(times()).toEqual([STEP]);
  expect(dealers.sell(car(2), { ...PAD })).not.toBe(null);
  dealers.follows();
  expect(times()).toEqual([2 * STEP, STEP]);
  // A minute is longer than any buyer takes.
  for (let k = 0; k < 3600 && mirror.loose.includes(sold); k++) dealers.follows();
  expect([mirror.loose.includes(sold), mirror.numbered(1)]).toEqual([false, null]);
  own.remove.call(mirror, next);
  expect([mirror.loose.includes(next), mirror.numbered(4)]).toEqual([false, next]);
});

test("on the owner's device money and a blow in a shop go out to every page", () => {
  const { town, ann } = open();
  const at = near(3, -2);
  town.earn(ann, 300.4, at.x, at.y);
  const sight = { kind: "money", ...at, h: 0, size: 300.4 };
  expect(town.events).toEqual([expect.objectContaining({ k: "see", s: sight })]);
  town.events.length = 0;
  const people = [1, 2].map(() => ({ down: 0, a: 1, b: 1, look: { kind: FOLK[0] } }));
  const shows = { floor: vi.fn(), stagger: vi.fn() };
  const place = { id: SHOP, people, ...shows } as unknown as Company;
  const blow = { vx: 3, vy: 4, hurts: true, burns: false };
  const inside = { k: "inside", by: "", shop: SHOP, vx: 3, vy: 4, burns: false };
  town.cut(place, 1, 100, blow, null);
  town.brawl(place, 0, 5, { ...blow, hurts: false }, ann);
  expect(town.events).toEqual([
    { ...inside, n: 1, down: true, hurts: true },
    { ...inside, n: 0, down: false, hurts: false },
  ]);
  for (const spy of Object.values(shows)) expect(spy).not.toHaveBeenCalled();
});
