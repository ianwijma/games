// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Lobby } from "./Lobby";
import { LEVELS, type Setup } from "./setup";
import { readChoice, readSave, writeBest, writeSave } from "./store";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
// The physics are not for here.
vi.mock("@games/claw", async (all) => ({
  ...(await all<object>()),
  loadEngine: () => Promise.reject(new Error("not here")),
}));

let root: Root;
let box: HTMLElement;
const play = vi.fn();
beforeEach(() => {
  localStorage.clear();
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

const open = () => {
  play.mockClear();
  act(() => root.unmount());
  root = createRoot(box);
  act(() => root.render(<Lobby title="Claw machine" onPlay={play} />));
};
const named = (text: string) =>
  [...box.querySelectorAll("button")].find((b) => b.textContent === text);
const tap = (text: string) => act(() => named(text)?.click());
const group = (title: string) =>
  [...box.querySelectorAll("fieldset")].find(
    (set) => set.querySelector("legend")?.textContent === title,
  );
/** What is on in this row. */
const now = (title: string) =>
  [...(group(title)?.querySelectorAll("label") ?? [])].find(
    (label) => label.querySelector("input")?.checked,
  )?.textContent;
const pick = (title: string, text: string) =>
  act(() =>
    [...(group(title)?.querySelectorAll("label") ?? [])]
      .find((label) => label.textContent === text)
      ?.querySelector("input")
      ?.click(),
  );
const folded = () => !box.querySelector("details")?.open;
const setup = (level: keyof typeof LEVELS): Setup => ({ ...LEVELS[level].values, level });

describe("the lobby", () => {
  it("begins on medium, folded in, and a level sets everything", () => {
    open();
    expect([now("Difficulty"), folded()]).toEqual(["Medium", true]);
    pick("Difficulty", "Hard");
    expect(folded()).toBe(true);
    expect(now("Toys in the box")).toBe("20");
    expect(now("How strong the claw is")).toBe("Weak");
    expect(now("How fast the claw goes")).toBe("Fast");
    expect(now("Time limit to aim")).toBe("20 s");
    tap("Start");
    expect(play).toHaveBeenCalledExactlyOnceWith("endless", setup("hard"));
  });

  it("goes to custom when you change one of them, and folds out", () => {
    open();
    pick("Difficulty", "Easy");
    pick("When you win toys", "Play it empty");
    expect([now("Difficulty"), folded()]).toEqual(["Custom", false]);
    // The rest stays as it was on easy.
    const own = { ...LEVELS.easy.values, refill: false };
    tap("Start");
    expect(play).toHaveBeenCalledExactlyOnceWith("endless", { ...own, level: "custom" });
    // And the next time it is still there, folded out.
    open();
    expect([now("Difficulty"), folded()]).toEqual(["Custom", false]);
    expect(readChoice().own).toEqual(own);
  });

  it("folds out on custom, and gives you your own settings back", () => {
    open();
    pick("Difficulty", "Custom");
    expect(folded()).toBe(false);
    // The first time they are those of the level before.
    expect(now("Toys in the box")).toBe("30");
    pick("Toys in the box", "10");
    pick("Difficulty", "Hard");
    expect(now("Toys in the box")).toBe("20");
    pick("Difficulty", "Custom");
    expect(now("Toys in the box")).toBe("10");
  });

  it("goes on with your game on its own machine, whatever you set for the next one", () => {
    const save = { box: new Uint8Array(4), toys: 17, setup: setup("hard") };
    writeSave("endless", { ...save, run: null });
    writeSave("plays", { ...save, run: { left: 6, won: 4, best: null } });
    open();
    expect(box.querySelector(".facts")?.textContent).toContain("17 toys");
    expect(box.querySelector(".facts")?.textContent).toContain("Hard");
    pick("Difficulty", "Easy");
    tap("Keep playing");
    expect(play).toHaveBeenCalledExactlyOnceWith("endless", setup("hard"));
    pick("How you play", "20 plays");
    expect(box.querySelector(".facts")?.textContent).toContain("6 of 20");
    tap("New game");
    expect(play).toHaveBeenLastCalledWith("plays", setup("easy"));
    expect([readSave("plays"), readSave("endless")?.toys]).toEqual([null, 17]);
  });

  it("says your best on the level that is on", () => {
    writeBest("hard", 8);
    open();
    pick("Difficulty", "Hard");
    expect(box.textContent).not.toContain("Your best");
    pick("How you play", "20 plays");
    expect(box.textContent).toContain("Your best on Hard: 8 toys");
    pick("Difficulty", "Easy");
    expect(box.textContent).not.toContain("Your best");
  });
});
