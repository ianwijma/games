// @vitest-environment jsdom
/**
 * Where a day begins: the map of the whole city with a number for every safehouse, what somebody says by tapping one, and where the numbers
 * and the friends stand on it. It is a small city with two safehouses. The map itself is not drawn, and a metre on it is always as many
 * pixels here. A code for the whole HTML of each state is stored in `hud-morning.json`.
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { BigMap } from "../../draw/bigmap";
import { plainCanvas } from "../../draw/testcard";
import { testCity } from "../../level/testcity";
import type { City } from "../../map/types";
import { homesOf } from "../../play/homes";
import type { World } from "../../play/world";
import type { RoomPage } from "../../room/page";
import { HOMES, twoHomes } from "../../room/testday";
import { Morning } from "./hud-morning";
import pins from "./hud-morning.json";
import { colour, onScreen, people, runOf } from "./testscreen";

const screen = onScreen();
const { draws, wait, texts, button, press } = screen;
const holds = (what: string) => {
  expect(Object.keys(pins)).toContain(what);
  expect(screen.code(), what).toBe((pins as Record<string, number>)[what]);
};

/** The city from above: how big it is on the page, and every picture that was asked for. */
let size: [number, number] = [800, 600];
const pictures: { wide: number; high: number; dense: number; camera: BigMap["camera"] }[] = [];
/** What else the map was told to draw: who plays, their pins, and whether the lines of trams are on it. */
let told: unknown[] = [];
/** What is watched for another size. */
let watched: unknown = null;
/** There is more to come, so the next picture comes at once. */
let more = false;
const frames = new Map<number, FrameRequestCallback>();
/** One picture of the browser, so late on its clock. */
const picture = (now: number) => {
  const all = [...frames.values()];
  frames.clear();
  for (const call of all) call(now);
};
let sized: (() => void) | null = null;
beforeEach(() => {
  [size, more, sized] = [[800, 600], false, null];
  pictures.length = 0;
  frames.clear();
  let number = 0;
  vi.stubGlobal("requestAnimationFrame", (call: FrameRequestCallback) => {
    frames.set(++number, call);
    return number;
  });
  vi.stubGlobal("cancelAnimationFrame", (n: number) => frames.delete(n));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(call: () => void) {
        sized = call;
      }
      observe(el: unknown) {
        watched = el;
      }
      disconnect() {
        [sized, watched] = [null, null];
      }
    },
  );
  vi.stubGlobal("devicePixelRatio", 1.5);
  const flat = plainCanvas().getContext("2d");
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(flat as never);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => size[0]);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => size[1]);
  HTMLElement.prototype.setPointerCapture = () => {};
  vi.spyOn(BigMap.prototype, "draw").mockImplementation(function (this: BigMap, ...given) {
    const [, [wide, high], dense, ...rest] = given;
    pictures.push({ wide, high, dense, camera: { ...this.camera } });
    told = rest;
    return more;
  });
  // Ten pixels for a metre, and the middle of the city in the middle.
  vi.spyOn(BigMap.prototype, "toScreen").mockImplementation((x, y) => [400 + x * 10, 300 + y * 10]);
});

const [CITY, ALONE] = [twoHomes(), testCity()];
const NEAR = { mate: new Map<string, { x: number; y: number }>() };
const page = {
  now: 0,
  mate: (id: string) => NEAR.mate.get(id) ?? null,
} as unknown as RoomPage & { now: number };
beforeEach(() => {
  page.now = 1000;
  NEAR.mate.clear();
});
/** A bank is a shop ten metres wide, with its door in the middle and a step before it. */
const bankAt = (x: number, y: number) => ({ x: x - 5, y: y - 1.5, ux: 1, uy: 0, wide: 10 });
const worldOf = (city: City, more: object = {}) => {
  const finder = {
    areaAt: (x: number) =>
      x > 0 ? { name: "Hill Side", zone: "downtown", island: "Nowhere" } : null,
  };
  const dealers = {
    all: [
      { x: 30, y: 430, front: "chop" },
      { x: 30, y: 31, front: null },
      { x: -30, y: 2020, front: "den" },
    ],
  };
  const banks = [bankAt(30, 1230), bankAt(-30, 20 + 50)];
  return { flow: { city, finder }, banks, dealers, ...more } as unknown as World;
};
const WORLD = worldOf(CITY);

type MorningProps = Parameters<typeof Morning>[0];
const [pick, begin] = [vi.fn(), vi.fn()];
beforeEach(() => {
  pick.mockClear();
  begin.mockClear();
});
const there = (...ids: string[]) => people(...ids).map((p) => ({ ...p, there: true }));
const shows = (more: Partial<MorningProps> = {}) => {
  const own = { page, world: WORLD, run: runOf({ phase: "wait", until: 0 }), me: "ann" };
  draws(<Morning {...{ ...own, here: there("ann", "bo"), colour, pick, begin }} {...more} />);
};
const homes = () => [...screen.box.querySelectorAll<HTMLButtonElement>(".cod-home")];
const taps = (n: number) => screen.does(() => homes()[n]?.click());
/** Which number is lit, and of which the card is in sight. */
const lit = () => homes().map((el) => el.getAttribute("aria-pressed") === "true");
const seen = () =>
  [...screen.box.querySelectorAll(".cod-morning-card")].map((el) => !el.hasAttribute("data-off"));
const says = () => texts("footer > p")[0];
const clock = () => texts("time")[0] ?? null;

describe("what there is to pick", () => {
  test("every safehouse with its part of town, and how far the closest bank and chop shop are", () => {
    expect(homesOf(CITY)).toEqual(HOMES);
    shows();
    expect(texts(".cod-morning-card > *")).toEqual([
      // A bank 41 metres further is closer than the one of its own street. What has no front is no shop.
      ...["1. Hill Side", "Downtown, on Nowhere", "Bank 70 m · chop shop 400 m"],
      ...["2. Safehouse", "", "Bank 50 m · chop shop 410 m"],
    ]);
    expect(homes().map((el) => el.getAttribute("aria-label"))).toEqual([
      "1. Hill Side. Downtown, on Nowhere. 0 votes",
      "2. Safehouse. . 0 votes",
    ]);
    expect(texts("h2, header > p")).toEqual(["Day 2", "Where do you begin? Quota $7,500"]);
    holds("a vote");
  });
  test("in a town in the middle of a land they lie in it, and not on it, and no part is at the water", () => {
    const area = { name: "Elder Quarter", zone: "waterfront", island: "Tarn Hill", inland: true };
    const finder = { areaAt: () => area };
    shows({ world: worldOf(CITY, { flow: { city: CITY, finder } }) });
    expect(texts(".cod-morning-card > :nth-child(2)")[0]).toBe("Old town, in Tarn Hill");
  });
  test("in a city without a bank or a chop shop it does not say how far those are", () => {
    shows({ world: worldOf(CITY, { banks: [] }) });
    expect(texts(".cod-morning-card > :last-child")[0]).toBe("chop shop 400 m");
    shows({ world: worldOf(CITY, { banks: [], dealers: { all: [] } }) });
    expect(texts(".cod-morning-card > :last-child")).toEqual(["", ""]);
  });
});

describe("with days it is a vote", () => {
  test("what they tap is their vote at once, and the last one counts", () => {
    shows();
    expect([lit(), seen()]).toEqual([
      [false, false],
      [false, false],
    ]);
    taps(1);
    expect(pick.mock.calls).toEqual([[1]]);
    expect([lit(), seen()]).toEqual([
      [false, true],
      [false, true],
    ]);
    taps(0);
    expect(pick.mock.calls).toEqual([[1], [0]]);
    expect(lit()).toEqual([true, false]);
    // The town says it back, and what the town says goes before what they tapped.
    shows({ run: runOf({ phase: "wait", until: 0, picks: { ann: 1 } }) });
    expect(lit()).toEqual([false, true]);
    expect([begin.mock.calls.length, texts("footer button")]).toEqual([0, []]);
  });

  test("everybody sees who wants what, each in their own colour, and not of who is gone", () => {
    const picks = { ann: 0, bo: 1, cy: 1, di: 0 };
    const run = runOf({ phase: "wait", until: 1009, picks });
    shows({ run, here: there("ann", "bo", "cy") });
    const dots = homes().map((el) =>
      [...el.querySelectorAll<HTMLElement>("i")].map((dot) => dot.style.background),
    );
    expect(dots).toEqual([[colour("ann")], [colour("bo"), colour("cy")]]);
    expect(homes().map((el) => el.getAttribute("aria-label")?.slice(-7))).toEqual([
      ...["1 votes", "2 votes"],
    ]);
    holds("three votes");
    // Who only looks has none of their own.
    shows({ run, me: null, here: there("bo") });
    expect(lit()).toEqual([false, false]);
  });

  test("what it says: who is not there yet, or how the vote goes", () => {
    const here = [...there("ann"), ...people("bo", "cy").map((p) => ({ ...p, there: false }))];
    shows({ here });
    expect(says()).toBe("Waiting for Bo and Cy");
    shows({ here: here.slice(0, 2) });
    expect(says()).toBe("Waiting for Bo");
    // Once the clock runs nobody waits for them.
    shows({ here, run: runOf({ phase: "wait", until: 1010 }) });
    expect(says()).toBe("Most votes wins. With a tie the owner's vote counts");
    shows({ here: there("ann") });
    expect(says()).toBe("Tap a safehouse, and the day begins there");
  });

  test("the clock of the vote, as soon as it runs", () => {
    shows();
    expect(clock()).toBeNull();
    shows({ run: runOf({ phase: "wait", until: 1012.5 }) });
    expect(clock()).toBe("0:13");
    page.now = 1004;
    wait(249);
    expect(clock()).toBe("0:13");
    wait(1);
    expect(clock()).toBe("0:09");
    page.now = 1020;
    wait(250);
    expect(clock()).toBe("0:00");
    // A page can be behind, and never says more than a whole vote. Before its first picture it knows nothing.
    page.now = 990;
    wait(250);
    expect(clock()).toBe("0:15");
    page.now = Number.NaN;
    wait(250);
    expect(clock()).toBe("0:00");
    // The next day has a vote of its own.
    page.now = 2000;
    shows({ run: runOf({ phase: "wait", day: 3, until: 2002 }) });
    expect([clock(), texts("h2")[0]]).toEqual(["0:02", "Day 3"]);
  });
});

describe("who roams free says it for themselves", () => {
  test("and comes in there, once they picked one", () => {
    shows({ run: null });
    expect(texts("h2, header > p")).toEqual(["Welcome", "Where do you begin?"]);
    expect(button("Begin here").disabled).toBe(true);
    expect(button("Begin here").hasAttribute("data-off")).toBe(true);
    taps(1);
    expect(lit()).toEqual([false, true]);
    expect(button("Begin here").hasAttribute("data-off")).toBe(false);
    taps(0);
    press("Begin here");
    expect([begin.mock.calls, pick.mock.calls]).toEqual([[[0]], []]);
    holds("who roams free");
  });
  test("with one safehouse there is nothing to pick", () => {
    shows({ run: null, world: worldOf(ALONE) });
    expect([homes().length, lit(), seen()]).toEqual([1, [true], [true]]);
    press("Begin here");
    expect(begin.mock.calls).toEqual([[0]]);
  });
  test("their friends are on the map, as soon as one of them is there", () => {
    const here = [...there("ann"), ...people("bo", "cy").map((p) => ({ ...p, there: false }))];
    shows({ run: null, here });
    expect(says()).toBe("Tap a safehouse on the map");
    shows({ run: null, here: [...here.slice(0, 2), ...there("cy")] });
    expect(says()).toBe("Tap a safehouse. Your friends are on the map");
    shows({ run: null, here: there("ann") });
    expect(says()).toBe("Tap a safehouse on the map");
  });
});

describe("the map", () => {
  const at = (el: Element | undefined) => (el as HTMLElement | undefined)?.style.translate;
  const friends = () => [...screen.box.querySelectorAll<HTMLElement>(".cod-morning-friends span")];
  const canvas = () => screen.box.querySelector("canvas") as HTMLCanvasElement;

  test("the whole city is on it, as sharp as the screen can, and no sharper than twice", () => {
    shows();
    picture(0);
    const { bounds } = new BigMap(CITY, null as never);
    expect(pictures).toEqual([
      {
        ...{ wide: 800, high: 600, dense: 1.5 },
        camera: {
          ...{ x: (bounds.x0 + bounds.x1) / 2, y: (bounds.y0 + bounds.y1) / 2, height: Infinity },
        },
      },
    ]);
    expect([canvas().width, canvas().height]).toEqual([1200, 900]);
    // Nobody is in the city yet, so there is nothing else on it.
    expect(told).toEqual([null, [], false]);
    // Another width alone, and then another height alone.
    size = [600, 600];
    picture(100);
    expect([canvas().width, canvas().height]).toEqual([900, 900]);
    size = [600, 400];
    picture(200);
    expect([canvas().width, canvas().height]).toEqual([900, 600]);
    pictures.length = 1;
    vi.stubGlobal("devicePixelRatio", 3);
    size = [500, 301];
    picture(300);
    expect([canvas().width, canvas().height, pictures[1]?.dense]).toEqual([1000, 602, 2]);
    vi.stubGlobal("devicePixelRatio", 0);
    picture(400);
    expect(pictures[2]?.dense).toBe(1);
  });

  test("ten pictures a second are enough, and at once when there is more or the window changed", () => {
    shows();
    for (const now of [0, 16, 99]) picture(now);
    expect(pictures).toHaveLength(1);
    picture(100);
    expect(pictures).toHaveLength(2);
    more = true;
    picture(200);
    more = false;
    picture(216);
    picture(232);
    expect(pictures).toHaveLength(4);
    expect(watched).toBe(canvas());
    sized?.();
    picture(248);
    picture(264);
    expect(pictures).toHaveLength(5);
    // It has no size yet: then there is nothing to draw on.
    size = [0, 600];
    picture(500);
    size = [800, 0];
    picture(700);
    expect(pictures).toHaveLength(5);
  });

  test("a number stands above its spot, and below it at the top of the map", () => {
    shows();
    picture(0);
    expect(homes().map(at)).toEqual([
      // Half of it to the left, and all of it up and six pixels more. The test adds up what it can.
      ...["calc(-50% + 700px) calc(-100% + 594px)", "calc(-50% + 100px) calc(-100% + 494px)"],
    ]);
    const screenOf = vi.mocked(BigMap.prototype.toScreen);
    screenOf.mockImplementation((x) => (x > 0 ? [10.04, 55.9] : [20, 56]));
    picture(200);
    expect(homes().map(at)).toEqual([
      ...["calc(-50% + 10px) calc(61.9px)", "calc(-50% + 20px) calc(-100% + 50px)"],
    ]);
    expect(homes().map((el) => el.hasAttribute("data-below"))).toEqual([true, false]);
  });

  test("friends stand below theirs, and those at the same spot below each other", () => {
    NEAR.mate.set("bo", { x: 0, y: 0 });
    NEAR.mate.set("cy", { x: 4.9, y: 0 });
    const here = there("ann", "bo", "cy", "di", "ed");
    shows({ run: null, here });
    expect(friends().map((el) => [el.dataset.player, el.textContent, el.style.color])).toEqual([
      ...[
        ["bo", " Bo", colour("bo")],
        ["cy", " Cy", colour("cy")],
      ],
      ...[
        ["di", " Di", colour("di")],
        ["ed", " ?", colour("ed")],
      ],
    ]);
    expect(friends().every((el) => el.hidden)).toBe(true);
    picture(0);
    expect(friends().map((el) => el.hidden)).toEqual([false, false, true, true]);
    expect(friends().slice(0, 2).map(at)).toEqual([
      ...["calc(-50% + 400px) calc(293px)", "calc(-50% + 449px) calc(314px)"],
    ]);
    // A third one between them, one further away, and somebody who is gone again.
    NEAR.mate.set("di", { x: 2, y: 0 });
    NEAR.mate.set("ed", { x: 0, y: 5 });
    NEAR.mate.delete("bo");
    picture(200);
    expect(friends().map((el) => el.hidden)).toEqual([true, false, false, false]);
    expect(friends().slice(1).map(at)).toEqual([
      ...["calc(-50% + 449px) calc(293px)", "calc(-50% + 420px) calc(314px)"],
      "calc(-50% + 400px) calc(343px)",
    ]);
    // With a vote they all stand at the same spot still.
    shows({ here });
    expect(friends()).toEqual([]);
  });

  const touch = (type: string, x: number, y: number, on = canvas()) => {
    const e = new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true });
    screen.does(() => void on.dispatchEvent(Object.assign(e, { pointerId: 1 })));
  };
  const tapAt = (x: number, y: number, on = canvas()) => {
    touch("pointerdown", x, y, on);
    touch("pointerup", x, y, on);
  };
  test("a finger on a number or close to its spot picks that one", () => {
    shows();
    picture(0);
    // The number is above the spot, so from the middle between them.
    tapAt(700, 600 - 16 + 43.9);
    tapAt(700, 600 - 16 + 44);
    tapAt(100 - 43.9, 500 - 16);
    tapAt(400, 300);
    expect(pick.mock.calls).toEqual([[0], [1]]);
    expect(lit()).toEqual([false, true]);
  });

  test("drawn again, a tap goes to the game of now and not to that of the first picture", () => {
    const [first, second] = [vi.fn(), vi.fn()];
    shows({ pick: first });
    picture(0);
    shows({ pick: second });
    tapAt(700, 600);
    taps(1);
    expect([first.mock.calls, second.mock.calls]).toEqual([[], [[0], [1]]]);
  });

  test("they can move it, and the city never leaves the screen", () => {
    const stay = vi.spyOn(BigMap.prototype, "stay");
    shows();
    picture(0);
    touch("pointerdown", 400, 300);
    touch("pointermove", 460, 300);
    expect(stay).toHaveBeenCalledTimes(1);
    picture(16);
    expect(pictures).toHaveLength(2);
    touch("pointerup", 460, 300);
    expect(pick).not.toHaveBeenCalled();
  });

  test("in another city it is another map, and once it is gone nothing looks any more", () => {
    shows({ world: worldOf(ALONE) });
    expect(homes()).toHaveLength(1);
    shows();
    expect([homes().length, frames.size]).toEqual([2, 1]);
    const was = canvas();
    screen.gone();
    expect([frames.size, sized]).toEqual([0, null]);
    // Right on the first safehouse.
    tapAt(700, 600, was);
    expect(pick).not.toHaveBeenCalled();
  });

  test("a browser that cannot draw still lets them pick", () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    shows();
    expect(frames.size).toBe(0);
    taps(0);
    expect(pick.mock.calls).toEqual([[0]]);
  });
});
