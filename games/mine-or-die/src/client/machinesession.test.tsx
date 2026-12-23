// @vitest-environment jsdom
/**
 * The machine panel over the real session (3A, review findings 2 and 4): the board is mounted on
 * the owner's own session of a started table, so the host's answers are the real ones (a refusal
 * is a real `notAMachine`). Nothing here mocks `act`. An owner restart is stood in for by handing
 * the board a new cache: the table cannot be made to replace its own. `board.test.tsx` has the
 * panel's screens with a made-up handle.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type AreaCache,
  cacheView,
  createAreaCache,
  openedInventory,
  openedMachine,
  resetArea,
  wantedInventory,
  wantedMachine,
} from "../area/guest";
import { openTable, type TableRig } from "../area/harness";
import { until } from "../area/scene";
import { Board, type BoardProps } from "../Board";
import { countItem } from "../inventory";
import { M } from "../messages";
import { rigFrom } from "../testing";
import type { MachineState } from "../types";
import { deltaOf, locate } from "../world";
import { invOf } from "../worldstate";
import { toScreen } from "./geometry";
import { createTileReader } from "./terrain";

vi.mock("@games/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@games/react")>()),
  useHideChat: () => {},
  useTestTools: () => null,
  useWorldSave: () => null,
}));

// The renderer is the real one; jsdom draws nothing, so a test that needs a picture under the
// finger puts it here.
const pictured = vi.hoisted(() => ({ list: [] as unknown[] }));
vi.mock("./render", async (importOriginal) => {
  const real = await importOriginal<typeof import("./render")>();
  return {
    ...real,
    createRenderer: (...args: Parameters<typeof real.createRenderer>) => {
      const renderer = real.createRenderer(...args);
      return {
        ...renderer,
        pickables: () =>
          pictured.list.length > 0 ? (pictured.list as never) : renderer.pickables(),
      };
    },
  };
});

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const W = 390;
const WORLD_H = 780;

let host: HTMLDivElement;
let root: Root;
let queue: FrameRequestCallback[] = [];
let clock = 0;

const box = (w: number, h: number): DOMRect =>
  ({ x: 0, y: 0, left: 0, top: 0, right: w, bottom: h, width: w, height: h }) as DOMRect;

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
    return this.classList.contains("mod-canvas") ? box(W, WORLD_H) : box(W, 844);
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const $ = <T extends Element = HTMLElement>(sel: string): T => {
  const el = host.querySelector<T>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
};
const panel = (): Element | null => host.querySelector(".mod-machine");

interface Spot {
  x: number;
  y: number;
}

/**
 * The owner's board on the owner's session of a one-seat table, with smelters standing west of the
 * owner (the pit is east of them), in reach and in the owner's chunks.
 */
async function boot(seats = 1, seat = 0) {
  const r = await openTable(seats, { side: 512 });
  const session = r.t.sessions[seat] as (typeof r.t.sessions)[number];
  const handle = session.attach();
  // Every action goes to the real session; the spy only counts them.
  const send = vi.spyOn(handle, "act");
  const rig = rigFrom(r.head(), r.world());
  const me = r.head().players[r.idOf(seat)] as Spot;
  const smelter = (dy: number) => {
    const at = { x: Math.floor(me.x) - 3, y: Math.floor(me.y) + dy };
    const building = rig.put("smelter", at.x, at.y, 0);
    Object.assign(rig.machineAt(at.x, at.y) as MachineState, { r: "iron-plate", in: [1], out: 3 });
    return { at, id: building.id };
  };
  // What the page holds after an owner restart: a new cache the session does not stream into (the
  // host's side stays the real one), and input that is off while it reconnects.
  const state: { cache: AreaCache | null; input: boolean } = { cache: null, input: true };
  const cache = (): AreaCache => state.cache ?? (session.area?.get() as AreaCache);
  const props = (): BoardProps => {
    const snap = session.getSnapshot();
    return {
      handle,
      view: { ...snap.view, inputEnabled: snap.view?.inputEnabled === true && state.input },
      me: snap.me,
      players: snap.players,
      config: snap.config,
      phase: "playing",
      isOwner: snap.isOwner,
      backToLobby: async () => {},
      leave: async () => {},
      serverNow: session.serverNow,
      areaCache: cache(),
      areaVersion: session.area?.version() ?? 0,
    } as unknown as BoardProps;
  };
  let shown = { cache: cache(), version: -1 };
  const show = (): void => {
    shown = { cache: cache(), version: session.area?.version() ?? 0 };
    act(() => root.render(<Board {...props()} />));
  };
  /** Time passes on the table; the board draws frames meanwhile and is rendered when its cache moved. */
  const pass = async (ms: number): Promise<void> => {
    for (let spent = 0; spent < ms; spent += 100) {
      await act(async () => {
        await r.t.advance(100);
        const waiting = queue.splice(0);
        clock += 16;
        for (const cb of waiting) cb(clock);
      });
      if (cache() !== shown.cache || (session.area?.version() ?? 0) !== shown.version) show();
    }
  };
  const tap = (tile: Spot): void => {
    const p = r.head().players[r.idOf(seat)] as Spot;
    const s = toScreen({ x: p.x, y: p.y, zoom: 1, w: W, h: WORLD_H }, tile.x + 0.5, tile.y + 0.5);
    for (const type of ["pointerdown", "pointerup"] as const) {
      act(() => {
        $(".mod-canvas").dispatchEvent(
          new PointerEvent(type, {
            pointerId: 1,
            pointerType: "touch",
            clientX: s.x,
            clientY: s.y,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
    }
  };
  /** A touch on the other seat's figure (its feet are at its position, the body above them). */
  const tapPlayer = (seat: number): void => {
    const p = r.head().players[r.idOf(0)] as Spot;
    const q = r.head().players[r.idOf(seat)] as Spot;
    const s = toScreen({ x: p.x, y: p.y, zoom: 1, w: W, h: WORLD_H }, q.x, q.y);
    for (const type of ["pointerdown", "pointerup"] as const) {
      act(() => {
        $(".mod-canvas").dispatchEvent(
          new PointerEvent(type, {
            pointerId: 1,
            pointerType: "touch",
            clientX: s.x,
            clientY: s.y - 22,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
    }
  };
  const swapCache = (): void => {
    state.cache = createAreaCache();
    show();
  };
  /** The page goes back to the session's own cache (the first one). */
  const swapBack = (): void => {
    state.cache = null;
    show();
  };
  const setInput = (on: boolean): void => {
    state.input = on;
    show();
  };
  const first = smelter(0);
  show();
  await pass(1_500);
  return {
    r,
    smelter,
    first,
    pass,
    tap,
    tapPlayer,
    cache,
    send,
    swapCache,
    swapBack,
    setInput,
    me: () => r.head().players[r.idOf(seat)] as Spot,
  };
}

/** The building at `at` is gone in the host's world; the page's copy of its chunk is not told yet. */
const removeBuilding = (r: TableRig, at: Spot): void => {
  const { key, index } = locate(at.x, at.y);
  const delta = deltaOf(r.world(), key);
  delete delta.b?.[index];
  delete delta.machine?.[index];
};

describe("a chest and a mine open the panel (d324)", () => {
  const click = (sel: string): void => {
    act(() => {
      $<HTMLButtonElement>(sel).click();
    });
  };
  const slot = (n: number): string => `.mod-machine [data-slot="${n}"]`;
  const hotbar = (n: number): string => `.mod-hotbar [data-slot="${n}"]`;

  /** A building two tiles west of the owner and two south: in reach, clear of the smelter. */
  async function withBuilding(kind: "chest" | "mine") {
    const b = await boot();
    const rig = rigFrom(b.r.head(), b.r.world());
    const at = { x: Math.floor(b.me().x) - 2, y: Math.floor(b.me().y) + 3 };
    rig.put(kind, at.x, at.y, 0);
    const mine = () => invOf(b.r.world(), b.r.idOf(0));
    const give = async (item: "stone" | "belt", n: number) => {
      rig.give(0, item, n);
      await b.pass(500);
    };
    await b.pass(500);
    return { ...b, rig, at, mine, give };
  }

  afterEach(() => {
    pictured.list = [];
  });

  it("a chest shows its 3 slots; an item goes in and comes out by tap", async () => {
    const b = await withBuilding("chest");
    await b.give("stone", 7);
    b.tap(b.at);
    await b.pass(500);
    expect($(".mod-machine").getAttribute("aria-label")).toBe("Chest panel");
    expect(host.querySelectorAll(".mod-mcell")).toHaveLength(3);
    expect(host.querySelector(".mod-mbtn")).toBeNull();
    expect(host.querySelector(".mod-status")).toBeNull();
    click(hotbar(0));
    click(slot(101));
    await b.pass(600);
    expect(b.rig.chestAt(b.at.x, b.at.y)?.[1]).toEqual({ item: "stone", n: 7 });
    expect($(slot(101)).getAttribute("aria-label")).toBe("Chest slot 2: Stone, 7");
    click(slot(101));
    await b.pass(600);
    expect(countItem(b.mine(), "stone")).toBe(7);
    expect($(slot(101)).getAttribute("aria-label")).toBe("Chest slot 2: empty");
  });

  it("a mine shows the ore it holds, take only", async () => {
    const b = await withBuilding("mine");
    const record = b.rig.mineAt(b.at.x, b.at.y) as NonNullable<ReturnType<typeof b.rig.mineAt>>;
    record.ore = "iron-ore";
    record.held = "iron-ore";
    b.tap(b.at);
    await b.pass(500);
    expect($(".mod-machine").getAttribute("aria-label")).toBe("Mine panel");
    expect(host.querySelectorAll(".mod-mcell")).toHaveLength(1);
    expect($(slot(100)).getAttribute("aria-label")).toBe("Ore: Iron ore, 1");
    click(slot(100));
    await b.pass(600);
    expect(record.held).toBeNull();
    expect(countItem(b.mine(), "iron-ore")).toBe(1);
    expect($(slot(100)).getAttribute("aria-label")).toBe("Ore: empty");
  });

  it("with a building held, a tap on a chest still opens it", async () => {
    const b = await withBuilding("chest");
    await b.give("belt", 5);
    click(hotbar(0));
    await b.pass(300);
    b.tap(b.at);
    await b.pass(500);
    expect(panel()?.getAttribute("aria-label")).toBe("Chest panel");
  });

  it("with a building held, a tap on a picture opens it only where the ghost cannot go", async () => {
    const b = await withBuilding("chest");
    await b.give("belt", 5);
    // No belt can go on an arm's tile, and an arm has no panel.
    const taken = { x: b.at.x, y: b.at.y - 1 };
    b.rig.put("arm", taken.x, taken.y, 0);
    await b.pass(500);
    click(hotbar(0));
    await b.pass(300);
    // As if the chest's picture stood over the whole screen.
    pictured.list = [
      {
        kind: "chest",
        tx: b.at.x,
        ty: b.at.y,
        x: -5_000,
        y: -5_000,
        zs: 1,
        sprite: { w: 10_000, h: 10_000, solid: () => true },
      },
    ];
    b.tap({ x: b.at.x + 2, y: b.at.y });
    await b.pass(500);
    expect(panel()).toBeNull();
    b.tap(taken);
    await b.pass(500);
    expect(panel()?.getAttribute("aria-label")).toBe("Chest panel");
  });
});

describe("an owner restart gives the page a new cache (finding 4)", () => {
  /** How many `openMachine` the board has sent through the real handle. */
  const asks = (b: Awaited<ReturnType<typeof boot>>): number =>
    b.send.mock.calls.filter(([a]) => a.type === "openMachine").length;

  it("the wanted machine is carried over and asked for again", async () => {
    const b = await boot();
    b.tap(b.first.at);
    await b.pass(500);
    expect(openedMachine(b.cache())?.s?.out).toBe(3);
    expect(asks(b)).toBe(1);
    const old = b.cache();
    b.swapCache();
    expect(b.cache()).not.toBe(old);
    expect(wantedMachine(b.cache())).toEqual({ id: b.first.id, ...b.first.at });
    expect(asks(b)).toBe(2);
    // The new cache has no slots yet (the test's stand-in is not streamed into): the panel waits.
    await b.pass(300);
    expect($(".mod-mhint").textContent).toBe("Opening…");
    expect(asks(b)).toBe(2);
    expect(panel()).not.toBeNull();
  }, 60_000);

  it("while input is off the ask waits for it, and goes out once", async () => {
    const b = await boot();
    b.tap(b.first.at);
    await b.pass(500);
    b.setInput(false);
    b.swapCache();
    expect(asks(b)).toBe(1);
    await b.pass(300);
    expect(asks(b)).toBe(1);
    expect(wantedMachine(b.cache())?.id).toBe(b.first.id);
    b.setInput(true);
    expect(asks(b)).toBe(2);
    await b.pass(300);
    b.setInput(false);
    b.setInput(true);
    expect(asks(b)).toBe(2);
    expect(panel()).not.toBeNull();
  }, 60_000);

  it("the old cache forgets what it was carried from: a second pass through it asks for nothing", async () => {
    const b = await boot();
    b.tap(b.first.at);
    await b.pass(500);
    const first = b.cache();
    b.swapCache();
    expect(wantedMachine(first)).toBeNull();
    expect(asks(b)).toBe(2);
    act(() => {
      $(".mod-mclose").click();
    });
    // Back to the first cache, and its stream restarts: the closed machine is not asked for.
    b.swapBack();
    expect(b.cache()).toBe(first);
    resetArea(first);
    await b.pass(300);
    expect(asks(b)).toBe(2);
    expect(panel()).toBeNull();
  }, 60_000);

  it("a panel closed while input was off asks for nothing when it comes back", async () => {
    const b = await boot();
    b.tap(b.first.at);
    await b.pass(500);
    b.setInput(false);
    b.swapCache();
    act(() => {
      $(".mod-mclose").click();
    });
    expect(wantedMachine(b.cache())).toBeNull();
    b.setInput(true);
    expect(asks(b)).toBe(1);
  }, 60_000);
});

describe("an owner restart and another player's open items", () => {
  const askedInv = (b: Awaited<ReturnType<typeof boot>>): number =>
    b.send.mock.calls.filter(([a]) => a.type === "openInv").length;

  it("the wanted player is carried over to the new cache and asked for again", async () => {
    const b = await boot(2);
    const who = b.r.idOf(1);
    b.tapPlayer(1);
    await b.pass(500);
    expect(askedInv(b)).toBe(1);
    expect(openedInventory(b.cache())?.who).toBe(who);
    b.swapCache();
    expect(wantedInventory(b.cache())).toBe(who);
    expect(askedInv(b)).toBe(2);
  }, 60_000);

  it("while input is off the ask waits for it, and goes out once", async () => {
    const b = await boot(2);
    b.tapPlayer(1);
    await b.pass(500);
    b.setInput(false);
    b.swapCache();
    expect(askedInv(b)).toBe(1);
    b.setInput(true);
    expect(askedInv(b)).toBe(2);
    b.setInput(false);
    b.setInput(true);
    expect(askedInv(b)).toBe(2);
  }, 60_000);
});

describe("the minimap and the panel", () => {
  // At 667 px the 640 px panel runs under the minimap (top right) and the map took the taps meant
  // for "Pick recipe" and Close. The panel has the room; the map steps aside and comes back.
  it("the minimap is gone while a panel is open and back after Close", async () => {
    const b = await boot();
    expect(host.querySelector(".mod-minimap")).not.toBeNull();
    b.tap(b.first.at);
    await b.pass(500);
    expect(panel()).not.toBeNull();
    expect(host.querySelector(".mod-minimap")).toBeNull();
    act(() => {
      $(".mod-mclose").click();
    });
    expect(panel()).toBeNull();
    expect(host.querySelector(".mod-minimap")).not.toBeNull();
  }, 60_000);
});

describe("planting by tap over the real session (3B)", () => {
  it("a guest holds a sapling, taps the ground, and both pages show the sprout", async () => {
    const b = await boot(2, 1);
    const id = b.r.idOf(1);
    invOf(b.r.world(), id)[0] = { item: "sapling", n: 3 };
    await b.pass(500);
    const me = b.me();
    const at = { x: Math.floor(me.x), y: Math.floor(me.y) + 2 };
    /** What a seat's page reads of the tile: the picture's tile, as the reader gives it. */
    const pageOf = (seat: number) => {
      const reader = createTileReader();
      const head = b.r.head();
      const cache = seat === 1 ? b.cache() : b.r.cacheOf(seat);
      reader.begin(cacheView(cache, head.seed, head.settings));
      return reader.tile(at.x, at.y, { ground: 0, ore: 0, tree: false, stump: false, young: 0 });
    };
    expect(pageOf(1)).toMatchObject({ tree: false, young: 0 });
    act(() => {
      $<HTMLButtonElement>('[data-slot="0"]').click();
    });
    b.tap(at);
    await b.pass(500);
    const planted = b.send.mock.calls.filter(([a]) => a.type === "plant");
    expect(planted).toEqual([[{ type: "plant", slot: 0, x: at.x, y: at.y }]]);
    expect($(".mod-note").textContent).toBe("");
    // The host planted it, took one sapling, and both pages hold a sprout on the tile.
    const { key, index } = locate(at.x, at.y);
    expect(b.r.world().chunks[key]?.trees?.[index]).toBe(2);
    expect(countItem(invOf(b.r.world(), id), "sapling")).toBe(2);
    await until(b.r, () => pageOf(1).young === 1 && pageOf(0).young === 1);
    expect(pageOf(1)).toMatchObject({ tree: false, young: 1 });
    expect(pageOf(0)).toMatchObject({ tree: false, young: 1 });
    // A second tap on the planted tile is work, and the host says why it does not happen.
    b.tap(at);
    await b.pass(300);
    expect($(".mod-note").textContent).toBe(M.stillGrowing);
  }, 60_000);
});

describe("a refused openMachine closes the panel (finding 2)", () => {
  it("a machine removed before the host heard the tap: the note says why and the panel closes", async () => {
    const b = await boot();
    removeBuilding(b.r, b.first.at);
    b.tap(b.first.at);
    expect(panel()).not.toBeNull();
    await b.pass(300);
    expect($(".mod-note").textContent).toBe(M.notAMachine);
    expect(panel()).toBeNull();
    expect(wantedMachine(b.cache())).toBeNull();
  }, 60_000);

  it("a machine replaced on the same tile before the page heard: the host refuses and the panel closes", async () => {
    const b = await boot();
    removeBuilding(b.r, b.first.at);
    const next = b.smelter(0);
    expect(next.id).not.toBe(b.first.id);
    b.tap(b.first.at);
    expect(panel()).not.toBeNull();
    await b.pass(300);
    expect($(".mod-note").textContent).toBe(M.machineReplaced);
    expect(panel()).toBeNull();
    expect(wantedMachine(b.cache())).toBeNull();
  }, 60_000);

  it("a reset that finds the machine gone does not leave the old slots standing", async () => {
    const b = await boot();
    b.tap(b.first.at);
    await b.pass(500);
    expect($(".mod-machine")).not.toBeNull();
    expect(openedMachine(b.cache())?.s?.out).toBe(3);
    // The stream restarts and the owner lost the seat's record (a reloaded world); the machine is
    // gone meanwhile. The page asks again (its `resets` moved) and is refused.
    removeBuilding(b.r, b.first.at);
    b.r.world().area.seats.delete(b.r.idOf(0));
    resetArea(b.cache());
    await b.pass(300);
    expect($(".mod-note").textContent).toBe(M.notAMachine);
    expect(panel()).toBeNull();
  }, 60_000);

  it("a refusal for a machine that is no longer the wanted one closes nothing", async () => {
    const b = await boot();
    const second = b.smelter(-2);
    await b.pass(500);
    removeBuilding(b.r, b.first.at);
    // The first tap is refused by the host, but the page has moved on to the second machine.
    b.tap(b.first.at);
    b.tap(second.at);
    await b.pass(500);
    expect(wantedMachine(b.cache())?.id).toBe(second.id);
    expect(panel()).not.toBeNull();
    expect(openedMachine(b.cache())?.id).toBe(second.id);
    expect(openedMachine(b.cache())?.s?.out).toBe(3);
  }, 60_000);
});
