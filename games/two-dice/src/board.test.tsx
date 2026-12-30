// @vitest-environment jsdom
/** The buttons over the table: when they are there, and what they ask for. The picture and the sound are left out. */
import { createRandom } from "@games/game";
import type { Thrown } from "@games/tumble";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Board } from "./Board";
import { BETS } from "./cloth";
import { type Action, type Config, DEFAULTS, game, type State, type View } from "./game";
import { boxField, FIRST, SEVEN } from "./odds";
import type { Hud } from "./play";
import { Settings } from "./Settings";
import { forget } from "./taught";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const THROWN: Thrown = { from: [0, 6, 12], aside: 0.1, speed: 240, seed: 7 };
const hand = vi.hoisted(() => ({
  /** What the picture says that there is to see, unless a test says something else. */
  hud: {} as Partial<Hud>,
  seen: null as unknown,
  did: [] as string[],
  sent: null as unknown,
}));
vi.mock("@games/tumble", async (original) => ({
  ...(await original<typeof import("@games/tumble")>()),
  loadEngine: async () => ({}),
}));
vi.mock("./play", () => ({
  createPlay: () => {
    let hud: Partial<Hud> | null = null;
    const listeners = new Set<() => void>();
    const did = (what: string) => () => void hand.did.push(what);
    return {
      get hud() {
        return hud;
      },
      watch: (each: () => void) => {
        listeners.add(each);
        return () => listeners.delete(each);
      },
      see: (view: View) => {
        hand.seen = view;
        const cells = BETS.map(() => ({ left: 0, top: 0, width: 9, height: 9 }));
        hud = { view, flies: false, eyes: null, cells, dice: { x: 0, y: 0 }, ...hand.hud };
        for (const each of listeners) each();
      },
      take: () => hand.did.push("take") > 0,
      letGo: () => {
        hand.did.push("letGo");
        return hand.sent;
      },
      throwNow: async () => hand.sent,
      ...{ move: did("move"), refused: did("refused") },
      ...{ marks() {}, resize() {}, dispose() {}, picture: () => null },
      ...{ where: () => [], dice: [], rests: true },
      sound: { on: true, tap() {}, knock: did("knock") },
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
  localStorage.clear();
  forget();
  // There is no real finger here to hold on to, and no real dialog.
  Element.prototype.setPointerCapture = () => {};
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  Object.assign(hand, { hud: {}, seen: null, did: [], sent: { n: 1, thrown: THROWN, takes: 900 } });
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
  const config: Config = { ...DEFAULTS, fill: 0, ...chosen };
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
  /** The table is somewhere else in the evening. */
  const goTo = (now: Partial<State>) => {
    Object.assign(state, now);
    return show();
  };
  await show();
  return { state, asked, does, show, goTo };
}
/** This is the number, and chips may go down. */
const bets = (point: number, friends = 1): Partial<State> => ({
  ...{ phase: "bet", point, ready: Array.from({ length: friends }, () => false) },
});
const button = (text: string) =>
  [...host.querySelectorAll("button")].find((b) =>
    (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(text),
  ) as HTMLButtonElement;
const press = (text: string) => act(async () => button(text).click());
const point = (el: Element, type: string) =>
  act(async () => void el.dispatchEvent(new Event(type, { bubbles: true })));
const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
/** A finger on a field, for so many milliseconds. */
async function hold(field: string, ms = 30) {
  await point(button(field), "pointerdown");
  await wait(ms);
  await point(button(field), "pointerup");
}
const plate = () => host.querySelector(".td-plate")?.textContent;
const bar = () => host.querySelector(".td-bar")?.textContent;
/** What you have on the cloth now, as the picture shows it. */
const mine = () => (hand.seen as View).bets[0];
/** What stands on the chips. */
const marks = () => [...host.querySelectorAll(".td-marks i")].map((i) => i.textContent);

describe("chips", () => {
  test("lie there at once, and the table hears of all of them in one go", async () => {
    const { asked, goTo } = await evening(2);
    await goTo(bets(6, 2));
    await hold("The 6 first");
    await hold("The 6 first");
    await hold("Box 5");
    const all = [
      [FIRST, 20],
      [boxField(5), 10],
    ];
    expect(mine()).toEqual(all);
    expect(marks()).toEqual(["$20", "$10"]);
    expect(button("The 6 first").getAttribute("aria-label")).toContain("$20 of yours");
    expect(asked).toEqual([]);
    await wait(400);
    expect(asked).toEqual([{ type: "bets", round: 1, bets: all, ready: false }]);
  });

  test("a finger that stays puts down more, until there is nothing left", async () => {
    const { goTo } = await evening(1);
    await goTo(bets(6));
    await hold("The 6 first", 700);
    const [, much = 0] = mine()?.[0] ?? [];
    expect(much).toBeGreaterThan(30);
    expect(much).toBeLessThan(70);
    await hold("The 6 first", 3000);
    expect(mine()).toEqual([[FIRST, 100]]);
    expect(button("Ready").textContent).toContain("$0 left");
    await press("Take back");
    expect(mine()).toEqual([[FIRST, 90]]);
  });

  test("on the 7 are more dollars each, so that one chip wins one chip", async () => {
    const { goTo } = await evening(1);
    await goTo(bets(4));
    await hold("The 7 first");
    expect(mine()).toEqual([[SEVEN, 20]]);
    // A hundred dollars are five of those, and nothing is left for a sixth.
    await hold("The 7 first", 3000);
    expect(mine()).toEqual([[SEVEN, 100]]);
  });

  test("do not go on the box of the number: that is the same bet", async () => {
    const { goTo } = await evening(1);
    await goTo(bets(9));
    expect(button("Box 9").disabled).toBe(true);
    await hold("Box 9");
    expect(mine()).toEqual([]);
  });

  test("can be another amount, and that one stays in your hand", async () => {
    const { goTo } = await evening(1);
    await goTo(bets(8));
    await press("Each tap: $10");
    const all = [...host.querySelectorAll(".td-worths button")].map((b) => b.textContent);
    expect(all).toEqual(["$10", "$20", "$50", "$100", "All"]);
    await press("$50");
    expect(host.querySelector(".td-worths")).toBeNull();
    await hold("Box 6");
    expect(mine()).toEqual([[boxField(6), 50]]);
    await press("Each tap");
    await press("All");
    await hold("Box 6");
    expect(mine()).toEqual([[boxField(6), 100]]);
  });

  test("ready says it at once, and another chip takes it back", async () => {
    const { asked, goTo, show, state } = await evening(2);
    await goTo(bets(5, 2));
    expect(button("Only look").disabled).toBe(false);
    await hold("Box 10");
    await press("Ready");
    const [first] = asked;
    expect(first).toEqual({ type: "bets", round: 1, bets: [[boxField(10), 10]], ready: true });
    await show();
    expect(plate()).toContain("Waiting for Mo");
    expect(button("Ready").disabled).toBe(true);
    await hold("Box 4");
    await wait(400);
    expect(asked.at(-1)).toMatchObject({ ready: false });
    expect(state.ready).toEqual([false, false]);
  });

  test("the same again, for another number", async () => {
    const { goTo } = await evening(1);
    const before = [
      [
        [SEVEN, 20],
        [boxField(8), 30],
        [boxField(5), 10],
      ],
    ] as State["before"];
    await goTo({ ...bets(8), before });
    await press("Same again");
    // The 8 is the number now, and against an 8 a chip on the 7 is $12.
    expect(mine()).toEqual([
      [SEVEN, 12],
      [boxField(5), 10],
    ]);
  });

  test("work from a keyboard too", async () => {
    const { goTo } = await evening(1);
    await goTo(bets(6));
    await press("This throw");
    expect(mine()).toEqual([[2, 10]]);
  });
});

describe("the dice", () => {
  test("go with a swipe, or with the button", async () => {
    const { asked, state } = await evening(1);
    expect(plate()).toContain("You throw for the number");
    const table = host.querySelector(".td-dice") as Element;
    await point(table, "pointerdown");
    await point(table, "pointermove");
    await point(table, "pointerup");
    expect(hand.did).toEqual(["take", "move", "letGo"]);
    expect(asked).toEqual([{ type: "throw", n: 1, thrown: THROWN, takes: 900 }]);
    expect(state.phase).toBe("roll");
  });

  test("go once for every finger, and come back when the table did not take them", async () => {
    const { asked, state } = await evening(1);
    const table = host.querySelector(".td-dice") as Element;
    // Not held yet: nothing to let go.
    await point(table, "pointerup");
    expect(asked).toEqual([]);
    state.thrown = 4;
    await press("Throw");
    expect(asked.length).toBe(1);
    expect(hand.did).toContain("refused");
  });

  test("tell nothing while they fly, and then what they did to you", async () => {
    const { goTo } = await evening(2);
    hand.hud = { flies: true };
    const roll = { n: 1, seat: 0, eyes: [3, 4] as [number, number], thrown: THROWN };
    await goTo({ phase: "roll", point: 5, roll, thrown: 1 });
    expect(host.querySelector(".td-number")).toBeNull();
    expect(plate()).toBe("$0 won0 of 10 sevens");
    expect(bar()).toBe("");
    hand.hud = { eyes: [3, 4] };
    await goTo({ phase: "told", losses: [40, 0] });
    expect(host.querySelector(".td-number")?.textContent).toBe("7The 7 came first: you lose $40");
    expect(host.querySelector(".td-number")?.getAttribute("data-mood")).toBe("bad");
  });

  test("of somebody else: you can only shout, and once", async () => {
    const { asked, goTo, show } = await evening(2);
    await goTo({ thrower: 1, point: 8 });
    expect(host.querySelector(".td-dice")).toBeNull();
    expect(plate()).toContain("Mo throws: 8 before a 7?");
    await press("Shout");
    expect(asked).toEqual([{ type: "shout", shout: "cheer" }]);
    expect(hand.did).toEqual(["knock"]);
    await show();
    expect(host.querySelector(".td-crew em")?.textContent).toBe("8!");
    expect(button("Shout").disabled).toBe(true);
  });

  test("have a clock only when somebody waits", async () => {
    await evening(1);
    expect(host.querySelector("time")).toBeNull();
    await act(async () => root.render(null));
    await evening(2);
    expect(host.querySelector("time")?.textContent).toBe("20 s");
  });
});

describe("jump off", () => {
  const choose = (): Partial<State> => ({
    ...{ phase: "choose", thrown: 3, on: [true, true], ready: [false, false], pots: [120, 120] },
  });

  test("asks everybody at once, and you can still change your mind", async () => {
    const { asked, goTo, show, state } = await evening(2, { mode: "jump" });
    await goTo({ ...choose(), choices: [null, null] });
    expect(marks()).toEqual(["$120", "M"]);
    expect(button("Jump off").textContent).toContain("with $120");
    expect(button("Stay on").textContent).toContain("$126 or more");
    await press("Stay on");
    await show();
    expect(button("Stay on").getAttribute("aria-pressed")).toBe("true");
    await press("Jump off");
    expect(asked.map((a) => a.type === "choose" && a.choice)).toEqual(["stay", "jump"]);
    expect(state.phase).toBe("choose");
  });

  test("asks nothing of who is off", async () => {
    const { goTo } = await evening(2, { mode: "jump" });
    await goTo({ ...choose(), on: [false, true], choices: [null, null] });
    expect(button("Jump off")).toBeUndefined();
    expect(marks()).toEqual(["M"]);
  });
});

describe("fill up", () => {
  const asks = (thrower: number): Partial<State> => ({
    ...{ phase: "choose", thrown: 2, thrower, lit: [5, 9] },
  });

  test("who has the dice decides", async () => {
    const { asked, goTo, state } = await evening(2, { mode: "board" });
    await goTo(asks(0));
    expect(button("Lock it").textContent).toContain("2 safe");
    await press("Lock it");
    expect(asked).toEqual([{ type: "turn", n: 2, choice: "lock" }]);
    expect(state.kept).toEqual([5, 9]);
  });

  test("the others can shout what to do, and change that", async () => {
    const { asked, goTo, show } = await evening(2, { mode: "board" });
    await goTo(asks(1));
    expect(plate()).toContain("Mo decides. Shout!");
    await press("“Lock it!”");
    await press("“Once more!”");
    expect(asked).toEqual([
      { type: "shout", shout: "lock" },
      { type: "shout", shout: "on" },
    ]);
    await show();
    expect(host.querySelector(".td-crew em")?.textContent).toBe("Once more!");
  });
});

test("who is alone and new is asked once whether they want the lesson", async () => {
  await evening(1, { mode: "jump" });
  expect(host.querySelector(".td-welcome")?.textContent).toContain("New to Jump off?");
  await press("Just play");
  expect(host.querySelector(".td-welcome")).toBeNull();
  await act(async () => root.render(null));
  await evening(1, { mode: "jump" });
  expect(host.querySelector(".td-welcome")).toBeNull();
  // Another way to play is another lesson.
  await act(async () => root.render(null));
  await evening(1, { mode: "board" });
  await press("Learn it in a minute");
  expect(host.querySelector(".td-lesson")).not.toBeNull();
  await press("Stop the lesson");
  expect(host.querySelector(".td-lesson")).toBeNull();
  expect(plate()).toContain("You throw");
});

test("with friends nobody is asked: they would have to wait. The lesson is in the menu", async () => {
  await evening(2);
  expect(host.querySelector(".td-welcome")).toBeNull();
  await press("Show me how it works");
  expect(host.querySelector(".td-lesson")).not.toBeNull();
});

test("the first lines go one by one, and never come back", async () => {
  const hint = () => host.querySelector(".td-hint p b")?.textContent;
  const { goTo } = await evening(1);
  expect(hint()).toBeUndefined();
  await press("Just play");
  expect(hint()).toBe("Hold the dice,");
  await press("Throw");
  await goTo(bets(8));
  expect(hint()).toBe("Tap here if an 8 comes before a 7.");
  await hold("The 8 first");
  expect(hint()).toBe("Or here, if you believe in the 7.");
  await press("Clear");
  expect(hint()).toBe("A box pays every time");
  await hold("Box 6");
  expect(hint()).toBeUndefined();
  await act(async () => root.render(null));
  await evening(1);
  expect(hint()).toBeUndefined();
});

test("an evening without an end is over when all friends want that", async () => {
  const { asked, state, show, does } = await evening(2, { end: "never" });
  await press("This was the evening");
  expect(asked).toEqual([{ type: "stop", stop: true }]);
  await show();
  expect(button("Play on after all").textContent).toContain("1 of 2 want to stop");
  does(1, { type: "stop", stop: true });
  expect(state.phase).toBe("over");
});

test("the end says who has the most, and shows everybody", async () => {
  const { goTo } = await evening(3);
  await goTo({ phase: "over", money: [400, 1900, 10] });
  expect(host.querySelector(".td-over h2")?.textContent).toBe("Mo has the most");
  const rows = [...host.querySelectorAll(".td-over .td-standing li")].map((li) => li.textContent);
  expect(rows).toEqual(["1MMo$1,900", "2AYou$400", "3SSam$10"]);
});

test("the owner sets the table, and the others only see it", async () => {
  const change = vi.fn();
  const draw = (config: Config, disabled = false) =>
    act(async () =>
      root.render(<Settings config={config} onChange={change} disabled={disabled} />),
    );
  const pick = (id: string, value: string) =>
    act(async () => {
      const select = host.querySelector(`#td-${id}`) as HTMLSelectElement;
      select.value = value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
  await draw(DEFAULTS);
  await pick("end", "When everybody had the dice 3 times");
  expect(change).toHaveBeenLastCalledWith({ ...DEFAULTS, end: "each", times: 3 });
  await pick("fill", "20");
  expect(change).toHaveBeenLastCalledWith({ ...DEFAULTS, fill: 20 });
  await draw({ ...DEFAULTS, mode: "board" });
  // Nobody has money there.
  expect(host.querySelector("#td-each")).toBeNull();
  await pick("end", "After 5 boards");
  expect(change).toHaveBeenLastCalledWith({ ...DEFAULTS, mode: "board", boards: 5 });
  await draw(DEFAULTS, true);
  expect([...host.querySelectorAll("select")].every((e) => e.disabled)).toBe(true);
});
