// @vitest-environment jsdom
/** The buttons over the cloth: when they work, and what they ask for. The picture and the sound are left out. */
import { createRandom } from "@games/game";
import { RED } from "@games/wheels";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Board } from "./Board";
import { BOXES } from "./cloth";
import { type Action, type Config, DEFAULTS, game, type State, type View } from "./game";
import type { Hud } from "./play";
import { Settings } from "./Settings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
/** What the picture says that there is to see, unless a test says something else. */
const table = vi.hoisted(() => ({ hud: {} as Partial<Hud>, seen: null as unknown }));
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
      see: (view: View) => {
        table.seen = view;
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

describe("chips", () => {
  test("lie there at once, and the table hears of all of them in one go", async () => {
    const { asked, state } = await evening(2);
    await hold("17");
    await hold("17");
    await hold("Red");
    // The picture has them already, and nobody else.
    expect((table.seen as View).bets[0]).toEqual([
      [17, 2],
      [RED, 1],
    ]);
    expect(button("17").textContent).toBe("2");
    expect(asked).toEqual([]);
    await wait(400);
    expect(asked).toEqual([
      ...[
        {
          type: "bets",
          round: 1,
          bets: [
            [17, 2],
            [RED, 1],
          ],
          ready: false,
        },
      ],
    ]);
    expect(state.phase).toBe("bet");
  });

  test("a finger that stays puts down more, until there are none left", async () => {
    await evening(2);
    await hold("Red", 700);
    const [, much = 0] = (table.seen as View).bets[0]?.[0] ?? [];
    expect(much).toBeGreaterThan(3);
    expect(much).toBeLessThan(7);
    await hold("Red", 3000);
    expect((table.seen as View).bets[0]).toEqual([[RED, 10]]);
    expect(button("Ready").textContent).toContain("0 chips left");
    await press("Take back");
    expect((table.seen as View).bets[0]).toEqual([[RED, 9]]);
  });

  test("ready says it at once, and another chip takes it back", async () => {
    const { asked, show, state } = await evening(2);
    await hold("5");
    await press("Ready");
    expect(asked).toEqual([{ type: "bets", round: 1, bets: [[5, 1]], ready: true }]);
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
    expect((table.seen as View).bets[0]).toEqual([]);
    await press("Same again");
    await press("Ready");
    expect(asked.at(-1)).toMatchObject({ round: 2, bets: [[38, 1]], ready: true });
  });

  test("work from a keyboard too", async () => {
    await evening(1);
    await press("Zero");
    expect((table.seen as View).bets[0]).toEqual([[0, 1]]);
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
    expect(plate()).toBe("0 pointsSpin 1 of 10");
    expect(host.querySelector(".ro-number, .ro-gains, [data-won]")).toBeNull();
    expect(button("17").disabled).toBe(true);
    table.hud = { stage: "told", number };
    await show();
    expect(host.querySelector(".ro-number b")?.textContent).toBe(`${number}`);
    expect(plate()).toContain(`${gain} point`);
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
  Object.assign(state, { phase: "over", points: [40, 90, 10] });
  await show();
  expect(host.querySelector(".ro-over h2")?.textContent).toBe("Mo has the most");
  const rows = [...host.querySelectorAll(".ro-over .ro-standing li")].map((li) => li.textContent);
  expect(rows).toEqual(["1MMo90", "2AYou40", "3SSam10"]);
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
  await draw(true);
  expect([...host.querySelectorAll("select, input")].every((e) => e.matches(":disabled"))).toBe(
    true,
  );
});
