// @vitest-environment jsdom
/** The tutorial, from the first word to the last. The picture and where the bubble stands are left out. */
import { chancesNow, everybody, order, poseAt, replay, springsOf, strain } from "@games/race";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { MODES, type Mode } from "./config";
import { scriptOf, type View } from "./game";
import { Lesson } from "./Lesson";
import type { Hud } from "./play";
import { factsOf, LESSONS, type Step } from "./school";
import { forget, isTaught } from "./taught";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
/** The race on the screen, at a tick that a test says. */
const track = vi.hoisted(() => ({
  ...{ tick: 0, held: false, hud: null as unknown, tell: () => {}, mine: 0, sent: [] as number[] },
}));
vi.mock("./play", () => ({
  createPlay: (_: unknown, options: { send(action: object): Promise<unknown> }) => {
    let view: View | null = null;
    const listeners = new Set<() => void>();
    const look = () => {
      if (!view) return;
      const script = scriptOf(view);
      const race = replay(script);
      const poses = everybody.map((who) => poseAt(race, who, track.tick));
      const key = view.config.mode === "key";
      const own = view.tickets[0]?.who ?? 0;
      const bets = view.phase === "bet";
      const spring = bets
        ? { turns: track.mine, limit: springsOf(view.springs)[own]?.limit ?? 0 }
        : (replay(script, track.tick).springs?.[own] ?? { turns: 9, limit: 20 });
      const ran = view.phase === "race" && race.first && track.tick >= race.first.at;
      track.hud = {
        ...{ view, stage: view.phase, tick: track.tick, poses, order: order(poses), cop: 0 },
        ...{
          length: race.course.length,
          traps: [],
          said: null,
          first: ran ? race.first?.who : null,
        },
        spring: key ? { turns: spring.turns, strain: strain(spring) } : null,
        chances: key
          ? []
          : chancesNow({ ...race, ticks: race.ticks.slice(0, track.tick + 1), first: null }),
        ended: ran === true,
      };
      for (const each of listeners) each();
    };
    track.tell = look;
    return {
      get hud() {
        return track.hud;
      },
      watch: (each: () => void) => {
        listeners.add(each);
        return () => listeners.delete(each);
      },
      see: (next: View) => {
        if (next.phase === "bet") track.tick = 0;
        view = next;
        look();
      },
      mine: (_who: number, turns: number) => {
        track.mine = turns;
        look();
      },
      now: () => track.tick + 1,
      hold: (still: boolean) => {
        track.held = still;
      },
      turn: () => {
        if (view?.phase !== "race") return;
        track.sent.push(track.tick);
        void options.send({ type: "turn", round: 1, at: track.tick + 1, turns: 1 });
      },
      ...{ say() {}, hit() {}, laneUnder: () => 0, around: () => [], resize() {}, dispose() {} },
      ...{ picture: () => null, sound: { on: true, tap() {} } },
    };
  },
}));

let host: HTMLElement;
let root: Root;
const close = vi.fn();
beforeEach(() => {
  window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  Object.assign(track, { tick: 0, held: false, hud: null, mine: 0, sent: [] });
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
});
const learn = (first: Mode) =>
  act(async () => root.render(<Lesson first={first} onClose={close} />));

const words = () => host.querySelector(".point-bubble [aria-live]")?.textContent ?? "";
const press = (el: Element | null | undefined) =>
  act(async () => {
    if (!el) throw new Error(`Nothing to press at: ${words()}`);
    el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
  });
const tile = (lane: number) => host.querySelector(`.tc-tile[data-lane="${lane}"]`);
const key = (name: string) => host.querySelector<HTMLButtonElement>(`[data-key="${name}"]`);
const lit = () => [...host.querySelectorAll(".tc-lit")];
const onward = () => press(host.querySelector(".point-bubble .btn.primary"));
const until = (tick: number) =>
  act(async () => {
    track.tick = tick;
    track.tell();
  });
/** What a step says, with the numbers of what is on the screen. */
const saying = (step: Step) => {
  const hud = track.hud as Hud;
  return step.says(factsOf(hud.view, hud.chances)).join("");
};
const steps = (mode: Mode) => LESSONS[mode].steps as readonly Step[];

describe("the first race", () => {
  test("from the first word to the last, also when you tap everything else first", async () => {
    await learn("jump");
    expect(host.querySelector(".tc-plate")?.textContent).toBe("1 of 3: Jump over");
    for (const step of steps("jump")) {
      const { goes, when } = step;
      if (typeof when === "number") {
        // Nothing is said as long as they run.
        await until(when - 1);
        expect(words()).toBe("");
        expect(track.held).toBe(false);
        await until(when);
        expect(track.held).toBe(true);
      }
      if (when === "home") await until(80);
      expect(words()).toBe(saying(step));
      if (goes.does === "go") {
        expect(lit()).toEqual([key("go")]);
        await press(key("go"));
        continue;
      }
      if ("who" in goes) {
        expect(lit()).toEqual([tile(goes.who)]);
        const others = everybody.filter((k) => k !== goes.who);
        const before = words();
        await press(tile(others[1] as number));
        expect(words()).not.toBe(before);
        // Still the same one to tap.
        expect(lit()).toEqual([tile(goes.who)]);
        await press(tile(goes.who));
        continue;
      }
      if (step.at === "take") {
        await press(key("take"));
        expect(words()).toContain("Good thinking!");
      }
      await onward();
    }
    // After it comes the next way to play.
    expect(isTaught("jump")).toBe(true);
    expect(host.querySelector(".tc-plate")?.textContent).toBe("2 of 3: The key");
    expect(close).not.toHaveBeenCalled();
  });
});

describe("the race with the key", () => {
  test("wind until it creaks, start, and wind again when it is nearly empty", async () => {
    await learn("key");
    const all = steps("key");
    expect(host.querySelector(".tc-plate")?.textContent).toBe("1 of 3: The key");
    await onward();
    expect(words()).toBe(saying(all[1] as Step));
    let taps = 0;
    while (words() === saying(all[1] as Step) && taps++ < 30) await press(key("wind"));
    expect(words()).toContain("Hear it creak? Stop!");
    await press(key("wind"));
    expect(words()).toContain("Brave!");
    // Too many: it breaks, and here you get a new one.
    for (let k = 0; k < 5 && !words().includes("broke"); k++) await press(key("wind"));
    expect(words()).toContain("It broke!");
    await press(key("go"));
    expect(words()).toBe("");
    let tick = 1;
    while (words() === "" && tick < 60) await until(tick++);
    expect(words()).toContain("It is nearly empty");
    expect(track.held).toBe(true);
    await press(key("wind"));
    // Now it is about the race again: every tap counts, and nobody holds it up.
    expect(words()).toBe("");
    expect(track.held).toBe(false);
    await press(key("wind"));
    expect(track.sent).toHaveLength(2);
    await until(100);
    expect(words()).toMatch(/number|cop has yours/);
    expect(host.querySelectorAll(".tc-rules > div")).toHaveLength(3);
  });
});

test("the race with the tricks: a banana, an extra turn, and you win", async () => {
  await learn("tricks");
  const [pick, go, ahead, down, end] = steps("tricks") as [Step, Step, Step, Step, Step];
  expect(words()).toBe(saying(pick));
  await press(tile(LESSONS.tricks.own));
  expect(words()).toBe(saying(go));
  await press(key("go"));
  for (const step of [ahead, down]) {
    for (let tick = track.tick; tick <= (step.when as number); tick++) await until(tick);
    expect(words()).toBe(saying(step));
    await press(tile((step.goes as { who: number }).who));
    expect(words()).toBe("");
  }
  await until(90);
  expect(words()).toBe(saying(end));
  expect(words()).toContain("Yours gets away");
  await press(host.querySelector(".tc-reads .btn:not(.primary)"));
  expect(isTaught("tricks")).toBe(true);
  expect(close).toHaveBeenCalledTimes(1);
});

test("all three are there, whichever comes first, and the last one lets you play", async () => {
  for (const mode of MODES) {
    await act(async () => root.render(null));
    await learn(mode);
    expect(host.querySelector(".tc-plate")?.textContent).toMatch(/^1 of 3/);
    await press(host.querySelector('[aria-label="Stop the lesson"]'));
  }
  expect(close).toHaveBeenCalledTimes(3);
});
