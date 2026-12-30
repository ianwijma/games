// @vitest-environment jsdom
/** The tutorial, from the first word to the last. The picture and where the bubble stands are left out. */
import type { PokerView } from "@games/cards/poker";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { bookNow, forgetBook } from "./book";
import { Lesson } from "./Lesson";
import type { Hud } from "./play";
import { LESSONS } from "./school";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
/** Everything lies there at once, unless a test says something else. */
const table = vi.hoisted(() => ({ hud: {} as Partial<Hud>, tell: () => {} }));
vi.mock("./svg-paint", () => ({ svgPaint: async () => () => {} }));
vi.mock("./play", async (original) => {
  const { momentOf } = await original<typeof import("./play")>();
  return {
    momentOf,
    createPlay: () => {
      let view: PokerView | null = null;
      let hud: unknown = null;
      /** In the open hands your own cards are turned over for you. */
      let seen = false;
      const listeners = new Set<() => void>();
      const look = () => {
        hud = {
          moment: view ? momentOf(view) : "",
          seats: Object.fromEntries(
            (view?.seats ?? []).map((s) => [
              s.seat,
              {
                did: s.out ? "out" : s.got > 0 ? "won" : "",
                cards: s.cards.filter((c) => c >= 0),
                ...{ got: s.got, put: s.put },
              },
            ]),
          ),
          table: { pot: 0, board: view?.board ?? [], told: view?.phase === "show" },
          ...{ ready: true, moving: false, waits: true, seen },
          ...table.hud,
        };
        for (const each of listeners) each();
      };
      table.tell = look;
      return {
        get hud() {
          return hud;
        },
        watch: (each: () => void) => {
          listeners.add(each);
          return () => listeners.delete(each);
        },
        see: (next: PokerView) => {
          if (next.hand !== view?.hand) seen = false;
          view = next;
          look();
        },
        look: () => {
          seen = true;
          look();
        },
        ...{ resize() {}, label() {}, press() {}, drag() {}, release() {}, dispose() {} },
        ...{ raise() {}, lies: () => [], quick: false },
        ...{ sound: { on: true, tap() {} }, picture: () => null },
      };
    },
  };
});

let host: HTMLElement;
let root: Root;
const close = vi.fn();
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  table.hud = {};
  localStorage.clear();
  forgetBook();
  close.mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<Lesson onClose={close} />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const words = () => host.querySelector(".point-bubble [aria-live]")?.textContent ?? "";
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>(".fp-bar .btn")];
const button = (name: string) => buttons().find((b) => b.textContent?.startsWith(name));
const lit = () => host.querySelector(".fp-lit")?.textContent ?? "";
async function press(el: Element | null | undefined) {
  if (!el) throw new Error(`Nothing to press at: ${words()}`);
  await act(async () => (el as HTMLElement).click());
  // Whoever went out watches the others play on, one question after the other.
  for (let n = 0; n < 5; n++) await act(async () => vi.advanceTimersByTime(300));
}
const NAMES = { out: "Out", stay: "Stay", double: "Double" } as const;

test("from the first word to the last, also when you try everything that is worth less first", async () => {
  for (const { steps, title } of LESSONS) {
    expect(host.querySelector(".fp-plate")?.textContent).toBe(title);
    for (const step of steps) {
      expect(words()).toBe(step.says + step.why);
      if (step.goes === "next") {
        expect(buttons().every((b) => b.disabled)).toBe(true);
        await press(host.querySelector(".point-bubble .btn"));
        continue;
      }
      if (step.goes === "lift") {
        // A finger on the table, and off again.
        table.hud = { seen: true };
        await act(async () => table.tell());
        expect(words()).toContain(step.says);
        table.hud = {};
        await act(async () => table.tell());
        continue;
      }
      expect(lit()).toBe(step.ask ? "" : button(NAMES[step.goes])?.textContent);
      for (const [choice, why] of Object.entries(step.not ?? {})) {
        const name = NAMES[choice as keyof typeof NAMES];
        await press(button(name));
        expect(words()).toBe(`${name}?${why}`);
        expect(button(name)?.disabled).toBe(true);
        expect(lit()).toContain(NAMES[step.goes]);
      }
      await press(button(NAMES[step.goes]));
    }
  }
  expect(close).toHaveBeenCalledTimes(1);
  expect(bookNow().taught).toBe(true);
});

test("no words and no buttons while something still moves", async () => {
  table.hud = { moving: true };
  await act(async () => table.tell());
  expect(words()).toBe("");
  expect(host.querySelector(".fp-anywhere")).toBeNull();
  expect(buttons().every((b) => b.disabled)).toBe(true);
});

test("a tap anywhere goes on, but not at once: somebody may just be tapping", async () => {
  const now = vi.spyOn(performance, "now").mockReturnValue(performance.now());
  const first = words();
  await press(host.querySelector(".point-bubble .btn"));
  const second = words();
  expect(second).not.toBe(first);
  await press(host.querySelector(".fp-anywhere"));
  expect(words()).toBe(second);
  now.mockReturnValue(performance.now() + 1000);
  await press(host.querySelector(".fp-anywhere"));
  expect(words()).not.toBe(second);
  now.mockRestore();
});

test("how often each of them wins stands with their name, only when all cards lie open", async () => {
  const names = () => [...host.querySelectorAll(".fp-name")].map((n) => n.textContent);
  expect(names()).toEqual(["You36%", "Mo32%", "Sam23%", "Jo9%"]);
});
