// @vitest-environment jsdom
/**
 * The page of the map maker while the map on the screen is only half there: a level that comes in piece by piece, and another map in the place
 * of the one that was. Nothing of the one may end up in the other.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { packLevel } from "../level/index";
import { makeCity } from "../map/generate";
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
const pieces = () => vi.mocked(page.view.add).mock.calls.length;

describe("a level comes in piece by piece", () => {
  /** Its coast and the ground of its first island are there, and the rest still has to come. */
  async function halfway() {
    await page.opens(<Designer />, linkOf());
    await page.made();
    await page.waits(1000);
    vi.spyOn(page.view, "add");
    const picker = page.the<HTMLInputElement>(".cod-file > input[type=file]");
    await page.picks(picker, new File([bytes as BlobPart], "half.codmap"));
    await page.worker.hands();
    await page.waits(0);
    expect(pieces()).toBe(2);
    expect(status()).toContain("Building island 1");
    expect(page.view.city).toBeNull();
  }
  test("all of them, when nobody does anything", async () => {
    await halfway();
    await page.waits(100);
    expect(pieces()).toBeGreaterThan(3);
    expect(page.view.city?.code).toBe(makeCity(LEVEL).code);
  });
  test("they make another map: no piece of the level comes after that", async () => {
    await halfway();
    await page.types(SEED, "other");
    await page.key(SEED, "Enter");
    await page.waits(100);
    expect(pieces()).toBe(2);
    expect(status()).toContain("Drawing the coast");
    await page.made();
    await page.waits(100);
    expect(page.view.city?.code).toBe(makeCity({ ...SMALL, seed: "other" }).code);
    expect(page.text(".cod-middle span")).toBe("other");
  });
  test("they press Stop", async () => {
    await halfway();
    await page.presses("Stop", ".cod-file");
    await page.waits(100);
    expect(pieces()).toBe(2);
    expect(page.find("progress")).toBeNull();
  });
  test("they leave the page", async () => {
    await halfway();
    const { view } = page;
    const broke = vi.fn();
    process.on("unhandledRejection", broke);
    page.leaves();
    await page.waits(100);
    // Node says so after all that waits has run.
    await new Promise((done) => setImmediate(done));
    process.off("unhandledRejection", broke);
    expect(vi.mocked(view.add).mock.calls).toHaveLength(2);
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
    // The coast and the ground: its stops are on the map, and the board of one would be that of the old island.
    await page.worker.hands(2);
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
