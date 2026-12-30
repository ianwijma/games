// @vitest-environment jsdom
/** The lessons on the page, from the first word to the last. The picture and where the bubble stands are left out. */
import type { Thrown } from "@games/tumble";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { BETS } from "./cloth";
import { DEFAULTS, MODES, type Mode } from "./config";
import type { View } from "./game";
import { Learn } from "./Learn";
import { Lesson } from "./Lesson";
import { boxField, FIRST, SEVEN } from "./odds";
import { LESSONS, type Step } from "./school";
import type { Tap } from "./Table";
import { forget, isTaught } from "./taught";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const THROWN: Thrown = { from: [0, 6, 12], aside: 0.1, speed: 240, seed: 7 };
const page = vi.hoisted(() => ({ view: null as unknown, flies: false, tell: () => {} }));
vi.mock("@games/tumble", async (original) => ({
  ...(await original<typeof import("@games/tumble")>()),
  loadEngine: async () => ({}),
}));
vi.mock("./play", () => ({
  createPlay: () => {
    let hud: object | null = null;
    let before: View | null = null;
    const listeners = new Set<() => void>();
    const look = () => {
      const view = page.view as View;
      const cells = BETS.map(() => ({ left: 0, top: 0, width: 9, height: 9 }));
      // As the real one: while dice fly it shows how it was before them.
      const eyes = view.phase === "told" ? view.roll?.eyes : null;
      const shown = page.flies ? before : view;
      if (!page.flies) before = view;
      hud = { view: shown, flies: page.flies, eyes, cells, dice: { x: 0, y: 0 } };
      for (const each of listeners) each();
    };
    page.tell = look;
    return {
      get hud() {
        return hud;
      },
      watch: (each: () => void) => {
        listeners.add(each);
        return () => listeners.delete(each);
      },
      see: (view: View) => {
        page.view = view;
        look();
      },
      throwNow: async () => ({ n: (page.view as View).thrown + 1, thrown: THROWN, takes: 900 }),
      ...{ marks() {}, resize() {}, dispose() {}, refused() {}, picture: () => null },
      ...{ where: () => [], dice: [], rests: true },
      sound: { on: true, tap() {}, knock() {} },
    };
  },
}));

let host: HTMLElement;
let root: Root;
const close = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  Object.assign(page, { view: null, flies: false });
  localStorage.clear();
  forget();
  close.mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const learn = (mode: Mode) => act(async () => root.render(<Lesson mode={mode} onClose={close} />));
const words = () => host.querySelector(".point-bubble [aria-live]")?.textContent ?? "";
const press = (el: Element | null | undefined) =>
  act(async () => {
    if (!el) throw new Error(`Nothing to press at: ${words()}`);
    el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    el.dispatchEvent(new Event("pointerup", { bubbles: true }));
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
  });
const onward = () => press(host.querySelector(".point-bubble .btn.primary"));
const place = (tap: Tap) =>
  tap.startsWith("field")
    ? host.querySelectorAll(".td-fields button")[Number(tap.split(" ")[1])]
    : host.querySelector(`[data-key="${tap}"]`);
const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
/** The time goes on until somebody says something. */
async function untilWords() {
  for (let k = 0; k < 60 && words() === ""; k++) await wait(200);
}
const lit = () => [...host.querySelectorAll("[data-lit]")].map((el) => el.getAttribute("data-key"));

describe.each(MODES)("%s", (mode) => {
  test("from the first word to the last, also when you tap everything else first", async () => {
    await learn(mode);
    const { steps } = LESSONS[mode];
    for (const step of steps as readonly Step[]) {
      await untilWords();
      expect(words()).toBe(step.words.join(""));
      if (step.goes === "next") {
        await onward();
        continue;
      }
      // Everything that is not it: it says why, or it does nothing at all.
      const before = JSON.stringify(page.view);
      const keys: Tap[] = ["ready", "jump", "stay", "lock", "on"];
      for (const tap of [...keys, `field ${FIRST}`, `field ${SEVEN}`] as Tap[]) {
        if (tap === step.goes || !place(tap)) continue;
        await press(place(tap));
        const answer = step.not?.(tap);
        if (answer) expect(words()).toBe(answer.join(""));
      }
      expect(JSON.stringify(page.view)).toBe(before);
      if (!step.goes.startsWith("field")) {
        expect(lit()).toEqual(step.goes === "throw" ? [] : [step.goes]);
      }
      await press(place(step.goes));
    }
    expect(host.querySelectorAll(".td-rules > div")).toHaveLength(3);
    expect(isTaught(mode)).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
  });

  test("can be stopped, and is not learned then", async () => {
    await learn(mode);
    await press(host.querySelector('[aria-label="Stop the lesson"]'));
    expect(close).toHaveBeenCalledTimes(1);
    expect(isTaught(mode)).toBe(false);
  });
});

test("nothing is said while the dice fly, and the time waits for them", async () => {
  await learn("jump");
  page.flies = true;
  await press(place("throw"));
  await wait(9000);
  expect(words()).toBe("");
  // On a slow phone they are still in the air: the result does not go by in the meantime.
  expect((page.view as View).phase).toBe("told");
  page.flies = false;
  await act(async () => page.tell());
  await untilWords();
  expect(words()).toContain("A 4: 20% more");
  // And somebody who reads has all the time.
  await wait(60_000);
  expect(words()).toContain("A 4: 20% more");
});

test("shows all the ways to throw a 7 and a 6", async () => {
  await learn("number");
  await press(place("throw"));
  await untilWords();
  const rows = [...host.querySelectorAll(".td-ways p")];
  expect(rows.map((row) => row.querySelectorAll("rect").length)).toEqual([12, 10]);
  expect(rows.map((row) => row.lastChild?.textContent)).toEqual(["55%", "45%"]);
  // Only there.
  await onward();
  expect(host.querySelector(".td-ways")).toBeNull();
});

test("on the 7 a chip is just as good, and it says so", async () => {
  await learn("number");
  await press(place("throw"));
  await untilWords();
  await onward();
  await press(place(`field ${SEVEN}`));
  expect(words()).toContain("Just as good!");
  await press(place(`field ${boxField(5)}`));
  expect(words()).toContain("Comes next");
  await press(place(`field ${FIRST}`));
  expect(words()).toContain("Now tap the 8");
});

test("the lobby has the lesson of the way that is chosen", async () => {
  const config = { ...DEFAULTS, mode: "board" } as const;
  await act(async () =>
    root.render(<Learn {...{ config, onChange() {}, disabled: false, seats: [] }} />),
  );
  const button = () => host.querySelector(".btn.small");
  expect(button()?.textContent).toBe("New here? Learn it in a minute");
  await press(button());
  expect(words()).toContain("Light all six boxes");
  await press(host.querySelector('[aria-label="Stop the lesson"]'));
  expect(host.querySelector(".td-lesson")).toBeNull();
});
