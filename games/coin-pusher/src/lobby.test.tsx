// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newGame } from "./game";
import { Lobby } from "./Lobby";
import type { Run } from "./quota";
import { Settings } from "./Settings";
import { readSetup, rulesOf, SETUP, SWITCHES } from "./setup";
import { readSave, writeBest, writeSave } from "./store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// The physics are not for here.
vi.mock("@games/chip-pusher", async (all) => ({
  ...(await all<object>()),
  loadEngine: () => Promise.reject(new Error("not here")),
}));

let root: Root;
let box: HTMLElement;
beforeEach(() => {
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

describe("the lobby", () => {
  const play = vi.fn();
  const open = () => {
    play.mockClear();
    act(() => root.unmount());
    root = createRoot(box);
    act(() => root.render(<Lobby title="Coin pusher" onPlay={play} />));
  };
  const named = (text: string) =>
    [...box.querySelectorAll("button")].find((b) => b.textContent === text);
  const tap = (text: string) => act(() => named(text)?.click());
  const pick = (text: string) =>
    act(() =>
      [...box.querySelectorAll("label")]
        .find((label) => label.textContent === text)
        ?.querySelector("input")
        ?.click(),
    );
  /** A game that was started on a hard machine without pins. */
  const own = { ...SETUP, pins: false, level: "hard" } as const;
  const keep = (way: "endless" | "quota", run: Run | null = null) => {
    const { game } = newGame(() => 0, rulesOf(own));
    writeSave(way, { game: { ...game, run }, table: new Uint8Array(4), setup: own });
  };

  it("sets the machine before you start, and remembers it", () => {
    open();
    expect(named("Keep playing")).toBeUndefined();
    expect(named("New game")).toBeUndefined();
    pick("Quota");
    pick("Easy");
    tap("Start");
    expect(play).toHaveBeenCalledExactlyOnceWith("quota", { ...SETUP, level: "easy" });
    open();
    tap("Start");
    expect(play).toHaveBeenCalledExactlyOnceWith("quota", { ...SETUP, level: "easy" });
  });

  it("goes on with your game on its own machine, whatever you set for the next one", () => {
    keep("endless");
    open();
    expect(box.querySelector(".facts")?.textContent).toContain("Hard");
    expect(box.querySelector(".facts")?.textContent).toContain("Board with pins");
    pick("Easy");
    tap("Keep playing");
    expect(play).toHaveBeenCalledExactlyOnceWith("endless", own);
    expect(readSetup().level).toBe("easy");
    // The other way to play has no game yet.
    pick("Quota");
    expect(named("Start")).toBeDefined();
  });

  it("throws your game away only after it asked", () => {
    keep("endless");
    open();
    tap("New game");
    expect(box.querySelector("dialog")?.open).toBe(true);
    tap("Keep my table");
    expect(play).not.toHaveBeenCalled();
    expect(readSave("endless")).not.toBeNull();
    tap("Yes, start a new game");
    expect(play).toHaveBeenCalledExactlyOnceWith("endless", SETUP);
    expect(readSave("endless")).toBeNull();
  });

  it("says what your best is, only when it is further than your game", () => {
    writeBest({ round: 3, points: 50 });
    keep("quota", { round: 3, points: 50, over: false });
    open();
    pick("Quota");
    expect(box.textContent).not.toContain("Your best");
    keep("quota", { round: 2, points: 700, over: false });
    open();
    pick("Quota");
    expect(box.textContent).toContain("Your best: round 3, with 50 points");
  });

  it("does not go on with a game that is over", () => {
    keep("quota", { round: 2, points: 700, over: true });
    open();
    pick("Quota");
    expect(named("Keep playing")).toBeUndefined();
    tap("Start");
    expect(readSave("quota")).toBeNull();
  });
});

describe("the settings", () => {
  it("put a part on and off, and those that need another one too", () => {
    const change = vi.fn();
    const all = { ...SETUP, pins: false };
    act(() => root.render(<Settings setup={all} onChange={change} />));
    const switches = [...box.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
    expect(switches).toHaveLength(SWITCHES.length);
    const of = (key: string) => switches[SWITCHES.findIndex((s) => s.key === key)];
    expect(of("pins")?.checked).toBe(false);
    // Without pins there is no lane to light.
    expect(of("lane")?.checked).toBe(false);
    expect(of("lane")?.disabled).toBe(true);
    expect(box.querySelector("summary")?.textContent).toContain("2 off");
    act(() => of("pins")?.click());
    expect(change).toHaveBeenCalledWith({ ...SETUP, pins: true });
  });

  it("choose how hard it is, and how a new game begins", () => {
    const change = vi.fn();
    act(() => root.render(<Settings setup={SETUP} onChange={change} />));
    const of = (group: number) => [
      ...(box.querySelectorAll("fieldset")[group]?.querySelectorAll("input") ?? []),
    ];
    expect(of(0).map(({ checked }) => checked)).toEqual([false, true, false]);
    act(() => of(0)[2]?.click());
    expect(change).toHaveBeenLastCalledWith({ ...SETUP, level: "hard" });
    expect(of(1).map(({ checked }) => checked)).toEqual([true, false, false, false]);
    act(() => of(1)[1]?.click());
    expect(change).toHaveBeenLastCalledWith({ ...SETUP, begin: "tower" });
    // Without towers there is nothing to begin with.
    act(() => root.render(<Settings setup={{ ...SETUP, towers: false }} onChange={change} />));
    expect(of(1)).toHaveLength(0);
  });
});
