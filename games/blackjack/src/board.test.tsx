// @vitest-environment jsdom
/** The buttons: when they work, and what they ask for. The picture and the sound are left out. */
import { createRandom } from "@games/game";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Board } from "./Board";
import { type Action, game, type State } from "./game";
import type { Hud } from "./play";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
/** Everything lies there, unless a test says something else. */
const table = vi.hoisted(() => ({ hud: {} as Partial<Hud>, tell: () => {} }));
vi.mock("./svg-paint", () => ({ svgPaint: async () => () => {} }));
vi.mock("./play", () => ({
  createPlay: () => {
    let view: { table: { dealer: number[]; phase: string }; tray: number } | null = null;
    let hud: unknown = null;
    const listeners = new Set<() => void>();
    const look = () => {
      hud = {
        dealer: { cards: (view?.table.dealer ?? []).filter((c) => c >= 0), outcome: null },
        ...{ hands: {}, moving: false, told: true, turning: false, tray: view?.tray ?? 0 },
        ready: view?.table.phase === "turn",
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
      see: (next: typeof view) => {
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
  table.hud = {};
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** A room without a room: what somebody asks for happens at once. */
async function evening(seats: number, cards: number[] = []) {
  const ctx = { now: 0, random: createRandom(8) };
  const ids = Array.from({ length: seats }, (_, k) => `p${k}`);
  const state: State = game.setup({ ...ctx, players: ids, config: {} });
  state.table.shoe.cards.push(...cards.reverse());
  const asked: Action[] = [];
  const names = ["Ann", "Mo", "Sam"];
  const does = (seat: number, action: Action) =>
    game.apply(state, action, { ...ctx, actor: `p${seat}` });
  const show = () =>
    act(async () =>
      root.render(
        <Board
          view={structuredClone(game.view(state, "p0"))}
          me="p0"
          players={
            ids.map((id, k) => ({ id, name: names[k], isOwner: k === 0, isYou: k === 0 })) as never
          }
          config={{}}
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
  await show();
  return { state, asked, does, show };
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
const [SIX, SEVEN, EIGHT, NINE, TEN, KING] = [5, 6, 7, 8, 9, 12] as const;

test("chips on your bet, and the cards", async () => {
  const { asked, show } = await evening(1, [TEN, NINE, SIX, KING]);
  expect(button("500 more")?.disabled).toBe(true);
  await press("25 more");
  await press("5 more");
  await show();
  await press("Take back");
  await show();
  await press(/^Deal, 25/);
  expect(asked).toEqual([
    { type: "stake", much: 25 },
    { type: "stake", much: 30 },
    { type: "stake", much: 0 },
    { type: "deal", much: 25 },
  ]);
  await show();
  expect(button("Hit")?.disabled).toBe(false);
  expect(button(/^Split/)?.disabled).toBe(true);
  await press("Stand");
  expect(asked.at(-1)).toEqual({ type: "choose", choice: "stand" });
});

test("chips that the table does not show yet are not forgotten, also not between two taps", async () => {
  const { asked, show } = await evening(1);
  const lies = () => host.querySelector(".bj-purse")?.textContent;
  // The host said yes, but its new table is not here yet.
  await press("25 more");
  expect(lies()).toContain("175");
  await press("5 more");
  expect(lies()).toContain("170");
  expect(asked.at(-1)).toEqual({ type: "stake", much: 30 });
  await show();
  expect(lies()).toContain("170");
  await press("Take back");
  expect(lies()).toContain("200");
});

test("refused: your chips come back", async () => {
  const { state } = await evening(1);
  // Meanwhile something changed that this page has not heard of.
  state.purses[0] = 10;
  await press("25 more").catch(() => {});
  expect(host.querySelector(".bj-purse")?.textContent).toContain("200");
  expect(button(/^Deal/)?.disabled).toBe(false);
});

test("the chips of a friend that are still on their way do not block your button", async () => {
  const { asked, does, show } = await evening(2);
  does(1, { type: "deal", much: 25 });
  table.hud = { moving: true };
  await show();
  await press(/^Deal/);
  expect(asked).toEqual([{ type: "deal", much: 25 }]);
});

test("a round has to be seen first, and then it is the same again", async () => {
  const { does, show, asked } = await evening(1, [TEN, NINE, KING, EIGHT]);
  does(0, { type: "deal", much: 50 });
  does(0, { type: "choose", choice: "stand" });
  table.hud = { moving: true, told: false };
  await show();
  expect(button(/^Again/)?.disabled).toBe(true);
  // What you won is not yours before you have seen it.
  expect(host.querySelector(".bj-purse")?.textContent).toContain("150");
  expect(host.querySelector(".bj-told")).toBeNull();
  table.hud = {};
  await act(async () => table.tell());
  expect(host.querySelector(".bj-purse")?.textContent).toContain("250");
  expect(host.querySelector(".bj-told")?.textContent).toContain("+50");
  await press("Again, 50");
  expect(asked).toEqual([{ type: "deal", much: 50 }]);
});

test("no buttons for cards that you have not seen yet", async () => {
  const { does, show } = await evening(1, [EIGHT, NINE, EIGHT + 13, KING]);
  does(0, { type: "deal", much: 25 });
  table.hud = { ready: false };
  await show();
  for (const text of [/^Hit/, /^Stand/, /^Double/, /^Split/]) {
    expect(button(text)?.disabled).toBe(true);
  }
  table.hud = {};
  await act(async () => table.tell());
  expect(button(/^Split/)?.disabled).toBe(false);
});

test("a friend without chips gets some with one tap", async () => {
  const { state, asked, show } = await evening(2);
  state.purses[1] = 0;
  await show();
  await press("Give Mo 65");
  expect(asked).toEqual([{ type: "give", to: "p1" }]);
});

test("a broken bank: who is next, with what rule, and on you go", async () => {
  const { state, does, show, asked } = await evening(1, [TEN, NINE, KING, SEVEN, SIX]);
  state.tray = 20;
  does(0, { type: "deal", much: 50 });
  state.table.dealer = [NINE, NINE];
  does(0, { type: "choose", choice: "stand" });
  expect(state.stage).toBe("broke");
  await show();
  expect(host.textContent).toContain("You broke the bank of Ruth!");
  expect(host.textContent).toContain("I go on until I have 18");
  await press("Play against Stella");
  expect(asked).toEqual([{ type: "next" }]);
});

test("the end, only after you have seen it", async () => {
  const { state, does, show } = await evening(1, [TEN, NINE, SEVEN, KING]);
  state.purses[0] = 50;
  does(0, { type: "deal", much: 50 });
  does(0, { type: "choose", choice: "stand" });
  expect(state.stage).toBe("over");
  table.hud = { moving: true, told: false };
  await show();
  expect(host.textContent).not.toContain("Ruth has all your chips");
  table.hud = {};
  await act(async () => table.tell());
  expect(host.textContent).toContain("Ruth has all your chips");
  expect(button("Back to lobby")).toBeDefined();
});
