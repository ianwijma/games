// @vitest-environment jsdom
import type { ChatChannel, SessionSnapshot } from "@games/game";
import type {
  AreaCacheReader,
  RealtimeBoardProps,
  RealtimeSession,
  RealtimeView,
} from "@games/realtime";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RealtimePlay } from "./RealtimePlay";
import type { RealtimeGameModule } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Cache {
  items: string[];
}

/** A board typed with the game's cache: it draws the items and the version it was given. */
function Board({
  areaCache,
  areaVersion,
}: RealtimeBoardProps<unknown, unknown, never, unknown, unknown, unknown, Cache>) {
  return (
    <p id="area">
      {areaCache === undefined ? "none" : areaCache.items.join(",")}|{String(areaVersion)}
    </p>
  );
}

const game = {
  kind: "realtime",
  definition: { id: "area-test" },
  title: "t",
  description: "d",
  Board,
  createWorker: () => new Worker("x"),
} as unknown as RealtimeGameModule<
  unknown,
  unknown,
  never,
  unknown,
  unknown,
  unknown,
  unknown,
  unknown,
  Cache
>;

/** An area reader the test moves by hand. */
function makeArea(cache: Cache | undefined) {
  let version = 0;
  const listeners = new Set<() => void>();
  const area: AreaCacheReader<Cache> = {
    get: () => cache,
    version: () => version,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  return {
    area,
    /** Installs an item in place (the cache keeps its identity) and signals the change. */
    install(item: string) {
      cache?.items.push(item);
      version++;
      for (const listener of [...listeners]) listener();
    },
    listeners,
  };
}

const noMessages: never[] = [];
const channel: ChatChannel = {
  send: () => "sent",
  getSnapshot: () => noMessages,
  subscribe: () => () => {},
};

function makeSession(area: AreaCacheReader<Cache> | undefined) {
  const handle = { setControls: vi.fn(), detach: vi.fn(), act: vi.fn(), frame: vi.fn() };
  return {
    chat: channel,
    serverNow: () => 0,
    attach: () => handle,
    backToLobby: () => Promise.resolve(),
    kept: { get: () => ({ state: "missing" }), keys: () => [] },
    area,
  } as unknown as RealtimeSession<unknown, unknown, never, unknown, unknown, unknown, Cache>;
}

const snap = {
  status: "connected",
  phase: "playing",
  me: "me",
  isOwner: true,
  config: {},
  players: [{ id: "me", name: "Me", isYou: true, connected: true }],
  view: { seat: 0 } as unknown as RealtimeView<unknown>,
} as unknown as SessionSnapshot<RealtimeView<unknown>, unknown>;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const mount = (area: AreaCacheReader<Cache> | undefined) =>
  act(() =>
    root.render(
      <RealtimePlay
        game={game}
        session={makeSession(area)}
        snap={snap}
        leave={() => Promise.resolve()}
      />,
    ),
  );
const shown = () => host.querySelector("#area")?.textContent;

test("a world game's board gets the area cache and re-renders when an item installs", () => {
  const cache: Cache = { items: ["a"] };
  const fake = makeArea(cache);
  mount(fake.area);
  expect(shown()).toBe("a|0");
  act(() => fake.install("b"));
  // The cache is the same object, changed in place: only the version made the board draw again.
  expect(shown()).toBe("a,b|1");
  act(() => fake.install("c"));
  expect(shown()).toBe("a,b,c|2");
});

test("the board stops listening when it goes", () => {
  const fake = makeArea({ items: [] });
  mount(fake.area);
  expect(fake.listeners.size).toBe(1);
  act(() => root.unmount());
  expect(fake.listeners.size).toBe(0);
  root = createRoot(host);
});

test("before the first full game the cache is undefined, with a version", () => {
  mount(makeArea(undefined).area);
  expect(shown()).toBe("none|0");
});

test("a game without a world gets neither prop", () => {
  mount(undefined);
  expect(shown()).toBe("none|undefined");
});
