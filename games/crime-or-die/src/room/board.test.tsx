// @vitest-environment jsdom
/**
 * What is on the screen of a room at every moment of a round, in its order, and which apps are on the phone: by day and at night, for the
 * owner and for a guest, with and without days. What each of those parts says has tests of its own.
 *
 * It is the whole `Board` with the real page of a player on it. Only three things are made up: the worker hands over a city that is there
 * already, nothing comes in over the network, and nothing is drawn.
 */
import * as shell from "@games/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { CHEAT_APPS } from "../designer/ownapps";
import { Card, canvasOn, plainCanvas } from "../draw/testcard";
import { NOTHING_WANTED } from "../features/dealers/rules-wanted";
import type { Hit } from "../features/hitlist/types";
import { cardsOf, JOBS } from "../features/jobs/rules-list";
import { type JobNow, NO_JOBS } from "../features/jobs/types";
import { makeCity } from "../map/generate";
import { toQuery } from "../map/link";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { noGarage } from "../play/garage";
import { DOES, type Does } from "../play/keys";
import type { Run } from "../play/run";
import { PLAIN, testSpot } from "../play/testspot";
import { raised } from "../play/upgrades";
import type { World } from "../play/world";
import { mixer } from "../sound/mixer";
import { WAITS } from "./acts/rules";
import { Board } from "./Board";
import type { FromWorker, ToWorker } from "./cityworker";
import { chosenFor, tidyConfig } from "./config";
import type { Head } from "./head";
import { landHelper, STAYS } from "./helper";
import { isOld } from "./levels";
import { COLOURS, RoomPage } from "./page";
import { newRun, noTally } from "./run";
import { NEUTRAL } from "./wire";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

type Props = Parameters<typeof Board>[0];
/** The clock of the city. */
const NOW = 100;
let city: City;
let box: HTMLElement;
let root: Root;
let page: RoomPage;
/** What the browser still has to draw. */
const frames = new Map<number, FrameRequestCallback>();
/** The worker says this of the city: nothing yet, a part of it, that it cannot be made, or all of it. */
let makes: "nothing" | "fails" | "all" = "all";
/** The host let them in, so they are in the city. */
let enters = true;
/** They are in a safehouse for the night. Null: this city has none. */
let home: boolean | null = null;
/** They play with their fingers. */
let touches = false;
/** Keeps the game at the end of a day. Null: this is not the page of an owner. */
let keeps: Pick<shell.WorldSaveApi, "saveDayEnd"> | null = null;
/** What went wrong in something that listens to a finger. Without this it would stop all tests, and not only its own. */
let broke: unknown = null;
const breaks = (e: ErrorEvent) => {
  e.preventDefault();
  broke ??= e.error;
};

/** The parts of a page that nobody but the page itself asks for. */
type Inside = {
  enter(x: number, y: number, seat: number, head: Head): void;
  whole(): void;
  drawn: number;
};
/** The view of the first page that had the city. Building it takes seconds, so all others get the same one. */
let built: RoomPage["view"] | null = null;

class TestWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  postMessage(asked: ToWorker) {
    const says = (data: FromWorker) => this.onmessage?.({ data } as MessageEvent);
    if ("drop" in asked) return says({ n: asked.drop, over: true });
    const { n, job } = asked;
    worked.push(Object.keys(job)[0] ?? "");
    if (makes === "nothing") return;
    if (makes === "fails") return says({ n, over: true, error: "it is too big" });
    // All of it in one piece: see `add` below.
    if ("keep" in job) says({ n, says: { kept: true } });
    else says({ n, says: { step: { type: "done", city }, ms: 1 } });
    says({ n, over: true });
  }
  terminate() {
    worked.push("gone");
    this.onmessage = null;
  }
}
/** What the workers were asked, and when one of them went. */
const worked: string[] = [];

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.addEventListener("error", breaks);
  vi.spyOn(shell, "useWorldSave").mockImplementation(() => keeps as shell.WorldSaveApi | null);
  city = makeCity({ ...defaults(), ...PLAIN });
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout"] });
  let number = 0;
  vi.stubGlobal("requestAnimationFrame", (call: FrameRequestCallback) => {
    frames.set(++number, call);
    return number;
  });
  vi.stubGlobal("cancelAnimationFrame", (n: number) => frames.delete(n));
  vi.stubGlobal("matchMedia", (media: string) => ({
    ...{ matches: touches && media.includes("coarse"), media },
    ...{ addEventListener() {}, removeEventListener() {} },
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("Worker", TestWorker);
  vi.stubGlobal("fetch", async () => Response.json({ siteKey: "key" }));
  const card = canvasOn(new Card(), 640, 360);
  const flat = plainCanvas();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((kind: string) =>
    // Neither map is drawn: that takes longer than all the rest.
    kind === "webgl2"
      ? card.getContext("webgl2")
      : page?.world
        ? null
        : flat.getContext("2d")) as never);
  vi.spyOn(mixer, "play").mockImplementation(() => {});
  const { open } = RoomPage.prototype;
  vi.spyOn(RoomPage.prototype, "open").mockImplementation(function (this: RoomPage, own) {
    if (!built) {
      open.call(this, own);
      built = this.view;
      return;
    }
    const { look, trafficOf } = this.view;
    Object.assign(this, { view: Object.assign(built, { look, trafficOf }) });
    (this as unknown as Inside).whole();
  });
  vi.spyOn(RoomPage.prototype, "add").mockImplementation(function (this: RoomPage, _, __, then) {
    this.open(city);
    then(true);
  });
  vi.spyOn(RoomPage.prototype, "dispose").mockImplementation(function (this: RoomPage) {
    this.view.stopPlay();
    Object.assign(this, { mirror: null, world: null });
  });
  vi.spyOn(RoomPage.prototype, "draw").mockImplementation(() => {});
  vi.spyOn(RoomPage.prototype, "home", "get").mockImplementation(() => home);
  vi.spyOn(RoomPage.prototype, "controls").mockReturnValue(NEUTRAL);
  vi.spyOn(RoomPage.prototype, "hear").mockImplementation(function (this: RoomPage, frame) {
    page = this;
    const own = this as unknown as Inside;
    own.drawn = NOW;
    const { x, y } = testSpot(city);
    if (enters && !this.world) own.enter(x, y, 0, frame.game?.game as Head);
  });
});
afterAll(() => {
  // The helper goes, or the next file in this process gets this one.
  vi.advanceTimersByTime(STAYS);
  built?.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
  window.removeEventListener("error", breaks);
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});

const RULES = { difficulty: "normal", growth: "step", minutes: 10 } as const;
const runOf = (more: Partial<Run> = {}): Run => ({
  ...newRun(RULES, NOW, 2),
  ...{ phase: "day", day: 2, since: 50, until: 500, quota: 5000 },
  ...more,
});
const REPORT = { day: 1, banked: 6000, quota: 5000, line: [0, 6000], heats: [0, 2], rows: [] };
const look = (name: string) => ({ name, top: null, hair: null, legs: null, money: 0 });
const headOf = (more: Partial<Head> = {}) =>
  ({
    ...{
      map: "",
      code: city.code,
      start: 0,
      since: 0,
      home: null,
      dice: null,
      later: 0,
      sky: null,
    },
    ...{ friendly: true, wait: 5, police: "normal", ammo: "normal", breaks: "normal", run: null },
    ...{ jobs: NO_JOBS, garage: noGarage(), wanted: NOTHING_WANTED, hits: {} },
    players: { ann: look("Ann"), bo: look("Bo") },
    ...more,
  }) as unknown as Head;
const JOB: JobNow = {
  ...{ id: "snow-day", crew: ["ann"], phase: "on", until: 900, step: "find", total: 6, enough: 3 },
  ...{ brought: 0, lost: 0, got: 0, safe: 100, pay: 0, each: 0 },
};
const HIT: Hit = {
  ...{ kind: "escape", text: 0, pays: 50, x: 0, y: 0, state: "on", until: 0 },
};
const CHAT = {
  inline: () => <p>All that was said</p>,
  messages: { subscribe: () => () => {}, getSnapshot: () => NOBODY },
} as unknown as NonNullable<Props["chat"]>;
const NOBODY: never[] = [];

interface Also extends Partial<Props> {
  /** The site takes reports. */
  feedback?: boolean;
  /** Who is in the room, in the order of their seats. */
  seats?: string[];
}
const acts = vi.fn(async (_: unknown) => ({ ok: true }));
/** What the page says of its player, every picture. */
const says = vi.fn();
let now: { head: Head; also: Also };
function draws(head: Head, { feedback = false, seats = ["ann", "bo"], ...also }: Also = {}) {
  now = { head, also: { feedback, seats, ...also } };
  const props = {
    handle: {
      act: acts,
      ...{
        setControls: says,
        frame: () => ({ game: { game: now.head }, events: [], near: [], now: 0 }),
      },
    },
    view: { game: { game: head, seats } },
    ...{ me: "ann", isOwner: true, phase: "playing", config: {}, areaCache: null, areaVersion: 0 },
    players: [
      { id: "ann", connected: true },
      { id: "bo", connected: true },
    ],
    backToLobby: vi.fn(async () => {}),
    leave: vi.fn(async () => {}),
    serverNow: () => 0,
    ...also,
  } as unknown as Props;
  const site = (inside: ReactNode) =>
    feedback ? (
      <shell.FeedbackProvider url="https://f" game={{ id: "x", title: "X" }} version="1">
        {inside}
      </shell.FeedbackProvider>
    ) : (
      inside
    );
  act(() => root.render(site(<Board {...props} />)));
}
/** One picture. */
const picture = () => {
  const all = [...frames.values()];
  frames.clear();
  act(() => {
    for (const call of all) call(0);
  });
};
/** Time passes on the screen. */
const wait = (ms: number) => {
  act(() => vi.advanceTimersByTime(ms));
  picture();
};
async function shows(head: Head, also: Also = {}, sees?: (me: World) => void) {
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
  const map = `${toQuery({ ...defaults(), ...PLAIN })}`;
  draws({ ...head, map: head.map || map } as Head, also);
  picture();
  if (page?.world) sees?.(page.world);
  picture();
  // The answer of the site, when it takes reports.
  await act(async () => {});
  wait(150);
}
afterEach(() => {
  act(() => root.unmount());
  box.remove();
  frames.clear();
  acts.mockClear();
  [makes, enters, home, touches, keeps] = ["all", true, null, false, null];
  // The next one is another page, that still has to draw its small pictures.
  page = undefined as never;
  const wrong = broke;
  broke = null;
  expect(wrong).toBeNull();
});

const nameOf = (el: Element) => {
  const [first] = el.classList;
  const what = `${el.tagName.toLowerCase()}${first ? `.${first}` : ""}`;
  const says = el.getAttribute("aria-label") ?? el.querySelector("strong, h2")?.textContent;
  return says ? `${what} “${says}”` : what;
};
/** What stands on the screen, in its order: first what lies on the map, and then what lies over all of it. */
const parts = () => {
  const whole = box.querySelector(".cod-room") as Element;
  const map = [...(whole.querySelector(".cod-map")?.children ?? [])].map(nameOf);
  // Those are always there: the city, the names over the others, and what they earned.
  expect(map.slice(0, 3)).toEqual(["canvas “The city”", "div.cod-room-names", "div.cod-gains"]);
  const over = [...whole.children].filter((el) => !el.classList.contains("cod-map")).map(nameOf);
  return { map: map.slice(3), over };
};
const PLAY = "section.cod-play “Walk and drive around”";
const click = (where: string) =>
  act(() => (box.querySelector(where) as HTMLElement | null)?.click());
/** The apps on the phone, each with what is new in it. */
const apps = () => {
  click(".cod-clock");
  const all = [...box.querySelectorAll(".cod-apps button")].map((b) =>
    b.getAttribute("aria-label"),
  );
  const quit = box.querySelector(".cod-quit")?.textContent;
  return { all, quit };
};

describe("while the city is made", () => {
  test("only that it is made", async () => {
    makes = "nothing";
    await shows(headOf());
    expect(parts()).toEqual({ map: [], over: ["div.cod-room-wait “Building the city”"] });
  });
  test("it cannot be made", async () => {
    makes = "fails";
    await shows(headOf());
    const why = "This device could not make the city: it is too big.";
    expect(parts()).toEqual({ map: [], over: [`div.cod-room-wait “${why}”`] });
  });
  test("it is there, and the host did not let them in yet", async () => {
    enters = false;
    await shows(headOf());
    expect(parts()).toEqual({ map: [], over: ["div.cod-room-wait “Going into the city”"] });
  });
  test("this device made another one", async () => {
    await shows(headOf({ code: "another" }));
    const why = "This device made another city than the owner's. Reload, or use another browser.";
    expect(parts().over).toEqual([`div.cod-room-wait “${why}”`]);
  });
  describe("before the owner's device says which map it is", () => {
    const settings = { ...defaults(), ...PLAIN };
    const config = { ...tidyConfig({}), ...chosenFor(settings) };
    /** The moment of Start: a game without a map yet. */
    const starts = async (own: object) => {
      worked.length = 0;
      box = document.createElement("div");
      document.body.append(box);
      root = createRoot(box);
      enters = false;
      draws(headOf({ code: "" }), { config: own } as Also);
      await act(async () => {});
      picture();
    };
    test("this page begins with that of the lobby, and goes on when it is the same city", async () => {
      await starts(config);
      expect(worked).toEqual(["make"]);
      expect(parts().over).toEqual(["div.cod-room-wait “Going into the city”"]);
      // The same city in the rain, and a day of another length.
      const looks = vi.spyOn(RoomPage.prototype, "looks");
      const map = toQuery({ ...settings, weather: "rain", "day-length": 7 }, { changedOnly: true });
      enters = true;
      draws(headOf({ map }), now.also);
      picture();
      picture();
      expect(worked).toEqual(["make"]);
      expect(looks).toHaveBeenLastCalledWith(map);
      looks.mockRestore();
      expect(parts()).toEqual({ map: [PLAY], over: [] });
    });
    test("is it another city after all, then this page makes that one", async () => {
      await starts({ ...config, seed: "another" });
      expect(worked).toEqual(["make"]);
      draws(headOf({ map: toQuery(settings, { changedOnly: true }) }), now.also);
      expect(worked).toEqual(["make", "make"]);
    });
    test("is the owner's device of another version, then that stands there", async () => {
      await starts(config);
      const maker = { generator: 19, release: "0.9.0" };
      draws(headOf({ map: toQuery(settings, { maker }) }), now.also);
      expect(worked).toEqual(["make"]);
      expect(parts().over.join()).toContain("The owner plays version 0.9.0");
    });
    test("nobody knows the seed yet: it waits", async () => {
      await starts({ ...config, seed: "" });
      expect(worked).toEqual([]);
    });
  });
  test("the owner plays another version: that, and nobody makes a city", async () => {
    worked.length = 0;
    const maker = { generator: 19, release: "0.9.0" };
    const map = toQuery({ ...defaults(), ...PLAIN }, { maker });
    expect(isOld(map)).toBe(true);
    await shows(headOf({ map }));
    const why =
      "The owner plays version 0.9.0, and this page is version dev. Reload, or ask the owner to.";
    expect(parts()).toEqual({ map: [], over: [`div.cod-room-wait “${why}”`] });
    expect(worked).toEqual([]);
    // The owner has the version of this page now: then it goes on as always.
    draws(headOf({ map: toQuery({ ...defaults(), ...PLAIN }) }));
    await act(async () => {});
    expect(worked).toEqual(["make"]);
    expect(parts().over.join()).not.toContain("The owner plays");
  });
  test("the owner goes on in another version while they play: this page stops, and says nothing more", async () => {
    await shows(headOf());
    expect(parts().map).toContain(PLAY);
    const map = toQuery(
      { ...defaults(), ...PLAIN },
      { maker: { generator: 19, release: "0.10.0" } },
    );
    draws(headOf({ map }));
    expect(parts().map).not.toContain(PLAY);
    expect(parts().over.join()).toContain("The owner plays version 0.10.0");
    // The last thing it said is that it is nowhere, and after that no picture comes any more.
    expect(says).toHaveBeenLastCalledWith(NEUTRAL);
    says.mockClear();
    picture();
    wait(1000);
    expect(says).not.toHaveBeenCalled();
  });
  test("a world of another version: everybody reads it once they are in the city", async () => {
    await shows(headOf({ madeIn: "0.8.0 or older" }));
    const line = box.querySelector(".cod-room-older")?.textContent;
    expect(line).toBe(
      "The city can be different nowThis world was made in version 0.8.0 or older, and this is version dev",
    );
  });
  test("not while they say where the day begins: that lies over it, and the line goes by itself", async () => {
    const line = () => box.querySelector(".cod-room-older");
    const waits = { madeIn: "0.8.0 or older", run: runOf({ phase: "wait", until: 0 }) };
    await shows(headOf(waits));
    expect(parts().over).not.toEqual([]);
    expect(line()).toBeNull();
    draws(headOf({ ...waits, run: runOf({ phase: "day" }) }));
    expect(line()).not.toBeNull();
  });
  test("and who says where the day begins goes out of that when the owner has another version", async () => {
    const run = runOf({ phase: "wait", until: 0 });
    await shows(headOf({ run }));
    const maker = { generator: 19, release: "0.10.0" };
    draws(headOf({ run, map: toQuery({ ...defaults(), ...PLAIN }, { maker }) }));
    const why =
      "The owner plays version 0.10.0, and this page is version dev. Reload, or ask the owner to.";
    expect(parts()).toEqual({ map: [], over: [`div.cod-room-wait “${why}”`] });
  });
});

describe("the worker that made the city", () => {
  test("has another one beside it, that makes the lands for this picture", async () => {
    await shows(headOf());
    expect(page.view.shores.help).toBe(landHelper);
  });
  test("stays while they play, and keeps the city a while after they came in", async () => {
    worked.length = 0;
    await shows(headOf());
    wait(11_000);
    expect(worked).toEqual(["make"]);
    wait(1000);
    expect(worked).toEqual(["make", "keep"]);
  });
  test("on a phone it goes for the memory, and another one keeps the city and goes too", async () => {
    // That of the test before this one.
    vi.advanceTimersByTime(STAYS);
    worked.length = 0;
    touches = true;
    await shows(headOf());
    expect(worked).toEqual(["make", "gone"]);
    wait(12_000);
    expect(worked).toEqual(["make", "gone", "keep", "gone"]);
  });
});

describe("while they play", () => {
  test("free roam: the game, and nothing else", async () => {
    await shows(headOf());
    expect(parts()).toEqual({ map: [PLAY], over: [] });
  });
  test("a job, what it says by itself, and their own list, in this order", async () => {
    const job = { marks: [["goal", 0, 0]], raids: [], clues: [], work: null, loaded: 0 };
    await shows(headOf({ jobs: { ...NO_JOBS, now: JOB } }), {}, (me) => {
      Object.defineProperty(me, "job", { value: job, configurable: true });
      Object.defineProperty(me, "hits", { value: [HIT], configurable: true });
    });
    wait(400);
    wait(400);
    expect(parts().map).toEqual([
      PLAY,
      "section.cod-job “Snow Day”",
      "section.cod-job “Your hit list”",
      "aside.cod-buzzes “A message on your phone”",
    ]);
    expect(box.querySelector(".cod-buzzes b")?.textContent).toBe("Odd Jobs");
    click(".cod-buzzes button:last-child");
    expect(parts().map).toHaveLength(3);
  });
  test("a day begins, the quota is there, and the message about that goes before the one of a job", async () => {
    const run = runOf({ banked: 6000 });
    const job = { marks: [["goal", 0, 0]], raids: [], clues: [], work: null, loaded: 0 };
    await shows(headOf({ run, jobs: { ...NO_JOBS, now: JOB } }), {}, (me) => {
      Object.defineProperty(me, "job", { value: job, configurable: true });
    });
    wait(3500);
    wait(400);
    const phone = box.querySelectorAll(".cod-buzzes");
    expect([...phone].map((el) => el.querySelector("b")?.textContent)).toEqual(["Today"]);
    expect(parts().map.slice(-1)).toEqual(["p.cod-room-rule “Day 2 begins”"]);
    click(".cod-buzzes [data-does=yes]");
    expect(acts).toHaveBeenLastCalledWith({ type: "ready", on: true });
  });
  test("somebody puts friendly fire off: it says so once, below what happened in the city", async () => {
    await shows(headOf({ run: runOf() }));
    draws({ ...now.head, friendly: false } as Head, now.also);
    picture();
    expect(parts().map).toEqual([
      ...[PLAY, "p.cod-room-rule “Day 2 begins”", "p.cod-room-rule “Friendly fire is off”"],
    ]);
    // Another time it comes up again, so it is another one on the page.
    const rule = () => box.querySelector(".cod-room-rule:last-child");
    const first = rule();
    expect(first?.textContent).toBe("Friendly fire is offYou cannot hurt each other");
    draws({ ...now.head, friendly: true } as Head, now.also);
    picture();
    expect(rule()?.textContent).toBe("Friendly fire is onYou can hurt each other");
    expect(rule()).not.toBe(first);
    expect(first?.isConnected).toBe(false);
  });
  test("who called it a day takes that back on the card", async () => {
    await shows(headOf({ run: runOf({ banked: 6000, yes: ["ann"] }) }));
    wait(3500);
    wait(400);
    expect(box.querySelector(".cod-buzzes strong")?.textContent).toBe("You call it a day");
    const [back] = box.querySelectorAll<HTMLElement>(".cod-buzzes button");
    expect(back?.textContent).toBe("Not yet after all");
    act(() => back?.click());
    expect(acts.mock.calls).toEqual([[{ type: "ready", on: false }]]);
  });
  test("another day leaves an open phone open, at the same app", async () => {
    await shows(headOf({ run: runOf() }));
    apps();
    act(() =>
      [...box.querySelectorAll<HTMLElement>(".cod-apps button")]
        .find((b) => b.getAttribute("aria-label") === "Team")
        ?.click(),
    );
    const phone = box.querySelector(".cod-phone");
    expect(phone?.getAttribute("aria-label")).toBe("Team");
    draws({ ...now.head, run: runOf({ day: 3 }) } as Head, now.also);
    picture();
    expect(box.querySelector(".cod-phone")).toBe(phone);
    expect(phone?.getAttribute("aria-label")).toBe("Team");
  });
  test("somebody tells them about a job: only that, over the city", async () => {
    await shows(headOf());
    act(() => page.world?.talk?.("snow-day"));
    // As long as they stand there.
    Object.assign(page.world as World, { offers: () => "board" });
    picture();
    const { map, over } = parts();
    expect(map).toEqual([]);
    expect(over).toHaveLength(1);
    expect(over[0]).toMatch(/^section\.cod-talk/);
    // They walked away.
    Object.assign(page.world as World, { offers: () => null });
    picture();
    expect(parts()).toEqual({ map: [PLAY], over: [] });
  });
  test("they read how the last day went, and go on", async () => {
    await shows(headOf({ run: runOf({ report: REPORT as never }) }));
    act(() => page.world?.report?.());
    const { map, over } = parts();
    expect(map).toEqual(["p.cod-room-rule “Day 2 begins”"]);
    expect(over).toHaveLength(1);
    expect(over[0]).toMatch(/cod-night/);
  });
  test("the round is over", async () => {
    await shows(headOf(), { phase: "ended" } as Also);
    expect(parts().over).toHaveLength(1);
    expect(box.textContent).toContain("The round is over");
  });
});

describe("before a day, and at night", () => {
  test("they pick where it begins, with the city from above", async () => {
    await shows(headOf({ run: runOf({ phase: "wait", until: 0 }) }));
    const { map, over } = parts();
    expect(map).toEqual([]);
    expect(over).toHaveLength(1);
    expect(over[0]).toMatch(/cod-morning/);
  });
  test("who roams free picks that alone", async () => {
    await shows(headOf());
    Object.assign(page as unknown as object, { asks: true });
    picture();
    expect(parts().over[0]).toMatch(/cod-morning/);
  });
  test("in the safehouse: they walk around in it, with a line about the next day and none about jobs", async () => {
    home = true;
    await shows(headOf({ run: runOf({ phase: "night" }), jobs: { ...NO_JOBS, now: JOB } }));
    expect(parts()).toEqual({
      map: [PLAY, "section.cod-job “The next day”", "p.cod-room-rule “Day 2 done”"],
      over: [],
    });
  });
  test("in a city without one everybody reads the report, with the chat beside it", async () => {
    const run = runOf({ phase: "night", report: REPORT as never });
    await shows(headOf({ run }), { chat: CHAT });
    const { map, over } = parts();
    expect(map).toEqual(["p.cod-room-rule “Day 2 done”"]);
    expect(over).toHaveLength(1);
    expect(box.textContent).toContain("All that was said");
  });
  test("it is over: the last report", async () => {
    await shows(headOf({ run: runOf({ phase: "over", report: REPORT as never }) }));
    expect(parts().over).toHaveLength(1);
    expect(parts().over[0]).toMatch(/cod-night/);
  });
  test("the game is kept once every night, and as one that is over at the end", async () => {
    const saveDayEnd = vi.fn(async (_?: { ended?: boolean }) => {});
    keeps = { saveDayEnd };
    const goes = (more: Partial<Run>) => {
      draws({ ...now.head, run: runOf(more) } as Head, now.also);
      picture();
    };
    await shows(headOf({ run: runOf() }));
    goes({ phase: "wait", until: 0 });
    expect(saveDayEnd).not.toHaveBeenCalled();
    const report = REPORT as never;
    goes({ phase: "night", report });
    goes({ phase: "night", report, yes: ["bo"] });
    expect(saveDayEnd.mock.calls).toEqual([[{ ended: false }]]);
    goes({ day: 3 });
    expect(saveDayEnd).toHaveBeenCalledTimes(1);
    goes({ day: 3, phase: "night", report });
    expect(saveDayEnd).toHaveBeenCalledTimes(2);
    goes({ day: 4 });
    goes({ day: 4, phase: "over", report });
    goes({ day: 4, phase: "over", report, yes: ["bo"] });
    expect(saveDayEnd.mock.calls.slice(1)).toEqual([[{ ended: false }], [{ ended: true }]]);
  });
});

describe("when they come in late, and when two things want the screen at once", () => {
  const night = { phase: "night", report: REPORT as never } as const;
  const keeper = () => {
    const saveDayEnd = vi.fn(async (_?: { ended?: boolean }) => {});
    keeps = { saveDayEnd };
    return saveDayEnd;
  };
  const talks = () => {
    Object.assign(page.world as World, { offers: () => "board" });
    act(() => page.world?.talk?.("board"));
  };
  test("after a reload at night the game is kept once, also in a city without a safehouse", async () => {
    const saves = keeper();
    await shows(headOf({ run: runOf(night) }));
    picture();
    wait(1000);
    expect(parts().over[0]).toMatch(/cod-night/);
    expect(saves.mock.calls).toEqual([[{ ended: false }]]);
  });
  test("and that does not wait for the city", async () => {
    const saves = keeper();
    makes = "nothing";
    await shows(headOf({ run: runOf(night) }));
    expect(saves).toHaveBeenCalledTimes(1);
  });
  test("what they were told goes away while the next city is made", async () => {
    home = true;
    await shows(headOf({ run: runOf(night) }));
    expect(parts().map).toContain("p.cod-room-rule “Day 2 done”");
    makes = "nothing";
    const map = toQuery({ ...defaults(), ...PLAIN, seed: "the next one" });
    draws({ ...now.head, map } as Head, now.also);
    expect(parts()).toEqual({ map: [], over: ["div.cod-room-wait “Building the city”"] });
  });
  test("when it is over they see the last report, also before the city is there", async () => {
    makes = "nothing";
    await shows(headOf({ run: runOf({ phase: "over", report: REPORT as never }) }));
    expect(parts().over.some((name) => name.includes("cod-night"))).toBe(true);
  });
  test("friendly fire that changed before they came in is no news", async () => {
    enters = false;
    await shows(headOf());
    draws({ ...now.head, friendly: false } as Head, now.also);
    enters = true;
    picture();
    picture();
    expect(parts().map).toEqual([PLAY]);
  });
  test("what somebody says about a job lies on top of the report", async () => {
    await shows(headOf({ run: runOf({ report: REPORT as never }) }));
    talks();
    act(() => page.world?.report?.());
    expect(parts().over.map((name) => /cod-(\w+)/.exec(name)?.[1])).toEqual(["night", "talk"]);
  });
  test("nobody talks about a job over the report at night, or while they pick where to begin", async () => {
    await shows(headOf({ run: runOf(night) }));
    talks();
    expect(parts().over).toHaveLength(1);
    expect(parts().over[0]).toMatch(/cod-night/);
    draws({ ...now.head, run: null } as Head, now.also);
    Object.assign(page as unknown as object, { asks: true });
    picture();
    act(() => page.world?.talk?.("board"));
    expect(parts().over).toHaveLength(1);
    expect(parts().over[0]).toMatch(/cod-morning/);
  });
});

describe("what each part of the screen is handed, and what it says back", () => {
  const button = (text: string, where = "") =>
    [...box.querySelectorAll<HTMLButtonElement>(`${where} button`)].find((b) =>
      b.textContent?.startsWith(text),
    );
  const press = (text: string, where?: string) => act(() => button(text, where)?.click());
  const said = () => acts.mock.calls.map(([action]) => action);
  const FILM: JobNow = { ...JOB, id: "reality-check", step: "film", crew: ["ann", "bo"] };
  const sight = {
    ...{ marks: [["goal", 0, 0]], raids: [], clues: [], work: null, loaded: 0, said: null },
    ...{ carries: false, step: null },
  };
  const talks = (what: "board" | "snow-day") => {
    Object.assign(page.world as World, { offers: () => what });
    act(() => page.world?.talk?.(what));
  };

  test("the line of a job has everybody's own name, and the message on the phone says you", async () => {
    await shows(headOf({ jobs: { ...NO_JOBS, now: FILM } }), {}, (me) => {
      Object.defineProperty(me, "job", { value: sight, configurable: true });
    });
    wait(400);
    expect(box.querySelector("section.cod-job strong")?.textContent).toBe(
      "Keep Ann in the picture",
    );
    expect(box.querySelector(".cod-buzzes strong")?.textContent).toBe("Keep you in the picture");
    expect(box.querySelector(".cod-buzzes span")?.textContent).toBe("Reality Check");
    const mark = vi.fn();
    Object.assign(page.world as World, { mark });
    press("Set a waypoint", ".cod-buzzes");
    expect(mark).toHaveBeenCalledWith({ name: "Reality Check", x: 0, y: 0, job: "goal" });
    expect(box.querySelector(".cod-buzzes")).toBeNull();
  });
  test("the line of a job that asks counts who is connected, and lets them in", async () => {
    const asks: JobNow = { ...JOB, phase: "asks", until: NOW + 20 };
    await shows(headOf({ jobs: { ...NO_JOBS, now: asks } }));
    expect(box.querySelector("section.cod-job")?.textContent).toContain("1 of 2 are in, 20 s");
    press("Never mind", "section.cod-job");
    expect(said()).toEqual([{ type: "job", id: "snow-day", what: "leave" }]);
  });
  test("who tells about a job: they say yes, and it goes away", async () => {
    await shows(headOf());
    talks("snow-day");
    expect([...box.querySelectorAll(".cod-talk h3")].map((h) => h.textContent)).toEqual([
      "Snow Day",
    ]);
    press("Ask who is in", ".cod-talk");
    expect(said()).toEqual([{ type: "job", id: "snow-day", what: "join" }]);
    expect(box.querySelector(".cod-talk")).toBeNull();
  });
  test("who takes that back stays there, and Back only puts it away", async () => {
    const asks: JobNow = { ...JOB, phase: "asks", crew: ["ann", "bo"] };
    await shows(headOf({ jobs: { ...NO_JOBS, now: asks } }));
    talks("snow-day");
    expect(box.querySelector(".cod-talk")?.textContent).toContain("In it: You, Bo (2 of 2)");
    press("Leave the job", ".cod-talk");
    expect(said()).toEqual([{ type: "job", id: "snow-day", what: "leave" }]);
    expect(box.querySelector(".cod-talk")).not.toBeNull();
    press("Back", ".cod-talk");
    expect(box.querySelector(".cod-talk")).toBeNull();
    expect(said()).toHaveLength(1);
  });
  test("what they say stays the same one on the page while the city goes on, so nobody loses where they were", async () => {
    await shows(headOf());
    talks("snow-day");
    const talk = box.querySelector(".cod-talk");
    expect(talk).not.toBeNull();
    expect(document.activeElement).toBe(talk);
    const back = button("Back", ".cod-talk");
    act(() => back?.focus());
    draws({ ...now.head, friendly: false } as Head);
    wait(400);
    expect(box.querySelector(".cod-talk")).toBe(talk);
    expect(document.activeElement).toBe(back);
  });
  test("the table in a safehouse has all jobs of the day, and at night those of tomorrow", async () => {
    const titles = () => [...box.querySelectorAll(".cod-talk h3")].map((h) => h.textContent);
    const names = (day: number, police = true) =>
      cardsOf(city.code, day, police).map((id) => JOBS[id].name);
    home = true;
    await shows(headOf({ run: runOf(), jobs: { ...NO_JOBS, done: ["snow-day"] } }));
    talks("board");
    expect(titles()).toEqual(names(2));
    draws({ ...now.head, run: runOf({ phase: "night" }) } as Head);
    talks("board");
    expect(titles()).toEqual(names(3));
    expect(box.querySelector(".cod-talk")?.textContent).toContain("These are for tomorrow");
    draws({ ...now.head, police: "off" } as Head);
    expect(titles()).toEqual(names(3, false));
    // With another city tomorrow nobody knows.
    draws({ ...now.head, dice: { nr: 1 } } as unknown as Head);
    expect(titles()).toEqual([]);
    expect(box.querySelector(".cod-talk")?.textContent).toContain("Nobody knows what there is");
  });
  test("another day puts the talk and the report away", async () => {
    await shows(headOf({ run: runOf({ report: REPORT as never }) }));
    talks("board");
    act(() => page.world?.report?.());
    expect(parts().over).toHaveLength(2);
    draws({ ...now.head, run: runOf({ day: 3, report: REPORT as never }) } as Head);
    picture();
    expect(parts().over).toEqual([]);
  });

  const ROWS = [
    { ...noTally(), id: "bo", name: "Bo", earned: 500 },
    { ...noTally(), id: "gone", name: "Cy", earned: 200 },
  ];
  test("the report they read by day: with a way back, without the chat, everybody in their colour", async () => {
    const report = { ...REPORT, rows: ROWS } as never;
    await shows(headOf({ run: runOf({ report }) }), { chat: CHAT });
    act(() => page.world?.report?.());
    const night = box.querySelector(".cod-night") as HTMLElement;
    expect(night.textContent).not.toContain("All that was said");
    const bars = [...night.querySelectorAll<HTMLElement>("li > i:last-child")];
    const rgb = (i: number) => `rgb(${(COLOURS[i] ?? []).join(", ")})`;
    expect(bars.map((el) => el.style.background)).toEqual([rgb(1), "rgb(196, 184, 212)"]);
    press("Back", ".cod-night");
    expect(parts()).toEqual({ map: [PLAY, "p.cod-room-rule “Day 2 begins”"], over: [] });
  });
  test("the report at night: they say that they are ready, and the owner goes on without who is not", async () => {
    const report = REPORT as never;
    const night = { phase: "night", since: NOW - 100, report } as const;
    await shows(headOf({ run: runOf(night) }));
    expect(button("Back", ".cod-night")).toBeUndefined();
    expect(box.querySelector(".cod-night")?.textContent).toContain("Waiting for Bo");
    // It counts on from the day of the report.
    press("Ready for day 2");
    expect(said()).toEqual([{ type: "ready", on: true }]);
    draws({ ...now.head, run: runOf({ ...night, yes: ["ann"] }) } as Head);
    wait(500);
    press("Not ready");
    press("Begin without them");
    expect(said().slice(1)).toEqual([{ type: "ready", on: false }, { type: "go" }]);
    // Of a guest nobody asks that.
    draws(now.head, { isOwner: false });
    expect(button("Begin without them")).toBeUndefined();
  });
  test("the report at night with Random: another city, that has to be made first", async () => {
    const night: Partial<Run> = { phase: "night", report: REPORT as never, yes: ["bo"] };
    const dice = (nr: number) => ({ nr }) as never;
    await shows(headOf({ run: runOf(night), dice: dice(3) }));
    expect(box.querySelector(".cod-night")?.textContent).toContain("in another city");
    draws({ ...now.head, dice: dice(1) } as Head);
    const ready = button("Making the city", ".cod-night");
    expect([ready?.textContent, ready?.disabled]).toEqual(["Making the city… 0%", true]);
  });
  test("it is over: only the owner begins another run", async () => {
    const backToLobby = vi.fn(async () => {});
    const head = headOf({ run: runOf({ phase: "over", report: REPORT as never }) });
    await shows(head, { backToLobby });
    press("New run");
    expect(backToLobby).toHaveBeenCalledTimes(1);
    draws(now.head, { isOwner: false });
    expect(box.querySelector(".cod-night")?.textContent).toContain("The owner can begin");
  });
  test("the line at night: who still has to come, and the owner can go on without them", async () => {
    home = true;
    const night = { phase: "night", since: NOW - 100, until: 0 } as const;
    await shows(headOf({ run: runOf(night) }));
    expect(box.querySelector("section.cod-job")?.textContent).toContain("Waiting for you and Bo");
    wait(500);
    press("Begin without them", "section.cod-job");
    expect(said()).toEqual([{ type: "go" }]);
    draws(now.head, { isOwner: false });
    expect(button("Begin without them")).toBeUndefined();
    draws({ ...now.head, dice: { nr: 1 } } as unknown as Head);
    expect(box.querySelector("section.cod-job")?.textContent).toContain("Making the city of");
  });
  test("where the day begins is a vote, and it waits for who is not there yet", async () => {
    await shows(headOf({ run: runOf({ phase: "wait", until: 0, picks: { bo: 0 } }) }));
    const morning = box.querySelector(".cod-morning") as HTMLElement;
    // Only for them, and not for who plays here.
    const says = [...morning.querySelectorAll("p")].map((p) => p.textContent);
    expect(says).toContain("Waiting for Bo");
    const homes = [...morning.querySelectorAll<HTMLElement>(".cod-home")];
    expect(homes.length).toBeGreaterThan(1);
    const [first] = homes;
    expect(first?.querySelector("i")?.style.background).toBe(
      `rgb(${(COLOURS[1] ?? []).join(", ")})`,
    );
    act(() => homes[1]?.click());
    expect(said()).toEqual([{ type: "pick", place: 1 }]);
    const mate = vi.spyOn(page, "mate").mockReturnValue({} as never);
    draws(now.head, now.also);
    expect(morning.textContent).toContain("Most votes wins");
    mate.mockRestore();
  });
  test("who roams free comes in at the one they tap, at the place of their seat", async () => {
    await shows(headOf(), { me: "bo" } as Also);
    Object.assign(page as unknown as object, { asks: true });
    picture();
    const begins = vi.spyOn(page, "begin").mockImplementation(() => {
      Object.assign(page as unknown as object, { asks: false });
    });
    act(() => box.querySelectorAll<HTMLElement>(".cod-home")[1]?.click());
    press("Begin here");
    expect(begins).toHaveBeenCalledWith(1, 1);
    expect(parts()).toEqual({ map: [PLAY], over: [] });
    expect(said()).toEqual([]);
  });
  test("what happens in the city is said by name, and it stays while something lies over the game", async () => {
    await shows(headOf({ run: runOf({ report: REPORT as never }) }));
    const news = () => box.querySelector(".cod-room-rule")?.textContent;
    act(() => page.onNews?.({ k: "banked", by: "bo", much: 700 }));
    expect(news()).toBe("Bo brought $700 to the bank$5,000 to go");
    act(() => page.onNews?.({ k: "banked", by: "ann", much: 50 }));
    expect(news()).toBe("You brought $50 to the bank$5,000 to go");
    act(() => page.world?.report?.());
    expect(parts().map).toEqual(["p.cod-room-rule “You brought $50 to the bank”"]);
  });
});

describe("the apps on the phone", () => {
  const OWN = ["Map", "Navigate", "Transit", "Radio"];
  const ROOM = ["Odd Jobs", "Hit List", "Wanted", "Stats", "Team"];
  test("free roam, for the owner", async () => {
    await shows(headOf());
    expect(apps()).toEqual({ all: [...OWN, ...ROOM, "Settings"], quit: "Save and quit" });
  });
  test("with days, a chat and a site that takes reports, for a guest", async () => {
    await shows(headOf({ run: runOf() }), { isOwner: false, chat: CHAT, feedback: true });
    expect(apps()).toEqual({
      all: [...OWN, "Today", ...ROOM, "Chat", "Settings", "Feedback"],
      quit: "Quit",
    });
  });
  test("what is new: the quota, a job that somebody wants to do, and messages", async () => {
    const said = ["1", "2", "3"].map((id) => ({ id, from: id === "3" ? "ann" : "bo", at: 5 }));
    const chat = { ...CHAT, messages: { subscribe: () => () => {}, getSnapshot: () => said } };
    const asks: JobNow = { ...JOB, phase: "asks", crew: ["bo"] };
    const head = headOf({ run: runOf({ banked: 6000 }), jobs: { ...NO_JOBS, now: asks } });
    await shows(head, { chat } as unknown as Also);
    wait(3500);
    expect(box.querySelector(".cod-clock .cod-news")?.textContent).toBe("4 new");
    const { all } = apps();
    expect(all.filter((name) => name?.includes("new"))).toEqual([
      ...["Today, 1 new", "Odd Jobs, 1 new", "Chat, 2 new"],
    ]);
  });
  test("nothing new about a job that they are in themselves", async () => {
    const asks = { ...JOB, phase: "asks" } as const;
    await shows(headOf({ jobs: { ...NO_JOBS, now: asks } }));
    expect(apps().all).toContain("Odd Jobs");
  });
  /** Opens an app, says what its screen has as a title, and what is on it. */
  const opens = (name: string) => {
    const at = [...box.querySelectorAll<HTMLElement>(".cod-apps button")].find((b) =>
      b.getAttribute("aria-label")?.startsWith(name),
    );
    act(() => at?.click());
    const app = box.querySelector<HTMLElement>(".cod-app");
    const title = box.querySelector(".cod-phone")?.getAttribute("aria-label");
    const text = app?.textContent ?? "";
    click(".cod-phone-bar button");
    return `${app?.dataset.app}, ${title}: ${text.slice(0, 40)}`;
  };
  test("what is on each of them", async () => {
    await shows(headOf({ run: runOf() }), { chat: CHAT });
    apps();
    expect(["Today", "Hit List", "Wanted", "Stats", "Team", "Chat"].map(opens)).toEqual([
      "today, Today: Day 26:40until 23:00In the bank today$0Q",
      "hits, Hit List: Nothing yet. Look again in a moment.",
      "wanted, Wanted: Nobody wants anything now. Look again in",
      "stats, Stats: One moment",
      "team, Team: AnnYouBo",
      "chat, Chat: All that was said",
    ]);
  });
  test("the settings, and the screens behind them", async () => {
    await shows(headOf());
    apps();
    expect(opens("Settings")).toMatch(/^settings, Settings: Sound/);
    const more = () => [...box.querySelectorAll<HTMLElement>(".cod-app-next")];
    const enter = () =>
      act(() =>
        [...box.querySelectorAll<HTMLElement>(".cod-apps button")]
          .find((b) => b.getAttribute("aria-label") === "Settings")
          ?.click(),
      );
    enter();
    const titles = more().map((_, k) => {
      act(() => more()[k]?.click());
      const title = box.querySelector(".cod-phone")?.getAttribute("aria-label");
      const { app } = box.querySelector<HTMLElement>(".cod-app")?.dataset ?? {};
      // One screen back is the settings again, and not all of the apps.
      click(".cod-phone-bar button");
      expect(box.querySelector(".cod-phone")?.getAttribute("aria-label")).toBe("Settings");
      return `${app}: ${title}`;
    });
    expect(titles).toEqual([
      "graphics: Graphics",
      "comfort: Easier to play",
      "steer: Steering",
      "keys: Your own keys",
      "pad: Controller",
    ]);
  });
  /** Opens the phone and this app on it, or a screen behind the settings. */
  const goes = (name: string, more?: string) => {
    if (!box.querySelector(".cod-phone")) click(".cod-clock");
    if (box.querySelector(".cod-app")) click(".cod-phone-bar button");
    const tile = [...box.querySelectorAll<HTMLElement>(".cod-apps button")].find((b) =>
      b.getAttribute("aria-label")?.startsWith(name),
    );
    act(() => tile?.click());
    const next = [...box.querySelectorAll<HTMLElement>(".cod-app-next")].find((b) =>
      b.querySelector("strong")?.textContent?.startsWith(more ?? "nothing"),
    );
    if (more) act(() => next?.click());
    return box.querySelector(".cod-app") as HTMLElement;
  };
  const away = (id: string) => ["ann", "bo"].map((one) => ({ id: one, connected: one !== id }));

  test("the jobs know everybody by name, and themselves as You", async () => {
    const crew = { ...JOB, crew: ["ann", "bo", "cy"] };
    await shows(headOf({ jobs: { ...NO_JOBS, now: crew } }));
    expect(goes("Odd Jobs").textContent).toContain("In it: You, Bo, Somebody");
  });
  test("the jobs only count who is connected", async () => {
    const asks: JobNow = { ...JOB, phase: "asks", crew: ["bo"] };
    const head = headOf({ jobs: { ...NO_JOBS, now: asks } });
    await shows(head);
    expect(goes("Odd Jobs").textContent).toContain("(1 of 2)");
    draws(now.head, { players: away("bo") } as unknown as Also);
    expect(box.querySelector(".cod-app")?.textContent).toContain("(1 of 1)");
    // Somebody of whom nothing is known here is there.
    draws(now.head, { players: [] } as unknown as Also);
    expect(box.querySelector(".cod-app")?.textContent).toContain("(1 of 2)");
    click(".cod-app article[data-on] button");
    expect(acts).toHaveBeenLastCalledWith({ type: "job", id: "snow-day", what: "join" });
  });
  test("the jobs of today are other ones than those of another day, or without the police", async () => {
    const titles = () => [...goes("Odd Jobs").querySelectorAll("h3")].map((h) => h.textContent);
    await shows(headOf({ run: runOf({ day: 2 }) }));
    const second = titles();
    draws({ ...now.head, run: runOf({ day: 3 }) } as Head);
    const third = titles();
    expect([second.length, third.length]).toEqual([
      ...[cardsOf(city.code, 2, true).length, cardsOf(city.code, 3, true).length],
    ]);
    const names = (day: number, police: boolean) =>
      cardsOf(city.code, day, police).map((id) => JOBS[id].name);
    expect([second, third]).toEqual([names(2, true), names(3, true)]);
    draws({ ...now.head, police: "off" } as Head);
    expect(titles()).toEqual(names(3, false));
  });
  test("a job that sends them somewhere is new on the phone until they read it", async () => {
    const job = { marks: [["goal", 0, 0]], raids: [], clues: [], work: null, loaded: 0 };
    await shows(headOf({ jobs: { ...NO_JOBS, now: JOB } }), {}, (me) => {
      Object.defineProperty(me, "job", { value: { ...job, said: null }, configurable: true });
    });
    wait(400);
    expect(apps().all).toContain("Odd Jobs, 1 new");
    expect(goes("Odd Jobs").querySelector(".cod-job-next")).not.toBeNull();
    click(".cod-phone-bar button");
    expect(box.querySelector(".cod-apps")?.textContent).not.toContain("new");
  });
  test("Today counts who is connected and wants to end the day, and sends what they say", async () => {
    const run = runOf({ banked: 6000, yes: ["bo"] });
    await shows(headOf({ run }));
    expect(goes("Today").textContent).toContain("1 of 2 want to end the day");
    click(".cod-today button");
    expect(acts).toHaveBeenLastCalledWith({ type: "ready", on: true });
    draws(
      { ...now.head, run: { ...run, yes: ["ann"] } } as Head,
      {
        players: away("bo"),
      } as unknown as Also,
    );
    expect(box.querySelector(".cod-today button")?.textContent).toBe("No, not yet");
  });
  test("what is new in Today is read when they open it", async () => {
    await shows(headOf({ run: runOf({ banked: 6000 }) }));
    wait(3500);
    expect(apps().all).toContain("Today, 1 new");
    goes("Today");
    click(".cod-phone-bar button");
    expect(box.querySelector(".cod-apps")?.textContent).not.toContain("new");
  });
  test("messages are read when they open the chat", async () => {
    const said = [{ id: "1", from: "bo", at: 5 }];
    const chat = { ...CHAT, messages: { subscribe: () => () => {}, getSnapshot: () => said } };
    await shows(headOf(), { chat } as unknown as Also);
    expect(apps().all).toContain("Chat, 1 new");
    goes("Chat");
    click(".cod-phone-bar button");
    expect(box.querySelector(".cod-apps")?.textContent).not.toContain("new");
  });
  test("their own list is that of this player, and says when there are new ones", async () => {
    const done = { ...HIT, state: "done" } as const;
    const hits = { ann: { nr: 1, hits: [done] }, bo: { nr: 1, hits: [{ ...HIT, pays: 77 }] } };
    await shows(headOf({ hits }));
    expect(goes("Hit List").textContent).toContain("New ones in a minute");
    draws({ ...now.head, run: runOf() } as Head);
    expect(goes("Hit List").textContent).toContain("New ones in the morning");
    expect(box.querySelector(".cod-app")?.textContent).toContain("$50");
  });
  test("cars that are wanted pay more after a better deal, and it leads them there", async () => {
    const car = { name: "merrow", colour: [1, 2, 3], price: 1000, area: "Mint Row", sold: false };
    const wanted = { nr: 1, cars: [{ ...car, x: 10, y: 20 }] } as unknown as Head["wanted"];
    await shows(headOf({ wanted }));
    expect(goes("Wanted").textContent).toContain("$1,000");
    const { ups } = runOf();
    draws({ ...now.head, run: runOf({ ups: { ...ups, cars: 1 } }) } as Head);
    const more = goes("Wanted").textContent ?? "";
    expect(more).toContain(`$${raised(1000, 1).toLocaleString("en")}`);
    expect(more).not.toContain("$1,000");
    const lead = vi.fn();
    Object.assign(page.world as World, { lead });
    click(".cod-app article button");
    // It goes there, and the phone goes away.
    expect(box.querySelector(".cod-phone")).toBeNull();
    wait(150);
    expect(box.querySelector(".cod-going")?.textContent).toContain("around here");
  });
  test("the team: who is not here now, and who they are themselves", async () => {
    await shows(headOf(), { players: away("bo") } as unknown as Also);
    const rows = [...goes("Team").querySelectorAll("li")];
    expect(rows.map((li) => li.textContent)).toEqual(["AnnYou", "BoAway"]);
    expect(rows.map((li) => li.getAttribute("data-away"))).toEqual([null, "true"]);
    // The dot before their name has the colour of their seat, as on the map.
    const dots = rows.map((li) => li.querySelector("i")?.style.background);
    expect(dots).toEqual([0, 1].map((i) => `rgb(${(COLOURS[i] ?? []).join(", ")})`));
    expect(dots[0]).not.toBe(dots[1]);
  });
  test("every tile has its own colour and picture", async () => {
    await shows(headOf({ run: runOf() }), { chat: CHAT, feedback: true });
    apps();
    const tiles = [...box.querySelectorAll<HTMLElement>(".cod-apps button")].map((b) => {
      const d = b.querySelector("svg path")?.getAttribute("d") ?? "";
      return [b.getAttribute("aria-label"), b.querySelector("i")?.style.background, d.slice(0, 18)];
    });
    // Written out: the numbers are those of the colour, and the last one is how its picture begins.
    expect(tiles).toEqual([
      ["Map", "rgb(240, 195, 60)", "M8.500 2.500 15.50"],
      ["Navigate", "rgb(255, 92, 200)", "M22 2 1.500 10.300"],
      ["Transit", "rgb(255, 159, 67)", "M7 1.500h10a3 3 0 "],
      ["Radio", "rgb(255, 159, 208)", "M8 4.500v10.300a3."],
      ["Today", "rgb(255, 199, 106)", "M12 1.500 22.500 7"],
      ["Odd Jobs", "rgb(255, 214, 92)", "M1 5.500h13.500V17"],
      ["Hit List", "rgb(255, 139, 124)", "M10.700 1h2.600v3."],
      ["Wanted", "rgb(143, 224, 154)", "M1.500 1.500h6v2.5"],
      ["Stats", "rgb(232, 220, 192)", "M4 1.500h16v21l-2."],
      ["Team", "rgb(111, 191, 82)", "M7.5 4a3 3 0 1 1 0"],
      ["Chat", "rgb(79, 220, 255)", "M2.500 3.500h19V17"],
      ["Settings", "rgb(165, 163, 179)", "M10.300 1.500h3.40"],
      ["Feedback", "rgb(255, 157, 122)", "M1.500 4.500h21v2."],
    ]);
  });
  test("feedback has the form, that keeps what they write, and the phone goes away when that is done", async () => {
    // The check that they are no robot is there at once, and the server gives the report a number.
    const turnstile = {
      render(_: HTMLElement, own: { callback(token: string): void }) {
        own.callback("token");
        return "1";
      },
      ...{ reset() {}, remove() {} },
    };
    vi.stubGlobal("turnstile", turnstile);
    const { fetch } = globalThis;
    vi.stubGlobal("fetch", async (url: string) =>
      Response.json(String(url).endsWith("/report") ? { number: 7 } : { siteKey: "key" }),
    );
    const shot = vi.spyOn(RoomPage.prototype, "picture").mockReturnValue(null as never);
    const settles = async () => {
      for (let i = 0; i < 20; i++) await act(async () => {});
    };
    await shows(headOf(), { feedback: true });
    const form = goes("Feedback").querySelector("form.fb") as HTMLFormElement;
    await settles();
    const text = form.querySelector("textarea") as HTMLTextAreaElement;
    const { set } = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value") ?? {};
    act(() => {
      set?.call(text, "It is fun");
      text.dispatchEvent(new Event("input", { bubbles: true }));
    });
    // A day begins while they write: it is still the same field, with the same words in it.
    draws({ ...now.head, run: runOf() } as Head, now.also);
    wait(400);
    expect(box.querySelector(".cod-app textarea")).toBe(text);
    expect(text.value).toBe("It is fun");
    act(() => form.requestSubmit());
    await settles();
    expect(box.querySelector(".cod-app")?.textContent).toContain("It is number 7");
    click(".cod-app .fb-send");
    expect(box.querySelector(".cod-phone")).toBeNull();
    shot.mockRestore();
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("turnstile", undefined);
  });
  test("their own keys only have what is on this phone", async () => {
    const names = () => [...goes("Settings", "Your own keys").querySelectorAll("li > span")];
    const has = (does: Does) => names().some((el) => el.textContent === DOES[does].name);
    await shows(headOf());
    expect([has("today"), has("chat"), has("map")]).toEqual([false, false, true]);
    draws({ ...now.head, run: runOf() } as Head);
    expect([has("today"), has("chat"), has("map")]).toEqual([true, false, true]);
    draws(headOf({ map: now.head.map }), { chat: CHAT });
    expect([has("today"), has("chat"), has("map")]).toEqual([false, true, true]);
  });
  test("the settings change what they say they do", async () => {
    await shows(headOf());
    const tick = (id: string) => click(`#${id}`);
    const isOn = (id: string) => (box.querySelector(`#${id}`) as HTMLInputElement).checked;
    goes("Settings");
    tick("cod-friendly");
    expect(acts).toHaveBeenLastCalledWith({ type: "friendly", on: false });
    expect(box.querySelector(".cod-app")?.textContent).toContain("You can hurt each other");
    draws({ ...now.head, friendly: false } as Head);
    expect(isOn("cod-friendly")).toBe(false);
    expect(box.querySelector(".cod-app")?.textContent).toContain("You cannot hurt each other");
    const minutes = [...box.querySelectorAll<HTMLInputElement>("[name=cod-wait]")];
    expect(minutes.map((el) => el.checked)).toEqual(WAITS.map((n) => n === 5));
    act(() => minutes[0]?.click());
    expect(acts).toHaveBeenLastCalledWith({ type: "wait", minutes: WAITS[0] });
    expect([isOn("cod-flashes"), page.flashes]).toEqual([true, true]);
    tick("cod-flashes");
    expect([isOn("cod-flashes"), page.flashes]).toEqual([false, false]);
    // How loud it is only counts with the sound on.
    const loud = () => box.querySelectorAll(".cod-app input[type=range]").length;
    const before = loud();
    expect(before).toBeGreaterThan(0);
    tick("cod-sound");
    expect(loud()).toBe(0);
    tick("cod-sound");
    expect(loud()).toBe(before);
  });
  test("the way out leaves, after two taps", async () => {
    const leave = vi.fn(async () => {});
    await shows(headOf(), { leave });
    apps();
    click(".cod-quit");
    expect(leave).not.toHaveBeenCalled();
    click(".cod-quit");
    expect(leave).toHaveBeenCalledTimes(1);
    await act(async () => {});
  });
  test("only the owner ends the round, and says how long the others wait", async () => {
    const texts = () =>
      [...box.querySelectorAll(".cod-app button, .cod-app legend")].map((b) => b.textContent);
    await shows(headOf());
    apps();
    act(() => [...box.querySelectorAll<HTMLElement>(".cod-apps button")].at(-1)?.click());
    expect(texts()).toContain("End this round");
    expect(texts()).toContain("They wait for you");
    act(() => root.unmount());
    box.remove();
    page = undefined as never;
    await shows(headOf(), { isOwner: false });
    apps();
    act(() => [...box.querySelectorAll<HTMLElement>(".cod-apps button")].at(-1)?.click());
    expect(texts()).not.toContain("End this round");
    expect(texts()).not.toContain("They wait for you");
    expect(box.querySelector(".cod-app-rule")?.textContent).toContain("Friendly fire is on");
    draws({ ...now.head, friendly: false } as Head, now.also);
    expect(box.querySelector(".cod-app-rule")?.textContent).toContain("Friendly fire is off");
  });
  test("only the map lays the phone on its side, and with fingers nobody picks how good the picture is", async () => {
    touches = true;
    await shows(headOf());
    const wide = () => box.querySelector(".cod-phone")?.getAttribute("data-wide");
    goes("Map");
    expect(wide()).toBe("true");
    const rows = [...goes("Settings").querySelectorAll(".cod-app-next strong")];
    expect(wide()).toBeNull();
    expect(rows.map((el) => el.textContent)).toEqual([
      ...["Easier to play", "Steering", "Your own keys", "Controller"],
    ]);
  });
  test("who is connected goes by who it is, also with three", async () => {
    const seats = ["ann", "bo", "cy"];
    const players = seats.map((id) => ({ id, connected: id !== "cy" }));
    const head = headOf({ run: runOf({ banked: 6000, yes: ["cy"] }) });
    await shows(head, { seats, players } as unknown as Also);
    expect(goes("Today").textContent).toContain("0 of 2 want to end the day");
  });
  test("in a test version the cheats come last, and both lists behind them lead back there", async () => {
    // It is decided when that file loads, so here it loads once more, as in a test version.
    vi.stubEnv("NEXT_PUBLIC_TEST_TOOLS", "1");
    const files: Record<string, () => Promise<object>> = import.meta.glob(
      ["../designer/apps/cheats.tsx"],
      { query: "tools" },
    ) as never;
    const tools = (await Object.values(files)[0]?.()) as Record<
      string,
      (typeof CHEAT_APPS)[number]
    >;
    vi.unstubAllEnvs();
    const before = CHEAT_APPS.map((app) => ({ ...app }));
    for (const app of CHEAT_APPS) {
      const own = Object.values(tools).find((one) => one.id === app.id);
      Object.assign(app, { there: own?.there, Screen: own?.Screen });
    }
    try {
      await shows(headOf(), { feedback: true });
      expect(apps().all).toEqual([...OWN, ...ROOM, "Settings", "Feedback", "Cheats"]);
      /** The code of each screen only loads when it opens. */
      const loads = () => act(async () => void (await vi.dynamicImportSettled()));
      goes("Cheats");
      await loads();
      const title = () => box.querySelector(".cod-phone")?.getAttribute("aria-label");
      const behind = (name: string) => {
        const all = [...box.querySelectorAll<HTMLElement>(".cod-app-main")];
        act(() => all.find((b) => b.textContent === name)?.click());
      };
      const what = { Teleport: "input", "Every sound": ".cod-sounds" };
      for (const [name, has] of Object.entries(what)) {
        behind(name);
        await loads();
        expect(title()).toBe(name);
        expect(box.querySelector(`.cod-app ${has}`), name).not.toBeNull();
        click(".cod-phone-bar button");
        expect(title()).toBe("Cheats");
      }
      click(".cod-phone-bar button");
      expect(title()).toBe("Phone");
    } finally {
      for (const [k, app] of CHEAT_APPS.entries()) Object.assign(app, before[k]);
    }
  });
});
