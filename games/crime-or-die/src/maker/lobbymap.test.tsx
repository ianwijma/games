// @vitest-environment jsdom
/**
 * The small map in the lobby, `room/worldmap.tsx`: when its city is made, when that stops, and what it does while the map maker lies over the
 * lobby. It is in this folder because that whole page comes along. What the map looks like is not looked at here.
 */
import { act } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { toQuery } from "../map/link";
import { type Config, chosenFor, settingsOf, tidyConfig } from "../room/config";
import { STAYS } from "../room/helper";
import { WorldMap } from "../room/worldmap";
import { SMALL, TestPage } from "./testmaker";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
let page: TestPage;
beforeEach(() => {
  page = new TestPage();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => page.close());

const configOf = (seed: string): Config => ({
  ...tidyConfig({}),
  ...chosenFor({ ...SMALL, seed }),
});
const shows = (config: Config) => (
  <WorldMap config={config} onChange={vi.fn()} disabled={false} roomMeta={null} />
);
const seedOf = () => (page.worker.job as { make: { seed: string } }).make.seed;
const word = () => page.text("figcaption");

test("its city is made after a moment, and the worker stays for the next one", async () => {
  await page.opens(shows(configOf("a")), toQuery(SMALL));
  expect([word(), page.workers.length]).toEqual(["Making the map…", 0]);
  await page.waits(350);
  expect(seedOf()).toBe("a");
  await page.worker.hands();
  expect(word()).toBeNull();
  await page.waits(STAYS * 2);
  expect(page.news()).not.toContain("no worker 1");
});
test("another choice while it is made: only that one comes, also when it is the first one again", async () => {
  await page.opens(shows(configOf("a")), toQuery(SMALL));
  await page.waits(350);
  await page.worker.hands();
  await page.changes(shows(configOf("b")));
  await page.waits(350);
  await page.worker.hands(1);
  page.news();
  await page.changes(shows(configOf("a")));
  expect(page.news()).toContain("drops the job");
  expect(word()).toBe("Making the map…");
  await page.waits(350);
  await page.asked();
  expect(seedOf()).toBe("a");
  await page.worker.hands();
  expect(word()).toBeNull();
});
test("its coasts are there first, and stay until those of another choice are there", async () => {
  const isOld = () => page.the("figure").dataset.old === "true";
  await page.opens(shows(configOf("a")), toQuery(SMALL));
  await page.waits(350);
  expect([page.worker.job, isOld()]).toMatchObject([{ rough: true }, true]);
  await page.worker.hands(1);
  // The word stays, because the streets still have to come.
  expect([word(), isOld()]).toEqual(["Making the map…", false]);
  await page.changes(shows(configOf("b")));
  expect(isOld()).toBe(true);
  await page.waits(350);
  await page.asked();
  expect(isOld()).toBe(true);
  await page.worker.hands(1);
  expect([word(), isOld()]).toEqual(["Making the map…", false]);
  await page.worker.hands();
  expect([word(), isOld()]).toEqual([null, false]);
});
test("its file is kept for Start: that goes on when the lobby goes, and stops for another choice", async () => {
  await page.opens(shows(configOf("a")), toQuery(SMALL));
  await page.waits(350);
  expect(page.worker.job).toMatchObject({ with: "harbours", shown: true });
  page.worker.goesOn = true;
  await page.worker.hands();
  expect(word()).toBeNull();
  page.news();
  await page.changes(shows(configOf("b")));
  expect(page.news()).toContain("drops the job");
  await page.worker.says({ over: true });
  await page.waits(350);
  expect(seedOf()).toBe("b");
  await page.worker.hands();
  page.news();
  // Start: the game comes in the place of the lobby.
  await page.changes(null);
  expect(page.news()).not.toContain("drops the job");
  await page.worker.says({ over: true });
});
test("Start while it is still made: nobody waits for that one any more", async () => {
  await page.opens(shows(configOf("a")), toQuery(SMALL));
  await page.waits(350);
  await page.worker.hands(1);
  page.news();
  await page.changes(null);
  expect(page.news()).toContain("drops the job");
});
test("it cannot be made", async () => {
  await page.opens(shows(configOf("a")), toQuery(SMALL));
  await page.waits(350);
  await page.worker.breaks("no memory");
  expect(word()).toBe("This map could not be made.");
});
test("the map maker lies over it: that goes first, and then this one goes on", async () => {
  const config = configOf("a");
  await page.opens(shows(config), toQuery(SMALL));
  await page.waits(350);
  await page.worker.hands(1);
  page.news();
  await page.presses("Change the map");
  expect(page.news()).toContain("drops the job");
  // The page of the map maker still has to load. Not with `vi.waitFor`: that lets the made-up time pass, and then the worker is replaced.
  const begun = Date.now();
  while (!page.find(".cod-lobby-maker canvas")) {
    if (Date.now() - begun > 30_000) throw new Error("The map maker does not open");
    await act(() => new Promise((done) => setImmediate(done)));
  }
  expect(await page.asked()).toMatchObject({ make: { seed: settingsOf(config, () => 0).seed } });
  await page.worker.hands();
  expect(page.view.city).not.toBeNull();
  expect(word()).toBe("Making the map…");
  page.news();
  await page.presses("Back");
  await page.waits(350);
  expect(page.news()).toContain("job for worker 1");
  await page.worker.hands();
  expect(word()).toBeNull();
  // It is there now, so after another look in the map maker nothing is made here.
  await page.presses("Change the map");
  await page.made();
  page.news();
  await page.presses("Back");
  await page.waits(1000);
  expect(page.news()).not.toContain("job for worker 1");
  expect(page.workers).toHaveLength(1);
});
