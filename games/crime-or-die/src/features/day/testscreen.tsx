/**
 * One screen of the day on its own, on a page without a browser: what it shows, what somebody can press on it, and a code for all of its
 * HTML. The time only passes when a test says so. It is the real screen: what a test makes up is the page of a player, with only what these
 * screens ask of it. Where each of them stands on the whole board: `room/board.test.tsx`.
 */
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { hashText } from "../../map/num";
import type { Row, Run } from "../../play/run";
import { newRun, noTally } from "../../room/run";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

/** For a whole test file: every test begins with an empty page. */
export function onScreen() {
  let root: Root;
  const screen = {
    box: null as unknown as HTMLElement,
    draws: (what: ReactElement | null) => act(() => root.render(what)),
    wait: (ms: number) => act(() => vi.advanceTimersByTime(ms)),
    /** Something happens that is no press of a button, such as news from the city. */
    does: (what: () => void) => act(what),
    /** The text of all that fits, in its order. */
    texts: (where: string) => [...screen.box.querySelectorAll(where)].map((el) => el.textContent),
    button(says: string): HTMLButtonElement {
      const all = [...screen.box.querySelectorAll("button")].filter((b) => b.textContent === says);
      expect(all, says).toHaveLength(1);
      return all[0] as HTMLButtonElement;
    },
    press: (says: string) => act(() => screen.button(says).click()),
    /** What the whole of it looks like, as one number. */
    code: () => hashText(screen.box.innerHTML),
    gone: () => act(() => root.render(null)),
  };
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout"] });
    screen.box = document.createElement("div");
    document.body.append(screen.box);
    root = createRoot(screen.box);
  });
  afterEach(() => {
    act(() => root.unmount());
    screen.box.remove();
    // Whoever leaves a clock behind goes on looking for ever.
    const left = vi.getTimerCount();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    globalThis.IS_REACT_ACT_ENVIRONMENT = false;
    expect(left, "clocks that still run").toBe(0);
  });
  return screen;
}

const NAMES: Record<string, string> = { ann: "Ann", bo: "Bo", cy: "Cy", di: "Di" };
export const nameOf = (id: string): string => NAMES[id] ?? "?";
export const people = (...ids: string[]) => ids.map((id) => ({ id, name: nameOf(id) }));
/** Another one for everybody, and one for who is gone. */
const COLOURS: Record<string, string> = { ann: "rgb(1, 2, 3)", bo: "rgb(4, 5, 6)", cy: "gold" };
export const colour = (id: string): string => COLOURS[id] ?? "grey";

/** The second day of a run of two, in the middle of it. */
export const runOf = (more: Partial<Run> = {}): Run => ({
  ...newRun({ difficulty: "normal", growth: "step", minutes: 10 }, 0, 2),
  ...{ phase: "day", day: 2, since: 1000, until: 1600, quota: 7500 },
  ...more,
});
export const rowOf = (id: string, more: Partial<Row> = {}): Row => ({
  ...noTally(),
  ...{ id, name: nameOf(id) },
  ...more,
});
