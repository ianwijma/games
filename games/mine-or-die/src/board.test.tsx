// @vitest-environment jsdom
/**
 * The Board (React, jsdom): the hotbar and the sheet, the touch order, tap picking on the canvas,
 * the chat's spot and the keyboard, and the names over the players' heads. jsdom has no canvas 2D,
 * so the renderer runs without a context: it still builds the frame (labels, picks), draws nothing.
 *
 * The shell's chat is not exported from `@games/react`, so `@games/react` is replaced here by a
 * small stand-in with the same contract as `HideChatScope` (the chat sits in a wrapper that has
 * `hidden` while any mounted caller of `useHideChat` passes true). The real one is tested in
 * `packages/react`.
 */
import type { RealtimeHandle } from "@games/realtime";
import {
  act,
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board, type BoardProps } from "./Board";
import { toScreen } from "./client/geometry";
import { CHAT_LIFT } from "./client/layout";
import type { Frame } from "./client/model";
import { HOLD_MS } from "./client/sheet-touch";
import { mineOrDie } from "./module";
import { PALETTE } from "./palette";
import { RECIPE_LIST } from "./recipes";
import { snapshotOf } from "./sync";
import { createRig, type Rig } from "./testing";
import type { Action, Controls, Event, Snapshot, State } from "./types";

// --- a stand-in for the shell's chat -----------------------------------------------------------

const shell = vi.hoisted(() => ({ hook: (_hidden: boolean): void => {} }));
vi.mock("@games/react", () => ({
  useHideChat: (hidden: boolean) => shell.hook(hidden),
  // The shell's game-over slip, reduced to what the board hands it.
  GameOver: ({
    headline,
    children,
    isOwner,
    backToLobby,
  }: {
    headline: string;
    children?: ReactNode;
    isOwner: boolean;
    backToLobby(): Promise<void>;
  }) => (
    <div className="gameover">
      <h2>{headline}</h2>
      {children}
      {isOwner && (
        <button type="button" onClick={() => void backToLobby()}>
          Back to lobby
        </button>
      )}
    </div>
  ),
}));

type Register = () => () => void;
const HideChat = createContext<Register | null>(null);
shell.hook = (hidden: boolean) => {
  const register = useContext(HideChat);
  useEffect(() => {
    if (!hidden || !register) return;
    return register();
  }, [hidden, register]);
};

function Shell({ children, unread = 2 }: { children: ReactNode; unread?: number }) {
  const [count, setCount] = useState(0);
  const register = useCallback<Register>(() => {
    setCount((n) => n + 1);
    return () => setCount((n) => n - 1);
  }, []);
  return (
    <HideChat.Provider value={register}>
      {children}
      <div hidden={count > 0}>
        <button type="button" className="chat-fab" aria-label={`Chat, ${unread} unread`}>
          chat
        </button>
      </div>
    </HideChat.Provider>
  );
}

// --- the jsdom set-up --------------------------------------------------------------------------

declare global {
  // React's act() asks for this flag.
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const W = 390;
const WORLD_H = 780;
const SCREEN_H = 844;

type Handle = RealtimeHandle<State, Controls, Action, Snapshot, Event>;
const NAMES = ["Ann", "Bo", "Cy", "Di"];

let host: HTMLDivElement;
let root: Root;
let queue: FrameRequestCallback[] = [];
let clock = 0;

const box = (w: number, h: number): DOMRect =>
  ({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: w,
    bottom: h,
    width: w,
    height: h,
    toJSON: () => ({}),
  }) as DOMRect;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  queue = [];
  clock = 0;
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => queue.push(cb));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return this.classList.contains("mod-canvas") ? box(W, WORLD_H) : box(W, SCREEN_H);
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  Object.defineProperty(window, "visualViewport", { value: undefined, configurable: true });
});

interface Mounted {
  rig: Rig;
  act: ReturnType<typeof vi.fn>;
  setControls: ReturnType<typeof vi.fn>;
  /** Runs the animation frames that are waiting. */
  pump(times?: number): void;
  frame: { value: Frame };
  /** Hands an event to the board with the next frame, as the host's events arrive. */
  emit(e: Event): void;
}

/** Mounts a Board for seat 0 of a round of `players` seats, in the stand-in shell. */
function mount(
  players = 1,
  options: {
    answer?: { outcome: "accepted" | "refused"; message?: string };
    rig?: Rig;
    /** Changes seat 0's snapshot row before it is handed to the board. */
    patch?: (row: Snapshot["p"][number]) => void;
  } = {},
): Mounted {
  const rig = options.rig ?? createRig(players);
  const snapshot = (): Snapshot => {
    const s = snapshotOf(rig.state);
    const row = s.p[0];
    if (row) options.patch?.(row);
    return s;
  };
  // Events replace a player's inventory and queue arrays, and only when they change: a copy is
  // kept until the content differs, as the page's copy of the round does.
  const copies = new Map<string, { json: string; copy: unknown }>();
  const copyOf = <T,>(key: string, value: T): T => {
    const json = JSON.stringify(value);
    const kept = copies.get(key);
    if (kept && kept.json === json) return kept.copy as T;
    const copy = structuredClone(value);
    copies.set(key, { json, copy });
    return copy;
  };
  let pending: Event[] = [];
  const frameOf = (): Frame => {
    const me = rig.state.players[rig.ids[0] as string];
    const events = pending.map((event) => ({ event }));
    pending = [];
    return {
      now: 0,
      latest: { tick: 1, at: 0, acks: [], snapshot: snapshot() },
      shown: null,
      predicted: me ? { x: me.x, y: me.y } : null,
      events,
      restored: false,
      game: {
        f: 1,
        round: 1,
        tick: 1,
        rng: 1,
        seats: rig.ids,
        game: {
          ...rig.state,
          players: Object.fromEntries(
            Object.entries(rig.state.players).map(([id, p]) => [
              id,
              { ...p, inv: copyOf(`${id}:inv`, p.inv), craft: copyOf(`${id}:craft`, p.craft) },
            ]),
          ),
        },
        batch: 0,
        acts: {},
      },
    } as unknown as Frame;
  };
  const current = { value: frameOf() };
  const actSpy = vi.fn(async (_a: Action) => options.answer ?? { outcome: "accepted" as const });
  const setControls = vi.fn();
  const handle = {
    setControls,
    act: actSpy,
    frame: () => {
      current.value = frameOf();
      return current.value;
    },
    follow: vi.fn(),
    detach: vi.fn(),
  } as unknown as Handle;
  const props: BoardProps = {
    handle,
    view: {
      round: 1,
      seat: 0,
      game: current.value.game,
      result: null,
      overlay: null,
      inputEnabled: true,
      spectate: null,
    },
    me: rig.ids[0] as string,
    players: rig.ids.map((id, i) => ({
      id,
      name: NAMES[i] ?? id,
      ready: true,
      connected: true,
      isOwner: i === 0,
      isYou: i === 0,
    })),
    config: {},
    phase: "playing",
    isOwner: true,
    backToLobby: async () => {},
    leave: async () => {},
    serverNow: () => 0,
  };
  act(() =>
    root.render(
      <Shell>
        <Board {...props} />
      </Shell>,
    ),
  );
  const m: Mounted = {
    rig,
    act: actSpy,
    setControls,
    frame: current,
    emit(e) {
      pending.push(e);
    },
    pump(times = 1) {
      for (let i = 0; i < times; i++) {
        act(() => {
          const waiting = queue.splice(0);
          clock += 16;
          for (const cb of waiting) cb(clock);
        });
      }
    },
  };
  m.pump();
  return m;
}

const $ = <T extends Element = HTMLElement>(sel: string): T => {
  const el = host.querySelector<T>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
};
const slot = (i: number) => $<HTMLButtonElement>(`[data-slot="${i}"]`);
const click = (el: Element) => act(() => (el as HTMLElement).click());

const pointer = (
  target: Element,
  type: "pointerdown" | "pointermove" | "pointerup",
  id: number,
  x: number,
  y: number,
) =>
  act(() => {
    target.dispatchEvent(
      new PointerEvent(type, {
        pointerId: id,
        pointerType: "touch",
        clientX: x,
        clientY: y,
        bubbles: true,
        cancelable: true,
      }),
    );
  });

const openCraft = (): void => {
  click($(".mod-invbtn"));
  click([...host.querySelectorAll<HTMLButtonElement>(".mod-tab")][1] as HTMLButtonElement);
};

/** Press and hold an element past the hold time, release, and let the browser's click follow. */
const hold = (el: Element): void => {
  pointer(el, "pointerdown", 9, 100, 500);
  act(() => vi.advanceTimersByTime(HOLD_MS + 10));
  pointer(el, "pointerup", 9, 100, 500);
  click(el);
};

const tagPos = (seat: number): { x: number; y: number } => {
  const t = $(`.mod-tag[data-seat="${seat}"]`).style.transform;
  const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(t);
  return { x: Number(m?.[1]), y: Number(m?.[2]) };
};

/** Where a tile's middle is on the screen when the camera stands at `cam` (zoom 1). */
const screenOf = (cam: { x: number; y: number }, tile: { x: number; y: number }) =>
  toScreen({ ...cam, zoom: 1, w: W, h: WORLD_H }, tile.x + 0.5, tile.y + 0.5);

const chatHidden = () => $("button.chat-fab").closest("[hidden]") !== null;

// --- the tests ---------------------------------------------------------------------------------

describe("Board: hotbar and sheet (d155)", () => {
  it("with the sheet closed a hotbar tap changes the held slot and sends nothing", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 3);
    rig.give(0, "coal", 2);
    const m = mount(1, { rig });
    expect(slot(0).getAttribute("aria-label")).toBe("Wood, 3");
    expect(slot(0).getAttribute("aria-pressed")).toBe("false");
    click(slot(0));
    expect(slot(0).getAttribute("aria-pressed")).toBe("true");
    click(slot(1));
    expect(slot(0).getAttribute("aria-pressed")).toBe("false");
    expect(slot(1).getAttribute("aria-pressed")).toBe("true");
    click(slot(1));
    expect(slot(1).getAttribute("aria-pressed")).toBe("false");
    expect(m.act).not.toHaveBeenCalled();
  });

  it("with it open, a tap on an item and then on a slot sends one move", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 3);
    const m = mount(1, { rig });
    click($('button[aria-label="Open inventory"]'));
    expect(host.querySelector(".mod-sheet")).not.toBeNull();
    click(slot(0));
    expect(slot(0).dataset.picked).toBe("true");
    expect(m.act).not.toHaveBeenCalled();
    click(slot(7));
    expect(m.act).toHaveBeenCalledTimes(1);
    expect(m.act).toHaveBeenCalledWith({ type: "move", from: 0, to: 7 });
    expect(slot(0).dataset.picked).toBeUndefined();
  });

  it("the highlighted item tapped again cancels; the chevron button points up, then down, and back", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 3);
    const m = mount(1, { rig });
    const toggle = $<HTMLButtonElement>(".mod-invbtn");
    const path = () => toggle.querySelector("path")?.getAttribute("d");
    const up = path();
    expect(toggle.getAttribute("aria-label")).toBe("Open inventory");
    expect(toggle.textContent).toBe("");
    click(toggle);
    expect(toggle.getAttribute("aria-label")).toBe("Close inventory");
    expect(toggle.textContent).toBe("");
    expect(path()).not.toBe(up);
    click(slot(0));
    click(slot(0));
    expect(slot(0).dataset.picked).toBeUndefined();
    expect(m.act).not.toHaveBeenCalled();
    click(toggle);
    expect(host.querySelector(".mod-sheet")).toBeNull();
    expect(toggle.getAttribute("aria-label")).toBe("Open inventory");
    expect(path()).toBe(up);
  });

  it("closing the sheet keeps the held slot", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 3);
    mount(1, { rig });
    click(slot(0));
    click($(".mod-invbtn"));
    click($(".mod-invbtn"));
    expect(slot(0).getAttribute("aria-pressed")).toBe("true");
  });

  it("the keys: E opens the sheet, 1 holds a slot, Escape closes", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 3);
    const m = mount(1, { rig });
    const key = (code: string) =>
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true }));
      });
    key("Digit1");
    expect(slot(0).getAttribute("aria-pressed")).toBe("true");
    key("KeyE");
    expect(host.querySelector(".mod-sheet")).not.toBeNull();
    key("Escape");
    expect(host.querySelector(".mod-sheet")).toBeNull();
    expect(m.act).not.toHaveBeenCalled();
  });

  it("the crafting view lists every recipe, queues a tap, and shows the queue", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 2);
    const m = mount(1, { rig });
    openCraft();
    expect(
      [...host.querySelectorAll(".mod-recipe")].map((r) => (r as HTMLElement).dataset.recipe),
    ).toEqual(RECIPE_LIST.map((r) => r.id));
    click($('[data-recipe="plank"]'));
    expect(m.act).toHaveBeenCalledWith({ type: "craft", recipe: "plank", n: 1 });

    // The host took the wood and queued the craft: the queue shows, with its cancel.
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    m.pump();
    expect(host.querySelector(".mod-queue")).not.toBeNull();
    expect(host.querySelectorAll(".mod-chip")).toHaveLength(1);
    expect(host.querySelector(".mod-wait")).toBeNull();
    click($(".mod-cancel"));
    expect(m.act).toHaveBeenLastCalledWith({ type: "cancelCraft" });
  });

  it("a recipe that cannot be made is muted, and still shows its time and inputs", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 1);
    mount(1, { rig });
    openCraft();
    const plank = $('[data-recipe="plank"]');
    expect(plank.getAttribute("aria-disabled")).toBe("false");
    expect(plank.dataset.muted).toBeUndefined();
    const belt = $('[data-recipe="belt"]');
    expect(belt.getAttribute("aria-disabled")).toBe("true");
    expect(belt.dataset.muted).toBe("true");
    // Each input is its picture, its name and have/need; both are short here, so both are marked.
    const needs = [...belt.querySelectorAll<HTMLElement>(".mod-need")];
    expect(needs.map((n) => n.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining("Plank"), expect.stringContaining("Gear")]),
    );
    expect(needs.map((n) => n.querySelector(".mod-need-n")?.textContent)).toEqual(["0/1", "0/1"]);
    expect(needs.every((n) => n.dataset.short === "true")).toBe(true);
    expect(belt.textContent).toContain("0.5 s");
    // What you have is not marked: the plank recipe needs 1 wood and the player holds it.
    const ok = $('[data-recipe="plank"] .mod-need');
    expect(ok.dataset.short).toBeUndefined();
    expect(ok.querySelector(".mod-need-n")?.textContent).toBe("1/1");
  });

  it("the queue is one chip per group with its count; its row is there when empty too", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 4);
    rig.give(0, "iron-plate", 2);
    const m = mount(1, { rig });
    openCraft();
    expect($(".mod-queue").textContent).toContain("Queue empty");
    expect(host.querySelectorAll(".mod-chip")).toHaveLength(0);
    rig.act(0, { type: "craft", recipe: "plank", n: 2 });
    rig.act(0, { type: "craft", recipe: "gear", n: 1 });
    m.pump();
    const chips = [...host.querySelectorAll<HTMLElement>(".mod-chip")];
    expect(chips.map((c) => c.querySelector(".mod-badge")?.textContent)).toEqual(["2", "1"]);
    expect(chips[0]?.getAttribute("aria-label")).toBe(
      "Plank, 2 queued. Tap to cancel one, hold to cancel all",
    );
    // Only the running group shows progress.
    expect(chips.map((c) => c.querySelector('[role="progressbar"]') !== null)).toEqual([
      true,
      false,
    ]);
  });

  it("a tap on a chip cancels one of its group; a hold cancels the whole group, and only that", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1);
    rig.give(0, "wood", 4);
    rig.give(0, "iron-plate", 2);
    const m = mount(1, { rig });
    openCraft();
    rig.act(0, { type: "craft", recipe: "plank", n: 2 });
    rig.act(0, { type: "craft", recipe: "gear", n: 1 });
    m.pump();
    const chip = (i: number) => $<HTMLElement>(`.mod-chip[data-group="${i}"]`);
    click(chip(1));
    expect(m.act).toHaveBeenCalledTimes(1);
    expect(m.act).toHaveBeenLastCalledWith({
      type: "cancelCraft",
      group: 1,
      recipe: "gear",
      all: false,
    });
    hold(chip(0));
    expect(m.act).toHaveBeenCalledTimes(2);
    expect(m.act).toHaveBeenLastCalledWith({
      type: "cancelCraft",
      group: 0,
      recipe: "plank",
      all: true,
    });
  });

  it("a recipe tap sends n 1; a hold sends n 10 and not also n 1", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1);
    rig.give(0, "wood", 20);
    const m = mount(1, { rig });
    openCraft();
    click($('[data-recipe="plank"]'));
    expect(m.act.mock.calls).toEqual([[{ type: "craft", recipe: "plank", n: 1 }]]);
    m.act.mockClear();
    hold($('[data-recipe="plank"]'));
    expect(m.act.mock.calls).toEqual([[{ type: "craft", recipe: "plank", n: 10 }]]);
    // A release before the hold time is a tap, and a drift cancels the hold.
    m.act.mockClear();
    const el = $('[data-recipe="plank"]');
    pointer(el, "pointerdown", 3, 100, 500);
    act(() => vi.advanceTimersByTime(HOLD_MS - 50));
    pointer(el, "pointerup", 3, 100, 500);
    click(el);
    act(() => vi.advanceTimersByTime(1000));
    expect(m.act.mock.calls).toEqual([[{ type: "craft", recipe: "plank", n: 1 }]]);
  });

  it("the page never scrolls while the board is on screen", () => {
    expect(document.documentElement.classList.contains("mod-noscroll")).toBe(false);
    mount();
    expect(document.documentElement.classList.contains("mod-noscroll")).toBe(true);
    act(() => root.render(null));
    expect(document.documentElement.classList.contains("mod-noscroll")).toBe(false);
  });

  it("a long press on the board raises no context menu", () => {
    mount();
    const ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    act(() => {
      $(".mod-canvas").dispatchEvent(ev);
    });
    expect(ev.defaultPrevented).toBe(true);
  });

  it("the sheet vetoes a touch move unless a scroll area can take it", () => {
    mount();
    openCraft();
    const sheet = $(".mod-sheet");
    const touch = (target: Element, type: string, y: number, down = true): globalThis.Event => {
      const t = new globalThis.Event(type, { bubbles: true, cancelable: true });
      const touches = down ? [{ identifier: 1, clientX: 10, clientY: y }] : [];
      Object.defineProperty(t, "touches", { value: touches });
      act(() => {
        target.dispatchEvent(t);
      });
      return t;
    };
    const drag = (target: Element, by: number): boolean => {
      touch(target, "touchstart", 300);
      const m = touch(target, "touchmove", 300 + by);
      touch(target, "touchend", 300 + by, false);
      return m.defaultPrevented;
    };
    // Nothing scrolls in jsdom (no layout): the page would rubber-band, so the move is cancelled.
    expect(drag(sheet, -30)).toBe(true);
    expect(drag($(".mod-recipes"), -30)).toBe(true);
    // A tremor of a few pixels is not judged: the browser has not started a scroll yet.
    expect(drag($(".mod-recipes"), -3)).toBe(false);
  });

  it("a press acts on the chip it started on, even when the chips shift while it is held", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1);
    rig.give(0, "wood", 2);
    rig.give(0, "iron-plate", 2);
    const m = mount(1, { rig });
    openCraft();
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.act(0, { type: "craft", recipe: "gear", n: 1 });
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    m.pump();
    expect(host.querySelectorAll(".mod-chip")).toHaveLength(3);
    const gear = $<HTMLElement>('.mod-chip[data-group="1"]');
    pointer(gear, "pointerdown", 7, 100, 500);
    // The head finishes (here: is cancelled) and the gears move up to group 0.
    rig.act(0, { type: "cancelCraft", group: 0, recipe: "plank", all: true });
    m.pump();
    expect($('.mod-chip[data-group="1"]').getAttribute("aria-label")).toContain("Plank");
    act(() => vi.advanceTimersByTime(HOLD_MS + 10));
    pointer(gear, "pointerup", 7, 100, 500);
    expect(m.act).toHaveBeenCalledTimes(1);
    expect(m.act).toHaveBeenLastCalledWith({
      type: "cancelCraft",
      group: 1,
      recipe: "gear",
      all: true,
    });
  });

  it("a craft that waits for room says so", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 2);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    const m = mount(1, {
      rig,
      patch: (row) => {
        row[6] = 255;
      },
    });
    expect(m.rig.state.players.p0?.craft).toHaveLength(1);
    click($(".mod-invbtn"));
    click([...host.querySelectorAll<HTMLButtonElement>(".mod-tab")][1] as HTMLButtonElement);
    expect(host.querySelectorAll(".mod-chip")).toHaveLength(1);
    expect(host.querySelector(".mod-wait")?.textContent).toBe("Waiting for room");
    expect($('.mod-chip [role="progressbar"]').getAttribute("aria-valuenow")).toBe("100");
  });

  it("a craft that is still running shows its progress and no waiting label", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 2);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    mount(1, {
      rig,
      patch: (row) => {
        row[6] = 128;
      },
    });
    click($(".mod-invbtn"));
    click([...host.querySelectorAll<HTMLButtonElement>(".mod-tab")][1] as HTMLButtonElement);
    expect(host.querySelector(".mod-wait")).toBeNull();
    expect($('.mod-chip [role="progressbar"]').getAttribute("aria-valuenow")).toBe("50");
  });

  it("a refusal from the rules is shown for a moment", async () => {
    const rig = createRig(1);
    const ore = rig.find((t) => t.ore !== null) as { x: number; y: number };
    rig.place(0, ore.x + 0.5, ore.y + 1.3);
    const m = mount(1, { rig, answer: { outcome: "refused", message: "Too far away." } });
    const at = screenOf({ x: ore.x + 0.5, y: ore.y + 1.3 }, ore);
    const canvas = $(".mod-canvas");
    pointer(canvas, "pointerdown", 1, at.x, at.y);
    await act(async () => {
      canvas.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 1,
          pointerType: "touch",
          clientX: at.x,
          clientY: at.y,
          bubbles: true,
        }),
      );
    });
    expect(m.act).toHaveBeenCalledWith({ type: "work", x: ore.x, y: ore.y });
    expect($('[role="status"]').textContent).toBe("Too far away.");
  });
});

describe("Board: touch order and tap picking", () => {
  it("a short still touch is a tap: it works the ore tile under the finger", () => {
    const rig = createRig(1);
    const ore = rig.find((t) => t.ore !== null) as { x: number; y: number };
    rig.place(0, ore.x + 0.5, ore.y + 1.3);
    const m = mount(1, { rig });
    const at = screenOf({ x: ore.x + 0.5, y: ore.y + 1.3 }, ore);
    const canvas = $(".mod-canvas");
    pointer(canvas, "pointerdown", 1, at.x, at.y);
    pointer(canvas, "pointerup", 1, at.x + 2, at.y + 1);
    expect(m.act).toHaveBeenCalledTimes(1);
    expect(m.act).toHaveBeenCalledWith({ type: "work", x: ore.x, y: ore.y });
    // A tap on bare ground sends nothing.
    const flat = rig.find((t) => t.ground === 0 && t.ore === null && !t.tree) as {
      x: number;
      y: number;
    };
    rig.place(0, flat.x + 0.5, flat.y + 0.5);
    m.pump();
    pointer(canvas, "pointerdown", 2, W / 2, WORLD_H / 2);
    pointer(canvas, "pointerup", 2, W / 2, WORLD_H / 2);
    expect(m.act).toHaveBeenCalledTimes(1);
  });

  it("dragging in the upper part of the world does not steer, in the bottom zone it does", () => {
    const m = mount();
    const canvas = $(".mod-canvas");
    pointer(canvas, "pointerdown", 2, 60, 300);
    pointer(canvas, "pointermove", 2, 60, 220);
    pointer(canvas, "pointerup", 2, 60, 220);
    expect(m.setControls).not.toHaveBeenCalled();
    expect(ringShown()).toBe(false);
    pointer(canvas, "pointerdown", 1, 300, 600);
    pointer(canvas, "pointermove", 1, 300, 520);
    expect(ringShown()).toBe(true);
    pointer(canvas, "pointerup", 1, 300, 520);
  });

  it("dragging in the bottom zone steers; the ring stays where it began; letting go stops", () => {
    const m = mount();
    const canvas = $(".mod-canvas");
    pointer(canvas, "pointerdown", 1, 60, 500);
    pointer(canvas, "pointermove", 1, 60, 420);
    const ring = $(".mod-stick").style.transform;
    pointer(canvas, "pointermove", 1, 60, 300);
    expect($(".mod-stick").style.transform).toBe(ring);
    const moving = m.setControls.mock.calls.at(-1)?.[0] as Controls;
    expect(Math.hypot(moving.x, moving.y)).toBeGreaterThan(0.5);
    expect(ringShown()).toBe(true);
    pointer(canvas, "pointerup", 1, 60, 420);
    expect(m.setControls.mock.calls.at(-1)?.[0]).toEqual({ x: 0, y: 0 });
    expect(ringShown()).toBe(false);
    expect(m.act).not.toHaveBeenCalled();
  });

  it("a second finger during a stick drag ends the stick and zooms", () => {
    const players = 2;
    const m = mount(players);
    const canvas = $(".mod-canvas");
    const gap = () => Math.abs(tagPos(1).x - tagPos(0).x) + Math.abs(tagPos(1).y - tagPos(0).y);
    const before = gap();
    expect(before).toBeGreaterThan(0);

    pointer(canvas, "pointerdown", 1, 50, 500);
    pointer(canvas, "pointermove", 1, 120, 500);
    expect(m.setControls.mock.calls.at(-1)?.[0]).not.toEqual({ x: 0, y: 0 });
    pointer(canvas, "pointerdown", 2, 300, 500);
    expect(m.setControls.mock.calls.at(-1)?.[0]).toEqual({ x: 0, y: 0 });
    expect(ringShown()).toBe(false);
    // 180 px apart become 260: the world comes 1.44 times closer.
    pointer(canvas, "pointermove", 2, 380, 500);
    m.pump();
    expect(gap() / before).toBeCloseTo(260 / 180, 1);
    pointer(canvas, "pointerup", 2, 380, 500);
    pointer(canvas, "pointerup", 1, 120, 500);
    expect(m.act).not.toHaveBeenCalled();
  });

  it("a touch on the hotbar never moves the stick", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 1);
    const m = mount(1, { rig });
    pointer(slot(0), "pointerdown", 1, 40, 830);
    pointer(slot(0), "pointermove", 1, 40, 700);
    pointer(slot(0), "pointermove", 1, 150, 600);
    pointer(slot(0), "pointerup", 1, 150, 600);
    expect(m.setControls).not.toHaveBeenCalled();
    expect(ringShown()).toBe(false);
  });

  it("the keys walk, and letting go stops", () => {
    const m = mount();
    const down = (code: string) =>
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true }));
      });
    const up = (code: string) =>
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keyup", { code, bubbles: true }));
      });
    down("KeyW");
    const w = m.setControls.mock.calls.at(-1)?.[0] as Controls;
    expect(w.x).toBeLessThan(0);
    expect(w.y).toBeLessThan(0);
    up("KeyW");
    expect(m.setControls.mock.calls.at(-1)?.[0]).toEqual({ x: 0, y: 0 });
  });
});

const ringShown = (): boolean => !$(".mod-stick").hasAttribute("hidden");

describe("Board: chat spot and keyboard (d166, d168)", () => {
  it("the module lifts the chat above the hotbar and the inventory button", () => {
    expect(mineOrDie.chatLift).toBe(CHAT_LIFT);
    expect(mineOrDie.chatLift).toBe("116px");
  });

  it("with the sheet open the chat is hidden and out of reach; on close it is back", () => {
    mount();
    expect(chatHidden()).toBe(false);
    click($(".mod-invbtn"));
    expect(chatHidden()).toBe(true);
    // The button is still mounted (its draft and unread count live on), only out of the tree.
    expect($("button.chat-fab").getAttribute("aria-label")).toBe("Chat, 2 unread");
    click($(".mod-invbtn"));
    expect(chatHidden()).toBe(false);
    expect($("button.chat-fab").getAttribute("aria-label")).toBe("Chat, 2 unread");
  });

  it("the sheet rises by the height the keyboard hides, and drops back", () => {
    const vv = Object.assign(new EventTarget(), { height: SCREEN_H - 300, offsetTop: 0 });
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: SCREEN_H, configurable: true });
    mount();
    const kb = () => $(".mod-dock").style.getPropertyValue("--mod-kb");
    expect(kb()).toBe("0px");
    click($(".mod-invbtn"));
    expect(kb()).toBe("300px");
    act(() => {
      vv.height = SCREEN_H;
      vv.dispatchEvent(new Event("resize"));
    });
    expect(kb()).toBe("0px");
    act(() => {
      vv.height = SCREEN_H - 120;
      vv.offsetTop = 20;
      vv.dispatchEvent(new Event("scroll"));
    });
    expect(kb()).toBe("100px");
    click($(".mod-invbtn"));
    expect(kb()).toBe("0px");
  });

  it("opening the sheet blurs a focused field", () => {
    mount();
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();
    expect(document.activeElement).toBe(field);
    click($(".mod-invbtn"));
    expect(document.activeElement).not.toBe(field);
    expect(document.activeElement).toBe(document.body);
    field.remove();
  });

  it("opening the sheet leaves a focused button alone", () => {
    mount();
    const b = document.createElement("button");
    document.body.append(b);
    b.focus();
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE", bubbles: true }));
    });
    expect(host.querySelector(".mod-sheet")).not.toBeNull();
    expect(document.activeElement).toBe(b);
    b.remove();
  });

  it("keys typed in a field are not the board's", () => {
    const m = mount();
    const field = document.createElement("input");
    document.body.append(field);
    act(() => {
      field.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", bubbles: true }));
      field.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE", bubbles: true }));
    });
    expect(m.setControls).not.toHaveBeenCalled();
    expect(host.querySelector(".mod-sheet")).toBeNull();
    field.remove();
  });
});

describe("Board: item name on tap", () => {
  it("a tap on an item names it for a moment, and the tap does what it did", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1);
    rig.give(0, "iron-ore", 12);
    rig.give(0, "coal", 2);
    const m = mount(1, { rig });
    expect(host.querySelector(".mod-tip")).toBeNull();
    click(slot(0));
    expect($(".mod-tip").textContent).toBe("Iron ore ×12");
    expect(slot(0).getAttribute("aria-pressed")).toBe("true"); // still held
    act(() => vi.advanceTimersByTime(1000));
    click(slot(1));
    expect($(".mod-tip").textContent).toBe("Coal ×2");
    // The second tap restarted the time: 1.4 s after it the label is still there, 1.6 s it is gone.
    act(() => vi.advanceTimersByTime(1400));
    expect(host.querySelector(".mod-tip")).not.toBeNull();
    act(() => vi.advanceTimersByTime(200));
    expect(host.querySelector(".mod-tip")).toBeNull();
    // An empty slot names nothing; nothing was sent.
    click(slot(3));
    expect(host.querySelector(".mod-tip")).toBeNull();
    expect(m.act).not.toHaveBeenCalled();
  });

  it("in the sheet a tap names the item, and tap-then-tap still moves without a label", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1);
    rig.give(0, "wood", 3);
    const inv = rig.state.players[rig.ids[0] as string]?.inv;
    if (inv) inv[6] = { item: "coal", n: 2 };
    const m = mount(1, { rig });
    click($('button[aria-label="Open inventory"]'));
    click(slot(0));
    expect($(".mod-tip").textContent).toBe("Wood ×3");
    expect(slot(0).getAttribute("aria-pressed")).toBe("true"); // highlighted as the source
    click(slot(7));
    expect(m.act).toHaveBeenLastCalledWith({ type: "move", from: 0, to: 7 });
    expect(m.act).toHaveBeenCalledTimes(1);
    // A sheet slot has a label too; closing the sheet takes it away.
    click(slot(6));
    expect($(".mod-tip").textContent).toBe("Coal ×2");
    click($('button[aria-label="Close inventory"]'));
    expect(host.querySelector(".mod-tip")).toBeNull();
  });
});

describe("Board: pick-up popups", () => {
  // The text of each popup: its last child (the first is the picture, or its letters in jsdom).
  const pops = () =>
    [...host.querySelectorAll(".mod-pop")].map((p) => p.lastElementChild?.textContent);

  const popsOf = (seat: number) =>
    [...(host.querySelectorAll(".mod-pops")[seat]?.querySelectorAll(".mod-pop") ?? [])].map(
      (p) => p.lastElementChild?.textContent,
    );
  const gain = (p: string, item: "iron-ore" | "wood" | "coal" | "stone" | "copper-ore", n = 1) =>
    ({ t: "gain", p, items: [{ item, n }] }) as Event;

  it("shows what a job gives over your head, and merges the next one into it", () => {
    const m = mount(1);
    const id = m.rig.ids[0] as string;
    m.pump(2);
    expect(pops()).toEqual([]);
    m.emit(gain(id, "iron-ore"));
    m.pump();
    expect(pops()).toEqual(["+1 Iron ore"]);
    m.emit(gain(id, "iron-ore"));
    m.pump();
    expect(pops()).toEqual(["+2 Iron ore"]);
    m.emit(gain(id, "wood", 4));
    m.pump();
    expect(pops()).toEqual(["+2 Iron ore", "+4 Wood"]);
    expect($(".mod-pops").style.transform).toMatch(/^translate\(/);
  });

  it("shows another player's gain over that player's head, not yours", () => {
    const m = mount(3);
    const [, other, third] = m.rig.ids as [string, string, string];
    m.pump(2);
    m.emit(gain(other, "coal"));
    m.pump();
    expect(popsOf(0)).toEqual([]);
    expect(popsOf(1)).toEqual(["+1 Coal"]);
    expect(popsOf(2)).toEqual([]);
    m.emit(gain(third, "stone", 2));
    m.emit(gain(other, "coal"));
    m.pump();
    expect(popsOf(1)).toEqual(["+2 Coal"]);
    expect(popsOf(2)).toEqual(["+2 Stone"]);
    // Each stack rides on its own player's head, and the stacks are not on top of each other.
    const at = (seat: number) =>
      host.querySelectorAll<HTMLElement>(".mod-pops")[seat]?.style.transform;
    expect(at(1)).toMatch(/^translate\(/);
    expect(at(1)).not.toBe(at(2));
  });

  it("shows your own gain once, however the inventory changes", () => {
    const m = mount(1);
    const id = m.rig.ids[0] as string;
    m.pump(2);
    m.rig.give(0, "wood", 4); // an inventory change alone is not a pick-up
    m.pump();
    expect(pops()).toEqual([]);
    m.emit(gain(id, "wood", 4));
    m.rig.give(0, "wood", 4);
    m.pump(2);
    expect(pops()).toEqual(["+4 Wood"]);
  });

  it("shows nothing for a craft, a refund or a move", () => {
    const m = mount(1);
    m.pump(2);
    m.rig.give(0, "wood", 4);
    m.rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    m.pump();
    m.rig.run(60);
    m.pump();
    m.rig.act(0, { type: "move", from: 0, to: 9 });
    m.rig.act(0, { type: "cancelCraft" });
    m.pump();
    expect(pops()).toEqual([]);
  });

  it("keeps at most three per head, never a pile", () => {
    const m = mount(1);
    const id = m.rig.ids[0] as string;
    m.pump(2);
    for (const item of ["iron-ore", "copper-ore", "coal", "stone"] as const) {
      m.emit(gain(id, item));
      m.pump();
    }
    expect(pops()).toHaveLength(3);
  });
});

describe("Board: players (d165)", () => {
  it("the module's seat colours are the palette", () => {
    expect(mineOrDie.seatColours).toBe(PALETTE);
  });

  it("4 players each get a name label over the head, in their colour", () => {
    const m = mount(4);
    const tags = [...host.querySelectorAll<HTMLElement>(".mod-tag")];
    expect(tags.map((t) => t.textContent)).toEqual(NAMES);
    const probe = document.createElement("span");
    for (const [seat, tag] of tags.entries()) {
      expect(tag.dataset.seat).toBe(String(seat));
      expect(tag.style.display).not.toBe("none");
      expect(tag.style.transform).toMatch(/^translate\(/);
      probe.style.color = PALETTE[seat] as string;
      expect(tag.style.color).toBe(probe.style.color);
    }
    // Four different colours, and the labels are not on top of each other.
    expect(new Set(tags.map((t) => t.style.color)).size).toBe(4);
    const spots = new Set(tags.map((_, i) => `${tagPos(i).x}|${tagPos(i).y}`));
    expect(spots.size).toBe(4);
    expect(m.act).not.toHaveBeenCalled();
  });
});
