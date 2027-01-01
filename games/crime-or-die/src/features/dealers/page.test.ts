/** A car that is sold on a guest's page: the page tells it once, and what the buyer is done with is gone there by itself. */
import { afterEach, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import type { Pad } from "../../play/pads";
import { Town } from "../../play/town";
import { open, SEA } from "../../room/testreports";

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
