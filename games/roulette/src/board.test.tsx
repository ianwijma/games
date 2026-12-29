// @vitest-environment jsdom
/** The buttons over the cloth: when they work, and what they ask for. The picture and the sound are left out. */
import { createRandom } from "@games/game";
import { RED } from "@games/wheels";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Board } from "./Board";
import { BOXES } from "./cloth";
import {
  type Action,
  type Config,
  DEFAULTS,
  game,
  type Stake,
  type State,
  type View,
} from "./game";
import type { Hud } from "./play";
import { Settings } from "./Settings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
/** What the picture says that there is to see, unless a test says something else. */
const table = vi.hoisted(() => ({
  ...{ hud: {} as Partial<Hud>, seen: null as unknown, taps: [] as Stake[] },
}));
vi.mock("./play", () => ({
  createPlay: () => {
    let hud: Partial<Hud> | null = null;
    const listeners = new Set<() => void>();
    return {
      get hud() {
        return hud;
      },
      watch: (each: () => void) => {
        listeners.add(each);
        return () => listeners.delete(each);
      },
      see: (view: View, taps: Stake[]) => {
        Object.assign(table, { seen: view, taps });
        const stage = view.phase === "spin" ? "up" : "table";
        const cell = { left: 0, top: 0, width: 9, height: 9, stack: { x: 0, y: 0 } };
        hud = { view, stage, number: null, cells: BOXES.map(() => cell), ...table.hud };
        for (const each of listeners) each();
      },
      ...{ resize() {}, dispose() {}, picture: () => null, sound: { on: true, tap() {} } },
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
  table.hud = {};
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
  return { state, asked, does, show, late: () => game.onDeadline?.(state, ctx) };
}
const button = (text: string) =>
  [...host.querySelectorAll("button")].find((b) =>
    (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(text),
  ) as HTMLButtonElement;
const press = (text: string) => act(async () => button(text).click());
/** A finger on a field, for so many milliseconds. */
async function hold(field: string, ms = 30) {
  const send = (type: string) =>
    act(async () => button(field).dispatchEvent(new Event(type, { bubbles: true })));
  await send("pointerdown");
  await act(async () => vi.advanceTimersByTime(ms));
  await send("pointerup");
}
const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));
const plate = () => host.querySelector(".ro-plate")?.textContent;

/** What you have on the table now, as the picture shows it. */
const mine = () => (table.seen as View).bets[0];
/** Takes another chip, by what it says. */
async function choose(worth: string) {
  await press("Each tap");
  await press(worth);
}

describe("chips", () => {
  test("lie there at once, and the table hears of all of them in one go", async () => {
    const { asked, state } = await evening(2);
    await hold("17");
    await hold("17");
    await hold("Red");
    // The picture has them already, and nobody else.
    const bets = [
      [17, 20],
      [RED, 10],
    ];
    expect(mine()).toEqual(bets);
    expect(button("17").textContent).toBe("$20");
    expect(button("17").getAttribute("aria-label")).toContain("$20 of yours");
    expect(asked).toEqual([]);
    await wait(400);
    expect(asked).toEqual([{ type: "bets", round: 1, bets, ready: false }]);
    expect(state.phase).toBe("bet");
  });

  test("a finger that stays puts down more, until there is nothing left", async () => {
    await evening(2);
    await hold("Red", 700);
    const [, much = 0] = mine()?.[0] ?? [];
    expect(much).toBeGreaterThan(30);
    expect(much).toBeLessThan(70);
    await hold("Red", 3000);
    expect(mine()).toEqual([[RED, 100]]);
    expect(button("Ready").textContent).toContain("$0 left");
    await press("Take back");
    expect(mine()).toEqual([[RED, 90]]);
  });

  test("can be another amount, and that one stays in your hand", async () => {
    const { show, late } = await evening(1, { names: false });
    await press("Each tap: $10");
    const all = [...host.querySelectorAll(".ro-worths button")].map((b) => b.textContent);
    expect(all).toEqual(["$10", "$25", "$50", "$100", "All"]);
    await press("$25");
    expect(host.querySelector(".ro-worths")).toBeNull();
    await hold("5");
    await choose("$50");
    await hold("5");
    expect(table.taps).toEqual([
      [5, 25],
      [5, 50],
    ]);
    // There is only $25 left, so it is that.
    await hold("Red");
    expect(mine()).toEqual([
      [5, 75],
      [RED, 25],
    ]);
    await press("Take back");
    await press("Take back");
    expect(mine()).toEqual([[5, 25]]);
    await press("Ready");
    late();
    await show();
    expect(button("Each tap").textContent).toBe("$50");
    await choose("All");
    await hold("8");
    expect(mine()).toEqual([[8, 100]]);
  });

  test("a tap beside the amounts closes them, and puts down a chip", async () => {
    await evening(1);
    await press("Each tap");
    await hold("9");
    expect(host.querySelector(".ro-worths")).toBeNull();
    expect(mine()).toEqual([[9, 10]]);
  });

  test("bigger ones come when you have more, and go when you have less", async () => {
    const { state, show } = await evening(1, { mode: "own", purse: 1000, names: false });
    expect(plate()).toContain("$1,000");
    await choose("$500");
    state.money = [180];
    await show();
    expect(button("Each tap").textContent).toBe("$100");
    state.money = [4000];
    await show();
    expect(button("Each tap").textContent).toBe("$500");
  });

  test("ready says it at once, and another chip takes it back", async () => {
    const { asked, show, state } = await evening(2);
    await hold("5");
    await press("Ready");
    expect(asked).toEqual([{ type: "bets", round: 1, bets: [[5, 10]], ready: true }]);
    await show();
    expect(plate()).toContain("Waiting for Mo");
    expect(button("Ready").disabled).toBe(true);
    await hold("6");
    await wait(400);
    expect(asked.at(-1)).toMatchObject({ ready: false });
    expect(state.ready).toEqual([false, false]);
  });

  test("the same again, in the next round", async () => {
    const { late, show, asked } = await evening(1, { names: false });
    await hold("Black");
    await press("Ready");
    late();
    await show();
    expect(mine()).toEqual([]);
    await press("Same again");
    await press("Ready");
    expect(asked.at(-1)).toMatchObject({ round: 2, bets: [[38, 10]], ready: true });
  });

  test("the same again is only what you can still pay", async () => {
    const { late, show, state } = await evening(1, { mode: "own", names: false });
    await choose("$100");
    await hold("1");
    await hold("2");
    await press("Ready");
    late();
    state.money = [130];
    await show();
    await press("Same again");
    expect(mine()).toEqual([
      [1, 100],
      [2, 30],
    ]);
  });

  test("who is broke can only go on", async () => {
    const { state, show } = await evening(2, { mode: "own", names: false });
    state.money = [0, 500];
    await show();
    expect(plate()).toContain("$0Broke");
    expect(button("Each tap").disabled).toBe(true);
    await hold("7");
    expect(mine()).toEqual([]);
    expect(button("Skip").disabled).toBe(false);
  });

  test("work from a keyboard too", async () => {
    await evening(1);
    await press("Zero");
    expect(mine()).toEqual([[0, 10]]);
  });
});

describe("while the wheel spins", () => {
  test("nothing on the page tells the number, and nobody can bet", async () => {
    const { state, show } = await evening(1);
    await hold("Red");
    await press("Ready");
    const { number } = state.roll as NonNullable<State["roll"]>;
    const gain = state.gains[0];
    await show();
    // Only what you put down yourself, and how far the evening is.
    expect(plate()).toBe("$0 wonSpin 1 of 10");
    expect(host.querySelector(".ro-number, .ro-gains, [data-won]")).toBeNull();
    expect(button("17").disabled).toBe(true);
    table.hud = { stage: "told", number };
    await show();
    expect(host.querySelector(".ro-number b")?.textContent).toBe(`${number}`);
    expect(plate()).toContain(`$${gain}`);
    table.hud = { stage: "pays", number };
    await show();
    expect(host.querySelectorAll("[data-won]").length).toBe(1);
  });
});

describe("your name", () => {
  test("goes on a number that has none, and only when it is your turn", async () => {
    const { state, show, asked, late } = await evening(1);
    await press("Skip");
    late();
    state.owners[8] = 0;
    await show();
    expect(plate()).toContain("Put your name on one");
    expect(button("8").disabled).toBe(true);
    expect(button("Zero").disabled).toBe(true);
    expect(button("Red").disabled).toBe(true);
    await hold("9", 2000);
    expect(asked.filter((a) => a.type === "name")).toEqual([{ type: "name", number: 9 }]);
    await show();
    expect(button("9").getAttribute("aria-label")).toContain("the number of you");
    expect(button("Red").disabled).toBe(false);
  });
});

test("the end says who has the most, and shows everybody", async () => {
  const { state, show } = await evening(3);
  Object.assign(state, { phase: "over", money: [400, 1900, 10] });
  await show();
  expect(host.querySelector(".ro-over h2")?.textContent).toBe("Mo has the most");
  const rows = [...host.querySelectorAll(".ro-over .ro-standing li")].map((li) => li.textContent);
  expect(rows).toEqual(["1MMo$1,900", "2AYou$400", "3SSam$10"]);
});

test("the owner sets the table, and the others only see it", async () => {
  const change = vi.fn();
  const draw = (disabled: boolean) =>
    act(async () =>
      root.render(<Settings config={DEFAULTS} onChange={change} disabled={disabled} />),
    );
  await draw(false);
  const fill = host.querySelector("#ro-fill") as HTMLSelectElement;
  await act(async () => {
    fill.value = "20";
    fill.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(change).toHaveBeenCalledWith({ ...DEFAULTS, fill: 20 });
  // Every way to play has its own money.
  expect(host.querySelector("#ro-each")).not.toBeNull();
  expect(host.querySelector("#ro-purse")).toBeNull();
  await act(async () =>
    root.render(
      <Settings config={{ ...DEFAULTS, mode: "own" }} onChange={change} disabled={false} />,
    ),
  );
  expect(host.querySelector("#ro-each")).toBeNull();
  expect((host.querySelector("#ro-purse") as HTMLSelectElement).value).toBe("1000");
  await draw(true);
  expect([...host.querySelectorAll("select, input")].every((e) => e.matches(":disabled"))).toBe(
    true,
  );
});
