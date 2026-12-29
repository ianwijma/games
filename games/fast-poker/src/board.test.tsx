// @vitest-environment jsdom
/** The buttons: when they work, and what they ask for. The picture and the sound are left out. */
import { type PokerView, pokerSeat, type SeatSaid } from "@games/cards/poker";
import { createRandom } from "@games/game";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Board } from "./Board";
import { bookNow, EMPTY_BOOK, forgetBook, writeBook } from "./book";
import { type Action, type Config, DEFAULTS, game, type State, turnOf } from "./game";
import type { Hud } from "./play";
import { Settings } from "./Settings";
import { CHANCES, LIFTS } from "./Switches";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
/** Everything lies there, unless a test says something else. */
const table = vi.hoisted(() => ({ hud: {} as Partial<Hud>, tell: () => {} }));
vi.mock("./svg-paint", () => ({ svgPaint: async () => () => {} }));
vi.mock("./play", () => ({
  createPlay: (_: unknown, { lift }: { lift: boolean }) => {
    let view: PokerView | null = null;
    let hud: unknown = null;
    const listeners = new Set<() => void>();
    const look = () => {
      const did = (s: PokerView["seats"][number]) =>
        s.out ? "out" : s.got > 0 ? "won" : s.chose ? "chose" : s.asked ? "thinks" : "";
      hud = {
        seats: Object.fromEntries(
          (view?.seats ?? []).map((s) => [
            s.seat,
            { did: did(s), cards: s.cards.filter((c) => c >= 0), got: s.got, put: s.put },
          ]),
        ),
        table: { pot: view?.pot ?? 0, board: view?.board ?? [], told: view?.phase === "show" },
        ...{ ready: true, moving: false, waits: lift, seen: !lift },
        ...table.hud,
      };
      for (const each of listeners) each();
    };
    table.tell = look;
    look();
    return {
      get hud() {
        return hud;
      },
      watch: (each: () => void) => {
        listeners.add(each);
        return () => listeners.delete(each);
      },
      see: (next: PokerView) => {
        view = next;
        look();
      },
      ...{ resize() {}, label() {}, press() {}, drag() {}, release() {}, dispose() {} },
      ...{ sound: { on: true, tap() {} }, picture: () => null },
    };
  },
}));

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  // jsdom has the element, but not what opens it.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  table.hud = {};
  localStorage.clear();
  forgetBook();
  CHANCES.forget();
  LIFTS.forget();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** A room without a room: what somebody asks for happens at once. */
async function evening(friends: number, chosen: Partial<Config> = { fill: 0 }) {
  const ctx = { now: 0, random: createRandom(8) };
  const ids = Array.from({ length: friends }, (_, k) => `p${k}`);
  const config = { ...DEFAULTS, ...chosen };
  const state: State = game.setup({ ...ctx, players: ids, config });
  const asked: Action[] = [];
  const names = ["Ann", "Mo", "Sam"];
  const does = (friend: number, action: Action) =>
    game.apply(state, action, { ...ctx, actor: `p${friend}` });
  const show = () =>
    act(async () =>
      root.render(
        <Board
          view={structuredClone(game.view(state, "p0"))}
          me="p0"
          players={
            ids.map((id, k) => ({ id, name: names[k], isOwner: k === 0, isYou: k === 0 })) as never
          }
          config={config}
          phase={state.stage === "over" ? "ended" : "playing"}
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
  const deal = async () => {
    for (let k = 0; k < friends; k++) does(k, { type: "next" });
    await show();
  };
  const picks = (friend: number, choice: "out" | "stay" | "double") =>
    does(friend, { type: "pick", choice, turn: turnOf(state.table) });
  await show();
  return { state, asked, does, picks, deal, show };
}
const button = (text: string | RegExp) =>
  [...host.querySelectorAll("button")].find((b) =>
    typeof text === "string"
      ? b.textContent === text || b.getAttribute("aria-label") === text
      : text.test(b.textContent ?? ""),
  );
async function press(text: string | RegExp) {
  const own = button(text);
  if (!own) throw new Error(`No button ${text}`);
  if (own.disabled) throw new Error(`${text} is off`);
  await act(async () => own.click());
}
const purse = () => host.querySelector(".fp-purse")?.textContent;
const hand = () => host.querySelector(".fp-hand")?.textContent;
const names = () => [...host.querySelectorAll(".fp-name")].map((n) => n.textContent);

test("ready, a choice, and what it costs", async () => {
  const { asked, does, show, state } = await evening(2);
  await press(/^Deal the cards/);
  expect(asked).toEqual([{ type: "next" }]);
  does(1, { type: "next" });
  await show();
  expect(purse()).toBe("495");
  expect(button(/^Stay/)?.textContent).toBe("Stay 5");
  expect(button(/^Double/)?.textContent).toBe("Double 10");
  const turn = turnOf(state.table);
  await press(/^Double/);
  expect(asked.at(-1)).toEqual({ type: "pick", choice: "double", turn });
});

test("nobody beside you can read what you chose: not from the buttons, and not from your chips", async () => {
  const looks = [];
  for (const choice of [/^Out/, /^Stay/, /^Double/]) {
    const own = await evening(2);
    await own.deal();
    await press(choice);
    await own.show();
    looks.push(host.querySelector(".fp-bar")?.textContent);
    act(() => root.unmount());
    root = createRoot(host);
  }
  expect(looks[0]).toContain("Your cup is down");
  expect(looks[0]).toContain("495");
  expect(new Set(looks).size).toBe(1);
});

test("the last one to choose sees nothing before the cups go up", async () => {
  const under: SeatSaid = { did: "chose", cards: [], got: 0, put: 5 };
  const bars = [];
  // Stay and go on, double and go on, go and it is over, and stay when the other one goes.
  for (const [mine, theirs] of [
    [/^Stay/, "stay"],
    [/^Double/, "stay"],
    [/^Out/, "stay"],
    [/^Stay/, "out"],
  ] as const) {
    const own = await evening(2);
    await own.deal();
    own.picks(1, theirs);
    await own.show();
    await press(mine);
    // The host has settled it, and on the table both cups are still down.
    table.hud = {
      ...{ ready: false, moving: true, seats: { 0: under, 1: under } },
      table: { pot: 10, board: [], told: false },
    };
    await own.show();
    await act(async () => table.tell());
    bars.push(host.querySelector(".fp-bar")?.textContent);
    expect(names()).toEqual(["MoReady"]);
    table.hud = {};
    act(() => root.unmount());
    root = createRoot(host);
  }
  expect(bars[0]).toContain("Your cup is down");
  expect(bars[0]).toContain("495");
  expect(new Set(bars).size).toBe(1);
});

test("what you hold stands there only while you look", async () => {
  const { deal, state } = await evening(2);
  await deal();
  (pokerSeat(state.table, 0) as { cards: number[] }).cards = [12, 25];
  expect(hand()).toBe("Hold the table to see your cards");
  table.hud = { seen: true };
  await act(async () => table.tell());
  expect(hand()).not.toContain("Hold");
  table.hud = {};
  await act(async () => table.tell());
  expect(hand()).toBe("Hold the table to see your cards");
});

test("you lift your cards, unless you want them to open by themselves", async () => {
  const { deal, state, show } = await evening(2);
  await deal();
  (pokerSeat(state.table, 0) as { cards: number[] }).cards = [12, 25];
  await show();
  expect(hand()).toBe("Hold the table to see your cards");
  await press("Menu");
  const lifts = host.querySelector<HTMLInputElement>("[role=switch][id]:not([id*=sound])");
  expect(lifts?.closest("label")?.textContent).toContain("Lift your cards");
  expect(lifts?.checked).toBe(true);
  // The table is made again, with your cards open.
  await act(async () => lifts?.click());
  expect(hand()).toBe("A pair of kings");
  expect(localStorage.getItem("fast-poker:lifts")).toBe("0");
  LIFTS.forget();
  expect(LIFTS.get()).toBe(false);
});

// It counts a bit for every picture, and the machines of CI are many times slower.
describe("how often you win", { timeout: 40_000 }, () => {
  /** Until it is there. Without anything to wait for: long enough for it to come when it should not. */
  const counted = async (there?: () => boolean) => {
    for (let n = 0; n < (there ? 5000 : 40) && !there?.(); n++) {
      await act(async () => new Promise((done) => setTimeout(done, 5)));
    }
  };
  const isThere = () => names().some((n) => n?.includes("%"));
  const ACES = [0, 13];
  const dealt = async (friends = 3) => {
    const own = await evening(friends);
    await own.deal();
    (pokerSeat(own.state.table, 0) as { cards: number[] }).cards = ACES;
    await own.show();
    return own;
  };
  const looks = async (hud: Partial<Hud>, there?: () => boolean) => {
    table.hud = hud;
    await act(async () => table.tell());
    await counted(there);
  };

  test("off, until you want it", async () => {
    await dealt();
    await looks({ seen: true });
    expect(names()).toEqual(["Mo495", "Sam495"]);
    // The switch is in the menu too.
    await press("Menu");
    const wanted = [...host.querySelectorAll<HTMLInputElement>("[role=switch]")].at(-1);
    expect(wanted?.closest("label")?.textContent).toContain("Chance of winning");
    expect(wanted?.checked).toBe(false);
    await act(async () => wanted?.click());
    expect(localStorage.getItem("fast-poker:chances")).toBe("1");
    await counted(isThere);
    // Two aces against two others with any cards.
    expect(names()[0]).toMatch(/^You7[1-6]%$/);
  });

  test("only yours, and only while you look at your cards", async () => {
    CHANCES.set(true);
    await dealt();
    await looks({});
    expect(names()).toEqual(["Mo495", "Sam495"]);
    await looks({ seen: true }, isThere);
    expect(names()).toHaveLength(3);
    expect(names().slice(1)).toEqual(["Mo495", "Sam495"]);
    await looks({ seen: false });
    expect(names()).toEqual(["Mo495", "Sam495"]);
  });

  test("it says the same, whatever cards the others hide", async () => {
    CHANCES.set(true);
    const said = [];
    for (const theirs of [
      [1, 14],
      [12, 25],
    ]) {
      const own = await dealt();
      (pokerSeat(own.state.table, 1) as { cards: number[] }).cards = theirs;
      await own.show();
      await looks({ seen: true }, isThere);
      said.push(names()[0]);
      table.hud = {};
      act(() => root.unmount());
      root = createRoot(host);
    }
    expect(said[0]).toContain("%");
    expect(said[1]).toBe(said[0]);
  });

  test("somebody went under their cup: it does not know that before the cups go up", async () => {
    CHANCES.set(true);
    const own = await dealt();
    await looks({ seen: true }, isThere);
    const before = names()[0];
    own.picks(1, "out");
    await own.show();
    await counted();
    expect(names()[0]).toBe(before);
    own.picks(0, "stay");
    own.picks(2, "stay");
    await own.show();
    await counted(() => names()[0] !== before);
    // Against one instead of two, and with three cards on the table.
    expect(names()[0]).toMatch(/^You\d+%$/);
    expect(names()[0]).not.toBe(before);
    expect(names()[1]).toBe("MoOut");
  });

  test("all cards lie open and more have to come: then you see it of everybody", async () => {
    CHANCES.set(true);
    await dealt(2);
    const said = (cards: number[]): SeatSaid => ({ did: "all", cards, got: 0, put: 500 });
    const open = {
      ...{ seen: true, moving: true, seats: { 0: said(ACES), 1: said([12, 25]) } },
      table: { pot: 1000, board: [], told: false },
    };
    await looks(open, isThere);
    const [you, mo] = names();
    expect(you).toMatch(/^You8\d%$/);
    expect(mo).toMatch(/^Mo1\d%$/);
  });
});

test("a second tap does nothing, and refused means that your cup comes back", async () => {
  const { deal, asked, state, show } = await evening(2);
  await deal();
  // Something changed that this page has not heard of.
  state.table.step = 1;
  await press(/^Stay/);
  expect(asked).toHaveLength(1);
  expect(button(/^Stay/)?.disabled).toBe(false);
  state.table.step = 0;
  await press(/^Stay/);
  expect(asked).toHaveLength(2);
  expect(button("Your cup is down")?.disabled).toBe(true);
  await show();
  expect(button("Your cup is down")?.disabled).toBe(true);
});

test("no choice before all of it lies there", async () => {
  const { deal } = await evening(2);
  table.hud = { ready: false, seats: { 0: { did: "", cards: [], got: 0, put: 5 } } };
  await deal();
  for (const text of ["Out", "Double", "Stay"]) expect(button(text)?.disabled).toBe(true);
});

test("somebody doubled: follow or go, and who it was", async () => {
  const { deal, picks, show } = await evening(2);
  await deal();
  picks(1, "double");
  picks(0, "stay");
  await show();
  expect(button(/^Follow/)?.textContent).toBe("Follow 5");
  expect(button(/^Double/)?.disabled).toBe(true);
  expect(hand()).toBe("Mo doubled. Follow, or go?");
});

test("with less than it costs it is all in", async () => {
  const { deal, state, show } = await evening(2, { fill: 0, empty: "out" });
  await deal();
  state.purses[0] = 3;
  await show();
  expect(button(/^All in/)?.textContent).toBe("All in 3");
  expect(button("Double")?.disabled).toBe(true);
});

test("what somebody won is not in their chips before you have seen it", async () => {
  const { deal, picks, show, state } = await evening(2);
  await deal();
  picks(0, "out");
  picks(1, "stay");
  table.hud = {
    moving: true,
    table: { pot: 15, board: [], told: false },
    seats: { 1: { did: "chose", cards: [], got: 0, put: 5 } },
  };
  await show();
  expect(names()).toEqual(["MoReady"]);
  expect(button(/^Next hand/)?.disabled).toBe(true);
  table.hud = {};
  await act(async () => table.tell());
  expect(names()).toEqual(["Mo+15"]);
  expect(host.querySelector(".fp-told")?.textContent).toBe("Mo winsNobody followed");
  expect(state.purses).toEqual([495, 505]);
  await press("Show my cards");
  await press(/^Next hand/);
});

test("a friend without chips gets some with one tap, only where that is the rule", async () => {
  const own = await evening(3, { fill: 0, empty: "friend" });
  await own.deal();
  for (const k of [0, 1, 2]) own.picks(k, "out");
  own.state.purses[2] = 0;
  await own.show();
  await press(/^Give/);
  expect(own.asked.at(-1)).toEqual({ type: "give", to: 2 });
});

test("the end: who won, all the stats, and your book", async () => {
  const { state, deal, picks, show } = await evening(2, { fill: 0, hands: 6 });
  for (let n = 0; n < 6; n++) {
    await deal();
    picks(0, "double");
    picks(1, "out");
  }
  expect(state.stage).toBe("over");
  table.hud = { moving: true, table: { pot: 0, board: [], told: false } };
  await show();
  expect(host.textContent).not.toContain("won the evening");
  expect(bookNow().evenings).toBe(0);
  vi.useFakeTimers();
  table.hud = {};
  await act(async () => table.tell());
  // First who won the last hand, and then the evening.
  expect(host.querySelector(".fp-told")?.textContent).toContain("You win");
  expect(host.textContent).not.toContain("won the evening");
  await act(async () => vi.advanceTimersByTime(3000));
  vi.useRealTimers();
  expect(host.querySelector(".fp-told")).toBeNull();
  expect(host.textContent).toContain("You won the evening!");
  expect(bookNow()).toMatchObject({ evenings: 1, won: 1, hands: 6, handsWon: 6 });
  await press("All the stats");
  expect(host.textContent).toContain("Most hands won");
  expect(host.querySelectorAll(".fp-numbers tbody tr")).toHaveLength(2);
  await press("Back");
  expect(button("Back to lobby")).toBeDefined();
});

describe("in the lobby", () => {
  const settings = async (config: Config, disabled = false) => {
    const chosen: Config[] = [];
    await act(async () =>
      root.render(
        <Settings config={config} disabled={disabled} onChange={(next) => chosen.push(next)} />,
      ),
    );
    return chosen;
  };
  const field = (id: string) => host.querySelector<HTMLSelectElement>(`#fp-${id}`);
  const pick = (id: string, value: string) =>
    act(async () => {
      const select = field(id) as HTMLSelectElement;
      select.value = value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
  test("the owner sets the table, and every choice is one that the game takes", async () => {
    const chosen = await settings(DEFAULTS);
    for (const [id, value] of [
      ["win", "knockout"],
      ["hands", "20"],
      ["chips", "1000"],
      ["empty", "friend"],
      ["fill", "8"],
      ["wait", "0"],
    ] as const) {
      await pick(id, value);
    }
    expect(chosen).toEqual([
      { ...DEFAULTS, win: "knockout" },
      { ...DEFAULTS, hands: 20 },
      { ...DEFAULTS, chips: 1000 },
      { ...DEFAULTS, empty: "friend" },
      { ...DEFAULTS, fill: 8 },
      { ...DEFAULTS, wait: 0 },
    ]);
    for (const config of chosen) expect(game.validateConfig?.(config)).toEqual(config);
  });
  test("only what counts for this way to win", async () => {
    await settings({ ...DEFAULTS, win: "knockout", fill: 0 });
    for (const id of ["hands", "goal", "empty", "crew"]) expect(field(id)).toBeNull();
    await settings({ ...DEFAULTS, win: "chips", chips: 1000 });
    expect(field("goal")?.selectedOptions[0]?.textContent).toBe("3,000 chips");
  });
  test("harder tables are locked until you beat the one before, and only for who chooses", async () => {
    const open = () => [...(field("crew")?.options ?? [])].filter((o) => !o.disabled).length;
    await settings(DEFAULTS);
    expect(open()).toBe(1);
    await act(async () => writeBook({ ...EMPTY_BOOK, beaten: 2 }));
    expect(open()).toBe(3);
    await settings({ ...DEFAULTS, crew: 4 }, true);
    expect(field("crew")?.selectedOptions[0]?.textContent).toBe("5. The Top Floor");
    expect([...host.querySelectorAll("select")].every((s) => s.disabled)).toBe(true);
  });
});
