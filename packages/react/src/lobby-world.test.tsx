// @vitest-environment jsdom
/**
 * The lobby of a game with worlds (decisions 293, 299 and 302 of Crime or Die): the game's map beside its
 * settings, and the chat closed at first, because the World part needs the width.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Room } from "./Room";
import type { AnyGameModule, SettingsComponent } from "./types";
import { type LobbyWorlds, WorldSaveProvider } from "./world-context";
import type { WorldController } from "./world-controller";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let docked: boolean | undefined;
vi.mock("./Chat", () => ({
  Chat: ({ dock }: { dock?: boolean }) => {
    docked = dock;
    return null;
  },
}));

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  docked = undefined;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const makeSession = (roomMeta: unknown, isOwner: boolean) => {
  const snap = {
    ...{ status: "connected", code: "ABC234", me: "p1", isOwner, phase: "lobby" },
    players: [{ id: "p1", name: "Ann", ready: true, connected: true, isOwner, isYou: true }],
    ...{ config: { seed: 1 }, view: null, closed: null, fixedOwner: null, roomMeta },
  };
  return {
    getSnapshot: () => snap,
    subscribe: () => () => {},
    configure: vi.fn(async () => {}),
    serverNow: () => 0,
    chat: {},
  };
};

const WorldMap: SettingsComponent<{ seed: number }> = ({ config, onChange, disabled }) => (
  <button type="button" disabled={disabled} onClick={() => onChange({ seed: config.seed + 1 })}>
    map of {config.seed}
  </button>
);
const toy = {
  kind: "realtime",
  definition: { id: "toy", version: 1, minPlayers: 1, maxPlayers: 4, defaultConfig: {}, saves: {} },
  title: "Toy",
  description: "",
  Board: () => null,
  WorldMap,
} as unknown as AnyGameModule;

const edited = vi.fn();
const worlds = { edited, list: async () => [] } as unknown as LobbyWorlds;
const state = { writing: false, savedAt: null, error: null, fenced: false };
const controller = {
  ...{ boundWorldId: "w1", info: { worldId: "w1", name: "Ravenport", createdAt: 1 } },
  ...{ getState: () => state, subscribe: () => () => {} },
} as unknown as WorldController;
const actions = {
  ...{ saveAndLeave: async () => {}, newRoomFromLastSave: async () => {} },
  backToLobby: async () => {},
};

async function mount(roomMeta: unknown, owner = true) {
  edited.mockClear();
  const session = makeSession(roomMeta, owner);
  const room = <Room game={toy} session={session as never} onExit={() => {}} />;
  await act(async () =>
    root.render(
      owner && roomMeta !== null ? (
        <WorldSaveProvider {...{ controller, worlds, actions }} ios={false}>
          {room}
        </WorldSaveProvider>
      ) : (
        room
      ),
    ),
  );
  return session;
}
const map = () =>
  [...host.querySelectorAll("button")].find((b) => /^map of/.test(b.textContent ?? ""));

describe("the lobby of a game with worlds", () => {
  test("another map goes to the room, and makes it a world worth keeping", async () => {
    const session = await mount({ saveBytes: null, name: "Ravenport" });
    expect(edited).not.toHaveBeenCalled();
    await act(async () => map()?.click());
    expect(session.configure).toHaveBeenCalledWith({ seed: 2 });
    expect(edited).toHaveBeenCalledTimes(1);
  });

  test("a guest sees the same map and cannot change it", async () => {
    await mount({ saveBytes: null, name: "Ravenport" }, false);
    expect(map()?.textContent).toBe("map of 1");
    expect(map()?.disabled).toBe(true);
  });

  test("the chat is closed at first there, and beside the table in any other lobby", async () => {
    await mount({ saveBytes: null, name: "Ravenport" });
    expect(docked).toBe(false);
    expect(host.querySelector(".chat-slot.in-bar")).not.toBeNull();
    await mount(null);
    expect(docked).toBe(true);
    expect(host.querySelector(".chat-slot.in-bar")).toBeNull();
  });
});
