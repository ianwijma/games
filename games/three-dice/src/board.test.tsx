// @vitest-environment jsdom
/** The buttons at the table: when they are there, and what they ask for. The picture and the sound are left out. */
import { createRandom } from "@games/game";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Board } from "./Board";
import { type Action, type Config, DEFAULTS, game, type State, type View } from "./game";
import { AWAY, BIG, SMALL } from "./odds";
import type { Hands, Hud } from "./play";
import { Settings } from "./Settings";
import { forget } from "./taught";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
/** The dome of the page, without a picture: it is where the host is, unless a test says something else. */
const dome = vi.hoisted(() => ({
  hud: {} as Partial<Hud>,
  hands: null as Hands | null,
  did: [] as string[],
  own: 0,
}));
vi.mock("@games/tumble", async (original) => ({
  ...(await original<typeof import("@games/tumble")>()),
  loadEngine: async () => ({}),
}));
vi.mock("./play", () => ({
  domeRing: () => [],
  createPlay: (_: unknown, __: unknown, { own }: { own: number }) => {
    let hud: Partial<Hud> | null = null;
    const listeners = new Set<() => void>();
    dome.own = own;
    return {
      get hud() {
        return hud;
      },
      watch: (each: () => void) => {
        listeners.add(each);
        return () => listeners.delete(each);
      },
      see: (view: View) => {
        const opener = view.judge ?? view.turn;
        hud = {
          ...{ view, busy: false, looked: view.mine !== null },
          shakes: view.phase === "shake" && view.turn === own,
          lifts: view.phase === "open" && opener === own,
          ...dome.hud,
        };
        for (const each of listeners) each();
      },
      hands: (hands: Hands) => {
        dome.hands = hands;
      },
      itself: () => dome.did.push("itself"),
      ...{ leave: false, grab: () => false, drag() {}, release() {} },
      ...{ resize() {}, dispose() {}, picture: () => null, where: () => [], rests: true },
      sound: { on: true, tap() {}, knock: () => dome.did.push("knock") },
    };
  },
}));

let root: Root;
let box: HTMLElement;
let state: State;
let sent: Action[];
const ctx = { now: 1000, random: createRandom(4) };
beforeEach(() => {
  Object.assign(dome, { hud: {}, hands: null, did: [], own: 0 });
  localStorage.clear();
  localStorage.setItem("three-dice:taught", "open liar streak");
  forget();
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.matchMedia = ((query: string) => ({ matches: false, media: query })) as never;
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
});

async function show() {
  await act(async () => {
    root.render(
      <Board
        view={game.view(state, "p0")}
        me="p0"
        players={
          [
            { id: "p0", name: "Ann", connected: true },
            { id: "p1", name: "Ben", connected: true },
            { id: "p2", name: "Cor", connected: true },
          ].slice(0, state.chairs.length) as never
        }
        config={state.config}
        phase="playing"
        isOwner
        act={async (action) => {
          sent.push(action);
          game.apply(state, action, { ...ctx, actor: "p0" });
        }}
        backToLobby={async () => {}}
        serverNow={() => ctx.now}
        leave={() => {}}
      />,
    );
  });
}
async function sits(chosen: Partial<Config>, friends = 2) {
  sent = [];
  const players = Array.from({ length: friends }, (_, k) => `p${k}`);
  state = game.setup({ ...ctx, players, config: { ...DEFAULTS, fill: 0, ...chosen } });
  await show();
}
/** Somebody does something, and this page hears of it. */
async function does(action: Action, seat = 0) {
  game.apply(state, action, { ...ctx, actor: `p${seat}` });
  await show();
}
const shaken = async (dice: number[], seat = 0) => {
  game.apply(state, { type: "shake", n: state.n, leave: false }, { ...ctx, actor: `p${seat}` });
  state.eyes = dice;
  await show();
};
const at = (key: string) => box.querySelector<HTMLButtonElement>(`[data-key="${key}"]`);
const tap = async (key: string) => {
  const button = at(key);
  if (!button) throw new Error(`There is no ${key}`);
  await act(async () => button.click());
  await show();
};
const line = () => box.querySelector(".dm-plate span")?.textContent;

describe("the dome", () => {
  test("the button shakes it, and the thumb tells the host", async () => {
    await sits({});
    expect(line()).toBe("The dome is yours. Shake!");
    await tap("shake");
    expect(dome.did).toEqual(["itself"]);
    expect(sent).toEqual([]);
    await act(async () => dome.hands?.shake(false));
    expect(sent).toEqual([{ type: "shake", n: 0, leave: false }]);
  });
  test("is not yours when somebody else has it, but you can shout once", async () => {
    await sits({});
    state.turn = 1;
    await show();
    expect(at("shake")).toBeNull();
    expect(line()).toBe("Ben shakes");
    await tap("shout");
    expect(sent).toEqual([{ type: "shout", n: 0 }]);
    expect(dome.did).toEqual(["knock"]);
    expect(at("shout")?.disabled).toBe(true);
  });
  test("keeps hearing your thumb as long as that is on it", async () => {
    await sits({});
    const hand = box.querySelector(".dm-hand");
    expect(hand).not.toBeNull();
    // It moves now, so nothing else can be done. But this thumb still has to let go.
    dome.hud = { busy: true, shakes: false, holds: true };
    await does({ type: "shout", n: 0 }, 1);
    expect(box.querySelector(".dm-hand")).toBe(hand);
    dome.hud = { busy: true, shakes: false, holds: false };
    await shaken([1, 2, 3]);
    expect(box.querySelector(".dm-hand")).toBeNull();
  });
  test("says nothing and lets you do nothing while it moves", async () => {
    await sits({});
    dome.hud = { busy: true };
    await shaken([1, 2, 3]);
    expect(at("ready")).toBeNull();
    expect(at(`field ${BIG}`)?.disabled).toBe(true);
    expect(box.querySelector(".dm-number")).toBeNull();
  });
});

describe("open up", () => {
  test("a tap on a field chooses it, and Ready sends it", async () => {
    await sits({});
    await shaken([6, 1, 5]);
    expect(at("ready")?.disabled).toBe(true);
    await tap(`field ${SMALL}`);
    await tap(`field ${BIG}`);
    expect(sent).toEqual([]);
    expect(at(`field ${BIG}`)?.getAttribute("aria-pressed")).toBe("true");
    await tap("ready");
    expect(sent).toEqual([{ type: "pick", n: 1, step: 0, field: BIG, ready: true }]);
    expect(line()).toBe("Waiting for Ben");
  });
  test("shows what your money becomes, and what cannot come any more", async () => {
    await sits({}, 1);
    await shaken([6, 1, 5]);
    expect(at(`field ${BIG}`)?.getAttribute("aria-label")).toBe(
      "Big, 11 to 18: 50 of 100, becomes $200",
    );
    await tap(`field ${BIG}`);
    await tap("ready");
    await does({ type: "lift", n: 1, step: 0 });
    expect(box.querySelector(".dm-number b")?.textContent).toBe("6");
    game.onDeadline?.(state, ctx);
    await show();
    expect(at("ready")?.textContent).toBe("Leave it there$167 on it");
    expect(at("field 3")?.disabled).toBe(true);
    expect(at("field 3")?.getAttribute("aria-label")).toContain("cannot come any more");
    await tap("away");
    expect(sent.at(-1)).toMatchObject({ type: "pick", step: 1, field: AWAY });
  });
});

describe("liar", () => {
  test("only who looked sees them, chooses which one to show, and says how much", async () => {
    await sits({ mode: "liar" });
    await shaken([2, 5, 1]);
    expect(at("show 1")?.getAttribute("aria-pressed")).toBe("true");
    expect(at("say 8")?.getAttribute("aria-label")).toBe("8, true");
    expect(at("say 9")?.getAttribute("aria-label")).toBe("9, a lie");
    expect(at("say 5")).toBeNull();
    await tap("show 0");
    await tap("say 9");
    expect(sent).toEqual([{ type: "say", n: 1, many: 9, shows: 0 }]);
    expect(at("believe")).toBeNull();
    expect(box.querySelector(".dm-stand")?.textContent).toBe("You said at least 9");
  });
  test("you judge what is said to you, and guess along with the others", async () => {
    await sits({ mode: "liar" }, 3);
    state.turn = 2;
    await shaken([4, 5, 1], 2);
    expect(at("show 0")).toBeNull();
    await does({ type: "say", n: 1, many: 14, shows: 0 }, 2);
    expect(line()).toBe("Do you believe Cor?");
    expect(box.querySelector(".dm-words")?.textContent).toContain(
      "10 or more: by luck alone 17 of 100",
    );
    await tap("believe");
    expect(sent).toEqual([{ type: "judge", n: 1, believes: true }]);
    // The better of the two is chosen already: with a 4 it is all three.
    expect(at("all")?.getAttribute("aria-pressed")).toBe("true");
    await tap("leave");
    expect(at("leave")?.getAttribute("aria-pressed")).toBe("true");

    state.turn = 1;
    await shaken([4, 5, 1], 1);
    await does({ type: "say", n: 2, many: 16, shows: 0 }, 1);
    await tap("smell lie");
    expect(sent.at(-1)).toEqual({ type: "smell", n: 2, lie: true });
    expect(at("smell true")?.disabled).toBe(true);
  });
});

test("streak: higher, lower, or first a die", async () => {
  await sits({ mode: "streak" }, 1);
  await shaken([5, 4, 5]);
  await does({ type: "lift", n: 1, step: 0 });
  expect(box.querySelector(".dm-number")?.textContent).toBe("14Higher or lower than this?");
  game.onDeadline?.(state, ctx);
  await shaken([2, 5, 4]);
  expect(at("lower")?.textContent).toBe("Lower91 of 100");
  await tap("wait");
  expect(sent.at(-1)).toEqual({ type: "call", n: 2, step: 0, up: null });
  await does({ type: "lift", n: 2, step: 0 });
  game.onDeadline?.(state, ctx);
  await show();
  await tap("lower");
  expect(sent.at(-1)).toEqual({ type: "call", n: 2, step: 1, up: false });
  expect(line()).toBe("Open it. Slowly...");
});

test("asks once whether you want the lesson, when you are new and nobody waits", async () => {
  localStorage.clear();
  forget();
  await sits({ mode: "liar" }, 1);
  expect(box.querySelector(".dm-welcome h2")?.textContent).toBe("New to Liar?");
  const no = [...box.querySelectorAll("button")].find((b) => b.textContent === "Just play");
  await act(async () => no?.click());
  expect(box.querySelector(".dm-welcome")).toBeNull();
  expect(localStorage.getItem("three-dice:taught")).toContain("no-liar");
});

test("at the end you see who has the most", async () => {
  await sits({ mode: "liar" });
  Object.assign(state, { phase: "over", money: [1, 0], deadline: null });
  await show();
  expect(box.querySelector(".dm-over")?.textContent).toContain("You are the last one. You win!");
  expect(box.querySelectorAll(".dm-over .dm-standing li")).toHaveLength(2);
});

test("the settings only show what this way to play has", async () => {
  const changes: Config[] = [];
  const render = (config: Config) =>
    act(async () =>
      root.render(<Settings config={config} onChange={(c) => changes.push(c)} disabled={false} />),
    );
  await render(DEFAULTS);
  expect(box.querySelector("#dm-each")).not.toBeNull();
  expect(box.querySelector("#dm-hearts")).toBeNull();
  await render({ ...DEFAULTS, mode: "liar" });
  expect(box.querySelector("#dm-each")).toBeNull();
  const end = box.querySelector<HTMLSelectElement>("#dm-end");
  expect([...(end?.options ?? [])].map((o) => o.text)).toEqual([
    "After 1 game",
    "After 3 games",
    "After 5 games",
    "When you all want to stop",
  ]);
  await act(async () => {
    if (!end) return;
    end.value = "After 3 games";
    end.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(changes.at(-1)).toMatchObject({ mode: "liar", end: "count", games: 3 });
});
