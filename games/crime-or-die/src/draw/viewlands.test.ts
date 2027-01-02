/** Another land in the picture: see `viewlands.ts`. What a land is: `map/land.ts`. */
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { HANGS, type Land, SQUARE } from "../map/land";
import { landsOf } from "../map/lands";
import { GRAIN } from "../map/middle";
import { defaults } from "../map/settings";
import { PLAIN } from "../play/testspot";
import { TEST_LAND, testMaker } from "../tools/testland";
import { type Picture, Studio } from "./testview";
import { parking } from "./testworlds";
import { dropLands } from "./viewlands";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

/** The same land again: so close to the city that what moves there still counts from home, and 50.4 km away, where it does not. */
const NEAR: Land = { ...TEST_LAND, key: "near", middle: { x: 10 * GRAIN, y: 10 * GRAIN } };
const FIFTY: Land = { ...TEST_LAND, key: "fifty", middle: { x: 0, y: 60 * GRAIN } };
let studio: Studio;
beforeAll(() => {
  const small = { "island-count": 1, "hub-size": 2.5 };
  studio = new Studio(makeCity({ ...defaults(), ...PLAIN, ...small, seed: "h" }));
});
afterAll(() => studio.close());
const landsHere = () => landsOf(studio.view.city ?? {});
const STILL = { "show-cars": false, "time-of-day": 22 };

/** Somebody beside a car on the hill of that land, at night. */
function stands({ middle }: Land, dx = 60, dy = -20): Picture {
  studio.forgets();
  const at = { x: middle.x + dx, y: middle.y + dy };
  const set = studio.play(at.x, at.y, STILL);
  parking(set, at)("merrow", 5, 3, 0.7);
  studio.run(0.5);
  return studio.shoot(20);
}
/** What may differ: from where it counts, and the hills of the city while the sea is drawn. */
const ELSEWHERE = /u(?:From|LandBox|Shelter|Swell\[\d+\]|Land)=[^;]*;/g;
const told = ({ calls }: Picture) => calls.join(" ").replace(ELSEWHERE, "").split(/\s+/);

describe("the picture of a city", () => {
  test("is the same with another land in its world, and that one is not on the card then", () => {
    const look = () => {
      studio.forgets();
      studio.over(0, 0, 200, STILL);
      studio.run(0.1);
      return studio.shoot();
    };
    const before = look();
    for (const land of [TEST_LAND, NEAR, FIFTY]) landsHere().join(land, testMaker);
    expect(look()).toEqual(before);
    expect(studio.view.shores.lands.size).toBe(0);
  });
});

describe("a land in the picture", () => {
  test("looks the same 302.4 km away as close to the city", () => {
    const [near, fifty, far] = [stands(NEAR), stands(FIFTY), stands(TEST_LAND)];
    expect(near.calls.join()).toContain("uFrom=10 10;");
    expect(far.calls.join()).toContain("uFrom=360 0;");
    expect(told(far)).toEqual(told(fifty));
    // The same boxes, to the centimetre: half of one can be rounded the other way, by the last bit of 64.
    const number = /-?\d+(?:\.\d+)?/g;
    expect(far.boxes.map((l) => l.replace(number, "#"))).toEqual(
      near.boxes.map((l) => l.replace(number, "#")),
    );
    const numbers = ({ boxes }: Picture) => (boxes.join(" ").match(number) ?? []).map(Number);
    const [one, other] = [numbers(near), numbers(far)];
    expect(one.every((v, k) => Math.abs(v - (other[k] as number)) < 0.0101)).toBe(true);
    // They stand on the hill, so the ground of every box is as high as that.
    const high = studio.view.high(TEST_LAND.middle.x + 60, TEST_LAND.middle.y - 20);
    expect(high).toBeGreaterThan(15);
    expect(far.boxes.join()).toContain(` g${Math.round(high * 100) / 100} `);
  });

  test("has its own hills on the card, and the city its own again after it", () => {
    const { calls } = stands(TEST_LAND);
    const sheets = calls.join(" ").match(/uLand=RG32F \d+ x \d+/g) ?? [];
    // The sea first, with the hills of the city, and then the land.
    expect(sheets[0]).not.toBe("uLand=RG32F 36 x 36");
    expect(sheets).toContain("uLand=RG32F 36 x 36");
    studio.over(0, 0, 200, STILL);
    studio.run(0.1);
    expect(studio.shoot().calls.join(" ")).not.toContain("uLand=RG32F 36 x 36");
  });

  test("is rough from far away, and has pieces of all that is close by from near", () => {
    const { view } = studio;
    const { x, y } = TEST_LAND.middle;
    const drawn = () => view.shores.lands.get("test");
    studio.over(x, y, 9000, STILL);
    studio.run(0.1);
    expect([drawn()?.far?.rough, view.shores.seen.length]).toEqual([true, 1]);
    studio.over(x, y, 60, STILL);
    studio.run(0.1);
    expect(drawn()?.far?.rough).toBe(false);
    const { bounds } = view;
    expect(bounds.x1).toBeLessThan(5000);
    // Round the middle of the land four squares meet, and nothing that hangs over an edge may be missing.
    const pieces = drawn()?.pieces;
    const four = ["-1 -1", "-1 0", "0 -1", "0 0"].map((key) => pieces?.get(key));
    expect(four).not.toContain(undefined);
    expect(view.shores.seen).toEqual([drawn()?.far?.part, ...four]);
    expect((60 / 2) * (16 / 9) + HANGS).toBeLessThan(SQUARE);
  });

  test("lets its pieces go when nobody looks at them for a while, and all of it when nobody looks at the land", () => {
    const { view, card } = studio;
    const { x, y } = TEST_LAND.middle;
    const keys = () => [...(view.shores.lands.get("test")?.pieces.keys() ?? [])];
    studio.over(x, y, 60, STILL);
    studio.run(0.1);
    expect(keys()).toContain("0 0");
    // Only the camera goes: `over` would count the pictures from the beginning again.
    Object.assign(view.camera, { x: x + 400, y });
    studio.run(7);
    expect(keys().length).toBeGreaterThan(0);
    expect(keys()).not.toContain("0 0");
    const sheet = view.shores.lands.get("test")?.hills.sheet;
    expect(card.has(sheet)).toBe(true);
    Object.assign(view.camera, { x: 0, y: 0 });
    studio.run(7);
    expect([view.shores.lands.size, view.shores.seen, card.has(sheet)]).toEqual([0, [], false]);
  });

  test("gives its hills to the lights on it, also when the camera hangs over the sea beside it", () => {
    const { view } = studio;
    const { middle, reach } = TEST_LAND;
    studio.over(middle.x + reach + 20, middle.y, 400, STILL);
    studio.run(0.1);
    expect(view.shores.hills?.from).toEqual(middle);
    studio.over(middle.x + reach + 900, middle.y, 400, STILL);
    studio.run(0.1);
    expect(view.shores.hills).toBe(undefined);
  });

  test("makes no pieces of the open sea beside it", () => {
    const { view } = studio;
    const { middle, reach } = TEST_LAND;
    dropLands(view);
    studio.over(middle.x + reach + 60, middle.y, 90, STILL);
    studio.run(0.5);
    // With what can hang over an edge, squares 6, 7 and 8 are on the screen. The land ends in the sixth.
    const keys = [...(view.shores.lands.get("test")?.pieces.keys() ?? [])];
    expect(new Set(keys.map((key) => key.split(" ")[0]))).toEqual(new Set(["6", "7"]));
  });

  test("leaves nothing on the card when it goes with its city", () => {
    const { view, card } = studio;
    studio.over(TEST_LAND.middle.x, TEST_LAND.middle.y, 60, STILL);
    studio.run(0.1);
    dropLands(view);
    const without = card.holds;
    studio.run(0.1);
    expect(card.holds).toBeGreaterThan(without);
    dropLands(view);
    expect([view.shores.lands.size, card.holds]).toEqual([0, without]);
  });

  test("comes back after the graphics card was lost", () => {
    const before = stands(TEST_LAND);
    studio.card.lose();
    studio.view.revive();
    expect(studio.view.shores.lands.size).toBe(0);
    expect(told(stands(TEST_LAND))).toEqual(told(before));
  });
});
