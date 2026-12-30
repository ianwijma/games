// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Bar, Over, TopBar } from "./Bars";
import { RACK_SIZE } from "./game";
import { Menu } from "./Menu";
import type { Hud, Play } from "./play";
import { rulesOf, SETUP } from "./setup";
import { addNotice, big, Touch } from "./Touch";
import { Wheel } from "./Wheel";
import { PARTS, wheelOf } from "./wheel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const hud = (chips: number, stops: Hud["stops"] = null): Hud => ({
  chips,
  worth: chips,
  cards: 0,
  jackpot: 25,
  lamps: { lit: 3, all: 25 },
  tower: null,
  ...{ hand: null, flaps: false, wheel: null },
  stops,
  empty: chips === 0,
  run: null,
});
const play = {
  aims: true,
  drop: vi.fn(),
  stream: vi.fn(),
  nudge: vi.fn(),
  stop: vi.fn(),
  refill: vi.fn(),
};
let root: Root;
let box: HTMLElement;
const show = (chips: number, stops?: Hud["stops"]) =>
  act(() => root.render(<Bar play={play} hud={hud(chips, stops)} />));
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const button = () => box.querySelector("button") as HTMLButtonElement;
/** `finger`: which one, on a screen that feels more than one. */
const send = (to: EventTarget, type: string, finger?: number) => {
  const event = new Event(type, { bubbles: true });
  if (finger !== undefined) Object.defineProperty(event, "pointerId", { value: finger });
  act(() => void to.dispatchEvent(event));
};
const press = (type: "keydown" | "keyup", key: string) =>
  act(() => void button().dispatchEvent(new KeyboardEvent(type, { key, bubbles: true })));
/** What a browser does when a finger goes up there: also a click, wherever the finger went down. */
const letGo = () => {
  send(button(), "pointerup");
  act(() => void button().dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
  vi.useRealTimers();
});

describe("the Drop button", () => {
  it("drops one chip for a press, and a stream when you stay", () => {
    show(5);
    send(button(), "pointerdown");
    letGo();
    wait(1000);
    expect(play.drop).toHaveBeenCalledTimes(1);
    expect(play.stream).not.toHaveBeenCalledWith(true);

    send(button(), "pointerdown");
    wait(1000);
    expect(play.stream).toHaveBeenLastCalledWith(true);
    letGo();
    expect(play.stream).toHaveBeenLastCalledWith(false);
  });

  it("works with the space bar", () => {
    show(5);
    press("keydown", " ");
    expect(play.drop).toHaveBeenCalledTimes(1);
    press("keyup", " ");
    wait(1000);
    expect(play.stream).not.toHaveBeenCalledWith(true);
  });

  it("stops when you let go after it changed into the free chips, and does not take those", () => {
    show(1);
    send(button(), "pointerdown");
    wait(400);
    show(0);
    wait(1500);
    expect(button().textContent).toContain("free");
    expect(play.stream).toHaveBeenLastCalledWith(true);
    letGo();
    expect(play.stream).toHaveBeenLastCalledWith(false);
    expect(play.refill).not.toHaveBeenCalled();
  });
});

describe("the Stop button", () => {
  const stopButton = () => box.querySelector(".pusher-stop") as HTMLButtonElement;
  const some = { left: 2, all: 3, still: false };

  it("is only there on a machine that has it, and says how many are left", () => {
    show(5);
    expect(stopButton()).toBeNull();
    show(5, some);
    expect(stopButton().getAttribute("aria-label")).toBe("Stop the shelf, 2 left");
    expect(stopButton().querySelectorAll("i")).toHaveLength(3);
    expect(stopButton().querySelectorAll("i.on")).toHaveLength(2);
    expect(stopButton().getAttribute("aria-disabled")).toBe("false");
    show(5, { ...some, left: 0 });
    expect(stopButton().getAttribute("aria-disabled")).toBe("true");
  });

  it("stops at once, and only once for a tap", () => {
    show(5, some);
    send(stopButton(), "pointerdown");
    expect(play.stop).toHaveBeenCalledTimes(1);
    const click = new MouseEvent("click", { bubbles: true, detail: 1 });
    act(() => void stopButton().dispatchEvent(click));
    expect(play.stop).toHaveBeenCalledTimes(1);
    // The keyboard and a screen reader make a click without a finger.
    act(() => stopButton().click());
    expect(play.stop).toHaveBeenCalledTimes(2);
  });

  it("does not end the stream of the finger on Drop", () => {
    show(5, some);
    send(button(), "pointerdown", 1);
    wait(1000);
    send(stopButton(), "pointerdown", 2);
    send(stopButton(), "pointerup", 2);
    expect(play.stream).toHaveBeenLastCalledWith(true);
    send(button(), "pointerup", 1);
    expect(play.stream).toHaveBeenLastCalledWith(false);
  });

  it("has a key, also while the space bar is down", () => {
    show(5, some);
    press("keydown", " ");
    wait(1000);
    press("keydown", "s");
    press("keyup", "s");
    expect(play.stop).toHaveBeenCalledTimes(1);
    expect(play.stream).toHaveBeenLastCalledWith(true);
    press("keyup", " ");
    expect(play.stream).toHaveBeenLastCalledWith(false);
    // Not while somebody writes feedback.
    const text = document.createElement("textarea");
    box.append(text);
    text.dispatchEvent(new KeyboardEvent("keydown", { key: "s", bubbles: true }));
    expect(play.stop).toHaveBeenCalledTimes(1);
  });
});

describe("the table", () => {
  const touch = (aims: boolean) => {
    const table = {
      ...play,
      aims,
      aim: vi.fn(),
      onNotice: () => () => {},
    } as unknown as Play;
    act(() => root.render(<Touch play={table} />));
    const area = box.querySelector(".pusher-touch") as HTMLElement;
    area.setPointerCapture = vi.fn();
    return { area, table };
  };

  it("takes a tap as a chip at once when the slot goes by itself", () => {
    const { area, table } = touch(false);
    send(area, "pointerdown");
    expect(play.drop).toHaveBeenCalledTimes(1);
    send(area, "pointerup");
    expect(play.drop).toHaveBeenCalledTimes(1);
    expect(table.aim).not.toHaveBeenCalled();
    send(area, "pointerdown");
    wait(1000);
    expect(play.stream).toHaveBeenLastCalledWith(true);
    send(area, "pointerup");
    expect(play.stream).toHaveBeenLastCalledWith(false);
  });

  it("lets you aim first when the slot follows your finger", () => {
    const { area, table } = touch(true);
    send(area, "pointerdown");
    expect(table.aim).toHaveBeenCalled();
    expect(play.drop).not.toHaveBeenCalled();
    send(area, "pointerup");
    expect(play.drop).toHaveBeenCalledTimes(1);
  });
});

describe("a quota game", () => {
  const run = { round: 3, points: 400, over: false, quota: 60_000, best: null, record: false };
  const best = { round: 4, points: 10 };

  it("shows how far the round is, and gives no free chips", () => {
    act(() => root.render(<TopBar hud={{ ...hud(5), run }} />));
    const bar = box.querySelector("progress");
    expect([bar?.value, bar?.max]).toEqual([400, 60_000]);
    expect(box.textContent).toContain("Round 3");
    act(() => root.render(<Bar play={play} hud={{ ...hud(0), run }} />));
    wait(3000);
    expect(button().textContent).toBe("Drop");
    expect(button().getAttribute("aria-disabled")).toBe("true");
  });

  it("ends with how far you came, and lets you play again", () => {
    const [again, lobby] = [vi.fn(), vi.fn()];
    const over = (more: object) =>
      act(() => root.render(<Over run={{ ...run, ...more }} onAgain={again} onLobby={lobby} />));
    over({ best });
    expect(box.textContent).toContain("Over in round 3");
    expect(box.textContent).toContain("Your best: round 4");
    act(() => button().click());
    expect(again).toHaveBeenCalledTimes(1);
    over({ best: { round: 3, points: 400 }, record: true });
    expect(box.textContent).toContain("A new record!");
    expect(box.textContent).not.toContain("Your best");
  });
});

describe("the menu", () => {
  const start = vi.fn();
  const lobby = vi.fn();
  const sheet = () => box.querySelector("dialog") as HTMLDialogElement;
  const named = (text: string) =>
    [...sheet().querySelectorAll("button")].find((b) => b.textContent === text);
  const tap = (text: string) => act(() => named(text)?.click());
  beforeEach(() => {
    // Not in jsdom: what a browser does, as far as the menu needs it.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
    act(() => root.render(<Menu way="endless" onLobby={lobby} onNewGame={start} />));
    act(() => button().click());
  });

  it("goes back to the lobby, and has no settings of its own", () => {
    expect(sheet().querySelector("input")).toBeNull();
    tap("To the lobby");
    expect(lobby).toHaveBeenCalledTimes(1);
  });

  it("starts a new game only after it asked", () => {
    expect(sheet().open).toBe(true);
    tap("New game");
    expect(start).not.toHaveBeenCalled();
    expect(sheet().textContent).toContain(`${RACK_SIZE} chips`);
    // Whoever presses Enter without looking keeps the table.
    expect(document.activeElement).toBe(named("Keep my table"));
    tap("Yes, start a new game");
    expect(start).toHaveBeenCalledTimes(1);
    expect(sheet().open).toBe(false);
  });

  it("forgets the question when it closes", () => {
    tap("New game");
    tap("Keep my table");
    expect(sheet().open).toBe(false);
    expect(start).not.toHaveBeenCalled();
    act(() => button().click());
    expect(named("New game")).toBeDefined();
    expect(named("Yes, start a new game")).toBeUndefined();
    // Nobody takes feedback here, so there is no button for it.
    expect(named("Feedback")).toBeUndefined();
  });
});

describe("what you read when something big happens", () => {
  const at = { x: 0, y: 0 };
  it("stands alone, and goes before the numbers of the chips", () => {
    const won = { news: { what: "won", value: 5 }, ...at } as const;
    const card = { news: { what: "card", left: 1 }, ...at } as const;
    const first = addNotice([], won, 1, 0);
    const second = addNotice(first?.all ?? [], card, 2, 10);
    const third = addNotice(second?.all ?? [], { news: { what: "card", left: 0 }, ...at }, 3, 20);
    expect(third?.all.map(({ text }) => text)).toEqual([null, "A tower is coming!"]);
    // A chip beside it is still a number of its own, and two are one number.
    expect(addNotice(third?.all ?? [], won, 4, 30)?.all[0]?.value).toBe(10);
  });

  it("says what it is", () => {
    expect(big({ what: "card", left: 1 })).toBe("1 more card for a tower");
    expect(big({ what: "tower", why: "cards", chips: 84 })).toBe("A tower of 84 chips");
    expect(big({ what: "present", name: "An old sock" })).toBe("In the present: an old sock");
    expect(big({ what: "lost", value: 5 })).toBeNull();
    expect(big({ what: "wheel", part: { what: "chips", chips: 40 } })).toBe("40 chips");
    expect(big({ what: "wheel", part: { what: "flaps" } })).toBe("No side gaps for 20 seconds");
    // The wheel itself says it.
    expect(big({ what: "gift" })).toBeNull();
  });

  it("tells who cannot see the board which cards you have, and what you still need", () => {
    act(() => root.render(<Bar play={play} hud={{ ...hud(5), hand: [12, 25, 38, 8] }} />));
    expect(box.textContent).toContain("K of spades, K of hearts, K of diamonds, 9 of spades");
    expect(box.textContent).toContain("9 to come");
  });

  it("turns the wheel until the part that you get is at the top", () => {
    const parts = wheelOf(rulesOf(SETUP));
    act(() => root.render(<Wheel wheel={{ parts, to: 7, turn: 1 }} />));
    const wheel = box.querySelector(".pusher-wheel") as HTMLElement;
    // Part 7 stands an eighth to the left, so it stops an eighth before the last full turn.
    expect(wheel.style.getPropertyValue("--to")).toBe(`${4 * 360 - 7 * 45}deg`);
    expect(wheel.querySelectorAll(".pusher-turns > g")).toHaveLength(PARTS);
  });
});

describe("the free chips", () => {
  it("are not offered right away: the next tap of a fast finger is not for them", () => {
    show(1);
    show(0);
    wait(900);
    expect(button().textContent).toBe("Drop");
    // A chip came in, and the moment starts over.
    show(1);
    show(0);
    wait(900);
    expect(button().textContent).toBe("Drop");
    wait(200);
    expect(button().textContent).toBe("20 free chips");
  });

  it("are for whoever taps them, or presses a key", () => {
    show(0);
    wait(1100);
    send(button(), "pointerdown");
    letGo();
    expect(play.refill).toHaveBeenCalledTimes(1);
    // The keyboard makes a click without a pointer.
    act(() => button().click());
    expect(play.refill).toHaveBeenCalledTimes(2);
  });
});
