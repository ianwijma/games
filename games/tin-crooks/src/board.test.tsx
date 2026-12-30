// @vitest-environment jsdom
/** The buttons around the race: when they work, and what they ask for. The picture and the sound are left out. */
import { createRandom } from "@games/game";
import { chancesNow, everybody, order, poseAt, replay, springsOf } from "@games/race";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Board } from "./Board";
import {
  type Action,
  type Config,
  DEFAULTS,
  game,
  type State,
  scriptOf,
  TICK_MS,
  type View,
} from "./game";
import type { Hud } from "./play";
import { Settings } from "./Settings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
/** What the picture says that there is to see, unless a test says something else, and what it was asked. */
const track = vi.hoisted(() => ({
  ...{ hud: {} as object, turned: 0, said: [] as string[], tick: 20, mine: [] as unknown[] },
}));
vi.mock("./play", () => ({
  createPlay: () => {
    let hud: Hud | null = null;
    const listeners = new Set<() => void>();
    return {
      get hud() {
        return hud;
      },
      watch: (each: () => void) => {
        listeners.add(each);
        return () => listeners.delete(each);
      },
      see: (view: View) => {
        const race = replay(scriptOf(view), track.tick);
        const poses = everybody.map((who) => poseAt(race, who, track.tick));
        hud = {
          ...{ view, tick: track.tick, poses, order: order(poses), cop: 0, said: null },
          ...{ stage: view.phase === "over" ? "home" : view.phase, first: null, spring: null },
          ...{ length: race.course.length, traps: race.course.traps.map((t) => t.cell) },
          ended: false,
          chances: view.config.mode === "key" ? [] : chancesNow(race),
          ...track.hud,
        };
        for (const each of listeners) each();
      },
      mine: (...all: unknown[]) => {
        track.mine = all;
      },
      now: () => track.tick + 1,
      turn: () => {
        track.turned++;
      },
      say: (text: string) => track.said.push(text),
      ...{ hit() {}, laneUnder: () => 0, resize() {}, dispose() {}, picture: () => null },
      ...{ hold() {}, around: () => [] },
      sound: { on: true, tap() {} },
    };
  },
}));

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(track, { hud: {}, turned: 0, said: [], tick: 20 });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

/** A room without a room: what somebody asks for happens at once. */
async function evening(friends: number, chosen: Partial<Config> = {}) {
  const ctx = { now: 0, random: createRandom(8) };
  const ids = Array.from({ length: friends }, (_, k) => `p${k}`);
  const config = { ...DEFAULTS, fill: 0 as const, ...chosen };
  const state: State = game.setup({ ...ctx, players: ids, config });
  const asked: Action[] = [];
  const names = ["Ann", "Mo", "Sam"];
  const does = (seat: number, action: Action) =>
    game.apply(state, action, { ...ctx, actor: `p${seat}` });
  const players = ids.map((id, k) => ({ id, name: names[k], isOwner: k === 0, isYou: k === 0 }));
  const show = () =>
    act(async () =>
      root.render(
        <Board
          view={structuredClone(game.view(state, "p0"))}
          me="p0"
          players={players as never}
          config={config}
          phase={state.phase === "over" ? "ended" : "playing"}
          isOwner={true}
          act={async (action) => {
            asked.push(action);
            does(0, action);
          }}
          backToLobby={async () => {}}
          serverNow={() => 0}
          leave={() => {}}
        />,
      ),
    );
  await show();
  /** The race is on, and so far on the screen. */
  const until = async (tick: number) => {
    const to = (state.at as number) + tick * TICK_MS;
    while (state.phase === "race" && (state.deadline as number) <= to) {
      ctx.now = (state.deadline as number) + 1;
      game.onDeadline?.(state, ctx);
    }
    ctx.now = to;
    track.tick = tick;
    await show();
  };
  const home = async () => {
    while (state.phase === "race") {
      ctx.now = (state.deadline as number) + 1;
      game.onDeadline?.(state, ctx);
    }
    await show();
  };
  return { state, asked, does, show, until, home };
}
const all = () => [...host.querySelectorAll("button")];
const button = (text: string) =>
  all().find((b) =>
    (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(text),
  ) as HTMLButtonElement;
const press = (text: string) => act(async () => button(text).click());
/** A finger that comes down: that is when a crook hears it. */
const touch = (text: string) =>
  act(async () => button(text).dispatchEvent(new Event("pointerdown", { bubbles: true })));
const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));
const text = (query: string) => host.querySelector(query)?.textContent ?? "";

describe("before a race", () => {
  test("you choose one, read about it, and say that you are ready", async () => {
    const { state, asked, show } = await evening(2);
    expect(text(".tc-info")).toContain("Who gets to the car first?");
    expect(button("Go").disabled).toBe(true);
    await touch("Quiet Carl");
    expect(text(".tc-info")).toContain("Saves it for the end");
    expect(button("Quiet Carl").getAttribute("aria-pressed")).toBe("true");
    expect(asked).toEqual([{ type: "pick", round: 1, who: 3, turns: 0, ready: false }]);
    await press("Go");
    expect(asked[1]).toEqual({ type: "pick", round: 1, who: 3, turns: 0, ready: true });
    await show();
    expect(button("Ready").disabled).toBe(true);
    expect(text(".tc-plate")).toContain("Waiting for Mo");
    // Another one after all: then you are not ready any more.
    await touch("Lefty");
    expect(state.ready[0]).toBe(false);
    expect(button("Go").disabled).toBe(false);
  });

  test("every crook says its chance, and what your money brings", async () => {
    track.tick = 0;
    const { state } = await evening(1);
    const chances = chancesNow(replay(scriptOf(state)));
    const label = button("Auntie").getAttribute("aria-label") as string;
    const [, percent, brings] = label.match(/(\d+)%, brings \$([\d,]+)/) as RegExpMatchArray;
    expect(Number(percent)).toBe(Math.round((chances[1] as number) * 100));
    const much = Number((brings as string).replace(",", ""));
    expect(much).toBe(Math.round(100 / (chances[1] as number)));
  });

  test("a click of a mouse is heard once, and Enter works too", async () => {
    const { asked } = await evening(1);
    const lefty = button("Lefty");
    await act(async () => {
      lefty.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      lefty.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    });
    expect(asked).toHaveLength(1);
    await act(async () => {
      button("Auntie").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    });
    expect(asked[1]).toMatchObject({ who: 1 });
  });
});

describe("while they run", () => {
  const started = async (chosen: Partial<Config>, friends = 1) => {
    const own = await evening(friends, chosen);
    await touch("Auntie");
    for (let s = 1; s < friends; s++) {
      own.does(s, { type: "pick", round: 1, who: 4, turns: 0, ready: true });
    }
    await press(chosen.mode === "key" ? "Start" : "Go");
    expect(own.state.phase).toBe("race");
    own.asked.length = 0;
    return own;
  };

  test("a tap on another one jumps over, at the next tick", async () => {
    const { state, asked, until, show } = await started({ mode: "jump" });
    await until(12);
    expect(text(".tc-info")).toContain("Auntie brings you");
    await touch("Auntie");
    expect(asked).toEqual([]);
    await touch("Quiet Carl");
    expect(asked).toEqual([{ type: "jump", round: 1, at: 13, who: 3 }]);
    expect(state.tickets[0]).toMatchObject({ who: 3, jumps: 1 });
    await show();
    expect(text(".tc-info")).toContain("Quiet Carl brings you");
    await press("Take $");
    expect(asked[1]).toEqual({ type: "jump", round: 1, at: 13, who: null });
    await show();
    expect(text(".tc-info")).toContain("It is safe with you");
    expect(button("Tap one to get back in").disabled).toBe(true);
  });

  test("says so when a jump came too late", async () => {
    const own = await started({ mode: "jump" });
    await own.until(12);
    own.state.done = true;
    await touch("Quiet Carl");
    await own.show();
    expect(own.state.tickets[0]).toMatchObject({ who: 1 });
    expect(track.said).toEqual(["Too late for Quiet Carl"]);
  });

  test("with tricks it is a banana, and nobody is told who the others have", async () => {
    const { asked, until, state, show } = await started({ mode: "tricks" }, 3);
    await until(10);
    expect(host.querySelector(".tc-tiles .tc-token")).toBeNull();
    expect(text(".tc-info")).toContain("3 tricks left");
    await touch("Lefty");
    expect(asked).toEqual([{ type: "trick", round: 1, at: 11, who: 0 }]);
    state.tricks[0] = 0;
    await show();
    expect(text(".tc-info")).toContain("No tricks left");
    await touch("Lefty");
    expect(asked).toHaveLength(1);
  });

  test("a turn of the key goes to the race, and not to the room by itself", async () => {
    const { asked, until } = await started({ mode: "key" });
    await until(10);
    await touch("Wind");
    await touch("Wind");
    expect(track.turned).toBe(2);
    // `play.ts` sends them, together when they come quickly.
    expect(asked).toEqual([]);
    await touch("Lefty");
    expect(asked).toEqual([]);
  });
});

describe("the key before a race", () => {
  test("every tap is a turn, and the room hears of them together", async () => {
    const { asked, state } = await evening(1, { mode: "key" });
    expect(button("Wind").disabled).toBe(true);
    await touch("Grandpa");
    asked.length = 0;
    for (let k = 0; k < 5; k++) await touch("Wind");
    expect(track.mine).toEqual([4, 5, false]);
    expect(asked).toEqual([]);
    await wait(400);
    expect(asked).toEqual([{ type: "pick", round: 1, who: 4, turns: 5, ready: false }]);
    // Another one has a spring of its own.
    await touch("Lefty");
    expect(state.wound).toEqual([0, 0, 0, 0, 0, 0]);
  });

  test("too many of them, and it is broken: then you can only start", async () => {
    const { state } = await evening(1, { mode: "key" });
    await touch("Lefty");
    const limit = springsOf(state.springs)[0]?.limit as number;
    for (let k = 0; k < limit + 4; k++) await touch("Wind");
    expect(track.mine).toEqual([0, limit + 1, true]);
    expect(button("Wind").disabled).toBe(true);
    await press("Start");
    expect(state.phase).toBe("race");
    expect(replay(scriptOf(state)).ticks[0]?.[0]?.down).toBeGreaterThan(0);
  });
});

test("the menu shows how it works, for the way that is played now, and back again", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const { state } = await evening(1, { mode: "tricks" });
  await press("Menu");
  await press("Show me how it works");
  expect(text(".tc-lesson .tc-plate")).toBe("1 of 3: Dirty tricks");
  await press("Stop the lesson");
  expect(host.querySelector(".tc-lesson")).toBeNull();
  // What you do in there is no part of the evening.
  expect(state).toMatchObject({ phase: "bet", tickets: [null] });
});

describe("after a race", () => {
  test("says who got away and what it brought, and goes on", async () => {
    const { state, asked, home } = await evening(1);
    await touch("The Twin");
    await press("Go");
    await home();
    expect(text(".tc-first")).toMatch(/gets away!$/);
    expect(text(".tc-gains [data-you]")).toContain("The Twin");
    await press("Next race");
    expect(asked[asked.length - 1]).toEqual({ type: "next", round: 1 });
    expect(state).toMatchObject({ phase: "bet", round: 2 });
  });

  test("the last one ends the evening", async () => {
    const { state, home, show } = await evening(2, { races: 5 });
    state.round = 5;
    await show();
    expect(text(".tc-plate")).toContain("Last race: 3 times the money");
    state.phase = "home";
    Object.assign(state, { places: [...everybody], money: [50, 900], gains: [0, 900] });
    await home();
    expect(button("Who won?")).toBeDefined();
    state.phase = "over";
    await show();
    expect(text(".result h2")).toBe("Mo has the most");
  });
});

describe("the settings", () => {
  const settings = async (config: Partial<Config>) => {
    const asked: Config[] = [];
    await act(async () =>
      root.render(
        <Settings
          config={{ ...DEFAULTS, ...config }}
          onChange={(c) => asked.push(c)}
          disabled={false}
        />,
      ),
    );
    const pick = (id: string, value: string) =>
      act(async () => {
        const select = host.querySelector(`#${id}`) as HTMLSelectElement;
        select.value = value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
    return { asked, pick };
  };

  test("only show what matters for what was chosen", async () => {
    const there = () => [...host.querySelectorAll("select")].map((s) => s.id.slice(3));
    await settings({});
    expect(there()).toEqual(["mode", "ends", "races", "long", "each", "fill", "wait"]);
    await settings({ ends: "goal" });
    expect(there()).toEqual(["mode", "ends", "goal", "long", "each", "fill", "wait"]);
    await settings({ mode: "key", ends: "never" });
    expect(there()).toEqual(["mode", "ends", "long", "each", "wait"]);
  });

  test("give numbers as numbers, and never an ending that cannot be", async () => {
    const { asked, pick } = await settings({ ends: "together" });
    await pick("tc-races", "15");
    expect(asked[0]).toMatchObject({ races: 15 });
    await pick("tc-mode", "key");
    expect(asked[1]).toMatchObject({ mode: "key", ends: "races" });
    await settings({ mode: "key" });
    expect(host.querySelector('#tc-ends option[value="together"]')).toBeNull();
  });
});
