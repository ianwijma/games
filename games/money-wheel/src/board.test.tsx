// @vitest-environment jsdom
/** The buttons around the wheel: when they work, what they ask for, and what they never say too early. Without picture and sound. */
import { createRandom } from "@games/game";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Board } from "./Board";
import { type Action, type Config, DEFAULTS, game, type State, type View } from "./game";
import { forget } from "./kept";
import { Lesson } from "./Lesson";
import type { Hud } from "./play";
import { Settings } from "./Settings";
import { LESSONS, LESSONS_IN } from "./school";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The wheel of a test: it tells what it was asked, and stops when the test says so. */
const wheel = vi.hoisted(() => ({
  ...{ swings: [] as (number | null)[], may: false, tunes: [] as string[] },
  ...{ marks: [] as number[], tap: null as ((wedge: number) => void) | null, gone: 0 },
  /** Everybody can see where it stopped. */
  stops: () => {},
}));
vi.mock("./play", () => ({
  createPlay: (_: unknown, options: { seat: number; send(a: Action): Promise<unknown> }) => {
    let [hud, latest]: [Hud | null, View | null] = [null, null];
    let [told, asked] = [0, 0];
    const listeners = new Set<() => void>();
    const rollIn = (view: View) =>
      view.owns
        ? view.owns[options.seat]?.roll
        : view.hand
          ? view.hand.rolls[options.seat]
          : view.roll;
    const offer = () => {
      if (!latest) return;
      const roll = rollIn(latest);
      const waits = roll && roll.id > told;
      // As the real one: what knows too much waits.
      const over = latest.owns ? !!latest.owns[options.seat]?.brought : latest.phase !== "turns";
      const view = waits && over && hud ? hud.view : latest;
      hud = { view, turns: !!waits, told, held: false, past: 0, soft: 0 };
      for (const each of listeners) each();
    };
    wheel.stops = () => {
      told = (latest && rollIn(latest)?.id) || told;
      offer();
    };
    return {
      get hud() {
        return hud;
      },
      watch: (each: () => void) => {
        listeners.add(each);
        return () => listeners.delete(each);
      },
      see(view: View) {
        latest = view;
        offer();
      },
      get may() {
        return wheel.may;
      },
      set may(next: boolean) {
        wheel.may = next;
      },
      swing(hard: number | null) {
        if (!wheel.may || !latest) return;
        wheel.swings.push(hard);
        asked++;
        const own = latest.owns?.[options.seat];
        const from = own?.hangs ?? latest.hangs;
        void options.send({ type: "swing", step: latest.step, speed: 1 + asked / 10, from });
      },
      onWedge(listener: typeof wheel.tap) {
        wheel.tap = listener;
      },
      mark(wedges: number[]) {
        wheel.marks = wedges;
      },
      tune: (which: string) => wheel.tunes.push(which),
      dispose() {
        wheel.gone++;
      },
      ...{ around: () => [], hold() {}, resize() {}, picture: () => null },
      sound: { on: true, tap() {} },
    };
  },
}));

let host: HTMLElement;
let root: Root;
/** Shows what the room has now. Without a room there is nothing to hear. */
let hears: () => Promise<void> = async () => {};
beforeEach(() => {
  hears = async () => {};
  vi.useFakeTimers();
  localStorage.clear();
  forget();
  window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  HTMLDialogElement.prototype.showModal = function open(this: HTMLDialogElement) {
    this.open = true;
  };
  Object.assign(wheel, { swings: [], may: false, tunes: [], marks: [], tap: null, gone: 0 });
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
  const ctx = { now: 1000, random: createRandom(8) };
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
          serverNow={() => ctx.now}
          leave={() => {}}
        />,
      ),
    );
  await show();
  hears = show;
  /** The clock of the room runs out: the wheel stands. This wedge comes out. */
  const late = async (wedge?: number) => {
    if (state.roll && wedge !== undefined) state.roll.wedge = wedge;
    ctx.now = (state.deadline as number) + 1;
    game.onDeadline?.(state, ctx);
    await show();
  };
  return { state, asked, does, show, late };
}
const all = () => [...host.querySelectorAll("button")];
const button = (text: string) =>
  all().find((b) =>
    (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(text),
  ) as HTMLButtonElement;
/** Does it, and then the page hears what the room made of it. */
const doing = async (what: () => void) => {
  await act(async () => what());
  await hears();
};
const press = (text: string) => doing(() => button(text).click());
const stops = () => doing(() => wheel.stops());
const text = (query: string) => host.querySelector(query)?.textContent ?? "";
const good = (state: State) => state.stay?.wedges.findIndex((w) => w > 0) as number;

describe("stay on", () => {
  test("you swing, you hear what it brought once it stands, and then you choose", async () => {
    const { state, asked, late } = await evening(2);
    expect(wheel.may).toBe(true);
    await press("Swing it");
    expect(asked[0]).toMatchObject({ type: "swing" });
    expect(button("Swing it").disabled).toBe(true);
    const prize = state.stay?.wedges[good(state)] as number;
    // The room is further already, and the wheel still turns: nothing may say how it ended.
    await late(good(state));
    expect(state.phase).toBe("choose");
    expect(host.textContent).not.toContain("each");
    expect(button("Take")).toBe(undefined);
    await stops();
    expect(text(".mw-said")).toBe(`$${prize / 2} each`);
    expect(wheel.tunes).toContain("good");
    expect(button("Stay on").textContent).toContain("87% safe");
    await press(`Take $${prize / 2}`);
    expect(asked[1]).toEqual({ type: "choose", step: state.step, stay: false });
    expect(text(".mw-line")).toContain("Waiting for Mo");
    // It is said, so it stays like that.
    expect(button("Stay on").disabled).toBe(true);
  });

  test("on the hand of somebody else you wait, and off the wheel you can skip the rest", async () => {
    const { state, does, late, show } = await evening(2);
    does(0, { type: "swing", step: state.step, speed: 1, from: state.hangs });
    await show();
    await late(good(state));
    await stops();
    does(1, { type: "choose", step: state.step, stay: true });
    await press("Take");
    expect(state.stay?.who).toBe(1);
    expect(wheel.may).toBe(false);
    expect(text(".mw-line")).toContain("You are off. Mo goes on");
    // Not as long as a friend is on it.
    expect(button("Skip").disabled).toBe(true);
    if (state.stay) state.stay.on = [false, false];
    await show();
    expect(button("Skip").disabled).toBe(false);
  });

  test("red says who lost, with the sound for it", async () => {
    const { state, does, late, show } = await evening(1);
    if (state.stay) state.stay.swings = 2;
    does(0, { type: "swing", step: state.step, speed: 1, from: state.hangs });
    await show();
    await stops();
    await late(state.stay?.wedges.indexOf(0));
    await stops();
    expect(text(".mw-said")).toBe("Red! You lose it");
    expect(wheel.tunes.at(-1)).toBe("bad");
  });

  test("what was said before the swing does not come back when the wheel stands", async () => {
    const { state, does, late, show } = await evening(2);
    if (state.stay) Object.assign(state.stay, { swings: 1, pots: [90, 90] });
    if (state.stay) state.stay.said = { what: "left", seats: [1], took: [90] };
    await show();
    expect(text(".mw-said")).toBe("Mo takes $90");
    wheel.tunes = [];
    does(0, { type: "swing", step: state.step, speed: 1, from: state.hangs });
    await show();
    // The wheel of this page is a moment earlier than the room.
    await stops();
    expect(state.phase).toBe("turns");
    expect(text(".mw-said")).toBe("");
    expect(wheel.tunes).toEqual([]);
    await late(good(state));
    expect(text(".mw-said")).toContain("each");
    expect(wheel.tunes).toEqual(["good"]);
  });

  test("at the end it says who won", async () => {
    const { state, show } = await evening(2);
    Object.assign(state, { phase: "over", money: [300, 900] });
    await show();
    expect(host.textContent).toContain("Mo wins");
    expect(button("Back to lobby")).toBeDefined();
  });
});

describe("your wheel", () => {
  test("something new: choose it, and tap where it goes", async () => {
    const { state, asked, late } = await evening(1, { mode: "build" });
    await press("Swing it");
    await stops();
    await late();
    const own = state.owns?.[0];
    const [first] = own?.offers ?? [];
    expect(host.querySelectorAll(".mw-offers .btn")).toHaveLength(3);
    // Nowhere to put it before something is chosen.
    expect(wheel.tap).toBe(null);
    await act(async () => (host.querySelector(".mw-offers .btn") as HTMLElement).click());
    expect(wheel.marks.length).toBeGreaterThan(0);
    expect(wheel.marks.every((k) => own?.build.wedges[k] === null)).toBe(true);
    await doing(() => wheel.tap?.(5));
    expect(asked.at(-1)).toMatchObject({ type: "place", kind: first, place: 5 });
    expect(own?.build.wedges[5]?.kind).toBe(first);
    expect(wheel.marks).toEqual([]);
    expect(button("Swing it").disabled).toBe(false);
  });

  test("what you unlocked comes along, and more evenings unlock more", async () => {
    localStorage.setItem("games:money-wheel", JSON.stringify({ evenings: 1, taught: [] }));
    const { state, asked, show } = await evening(1, { mode: "build" });
    expect(asked).toEqual([{ type: "bring", evenings: 1 }]);
    const own = state.owns?.[0];
    if (!own) throw new Error("no wheel");
    own.build.evening = 3;
    await show();
    Object.assign(own, { over: true });
    state.phase = "over";
    await show();
    expect(host.textContent).toContain("You did 2 evenings");
    expect(host.textContent).toContain("Big gate, Collector");
    expect(JSON.parse(localStorage.getItem("games:money-wheel") ?? "{}").evenings).toBe(2);
  });
});

test("by hand: tap for the bar, and tap again for how hard", async () => {
  const { asked, late } = await evening(1, { mode: "hand" });
  await press("Use your thumb");
  expect(asked).toHaveLength(0);
  expect(button("Tap: now!")).toBeDefined();
  await press("Tap: now!");
  expect(wheel.swings).toHaveLength(1);
  expect(asked[0]).toMatchObject({ type: "swing" });
  // How it ended is only said once it stands.
  expect(text(".mw-said")).toBe("");
  await stops();
  expect(text(".mw-said")).toMatch(/Gold|too|Far off/);
  await late();
  expect(button("Next swing").disabled).toBe(false);
});

test("your own words: the room hears of them once there are two", async () => {
  const sent: Config[] = [];
  const show = (disabled = false) =>
    act(async () =>
      root.render(
        <Settings
          config={{ ...DEFAULTS, mode: "words" }}
          onChange={(c) => sent.push(c)}
          disabled={disabled}
        />,
      ),
    );
  await show();
  const box = host.querySelector("textarea") as HTMLTextAreaElement;
  const types = (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
        box,
        value,
      );
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
  await types("Tea");
  expect(sent).toHaveLength(0);
  expect(host.textContent).toContain("At least 2");
  await types("Tea\nCoffee");
  expect(sent.at(-1)?.words).toEqual(["Tea", "Coffee"]);
  await show(true);
  expect(box.disabled).toBe(true);
});

describe("the lessons", () => {
  test.each(LESSONS_IN)("%s goes on to its end, and is only shown as new once", async (mode) => {
    const closed = vi.fn();
    await act(async () => root.render(<Lesson first={mode} onClose={closed} />));
    const tick = (ms = 2000) => act(async () => vi.advanceTimersByTime(ms));
    const seen: string[] = [];
    for (let k = 0; k < 40; k++) {
      // The wheel stands, and the camera is back.
      await stops();
      await tick();
      const says = text(".point-bubble [aria-live]");
      if (says && seen.at(-1) !== says) seen.push(says);
      if (button("Next lesson")) break;
      const lit = host.querySelector<HTMLElement>(".mw-lit");
      const go = button("Go on");
      if (go) await act(async () => go.click());
      else if (lit) {
        await act(async () => lit.click());
        // By hand the button needs a second tap.
        const again = button("Tap: now!");
        if (again) await act(async () => again.click());
      } else await act(async () => wheel.tap?.(1));
    }
    expect(seen).toHaveLength(LESSONS[mode].length);
    await press("Let me play");
    expect(closed).toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem("games:money-wheel") ?? "{}").taught).toEqual([mode]);
  });

  test("another choice than the one that is meant says why, and does nothing", async () => {
    await act(async () => root.render(<Lesson first="stay" onClose={() => {}} />));
    for (let k = 0; k < 12 && !button("Stay on"); k++) {
      await stops();
      await act(async () => vi.advanceTimersByTime(2000));
      const next = button("Go on") ?? host.querySelector<HTMLElement>(".mw-lit");
      await act(async () => next?.click());
    }
    for (let k = 0; k < 3 && button("Go on"); k++) {
      await act(async () => vi.advanceTimersByTime(2000));
      await press("Go on");
    }
    await act(async () => vi.advanceTimersByTime(2000));
    await press("Take $90");
    expect(text(".point-bubble")).toContain("That is safe, but early");
    expect(button("Take $90")).toBeDefined();
  });
});
