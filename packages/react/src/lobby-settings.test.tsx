// @vitest-environment jsdom
/**
 * 2C: the lobby hands the game's Settings the room's meta, and Start stays disabled while Settings
 * reports a draft that cannot start.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Room } from "./Room";
import type { AnyGameModule, SettingsComponent } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("./Chat", () => ({ Chat: () => null }));

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function makeSession(roomMeta: unknown) {
  const listeners = new Set<() => void>();
  const snap = {
    status: "connected",
    code: "ABC234",
    me: "p1",
    isOwner: true,
    phase: "lobby",
    players: [{ id: "p1", name: "Ann", ready: true, connected: true, isOwner: true, isYou: true }],
    config: { side: 128 },
    view: null,
    closed: null,
    fixedOwner: null,
    roomMeta,
  };
  return {
    getSnapshot: () => snap,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    configure: vi.fn(async () => {}),
    start: vi.fn(async () => {}),
    setReady: vi.fn(async () => {}),
    leave: vi.fn(),
    serverNow: () => Date.now(),
    chat: {},
  };
}

let reportBlock: ((reason: string | null) => void) | undefined;
let seenMeta: unknown;
const Settings: SettingsComponent<{ side: number }> = ({ roomMeta, onBlock }) => {
  seenMeta = roomMeta;
  reportBlock = onBlock;
  return <p>settings</p>;
};

const Board = () => null;
const toy = {
  definition: { id: "toy", version: 1, minPlayers: 1, maxPlayers: 4, defaultConfig: { side: 128 } },
  title: "Toy",
  description: "",
  Board,
  Settings,
} as unknown as AnyGameModule;

async function mount(roomMeta: unknown) {
  const session = makeSession(roomMeta);
  await act(async () =>
    root.render(<Room game={toy} session={session as never} onExit={() => {}} chat={false} />),
  );
  return session;
}

const start = () =>
  [...host.querySelectorAll("button")].find((b) =>
    /^Start/.test(b.textContent ?? ""),
  ) as HTMLButtonElement;

describe("the lobby's Settings", () => {
  test("gets the room's meta", async () => {
    await mount({ saveBytes: 3_000_000 });
    expect(seenMeta).toEqual({ saveBytes: 3_000_000 });
  });

  test("gets null when the room has no meta", async () => {
    await mount(null);
    expect(seenMeta).toBeNull();
  });

  test("Start is disabled while Settings reports a reason, enabled again after null", async () => {
    await mount(null);
    expect(start().disabled).toBe(false);

    await act(async () => reportBlock?.("A multiple of 16, from 64 to 65,536."));
    expect(start().disabled).toBe(true);

    await act(async () => reportBlock?.(null));
    expect(start().disabled).toBe(false);
  });
});
