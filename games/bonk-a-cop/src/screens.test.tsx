// @vitest-environment jsdom
import type { Moment, Word } from "@games/bonk";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { finish, newGame } from "./game";
import { newTally } from "./goals";
import { Hands } from "./Hands";
import { Meters } from "./Meters";
import { Panel } from "./Panel";
import type { Hud } from "./play";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const hudOf = (more: Partial<Hud> = {}): Hud => ({
  ...{ mode: "idle", panel: true, day: null, now: "2026-12-30", game: newGame(), news: null },
  ...{ calm: false, all: false },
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
});
const button = (text: string) =>
  [...place.querySelectorAll("button")].find((b) => b.textContent?.includes(text));

describe("the panel", () => {
  const play = { play: vi.fn(), choose: vi.fn(), giveAll: vi.fn() };
  beforeEach(() => vi.clearAllMocks());
  const show = (hud: Hud) => act(() => root.render(<Panel play={play} hud={hud} />));
  const goals = () => [...place.querySelectorAll(".solo-goals li")].map((li) => li.textContent);

  it("begins with three goals, the next thing, and two ways to play", () => {
    show(hudOf());
    expect(place.querySelector("h1")?.textContent).toBe("Bonk a Cop");
    expect(goals()).toHaveLength(3);
    expect(place.querySelector(".solo-next")?.textContent).toBe(
      "Next hat: Party hat25 heads to go",
    );
    act(() => button("Play")?.click());
    act(() => button("Round of today")?.click());
    expect(play.play.mock.calls).toEqual([["own"], ["today"]]);
  });

  it("says how it went, what you did and what is new", () => {
    const game = newGame();
    finish(game, null, { ...newTally(), points: 300, bonks: 10 });
    const tally = { ...newTally(), points: 4321, bonks: 60, seconds: 71, lasts: 1 };
    const news = finish(game, null, tally);
    show(hudOf({ mode: "over", game, news }));
    const text = place.textContent ?? "";
    expect(text).toContain("4,321 points");
    expect(text).toContain("Your best ever!");
    expect(text).toContain("60 heads in 71 seconds, 1 of them for 100");
    expect(goals()[0]).toBe("Hit somebody for 100Done! +10 heads");
    expect([...place.querySelectorAll(".solo-won b")].map((b) => b.textContent)).toEqual([
      "Squeaky toy",
      "Woolly hat",
    ]);
    // The party hat came with it, and waits on the shelf.
    expect(text).toContain("And 1 more on your shelf");
    act(() => button("Take it")?.click());
    expect(play.choose).toHaveBeenCalledWith("hammer", "squeaky");
    act(() => button("Again")?.click());
    expect(play.play).toHaveBeenCalledWith("own");
  });

  it("goes again in the round of today when you were there", () => {
    const game = newGame();
    const day = "2026-12-30";
    const news = finish(game, day, { ...newTally(), points: 700, bonks: 20 });
    show(hudOf({ mode: "over", game, news, day }));
    act(() => button("Again")?.click());
    act(() => button("Another round")?.click());
    expect(play.play.mock.calls).toEqual([["today"], ["own"]]);
  });
});

describe("your hands", () => {
  const play = {
    ...{ tap: vi.fn(), bonk: vi.fn(), slam: vi.fn() },
    ...{ play: vi.fn(), rest: vi.fn(), goOn: vi.fn() },
  };
  beforeEach(() => vi.clearAllMocks());
  const show = (hud: Hud) => act(() => root.render(<Hands play={play} hud={hud} />));
  const key = (code: string, more: KeyboardEventInit = {}) =>
    act(() => {
      document.body.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true, ...more }));
    });
  const finger = (clientX: number, clientY: number) =>
    act(() => {
      const area = place.querySelector(".bk-hands") as HTMLElement;
      area.getBoundingClientRect = () => ({ left: 10, top: 20 }) as DOMRect;
      area.dispatchEvent(new MouseEvent("pointerdown", { clientX, clientY, bubbles: true }));
    });

  it("bonk with the keys as the holes lie, once for each press, and space is the big one", () => {
    show(hudOf({ mode: "play", panel: false }));
    for (const code of ["KeyZ", "KeyS", "KeyE", "Numpad7", "Digit3"]) key(code);
    key("KeyS", { repeat: true });
    key("KeyS", { ctrlKey: true });
    expect(play.bonk.mock.calls).toEqual([[0], [4], [8], [6], [2]]);
    key("Space", { key: " " });
    expect(play.slam).toHaveBeenCalledOnce();
    key("Escape", { key: "Escape" });
    expect(play.rest).toHaveBeenCalledOnce();
    expect(play.play).not.toHaveBeenCalled();
  });
  it("tap a place on the picture", () => {
    show(hudOf({ mode: "play", panel: false }));
    finger(110, 220);
    expect(play.tap).toHaveBeenCalledWith(100, 200);
  });
  it("go again with space or a tap, and never bonk then", () => {
    show(hudOf({ mode: "over", panel: false }));
    key("KeyS");
    key("Space", { key: " " });
    finger(50, 50);
    expect(play.bonk).not.toHaveBeenCalled();
    expect(play.tap).not.toHaveBeenCalled();
    expect(play.play).toHaveBeenCalledTimes(2);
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
  const show = (hud = hudOf({ mode: "play", panel: false })) =>
    act(() => root.render(<Meters play={play} hud={hud} />));
  const at = (more: Partial<Moment>): Moment => ({
    ...{ points: 0, hearts: 3, power: 0, hint: null },
    ...more,
  });
  const part = (name: string) => place.querySelector<HTMLElement>(`[data-is="${name}"]`);

  it("show points, hearts, and an arrow with words when there is something to learn", () => {
    show();
    moment(at({ points: 12345, hearts: 2 }));
    expect(part("points")?.textContent).toBe("12,345");
    expect(part("hearts")?.querySelectorAll(".gone")).toHaveLength(1);
    expect(part("hearts")?.getAttribute("aria-label")).toBe("2 of 3 hearts");
    expect(part("hint")?.hidden).toBe(true);
    moment(at({ hint: { x: 100, y: 200, text: "Now!", now: true, below: true } }));
    expect(part("hint")?.hidden).toBe(false);
    expect(part("hint")?.classList.contains("now")).toBe(true);
    expect(part("says")?.textContent).toBe("Now!");
  });
  it("show words where they happen, one at a time in the middle, and never too many", () => {
    show();
    const words = () => [...(part("words")?.children ?? [])].map((w) => w.textContent);
    word({ text: "+50", at: { x: 10, y: 300 }, how: "big" });
    word({ text: "Faster!", at: null, how: "small" });
    word({ text: "Your best ever!", at: null, how: "big" });
    expect(words()).toEqual(["+50", "Your best ever!"]);
    for (let k = 0; k < 20; k++) word({ text: `+${k}`, at: { x: 10, y: 10 }, how: "small" });
    expect(words()).toHaveLength(7);
    expect(words().at(-1)).toBe("+19");
  });
  it("say what your best is, and that it is the round of today", () => {
    const game = { ...newGame(), best: 2500, today: { day: "2026-12-30", best: 900 } };
    show(hudOf({ mode: "play", panel: false, game }));
    expect(place.textContent).toContain("Best 2,500");
    show(hudOf({ mode: "play", panel: false, game, day: "2026-12-30" }));
    expect(place.textContent).toContain("Best 900Round of today");
  });
});
