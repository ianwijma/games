// @vitest-environment jsdom
/**
 * The page of the map maker while the map on the screen is only half there: a level that comes in piece by piece, and another map in the place
 * of the one that was. Nothing of the one may end up in the other.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { packLevel } from "../level/index";
import { makeCity, stepsOf } from "../map/generate";
import { quaysOf, withQuays } from "../map/quays";
import type { City } from "../map/types";
import { Designer } from "./Designer";
import { linkOf, SMALL, TestPage } from "./testmaker";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
const LEVEL = { ...SMALL, seed: "level" };
let bytes: BlobPart | null = null;
let page: TestPage;
beforeEach(async () => {
  page = new TestPage();
  // After that, because jsdom has nothing to pack it with.
  bytes ??= (await packLevel(makeCity(LEVEL), { name: "Half", settings: LEVEL })) as BlobPart;
});
afterEach(() => page.close());

const SEED = ".cod-file > .cod-field input";
const status = () => page.text(".cod-status");
/** What came in of the map. */
const pieces = () => vi.mocked(page.view.adds).mock.calls.length;

describe("a level comes in piece by piece", () => {
  /** Its coast and the ground of its first island are there, and the rest still has to come. */
  async function halfway() {
    await page.opens(<Designer />, linkOf());
    await page.made();
    await page.waits(1000);
    vi.spyOn(page.view, "adds");
    const picker = page.the<HTMLInputElement>(".cod-file > input[type=file]");
    await page.picks(picker, new File([bytes as BlobPart], "half.codmap"));
    // The level itself, and then what the helper made for each piece of it.
    await page.worker.hands(1);
    expect(pieces()).toBe(0);
    await page.worker.hands(2);
    expect(pieces()).toBe(2);
    expect(status()).toContain("Building island 1");
    expect(page.view.city).toBeNull();
  }
  test("all of them, when nobody does anything", async () => {
    await halfway();
    await page.worker.hands();
    expect(pieces()).toBe([...stepsOf(makeCity(LEVEL))].length);
    expect(page.view.city?.code).toBe(makeCity(LEVEL).code);
    // With its harbours, that no file has: those of this city, and the helper made them.
    const quays = quaysOf(page.view.city as City);
    expect(quays.length).toBeGreaterThan(0);
    expect(JSON.stringify(quays)).toBe(JSON.stringify(quaysOf(withQuays(makeCity(LEVEL)))));
    const [, given] = vi.mocked(page.view.adds).mock.lastCall ?? [];
    expect(quays).toBe(given?.harbours?.quays);
  });
  test("they make another map: no piece of the level comes after that", async () => {
    await halfway();
    await page.types(SEED, "other");
    await page.key(SEED, "Enter");
    await page.worker.hands();
    expect(pieces()).toBe(2);
    expect(status()).toContain("Drawing the coast");
    await page.made();
    await page.waits(100);
    expect(page.view.city?.code).toBe(makeCity({ ...SMALL, seed: "other" }).code);
    expect(page.text(".cod-middle span")).toBe("other");
  });
  test("the helper breaks while the last piece is still on its way in: it is not busy any more", async () => {
    await halfway();
    // A slow page: one bite in every slice.
    let now = performance.now();
    const clock = vi.mocked(performance.now);
    const real = clock.getMockImplementation() as () => number;
    clock.mockImplementation(() => {
      now += 10;
      return now;
    });
    const bites = vi.fn();
    vi.mocked(page.view.adds).mockImplementationOnce(function* () {
      for (;;) yield bites();
    });
    await page.worker.hands(1);
    expect(page.find("progress")).not.toBeNull();
    await page.worker.breaks("no memory");
    const before = bites.mock.calls.length;
    expect(before).toBeGreaterThan(0);
    expect(page.find("progress")).toBeNull();
    for (let k = 0; k < 10; k++) await new Promise((done) => setImmediate(done));
    await page.waits(100);
    clock.mockImplementation(real);
    expect(bites).toHaveBeenCalledTimes(before);
    expect(page.find("progress")).toBeNull();
    expect(page.text(".cod-message")).toContain("half.codmap: no memory");
  });
  test("they press Stop", async () => {
    await halfway();
    await page.presses("Stop", ".cod-file");
    await page.worker.hands();
    expect(pieces()).toBe(2);
    expect(page.find("progress")).toBeNull();
  });
  test("they leave the page", async () => {
    await halfway();
    const { view } = page;
    const broke = vi.fn();
    process.on("unhandledRejection", broke);
    page.leaves();
    await page.worker.hands();
    await page.waits(100);
    // Node says so after all that waits has run.
    await new Promise((done) => setImmediate(done));
    process.off("unhandledRejection", broke);
    expect(vi.mocked(view.adds).mock.calls).toHaveLength(2);
    expect(broke).not.toHaveBeenCalled();
  });
});

describe("another map in the place of the one that was", () => {
  const LINES = { "show-transit": true, "view-height": 2600, "show-cars": false };
  test("until all of it is there nobody gets anything of the old one", async () => {
    await page.opens(<Designer />, linkOf(LINES));
    await page.made();
    await page.types(SEED, "other");
    await page.presses("Regenerate (1)", ".cod-file");
    // Both coasts and the ground: its stops are on the map, and the board of one would be that of the old island.
    await page.worker.hands(3);
    page.picture();
    const [stop] = page.view.transit[0]?.stops ?? [];
    if (!stop) throw new Error("There is no stop");
    await page.taps(...page.view.toScreen(stop.x, stop.y));
    expect(page.find(".cod-board")).toBeNull();
    // Nor one of its streets.
    const camera = { ...page.view.camera };
    await page.presses("Street");
    expect(page.view.camera).toEqual(camera);
    await page.worker.hands();
    await page.taps(...page.view.toScreen(stop.x, stop.y));
    expect(page.text(".cod-board h2")).toBe(stop.name);
  });
});
