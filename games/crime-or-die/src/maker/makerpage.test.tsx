// @vitest-environment jsdom
/**
 * What somebody does on the page of the map maker: presets, levels, links, trips, stops, the score, the speed test, the building by
 * building, and playing in it. And the same page over a lobby. How a map is made, and what goes by itself, is in `making.test.tsx`.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { openLevel } from "../level/index";
import { sameMap } from "../level/mapparts";
import { fromQuery } from "../map/link";
import { PRESETS } from "../map/presets";
import { quaysOf } from "../map/quays";
import type { Settings } from "../map/settings";
import type { City } from "../map/types";
import type { FromLobby } from "../room/lobbymaker";
import { Designer, MapMaker } from "./Designer";
import { presetSettings } from "./shelf";
import { FLIGHT_MS } from "./speed";
import { HIGH, linkOf, SMALL, TestPage, WIDE } from "./testmaker";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
let page: TestPage;
beforeEach(() => {
  page = new TestPage();
});
afterEach(() => page.close());

/** The map is there, and nothing of that is still on its way. */
async function opens(more: Settings = {}) {
  await page.opens(<Designer />, linkOf(more));
  await page.made();
  await page.waits(1000);
  page.picture(600);
  page.news();
}
const message = () => page.text(".cod-message");
const SEED = ".cod-file > .cod-field input";
const PRESET = ".cod-preset select";
const title = () => page.text(".cod-middle span");
const address = () => fromQuery(location.search);
const kept = () => JSON.parse(localStorage.getItem("crime-or-die-presets") ?? "[]");

describe("presets", () => {
  const [first, second] = PRESETS as [(typeof PRESETS)[0], (typeof PRESETS)[0]];
  test("one from the list is made at once, and the address says which", async () => {
    await opens();
    expect(title()).toBe(SMALL.seed);
    await page.types(PRESET, second.name);
    const { make } = page.worker.job as { make: Settings };
    expect(sameMap(make, presetSettings(second))).toBe(true);
    expect(title()).toBe(second.name);
    await page.types(SEED, "mine");
    expect(title()).toBe(`${second.name} (changed)`);
    await page.presses("Reset");
    expect(title()).toBe(second.name);
    expect(page.button("Rename…").disabled).toBe(true);
    expect(page.button("Delete…").disabled).toBe(true);
  });
  test("Reset without one goes to the first of the list", async () => {
    await opens();
    await page.presses("Reset");
    expect(title()).toBe(first.name);
  });
  test("save, rename and delete one of your own", async () => {
    await opens();
    await page.presses("Save…");
    await page.types(".cod-popup input", first.name);
    expect(page.text(".cod-problem")).toBe("A built-in preset has that name.");
    expect(page.button("Save", ".cod-popup").disabled).toBe(true);
    await page.types(".cod-popup input", "  My   town ");
    await page.presses("Save", ".cod-popup");
    expect(page.find(".cod-popup")).toBeNull();
    expect(message()).toBe("Saved as My town.");
    expect(kept()).toEqual([{ name: "My town", settings: expect.objectContaining({ seed: "h" }) }]);
    expect([title(), address().preset]).toEqual(["My town", "My town"]);

    await page.types(SEED, "k");
    await page.presses("Save…");
    expect(page.the<HTMLInputElement>(".cod-popup input").value).toBe("My town");
    await page.presses("Replace", ".cod-popup");
    expect(kept()).toEqual([{ name: "My town", settings: expect.objectContaining({ seed: "k" }) }]);

    await page.presses("Rename…");
    await page.types(".cod-popup input", "Her town");
    await page.presses("Rename", ".cod-popup");
    expect([title(), address().preset, kept()[0].name]).toEqual([
      ...["Her town", "Her town", "Her town"],
    ]);

    await page.presses("Delete…");
    await page.presses("Cancel", ".cod-popup");
    expect(kept()).toHaveLength(1);
    await page.presses("Delete…");
    await page.presses("Delete", ".cod-popup");
    expect(message()).toBe("Her town deleted. Its settings are still on the screen.");
    expect([kept(), address().preset, title()]).toEqual([[], null, "k"]);
  });
  test("out as a file, and in again under a free name", async () => {
    await opens();
    await page.presses("Save…");
    await page.types(".cod-popup input", "Town");
    await page.presses("Save", ".cod-popup");
    await page.presses("Export");
    const [file] = page.downloads;
    if (!file) throw new Error("nothing was saved");
    expect(file.name).toMatch(/Town.*\.json$/i);
    const picker = page.the<HTMLInputElement>(".cod-preset input[type=file]");
    const opened = vi.spyOn(picker, "click");
    await page.presses("Import…");
    expect(opened).toHaveBeenCalledTimes(1);
    await page.picks(picker, new File([file.content], file.name));
    await page.waits(0);
    expect(title()).toBe("Town 2");
    expect(await page.asked()).toMatchObject({ make: { seed: "h" } });
    await page.picks(picker, new File(["{}"], "odd.json"));
    await page.waits(0);
    expect(message()).toBe("odd.json is not a Crime or Die preset.");
    expect(kept()).toHaveLength(2);
  });
  test("Surprise me leaves alone what is locked, and is no preset", async () => {
    await opens();
    await page.types(PRESET, first.name);
    const locked = page.the(".cod-left .cod-row:has(.cod-lock)").querySelector("label");
    await page.ticks(".cod-left .cod-lock");
    expect(page.the(".cod-left .cod-lock").getAttribute("aria-pressed")).toBe("true");
    await page.presses("Surprise me");
    const { make } = (await page.asked()) as { make: Settings };
    expect(make.seed).not.toBe(presetSettings(first).seed);
    expect(locked?.textContent).toBeTruthy();
    expect(title()).toBe(make.seed);
  });
  test("New seed only changes that", async () => {
    await opens();
    await page.presses("New seed");
    const { make } = (await page.asked()) as { make: Settings };
    expect(make.seed).not.toBe(SMALL.seed);
    expect(sameMap({ ...make, seed: "h" }, address().settings)).toBe(true);
  });
});

describe("levels", () => {
  const picker = () => page.the<HTMLInputElement>(".cod-file > input[type=file]");
  async function saved(name: string): Promise<File> {
    await page.presses("Save as level…");
    await page.types(".cod-popup input", name);
    await page.presses("Save", ".cod-popup");
    await page.says(/^Saved as /);
    const [file] = page.downloads;
    if (!file) throw new Error("nothing was saved");
    return new File([file.content], file.name);
  }
  test("save this map, and open it again over another one", async () => {
    await opens();
    const { code } = page.view.city as City;
    // With the harbours that the view put in it, which are not in the file (issue 558).
    const quays = quaysOf(page.view.city as City);
    expect(quays.length).toBeGreaterThan(0);
    const file = await saved("Old town");
    expect(file.name).toMatch(/\.codmap$/);
    expect(message()).toContain(`Saved as ${file.name}, `);
    const { city: inFile, code: ofFile } = await openLevel(
      new Uint8Array(await file.arrayBuffer()),
    );
    expect([ofFile, quaysOf(inFile)]).toEqual([code, []]);

    await page.types(SEED, "other");
    await page.presses("Regenerate (1)", ".cod-file");
    await page.made();
    expect(page.view.city?.code).not.toBe(code);
    await page.waits(1000);
    page.news();

    await page.picks(picker(), file);
    expect(page.text(".cod-status")).toBe("Opening the level");
    expect(page.news()).toEqual(["job for worker 1"]);
    await page.worker.hands();
    await page.waits(100);
    page.picture();
    expect(page.view.city?.code).toBe(code);
    // The same harbours, built again.
    expect(quaysOf(page.view.city as City)).toEqual(quays);
    expect(page.text(".cod-status p")).toBe("Level: Old town. It no longer follows the settings.");
    expect(page.text(".cod-status")).toContain(" opened in ");
    expect(title()).toBe("Level: Old town");
    expect(page.text(".cod-left .cod-note")).toContain("A level does not follow its settings.");
    expect(page.news()).toEqual(["new address", "timer score"]);
    // Its settings came along, so nothing waits for Regenerate.
    expect(page.the<HTMLInputElement>(SEED).value).toBe("h");
    expect(page.button("Regenerate", ".cod-file")).toBeTruthy();
    expect(page.button("Link to this spot").disabled).toBe(true);
    await page.presses("QR code");
    expect(page.text(".cod-code")).toBe("A level does not fit in a QR code. Send the file.");

    // An address holds settings, never a level. So the same settings make a map.
    await page.goesBack(location.search);
    expect(page.news()).toEqual(["job for worker 1"]);
  });
  test("what is no level: why, and the map stays", async () => {
    await opens();
    await page.picks(picker(), new File(["a film of a few gigabytes"], "film.mov"));
    await page.worker.hands();
    expect(message()).toMatch(/^film\.mov: /);
    expect(page.find("progress")).toBeNull();
    expect(page.button("Play").disabled).toBe(false);
  });
  /** A level of a very big map: the page asks, and the helper made what one piece of it is drawn with. */
  async function asks() {
    await opens();
    const file = await saved("Big");
    page.phone = true;
    await page.picks(picker(), file);
    const real = page.worker.onmessage;
    // The same file, as if its map were huge.
    page.worker.onmessage = (e) => {
      const { data } = e;
      if ("says" in data && "level" in data.says) data.says.level.settings["hub-size"] = 30;
      real?.(e);
    };
    await page.worker.hands(2);
    expect(page.text(".cod-popup h2")).toBe("A very big map");
    expect(page.find("progress")).toBeNull();
  }
  test("a level of a very big map, and the helper breaks while they think: nobody asks any more", async () => {
    await asks();
    await page.worker.breaks("no memory");
    expect(page.find(".cod-popup")).toBeNull();
    expect(message()).toContain("no memory");
    expect(page.find("progress")).toBeNull();
    expect(page.button("Play").disabled).toBe(false);
  });
  test.each([
    ["Open it anyway", "Level: Big"],
    ["Cancel", SMALL.seed],
  ])("a level of a very big map asks first, and they say %s", async (says, name) => {
    await asks();
    await page.presses(says);
    // After a no the helper makes nothing more for it.
    expect(page.worker.dropped).toBe(says === "Cancel");
    await page.worker.hands();
    await page.waits(100);
    expect(page.find(".cod-popup")).toBeNull();
    expect(title()).toBe(name);
  });
  test("there is no map yet to save", async () => {
    await page.opens(<Designer />, linkOf());
    expect(page.button("Save as level…").disabled).toBe(true);
    expect(page.button("Open level…").disabled).toBe(true);
  });
});

describe("what goes out", () => {
  test("a link to this spot and to the whole map, and the address is that of the spot", async () => {
    await opens({ "view-x": 30, "view-y": 20, "view-height": 400 });
    const copied = () =>
      fromQuery(
        page.told
          .filter((one) => one.startsWith("copied"))
          .at(-1)
          ?.split("?")[1] ?? "",
      );
    await page.presses("Link to this spot");
    const spot = copied();
    expect(spot.settings).toMatchObject({ "view-x": 30, "view-y": 20, "view-height": 400 });
    expect(spot.code).toBe(page.view.city?.code);
    expect(message()).toBe("Link to this spot copied.");
    await page.presses("Link to the whole map");
    const whole = copied();
    expect(whole.settings).toMatchObject({ "view-x": 0, "view-y": 0, "view-height": 0 });
    expect(address().settings["view-height"]).toBe(400);
  });
  test("the sheet of the phone to share: closing it is no mistake", async () => {
    await opens();
    page.phone = true;
    const share = vi.fn(async () => {
      throw new DOMException("closed", "AbortError");
    });
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    await page.presses("Link to this spot");
    Reflect.deleteProperty(navigator, "share");
    expect(share).toHaveBeenCalledWith({
      title: "Crime or Die map",
      url: expect.stringContaining("seed=h"),
    });
    expect(message()).toBeNull();
  });
  test("a QR code, and a picture", async () => {
    await opens();
    await page.presses("QR code");
    expect(page.the(".cod-code svg").getAttribute("aria-label")).toBe("QR code of this map");
    await page.presses("QR code");
    expect(page.find(".cod-code")).toBeNull();
    await page.presses("Save image");
    expect(page.downloads.map((one) => one.name)).toEqual(["crime-or-die-h.png"]);
  });
});

describe("over the map", () => {
  /** A stop as pixels on the screen, and where that is. */
  const stopAt = (n: number) => {
    const s = page.view.transit[0]?.stops[n];
    if (!s) throw new Error(`There is no stop ${n}`);
    return { s, px: page.view.toScreen(s.x, s.y) };
  };
  const LINES = { "show-transit": true, "view-height": 2600, "show-cars": false };
  test("a trip: two taps, and its times go on while you look at it", async () => {
    await opens(LINES);
    await page.presses("Trip");
    expect(page.button("Trip").getAttribute("aria-pressed")).toBe("true");
    const stops = page.view.transit[0]?.stops ?? [];
    const far = stops
      .map((s, n) => ({ n, d: Math.hypot(s.x - (stops[0]?.x ?? 0), s.y - (stops[0]?.y ?? 0)) }))
      .sort((a, b) => b.d - a.d)[0]?.n as number;
    await page.taps(...stopAt(0).px);
    expect(page.text(".cod-ends .cod-end b")).toBe(stops[0]?.name);
    expect(page.news()).toEqual([]);
    await page.taps(...stopAt(far).px);
    expect(page.find(".cod-legs")).not.toBeNull();
    expect(page.news()).toContain("timer trip");
    // All of it is on the screen, to the right of the board.
    const { camera } = page.view;
    expect(camera.height).not.toBe(2600);
    for (const n of [0, far]) {
      const [x, y] = stopAt(n).px;
      expect([x > 440, x < WIDE, y > 0, y < HIGH], `${x}, ${y}`).toEqual([true, true, true, true]);
    }
    const before = page.text(".cod-trip");
    page.picture(5000);
    await page.waits(1000);
    expect(page.text(".cod-trip")).not.toBe(before);
    await page.presses("Turn the trip round");
    expect(page.text(".cod-ends .cod-end b")).toBe(stops[far]?.name);
    await page.ticks(".cod-legs button");
    expect(page.view.camera).not.toEqual(camera);
    page.news();
    await page.presses("Close the trip planner");
    expect(page.find(".cod-trip")).toBeNull();
    expect(page.news()).toContain("no timer trip");
  });
  test("the board of a stop, and a trip from there", async () => {
    await opens(LINES);
    const { s, px } = stopAt(2);
    await page.taps(...px);
    expect(page.text(".cod-board h2")).toBe(s.name);
    // On a big screen the map stays where it is.
    expect(page.view.camera.height).toBe(2600);
    const from = page.the(".cod-board-ends button");
    await page.ticks(".cod-board-ends button");
    expect(from.textContent).toBeTruthy();
    expect(page.text(".cod-trip h2")).toBe("Trip planner");
    expect(page.text(".cod-ends")).toContain(s.name);
  });
  test("on a small screen the map moves out from under the board", async () => {
    page.phone = true;
    await opens(LINES);
    const { s, px } = stopAt(2);
    await page.taps(...px);
    expect(page.view.camera).toEqual({ x: s.x, y: s.y + 2600 * 0.31, height: 2600 });
    // And a whole trip is in the upper part.
    await page.presses("All");
    await page.presses("Trip");
    for (const n of [0, 2]) await page.taps(...stopAt(n).px);
    expect(page.find(".cod-legs")).not.toBeNull();
    for (const n of [0, 2]) {
      const [x, y] = stopAt(n).px;
      expect([x > 0, x < WIDE, y > 0, y < HIGH * 0.38], `${x}, ${y}`).toEqual([
        true,
        true,
        true,
        true,
      ]);
    }
  });
  test("follow something that moves, and let go of it", async () => {
    await opens({ "view-height": 900, "show-cars": true });
    const { view } = page;
    // Which one stands under a finger is of the view. What the page does with it is asked here.
    const ride = vi.spyOn(view, "rideUnder").mockReturnValue({ island: 0 } as never);
    vi.spyOn(view, "rideTitle").mockReturnValue({
      name: "3",
      route: "To the sea",
      colour: [1, 2, 3],
    });
    vi.spyOn(view.rides, "where").mockReturnValue({ x: 70, y: 80 } as never);
    await page.taps(300, 200);
    expect(page.text(".cod-follow p")).toContain("To the sea");
    page.picture();
    expect(view.camera).toMatchObject({ x: 70, y: 80 });
    ride.mockReturnValue(null);
    // That tap is only to let go.
    await page.taps(300, 200);
    expect(page.find(".cod-follow")).toBeNull();
    expect(view.follow).toBeNull();
    expect(page.news()).toContain("timer address");
  });
  test("the score, and past the spots of one rule", async () => {
    await opens();
    await page.waits(400);
    expect(page.text(".cod-status")).toMatch(/ · score \d+$/);
    await page.presses("Look settings");
    await page.ticks(".cod-right .cod-group:first-of-type h3 button");
    expect(page.text(".cod-total")).toMatch(/of 100$/);
    // The first rule that has spots to look at.
    for (const row of page.the(".cod-checks").querySelectorAll<HTMLElement>("li > button")) {
      row.click();
      await page.waits(0);
      if (page.find(".cod-why .cod-block")) break;
    }
    await page.ticks(".cod-why .cod-block");
    expect(page.find(".cod-right")?.dataset.open).toBeUndefined();
    const at = { ...page.view.camera };
    expect(page.text(".cod-tour span")).toMatch(/^1 of \d+$/);
    const next = page.button("Next spot");
    if (!next.disabled) {
      await page.presses("Next spot");
      expect(page.text(".cod-tour span")).toMatch(/^2 of \d+$/);
      expect(page.view.camera).not.toEqual(at);
    }
    await page.presses("Stop looking at spots");
    expect(page.find(".cod-tour")).toBeNull();
  });
  test("the spot: it follows the camera, but not while somebody types in it", async () => {
    await opens({ "view-height": 500 });
    const field = page.the<HTMLInputElement>("#cod-spot");
    expect(field.value).toBe("0, 0, 500");
    page.view.camera.x = 12;
    page.picture();
    expect(field.value).toBe("12, 0, 500");
    field.focus();
    await page.types("#cod-spot", "50, 60");
    page.picture();
    expect(field.value).toBe("50, 60");
    await page.presses("Go");
    expect(page.view.camera).toEqual({ x: 50, y: 60, height: 500 });
    expect(document.activeElement).not.toBe(field);
    await page.types("#cod-spot", "nowhere");
    await page.presses("Go");
    expect(message()).toContain("Type a spot like");
    await page.presses("Copy", ".cod-spot");
    expect(page.told).toContain("copied 50, 60, 500");
  });
  test("zoom, all of it, and down to a street", async () => {
    await opens({ "view-height": 1000 });
    await page.presses("Zoom in");
    expect(page.view.camera.height).toBeCloseTo(550);
    await page.presses("Zoom out");
    expect(page.view.camera.height).toBeCloseTo(990);
    await page.presses("Street");
    expect(page.view.camera.height).toBe(85);
    // The corner of a block, and none is closer to where they looked.
    const far = (page.view.city?.islands ?? []).flatMap(({ blocks: { xy, start } }) =>
      Array.from(start.slice(0, -1), (i) => Math.hypot(xy[i * 2] ?? 0, xy[i * 2 + 1] ?? 0)),
    );
    const { x, y } = page.view.camera;
    expect(Math.hypot(x, y)).toBeCloseTo(Math.min(...far));
    await page.presses("All");
    const { x0, x1 } = page.view.bounds;
    expect((page.view.camera.height * WIDE) / HIGH).toBeGreaterThan(x1 - x0);
  });
  test("the metro: down and up again, also with the lift", async () => {
    await opens({ "view-height": 1500 });
    await page.presses("Metro");
    page.picture();
    expect(page.the(".cod-names").hidden).toBe(true);
    page.picture(300);
    expect(page.button("Metro").getAttribute("aria-pressed")).toBe("true");
    const up = page.the(".cod-lift").querySelector("button");
    expect(up?.getAttribute("aria-label")).toMatch(/^One floor up/);
    await page.ticks(".cod-lift button");
    expect(page.button("Metro").getAttribute("aria-pressed")).toBe("false");
  });
  test("the names of places: as many as fit, and none from too far", async () => {
    await opens({ "view-height": 1600 });
    const shown = () =>
      [...page.the(".cod-names").children].filter(
        (el) => (el as HTMLElement).style.visibility === "visible",
      ).length;
    expect(shown()).toBeGreaterThan(0);
    page.view.camera.height = 80;
    page.picture();
    expect(shown()).toBe(0);
  });
  test("the clock goes on, and its slider with it", async () => {
    await opens({ "day-length": 10 });
    const hour = vi.spyOn(page.view.sky, "readHour").mockReturnValue(21);
    page.picture(600);
    hour.mockRestore();
    const slider = page.the(".cod-right").querySelector("[aria-label='Time of day, slider']");
    expect(
      slider?.closest(".cod-row")?.querySelector<HTMLInputElement>(".cod-box input")?.value,
    ).toBe("21");
  });
  test("the speed test: a flight, its numbers, and back to where they were", async () => {
    await opens({ "view-height": 700, "view-x": 9 });
    await page.presses("Run speed test");
    expect(page.button("Flying…").disabled).toBe(true);
    page.picture(20);
    page.picture(20);
    expect(page.view.camera.height).toBeGreaterThan(700);
    for (let k = 0; k < 10; k++) page.picture(FLIGHT_MS / 9);
    expect(page.view.camera).toEqual({ x: 9, y: 0, height: 700 });
    expect(page.text(".cod-right .cod-facts")).toMatch(
      /Test: average\d+ fpsTest: slowest 1%\d+ fps/,
    );
    expect(page.button("Run speed test").disabled).toBe(false);
  });
});

describe("play in it", () => {
  test("on the street nearest by, and back to the map", async () => {
    await opens({ "view-height": 2000, "show-level": "metro" });
    await page.presses("Trip");
    await page.presses("Play");
    expect(page.find(".cod-play")).not.toBeNull();
    expect(page.find(".cod-trip")).toBeNull();
    expect(page.view.play).not.toBeNull();
    expect(page.button("Metro").getAttribute("aria-pressed")).toBe("false");
    page.picture();
    // Another map: whoever played there is out of it.
    await page.types(SEED, "other");
    await page.presses("Regenerate (1)", ".cod-file");
    expect(page.find(".cod-play")).toBeNull();
    expect(page.view.play).toBeNull();
  });
  test("one building after the other, and not while somebody plays", async () => {
    await opens({ "view-height": 2000 });
    await page.presses("Buildings");
    expect(page.find(".cod-building")).not.toBeNull();
    await page.presses("Play");
    expect(page.find(".cod-building")).toBeNull();
  });
});

describe("over a lobby", () => {
  const lobby = () => ({
    ...{ name: "Our world", preset: null as string | null },
    ...{ onUse: vi.fn<FromLobby["onUse"]>(), onBack: vi.fn<FromLobby["onBack"]>() },
  });
  test("it uses this map, goes back, and never touches the address", async () => {
    const own = lobby();
    await page.opens(<MapMaker settings={SMALL} lobby={own} />, "?room=ABCD");
    await page.made();
    await page.waits(1000);
    expect(page.text(".cod-title")).toBe("Our world");
    expect(page.button("Use this map", ".cod-file").className).toBe("cod-main");
    await page.types(SEED, "other");
    // Making it comes first now.
    expect(page.button("Use this map", ".cod-file").className).toBe("");
    await page.presses("Regenerate (1)", ".cod-file");
    await page.made();
    await page.presses("All");
    await page.waits(1000);
    await page.presses("Use this map", ".cod-file");
    expect(own.onUse).toHaveBeenCalledWith(expect.objectContaining({ seed: "other" }));
    await page.presses("Back", ".cod-file");
    expect(own.onBack).toHaveBeenCalledTimes(1);
    expect(location.search).toBe("?room=ABCD");
    expect(page.told.filter((one) => /address|popstate/.test(one))).toEqual([]);
  });
  test("at the foot of a phone it is one button, that keeps its focus whatever it is for", async () => {
    await page.opens(<MapMaker settings={SMALL} lobby={lobby()} />, "");
    const foot = () => page.the(".cod-bottom").lastElementChild as HTMLElement;
    const button = foot();
    button.focus();
    expect(button.textContent).toBe("Stop");
    await page.made();
    expect(button.textContent).toBe("Use this map");
    await page.types(SEED, "other");
    expect(button.textContent).toBe("Regenerate (1)");
    expect(foot()).toBe(button);
    expect(document.activeElement).toBe(button);
  });
  test("less on the right, no playing, and a tap does nothing", async () => {
    await page.opens(<MapMaker settings={SMALL} lobby={lobby()} />, "");
    await page.made();
    const all = [...page.the(".cod-zoom").children].map((el) => el.textContent);
    expect(all).toEqual(["+", "−", "All"]);
    expect(page.find("#cod-spot")).toBeNull();
    expect(page.find(".cod-lift")).toBeNull();
    const says = (what: string) =>
      [...page.the(".cod-right").querySelectorAll(what)].map((el) => el.textContent);
    expect(says(".cod-group h3 span:first-child")).toEqual([
      ...["Score", "Show", "Light", "Weather", "Speed"],
    ]);
    expect(says(".cod-row label")).toEqual([
      ...["Names", "Icons of places", "Transit lines", "Zone colours", "Time of day"],
    ]);
    await page.taps(300, 200);
    expect(page.find(".cod-board")).toBeNull();
    expect(page.view.look).toMatchObject({ "show-cars": false, "show-people": false });
  });
  test("a preset keeps the seed of that world, and another seed is no change", async () => {
    const [, one, other] = PRESETS as [
      (typeof PRESETS)[0],
      (typeof PRESETS)[0],
      (typeof PRESETS)[0],
    ];
    const settings = { ...presetSettings(one), seed: "h" };
    await page.opens(<MapMaker {...{ settings }} lobby={{ ...lobby(), preset: one.name }} />, "");
    expect(title()).toBe(one.name);
    await page.types(PRESET, other.name);
    const first = page.worker.job;
    expect(await page.asked()).toMatchObject({ make: { seed: "h" } });
    expect(page.worker.job).not.toEqual(first);
    expect(title()).toBe(other.name);
  });
});
