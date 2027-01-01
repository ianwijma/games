/** Straight to who buys stolen things, to try it: which one that is, and where exactly they come to stand. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Pad } from "../../play/pads";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

const start = () => {
  const own = policeTown(city, HERE);
  own.police.strength = "off";
  own.run(STEP);
  const { me, hero } = own;
  Object.assign(hero, { x: 100, y: 200, h: 3, z: 2, v: 1 });
  /** Where they are now. */
  const at = () => [hero.x, hero.y, hero.h, hero.z];
  return { ...own, me, hero, at };
};
let own: ReturnType<typeof start>;
beforeEach(() => {
  own = start();
});

describe("who buys", () => {
  const pad = (what: Pad["what"], x: number, more: Partial<Pad> = {}) =>
    ({ what, name: "", slogan: "", x, y: 200, dx: 0.6, dy: 0.8, crane: null, ...more }) as Pad;
  const buyers = (...all: Pad[]) =>
    vi.spyOn(own.town.systems.dealers, "all", "get").mockReturnValue(all);

  test("the closest of a kind, that they are not at already", () => {
    const { me } = own;
    const [near, far, other] = [pad("chop", 120), pad("chop", 60), pad("press", 101)];
    buyers(far, other, near);
    expect(me.closestDealer("chop")).toBe(near);
    expect(me.closestDealer("chop", 19)).toBe(near);
    expect(me.closestDealer("chop", 21)).toBe(far);
    expect(me.closestDealer("chop", 41)).toBeNull();
    // Also when they stand right on it.
    buyers(pad("chop", 100));
    expect(me.closestDealer("chop")?.x).toBe(100);
    expect(me.closestDealer("dock")).toBeNull();
  });
  test("on foot before the mat, with their face to it", () => {
    const { me, hero, at } = own;
    buyers(pad("chop", 124), pad("press", 126), pad("dock", 150, { foot: { x: 148, y: 201 } }));
    // This close by it is another one that they want.
    expect(me.visitDealer("chop")).toBe(false);
    expect(at()).toEqual([100, 200, 3, 2]);
    expect(me.visitDealer("press")).toBe(true);
    expect(hero).toMatchObject({ x: 126 - 0.6 * 9, y: 200 - 0.8 * 9, dx: 0.6, dy: 0.8 });
    expect(me.visitDealer("dock")).toBe(true);
    expect(hero).toMatchObject({ x: 148, y: 201, dx: -0.6, dy: -0.8 });
    // Further back from a chop shop is the street.
    expect(me.visitDealer("press")).toBe(false);
    buyers(pad("chop", 300));
    expect(me.visitDealer("chop")).toBe(true);
    expect(hero).toMatchObject({ x: 300 - 0.6 * 3, y: 200 - 0.8 * 3, dx: 0.6, dy: 0.8 });
  });
});
