// @vitest-environment jsdom
/**
 * The page of the map maker while a map is made, and what it does by itself: which worker starts and stops, what the address becomes, and in
 * which order its effects begin and end. What somebody presses is in `makerpage.test.tsx`, and how the page is made up in `testmaker.tsx`.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { fromQuery } from "../map/link";
import { PATIENCE, STAYS } from "../room/helper";
import { Designer } from "./Designer";
import { linkOf, SMALL, TestPage } from "./testmaker";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
let page: TestPage;
beforeEach(() => {
  page = new TestPage();
});
afterEach(() => page.close());

/** A map maker from before the releases. */
const OLDER = { generator: 18, release: null };
const opens = (query = linkOf()) => page.opens(<Designer />, query);
const status = () => page.text(".cod-status");
const message = () => page.text(".cod-message");
const SEED = ".cod-file > .cod-field input";
/** Regenerate while I change things. */
const LIVE = ".cod-head .cod-check input";

describe("a link opens", () => {
  test("part by part, and only then there is something to do", async () => {
    await opens();
    const { settings } = fromQuery(linkOf());
    expect(page.worker.job).toEqual({ make: settings, with: "lists", rough: true });
    expect(status()).toBe("Drawing the coast");
    const camera = { ...page.view.camera };
    // The rough coast: no bridges and no hills yet, and that is no step further.
    await page.worker.hands(1);
    expect(page.view.laid.coasts).toHaveLength(1);
    expect(status()).toBe("Drawing the coast");
    expect(page.the<HTMLProgressElement>("progress").value).toBe(0);
    // No spot in the link, so all of it is on the screen from the first part on.
    expect(page.view.camera).not.toEqual(camera);
    await page.worker.hands(1);
    expect(page.view.laid.coasts).toHaveLength(1);
    expect(status()).toBe("Laying the roads");
    expect(page.the<HTMLProgressElement>("progress").value).toBeCloseTo(1 / 3);
    await page.worker.hands(1);
    expect(status()).toBe("Building island 1");
    expect(page.the(".cod-names").children.length).toBe(page.view.labels.length);
    expect(page.button("Play").disabled).toBe(true);
    await page.worker.hands(1);
    expect(status()).toBe("Laying the roads");
    expect(page.news()).not.toContain("no worker 1");
    await page.worker.hands();
    expect(status()).toContain(` · ${page.view.city?.code}`);
    expect(page.button("Play").disabled).toBe(false);
    // The worker stays, because the next map goes twice as fast in one that is warm.
    expect(page.news()).toEqual(["timer address", "timer score"]);
    await page.waits(350);
    expect(page.news()).toContain("same address");
    expect(fromQuery(location.search).code).toBe(page.view.city?.code);
  });
  // With an island that no bridge goes to: that one comes with the exact coasts.
  const FAR = linkOf({ "nature-island": true });
  test.each(["they wait", "they press All"])(
    "the exact coasts fit on the screen too, when %s",
    async (what) => {
      await opens(FAR);
      await page.worker.hands(1);
      const { bounds, camera } = page.view;
      const rough = { ...camera };
      // With some room for it already, so the map does not jump far when it comes.
      expect(rough.height).toBeGreaterThan((bounds.y1 - bounds.y0) * 1.12 + 1900);
      if (what === "they press All") {
        await page.presses("All");
        expect(page.view.camera.height).toBeLessThan(rough.height);
      }
      await page.worker.hands(1);
      expect(page.view.laid.coasts).toHaveLength(2);
      expect(page.view.camera).not.toEqual(rough);
      const exact = { ...page.view.camera };
      page.view.showAll();
      expect(page.view.camera).toEqual(exact);
    },
  );
  test("they move over the rough coasts: then the camera stays where they went", async () => {
    await opens(FAR);
    await page.worker.hands(1);
    const own = { x: 12, y: 34, height: 560 };
    page.view.camera = { ...own };
    await page.worker.hands();
    expect(page.view.camera).toEqual(own);
  });
  test("at its own spot", async () => {
    await opens(linkOf({ "view-x": 40, "view-y": -30, "view-height": 300 }));
    await page.made();
    expect(page.view.camera).toEqual({ x: 40, y: -30, height: 300 });
  });
  test("it says so when the map is another one than it was", async () => {
    await opens(linkOf({}, { code: "AAAAAA" }));
    await page.made();
    expect(message()).toContain(`AAAAAA became ${page.view.city?.code}`);
    // That stays until they have read it, and goes before any other word.
    await page.waits(10_000);
    await page.types("#cod-spot", "nowhere");
    await page.presses("Go");
    expect(message()).toContain("AAAAAA became");
    await page.presses("OK", ".cod-message");
    expect(message()).toContain("Type a spot");
  });
  test("of an older map maker: a word about it, for seven seconds", async () => {
    await opens(linkOf({}, { maker: OLDER }));
    expect(message()).toContain("another version of the generator");
    await page.waits(6990);
    expect(message()).not.toBeNull();
    await page.waits(20);
    expect(message()).toBeNull();
  });
  test("it cannot be made: why, and what to try", async () => {
    await opens();
    await page.worker.breaks("no memory");
    expect(message()).toBe("The map could not be made: no memory. Try fewer or smaller islands.");
    expect(page.find("progress")).toBeNull();
    expect(page.news()).toContain("no worker 1");
  });
});

describe("another map", () => {
  test("Regenerate: another address, and Back goes to the one before", async () => {
    await opens();
    await page.made();
    await page.waits(1000);
    const before = location.search;
    await page.types(SEED, "other");
    expect(page.button("Regenerate (1)", ".cod-file").dataset.dirty).toBe("true");
    page.news();
    await page.presses("Regenerate (1)", ".cod-file");
    expect(page.news()).toEqual(["job for worker 1"]);
    await page.made();
    expect(page.news()).toEqual(["new address", "timer score"]);
    expect(fromQuery(location.search).settings.seed).toBe("other");
    expect(page.button("Regenerate", ".cod-file").dataset.dirty).toBeUndefined();

    await page.goesBack(before);
    expect(page.worker.job).toMatchObject({ make: { seed: SMALL.seed } });
    expect(page.news()).toEqual(["job for worker 1"]);
    await page.made();
    // Back is no new address, or Forward would be gone.
    // The score of the map before was not there yet.
    expect(page.news()).toEqual(["timer address", "no timer score", "timer score"]);
    expect(page.workers).toHaveLength(1);
  });
  test("Back to the same map only moves the camera and the look", async () => {
    await opens();
    await page.made();
    await page.goesBack(linkOf({ "view-height": 200, "view-x": 5, "show-names": false }));
    expect(page.view.camera).toEqual({ x: 5, y: 0, height: 200 });
    expect(page.the(".cod-names").hidden).toBe(true);
    expect(page.news()).toEqual([]);
  });
  test("one that is asked for while another is made takes its place", async () => {
    await opens();
    await page.worker.hands(2);
    await page.types(SEED, "other");
    page.news();
    await page.key(SEED, "Enter");
    expect(page.news()).toEqual(["drops the job"]);
    // A piece of the first map was on its way. That one is of no use any more, and after it the worker is free.
    await page.worker.hands();
    expect(page.news()).toEqual(["job for worker 1"]);
    expect(status()).toBe("Drawing the coast");
    await page.made();
    expect(page.view.city?.code).toBe(fromQuery(location.search).code);
  });
  test("one that is asked for while another is made, and that other one goes wrong: nobody hears of it", async () => {
    await opens();
    await page.worker.hands(2);
    await page.types(SEED, "other");
    await page.key(SEED, "Enter");
    page.news();
    await page.worker.says({ over: true, error: "late" });
    expect(page.news()).toEqual(["no worker 1", "worker 2", "job for worker 2"]);
    expect([status(), message()]).toEqual(["Drawing the coast", null]);
    await page.made();
    expect(page.view.city?.code).toBe(fromQuery(location.search).code);
  });
  test("one that is asked for while another does not stop: a new worker makes it", async () => {
    await opens();
    await page.worker.hands(2);
    await page.types(SEED, "other");
    await page.key(SEED, "Enter");
    await page.waits(PATIENCE - 10);
    page.news();
    await page.waits(20);
    expect(page.news()).toEqual(["no worker 1", "worker 2", "job for worker 2"]);
    await page.made();
    expect(page.view.city?.code).toBe(fromQuery(location.search).code);
  });
  test("ten changes, each while the map of the one before is made: only the last map comes", async () => {
    await opens();
    await page.made();
    await page.waits(1000);
    await page.ticks(LIVE);
    page.news();
    vi.spyOn(page.view, "adds");
    for (let n = 1; n <= 10; n++) {
      await page.types(SEED, `slide ${n}`);
      await page.waits(170);
      // Time for one piece. That is the last one of the job before, when that did not stop yet.
      await page.worker.hands(1);
    }
    await page.made();
    const last = vi.mocked(page.view.adds).mock.calls.filter(([step]) => step.type === "done");
    expect(last).toHaveLength(1);
    expect(page.view.city?.code).toBe(makeCity({ ...SMALL, seed: "slide 10" }).code);
    expect(page.text(".cod-status")).toContain(` · ${page.view.city?.code}`);
    expect(page.workers).toHaveLength(1);
  });
  test("Stop leaves what there is", async () => {
    await opens();
    await page.worker.hands(1);
    page.news();
    await page.presses("Stop", ".cod-file");
    expect(message()).toBe("Stopped.");
    expect(page.find("progress")).toBeNull();
    expect(page.news()).toEqual(["drops the job", "timer message"]);
    expect(page.button("Play").disabled).toBe(true);
    // One more piece was on its way.
    await page.worker.hands();
    expect(page.find("progress")).toBeNull();
    expect(page.view.labels).toEqual([]);
  });
  test("while they change things: once, after the last of them", async () => {
    await opens();
    await page.made();
    await page.waits(1000);
    await page.ticks(LIVE);
    await page.types(SEED, "a");
    page.news();
    await page.waits(100);
    await page.types(SEED, "ab");
    expect(page.news()).toEqual(["no timer live", "timer live"]);
    await page.waits(150);
    expect(page.news()).toEqual([]);
    await page.waits(20);
    expect(page.news()).toEqual(["job for worker 1"]);
    expect(page.worker.job).toMatchObject({ make: { seed: "ab" } });
  });
  test("a very big one on a phone is never made by itself: that waits for Regenerate", async () => {
    page.phone = true;
    await opens();
    await page.made();
    await page.waits(1000);
    await page.ticks(LIVE);
    const label = [...page.the(".cod-left").querySelectorAll("label")].find(
      (el) => el.textContent === "Main island",
    );
    await page.types(`[id="${label?.htmlFor}"]`, "30");
    await page.key(`[id="${label?.htmlFor}"]`, "Enter");
    await page.waits(1000);
    expect(page.find(".cod-popup")).toBeNull();
    expect(page.workers).toHaveLength(1);
    await page.presses("Regenerate (1)", ".cod-file");
    expect(page.text(".cod-popup h2")).toBe("A very big map");
  });
  test("a link with a code of another map says nothing about the map that they make instead", async () => {
    await opens(linkOf({}, { code: "AAAAAA" }));
    await page.types(SEED, "other");
    await page.key(SEED, "Enter");
    await page.made();
    expect(message()).toBeNull();
  });
  test("what was said about the map of the link goes with that map", async () => {
    await opens(linkOf({}, { code: "AAAAAA" }));
    await page.made();
    expect(message()).toContain("AAAAAA became");
    await page.types(SEED, "other");
    await page.key(SEED, "Enter");
    expect(message()).toBeNull();
  });
  test("a very big one on a phone: it asks first", async () => {
    page.phone = true;
    const huge = linkOf({ "hub-size": 30 });
    await opens(huge);
    expect(page.workers).toHaveLength(0);
    expect(page.text(".cod-popup h2")).toBe("A very big map");
    await page.presses("Cancel", ".cod-popup");
    expect(page.find(".cod-popup")).toBeNull();
    expect(page.workers).toHaveLength(0);
    await page.presses("Regenerate", ".cod-file");
    await page.presses("Make it anyway");
    expect(page.find(".cod-popup")).toBeNull();
    expect(page.worker.job).toMatchObject({ make: { "hub-size": 30 } });
  });
});

describe("the effects of the page", () => {
  const BEGIN = [
    ...["worker 1", "job for worker 1", "hears pointerdown", "hears webglcontextlost"],
    ...["first picture", "hears popstate", "timer message"],
  ];
  test("begin in this order", async () => {
    await opens(linkOf({}, { maker: OLDER }));
    expect(page.news()).toEqual(BEGIN);
  });
  test("end in this order, when all of them are on", async () => {
    await opens(linkOf({ "view-height": 2000 }));
    await page.made();
    await page.waits(1000);
    await page.presses("Trip");
    await page.taps(200, 150);
    await page.taps(420, 220);
    await page.ticks(LIVE);
    await page.presses("Zoom in");
    await page.types(SEED, "other");
    await page.types("#cod-spot", "nowhere");
    await page.presses("Go");
    page.news();
    page.leaves();
    expect(page.news()).toEqual([
      ...["no more pictures", "deaf to pointerdown", "deaf to webglcontextlost"],
      ...["no timer address", "no timer trip", "deaf to popstate", "no timer live"],
      "no timer message",
    ]);
  });
  test("somebody leaves while a city is made", async () => {
    await opens();
    await page.worker.hands(2);
    page.news();
    page.leaves();
    expect(page.news()).toEqual([
      ...["no more pictures", "deaf to pointerdown", "deaf to webglcontextlost", "drops the job"],
      "deaf to popstate",
    ]);
    // It stops, and waits a moment for another page that wants it.
    await page.worker.hands();
    await page.waits(STAYS - 10);
    expect(page.news()).toEqual([]);
    await page.waits(20);
    expect(page.news()).toEqual(["no worker 1"]);
  });
  test("somebody plays in the map: on a phone the worker goes, for the memory", async () => {
    for (const phone of [false, true]) {
      page.phone = phone;
      await opens();
      await page.made();
      page.news();
      await page.presses("Play");
      expect(page.news().includes(`no worker ${page.workers.length}`)).toBe(phone);
      page.leaves();
    }
  });
  test("somebody leaves while its score is worked out", async () => {
    await opens();
    await page.worker.hands();
    page.news();
    page.leaves();
    expect(page.news().slice(-3)).toEqual([
      "no timer address",
      "deaf to popstate",
      "no timer score",
    ]);
  });
  test("the canvas is set up once, whatever changes", async () => {
    await opens();
    await page.made();
    await page.types(SEED, "other");
    await page.presses("Metro");
    await page.presses("Map settings");
    await page.waits(400);
    expect(page.news().filter((one) => /hears|deaf|picture/.test(one))).toEqual(
      BEGIN.filter((one) => /hears|picture/.test(one)),
    );
  });
  test("the card is lost and comes back: the same city, without making it again", async () => {
    await opens();
    await page.made();
    const canvas = page.the(".cod-map > canvas");
    const lost = new Event("webglcontextlost", { cancelable: true });
    canvas.dispatchEvent(lost);
    expect(lost.defaultPrevented).toBe(true);
    page.card.lose();
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    page.picture();
    expect(page.view.stats.calls).toBeGreaterThan(0);
    expect(page.workers).toHaveLength(1);
  });
});
