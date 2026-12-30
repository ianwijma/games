// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { finish, newGame, type Trip } from "./game";
import { newTally } from "./goals";
import { Hands } from "./Hands";
import { Meters } from "./Meters";
import { Panel } from "./Panel";
import type { Hud, Moment, Word } from "./play";
import { CARS, STREETS } from "./prizes";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const HOME: Trip = { street: "dusk", day: null };
const hudOf = (more: Partial<Hud> = {}): Hud => ({
  ...{ mode: "idle", panel: true, trip: HOME, game: newGame(), news: null },
  ...{ day: "2026-12-30", calm: false, all: false },
  ...more,
});
let root: Root;
let place: HTMLElement;
beforeEach(() => {
  place = document.createElement("div");
  document.body.append(place);
  root = createRoot(place);
});
afterEach(() => {
  act(() => root.unmount());
  place.remove();
  vi.useRealTimers();
});
const button = (text: string) =>
  [...place.querySelectorAll("button")].find((b) => b.textContent?.includes(text));

describe("the panel", () => {
  const play = { drive: vi.fn(), choose: vi.fn(), giveAll: vi.fn() };
  beforeEach(() => vi.clearAllMocks());
  const show = (hud: Hud) => act(() => root.render(<Panel play={play} hud={hud} />));
  const goals = () => [...place.querySelectorAll(".solo-goals li")].map((li) => li.textContent);

  it("begins with three goals, the next car, and two ways to drive", () => {
    show(hudOf());
    expect(place.querySelector("h1")?.textContent).toBe("No Brakes");
    expect(goals()).toHaveLength(3);
    expect(place.querySelector(".solo-next")?.textContent).toBe("Next car: Bubble750 m to go");
    act(() => button("Drive")?.click());
    act(() => button("Road of today")?.click());
    expect(play.drive.mock.calls).toEqual([["own"], ["today"]]);
  });

  it("says how it went, what you did and what is new", () => {
    const game = newGame();
    finish(game, HOME, { ...newTally(), points: 300, metres: 200 }, "crash");
    const tally = { ...newTally(), points: 4321, metres: 900, misses: 1 };
    const news = finish(game, HOME, tally, "caught");
    show(hudOf({ mode: "over", game, news }));
    const text = place.textContent ?? "";
    expect(text).toContain("4,321 points");
    expect(text).toContain("Your best ever!");
    expect(text).toContain("The police has you after 900 m, with 1 near miss");
    // Two done on top, and then three that are open.
    expect(goals()).toHaveLength(5);
    expect(goals()[0]).toBe("Just miss a carDone! +500 m");
    const won = [...place.querySelectorAll(".solo-won")];
    expect(won.map((w) => w.textContent)).toEqual([
      "New car: BubbleTake it",
      "New car: TaxiTake it",
    ]);
    act(() => won[1]?.querySelector("button")?.click());
    expect(play.choose).toHaveBeenCalledWith("car", "taxi");
    act(() => button("Again")?.click());
    expect(play.drive).toHaveBeenCalledWith("own");
  });

  it("shows the two best of a lot of new things, and counts the rest", () => {
    const game = newGame();
    const news = finish(game, HOME, { ...newTally(), points: 9000, metres: 7500 }, "crash");
    show(hudOf({ mode: "over", game, news }));
    const won = [...place.querySelectorAll(".solo-won")].map((w) => w.textContent);
    expect(won).toEqual(["New car: Beach dayTake it", "New street: Night motorwayGo there"]);
    expect(place.textContent).toContain("And 4 more in your garage");
  });

  it("goes again on the road of today when you were there", () => {
    const game = newGame();
    const trip = { street: "night", day: "2026-12-30" };
    const news = finish(game, trip, { ...newTally(), points: 700, metres: 600 }, "crash");
    show(hudOf({ mode: "over", game, news, trip }));
    act(() => button("Again")?.click());
    act(() => button("Your own road")?.click());
    expect(play.drive.mock.calls).toEqual([["today"], ["own"]]);
  });
});

describe("the garage", () => {
  const play = { drive: vi.fn(), choose: vi.fn(), giveAll: vi.fn() };
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom has no dialogs yet.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
  });
  const show = (hud: Hud, switches = false) => {
    act(() => root.render(<Panel play={play} hud={hud} switches={switches} />));
    act(() => button("Change")?.click());
  };
  const things = () => [...place.querySelectorAll<HTMLButtonElement>(".solo-shelf li button")];
  const game = { ...newGame(), metres: 9000, car: "taxi" };

  it("has a tab for cars and one for streets, and says how many are yours", () => {
    show(hudOf({ game }));
    expect(button("Cars")?.textContent).toBe(`Cars 6 of ${CARS.length}`);
    expect(button("Streets")?.textContent).toBe(`Streets 2 of ${STREETS.length}`);
    expect(things()).toHaveLength(CARS.length);
    expect(things().filter((b) => b.getAttribute("aria-pressed") === "true")).toHaveLength(1);
    act(() => button("Streets")?.click());
    expect(things()).toHaveLength(STREETS.length);
  });
  it("gives only what you drove for", () => {
    show(hudOf({ game }));
    act(() => button("Rocket")?.click());
    expect(play.choose).not.toHaveBeenCalled();
    expect(button("Rocket")?.textContent).toBe("RocketIn 83 km");
    act(() => button("Bubble")?.click());
    expect(play.choose).toHaveBeenCalledWith("car", "bubble");
    expect(place.querySelector("input")).toBe(null);
  });
  it("gives everything in a preview, when somebody asks for it", () => {
    show(hudOf({ game }), true);
    act(() => place.querySelector("input")?.click());
    expect(play.giveAll).toHaveBeenCalledWith(true);
    show(hudOf({ game, all: true }), true);
    act(() => button("Rocket")?.click());
    expect(play.choose).toHaveBeenCalledWith("car", "rocket");
  });
});

describe("your hands", () => {
  const play = { tap: vi.fn(), drive: vi.fn(), rest: vi.fn(), goOn: vi.fn() };
  beforeEach(() => vi.clearAllMocks());
  const show = (hud: Hud) => act(() => root.render(<Hands play={play} hud={hud} />));
  const key = (name: string, more: KeyboardEventInit = {}) =>
    act(() => {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: name, bubbles: true, ...more }),
      );
    });

  it("steer with the arrows, and with A and D, one lane for each press", () => {
    show(hudOf({ mode: "drive", panel: false }));
    for (const name of ["ArrowLeft", "ArrowRight", "a", "D"]) key(name);
    key("ArrowLeft", { repeat: true });
    expect(play.tap.mock.calls).toEqual([[-1], [1], [-1], [1]]);
    key("Escape");
    expect(play.rest).toHaveBeenCalledOnce();
    key(" ");
    expect(play.drive).not.toHaveBeenCalled();
  });
  /** A finger at these places, one after the other, that goes up at the end. */
  const finger = (...places: number[]) => {
    const area = place.querySelector(".nb-hands") as HTMLElement;
    area.getBoundingClientRect = () => ({ left: 0, width: 400 }) as DOMRect;
    const send = (name: string, clientX: number) =>
      act(() => {
        area.dispatchEvent(new MouseEvent(name, { clientX, bubbles: true }));
      });
    for (const [k, x] of places.entries()) send(k === 0 ? "pointerdown" : "pointermove", x);
    send("pointerup", places.at(-1) ?? 0);
  };
  it("tap a half of the screen", () => {
    localStorage.clear();
    show(hudOf({ mode: "drive", panel: false }));
    finger(40);
    finger(390);
    expect(play.tap.mock.calls).toEqual([[-1], [1]]);
  });
  it("swipe, also from the other half, and it is remembered for the next time", () => {
    localStorage.clear();
    show(hudOf({ mode: "drive", panel: false }));
    finger(60, 90, 160);
    finger(350, 320, 260);
    expect(play.tap.mock.calls).toEqual([[1], [-1]]);
    expect(localStorage.getItem("games:no-brakes:hands")).toBe("swipe");
  });
  it("go again with space or a tap on the road, and never steer then", () => {
    show(hudOf({ mode: "over", panel: false }));
    key("ArrowLeft");
    key(" ");
    const area = place.querySelector(".nb-hands") as HTMLElement;
    act(() => {
      area.dispatchEvent(new MouseEvent("pointerdown", { clientX: 5, bubbles: true }));
    });
    expect(play.tap).not.toHaveBeenCalled();
    expect(play.drive).toHaveBeenCalledTimes(2);
  });
  it("show what the halves are for in the first two drives only", () => {
    show(hudOf({ mode: "drive", panel: false }));
    expect(place.querySelectorAll(".nb-learn")).toHaveLength(2);
    key("ArrowLeft");
    expect(place.querySelectorAll(".nb-learn.found")).toHaveLength(1);
    show(hudOf({ mode: "drive", panel: false, game: { ...newGame(), drives: 2 } }));
    expect(place.querySelectorAll(".nb-learn")).toHaveLength(0);
  });
});

describe("the meters", () => {
  let moment: (m: Moment) => void;
  let word: (w: Word) => void;
  const play = {
    onMoment: (listener: (m: Moment) => void) => {
      moment = listener;
      return () => {};
    },
    onWord: (listener: (w: Word) => void) => {
      word = listener;
      return () => {};
    },
  };
  const at = (more: Partial<Moment>): Moment => ({
    ...{ points: 0, kmh: 200, times: 1, fuse: 0, hot: 0, line: null, ...more },
  });
  const part = (name: string) => place.querySelector<HTMLElement>(`[data-is="${name}"]`);

  it("show points, speed, how often a metre counts, the police and your line", () => {
    act(() => root.render(<Meters play={play} hud={hudOf({ mode: "drive", panel: false })} />));
    moment(at({}));
    expect(part("times")?.hidden).toBe(true);
    expect(part("police")?.hidden).toBe(true);
    expect(part("line")?.hidden).toBe(true);
    moment(at({ points: 12345, times: 3, fuse: 0.5, hot: 0.25, line: 120 }));
    expect(part("points")?.textContent).toBe("12,345");
    expect(part("times")?.textContent).toBe("×3");
    expect(part("fuse")?.style.transform).toBe("scaleX(0.5)");
    expect(part("police")?.hidden).toBe(false);
    expect(part("line")?.textContent).toBe("Your furthest: 120 m");
  });
  it("show one word at each side, and take it away again", () => {
    vi.useFakeTimers();
    act(() => root.render(<Meters play={play} hud={hudOf({ mode: "drive", panel: false })} />));
    const words = () => [...place.querySelectorAll(".nb-word")].map((w) => w.textContent);
    act(() => word({ text: "Close", side: 1, big: false }));
    act(() => word({ text: "By a hair!", side: 1, big: true }));
    act(() => word({ text: "You got away!", side: 0, big: false }));
    expect(words()).toEqual(["By a hair!", "You got away!"]);
    act(() => vi.advanceTimersByTime(1000));
    expect(words()).toEqual(["You got away!"]);
    act(() => vi.advanceTimersByTime(1000));
    expect(words()).toEqual([]);
  });
});
