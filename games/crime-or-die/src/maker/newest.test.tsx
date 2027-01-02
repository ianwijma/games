// @vitest-environment jsdom
/**
 * Two things that a change of the map maker's page breaks without a word. What runs outside React has to read the newest settings, and not
 * those of when it began. And what is on the screen has to stay the same element, or it loses its scroll and its focus, except where a new one
 * is wanted.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { boardOf } from "../map/board";
import { Designer } from "./Designer";
import { Icons, type Shown } from "./icons";
import { linkOf, SMALL, TestPage } from "./testmaker";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
let page: TestPage;
beforeEach(() => {
  page = new TestPage();
});
afterEach(() => {
  page.close();
  vi.restoreAllMocks();
});

async function opens(more = {}) {
  await page.opens(<Designer />, linkOf(more));
  await page.made();
  await page.waits(1000);
}
const SEED = ".cod-file > .cod-field input";

describe("the newest of everything", () => {
  test("another look is in the next picture", async () => {
    await opens({ "view-height": 1500 });
    await page.presses("Metro");
    page.picture();
    expect(page.view.look["show-level"]).toBe("metro");
    const shadows = [...page.the(".cod-right").querySelectorAll("label")].find(
      (el) => el.textContent === "Shadows",
    );
    expect(page.view.look["show-shadows"]).toBe(true);
    shadows?.querySelector("input")?.click();
    await page.waits(0);
    page.picture();
    expect(page.view.look["show-shadows"]).toBe(false);
  });
  test("Regenerate takes what they typed last, also when it is as many changes as before", async () => {
    await opens();
    await page.types(SEED, "a");
    await page.types(SEED, "ab");
    await page.presses("Regenerate (1)", ".cod-file");
    const make = { ...SMALL, seed: "ab" };
    expect(page.worker.job).toEqual({ make, with: "lists", rough: true });
  });
  test("the icons on the map hear of a trip, and of the spots of the score", async () => {
    const draws = vi.spyOn(Icons.prototype, "draw");
    const shown = (): Shown | undefined => draws.mock.lastCall?.[2];
    await opens();
    page.picture();
    expect(shown()).toMatchObject({ trip: null, tour: null });
    await page.presses("Trip");
    page.picture();
    expect(shown()?.trip).toEqual({ from: null, to: null, next: "from" });
    await page.presses("Trip");
    await page.ticks(".cod-right .cod-group:first-of-type h3 button");
    for (const row of page.the(".cod-checks").querySelectorAll<HTMLElement>("li > button")) {
      row.click();
      await page.waits(0);
      if (page.find(".cod-why .cod-block")) break;
    }
    await page.ticks(".cod-why .cod-block");
    page.picture();
    expect(shown()).toMatchObject({ trip: null, tour: { at: 0 } });
  });
});

describe("the same element", () => {
  test("whatever somebody does, no part of the page is made again", async () => {
    await page.opens(<Designer />, linkOf());
    const PARTS = [
      ...[".cod-top", ".cod-file", SEED, ".cod-left", ".cod-left .cod-scroll", ".cod-right"],
      ...[".cod-left input[type=search]", ".cod-right .cod-scroll", "#cod-spot", ".cod-map"],
      ...[".cod-map > canvas", ".cod-signs canvas", ".cod-names", ".cod-zoom", ".cod-status"],
      ...[".cod-bottom", ".cod-bottom button"],
    ];
    const first = PARTS.map((where) => page.the(where));
    const same = (when: string) =>
      PARTS.forEach((where, i) => {
        expect(page.find(where) === first[i], `${where}, ${when}`).toBe(true);
      });
    await page.worker.hands(2);
    same("halfway a map");
    await page.worker.hands();
    page.picture();
    same("with a map");
    await page.types(SEED, "other");
    same("after a change");
    await page.presses("Map settings");
    await page.presses("Look settings");
    same("with a panel open");
    await page.presses("Trip");
    await page.presses("Buildings");
    await page.presses("QR code");
    same("with a board and a code");
    await page.presses("Regenerate (1)", ".cod-file");
    await page.presses("Stop", ".cod-file");
    same("with a message");
    page.picture(600);
    await page.waits(8000);
    same("after a while");
  });
  test("but the board of every stop is a new one, that opens on its first line", async () => {
    // Two stops with a line that both have, and that is not the first one at the second of them.
    await opens({ "hub-size": 3, "show-transit": true, "view-height": 3400, "show-cars": false });
    const [transit] = page.view.transit;
    if (!transit) throw new Error("There is no transit");
    const boards = transit.stops.map((_, n) => boardOf(transit, n));
    const pairs = boards.flatMap((one, from) =>
      one.lines.slice(1).flatMap(({ line, stops }) =>
        stops
          .filter((s) => s.stop >= 0 && !boards[from]?.stops.includes(s.stop))
          .filter((s) => (boards[s.stop]?.lines.findIndex((l) => l.line === line) ?? 0) > 0)
          .map((s) => ({ from, line, name: s.name, to: s.stop })),
      ),
    );
    const [pair] = pairs;
    if (!pair) throw new Error("No two stops of this city are like that");
    const stop = transit.stops[pair.from] as { x: number; y: number };
    await page.taps(...page.view.toScreen(stop.x, stop.y));
    const tabs = () => [...page.the(".cod-lines").querySelectorAll<HTMLElement>("button")];
    const open = () => tabs().findIndex((el) => el.getAttribute("aria-selected") === "true");
    const k = boards[pair.from]?.lines.findIndex((l) => l.line === pair.line) ?? -1;
    tabs()[k]?.click();
    await page.waits(0);
    expect(open()).toBe(k);
    const next = [...page.the(".cod-strip").querySelectorAll<HTMLElement>("li button")].find(
      (el) => el.querySelector("span")?.textContent === pair.name,
    );
    next?.click();
    await page.waits(0);
    expect(page.text(".cod-board h2")).toBe(pair.name);
    expect(tabs().length).toBeGreaterThan(1);
    expect(open()).toBe(0);
  });
});
