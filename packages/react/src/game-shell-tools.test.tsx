// @vitest-environment jsdom
/// <reference types="node" />
import { createSession, defineGame } from "@games/game";
import { createRealtimeSession, defineRealtimeGame } from "@games/realtime";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GameShell } from "./GameShell";
import type { AnyGameModule } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Record what the shell hands the sessions, then build the real ones.
vi.mock("@games/game", async (original) => {
  const real = await original<typeof import("@games/game")>();
  return { ...real, createSession: vi.fn(real.createSession) };
});
vi.mock("@games/realtime", async (original) => {
  const real = await original<typeof import("@games/realtime")>();
  return { ...real, createRealtimeSession: vi.fn(real.createRealtimeSession) };
});

const turnGame = defineGame<{ n: number }, { type: "add" }, { n: number }, Record<string, never>>({
  id: "shell-turn",
  version: 1,
  minPlayers: 1,
  maxPlayers: 2,
  defaultConfig: {},
  setup: () => ({ n: 0 }),
  apply(state) {
    state.n += 1;
  },
  view: (state) => ({ n: state.n }),
  isOver: () => false,
});

const rtGame = defineRealtimeGame<{ n: number }, { dx: number }, { type: "noop" }>({
  id: "shell-rt",
  version: 1,
  minPlayers: 1,
  maxPlayers: 2,
  defaultConfig: {},
  neutralControls: { dx: 0 },
  setup: () => ({ n: 0 }),
  createScratch: () => null,
  tick() {},
  action() {},
  playerGone() {},
  result: () => null,
  snapshot: (state) => ({ n: state.n }),
  applyEvent() {},
});

// No testTools on either module: the test-build version must come from the env check alone.
const turnModule = {
  definition: turnGame,
  title: "Turn",
  description: "",
  Board: () => null,
} as unknown as AnyGameModule;

const hostTools = async () => ({ apply: () => ({ note: null }) });
const rtModule = {
  kind: "realtime",
  definition: rtGame,
  title: "Rt",
  description: "",
  Board: () => null,
  createWorker: () => {
    throw new Error("no worker in local play");
  },
  hostTools,
} as unknown as AnyGameModule;

let host: HTMLElement;
let root: Root;
let saved: string | undefined;

beforeEach(() => {
  saved = process.env.NEXT_PUBLIC_TEST_TOOLS;
  localStorage.setItem("games:name", "Ann");
  vi.mocked(createSession).mockClear();
  vi.mocked(createRealtimeSession).mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  if (saved === undefined) delete process.env.NEXT_PUBLIC_TEST_TOOLS;
  else process.env.NEXT_PUBLIC_TEST_TOOLS = saved;
});

/** Mounts the shell and starts local play, which creates the session. */
async function playLocal(game: AnyGameModule) {
  await act(async () => {
    root.render(<GameShell game={game} relayUrl={null} />);
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  const button = [...host.querySelectorAll("button")].find((b) =>
    b.textContent?.includes("Play on this device"),
  );
  await act(async () => button?.click());
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
}

test("a test build joins with the test-build version, whatever the game registers", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "1";
  await playLocal(turnModule);
  expect(createSession).toHaveBeenCalledTimes(1);
  expect(vi.mocked(createSession).mock.calls[0]?.[1]).toMatchObject({ testBuild: true });
});

test("a release build never sets testBuild", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "";
  await playLocal(turnModule);
  expect(createSession).toHaveBeenCalledTimes(1);
  expect(vi.mocked(createSession).mock.calls[0]?.[1]).not.toHaveProperty("testBuild");
});

test("local real-time play on a test build gets the game's host tools", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "1";
  await playLocal(rtModule);
  const options = vi.mocked(createRealtimeSession).mock.calls[0]?.[1];
  expect(options).toMatchObject({ testBuild: true, tools: hostTools });
});

test("local real-time play on a release build gets no host tools", async () => {
  process.env.NEXT_PUBLIC_TEST_TOOLS = "";
  await playLocal(rtModule);
  const options = vi.mocked(createRealtimeSession).mock.calls[0]?.[1];
  expect(options).not.toHaveProperty("tools");
  expect(options).not.toHaveProperty("testBuild");
});
