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
import { readFileSync } from "node:fs";
import { join } from "node:path";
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
import { encodeContent, fullPart, parseKey } from "./area/chunk";
import {
  type AreaCache,
  applyArea,
  createAreaCache,
  openedInventory,
  resetArea,
} from "./area/guest";
import type { MachineSlots } from "./area/wire";
import { H } from "./art/draw";
import { Board, type BoardProps } from "./Board";
import { BeltRuns } from "./client/beltruns";
import { placeProblem } from "./client/builder";
import { chatSeatColours } from "./client/chat-colours";
import { DESK_QUERY } from "./client/desk";
import { toScreen } from "./client/geometry";
import { TAP_MS } from "./client/gestures";
import { CHAT_LIFT } from "./client/layout";
import type { Frame } from "./client/model";
import { perfStats } from "./client/perfstats";
import { HOLD_MS } from "./client/sheet-touch";
import { plantTree } from "./edit";
import { footprint } from "./factory";
import { pitCentre } from "./gen";
import type { ItemId } from "./items";
import { M } from "./messages";
import { mineOrDie } from "./module";
import { PALETTE } from "./palette";
import { RECIPE_LIST } from "./recipes";
import { snapshotOf } from "./sync";
import { createRig, type Rig } from "./testing";
import { GROW_TICKS, TUNING } from "./tuning";
import type { Action, BuildingKind, Controls, Event, Head, Snapshot, State } from "./types";
import { deltaOf, locate, tileAt } from "./world";

// --- a stand-in for the shell's chat -----------------------------------------------------------

const shell = vi.hoisted(() => ({
  hook: (_hidden: boolean): void => {},
  tools: null as null | {
    label: "Cheats";
    open(): void;
    flag(id: string): boolean;
    tile: { id: string } | null;
    tapTile(x: number, y: number): boolean;
    cancelTile(): void;
  },
  // The owner's world api (2B); null as for a guest or local play.
  world: null as null | { saveAndLeave(): Promise<void> },
}));
vi.mock("@games/react", async (importOriginal) => ({
  // The shell's real let-in list (`JoinList`) is what the menu shows.
  ...(await importOriginal<typeof import("@games/react")>()),
  useHideChat: (hidden: boolean) => shell.hook(hidden),
  // A release build: no test tools (a test below turns them on).
  useTestTools: () => shell.tools,
  useWorldSave: () => shell.world,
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

// The renderer is the real one; what it was given as its clock each frame is kept for a test.
const drawn = vi.hoisted(() => ({
  clocks: [] as ({ tick: number; rate: number } | undefined)[],
  standing: [] as (boolean | undefined)[],
  /** The time each draw was given: the swing is drawn on it. */
  nows: [] as number[],
}));
vi.mock("./client/render", async (importOriginal) => {
  const real = await importOriginal<typeof import("./client/render")>();
  return {
    ...real,
    createRenderer: (...args: Parameters<typeof real.createRenderer>) => {
      const renderer = real.createRenderer(...args);
      return {
        ...renderer,
        draw: (...a: Parameters<typeof renderer.draw>) => {
          drawn.clocks.push(a[4]?.clock && { tick: a[4].clock.tick, rate: a[4].clock.rate });
          drawn.standing.push(a[4]?.standing);
          drawn.nows.push(a[3] as number);
          return renderer.draw(...a);
        },
      };
    },
  };
});

// The sound hook is replaced by one that records what the board asks of it (`client/sound` has its
// own tests, and `sounds.session.test.ts` plays real sessions through the real director).
const sound = vi.hoisted(() => ({
  /** The arguments the board gave the hook each render. */
  args: [] as unknown[][],
  api: { frame: vi.fn(), ui: vi.fn(), sent: vi.fn(), answered: vi.fn() },
}));
vi.mock("./client/sound/useSounds", () => ({
  useSounds: (...args: unknown[]) => {
    sound.args.push(args);
    return sound.api;
  },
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

type Handle = RealtimeHandle<Head, Controls, Action, Snapshot, Event>;
const NAMES = ["Ann", "Bo", "Cy", "Di"];

let host: HTMLDivElement;
let root: Root;
let queue: FrameRequestCallback[] = [];
let clock = 0;
/** The host tick the newest snapshot of a frame carries; a test moves it on. */
let hostTick = 1;
/** The world canvas's box: a test sets it before it mounts (a big screen) or while it runs (a resize). */
const canvasBox = { w: W, h: WORLD_H };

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
  hostTick = 1;
  drawn.clocks = [];
  drawn.standing = [];
  drawn.nows = [];
  sound.args.length = 0;
  for (const fn of Object.values(sound.api)) fn.mockClear();
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => queue.push(cb));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  canvasBox.w = W;
  canvasBox.h = WORLD_H;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return this.classList.contains("mod-canvas") ? box(canvasBox.w, canvasBox.h) : box(W, SCREEN_H);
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
  /** The first controls the board sent (the view it carries), before the mount's calls were cleared. */
  firstControls: Controls | undefined;
  /** The page's area cache, as the owner's page keeps it. */
  cache: AreaCache;
  /** Chunks arrive: the page installs them whole, as the owner sends them. */
  install(keys: readonly string[]): void;
  /** Runs the animation frames that are waiting. */
  pump(times?: number): void;
  frame: { value: Frame };
  /** Hands an event to the board with the next frame, as the host's events arrive. */
  emit(e: Event): void;
  /** The shell hands the board the head and the cache as they are now (a new `view`, a new area version). */
  refresh(): void;
}

/** The board mounted last: the machine tests send the opened machine's pieces into its cache. */
let lastMounted: Mounted | null = null;

/** The chunks around a point: the page has them installed, so nothing near it is smog. */
function chunksAround(x: number, y: number, radius: number): string[] {
  const cx = Math.floor(x / 16);
  const cy = Math.floor(y / 16);
  const keys: string[] = [];
  for (let j = cy - radius; j <= cy + radius; j++) {
    for (let i = cx - radius; i <= cx + radius; i++) if (i >= 0 && j >= 0) keys.push(`${i},${j}`);
  }
  return keys;
}

/** Mounts a Board for seat 0 of a round of `players` seats, in the stand-in shell. */
function mount(
  players = 1,
  options: {
    answer?: { outcome: "accepted" | "refused"; message?: string };
    /** Answers each action itself (a promise, to hold a verdict back). Wins over `answer`. */
    respond?: (a: Action) => Promise<{ outcome: "accepted" | "refused"; message?: string }>;
    isOwner?: boolean;
    phase?: "playing" | "ended";
    rig?: Rig;
    /** Changes seat 0's snapshot row before it is handed to the board. */
    patch?: (row: Snapshot["p"][number]) => void;
    /** The owner's pending joiners, and the let-in actions the shell may pass (2A). */
    joiners?: { id: string; name: string; why: string | null; device?: string }[];
    joinActions?: BoardProps["joinActions"];
    /** The chunks the page holds around each player at the start, in chunks of radius. Default 3. */
    areaRadius?: number;
    /** Input is on while `on` is true (a reconnecting page has it off); `refresh` hands the change over. */
    input?: { on: boolean };
    /** The connection overlay the shell shows (null for none); `refresh` hands the change over. */
    overlay?: { at: "reconnecting" | "waiting" | "switching-host" | null };
  } = {},
): Mounted {
  const rig = options.rig ?? createRig(players);
  const snapshot = (): Snapshot => {
    const s = snapshotOf(rig.head);
    const row = s.p[0];
    if (row) options.patch?.(row);
    return s;
  };
  // The page's area cache, filled the way the owner's page fills it: the chunks near the players
  // arrive whole, and a chunk the round changes is sent again; the seat's own items follow.
  const cache = createAreaCache();
  let version = 0;
  const installed = new Map<string, string>();
  const send = (key: string): void => {
    const at = parseKey(key);
    if (!at) return;
    const content = encodeContent(rig.world, at.cx, at.cy, {});
    const json = JSON.stringify(content);
    if (installed.get(key) === json) return;
    installed.set(key, json);
    applyArea(cache, { k: "ch", key, ver: ++version, i: 0, n: 1, p: fullPart(content) });
  };
  const install = (keys: readonly string[]): void => {
    for (const key of keys) send(key);
  };
  for (const id of rig.ids) {
    const p = rig.head.players[id];
    if (p) install(chunksAround(p.x, p.y, options.areaRadius ?? 3));
  }
  let ownJson = "";
  // Events replace a player's queue array, and only when it changes: a copy is kept until the
  // content differs, as the page's copy of the round does.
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
    // The chunks the round changed are sent again; the seat's own items when they changed.
    for (const key of Object.keys(rig.world.chunks)) send(key);
    const own = rig.state.players[rig.ids[0] as string];
    if (own) {
      const json = JSON.stringify(own.inv);
      if (json !== ownJson) {
        ownJson = json;
        applyArea(cache, { k: "inv", o: 1, who: rig.ids[0], s: structuredClone(own.inv) });
      }
    }
    const me = rig.head.players[rig.ids[0] as string];
    const events = pending.map((event) => ({ event }));
    pending = [];
    return {
      now: clock,
      latest: { tick: hostTick, at: 0, acks: [], snapshot: snapshot() },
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
          ...rig.head,
          players: Object.fromEntries(
            Object.entries(rig.head.players).map(([id, p]) => [
              id,
              { ...p, craft: copyOf(`${id}:craft`, p.craft) },
            ]),
          ),
        },
        batch: 0,
        acts: {},
      },
    } as unknown as Frame;
  };
  const current = { value: frameOf() };
  const actSpy = vi.fn(async (a: Action) =>
    options.respond ? options.respond(a) : (options.answer ?? { outcome: "accepted" as const }),
  );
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
  const propsOf = (): BoardProps => ({
    handle,
    view: {
      round: 1,
      seat: 0,
      game: current.value.game,
      result: null,
      overlay: options.overlay?.at ?? null,
      inputEnabled: options.input?.on ?? true,
      spectate: null,
      ...(options.joiners && { joiners: options.joiners }),
    },
    ...(options.joinActions && { joinActions: options.joinActions }),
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
    phase: options.phase ?? "playing",
    isOwner: options.isOwner ?? true,
    backToLobby: async () => {},
    leave: async () => {},
    serverNow: () => 0,
    areaCache: cache,
    areaVersion: version,
  });
  const show = () =>
    act(() =>
      root.render(
        <Shell>
          <Board {...propsOf()} />
        </Shell>,
      ),
    );
  show();
  const m: Mounted = {
    rig,
    act: actSpy,
    setControls,
    firstControls: undefined,
    cache,
    install,
    frame: current,
    emit(e) {
      pending.push(e);
    },
    refresh() {
      current.value = frameOf();
      show();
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
  lastMounted = m;
  m.pump();
  // The first controls carry the view; what the tests count starts after them.
  m.firstControls = setControls.mock.calls[0]?.[0] as Controls | undefined;
  setControls.mockClear();
  return m;
}

const $ = <T extends Element = HTMLElement>(sel: string): T => {
  const el = host.querySelector<T>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
};
const slot = (i: number) => $<HTMLButtonElement>(`[data-slot="${i}"]`);
const click = (el: Element) => act(() => (el as HTMLElement).click());
const must = <T,>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
};
/** An ore button as text: its name and how many tiles hold it. */
const oreRow = (el: Element): string =>
  `${el.querySelector(".mod-ore-name")?.textContent} ${el.querySelector(".mod-ore-n")?.textContent}`;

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

  it("a held tool gets the quiet ring, a held stack the full one, and a tool still moves by two taps (3B)", () => {
    const rig = createRig(1);
    rig.give(0, "axe", 1);
    rig.give(0, "wood", 3);
    const m = mount(1, { rig });
    click(slot(0));
    expect(slot(0).dataset.held).toBe("true");
    expect(slot(0).dataset.quiet).toBe("true");
    click(slot(1));
    expect(slot(0).dataset.held).toBeUndefined();
    expect(slot(0).dataset.quiet).toBeUndefined();
    expect(slot(1).dataset.held).toBe("true");
    expect(slot(1).dataset.quiet).toBeUndefined();
    // With the sheet open the tool is the source of a move: the dashed ring, never the quiet one.
    click($(".mod-invbtn"));
    click(slot(0));
    expect(slot(0).dataset.picked).toBe("true");
    expect(slot(0).dataset.quiet).toBeUndefined();
    click(slot(7));
    expect(m.act).toHaveBeenCalledWith({ type: "move", from: 0, to: 7 });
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

  describe("Escape and drag and drop", () => {
    const key = (code: string) =>
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true }));
      });
    const mouse = (
      target: Element,
      type: "pointerdown" | "pointermove" | "pointerup",
      x: number,
      y: number,
    ) =>
      act(() => {
        target.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 5,
            pointerType: "mouse",
            button: 0,
            clientX: x,
            clientY: y,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
    /** What the pointer is over: the browser's `elementFromPoint`, which jsdom has not. */
    const over = (el: Element | null) => {
      document.elementFromPoint = () => el;
    };
    afterEach(() => {
      delete (document as { elementFromPoint?: unknown }).elementFromPoint;
      vi.useRealTimers();
    });

    it("Escape closes the sheet first, then lets go of the held item, and never sends", () => {
      const rig = createRig(1);
      rig.give(0, "wood", 3);
      const m = mount(1, { rig });
      key("Escape");
      expect(m.act).not.toHaveBeenCalled();
      click(slot(0));
      expect(slot(0).getAttribute("aria-pressed")).toBe("true");
      key("KeyE");
      key("Escape");
      expect(host.querySelector(".mod-sheet")).toBeNull();
      expect(slot(0).getAttribute("aria-pressed")).toBe("true");
      key("Escape");
      expect(slot(0).getAttribute("aria-pressed")).toBe("false");
      expect(m.act).not.toHaveBeenCalled();
    });

    it("Escape leaves the held item while the chat is open", () => {
      const rig = createRig(1);
      rig.give(0, "wood", 3);
      mount(1, { rig });
      click(slot(0));
      const chat = document.createElement("div");
      chat.className = "chat sheet";
      document.body.append(chat);
      key("Escape");
      expect(slot(0).getAttribute("aria-pressed")).toBe("true");
      chat.remove();
      key("Escape");
      expect(slot(0).getAttribute("aria-pressed")).toBe("false");
    });

    it("a mouse drag from one slot to another sends one move; its click does not tap", () => {
      const rig = createRig(1);
      rig.give(0, "wood", 3);
      const m = mount(1, { rig });
      click($(".mod-invbtn"));
      const a = slot(0);
      const b = slot(7);
      mouse(a, "pointerdown", 40, 800);
      over(b);
      mouse(a, "pointermove", 60, 700);
      expect($(".mod-dragghost")).not.toBeNull();
      expect(b.hasAttribute("data-drop")).toBe(true);
      mouse(a, "pointerup", 200, 500);
      click(b);
      expect(m.act).toHaveBeenCalledTimes(1);
      expect(m.act).toHaveBeenCalledWith({ type: "move", from: 0, to: 7 });
      expect(host.querySelector(".mod-dragghost")).toBeNull();
      expect(b.hasAttribute("data-drop")).toBe(false);
      expect(slot(0).dataset.picked).toBeUndefined();
    });

    it("dropping outside the slots cancels", () => {
      const rig = createRig(1);
      rig.give(0, "wood", 3);
      const m = mount(1, { rig });
      const a = slot(0);
      mouse(a, "pointerdown", 40, 800);
      over(document.body);
      mouse(a, "pointermove", 300, 300);
      mouse(a, "pointerup", 300, 300);
      expect(m.act).not.toHaveBeenCalled();
      expect(host.querySelector(".mod-dragghost")).toBeNull();
    });

    it("a short tap is still a tap, a few pixels of mouse wobble is not a drag", () => {
      const rig = createRig(1);
      rig.give(0, "wood", 3);
      const m = mount(1, { rig });
      click($(".mod-invbtn"));
      const a = slot(0);
      mouse(a, "pointerdown", 40, 800);
      mouse(a, "pointermove", 42, 801);
      mouse(a, "pointerup", 42, 801);
      click(a);
      expect(host.querySelector(".mod-dragghost")).toBeNull();
      expect(a.dataset.picked).toBe("true");
      expect(m.act).not.toHaveBeenCalled();
    });

    it("on a phone a press and hold starts the drag, and a quick swipe does not", () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const rig = createRig(1);
      rig.give(0, "wood", 3);
      const m = mount(1, { rig });
      click($(".mod-invbtn"));
      const a = slot(0);
      const b = slot(9);
      // Moves before the hold is over: a scroll, no drag.
      pointer(a, "pointerdown", 4, 40, 500);
      pointer(a, "pointermove", 4, 40, 560);
      act(() => vi.advanceTimersByTime(HOLD_MS + 10));
      pointer(a, "pointerup", 4, 40, 560);
      expect(host.querySelector(".mod-dragghost")).toBeNull();
      expect(m.act).not.toHaveBeenCalled();
      // Held still: the drag starts, and the drop moves.
      pointer(a, "pointerdown", 4, 40, 500);
      act(() => vi.advanceTimersByTime(HOLD_MS + 10));
      expect($(".mod-dragghost")).not.toBeNull();
      over(b);
      pointer(a, "pointermove", 4, 120, 400);
      pointer(a, "pointerup", 4, 120, 400);
      expect(m.act).toHaveBeenCalledTimes(1);
      expect(m.act).toHaveBeenCalledWith({ type: "move", from: 0, to: 9 });
    });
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

  it("an empty queue is one short line, and queuing a craft keeps the pressed recipe where it was", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 4);
    const m = mount(1, { rig });
    openCraft();
    expect($(".mod-queue").dataset.empty).toBe("true");
    // jsdom has no layout: stand in for it. The list starts below the queue (44 px empty, 94 px
    // with a chip) and the recipe rows are 60 px apart inside it, scrolled by `scrollTop`.
    const list = $<HTMLElement>(".mod-recipes");
    let scrollTop = 0;
    Object.defineProperty(list, "scrollTop", {
      get: () => scrollTop,
      set: (v: number) => {
        scrollTop = v;
      },
    });
    const listTop = () => 100 + ($(".mod-queue").dataset.empty ? 44 : 94);
    list.getBoundingClientRect = () => ({ top: listTop() }) as DOMRect;
    const rows = [...host.querySelectorAll<HTMLElement>(".mod-recipe")];
    rows.forEach((row, i) => {
      row.getBoundingClientRect = () => ({ top: listTop() + i * 60 - scrollTop }) as DOMRect;
    });
    const plank = must(rows.find((r) => r.dataset.recipe === "plank"));
    const top = () => plank.getBoundingClientRect().top;

    // The plank row is 3 rows down; scroll so that it sits 70 px below the list's top.
    scrollTop = 3 * 60 - 70;
    expect(top()).toBe(144 + 70);
    pointer(plank, "pointerdown", 1, 100, top() + 20);
    pointer(plank, "pointerup", 1, 100, top() + 20);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    m.pump();
    expect($(".mod-queue").dataset.empty).toBeUndefined();
    expect(top()).toBe(144 + 70);

    // A row the full queue would now cover goes to the top of the list instead.
    rig.act(0, { type: "cancelCraft" });
    m.pump();
    expect($(".mod-queue").dataset.empty).toBe("true");
    scrollTop = 3 * 60 - 10;
    pointer(plank, "pointerdown", 1, 100, top() + 20);
    pointer(plank, "pointerup", 1, 100, top() + 20);
    expect(top()).toBe(144 + 10);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    m.pump();
    expect(top()).toBe(194);

    // No press on a recipe, no adjustment.
    rig.act(0, { type: "cancelCraft" });
    m.pump();
    scrollTop = 100;
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    m.pump();
    expect(scrollTop).toBe(100);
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

  it("a click on a recipe with Shift held sends n 10, also while a walk key is down", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 20);
    const m = mount(1, { rig });
    openCraft();
    expect($(".mod-shift-hint").textContent).toContain("Shift: 10");
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { code: "KeyW", shiftKey: true, bubbles: true }),
      );
      $('[data-recipe="plank"]').dispatchEvent(
        new MouseEvent("click", { bubbles: true, shiftKey: true }),
      );
    });
    expect(m.act.mock.calls).toEqual([[{ type: "craft", recipe: "plank", n: 10 }]]);
    // The run goes on.
    expect(m.setControls.mock.calls.at(-1)?.[0]?.x).toBeLessThan(0);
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
    expect(m.setControls.mock.calls.at(-1)?.[0]).toMatchObject({ x: 0, y: 0 });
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
    expect(m.setControls.mock.calls.at(-1)?.[0]).not.toMatchObject({ x: 0, y: 0 });
    pointer(canvas, "pointerdown", 2, 300, 500);
    expect(m.setControls.mock.calls.at(-1)?.[0]).toMatchObject({ x: 0, y: 0 });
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
    expect(m.setControls.mock.calls.at(-1)?.[0]).toMatchObject({ x: 0, y: 0 });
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

  it("a field taking the focus lets go of the held keys, whose release goes to the field", () => {
    const m = mount();
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", bubbles: true }));
    });
    const field = document.createElement("input");
    document.body.append(field);
    act(() => field.focus());
    expect(m.setControls.mock.calls.at(-1)?.[0]).toMatchObject({ x: 0, y: 0 });
    field.remove();
  });

  it("Enter is asked of the shell's chat", () => {
    expect(mineOrDie.chatEnterKey).toBe(true);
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
    expect($(".mod-tip-name").textContent).toBe("Iron ore ×12");
    expect(slot(0).getAttribute("aria-pressed")).toBe("true"); // still held
    act(() => vi.advanceTimersByTime(1000));
    click(slot(1));
    expect($(".mod-tip-name").textContent).toBe("Coal ×2");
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

  it("the label does not cover Turn or Place, nor a note, when it would sit over them", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1);
    standBeforeRun(rig, 1);
    rig.give(0, "belt", 3);
    const m = mount(1, { rig });
    // jsdom has no layout: the board is 667 x 320, the belt slot sits under the build bar, the label
    // is 90 x 36, and the bar and a note are where the stylesheet puts them.
    const boxes: Record<string, [number, number, number, number]> = {
      ".mod-buildbar": [200, 196, 460, 248],
      ".mod-note span": [225, 158, 442, 196],
    };
    const rectOf = ([l, t, r, b]: [number, number, number, number]) =>
      ({ left: l, top: t, right: r, bottom: b, width: r - l, height: b - t }) as DOMRect;
    const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element,
    ) {
      for (const [sel, box] of Object.entries(boxes)) if (this.matches(sel)) return rectOf(box);
      if (this.matches('[data-slot="0"]')) return rectOf([360, 256, 420, 300]);
      if (this.querySelector(":scope > .mod-tip")) return rectOf([0, 0, 667, 320]);
      return rectOf([0, 0, 0, 0]);
    });
    const w = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains("mod-tip") ? 90 : 0;
    });
    const h = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains("mod-tip") ? 36 : 0;
    });
    try {
      click(slot(0));
      m.pump();
      // Over its slot the label would be at 214..250, on top of Place (196..248): it rides above.
      expect($(".mod-confirm")).not.toBeNull();
      expect($(".mod-tip").style.top).toBe("154px");
      // A note that arrives while it is up: the label moves above that too.
      m.emit({ t: "note", p: rig.ids[0] as string, text: "You cannot build there." });
      m.pump();
      expect($(".mod-note").textContent).toBe("You cannot build there.");
      expect($(".mod-tip").style.top).toBe("116px");
    } finally {
      spy.mockRestore();
      w.mockRestore();
      h.mockRestore();
    }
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
    expect($(".mod-tip-name").textContent).toBe("Wood ×3");
    expect(slot(0).getAttribute("aria-pressed")).toBe("true"); // highlighted as the source
    click(slot(7));
    expect(m.act).toHaveBeenLastCalledWith({ type: "move", from: 0, to: 7 });
    expect(m.act).toHaveBeenCalledTimes(1);
    // A sheet slot has a label too; closing the sheet takes it away.
    click(slot(6));
    expect($(".mod-tip-name").textContent).toBe("Coal ×2");
    click($('button[aria-label="Close inventory"]'));
    expect(host.querySelector(".mod-tip")).toBeNull();
  });

  it("the label shows the unit price only, no stack total; no price for an unpriced item", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1);
    rig.give(0, "wood", 4);
    rig.give(0, "sapling", 2);
    rig.give(0, "belt", 1);
    mount(1, { rig });
    click(slot(0));
    expect($(".mod-tip-name").textContent).toBe("Wood ×4");
    expect($(".mod-tip-price").textContent).toBe("$100");
    expect(host.querySelector(".mod-tip-total")).toBeNull();
    expect($(".mod-tip").textContent).toBe("Wood ×4$100");
    click(slot(1));
    expect($(".mod-tip-name").textContent).toBe("Sapling ×2");
    expect(host.querySelector(".mod-tip-worth")).toBeNull();
    click(slot(2));
    expect($(".mod-tip-name").textContent).toBe("Belt ×1");
    expect(host.querySelector(".mod-tip-worth")).toBeNull();
  });

  it("the crafting list shows the price of one output item, and nothing for a belt or mine", () => {
    const rig = createRig(1);
    mount(1, { rig });
    openCraft();
    const worth = (id: string) =>
      host.querySelector(`.mod-recipe[data-recipe="${id}"] .mod-worth`)?.textContent ?? null;
    expect(worth("plank")).toBe("$200"); // makes 2 planks: the price of one, not the batch
    expect(worth("iron-plate")).toBe("$400");
    expect(worth("gear")).toBe("$500");
    expect(worth("belt")).toBeNull();
    expect(worth("mine")).toBeNull();
    // The menu no longer has the price list.
    click($(".mod-menubtn"));
    expect($(".mod-menu").querySelector(".mod-prices")).toBeNull();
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
  it("the module's seat colours are the characters' colours (function form)", () => {
    expect(mineOrDie.seatColours).toBe(chatSeatColours);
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

// --- 1B: the factory screen ----------------------------------------------------------------------

const key = (code: string, type: "keydown" | "keyup" = "keydown") =>
  act(() => {
    window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  });

/** A player standing where `len` belts in a row start two tiles ahead of them (facing +x). */
function standBeforeRun(rig: Rig, len: number): { x: number; y: number } {
  for (let y = 40; y < 90; y++) {
    for (let x = 40; x < 90; x++) {
      const me = { x: x + 0.5, y: y + 0.5 };
      let free = true;
      for (let i = 0; i < len && free; i++) {
        // Bare ground, so a tap there is never work on the ore under it.
        free =
          placeProblem(rig.state, "belt", x + 2 + i, y, me, []) === null &&
          tileAt(rig.state, x + 2 + i, y).ore === null;
      }
      if (!free) continue;
      rig.place(0, me.x, me.y);
      (rig.state.players[rig.ids[0] as string] as { face: number }).face = 0;
      return { x, y };
    }
  }
  throw new Error("no clear run of tiles");
}

/** A client point over the middle of a tile, the camera standing on the first player. */
const over = (rig: Rig, tile: { x: number; y: number }) => {
  const me = rig.state.players[rig.ids[0] as string] as { x: number; y: number };
  return screenOf({ x: me.x, y: me.y }, tile);
};

/** A drag of one finger on the canvas through the given points. */
const drag = (id: number, points: { x: number; y: number }[]) => {
  const canvas = $(".mod-canvas");
  const [first, ...rest] = points as [{ x: number; y: number }, ...{ x: number; y: number }[]];
  pointer(canvas, "pointerdown", id, first.x, first.y);
  for (const p of rest) pointer(canvas, "pointermove", id, p.x, p.y);
  const last = points.at(-1) as { x: number; y: number };
  pointer(canvas, "pointerup", id, last.x, last.y);
};

describe("Board: the HUD and the menu (1B)", () => {
  it("shows money, the quota with its bar, and the day with the time left", () => {
    const rig = createRig(1);
    rig.state.money = 124_000;
    rig.state.earned = 5_000;
    mount(1, { rig });
    const tiles = [...host.querySelectorAll<HTMLElement>(".mod-tile")];
    expect(tiles.map((t) => t.querySelector(".mod-tile-label")?.textContent)).toEqual([
      "Money",
      "Quota",
      "Day 1",
    ]);
    expect(tiles[0]?.querySelector(".mod-tile-value")?.textContent).toBe("$124,000");
    expect(tiles[1]?.querySelector(".mod-tile-value")?.textContent).toBe("5,000 / 10,000");
    expect(tiles[1]?.querySelector(".mod-quota")?.getAttribute("aria-valuenow")).toBe("50");
    expect(tiles[2]?.querySelector(".mod-tile-value")?.textContent).toBe("30:00");
    // The menu button is in the same row, all the way to the right.
    const row = $(".mod-hud");
    expect(row.lastElementChild).toBe($(".mod-menubtn"));
  });

  it("the menu has the seed and no price list or day length, and hides the chat while open", () => {
    const rig = createRig(1, { seed: 424242 });
    mount(1, { rig });
    click($(".mod-menubtn"));
    const menu = $(".mod-menu");
    expect(menu.querySelector(".mod-prices")).toBeNull();
    expect(menu.querySelectorAll(".mod-choice")).toHaveLength(0);
    expect(menu.textContent).toContain("424242");
    expect(chatHidden()).toBe(true);
    key("Escape");
    expect(host.querySelector(".mod-menu")).toBeNull();
    expect(chatHidden()).toBe(false);
  });

  const menuButton = (label: string): HTMLButtonElement | undefined =>
    [...host.querySelectorAll<HTMLButtonElement>(".mod-menu .mod-menu-btn")].find((b) =>
      b.textContent?.startsWith(label),
    );

  it("the owner opens World settings from the menu; a guest has no such entry", () => {
    mount(1);
    click($(".mod-menubtn"));
    expect(menuButton("World settings")).toBeDefined();
    click(menuButton("World settings") as HTMLButtonElement);
    expect(host.querySelector(".mod-menu")).toBeNull(); // the menu makes way for the dialog
    const dialog = $<HTMLDialogElement>("dialog.mod-dialog");
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain("World settings");
    expect(dialog.querySelectorAll('[aria-label="Day length"] .mod-choice')).toHaveLength(5);
    expect(dialog.textContent).toContain("Applies from next day");
    // 2A (d130): the owner's wait (1, 2, 5, 10 minutes); no approval switch (d228).
    const waits = [...dialog.querySelectorAll('[aria-label="Owner wait"] .mod-choice')];
    expect(waits.map((b) => b.textContent)).toEqual(["1 min", "2 min", "5 min", "10 min"]);
    expect(waits.map((b) => b.getAttribute("aria-pressed"))).toEqual([
      "false",
      "true",
      "false",
      "false",
    ]);
    expect(dialog.textContent).not.toContain("approves joiners");
  });

  it("the owner's menu has Save and leave, wired to the shell's world api; without the api there is none", () => {
    const saveAndLeave = vi.fn(async () => {});
    shell.world = { saveAndLeave };
    try {
      mount(1);
      click($(".mod-menubtn"));
      click(menuButton("Save and leave") as HTMLButtonElement);
      expect(saveAndLeave).toHaveBeenCalledTimes(1);
      expect(host.querySelector(".mod-menu")).toBeNull();
    } finally {
      shell.world = null;
    }
    // A guest has no world api and no entry.
    mount(2, { isOwner: false });
    click($(".mod-menubtn"));
    expect(menuButton("Save and leave")).toBeUndefined();
  });

  describe("the owner's menu: Waiting to join (2A, d227)", () => {
    const waiting = [
      { id: "late1", name: "Dana", why: null },
      { id: "late2", name: "Eli", why: "This run is over." },
    ];
    // The shell's `approve` is not needed: Refuse is always there (d228).
    const actions = () => ({ approve: false, letIn: vi.fn(), refuse: vi.fn() });
    const section = () => host.querySelector(".mod-menu .mod-menu-joins");
    const labelled = (label: string): HTMLButtonElement[] =>
      [...$(".mod-menu-joins").querySelectorAll<HTMLButtonElement>("button")].filter(
        (b) => b.textContent === label,
      );

    it("shows the rows while anyone waits; Let in and Refuse reach the shell", () => {
      const joinActions = actions();
      mount(1, { joiners: waiting, joinActions });
      click($(".mod-menubtn"));
      expect($(".mod-menu-joins").textContent).toContain("Waiting to join");
      expect($(".mod-menu-joins").textContent).toContain("Dana");
      expect($(".mod-menu-joins").textContent).toContain("This run is over.");
      expect(labelled("Let in")).toHaveLength(2);
      expect(labelled("Refuse")).toHaveLength(2); // by default, whatever the shell says
      click(labelled("Let in")[1] as HTMLButtonElement);
      expect(joinActions.letIn).toHaveBeenCalledWith("late2");
      click(labelled("Refuse")[0] as HTMLButtonElement);
      expect(joinActions.refuse).toHaveBeenCalledWith("late1");
      // The section wears the game's dark tokens (the shell's --slip-* custom properties).
      const themed = $(".mod-menu-joins .join-section");
      expect(themed.style.getPropertyValue("--slip-panel")).toBe("#1f2126");
    });

    it("no section when nobody waits or for a guest", () => {
      mount(1, { joiners: [], joinActions: actions() });
      click($(".mod-menubtn"));
      expect(section()).toBeNull();
      key("Escape");
      act(() => root.render(null));

      mount(1, { joiners: waiting, joinActions: actions(), isOwner: false });
      click($(".mod-menubtn"));
      expect(section()).toBeNull();
    });
  });

  describe("characters on the board (2B, d123, d140)", () => {
    const rook = (): State["characters"][string] => ({
      id: "c9",
      name: "Rook",
      inv: Array.from({ length: 20 }, () => null),
      x: 30,
      y: 30,
      lastDevice: "dev-a",
    });
    const button = (root: ParentNode, label: string): HTMLButtonElement | undefined =>
      [...root.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
        b.textContent?.startsWith(label),
      );

    it("a world that waits for Go on: the owner sees who is in and taps Go on", () => {
      const rig = createRig(2);
      rig.state.waiting = true;
      const m = mount(2, { rig });
      expect($(".mod-goon").textContent).toContain("Ready to go on?");
      expect($(".mod-goon").textContent).toContain("Ann");
      expect($(".mod-goon").textContent).toContain("Bo");
      click(must(button(host, "Go on")));
      expect(m.act).toHaveBeenCalledWith({ type: "goOn" });
    });

    it("a guest sees the waiting line only, and no slip once the world goes on", () => {
      const rig = createRig(2);
      rig.state.waiting = true;
      mount(2, { rig, isOwner: false });
      expect($(".mod-goon").textContent).toContain("Waiting for the owner");
      expect(button(host, "Go on")).toBeUndefined();
      act(() => root.render(null));
      mount(2);
      expect(host.querySelector(".mod-goon")).toBeNull();
    });

    it("the let-in prompt sends the pick first, then lets the joiner in", async () => {
      const rig = createRig(1);
      rig.state.characters.c9 = rook();
      const joinActions = { approve: false, letIn: vi.fn(() => true), refuse: vi.fn(() => true) };
      const m = mount(1, {
        rig,
        joiners: [{ id: "late", name: "Dana", why: null, device: "dev-a" }],
        joinActions,
      });
      const bar = must(document.querySelector<HTMLElement>(".mod-joinbar"));
      expect(bar.textContent).toContain("Dana joined. Last time this device played Rook.");
      await act(async () => must(button(bar, "Play as Rook")).click());
      expect(m.act).toHaveBeenCalledWith({
        type: "pick",
        player: "late",
        character: "c9",
        device: "dev-a",
      });
      expect(joinActions.letIn).toHaveBeenCalledWith("late");
    });

    it("a refused pick keeps the joiner waiting and shows why", async () => {
      const rig = createRig(1);
      rig.state.characters.c9 = rook();
      const joinActions = { approve: false, letIn: vi.fn(() => true), refuse: vi.fn(() => true) };
      mount(1, {
        rig,
        respond: async () => ({ outcome: "refused", message: M.charTaken }),
        joiners: [{ id: "late", name: "Dana", why: null, device: "dev-a" }],
        joinActions,
      });
      const bar = must(document.querySelector<HTMLElement>(".mod-joinbar"));
      await act(async () => must(button(bar, "New character")).click());
      expect(joinActions.letIn).not.toHaveBeenCalled();
      expect(bar.textContent).toContain(M.charTaken);
    });

    it("with no free character the banner is the plain Let in and Refuse", () => {
      const joinActions = { approve: false, letIn: vi.fn(() => true), refuse: vi.fn(() => true) };
      const m = mount(1, {
        joiners: [{ id: "late", name: "Dana", why: null }],
        joinActions,
      });
      const bar = must(document.querySelector<HTMLElement>(".mod-joinbar"));
      expect([...bar.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
        "Let in",
        "Refuse",
      ]);
      click(must(button(bar, "Let in")));
      expect(joinActions.letIn).toHaveBeenCalledWith("late");
      expect(m.act).not.toHaveBeenCalled();
    });

    it("no banner for a guest; the open menu carries the prompt instead", () => {
      const joiners = [{ id: "late", name: "Dana", why: null }];
      const joinActions = { approve: false, letIn: vi.fn(() => true), refuse: vi.fn(() => true) };
      mount(1, { joiners, joinActions, isOwner: false });
      expect(document.querySelector(".mod-joinbar")).toBeNull();
      act(() => root.render(null));
      mount(1, { joiners, joinActions });
      expect(document.querySelector(".mod-joinbar")).not.toBeNull();
      click($(".mod-menubtn"));
      expect(document.querySelector(".mod-joinbar")).toBeNull();
      expect($(".mod-menu-joins").textContent).toContain("Dana joined.");
    });

    it("the players sheet reassigns a seat's character", async () => {
      const rig = createRig(2);
      rig.state.characters.c9 = rook();
      const m = mount(2, { rig });
      click($(".mod-menubtn"));
      click(must(menuButton("Players")));
      const dialog = $(".mod-dialog");
      expect(dialog.textContent).toContain("Unassigned characters");
      // A page holds no one else's items: no count is shown, never a false "no items".
      expect(dialog.textContent).not.toMatch(/\bitems?\b/i);
      const seat = must(dialog.querySelector<HTMLElement>('[data-seat="p1"]'));
      click(must(button(seat, "Change")));
      expect(seat.textContent).not.toMatch(/\bitems?\b/i);
      await act(async () => must(button(seat, "Rook")).click());
      expect(m.act).toHaveBeenCalledWith({ type: "assign", player: "p1", character: "c9" });
    });

    it("a guest's menu has no Players entry", () => {
      mount(2, { isOwner: false });
      click($(".mod-menubtn"));
      expect(menuButton("Players")).toBeUndefined();
    });
  });

  it("World settings: the owner's wait is sent, only when changed", () => {
    const m = mount(1);
    click($(".mod-menubtn"));
    click(menuButton("World settings") as HTMLButtonElement);
    const waitChip = (text: string) =>
      [
        ...$("dialog").querySelectorAll<HTMLButtonElement>('[aria-label="Owner wait"] .mod-choice'),
      ].find((b) => b.textContent === text) as HTMLButtonElement;
    const save = () =>
      [...$("dialog").querySelectorAll<HTMLButtonElement>("button")].find(
        (b) => b.textContent === "Save",
      ) as HTMLButtonElement;
    click(waitChip("5 min"));
    expect(m.act).not.toHaveBeenCalled(); // a draft
    click(save());
    // The day length did not change: no `setDayLength`.
    expect(m.act).toHaveBeenCalledTimes(1);
    expect(m.act).toHaveBeenCalledWith({ type: "setJoinSettings", ownerWait: 5 });
  });

  it("a release build has no Cheats row; a test build adds it last, and it closes the menu and opens the panel", () => {
    mount(1);
    click($(".mod-menubtn"));
    expect($(".mod-menu").textContent).not.toContain("Cheats");
    key("Escape");
    const open = vi.fn();
    shell.tools = {
      label: "Cheats",
      open,
      flag: () => false,
      tile: null,
      tapTile: () => false,
      cancelTile: () => {},
    };
    try {
      mount(1);
      click($(".mod-menubtn"));
      const rows = [...$(".mod-menu-scroll").children];
      const last = rows[rows.length - 1] as HTMLElement;
      expect(last.textContent).toBe("Cheats");
      click(last);
      expect(open).toHaveBeenCalledTimes(1);
      expect(host.querySelector(".mod-menu")).toBeNull();
    } finally {
      shell.tools = null;
    }
  });

  it("a tile tool takes the next world tap instead of the normal action", () => {
    const rig = createRig(1);
    const ore = rig.find((t) => t.ore !== null) as { x: number; y: number };
    rig.place(0, ore.x + 0.5, ore.y + 1.3);
    const tapTile = vi.fn(() => true);
    shell.tools = {
      label: "Cheats",
      open: () => {},
      flag: () => false,
      tile: { id: "teleport" },
      tapTile,
      cancelTile: () => {},
    };
    try {
      const m = mount(1, { rig });
      const at = screenOf({ x: ore.x + 0.5, y: ore.y + 1.3 }, ore);
      const canvas = $(".mod-canvas");
      pointer(canvas, "pointerdown", 1, at.x, at.y);
      pointer(canvas, "pointerup", 1, at.x + 2, at.y + 1);
      expect(tapTile).toHaveBeenCalledTimes(1);
      expect(m.act).not.toHaveBeenCalled();
    } finally {
      shell.tools = null;
    }
  });

  it("a guest does not see World settings in the menu", () => {
    mount(1, { isOwner: false });
    click($(".mod-menubtn"));
    expect(menuButton("World settings")).toBeUndefined();
    expect(host.querySelector("dialog")).toBeNull();
  });

  it("World settings: changes are a draft until Save", () => {
    const m = mount(1);
    click($(".mod-menubtn"));
    click(menuButton("World settings") as HTMLButtonElement);
    const pick = (text: string) =>
      click(
        [...$("dialog").querySelectorAll<HTMLButtonElement>(".mod-choice")].find(
          (b) => b.textContent === text,
        ) as HTMLButtonElement,
      );
    const save = () =>
      [...$("dialog").querySelectorAll<HTMLButtonElement>("button")].find(
        (b) => b.textContent === "Save",
      ) as HTMLButtonElement;
    expect(save().disabled).toBe(true); // nothing changed yet
    pick("45 min");
    expect(m.act).not.toHaveBeenCalled(); // a draft
    expect(save().disabled).toBe(false);
    click(save());
    expect(m.act).toHaveBeenCalledWith({ type: "setDayLength", minutes: 45 });
    expect(host.querySelector("dialog")).toBeNull();
  });

  it("World settings: Cancel, the close button and Escape throw the draft away", () => {
    const m = mount(1);
    const open = () => {
      click($(".mod-menubtn"));
      click(menuButton("World settings") as HTMLButtonElement);
      click(
        [...$("dialog").querySelectorAll<HTMLButtonElement>(".mod-choice")].find(
          (b) => b.textContent === "10 min",
        ) as HTMLButtonElement,
      );
    };
    const buttonOf = (text: string) =>
      [...$("dialog").querySelectorAll<HTMLButtonElement>("button")].find(
        (b) => b.textContent === text,
      ) as HTMLButtonElement;
    open();
    click(buttonOf("Cancel"));
    expect(host.querySelector("dialog")).toBeNull();
    open();
    click($('dialog button[aria-label="Close"]'));
    expect(host.querySelector("dialog")).toBeNull();
    open();
    act(() => {
      $("dialog").dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", bubbles: true }));
    });
    expect(host.querySelector("dialog")).toBeNull();
    expect(m.act).not.toHaveBeenCalled();
    // Opened again, the draft starts from the saved length, not from what was thrown away.
    click($(".mod-menubtn"));
    click(menuButton("World settings") as HTMLButtonElement);
    expect($("dialog").querySelector(".mod-choice[aria-pressed='true']")?.textContent).toBe(
      "30 min",
    );
  });

  it("the end-day vote: disabled before the quota, then 'End day early (n/N)' toggles your vote", () => {
    const rig = createRig(2);
    const m = mount(2, { rig });
    click($(".mod-menubtn"));
    const before = menuButton("End day early") as HTMLButtonElement;
    expect(before.disabled).toBe(true);
    expect(before.textContent).toContain("Meet the quota first");
    key("Escape");
    // The quota is met and one vote is in.
    rig.state.earned = rig.state.quota;
    rig.state.votes = [rig.ids[1] as string];
    m.pump();
    click($(".mod-menubtn"));
    const open = menuButton("End day early") as HTMLButtonElement;
    expect(open.disabled).toBe(false);
    expect(open.textContent).toContain("End day early (1/2)");
    expect(open.getAttribute("aria-pressed")).toBe("false");
    click(open);
    expect(m.act).toHaveBeenLastCalledWith({ type: "voteEndDay", on: true });
    // Your own vote shows as pressed, and a tap takes it back.
    rig.state.votes = [rig.ids[0] as string, rig.ids[1] as string].sort();
    m.pump();
    const voted = menuButton("End day early") as HTMLButtonElement;
    expect(voted.textContent).toContain("End day early (2/2)");
    expect(voted.getAttribute("aria-pressed")).toBe("true");
    click(voted);
    expect(m.act).toHaveBeenLastCalledWith({ type: "voteEndDay", on: false });
  });

  it("the end-day vote counts the players present, not every seat", () => {
    const rig = createRig(3);
    const m = mount(3, { rig });
    rig.state.earned = rig.state.quota;
    rig.state.votes = [rig.ids[0] as string, rig.ids[1] as string].sort();
    rig.state.voters = 2; // the third player left
    m.pump();
    click($(".mod-menubtn"));
    const open = menuButton("End day early") as HTMLButtonElement;
    expect(open.textContent).toContain("End day early (2/2)");
    expect(open.textContent).not.toContain("/3");
  });

  it("the price slip comes at a day's start, goes on a tap, and by itself after 5 s", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    mount();
    expect($(".mod-slip").textContent).toContain("Iron plate");
    click($(".mod-slip"));
    expect(host.querySelector(".mod-slip")).toBeNull();
  });

  it("the price slip goes by itself", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    mount();
    expect(host.querySelector(".mod-slip")).not.toBeNull();
    act(() => vi.advanceTimersByTime(4900));
    expect(host.querySelector(".mod-slip")).not.toBeNull();
    act(() => vi.advanceTimersByTime(200));
    expect(host.querySelector(".mod-slip")).toBeNull();
  });

  const slipPointer = (type: "pointerdown" | "pointerup" | "pointercancel") =>
    act(() => {
      $(".mod-slip").dispatchEvent(
        new PointerEvent(type, { pointerId: 7, pointerType: "touch", bubbles: true }),
      );
    });
  const slipShown = () => host.querySelector(".mod-slip") !== null;

  it("the price slip waits while it is touched, then has its full 5 s again (finding 6)", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    mount();
    act(() => vi.advanceTimersByTime(3000));
    slipPointer("pointerdown");
    act(() => vi.advanceTimersByTime(20_000));
    expect(slipShown()).toBe(true);
    slipPointer("pointerup");
    act(() => vi.advanceTimersByTime(4900));
    expect(slipShown()).toBe(true);
    act(() => vi.advanceTimersByTime(200));
    expect(slipShown()).toBe(false);
  });

  it("the price slip waits while it scrolls, and a cancelled touch does not hold it for good", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    mount();
    act(() => vi.advanceTimersByTime(3000));
    // A finger starts a scroll: the browser cancels the pointer and the scroll events follow.
    slipPointer("pointerdown");
    slipPointer("pointercancel");
    for (let i = 0; i < 20; i++) {
      act(() => {
        $(".mod-slip").dispatchEvent(new Event("scroll"));
        vi.advanceTimersByTime(100);
      });
    }
    // 2 s of scrolling: it is past the original 5 s mark (3 s + 2 s) and still there.
    expect(slipShown()).toBe(true);
    // The last scroll event settles after 250 ms; then the full time starts again.
    act(() => vi.advanceTimersByTime(250));
    act(() => vi.advanceTimersByTime(4900));
    expect(slipShown()).toBe(true);
    act(() => vi.advanceTimersByTime(200));
    expect(slipShown()).toBe(false);
  });

  it("a reload in the middle of a day shows no price slip", () => {
    const rig = createRig(1);
    rig.state.dayTick = 600 * 30;
    mount(1, { rig });
    expect(host.querySelector(".mod-slip")).toBeNull();
  });

  it("a note for you is shown to you only", () => {
    const rig = createRig(2);
    const m = mount(2, { rig });
    m.emit({ t: "note", p: rig.ids[1] as string, text: "Your inventory is full." });
    m.pump();
    expect($('[role="status"]').textContent).toBe("");
    m.emit({ t: "note", p: rig.ids[0] as string, text: "Your inventory is full." });
    m.pump();
    expect($('[role="status"]').textContent).toBe("Your inventory is full.");
  });
});

describe("Board: building with the ghost (1B, d138, d164)", () => {
  it("a held belt shows turn and confirm; confirm places it two tiles in front", () => {
    const rig = createRig(1);
    const at = standBeforeRun(rig, 1);
    rig.give(0, "belt", 3);
    const m = mount(1, { rig });
    expect(host.querySelector(".mod-buildbar")).toBeNull();
    click(slot(0));
    m.pump();
    expect($(".mod-confirm").textContent).toBe("Place belt");
    click($(".mod-confirm"));
    expect(m.act).toHaveBeenCalledWith({
      type: "place",
      slot: 0,
      item: "belt",
      x: at.x + 2,
      y: at.y,
      rot: 0,
    });
    // Letting go of it takes the buttons away again.
    click(slot(0));
    m.pump();
    expect(host.querySelector(".mod-buildbar")).toBeNull();
  });

  it("the turn button (and R) turns a single ghost", () => {
    const rig = createRig(1);
    const at = standBeforeRun(rig, 1);
    rig.give(0, "belt", 3);
    const m = mount(1, { rig });
    click(slot(0));
    m.pump();
    click($(".mod-turn"));
    m.pump();
    key("KeyR");
    m.pump();
    click($(".mod-confirm"));
    expect(m.act).toHaveBeenCalledWith({
      type: "place",
      slot: 0,
      item: "belt",
      x: at.x + 2,
      y: at.y,
      rot: 2,
    });
  });

  it("is red where the rules would refuse: confirm is off over the pit", () => {
    const rig = createRig(1);
    const c = pitCentre(rig.state.settings.side);
    rig.place(0, c - 2 + 0.5, c + 0.5);
    (rig.state.players[rig.ids[0] as string] as { face: number }).face = 0;
    rig.give(0, "belt", 3);
    const m = mount(1, { rig });
    click(slot(0));
    m.pump();
    expect($(".mod-confirm").getAttribute("aria-disabled")).toBe("true");
    click($(".mod-confirm"));
    expect(m.act).not.toHaveBeenCalled();
    expect($('[role="status"]').textContent).toBe("You cannot build there.");
    // Walking away from the pit makes it green again.
    standBeforeRun(rig, 1);
    m.pump();
    expect($(".mod-confirm").getAttribute("aria-disabled")).toBe("false");
  });

  it("a mine needs ore under it: bare ground is red", () => {
    const rig = createRig(1);
    // A player facing +x with a bare 2 x 2 two tiles ahead: the mine's ghost stands on it.
    outer: for (let y = 40; y < 90; y++) {
      for (let x = 40; x < 90; x++) {
        const me = { x: x + 0.5, y: y + 0.5 };
        if (placeProblem(rig.state, "mine", x + 2, y, me, []) !== M.needsOre) continue;
        rig.place(0, me.x, me.y);
        (rig.state.players[rig.ids[0] as string] as { face: number }).face = 0;
        break outer;
      }
    }
    rig.give(0, "mine", 1);
    const m = mount(1, { rig });
    click(slot(0));
    m.pump();
    expect($(".mod-confirm").textContent).toBe("Place mine");
    expect($(".mod-confirm").getAttribute("aria-disabled")).toBe("true");
    click($(".mod-confirm"));
    expect(m.act).not.toHaveBeenCalled();
    expect($('[role="status"]').textContent).toBe("A mine must cover some ore.");
  });

  it("a drag stretches the ghost into a line, cut at the belts carried; confirm names the slots", () => {
    const rig = createRig(1);
    const at = standBeforeRun(rig, 4);
    const me = rig.state.players[rig.ids[0] as string] as { inv: unknown[] };
    me.inv[1] = { item: "belt", n: 2 };
    me.inv[3] = { item: "belt", n: 2 };
    const m = mount(1, { rig });
    click(slot(3));
    m.pump();
    const first = over(rig, { x: at.x + 2, y: at.y });
    // A finger that starts on the ghost and goes 3 tiles along +x: a line of 4 belts.
    drag(1, [first, over(rig, { x: at.x + 3, y: at.y }), over(rig, { x: at.x + 5, y: at.y })]);
    m.pump();
    expect($(".mod-confirm").textContent).toBe("Place 4 belts");
    // The turn button does nothing to a line.
    expect($<HTMLButtonElement>(".mod-turn").disabled).toBe(true);
    // A longer drag stops at the 4 belts carried in all slots.
    drag(2, [first, over(rig, { x: at.x + 5, y: at.y }), over(rig, { x: at.x + 5, y: at.y })]);
    m.pump();
    expect($(".mod-confirm").textContent).toBe("Place 4 belts");
    expect(m.setControls).not.toHaveBeenCalled();
  });

  it("sends each place after the verdict of the one before; a refusal stops the rest", async () => {
    const rig = createRig(1);
    const at = standBeforeRun(rig, 4);
    const me = rig.state.players[rig.ids[0] as string] as { inv: unknown[] };
    me.inv[1] = { item: "belt", n: 2 };
    me.inv[3] = { item: "belt", n: 2 };
    const open: {
      a: Action;
      settle(v: { outcome: "accepted" | "refused"; message?: string }): void;
    }[] = [];
    const m = mount(1, {
      rig,
      respond: (a) => new Promise((settle) => open.push({ a, settle })),
    });
    click(slot(3));
    m.pump();
    const first = over(rig, { x: at.x + 2, y: at.y });
    drag(1, [first, over(rig, { x: at.x + 5, y: at.y })]);
    m.pump();
    await act(async () => {
      $(".mod-confirm").click();
    });
    // One place is out; the other three wait as pending ghosts.
    expect(open.map((o) => o.a)).toEqual([
      { type: "place", slot: 3, item: "belt", x: at.x + 2, y: at.y, rot: 0 },
    ]);
    expect($(".mod-buildbar").getAttribute("data-pending")).toBe("4");
    await act(async () => open[0]?.settle({ outcome: "accepted" }));
    expect(open).toHaveLength(2);
    expect(open[1]?.a).toEqual({
      type: "place",
      slot: 3,
      item: "belt",
      x: at.x + 3,
      y: at.y,
      rot: 0,
    });
    expect($(".mod-buildbar").getAttribute("data-pending")).toBe("3");
    // The second is refused: nothing more is sent, the pending ghosts go, the reason shows.
    await act(async () =>
      open[1]?.settle({ outcome: "refused", message: "You cannot build there." }),
    );
    expect(open).toHaveLength(2);
    expect($(".mod-buildbar").getAttribute("data-pending")).toBe("0");
    expect($('[role="status"]').textContent).toBe("You cannot build there.");
  });

  it("a full line is sent in line order from the planned slots: 3, 3, 1, 1", async () => {
    const rig = createRig(1);
    const at = standBeforeRun(rig, 4);
    const me = rig.state.players[rig.ids[0] as string] as { inv: unknown[] };
    me.inv[1] = { item: "belt", n: 2 };
    me.inv[3] = { item: "belt", n: 2 };
    const m = mount(1, { rig });
    click(slot(3));
    m.pump();
    drag(1, [over(rig, { x: at.x + 2, y: at.y }), over(rig, { x: at.x + 5, y: at.y })]);
    m.pump();
    await act(async () => {
      $(".mod-confirm").click();
    });
    await act(async () => {});
    expect(m.act.mock.calls.map(([a]) => a)).toEqual([
      { type: "place", slot: 3, item: "belt", x: at.x + 2, y: at.y, rot: 0 },
      { type: "place", slot: 3, item: "belt", x: at.x + 3, y: at.y, rot: 0 },
      { type: "place", slot: 1, item: "belt", x: at.x + 4, y: at.y, rot: 0 },
      { type: "place", slot: 1, item: "belt", x: at.x + 5, y: at.y, rot: 0 },
    ]);
  });

  it("a line across belts is drawn from the belts carried for the empty tiles only, and says so (d219)", async () => {
    const rig = createRig(1);
    const at = standBeforeRun(rig, 4);
    // Two belts already stand on the 2nd and 3rd tile, pointing the other way.
    rig.put("belt", at.x + 3, at.y, 1);
    rig.put("belt", at.x + 4, at.y, 1);
    rig.give(0, "belt", 2);
    const m = mount(1, { rig });
    click(slot(0));
    m.pump();
    drag(1, [over(rig, { x: at.x + 2, y: at.y }), over(rig, { x: at.x + 5, y: at.y })]);
    m.pump();
    expect($(".mod-confirm").textContent).toBe("Place 2 belts, turn 2");
    expect($(".mod-confirm").getAttribute("aria-disabled")).toBe("false");
    await act(async () => {
      $(".mod-confirm").click();
    });
    await act(async () => {});
    const sent = m.act.mock.calls.map(([a]) => a as { x: number; slot: number });
    expect(sent.map((a) => a.x)).toEqual([at.x + 2, at.x + 3, at.x + 4, at.x + 5]);
    // Four places, rot 0 each; the belts in hand are asked for by the two empty tiles only.
    expect(sent.filter((a) => a.x === at.x + 2 || a.x === at.x + 5).map((a) => a.slot)).toEqual([
      0, 0,
    ]);
  });

  it("a single belt ghost over a belt is green and the button says Turn belt", () => {
    const rig = createRig(1);
    const at = standBeforeRun(rig, 1);
    rig.put("belt", at.x + 2, at.y, 1);
    rig.give(0, "belt", 1);
    const m = mount(1, { rig });
    click(slot(0));
    m.pump();
    expect($(".mod-confirm").textContent).toBe("Turn belt");
    expect($(".mod-confirm").getAttribute("aria-disabled")).toBe("false");
    click($(".mod-confirm"));
    expect(m.act).toHaveBeenCalledWith({
      type: "place",
      slot: 0,
      item: "belt",
      x: at.x + 2,
      y: at.y,
      rot: 0,
    });
  });

  it("a mouse: the ghost follows the pointer, R turns it, a click places it", () => {
    const rig = createRig(1);
    const at = standBeforeRun(rig, 4);
    rig.give(0, "belt", 5);
    const m = mount(1, { rig });
    click(slot(0));
    m.pump();
    const canvas = $(".mod-canvas");
    const mouse = (type: string, p: { x: number; y: number }, buttons = 0) =>
      act(() => {
        canvas.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 5,
            pointerType: "mouse",
            button: 0,
            buttons,
            clientX: p.x,
            clientY: p.y,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
    const spot = over(rig, { x: at.x + 4, y: at.y });
    mouse("pointermove", spot);
    key("KeyR");
    m.pump();
    mouse("pointerdown", spot, 1);
    mouse("pointerup", spot);
    expect(m.act).toHaveBeenCalledWith({
      type: "place",
      slot: 0,
      item: "belt",
      x: at.x + 4,
      y: at.y,
      rot: 1,
    });
  });

  it("a chest is held like a belt: Place chest, nothing to turn, no ore in the place", async () => {
    const rig = createRig(1);
    const at = standBeforeRun(rig, 4);
    rig.give(0, "chest", 2);
    const m = mount(1, { rig });
    click(slot(0));
    m.pump();
    expect($(".mod-confirm").textContent).toBe("Place chest");
    expect($<HTMLButtonElement>(".mod-turn").disabled).toBe(true);
    expect(host.querySelector(".mod-ores")).toBeNull();
    await act(async () => {
      $(".mod-confirm").click();
    });
    expect(m.act).toHaveBeenCalledWith({
      type: "place",
      slot: 0,
      item: "chest",
      x: at.x + 2,
      y: at.y,
      rot: 0,
    });
  });

  it("a mine over several ores: the ghost shows the default, a row picks another, the place names it", async () => {
    const rig = createRig(1, { seed: 1 });
    // Seed 1, tile (50, 46): three iron ore tiles and one coal tile under the 2 x 2.
    rig.place(0, 50.5, 50.5);
    rig.give(0, "mine", 1);
    const m = mount(1, { rig });
    click(slot(0));
    m.pump();
    const canvas = $(".mod-canvas");
    const spot = over(rig, { x: 50, y: 46 });
    pointer(canvas, "pointerdown", 4, spot.x, spot.y);
    pointer(canvas, "pointerup", 4, spot.x, spot.y);
    m.pump();
    const rows = () => [...host.querySelectorAll<HTMLElement>(".mod-ore")];
    expect(rows().map(oreRow)).toEqual(["Iron ore 3", "Coal 1"]);
    expect(rows().map((r) => r.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
    click(rows()[1] as HTMLElement);
    m.pump();
    expect(rows().map((r) => r.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    await act(async () => {
      $(".mod-confirm").click();
    });
    expect(m.act).toHaveBeenCalledWith({
      type: "place",
      slot: 0,
      item: "mine",
      x: 50,
      y: 46,
      rot: 0,
      ore: "coal",
    });
  });

  it("a mine over one kind of ore has no picker but still names its ore", async () => {
    const rig = createRig(1);
    const spot = must(rig.mineSpot("iron-ore", 4));
    rig.place(0, spot.x + 0.5, spot.y + 4.5);
    rig.give(0, "mine", 1);
    const m = mount(1, { rig });
    click(slot(0));
    m.pump();
    const canvas = $(".mod-canvas");
    const at = over(rig, spot);
    pointer(canvas, "pointerdown", 4, at.x, at.y);
    pointer(canvas, "pointerup", 4, at.x, at.y);
    m.pump();
    expect(host.querySelector(".mod-ores")).toBeNull();
    await act(async () => {
      $(".mod-confirm").click();
    });
    expect(m.act).toHaveBeenCalledWith(expect.objectContaining({ type: "place", ore: "iron-ore" }));
  });
});

describe("Board: selling and removing (1B)", () => {
  it("a tap on the pit with a stack held sells the stack", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 5);
    const c = pitCentre(rig.state.settings.side);
    const m = mount(1, { rig });
    const canvas = $(".mod-canvas");
    const at = over(rig, { x: c, y: c });
    // Nothing held: the tap does nothing.
    pointer(canvas, "pointerdown", 1, at.x, at.y);
    pointer(canvas, "pointerup", 1, at.x, at.y);
    expect(m.act).not.toHaveBeenCalled();
    click(slot(0));
    pointer(canvas, "pointerdown", 2, at.x, at.y);
    pointer(canvas, "pointerup", 2, at.x, at.y);
    expect(m.act).toHaveBeenCalledWith({ type: "sell", slot: 0 });
  });

  const belt = (rig: Rig) => {
    const at = standBeforeRun(rig, 1);
    const tile = { x: at.x + 2, y: at.y };
    rig.put("belt", tile.x, tile.y, 0);
    return tile;
  };
  const holdOn = (rig: Rig, tile: { x: number; y: number }) => {
    const canvas = $(".mod-canvas");
    const at = over(rig, tile);
    pointer(canvas, "pointerdown", 7, at.x, at.y);
    act(() => vi.advanceTimersByTime(TAP_MS + 20));
    pointer(canvas, "pointerup", 7, at.x, at.y);
  };

  const optionLabels = (): string[] =>
    [...host.querySelectorAll<HTMLElement>(".mod-opts > button")].map((b) => b.textContent ?? "");
  const option = (text: string): HTMLElement => {
    const el = [...host.querySelectorAll<HTMLElement>(".mod-opts button")].find((b) =>
      b.textContent?.startsWith(text),
    );
    if (!el) throw new Error(`no option ${text}`);
    return el;
  };

  it("a still hold on a building opens its options; a tap outside closes it, Remove sends the action", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1);
    const tile = belt(rig);
    const m = mount(1, { rig });
    holdOn(rig, tile);
    expect(optionLabels()).toEqual(["Grab all items", "Remove"]);
    expect(m.act).not.toHaveBeenCalled();
    // The menu gets the held point; the styles keep it on the screen (no layout in jsdom: checked in
    // a browser, a building in each corner at the three phone sizes and after a turn).
    const at = over(rig, tile);
    const area = $(".mod-opts-area");
    expect(Number.parseFloat(area.style.getPropertyValue("--opts-x"))).toBeCloseTo(at.x);
    expect(Number.parseFloat(area.style.getPropertyValue("--opts-y"))).toBeCloseTo(at.y);
    // The chat button would sit over it: hidden while it is up.
    expect(chatHidden()).toBe(true);
    click($(".mod-opts-scrim"));
    expect(host.querySelector(".mod-opts")).toBeNull();
    expect(chatHidden()).toBe(false);
    expect(m.act).not.toHaveBeenCalled();
    holdOn(rig, tile);
    key("Escape");
    expect(host.querySelector(".mod-opts")).toBeNull();
    holdOn(rig, tile);
    click(option("Remove"));
    expect(m.act).toHaveBeenCalledWith({ type: "remove", x: tile.x, y: tile.y });
    expect(host.querySelector(".mod-opts")).toBeNull();
  });

  it("the click of the finger that held the building closes nothing and presses nothing; the next tap outside closes it", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1);
    const tile = belt(rig);
    const m = mount(1, { rig });
    /** The click a touch leaves when it lifts (`detail` 1), as the browser sends it over what is there. */
    const lift = (el: Element) =>
      act(() => {
        el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
      });
    holdOn(rig, tile);
    const scrim = $(".mod-opts-scrim");
    lift(scrim);
    expect(host.querySelector(".mod-opts")).not.toBeNull();
    // It does not press a button under the finger either.
    lift(option("Remove"));
    expect(host.querySelector(".mod-opts")).not.toBeNull();
    expect(m.act).not.toHaveBeenCalled();
    // A following tap outside, down then up then click, closes it.
    pointer(scrim, "pointerdown", 8, 5, 5);
    pointer(scrim, "pointerup", 8, 5, 5);
    lift(scrim);
    expect(host.querySelector(".mod-opts")).toBeNull();
    // A press that started on a button does press it.
    holdOn(rig, tile);
    pointer(option("Remove"), "pointerdown", 9, 100, 100);
    pointer(option("Remove"), "pointerup", 9, 100, 100);
    lift(option("Remove"));
    expect(m.act).toHaveBeenCalledWith({ type: "remove", x: tile.x, y: tile.y });
    expect(host.querySelector(".mod-opts")).toBeNull();
  });

  it("Grab all items sends a grab, for a belt, a mine and a chest alike", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1);
    const tile = belt(rig);
    const m = mount(1, { rig });
    holdOn(rig, tile);
    click(option("Grab all items"));
    expect(m.act).toHaveBeenLastCalledWith({ type: "grab", x: tile.x, y: tile.y });
    expect(host.querySelector(".mod-opts")).toBeNull();
    // A chest holds items too: the same entry, no ore line.
    rig.put("chest", tile.x + 1, tile.y, 0);
    m.pump();
    holdOn(rig, { x: tile.x + 1, y: tile.y });
    expect(optionLabels()).toEqual(["Grab all items", "Remove"]);
    click(option("Grab all items"));
    expect(m.act).toHaveBeenLastCalledWith({ type: "grab", x: tile.x + 1, y: tile.y });
  });

  it("no longer asks about, or warns of, contents that would be lost", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1);
    const tile = belt(rig);
    rig.fill(tile.x, tile.y, [["iron-ore", 4]]);
    for (let i = 0; i < 15; i++) rig.give(0, "wood", 20);
    mount(1, { rig });
    holdOn(rig, tile);
    expect(host.querySelector(".mod-remove")).toBeNull();
    expect($(".mod-opts").textContent).not.toContain("lost");
  });

  it("a mine's options name its ore and, with several kinds under it, list them", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1, { seed: 1 });
    // Three iron ore tiles and one coal tile lie under this 2 x 2 in seed 1.
    rig.place(0, 50.5, 50.5);
    rig.put("mine", 50, 46, 0);
    const m = mount(1, { rig });
    holdOn(rig, { x: 50, y: 46 });
    expect(optionLabels()).toEqual(["Grab all items", "Mine: Iron ore▸", "Remove"]);
    expect(host.querySelector(".mod-opts-ores")).toBeNull();
    click(option("Mine: Iron ore"));
    const rows = [...host.querySelectorAll<HTMLElement>(".mod-opts-ore")];
    expect(rows.map(oreRow)).toEqual(["Iron ore 3", "Coal 1"]);
    expect(rows.map((r) => r.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
    click(rows[1] as HTMLElement);
    expect(m.act).toHaveBeenCalledWith({ type: "setMineOre", x: 50, y: 46, ore: "coal" });
    expect(host.querySelector(".mod-opts")).toBeNull();
  });

  it("a mine over one kind of ore shows it without a list", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1);
    const spot = must(rig.mineSpot("iron-ore", 4));
    rig.place(0, spot.x + 0.5, spot.y + 4.5);
    rig.put("mine", spot.x, spot.y, 0);
    mount(1, { rig });
    holdOn(rig, spot);
    expect(optionLabels()[1]).toBe("Mine: Iron ore");
    expect($<HTMLButtonElement>(".mod-opts button:nth-child(2)").disabled).toBe(true);
  });

  it("a tap or a short touch on a building asks nothing", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1);
    const tile = belt(rig);
    const m = mount(1, { rig });
    const canvas = $(".mod-canvas");
    const at = over(rig, tile);
    pointer(canvas, "pointerdown", 7, at.x, at.y);
    act(() => vi.advanceTimersByTime(200));
    pointer(canvas, "pointerup", 7, at.x, at.y);
    act(() => vi.advanceTimersByTime(600));
    expect(host.querySelector(".mod-remove")).toBeNull();
    expect(m.act).not.toHaveBeenCalled();
  });

  it("a right-click opens the same options menu instead of removing at once", () => {
    const rig = createRig(1);
    const tile = belt(rig);
    const m = mount(1, { rig });
    const at = over(rig, tile);
    act(() => {
      $(".mod-canvas").dispatchEvent(
        new MouseEvent("contextmenu", {
          clientX: at.x,
          clientY: at.y,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(optionLabels()).toEqual(["Grab all items", "Remove"]);
    expect(m.act).not.toHaveBeenCalled();
    click(option("Remove"));
    expect(m.act).toHaveBeenCalledWith({ type: "remove", x: tile.x, y: tile.y });
  });
});

describe("Board: the factory's clock (3A)", () => {
  it("the renderer's clock and the belts' rate stand while the world waits for Go on and at the day's end, and run on after", () => {
    const rig = createRig(1);
    rig.state.waiting = true;
    const advance = vi.spyOn(BeltRuns.prototype, "advance");
    const beltRate = (): unknown => advance.mock.calls.at(-1)?.[3];
    const drawnClock = () => drawn.clocks.at(-1);
    hostTick = 100;
    const m = mount(1, { rig });
    expect(drawnClock()).toEqual({ tick: 100, rate: 1 });
    expect(beltRate()).toBe(0);
    // 30 host ticks pass while it waits: the clock stays at 100.
    hostTick = 130;
    m.pump(2);
    expect(drawnClock()).toEqual({ tick: 100, rate: 1 });
    expect(beltRate()).toBe(0);
    // Go on: the clock runs on from 100 at the pace of the page (about a tick a frame), not at 140.
    delete rig.state.waiting;
    hostTick = 140;
    m.pump();
    const first = drawnClock()?.tick as number;
    expect(first).toBeGreaterThan(100);
    expect(first).toBeLessThan(102);
    expect(drawnClock()?.rate).toBe(1);
    expect(beltRate()).toBe(1);
    hostTick = 145;
    m.pump();
    const second = drawnClock()?.tick as number;
    expect(second).toBeGreaterThan(first);
    expect(second).toBeLessThan(first + 2);
    // The day ends: everything stands again, where it was.
    rig.state.phase = "shift";
    hostTick = 160;
    m.pump();
    expect(drawnClock()).toEqual({ tick: second, rate: 1 });
    expect(beltRate()).toBe(0);
  });

  it("everything stands on a guest's page while the owner is away, and runs on when it is back", () => {
    const advance = vi.spyOn(BeltRuns.prototype, "advance");
    const beltRate = (): unknown => advance.mock.calls.at(-1)?.[3];
    const input = { on: true };
    hostTick = 100;
    const m = mount(2, { isOwner: false, input });
    expect(beltRate()).toBe(1);
    expect(drawn.standing.at(-1)).toBe(false);
    // The owner goes away: the guest's input is off and the overlay is null (the shell's own slip).
    input.on = false;
    hostTick = 130;
    m.refresh();
    m.pump(2);
    expect(beltRate()).toBe(0);
    expect(drawn.standing.at(-1)).toBe(true);
    expect(drawn.clocks.at(-1)).toEqual({ tick: 100, rate: 1 });
    // The owner is back: it runs on from where it stood.
    input.on = true;
    hostTick = 140;
    m.refresh();
    m.pump();
    expect(beltRate()).toBe(1);
    expect(drawn.standing.at(-1)).toBe(false);
    const back = drawn.clocks.at(-1)?.tick as number;
    expect(back).toBeGreaterThan(100);
    expect(back).toBeLessThan(102);
  });

  it.each(["reconnecting", "waiting", "switching-host"] as const)(
    "everything stands, the belt surface too, under the overlay %s, and runs on without a jump after",
    (kind) => {
      const advance = vi.spyOn(BeltRuns.prototype, "advance");
      const beltRate = (): unknown => advance.mock.calls.at(-1)?.[3];
      const overlay: { at: "reconnecting" | "waiting" | "switching-host" | null } = { at: null };
      hostTick = 100;
      const m = mount(1, { overlay });
      expect(beltRate()).toBe(1);
      expect(drawn.standing.at(-1)).toBe(false);
      overlay.at = kind;
      hostTick = 130;
      m.refresh();
      m.pump(2);
      expect(beltRate()).toBe(0);
      expect(drawn.standing.at(-1)).toBe(true);
      const held = drawn.clocks.at(-1)?.tick as number;
      hostTick = 160;
      m.pump(2);
      expect(drawn.clocks.at(-1)?.tick).toBe(held);
      // The overlay goes: the clock runs on from where it stood, not at the host's tick.
      overlay.at = null;
      hostTick = 170;
      m.refresh();
      m.pump();
      expect(beltRate()).toBe(1);
      expect(drawn.standing.at(-1)).toBe(false);
      const back = drawn.clocks.at(-1)?.tick as number;
      expect(back).toBeGreaterThan(held);
      expect(back).toBeLessThan(held + 2);
    },
  );
});

describe("Board: a day that is over, and the end of the round (1B)", () => {
  /** A day that ends under the page's eyes: the head moves to the shift and counts the report. */
  const endDay = (m: Mounted): void => {
    m.rig.state.phase = "shift";
    m.rig.state.earned = m.rig.state.quota;
    m.rig.head.reportId = m.rig.head.day;
    m.refresh();
    m.pump();
  };

  it("covers the board with the day-end screen and sends nothing from the controls", () => {
    const m = mount(1);
    endDay(m);
    expect(host.querySelector(".mod-hud")).toBeNull();
    expect(host.querySelector('[data-step="splash"]')).not.toBeNull();
    key("KeyW");
    expect(m.setControls).not.toHaveBeenCalled();
  });

  it("the hotbar and the dock under the day-end screen take no focus (inert), and are live again by day", () => {
    const m = mount(1);
    expect(host.querySelector(".mod-hotbar")?.hasAttribute("inert")).toBe(false);
    expect(host.querySelector(".mod-dock")?.hasAttribute("inert")).toBe(false);
    endDay(m);
    expect(host.querySelector(".mod-hotbar")?.hasAttribute("inert")).toBe(true);
    expect(host.querySelector(".mod-dock")?.hasAttribute("inert")).toBe(true);
  });

  it("a page that loads into the shift lands on the report, not the splash (one look per day end)", () => {
    const rig = createRig(1);
    rig.state.phase = "shift";
    rig.state.earned = rig.state.quota;
    rig.head.reportId = rig.head.day;
    mount(1, { rig });
    expect(host.querySelector('[data-step="splash"]')).toBeNull();
    expect(host.querySelector('[data-step="report"]')).not.toBeNull();
  });

  it("the splash comes from the head and the graphs draw when the report is installed", () => {
    const m = mount(1);
    endDay(m);
    // No report has arrived: the splash shows, and a graph box would be empty.
    expect(host.querySelector('[data-step="splash"]')?.textContent).toContain("Quota hit");
    act(() => (host.querySelector(".mod-de") as HTMLElement).click());
    expect(host.querySelector('[data-step="report"]')).not.toBeNull();
    expect(host.querySelectorAll('[data-step="report"] polyline[data-player]')).toHaveLength(0);
    // The last piece lands in the cache; the area's version moves and the board draws it.
    const id = m.rig.head.reportId;
    applyArea(m.cache, {
      k: "rep",
      id,
      i: 0,
      n: 1,
      h: { day: m.rig.head.day, startMoney: 0, quota: m.rig.head.quota, money: [100, 200, 300] },
      rows: [{ p: m.rig.ids[0], name: "Ann", from: 0, act: [1, 2, 3], walk: [1, 1, 1] }],
    });
    m.refresh();
    expect(
      host.querySelectorAll('[data-step="report"] polyline[data-player]').length,
    ).toBeGreaterThan(0);
  });

  it("the sequence never starts again for a report id: Continue and a flicker back land on the report", () => {
    const m = mount(1);
    endDay(m);
    expect(host.querySelector('[data-step="splash"]')).not.toBeNull();
    // Continue: the day is on again; then the same shift is on screen again.
    m.rig.state.phase = "day";
    m.refresh();
    expect(host.querySelector('[data-step="splash"]')).toBeNull();
    m.rig.state.phase = "shift";
    m.refresh();
    expect(host.querySelector('[data-step="splash"]')).toBeNull();
    expect(host.querySelector('[data-step="report"]')).not.toBeNull();
    // The next day's end has a new id and its own splash.
    m.rig.state.phase = "day";
    m.refresh();
    m.rig.head.day += 1;
    m.rig.head.reportId = m.rig.head.day;
    m.rig.state.phase = "shift";
    m.refresh();
    expect(host.querySelector('[data-step="splash"]')).not.toBeNull();
  });

  it("hides the floating chat button during the day end (the report has the chat inline)", () => {
    const m = mount(1);
    endDay(m);
    expect(chatHidden()).toBe(true);
  });

  it("shows the game-over slip with the day, the money and the days survived", () => {
    const rig = createRig(1);
    rig.state.phase = "over";
    rig.state.finished = true;
    rig.state.day = 3;
    rig.state.money = 12_345;
    mount(1, { rig, phase: "ended" });
    expect($(".gameover h2").textContent).toBe("Quota missed on day 3");
    expect($(".gameover").textContent).toContain("Money in total: $12,345");
    expect($(".gameover").textContent).toContain("Days survived: 2");
    expect($(".gameover button").textContent).toBe("Back to lobby");
  });
});

// --- 2C: the area, the view the controls carry, the players, the reports ---------------------------

describe("Board: the view the controls carry (2C, d153, d259)", () => {
  const wheel = (dy: number) =>
    act(() => {
      $(".mod").dispatchEvent(
        new WheelEvent("wheel", { deltaY: dy, bubbles: true, cancelable: true }),
      );
    });

  it("the first controls carry vw and vh, measured at the widest zoom 0.7", () => {
    const m = mount();
    // 390 x 780 px at zoom 0.7: 390 / (2 x 26 x 0.7) + 780 / (2 x 13 x 0.7) = 10.7 + 42.9, up to 54.
    expect(m.firstControls).toEqual({ x: 0, y: 0, vw: 54, vh: 54 });
  });

  it("zooming between 0.7 and 2 sends nothing new", () => {
    const m = mount();
    wheel(-600); // in, to the nearest zoom
    m.pump();
    expect(perfStats.zoom).toBeCloseTo(2, 5);
    wheel(1500); // out, to the widest
    m.pump();
    expect(perfStats.zoom).toBeCloseTo(0.7, 5);
    wheel(-300);
    m.pump();
    expect(perfStats.zoom).toBeGreaterThan(0.7);
    expect(m.setControls).not.toHaveBeenCalled();
  });

  it("a resize or a turn of the device sends the new view, once", () => {
    const m = mount();
    canvasBox.w = 780;
    canvasBox.h = 390;
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(m.setControls).toHaveBeenCalledTimes(1);
    expect(m.setControls).toHaveBeenLastCalledWith({ x: 0, y: 0, vw: 43, vh: 43 });
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(m.setControls).toHaveBeenCalledTimes(1);
  });

  it("the movement goes with the view", () => {
    const m = mount();
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", bubbles: true }));
    });
    expect(m.setControls.mock.calls.at(-1)?.[0]).toMatchObject({ vw: 54, vh: 54 });
  });

  describe("a canvas that shows more than 96 tiles at 0.7", () => {
    const BIG = { w: 4000, h: 2400 };
    /** A big screen at the lowest zoom shows 169 tiles; the smallest zoom for 96 is about 1.76. */
    const WIDEST = (BIG.w / 52 + BIG.h / 26) / 96;

    it("gets a raised widest zoom, and asks for at most 96 tiles", () => {
      canvasBox.w = BIG.w;
      canvasBox.h = BIG.h;
      const m = mount();
      expect(m.firstControls).toEqual({ x: 0, y: 0, vw: 96, vh: 96 });
      expect(perfStats.zoom).toBeCloseTo(WIDEST, 5);
      wheel(2000); // as far out as the wheel goes
      m.pump();
      expect(perfStats.zoom).toBeCloseTo(WIDEST, 5);
      expect(m.setControls).not.toHaveBeenCalled();
    });

    it("the Zoom out cheat goes further out but does not widen the view it asked for", () => {
      shell.tools = {
        label: "Cheats",
        open() {},
        flag: (id: string) => id === "zoom",
        tile: null,
        tapTile: () => false,
        cancelTile() {},
      };
      canvasBox.w = BIG.w;
      canvasBox.h = BIG.h;
      const m = mount();
      wheel(2000);
      m.pump();
      expect(perfStats.zoom).toBeLessThan(WIDEST);
      expect(m.firstControls).toMatchObject({ vw: 96, vh: 96 });
      expect(m.setControls).not.toHaveBeenCalled();
      shell.tools = null;
    });

    it("draws no smog inside the view once the 81 chunks of radius 4 are in", () => {
      canvasBox.w = BIG.w;
      canvasBox.h = BIG.h;
      const settled = mount(1, { rig: createRig(1, { config: { side: 512 } }), areaRadius: 4 });
      settled.pump(2);
      expect(perfStats.smogChunks).toBe(0);
    });

    it("shows smog where the area has not reached (the same screen with radius 2 comes up short)", () => {
      canvasBox.w = BIG.w;
      canvasBox.h = BIG.h;
      const short = mount(1, { rig: createRig(1, { config: { side: 512 } }), areaRadius: 2 });
      short.pump(2);
      expect(perfStats.smogChunks).toBeGreaterThan(0);
    });
  });
});

describe("Board: the world from the area cache (2C)", () => {
  it("a chunk that has not arrived is smog, and is real when it arrives", () => {
    const rig = createRig(1, { config: { side: 512 } });
    const m = mount(1, { rig, areaRadius: 0 });
    m.pump();
    const before = perfStats.smogChunks;
    expect(before).toBeGreaterThan(0);
    const me = rig.head.players[rig.ids[0] as string] as { x: number; y: number };
    m.install(chunksAround(me.x, me.y, 2));
    m.pump();
    expect(perfStats.smogChunks).toBeLessThan(before);
    m.install(chunksAround(me.x, me.y, 4));
    m.pump();
    expect(perfStats.smogChunks).toBe(0);
  });

  it("your inventory is the cache's: a new one arrives as an area item and the hotbar shows it", () => {
    const m = mount();
    const ids = m.rig.ids;
    const slots = Array.from({ length: 15 }, () => null) as ({ item: string; n: number } | null)[];
    slots[0] = { item: "wood", n: 7 };
    applyArea(m.cache, { k: "inv", o: 1, who: ids[0], s: slots });
    m.pump();
    expect(slot(0).getAttribute("aria-label")).toBe("Wood, 7");
  });

  it("buildings come from the cache: a placed belt is in a chunk the page holds", () => {
    const rig = createRig(1);
    const at = rig.find((t) => t.ground === 0 && t.ore === null && !t.tree) as {
      x: number;
      y: number;
    };
    rig.place(0, at.x + 0.5, at.y + 2.5);
    rig.put("belt", at.x, at.y, 0);
    const m = mount(1, { rig });
    m.pump();
    expect(perfStats.buildings).toBeGreaterThan(0);
  });
});

describe("Board: telling players apart (2C, d165)", () => {
  it("20 players each get a name label, and characters 0 and 10 share a colour", () => {
    const m = mount(20);
    const tags = [...host.querySelectorAll<HTMLElement>(".mod-tag")];
    expect(tags).toHaveLength(20);
    for (const tag of tags) expect((tag.textContent ?? "").length).toBeGreaterThan(0);
    expect(new Set(tags.map((t) => t.textContent)).size).toBe(20);
    const colour = (i: number) => (tags[i] as HTMLElement).style.color;
    // The colour is the palette's by creation order: the first 10 characters all differ ...
    expect(new Set(tags.slice(0, 10).map((t) => t.style.color)).size).toBe(10);
    // ... and the 11th has the first one's colour; the name tells them apart.
    expect(colour(10)).toBe(colour(0));
    expect(colour(11)).toBe(colour(1));
    expect(colour(10)).not.toBe(colour(1));
    const probe = document.createElement("span");
    m.rig.ids.forEach((id, seat) => {
      const n = Number(/^c(\d+)$/.exec(m.rig.head.plays[id]?.c ?? "")?.[1]);
      probe.style.color = PALETTE[(n - 1) % 10] as string;
      expect(colour(seat)).toBe(probe.style.color);
    });
    // The chat asks for the same colours, by the function form of `seatColours`.
    const chat = chatSeatColours(m.rig.ids[10] as string, 10);
    probe.style.color = chat as string;
    expect(probe.style.color).toBe(colour(10));
    expect(chatSeatColours("nobody", 3)).toBe(PALETTE[3]);
  });
});

describe("Board: another player's items (2C, d105)", () => {
  /** Two players side by side on bare ground, the camera on the first. */
  function twoPlayers(): Mounted {
    const rig = createRig(2);
    const flat = rig.find((t) => t.ground === 0 && t.ore === null && !t.tree) as {
      x: number;
      y: number;
    };
    rig.place(0, flat.x + 0.5, flat.y + 0.5);
    rig.place(1, flat.x + 1.5, flat.y + 0.5);
    return mount(2, { rig });
  }
  const tapOn = (m: Mounted, seat: number) => {
    const me = m.rig.head.players[m.rig.ids[0] as string] as { x: number; y: number };
    const p = m.rig.head.players[m.rig.ids[seat] as string] as { x: number; y: number };
    const feet = toScreen({ x: me.x, y: me.y, zoom: 1, w: W, h: WORLD_H }, p.x, p.y);
    pointer($(".mod-canvas"), "pointerdown", 1, feet.x, feet.y - 22);
    pointer($(".mod-canvas"), "pointerup", 1, feet.x + 1, feet.y - 21);
  };
  const theirs = (who: string, n: number) => {
    const slots = Array.from({ length: 15 }, () => null) as ({ item: string; n: number } | null)[];
    slots[2] = { item: "wood", n };
    return { k: "inv", who, s: slots };
  };

  it("a tap on another player sends openInv; a tap on yourself or the ground does not", () => {
    const m = twoPlayers();
    tapOn(m, 0);
    expect(m.act).not.toHaveBeenCalled();
    tapOn(m, 1);
    expect(m.act).toHaveBeenCalledTimes(1);
    expect(m.act).toHaveBeenCalledWith({ type: "openInv", player: m.rig.ids[1] });
  });

  it("their items show, read-only, and change as the owner sends them", () => {
    const m = twoPlayers();
    tapOn(m, 1);
    expect(host.querySelector(".mod-others")).toBeNull();
    applyArea(m.cache, theirs(m.rig.ids[1] as string, 3));
    m.pump();
    const panel = $(".mod-others");
    expect(panel.getAttribute("aria-label")).toBe("Bo's items");
    expect(panel.querySelectorAll("[data-look]")).toHaveLength(15);
    expect(panel.querySelector('[data-look="2"]')?.getAttribute("aria-label")).toBe("Wood, 3");
    // Look only: the one button is Close, and no slot takes a tap.
    expect(panel.querySelectorAll("button")).toHaveLength(1);
    click(panel.querySelector('[data-look="2"]') as Element);
    expect(m.act).toHaveBeenCalledTimes(1);
    applyArea(m.cache, theirs(m.rig.ids[1] as string, 9));
    m.pump();
    expect($(".mod-others").querySelector('[data-look="2"]')?.getAttribute("aria-label")).toBe(
      "Wood, 9",
    );
  });

  it("Close sends closeInv and the cache forgets them", () => {
    const m = twoPlayers();
    tapOn(m, 1);
    applyArea(m.cache, theirs(m.rig.ids[1] as string, 3));
    m.pump();
    click($(".mod-others-close"));
    expect(m.act).toHaveBeenLastCalledWith({ type: "closeInv" });
    expect(host.querySelector(".mod-others")).toBeNull();
    expect(openedInventory(m.cache)).toBeNull();
    m.pump();
    expect(host.querySelector(".mod-others")).toBeNull();
  });

  it("a refusal from the world (too far) is shown as a note", async () => {
    const rig = createRig(2);
    const flat = rig.find((t) => t.ground === 0 && t.ore === null && !t.tree) as {
      x: number;
      y: number;
    };
    rig.place(0, flat.x + 0.5, flat.y + 0.5);
    rig.place(1, flat.x + 1.5, flat.y + 0.5);
    const m = mount(2, { rig, answer: { outcome: "refused", message: "Too far away." } });
    tapOn(m, 1);
    await act(async () => {});
    expect($(".mod-note").textContent).toBe("Too far away.");
    expect(host.querySelector(".mod-others")).toBeNull();
  });
});

describe("Board: reports in the menu (2C, d154)", () => {
  const openMenu = () => click($(".mod-menubtn"));
  const days = () => [...host.querySelectorAll<HTMLButtonElement>(".mod-menu .mod-de-day")];

  it("lists days 1 to reportId newest first, with Not available below reportFirst", () => {
    const rig = createRig(1);
    rig.head.day = 5;
    rig.head.reportId = 4;
    rig.head.reportFirst = 3;
    mount(1, { rig });
    openMenu();
    expect(days().map((d) => d.dataset.day)).toEqual(["4", "3", "2", "1"]);
    expect(days().map((d) => d.disabled)).toEqual([false, false, true, true]);
    expect(days()[2]?.textContent).toBe("Day 2, quota hitNot available");
  });

  it("the newest day opens from the cache with no request; an earlier one is asked for and closed", () => {
    const rig = createRig(1);
    rig.head.day = 5;
    rig.head.reportId = 4;
    rig.head.reportFirst = 1;
    const m = mount(1, { rig });
    applyArea(m.cache, {
      k: "rep",
      id: 4,
      i: 0,
      n: 1,
      h: { day: 4, startMoney: 0, quota: 900, money: [100, 200] },
      rows: [{ p: rig.ids[0], name: "Ann", from: 0, act: [1, 2], walk: [1, 1] }],
    });
    openMenu();
    click(days()[0] as HTMLButtonElement);
    expect($(".mod-de--fixed").textContent).toContain("Day 4 report");
    expect(m.act).not.toHaveBeenCalled();
    click($('[aria-label="Close report"]'));
    expect(m.act).not.toHaveBeenCalled();
    click(days()[2] as HTMLButtonElement);
    expect(m.act).toHaveBeenCalledWith({ type: "openReport", id: 2 });
    expect($(".mod-de--fixed").getAttribute("data-loading")).toBe("true");
    click($('[aria-label="Close report"]'));
    expect(m.act).toHaveBeenLastCalledWith({ type: "openReport", id: null });
  });
});

describe("Board: the machine panel (3A)", () => {
  const SLOT_OUT = 4;
  /** The streamed slots of an opened machine, made up here. */
  const slots = (o: Partial<MachineSlots> = {}): MachineSlots => ({
    r: null,
    in: [],
    f: 0,
    b: 0,
    out: 0,
    t: 0,
    st: "norecipe",
    ...o,
  });
  /** An opened machine's piece reaches the page's cache, and the board's next frame shows it. */
  const feed = (b: { id: number; x: number; y: number }, s: MachineSlots | null): void => {
    const m = lastMounted as Mounted;
    applyArea(m.cache, { k: "mc", id: b.id, x: b.x, y: b.y, s });
    m.pump();
  };

  /** A player with a clear spot two tiles ahead for a machine of `kind`, and the machine standing there. */
  function withMachine(kind: BuildingKind, items: [ItemId, number][] = [], gap = 2, players = 1) {
    const rig = createRig(players);
    outer: for (let y = 40; y < 90; y++) {
      for (let x = 40; x < 90; x++) {
        const me = { x: x + 0.5, y: y + 0.5 };
        const fits = footprint(kind, x + gap, y).every(
          (t) => tileAt(rig.state, t.x, t.y).ore === null,
        );
        if (!fits || placeProblem(rig.state, kind, x + gap, y, me, []) !== null) continue;
        rig.place(0, me.x, me.y);
        (rig.state.players[rig.ids[0] as string] as { face: number }).face = 0;
        break outer;
      }
    }
    const me = rig.state.players[rig.ids[0] as string] as { x: number; y: number };
    const at = { x: Math.floor(me.x), y: Math.floor(me.y) };
    for (const [item, n] of items) rig.give(0, item, n);
    const machine = rig.put(kind, at.x + gap, at.y, 0);
    return { rig, machine, at };
  }
  const tapTile = (rig: Rig, tile: { x: number; y: number }, id = 1): void => {
    const p = over(rig, tile);
    pointer($(".mod-canvas"), "pointerdown", id, p.x, p.y);
    pointer($(".mod-canvas"), "pointerup", id, p.x, p.y);
  };
  const panel = () => $(".mod-machine");
  const cell = (slotNo: number) => $<HTMLButtonElement>(`[data-slot="${100 + slotNo}"]`);
  const status = () => $(".mod-status").textContent?.replace(/^\S+\s/, "");
  const open = (kind: BuildingKind, items: [ItemId, number][] = []) => {
    const w = withMachine(kind, items);
    const m = mount(1, { rig: w.rig });
    tapTile(w.rig, w.machine);
    return { ...w, m };
  };
  const esc = () => key("Escape");

  it("a tap on a machine in reach opens its panel and asks for its slots", () => {
    const { m, machine } = open("smelter");
    expect(m.act).toHaveBeenCalledWith({
      type: "openMachine",
      x: machine.x,
      y: machine.y,
      id: machine.id,
    });
    expect(panel().getAttribute("aria-label")).toBe("Smelter panel");
    expect(host.querySelector(".mod-sheet")).toBeNull();
    // The chat button gives way, as it does for the inventory sheet.
    expect(chatHidden()).toBe(true);
  });

  it("out of reach it says Too far away and opens nothing", () => {
    const w = withMachine("smelter");
    const me = w.rig.state.players[w.rig.ids[0] as string] as { x: number; y: number };
    w.rig.place(0, me.x - 9, me.y);
    const m = mount(1, { rig: w.rig });
    tapTile(w.rig, w.machine);
    expect($(".mod-note").textContent).toBe(M.tooFar);
    expect(host.querySelector(".mod-machine")).toBeNull();
    expect(m.act).not.toHaveBeenCalled();
  });

  it("a machine without a recipe opens on the recipe list; one tap picks it and goes back", () => {
    const { m, machine } = open("smelter");
    feed(machine, slots());
    expect(panel().dataset.view).toBe("recipes");
    const rows = [...host.querySelectorAll<HTMLElement>(".mod-mrecipe")];
    expect(rows.map((r) => r.dataset.recipe)).toEqual(["iron-plate", "copper-plate", "brick"]);
    expect($(".mod-mtitle").textContent).toBe("Pick recipe: Smelter");
    click(rows[2] as HTMLElement);
    expect(m.act).toHaveBeenLastCalledWith({
      type: "machineRecipe",
      x: machine.x,
      y: machine.y,
      recipe: "brick",
    });
    expect(panel().dataset.view).toBe("machine");
  });

  it("the crafter III list has every crafter recipe, and the running one says Current", () => {
    const { machine } = open("crafter-3");
    feed(machine, slots({ r: "machine-kit", in: [0, 0, 0], st: "idle" }));
    expect(panel().dataset.view).toBe("machine");
    click($("button.mod-mbtn:not(.mod-mback)"));
    const rows = [...host.querySelectorAll<HTMLElement>(".mod-mrecipe")];
    expect(rows.map((r) => r.dataset.recipe)).toEqual([
      "plank",
      "gear",
      "wire",
      "crate",
      "motor",
      "machine-kit",
    ]);
    const current = rows.filter((r) => r.dataset.current);
    expect(current.map((r) => r.dataset.recipe)).toEqual(["machine-kit"]);
    expect(current[0]?.textContent).toContain("Current");
    // The time is what a craft takes in this machine: the recipe's 10 s at the crafter III's speed 1.25.
    expect(rows[5]?.textContent).toContain("8 s");
    expect(rows[0]?.textContent).toContain("0.4 s");
  });

  it("a crafter I lists only the recipes with one input", () => {
    const { machine } = open("crafter-1");
    feed(machine, slots());
    const rows = [...host.querySelectorAll<HTMLElement>(".mod-mrecipe")];
    expect(rows.map((r) => r.dataset.recipe)).toEqual(["plank", "gear", "wire"]);
  });

  it("shows the head, the slots with ghost inputs, the progress, the fuel and the names", () => {
    const { machine } = open("crafter-3");
    feed(machine, slots({ r: "machine-kit", in: [2, 0, 1], out: 1, t: 30, st: "idle" }));
    expect($(".mod-mtitle").textContent).toBe("Crafter III");
    expect(status()).toBe("Waiting for motor");
    expect(cell(0).getAttribute("aria-label")).toBe("Input: Crate, 2");
    // An empty input is a ghost of its item with 0/n.
    expect(cell(1).dataset.ghost).toBeDefined();
    expect(cell(1).querySelector(".mod-count")?.textContent).toBe("0/1");
    expect(cell(1).getAttribute("aria-label")).toBe("Input: Motor, 0 of 1");
    expect(cell(2).querySelector(".mod-count")?.textContent).toBe("1");
    expect(cell(SLOT_OUT).getAttribute("aria-label")).toBe("Output: Machine kit, 1");
    // Item names under the slots; three inputs and the output are all there.
    expect([...host.querySelectorAll(".mod-mcap")].map((c) => c.textContent)).toEqual([
      "Crate",
      "Motor",
      "Brick",
      "Machine kit",
    ]);
    expect($(".mod-mtime").textContent).toBe("1.0 / 8 s");
    expect($(".mod-mbar").getAttribute("aria-valuenow")).toBe("13");
    // The bag is under the machine, and every control reaches 44 px in the stylesheet.
    expect(panel().querySelectorAll(".mod-grid .mod-slot")).toHaveLength(10);
    expect(host.querySelector(".mod-hotbar")).not.toBeNull();
  });

  /** A `matchMedia` whose answer to the desktop query the test turns on and off. */
  function deskScreen(on: boolean) {
    const before = window.matchMedia;
    const listeners = new Set<() => void>();
    let wide = on;
    window.matchMedia = ((query: string) => ({
      get matches() {
        return wide && query === DESK_QUERY;
      },
      media: query,
      addEventListener: (_: string, f: () => void) => listeners.add(f),
      removeEventListener: (_: string, f: () => void) => listeners.delete(f),
    })) as unknown as typeof window.matchMedia;
    return {
      resize(to: boolean) {
        wide = to;
        act(() => {
          for (const f of [...listeners]) f();
        });
      },
      restore() {
        window.matchMedia = before;
      },
    };
  }

  it("desktop: recipes, the building and 10 items in one panel; a resize keeps what is open", () => {
    const screen = deskScreen(true);
    try {
      const { machine } = open("chest", [["coal", 3]]);
      const m = lastMounted as Mounted;
      applyArea(m.cache, {
        k: "mc",
        id: machine.id,
        x: machine.x,
        y: machine.y,
        s: { c: [null, null, null] },
      });
      m.pump();
      expect(panel().classList.contains("mod-desk")).toBe(true);
      expect(panel().querySelector(".mod-recipes")).not.toBeNull();
      expect(panel().querySelectorAll(".mod-yours .mod-grid .mod-slot")).toHaveLength(10);
      expect(host.querySelector(".mod-tab")).toBeNull();
      // The desktop panel leaves the chat its corner (d350); the phone layout hides it (d168).
      expect(chatHidden()).toBe(false);
      click($('[data-slot="0"]'));
      expect($('[data-slot="0"]').getAttribute("aria-pressed")).toBe("true");
      screen.resize(false);
      expect(panel().classList.contains("mod-desk")).toBe(false);
      expect(panel().querySelector(".mod-recipes")).toBeNull();
      expect(panel().querySelectorAll(".mod-yours .mod-grid .mod-slot")).toHaveLength(10);
      expect($('[data-slot="0"]').getAttribute("aria-pressed")).toBe("true");
      screen.resize(true);
      expect(panel().querySelector(".mod-recipes")).not.toBeNull();
      esc();
      expect(host.querySelector(".mod-machine")).toBeNull();
    } finally {
      screen.restore();
    }
  });

  it("a pick in the bag is let go when a resize takes the bag away", () => {
    const screen = deskScreen(false);
    try {
      const rig = createRig(1);
      rig.give(0, "wood", 3);
      rig.state.players[rig.ids[0] as string]?.inv.splice(5, 1, { item: "stone", n: 2 });
      const m = mount(1, { rig });
      click($('button[aria-label="Open inventory"]'));
      click([...host.querySelectorAll<HTMLButtonElement>(".mod-tab")][1] as HTMLButtonElement);
      screen.resize(true);
      click($('[data-slot="5"]'));
      expect($('[data-slot="5"]').getAttribute("aria-pressed")).toBe("true");
      screen.resize(false);
      click($('[data-slot="0"]'));
      expect(m.act).not.toHaveBeenCalled();
    } finally {
      screen.restore();
    }
  });

  it("a smelter shows its fuel slot with the seconds left, and the status words", () => {
    const { machine } = open("smelter");
    feed(machine, slots({ r: "iron-plate", in: [3], f: 8, b: 930, t: 10, st: "working" }));
    expect(status()).toBe("Working");
    expect(cell(3).getAttribute("aria-label")).toBe("Fuel: Coal, 8");
    expect($(".mod-mcell:has([data-slot='103']) .mod-mcap").textContent).toBe("Coal 31 s");
    feed(machine, slots({ r: "iron-plate", in: [3], st: "nofuel" }));
    expect(status()).toBe("No coal");
    feed(machine, slots({ r: "iron-plate", in: [0], f: 3, st: "idle" }));
    expect(status()).toBe("Waiting for iron ore");
    feed(machine, slots({ r: "iron-plate", in: [1], f: 3, out: 20, st: "full" }));
    expect(status()).toBe("Output full");
    // With no recipe the panel is on the list; Back shows the machine, which says what to do.
    feed(machine, slots({ st: "norecipe" }));
    expect(panel().dataset.view).toBe("recipes");
    click($(".mod-mback"));
    expect(status()).toBe("Pick a recipe");
  });

  it("a tap on an item and then on a machine slot puts it in; a slot that refuses is muted", () => {
    const { m, machine } = open("smelter", [
      ["iron-ore", 5],
      ["wood", 2],
      ["coal", 4],
    ]);
    feed(machine, slots({ r: "iron-plate", in: [1], st: "idle" }));
    // Nothing picked: nothing is muted.
    expect(panel().querySelectorAll("[data-muted]")).toHaveLength(0);
    click(slot(1)); // wood: nothing takes it
    expect(
      [...panel().querySelectorAll("[data-muted]")].map((e) => e.getAttribute("data-slot")),
    ).toEqual(["100", "103", "104"]);
    click(cell(0)); // a muted slot changes nothing: the wood stays picked
    expect(m.act).not.toHaveBeenCalledWith(expect.objectContaining({ type: "machinePut" }));
    expect(slot(1).dataset.picked).toBe("true");
    click(slot(1));
    click(slot(0)); // iron ore: only the input takes it
    expect(
      [...panel().querySelectorAll("[data-muted]")].map((e) => e.getAttribute("data-slot")),
    ).toEqual(["103", "104"]);
    click(cell(0));
    expect(m.act).toHaveBeenLastCalledWith({
      type: "machinePut",
      x: machine.x,
      y: machine.y,
      from: 0,
      item: "iron-ore",
      slot: 0,
    });
    expect(slot(0).dataset.picked).toBeUndefined();
    click(slot(2)); // coal goes to the fuel slot, also with no recipe chosen
    feed(machine, slots());
    click($(".mod-mback"));
    expect(cell(3).hasAttribute("data-muted")).toBe(false);
    click(cell(3));
    expect(m.act).toHaveBeenLastCalledWith({
      type: "machinePut",
      x: machine.x,
      y: machine.y,
      from: 2,
      item: "coal",
      slot: 3,
    });
  });

  it("a tap on a machine slot with nothing picked takes what is in it", () => {
    const { m, machine } = open("smelter");
    feed(machine, slots({ r: "iron-plate", in: [2], f: 5, out: 3, st: "working" }));
    click(cell(SLOT_OUT));
    expect(m.act).toHaveBeenLastCalledWith({
      type: "machineTake",
      x: machine.x,
      y: machine.y,
      slot: SLOT_OUT,
    });
    click(cell(0));
    expect(m.act).toHaveBeenLastCalledWith({
      type: "machineTake",
      x: machine.x,
      y: machine.y,
      slot: 0,
    });
    // An empty slot takes nothing.
    feed(machine, slots({ r: "iron-plate", in: [0], st: "idle" }));
    const sent = m.act.mock.calls.length;
    click(cell(0));
    click(cell(SLOT_OUT));
    expect(m.act.mock.calls).toHaveLength(sent);
  });

  it("a tap on a bag item names it in the panel, also when Craft was the last tab (finding 8)", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const w = withMachine("smelter");
    const inv = w.rig.state.players[w.rig.ids[0] as string]?.inv;
    if (inv) inv[6] = { item: "coal", n: 2 };
    mount(1, { rig: w.rig });
    openCraft();
    tapTile(w.rig, w.machine);
    feed(w.machine, slots({ r: "iron-plate", in: [1], st: "idle" }));
    expect(panel().querySelector(".mod-grid")).not.toBeNull();
    click(slot(6));
    expect($(".mod-tip-name").textContent).toBe("Coal ×2");
  });

  describe("drag", () => {
    const mouse = (target: Element, type: "pointerdown" | "pointermove" | "pointerup", x: number) =>
      act(() => {
        target.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 5,
            pointerType: "mouse",
            button: 0,
            clientX: x,
            clientY: 300,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
    const dragTo = (from: Element, to: Element | null) => {
      document.elementFromPoint = () => to;
      mouse(from, "pointerdown", 40);
      mouse(from, "pointermove", 80);
      mouse(from, "pointerup", 90);
    };
    afterEach(() => {
      delete (document as { elementFromPoint?: unknown }).elementFromPoint;
    });

    it("an item dragged onto a machine slot is put in; a machine slot dragged to the bag is taken", () => {
      const { m, machine } = open("smelter", [["iron-ore", 5]]);
      feed(machine, slots({ r: "iron-plate", in: [1], out: 2, st: "working" }));
      dragTo(slot(0), cell(0));
      expect(m.act).toHaveBeenLastCalledWith({
        type: "machinePut",
        x: machine.x,
        y: machine.y,
        from: 0,
        item: "iron-ore",
        slot: 0,
      });
      dragTo(cell(SLOT_OUT), slot(7));
      expect(m.act).toHaveBeenLastCalledWith({
        type: "machineTake",
        x: machine.x,
        y: machine.y,
        slot: SLOT_OUT,
      });
    });

    type Finger = { identifier: number; clientX: number; clientY: number };
    /** A touch event with these fingers down; whether the page cancelled it. */
    const touch = (target: Element, type: string, fingers: Finger[]): boolean => {
      const e = new globalThis.Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(e, "touches", { value: fingers });
      act(() => {
        target.dispatchEvent(e);
      });
      return e.defaultPrevented;
    };
    const finger = (id: number, y: number): Finger => ({ identifier: id, clientX: 40, clientY: y });
    /** An open panel with an item in its bag (slot 6), and a body that can scroll (jsdom has no layout). */
    const phonePanel = () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const w = withMachine("smelter");
      const inv = w.rig.state.players[w.rig.ids[0] as string]?.inv;
      if (inv) inv[6] = { item: "iron-ore", n: 5 };
      mount(1, { rig: w.rig });
      tapTile(w.rig, w.machine);
      feed(w.machine, slots({ r: "iron-plate", in: [1], st: "idle" }));
      const body = $(".mod-mbody");
      for (const [name, value] of [
        ["scrollHeight", 600],
        ["clientHeight", 200],
        ["scrollTop", 0],
      ] as const) {
        Object.defineProperty(body, name, { value, configurable: true });
      }
      return { body, a: slot(6) };
    };

    it("on a phone a drag holds the panel still: every touch move is cancelled, a second finger too; a finger not dragging still scrolls", () => {
      const { body, a } = phonePanel();

      // No drag: the body scrolls, the move is the browser's. The bag under it never scrolls.
      touch(body, "touchstart", [finger(1, 300)]);
      expect(touch(body, "touchmove", [finger(1, 240)])).toBe(false);
      touch(body, "touchend", []);
      touch(a, "touchstart", [finger(1, 300)]);
      expect(touch(a, "touchmove", [finger(1, 240)])).toBe(true);
      touch(a, "touchend", []);

      // A hold starts the drag; from then on even the first small move is cancelled.
      touch(a, "touchstart", [finger(1, 300)]);
      pointer(a, "pointerdown", 4, 40, 300);
      act(() => vi.advanceTimersByTime(HOLD_MS + 10));
      expect($(".mod-dragghost")).not.toBeNull();
      expect(touch(a, "touchmove", [finger(1, 297)])).toBe(true);
      expect(touch(a, "touchmove", [finger(1, 240)])).toBe(true);
      // A second finger lands, moves and lifts: still cancelled.
      touch(a, "touchstart", [finger(1, 240), finger(2, 500)]);
      expect(touch(body, "touchmove", [finger(1, 200), finger(2, 480)])).toBe(true);
      touch(a, "touchend", [finger(1, 200)]);
      expect(touch(a, "touchmove", [finger(1, 150)])).toBe(true);

      // The drag is over: a finger on the body scrolls again.
      pointer(a, "pointerup", 4, 40, 150);
      expect(host.querySelector(".mod-dragghost")).toBeNull();
      touch(a, "touchend", []);
      touch(body, "touchstart", [finger(3, 300)]);
      expect(touch(body, "touchmove", [finger(3, 240)])).toBe(false);
    });

    it("a drag the browser cancels lets the panel scroll again", () => {
      const { a, body } = phonePanel();
      pointer(a, "pointerdown", 4, 40, 300);
      act(() => vi.advanceTimersByTime(HOLD_MS + 10));
      expect($(".mod-dragghost")).not.toBeNull();
      act(() => {
        a.dispatchEvent(
          new PointerEvent("pointercancel", { pointerId: 4, bubbles: true, cancelable: true }),
        );
      });
      expect(host.querySelector(".mod-dragghost")).toBeNull();
      touch(body, "touchstart", [finger(1, 300)]);
      expect(touch(body, "touchmove", [finger(1, 240)])).toBe(false);
    });

    it("dropped on a slot that refuses, on another machine slot, or outside, nothing is sent", () => {
      const { m, machine } = open("smelter", [["iron-ore", 5]]);
      feed(machine, slots({ r: "iron-plate", in: [1], out: 2, st: "working" }));
      const before = m.act.mock.calls.length;
      dragTo(slot(0), cell(SLOT_OUT));
      dragTo(slot(0), cell(3));
      dragTo(cell(SLOT_OUT), cell(0));
      dragTo(cell(SLOT_OUT), document.body);
      expect(m.act.mock.calls).toHaveLength(before);
    });
  });

  it("Close, E and the head's button close it and send closeInv; Back and Escape go back first", () => {
    const { m, machine } = open("smelter");
    feed(machine, slots());
    expect(panel().dataset.view).toBe("recipes");
    // In the recipe list Escape goes back first, then closes.
    esc();
    expect(panel().dataset.view).toBe("machine");
    expect(m.act).not.toHaveBeenCalledWith({ type: "closeInv" });
    esc();
    expect(host.querySelector(".mod-machine")).toBeNull();
    expect(m.act).toHaveBeenLastCalledWith({ type: "closeInv" });
    tapTile(m.rig, machine, 2);
    feed(machine, slots({ r: "brick", in: [0], st: "idle" }));
    click($(".mod-mclose"));
    expect(host.querySelector(".mod-machine")).toBeNull();
    expect(m.act).toHaveBeenLastCalledWith({ type: "closeInv" });
    tapTile(m.rig, machine, 3);
    feed(machine, slots({ r: "brick", in: [0], st: "idle" }));
    key("KeyE");
    expect(host.querySelector(".mod-machine")).toBeNull();
    // Back in the list: the Back button.
    tapTile(m.rig, machine, 4);
    feed(machine, slots({ r: "brick", in: [0], st: "idle" }));
    click($("button.mod-mbtn:not(.mod-mback)"));
    click($(".mod-mback"));
    expect(panel().dataset.view).toBe("machine");
  });

  it("closes without sending when the host closes the piece (out of reach, removed), and at the day's end", () => {
    const { m, machine } = open("smelter");
    feed(machine, slots({ r: "brick", in: [0], st: "idle" }));
    const sent = m.act.mock.calls.length;
    feed(machine, null);
    expect(host.querySelector(".mod-machine")).toBeNull();
    expect(m.act.mock.calls).toHaveLength(sent);
    // A piece of another building is ignored: it opens nothing.
    feed({ id: machine.id + 99, x: 1, y: 1 }, slots());
    expect(host.querySelector(".mod-machine")).toBeNull();
    // The day's end closes an open panel.
    tapTile(m.rig, machine, 2);
    feed(machine, slots({ r: "brick", in: [0], st: "idle" }));
    expect(host.querySelector(".mod-machine")).not.toBeNull();
    m.rig.state.phase = "shift";
    m.rig.state.earned = m.rig.state.quota;
    m.rig.head.reportId = m.rig.head.day;
    m.refresh();
    m.pump();
    expect(host.querySelector(".mod-machine")).toBeNull();
  });

  it("a piece still on its way after Close opens nothing", () => {
    const { m, machine } = open("smelter");
    esc();
    expect(host.querySelector(".mod-machine")).toBeNull();
    feed(machine, slots({ r: "brick", in: [0], st: "idle" }));
    expect(host.querySelector(".mod-machine")).toBeNull();
    expect(m.act).toHaveBeenLastCalledWith({ type: "closeInv" });
  });

  it("a late refusal of an earlier ask does not close the panel after the same machine was asked for again", async () => {
    type Answer = { outcome: "accepted" | "refused"; message?: string };
    let late: (a: Answer) => void = () => {};
    let asks = 0;
    const respond = (a: Action): Promise<Answer> => {
      if (a.type !== "openMachine") return Promise.resolve({ outcome: "accepted" });
      // The first ask's verdict waits; the second is accepted at once.
      return ++asks === 1
        ? new Promise<Answer>((r) => (late = r))
        : Promise.resolve({ outcome: "accepted" });
    };
    const w = withMachine("smelter");
    const m = mount(1, { rig: w.rig, respond });
    tapTile(w.rig, w.machine);
    feed(w.machine, slots({ r: "iron-plate", in: [1], st: "idle" }));
    resetArea(m.cache);
    m.pump(3);
    expect(asks).toBe(2);
    await act(async () => late({ outcome: "refused", message: "Too late" }));
    // The note is shown, the panel stays: the second ask is the one that counts.
    expect($(".mod-note").textContent).toBe("Too late");
    expect(panel()).not.toBeNull();
    expect(m.act).not.toHaveBeenCalledWith({ type: "closeInv" });
  });

  it("a new stream asks for the open machine again, once, and after Close it asks for nothing", () => {
    const { m, machine } = open("smelter");
    feed(machine, slots({ r: "brick", in: [0], st: "idle" }));
    m.act.mockClear();
    m.pump(3);
    expect(m.act).not.toHaveBeenCalled();
    resetArea(m.cache);
    m.pump(3);
    expect(m.act.mock.calls).toEqual([
      [{ type: "openMachine", x: machine.x, y: machine.y, id: machine.id }],
    ]);
    esc();
    m.act.mockClear();
    resetArea(m.cache);
    m.pump(3);
    expect(m.act).not.toHaveBeenCalled();
  });

  describe("another player's items and the panel replace each other (finding 3)", () => {
    const tapOnPlayer = (m: Mounted, id = 1) => {
      const me = m.rig.head.players[m.rig.ids[0] as string] as { x: number; y: number };
      const p = m.rig.head.players[m.rig.ids[1] as string] as { x: number; y: number };
      const feet = toScreen({ x: me.x, y: me.y, zoom: 1, w: W, h: WORLD_H }, p.x, p.y);
      pointer($(".mod-canvas"), "pointerdown", id, feet.x, feet.y - 22);
      pointer($(".mod-canvas"), "pointerup", id, feet.x + 1, feet.y - 21);
    };
    /** Their items as the owner's piece brings them. */
    const theirs = (m: Mounted, n: number) => {
      const s = Array.from({ length: 15 }, () => null) as ({ item: string; n: number } | null)[];
      s[2] = { item: "wood", n };
      applyArea(m.cache, { k: "inv", who: m.rig.ids[1], s });
      m.pump();
    };
    const setup = (options: Parameters<typeof mount>[1] = {}) => {
      const w = withMachine("smelter", [], 2, 2);
      const me = w.rig.state.players[w.rig.ids[0] as string] as { x: number; y: number };
      w.rig.place(1, me.x, me.y + 1.5);
      return { ...w, me, m: mount(2, { rig: w.rig, ...options }) };
    };

    it("a new stream asks for their open items again, once, and after Close it asks for nothing", () => {
      const { m } = setup();
      tapOnPlayer(m);
      theirs(m, 3);
      m.act.mockClear();
      resetArea(m.cache);
      m.pump(3);
      expect(m.act.mock.calls).toEqual([[{ type: "openInv", player: m.rig.ids[1] }]]);
      click($(".mod-others button"));
      m.act.mockClear();
      resetArea(m.cache);
      m.pump(3);
      expect(m.act).not.toHaveBeenCalled();
    });

    it("while input is off the ask for their items waits for it, and goes out once", () => {
      const input = { on: true };
      const { m } = setup({ input });
      tapOnPlayer(m);
      theirs(m, 3);
      input.on = false;
      m.refresh();
      m.act.mockClear();
      resetArea(m.cache);
      m.pump(3);
      expect(m.act).not.toHaveBeenCalled();
      input.on = true;
      m.refresh();
      m.pump();
      expect(m.act.mock.calls).toEqual([[{ type: "openInv", player: m.rig.ids[1] }]]);
      m.refresh();
      m.pump();
      expect(m.act).toHaveBeenCalledTimes(1);
    });

    it("when the host closes their items the wish goes, so a new stream does not ask again", () => {
      const { m } = setup();
      tapOnPlayer(m);
      theirs(m, 3);
      // A late close of someone else leaves the wish alone.
      applyArea(m.cache, { k: "inv", who: m.rig.ids[0], s: null });
      expect(m.cache.wantInv).toBe(m.rig.ids[1]);
      expect($(".mod-others")).not.toBeNull();
      applyArea(m.cache, { k: "inv", who: m.rig.ids[1], s: null });
      m.pump();
      expect(host.querySelector(".mod-others")).toBeNull();
      expect(m.cache.wantInv).toBeNull();
      m.act.mockClear();
      resetArea(m.cache);
      m.pump(3);
      expect(m.act).not.toHaveBeenCalled();
    });

    it("a day that ends before their first piece came leaves no wish for the next day", () => {
      const { m } = setup();
      tapOnPlayer(m);
      expect(m.cache.wantInv).toBe(m.rig.ids[1]);
      m.rig.state.phase = "shift";
      m.rig.state.earned = m.rig.state.quota;
      m.rig.head.reportId = m.rig.head.day;
      m.refresh();
      m.pump();
      expect(m.cache.wantInv).toBeNull();
    });

    /** The day ends under the page's eyes. */
    const endDay = (m: Mounted) => {
      m.rig.state.phase = "shift";
      m.rig.state.earned = m.rig.state.quota;
      m.rig.head.reportId = m.rig.head.day;
      m.refresh();
      m.pump();
    };

    it("a day that ends with their items open tells the owner once, so it stops sending them (3B)", () => {
      const { m } = setup();
      tapOnPlayer(m);
      theirs(m, 3);
      expect($(".mod-others")).not.toBeNull();
      m.act.mockClear();
      endDay(m);
      expect(host.querySelector(".mod-others")).toBeNull();
      expect(m.act.mock.calls).toEqual([[{ type: "closeInv" }]]);
      m.refresh();
      m.pump(3);
      expect(m.act).toHaveBeenCalledTimes(1);
    });

    it("a day that ends with their items only wanted tells the owner once too (3B)", () => {
      const { m } = setup();
      tapOnPlayer(m);
      expect(m.cache.wantInv).toBe(m.rig.ids[1]);
      m.act.mockClear();
      endDay(m);
      expect(m.act.mock.calls).toEqual([[{ type: "closeInv" }]]);
      m.refresh();
      m.pump(3);
      expect(m.act).toHaveBeenCalledTimes(1);
    });

    it("closing a panel while input is off owes the close, and it goes out once when input is back", () => {
      const input = { on: true };
      const { m, machine } = setup({ input });
      tapTile(m.rig, machine);
      feed(machine, slots({ r: "iron-plate", in: [1], st: "idle" }));
      input.on = false;
      m.refresh();
      m.pump();
      m.act.mockClear();
      esc();
      expect(host.querySelector(".mod-machine")).toBeNull();
      expect(m.act).not.toHaveBeenCalled();
      input.on = true;
      m.refresh();
      m.pump();
      expect(m.act.mock.calls).toEqual([[{ type: "closeInv" }]]);
      m.refresh();
      m.pump();
      expect(m.act).toHaveBeenCalledTimes(1);
    });

    it("closing their items while input is off owes the close, unless something opens meanwhile", () => {
      const input = { on: true };
      const { m, machine } = setup({ input });
      tapOnPlayer(m);
      theirs(m, 3);
      input.on = false;
      m.refresh();
      m.pump();
      m.act.mockClear();
      click($(".mod-others-close"));
      expect(m.act).not.toHaveBeenCalled();
      // The machine is opened before input is back: only its open goes out.
      tapTile(m.rig, machine, 2);
      expect(m.act).not.toHaveBeenCalled();
      input.on = true;
      m.refresh();
      m.pump();
      expect(m.act.mock.calls).toEqual([
        [{ type: "openMachine", x: machine.x, y: machine.y, id: machine.id }],
      ]);
    });

    it("out of reach, a tap on a player says Too far away and leaves the open panel alone", () => {
      const { m, machine, me } = setup();
      tapTile(m.rig, machine);
      feed(machine, slots({ r: "iron-plate", in: [1], st: "idle" }));
      m.rig.place(1, me.x, me.y + 7.5);
      m.refresh();
      m.pump();
      m.act.mockClear();
      tapOnPlayer(m, 2);
      expect($(".mod-note").textContent).toBe(M.tooFar);
      expect(panel()).not.toBeNull();
      expect(m.act).not.toHaveBeenCalled();
    });

    it("while reconnecting a tap on a player closes nothing and asks nothing", () => {
      const input = { on: true };
      const { m, machine } = setup({ input });
      tapTile(m.rig, machine);
      feed(machine, slots({ r: "iron-plate", in: [1], st: "idle" }));
      input.on = false;
      m.refresh();
      m.pump();
      m.act.mockClear();
      tapOnPlayer(m, 2);
      expect(panel()).not.toBeNull();
      expect(m.act).not.toHaveBeenCalled();
    });

    it("a refusal from the host shows its note and leaves nothing half open", async () => {
      const refuse = {
        respond: async (a: Action) =>
          a.type === "openInv"
            ? { outcome: "refused" as const, message: "Not a player" }
            : { outcome: "accepted" as const },
      };
      const { m, machine } = setup(refuse);
      tapTile(m.rig, machine);
      feed(machine, slots({ r: "iron-plate", in: [1], st: "idle" }));
      tapOnPlayer(m, 2);
      await act(async () => {});
      expect($(".mod-note").textContent).toBe("Not a player");
      expect(host.querySelector(".mod-machine")).toBeNull();
      expect(host.querySelector(".mod-others")).toBeNull();
      expect(m.cache.wantInv).toBeNull();
      expect(m.act).toHaveBeenLastCalledWith({ type: "closeInv" });
    });

    it("a piece of their items still on its way when a machine is tapped open does not close the panel", () => {
      const { m, machine } = setup();
      tapOnPlayer(m);
      expect(m.act).toHaveBeenCalledWith({ type: "openInv", player: m.rig.ids[1] });
      tapTile(m.rig, machine, 2);
      expect(panel()).not.toBeNull();
      theirs(m, 3);
      feed(machine, slots({ r: "iron-plate", in: [1], st: "idle" }));
      expect(host.querySelector(".mod-others")).toBeNull();
      expect(openedInventory(m.cache)).toBeNull();
      expect(panel().dataset.view).toBe("machine");
      expect(m.act).not.toHaveBeenCalledWith({ type: "closeInv" });
    });

    it("opening their items replaces an open machine, and their piece then shows", () => {
      const { m, machine } = setup();
      tapTile(m.rig, machine);
      feed(machine, slots({ r: "iron-plate", in: [1], st: "idle" }));
      expect(panel()).not.toBeNull();
      tapOnPlayer(m, 2);
      expect(host.querySelector(".mod-machine")).toBeNull();
      expect(m.act).toHaveBeenLastCalledWith({ type: "openInv", player: m.rig.ids[1] });
      theirs(m, 3);
      expect($(".mod-others").getAttribute("aria-label")).toBe("Bo's items");
      // The machine's own piece, late, opens nothing now.
      feed(machine, slots({ r: "iron-plate", in: [1], st: "idle" }));
      expect(host.querySelector(".mod-machine")).toBeNull();
    });
  });

  it("a hotbar tap with the panel open picks the item and never starts a ghost", () => {
    const w = withMachine("smelter", [["belt", 3]]);
    const r = w.rig;
    const m = mount(1, { rig: r });
    tapTile(r, w.machine);
    feed(w.machine, slots({ r: "brick", in: [0], st: "idle" }));
    click(slot(0));
    expect(slot(0).dataset.picked).toBe("true");
    expect(host.querySelector(".mod-buildbar")).toBeNull();
    // Closing the panel did not leave the belt held either.
    esc();
    m.pump();
    expect(host.querySelector(".mod-buildbar")).toBeNull();
    expect(slot(0).getAttribute("aria-pressed")).toBe("false");
  });

  it("with a building in hand, a tap on the machine's own tile opens it; a tap beside it places the ghost", () => {
    const w = withMachine("smelter", [["belt", 3]]);
    const m = mount(1, { rig: w.rig });
    click(slot(0));
    m.pump();
    expect($(".mod-confirm")).not.toBeNull();
    // Next to the machine: the ghost's.
    tapTile(w.rig, { x: w.machine.x, y: w.machine.y + 3 });
    expect(m.act).not.toHaveBeenCalledWith(expect.objectContaining({ type: "openMachine" }));
    expect(host.querySelector(".mod-machine")).toBeNull();
    // On the machine itself: its panel. The second tile of the 2 x 2 counts too.
    tapTile(w.rig, { x: w.machine.x + 1, y: w.machine.y + 1 }, 2);
    expect(m.act).toHaveBeenCalledWith({
      type: "openMachine",
      x: w.machine.x,
      y: w.machine.y,
      id: w.machine.id,
    });
    expect(host.querySelector(".mod-machine")).not.toBeNull();
  });

  it("a touch on a machine beside the ghost taps the machine: the ghost's drag area leaves out its tiles", () => {
    // The belt's ghost stands two tiles ahead; the machine starts on the next tile, inside the
    // one-tile drag area around the ghost.
    const w = withMachine("smelter", [["belt", 3]], 3);
    const m = mount(1, { rig: w.rig });
    click(slot(0));
    m.pump();
    tapTile(w.rig, w.machine);
    expect(m.act).toHaveBeenCalledWith({
      type: "openMachine",
      x: w.machine.x,
      y: w.machine.y,
      id: w.machine.id,
    });
    expect(host.querySelector(".mod-machine")).not.toBeNull();
  });
});

describe("Board: planting by tap (3B)", () => {
  /** A sapling held in slot 0, the player on bare ground, and the tile two to the east of them. */
  function holding() {
    const rig = createRig(1);
    rig.give(0, "sapling", 3);
    const at = standBeforeRun(rig, 2);
    const tile = { x: at.x + 2, y: at.y };
    return { rig, tile, next: { x: at.x + 3, y: at.y } };
  }
  /** Taps the tile with the camera on the player: a touch down and up on its middle. */
  const tapAt = (rig: Rig, tile: { x: number; y: number }, id = 1) => {
    const canvas = $(".mod-canvas");
    const at = over(rig, tile);
    pointer(canvas, "pointerdown", id, at.x, at.y);
    pointer(canvas, "pointerup", id, at.x, at.y);
  };
  const set = (rig: Rig, tile: { x: number; y: number }, v: 0 | 1) => {
    const { key, index } = locate(tile.x, tile.y);
    const delta = deltaOf(rig.world, key);
    delta.trees = { ...delta.trees, [index]: v };
  };
  const planted = (m: Mounted) => m.act.mock.calls.filter(([a]) => a.type === "plant");

  it("a tap on bare ground plants from the held slot, and a stump is bare ground", () => {
    const { rig, tile, next } = holding();
    set(rig, next, 0);
    const m = mount(1, { rig });
    click(slot(0));
    tapAt(rig, tile);
    expect(m.act).toHaveBeenCalledTimes(1);
    expect(m.act).toHaveBeenCalledWith({ type: "plant", slot: 0, x: tile.x, y: tile.y });
    tapAt(rig, next, 2);
    expect(m.act).toHaveBeenLastCalledWith({ type: "plant", slot: 0, x: next.x, y: next.y });
  });

  it("nothing is planted with nothing held, with the sheet open, or with another item held", () => {
    const { rig, tile } = holding();
    rig.give(0, "wood", 2);
    const m = mount(1, { rig });
    tapAt(rig, tile);
    expect(m.act).not.toHaveBeenCalled();
    click(slot(1));
    tapAt(rig, tile, 2);
    expect(m.act).not.toHaveBeenCalled();
    click(slot(0));
    click($(".mod-invbtn"));
    tapAt(rig, tile, 3);
    expect(planted(m)).toHaveLength(0);
  });

  it("the pit sells what is held: a sapling is not planted in it", () => {
    const rig = createRig(1);
    rig.give(0, "sapling", 3);
    const c = pitCentre(rig.state.settings.side);
    const m = mount(1, { rig });
    click(slot(0));
    tapAt(rig, { x: c, y: c });
    expect(m.act).toHaveBeenCalledTimes(1);
    expect(m.act).toHaveBeenCalledWith({ type: "sell", slot: 0 });
  });

  it("a belt is not ground (it says so), a full tree and a young tree are work", async () => {
    const { rig, tile, next } = holding();
    rig.put("belt", tile.x, tile.y, 0);
    set(rig, next, 1);
    const young = { x: next.x + 1, y: next.y };
    plantTree(rig.world, young.x, young.y, GROW_TICKS);
    const m = mount(1, { rig });
    click(slot(0));
    sound.api.ui.mockClear();
    tapAt(rig, tile);
    await act(async () => {});
    expect(m.act).not.toHaveBeenCalled();
    expect($('[role="status"]').textContent).toBe(M.cannotPlantThere);
    expect(sound.api.ui.mock.calls).toEqual([["refused"]]);
    tapAt(rig, next, 2);
    expect(m.act).toHaveBeenLastCalledWith({ type: "work", x: next.x, y: next.y });
    // The tile is a young tree by what the page holds: the host will say it is still growing.
    tapAt(rig, young, 3);
    expect(m.act).toHaveBeenLastCalledWith({ type: "work", x: young.x, y: young.y });
    expect(planted(m)).toHaveLength(0);
  });

  it("ore is work, whether or not its pebble is drawn", () => {
    const rig = createRig(1);
    rig.give(0, "sapling", 3);
    // A tile whose picture has no pebble (`H(x, y, 11)` of 0.5 or more) is still ore.
    const ore = rig.find((t, x, y) => t.ore !== null && H(x, y, 11) >= 0.5) as {
      x: number;
      y: number;
    };
    rig.place(0, ore.x + 0.5, ore.y + 1.3);
    const m = mount(1, { rig });
    click(slot(0));
    tapAt(rig, ore);
    expect(m.act).toHaveBeenCalledTimes(1);
    expect(m.act).toHaveBeenCalledWith({ type: "work", x: ore.x, y: ore.y });
  });

  it("water and rock are asked of the host, whose refusal says why", async () => {
    const { rig, tile } = holding();
    const m = mount(1, { rig, answer: { outcome: "refused", message: M.cannotPlantThere } });
    click(slot(0));
    tapAt(rig, tile);
    await act(async () => {});
    expect(planted(m)).toHaveLength(1);
    expect($('[role="status"]').textContent).toBe(M.cannotPlantThere);
  });

  it("one plant per tile is on its way: a second tap waits for the answer", async () => {
    const { rig, tile, next } = holding();
    const answers: ((v: { outcome: "accepted" }) => void)[] = [];
    const m = mount(1, {
      rig,
      respond: () => new Promise((resolve) => answers.push(resolve)),
    });
    click(slot(0));
    tapAt(rig, tile);
    tapAt(rig, tile, 2);
    expect(planted(m)).toHaveLength(1);
    // Another tile is its own.
    tapAt(rig, next, 3);
    expect(planted(m)).toHaveLength(2);
    await act(async () => {
      for (const answer of answers) answer({ outcome: "accepted" });
    });
    tapAt(rig, tile, 4);
    expect(planted(m)).toHaveLength(3);
  });
});

describe("Board: the tip of a tool and of a sapling (3B)", () => {
  it("names what each does on a line under the name, and nothing under plain items", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const rig = createRig(1);
    rig.give(0, "axe", 1);
    rig.give(0, "pickaxe", 1);
    rig.give(0, "sapling", 4);
    rig.give(0, "wood", 3);
    mount(1, { rig });
    const hint = (i: number): string | null => {
      click(slot(i));
      return host.querySelector(".mod-tip-hint")?.textContent ?? null;
    };
    expect(hint(0)).toBe(`Chops ${TUNING.toolSpeed}x faster`);
    expect(hint(1)).toBe(`Mines ${TUNING.toolSpeed}x faster`);
    expect(hint(2)).toBe("Tap the ground to plant");
    expect($(".mod-tip-name").textContent).toBe("Sapling ×4");
    expect(hint(3)).toBeNull();
    expect($(".mod-tip-name").textContent).toBe("Wood ×3");
  });
});

describe("Board: the tools spot and the tool recipes (d344)", () => {
  it("shows starter and upgraded tools in the Items view, and an owned recipe says so", () => {
    const rig = createRig(1);
    const me = rig.head.players[rig.ids[0] as string];
    if (me) me.pickaxe = true;
    rig.give(0, "plank", 4);
    rig.give(0, "iron-plate", 3);
    mount(1, { rig });
    click($('button[aria-label="Open inventory"]'));
    const tool = (name: string) => $(`.mod-tool[data-tool="${name}"]`);
    expect(tool("axe").getAttribute("aria-label")).toBe(
      `Axe, starter. Craft the iron one: chops ${TUNING.toolSpeed}x faster`,
    );
    expect(tool("pickaxe").getAttribute("aria-label")).toBe(
      `Pickaxe, upgraded. Mines ${TUNING.toolSpeed}x faster`,
    );
    // no hover only: a tap shows the tip too
    click(tool("axe"));
    expect(tool("axe").dataset.tip).toBeDefined();
    click([...host.querySelectorAll<HTMLButtonElement>(".mod-tab")][1] as HTMLButtonElement);
    const row = $('[data-recipe="pickaxe"]');
    expect(row.getAttribute("aria-label")).toBe("Make Pickaxe. Owned");
    expect(row.getAttribute("aria-disabled")).toBe("true");
    expect(row.querySelector(".mod-need")).toBeNull();
    expect($('[data-recipe="axe"]').dataset.had).toBeUndefined();
  });
});

// --- step 4: sound ---------------------------------------------------------------------------------

describe("Board: sound (step 4)", () => {
  const { frame, ui, sent, answered } = sound.api;
  /** The facts the board gave the sound on its newest frame. */
  const facts = (): Record<string, unknown> => {
    const call = frame.mock.calls[frame.mock.calls.length - 1];
    if (!call) throw new Error("no frame call");
    return call[0] as Record<string, unknown>;
  };
  const uiNames = (): unknown[] => ui.mock.calls.map((c) => c[0]);

  it("makes the hook with the room's chat, your id and the relay's clock", () => {
    const rig = createRig(1);
    mount(1, { rig });
    const [chat, me, now] = sound.args[0] as [unknown, unknown, unknown];
    expect(chat).toBeUndefined();
    expect(me).toBe(rig.ids[0]);
    expect(typeof now).toBe("function");
  });

  it("one frame call at the end of each frame, with what the frame settled", () => {
    const m = mount(1);
    frame.mockClear();
    m.pump(3);
    expect(frame).toHaveBeenCalledTimes(3);
    expect(facts()).toMatchObject({
      seat: 0,
      restored: false,
      open: 0,
      rate: 1,
      push: { x: 0, y: 0 },
    });
    const f = facts() as unknown as {
      head: Head;
      cache: AreaCache;
      scene: { seat: number }[];
      drawn: unknown;
    };
    expect(f.head.phase).toBe("day");
    expect(f.cache).toBe(m.cache);
    expect(f.scene.map((s) => s.seat)).toEqual([0]);
    expect(f.drawn).not.toBeNull();
  });

  it("the round's phase goes to the hook, not through the frames: the end is heard from the shell", () => {
    const options: { phase: "playing" | "ended" } = { phase: "playing" };
    const m = mount(1, options);
    const last = (): unknown => (sound.args[sound.args.length - 1] as unknown[])[3];
    expect(last()).toBe("playing");
    expect(facts()).not.toHaveProperty("round");
    // The round ends while the board is up.
    options.phase = "ended";
    m.refresh();
    m.pump();
    expect(last()).toBe("ended");
    expect(facts()).not.toHaveProperty("round");
    act(() => root.render(null));
    // A board that comes up on the results is told "ended" from its first render.
    sound.args.length = 0;
    mount(1, { phase: "ended" });
    expect((sound.args[0] as unknown[])[3]).toBe("ended");
    act(() => root.render(null));
  });

  it("a movement key reaches the frame", () => {
    const walker = mount(1);
    key("KeyD");
    walker.pump();
    expect(facts().push).toMatchObject({ x: expect.any(Number), y: expect.any(Number) });
    expect(facts().push).not.toEqual({ x: 0, y: 0 });
    key("KeyD", "keyup");
    walker.pump();
    expect(facts().push).toEqual({ x: 0, y: 0 });
  });

  it("every action is sent before it is answered: a move", async () => {
    const rig = createRig(1);
    rig.give(0, "wood", 3);
    mount(1, { rig });
    click($('button[aria-label="Open inventory"]'));
    click(slot(0));
    expect(sent).not.toHaveBeenCalled();
    await act(async () => {
      slot(7).click();
    });
    const move = { type: "move", from: 0, to: 7 };
    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent).toHaveBeenCalledWith(move);
    expect(answered).toHaveBeenCalledTimes(1);
    expect(answered).toHaveBeenCalledWith(move, "accepted");
    expect(
      (sent.mock.invocationCallOrder[0] ?? 0) < (answered.mock.invocationCallOrder[0] ?? 0),
    ).toBe(true);
  });

  it("a refusal is answered once as refused, and the page adds no second sound of its own", async () => {
    const rig = createRig(1);
    rig.give(0, "wood", 3);
    mount(1, { rig, answer: { outcome: "refused", message: "Too far away." } });
    click($('button[aria-label="Open inventory"]'));
    click(slot(0));
    ui.mockClear();
    await act(async () => {
      slot(7).click();
    });
    expect(answered).toHaveBeenCalledWith({ type: "move", from: 0, to: 7 }, "refused");
    expect($(".mod-note").textContent).toBe("Too far away.");
    expect(ui).not.toHaveBeenCalled();
  });

  it("an action whose session closed is answered as cancelled", async () => {
    const rig = createRig(1);
    rig.give(0, "wood", 3);
    mount(1, {
      rig,
      respond: () => Promise.reject(new Error("closed")),
    });
    click($('button[aria-label="Open inventory"]'));
    click(slot(0));
    await act(async () => {
      slot(7).click();
    });
    expect(answered).toHaveBeenCalledWith({ type: "move", from: 0, to: 7 }, "cancelled");
  });

  it("an ask the owner waits for (Go on) is sent and answered too", async () => {
    const rig = createRig(2);
    rig.state.waiting = true;
    mount(2, { rig });
    const goOn = [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
      b.textContent?.startsWith("Go on"),
    );
    await act(async () => {
      goOn?.click();
    });
    expect(sent).toHaveBeenCalledWith({ type: "goOn" });
    expect(answered).toHaveBeenCalledWith({ type: "goOn" }, "accepted");
  });

  it("a tap on another player: openInv is sent and answered", async () => {
    const rig = createRig(2);
    const flat = rig.find((t) => t.ground === 0 && t.ore === null && !t.tree) as {
      x: number;
      y: number;
    };
    rig.place(0, flat.x + 0.5, flat.y + 0.5);
    rig.place(1, flat.x + 1.5, flat.y + 0.5);
    mount(2, { rig });
    const me = rig.head.players[rig.ids[0] as string] as { x: number; y: number };
    const p = rig.head.players[rig.ids[1] as string] as { x: number; y: number };
    const feet = toScreen({ x: me.x, y: me.y, zoom: 1, w: W, h: WORLD_H }, p.x, p.y);
    pointer($(".mod-canvas"), "pointerdown", 1, feet.x, feet.y - 22);
    await act(async () => {
      $(".mod-canvas").dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 1,
          pointerType: "touch",
          clientX: feet.x + 1,
          clientY: feet.y - 21,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    const open = { type: "openInv", player: rig.ids[1] };
    expect(sent).toHaveBeenCalledWith(open);
    expect(answered).toHaveBeenCalledWith(open, "accepted");
  });

  it("a confirmed build whose session closed is answered as cancelled", async () => {
    const rig = createRig(1);
    const at = standBeforeRun(rig, 1);
    rig.give(0, "belt", 3);
    const m = mount(1, { rig, respond: () => Promise.reject(new Error("closed")) });
    click(slot(0));
    m.pump();
    await act(async () => {
      $(".mod-confirm").click();
    });
    const place = { type: "place", slot: 0, item: "belt", x: at.x + 2, y: at.y, rot: 0 };
    expect(sent).toHaveBeenCalledWith(place);
    expect(answered).toHaveBeenCalledTimes(1);
    expect(answered).toHaveBeenCalledWith(place, "cancelled");
  });

  it("a belt placed is sent and answered; one that turns a belt says so", async () => {
    const rig = createRig(1);
    const at = standBeforeRun(rig, 1);
    rig.give(0, "belt", 3);
    const m = mount(1, { rig });
    click(slot(0));
    m.pump();
    await act(async () => {
      $(".mod-confirm").click();
    });
    const place = { type: "place", slot: 0, item: "belt", x: at.x + 2, y: at.y, rot: 0 };
    expect(sent).toHaveBeenCalledWith(place);
    expect(answered).toHaveBeenCalledWith(place, "accepted", undefined);

    // A belt there already, pointing another way: the same ghost turns it.
    sent.mockClear();
    answered.mockClear();
    rig.put("belt", at.x + 2, at.y, 1);
    m.refresh();
    m.pump();
    await act(async () => {
      $(".mod-confirm").click();
    });
    expect(sent).toHaveBeenCalledWith(place);
    expect(answered).toHaveBeenCalledWith(place, "accepted", { turned: true });
  });

  it("a refused place in a line is answered as refused and the rest is not sent", async () => {
    const rig = createRig(1);
    standBeforeRun(rig, 1);
    rig.give(0, "belt", 3);
    const m = mount(1, { rig, answer: { outcome: "refused", message: "You cannot build there." } });
    click(slot(0));
    m.pump();
    ui.mockClear();
    await act(async () => {
      $(".mod-confirm").click();
    });
    expect(sent).toHaveBeenCalledTimes(1);
    expect(answered).toHaveBeenCalledTimes(1);
    expect((answered.mock.calls[0] as unknown[])[1]).toBe("refused");
    expect(ui).not.toHaveBeenCalled();
  });

  it("the page's own sounds: a slot tapped that sends nothing, the ghost turned", () => {
    const rig = createRig(1);
    standBeforeRun(rig, 1);
    rig.give(0, "wood", 3);
    rig.give(0, "belt", 3);
    const m = mount(1, { rig });
    click(slot(0));
    expect(uiNames()).toEqual(["select"]);
    click(slot(1));
    m.pump();
    expect(uiNames()).toEqual(["select", "select"]);
    ui.mockClear();
    // A belt in hand: the button and the key both turn the ghost.
    click($(".mod-turn"));
    key("KeyR");
    expect(uiNames()).toEqual(["turn", "turn"]);
    // Keys with nothing to turn make no sound.
    ui.mockClear();
    click(slot(1));
    m.pump();
    key("KeyR");
    expect(uiNames()).toEqual(["select"]);
  });

  it("a refusal of the page itself sounds once: confirm over the pit, with the note", () => {
    const rig = createRig(1);
    const c = pitCentre(rig.state.settings.side);
    rig.place(0, c - 2 + 0.5, c + 0.5);
    (rig.state.players[rig.ids[0] as string] as { face: number }).face = 0;
    rig.give(0, "belt", 3);
    const m = mount(1, { rig });
    click(slot(0));
    m.pump();
    ui.mockClear();
    click($(".mod-confirm"));
    expect(m.act).not.toHaveBeenCalled();
    expect($('[role="status"]').textContent).toBe("You cannot build there.");
    expect(uiNames()).toEqual(["refused"]);
    expect(sent).not.toHaveBeenCalled();
  });

  it("counts what is open: the sheet, the menu, both; none when the day ends", () => {
    const m = mount(1);
    m.pump();
    expect(facts().open).toBe(0);
    click($(".mod-invbtn"));
    m.pump();
    expect(facts().open).toBe(1);
    click($(".mod-menubtn"));
    m.pump();
    expect(facts().open).toBe(2);
    click($(".mod-invbtn"));
    m.pump();
    expect(facts().open).toBe(1);
    // The day ends under the page's eyes: nothing counts, and nothing of it is a sound.
    m.rig.state.phase = "shift";
    m.rig.head.reportId = m.rig.head.day;
    m.refresh();
    m.pump();
    expect(facts().open).toBe(0);
  });

  it("the swing is read on the time the renderer draws with (`drawAt`), each frame", () => {
    const m = mount(1);
    m.pump(3);
    const f = facts() as { drawAt: number };
    expect(Number.isFinite(f.drawAt)).toBe(true);
    expect(f.drawAt).toBe(drawn.nows.at(-1));
    // Every frame: what was drawn and what sounds share the clock.
    frame.mockClear();
    drawn.nows = [];
    m.pump(4);
    expect(frame.mock.calls.map((c) => (c[0] as { drawAt: number }).drawAt)).toEqual(drawn.nows);
  });

  it("the sound gets the rate the factory runs at: 0 for a wait, an owner who is away, an overlay, a day's end", () => {
    const advance = vi.spyOn(BeltRuns.prototype, "advance");
    const beltRate = (): unknown => advance.mock.calls.at(-1)?.[3];
    const input = { on: true };
    const overlay: { at: "reconnecting" | "waiting" | "switching-host" | null } = { at: null };
    const m = mount(2, { isOwner: false, input, overlay });
    const same = (rate: number): void => {
      expect(beltRate()).toBe(rate);
      expect(facts().rate).toBe(rate);
      expect(drawn.standing.at(-1)).toBe(rate === 0);
    };
    same(1);
    // The owner is away: the guest's input is off, no overlay.
    input.on = false;
    m.refresh();
    m.pump(2);
    same(0);
    input.on = true;
    m.refresh();
    m.pump();
    same(1);
    for (const kind of ["reconnecting", "waiting", "switching-host"] as const) {
      overlay.at = kind;
      m.refresh();
      m.pump(2);
      same(0);
      overlay.at = null;
      m.refresh();
      m.pump();
      same(1);
    }
    // The day ends.
    m.rig.state.phase = "shift";
    m.refresh();
    m.pump();
    same(0);
  });

  it("the price slip is up at a day's start and gone when it is closed", () => {
    const m = mount(1);
    m.pump();
    expect(facts().slip).toBe(true);
    click($(".mod-slip"));
    m.pump();
    expect(facts().slip).toBe(false);
  });

  it("the menu has a Sound section after Day, with the shared switch, for the owner and for a guest", () => {
    for (const isOwner of [true, false]) {
      const m = mount(1, { isOwner });
      m.pump();
      click($(".mod-menubtn"));
      const titles = [...host.querySelectorAll(".mod-menu .mod-section h3")].map(
        (h) => h.textContent,
      );
      expect(titles.slice(0, 2)).toEqual(["Day", "Sound"]);
      const toggle = $<HTMLInputElement>('.mod-menu .mod-menu-sound input[role="switch"]');
      expect(toggle.closest("label")?.textContent).toContain("Sound");
      act(() => root.render(null));
    }
  });

  it("the menu's switch is a 44 px target in the menu's skin", () => {
    const css = readFileSync(join(__dirname, "client", "mine-or-die.css"), "utf8");
    const rule = /\.mod-menu-sound \.switch \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(Number(/min-height:\s*(\d+)px/.exec(rule)?.[1])).toBeGreaterThanOrEqual(44);
    // Its text may wrap in the 320 px a small phone leaves it.
    expect(css).toMatch(/\.mod-menu-sound \.switch-text \{[^}]*min-width: 0/);
  });
});
