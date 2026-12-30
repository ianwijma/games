// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clear, newProgress, TOOLS, toolOf } from "./game";
import { Over } from "./Over";
import type { Hud } from "./play";
import { Ring } from "./Ring";
import { AllShelves } from "./ShelfSheet";
import { Tools } from "./Tools";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let place: HTMLElement;
const show = (what: ReactNode) => act(() => root.render(what));
const one = (q: string) => place.querySelector<HTMLElement>(q) as HTMLElement;
const all = (q: string) => [...place.querySelectorAll<HTMLButtonElement>(q)];
const press = (el: HTMLElement | undefined) =>
  act(() => void el?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
beforeEach(() => {
  place = document.body.appendChild(document.createElement("div"));
  root = createRoot(place);
});
afterEach(() => {
  act(() => root.unmount());
  place.remove();
});
const HUD: Hud = {
  ...{ turns: 3, used: 1, shots: 0, cans: 4, all: 6, tool: toolOf("leather"), over: null },
};

describe("the ring", () => {
  const play = { fire: vi.fn(), middle: () => ({ x: 200, y: 150 }) };
  const area = () => one(".unc-touch");
  const event = (type: string, x: number, y: number, pointerType: string, target = area()) => {
    const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
    Object.assign(e, { pointerId: 1, pointerType });
    act(() => void target.dispatchEvent(e));
  };
  beforeEach(() => {
    play.fire.mockClear();
    // jsdom has no sizes, and the ring asks for them at once.
    const size = { left: 0, top: 0, width: 400, height: 600 } as DOMRect;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(size);
    show(<Ring play={play} shelf={1} active hint={false} />);
    area().setPointerCapture = () => {};
  });
  afterEach(() => vi.restoreAllMocks());

  it("goes a bit further than a thumb that is far below it, and throws when that lets go", () => {
    event("pointerdown", 180, 500, "touch");
    event("pointermove", 200, 480, "touch");
    event("pointermove", 220, 460, "touch");
    expect(play.fire).not.toHaveBeenCalled();
    event("pointerup", 220, 460, "touch");
    expect(play.fire.mock.calls).toEqual([[250, 100]]);
  });

  it("stays where it was for the next throw", () => {
    event("pointerdown", 180, 500, "touch");
    event("pointermove", 220, 500, "touch");
    event("pointerup", 220, 500, "touch");
    event("pointerdown", 60, 550, "touch");
    event("pointerup", 60, 550, "touch");
    expect(play.fire.mock.calls).toEqual([
      [250, 150],
      [250, 150],
    ]);
  });

  it("does not throw when a phone takes the finger away, and never leaves the screen", () => {
    event("pointerdown", 180, 500, "touch");
    event("pointermove", 900, -900, "touch");
    event("pointercancel", 900, -900, "touch");
    expect(play.fire).not.toHaveBeenCalled();
    event("pointerdown", 100, 500, "touch");
    event("pointerup", 100, 500, "touch");
    expect(play.fire.mock.calls).toEqual([[386, 14]]);
  });

  it("is the pointer of a mouse, and a click throws at once", () => {
    event("pointermove", 90, 80, "mouse");
    event("pointerdown", 91, 82, "mouse");
    expect(play.fire.mock.calls).toEqual([[91, 82]]);
  });

  it("is in the middle when you throw before the first picture, and does not jump back after it", () => {
    // The stall knows its size only after the ring is there. No picture was drawn yet: on a slow phone that takes long.
    const pictures = new Map<number, FrameRequestCallback>();
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((next) => {
      pictures.set(pictures.size + 1, next);
      return pictures.size;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => void pictures.delete(id));
    let middle = { x: 0, y: 0 };
    const late = { fire: play.fire, middle: () => middle };
    show(<Ring play={late} shelf={2} active hint={false} />);
    middle = { x: 200, y: 150 };
    const press = (key: string) => {
      act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key })));
    };
    press("ArrowLeft");
    press(" ");
    expect(play.fire.mock.calls).toEqual([[188, 150]]);
    act(() => {
      for (const next of pictures.values()) next(16);
    });
    press(" ");
    expect(play.fire.mock.calls[1]).toEqual([188, 150]);
  });

  it("does nothing when there is nothing to throw", () => {
    show(<Ring play={play} shelf={1} active={false} hint={false} />);
    event("pointerdown", 91, 82, "mouse");
    event("pointerdown", 180, 500, "touch");
    event("pointerup", 180, 500, "touch");
    expect(play.fire).not.toHaveBeenCalled();
  });
});

describe("what you throw with", () => {
  const take = vi.fn();
  beforeEach(() => take.mockClear());

  it("says how many stars it takes, and is only yours after that", () => {
    const progress = { stars: [3, 3] };
    show(<Tools progress={progress} hud={HUD} everything={false} onTake={take} />);
    const buttons = all(".unc-tools button");
    expect(buttons).toHaveLength(TOOLS.length);
    expect(buttons[2]?.getAttribute("aria-label")).toBe("Golf ball, with 13 stars");
    press(buttons[2]);
    expect(take).not.toHaveBeenCalled();
    press(buttons[1]);
    expect(take).toHaveBeenCalledWith(toolOf("cork"));
  });

  it("listens to the numbers on a keyboard, but not for what is not yours", () => {
    show(<Tools progress={{ stars: [3, 3] }} hud={HUD} everything={false} onTake={take} />);
    for (const key of ["2", "6"])
      act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key })));
    expect(take.mock.calls).toEqual([[toolOf("cork")]]);
  });

  it("says how many shots a turn still has", () => {
    const hud = { ...HUD, tool: toolOf("cork"), shots: 1 };
    show(<Tools progress={{ stars: [] }} hud={hud} everything onTake={take} />);
    expect(one(".unc-now").textContent).toContain("1 shot left in this turn");
  });
});

describe("when it is over", () => {
  const does = { onNext: vi.fn(), onAgain: vi.fn(), onTake: vi.fn() };
  beforeEach(() => {
    for (const f of Object.values(does)) f.mockClear();
  });

  it("goes on after a win, and shows what is new", () => {
    const progress = { ...newProgress(), stars: [3] };
    const news = clear(progress, 1, 2);
    const hud = { ...HUD, used: 3, over: { stars: 2 } };
    show(<Over hud={hud} news={news} progress={progress} best={2} {...does} />);
    expect(one("h1").textContent).toBe("All down!");
    expect(one(".unc-over .unc-stars").getAttribute("aria-label")).toBe("2 of 3 stars");
    expect(one(".solo-won").textContent).toContain("Cork gun");
    expect(document.activeElement?.textContent).toBe("Next shelf");
    press(all(".solo-won button")[0]);
    expect(does.onTake).toHaveBeenCalledWith(toolOf("cork"));
    press(all(".solo-go .primary")[0]);
    expect(does.onNext).toHaveBeenCalled();
  });

  it("begins again when cans still stand, and lets you go past it", () => {
    const hud = { ...HUD, over: { left: 1 } };
    show(<Over hud={hud} news={null} progress={newProgress()} best={2} {...does} />);
    expect(one("h1").textContent).toBe("One can left!");
    press(all(".solo-go .primary")[0]);
    expect([does.onAgain.mock.calls.length, does.onNext.mock.calls.length]).toEqual([1, 0]);
    press(all(".solo-go .btn")[1]);
    expect(does.onNext).toHaveBeenCalled();
  });

  it("says what stars are for until the first ball or gun is yours", () => {
    const hud = { ...HUD, over: { stars: 2 } };
    const with_ = (stars: number[]) =>
      show(
        <Over {...{ hud, news: null, best: 2, ...does }} progress={{ ...newProgress(), stars }} />,
      );
    with_([2]);
    expect(one(".unc-why").textContent).toContain("Stars open new balls and guns");
    with_([3, 2]);
    expect(place.querySelector(".unc-why")).toBeNull();
  });

  it("does not offer a next shelf that is closed", () => {
    const hud = { ...HUD, over: { left: 3 } };
    const nothing = { ...does, onNext: null };
    show(<Over hud={hud} news={null} progress={newProgress()} best={2} {...nothing} />);
    expect(all(".solo-go .btn")[1]?.disabled).toBe(true);
  });
});

describe("all the shelves", () => {
  beforeEach(() => {
    // jsdom has no dialogs that open.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
  });

  it("opens the ones that you may play, and hides the names of the others", () => {
    const go = vi.fn();
    const progress = { ...newProgress(), stars: [3, 0, 1], shelf: 2 };
    show(<AllShelves progress={progress} everything={{ on: false }} onGo={go} />);
    const shelves = all(".unc-places button");
    expect(shelves).toHaveLength(30);
    expect(shelves.filter((b) => !b.disabled)).toHaveLength(5);
    expect(shelves[5]?.textContent).toContain("?");
    expect(shelves[2]?.getAttribute("aria-current")).toBe("true");
    press(shelves[4]);
    expect(go).toHaveBeenCalledWith(4);
    // The switch is only there for who tries a preview.
    expect(all(".unc-shelves input")).toHaveLength(0);
  });
});
