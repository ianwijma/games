// @vitest-environment jsdom
/** A turn-based game that asks for the whole screen: no table around it, but errors and a way out. */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Room } from "./Room";
import type { AnyGameModule, GameProps } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("./Chat", () => ({ Chat: () => <i id="chat" /> }));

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

const Board = ({ act: does, leave }: GameProps<{ type: string }, unknown, unknown>) => (
  <>
    <button type="button" id="move" onClick={() => does({ type: "move" }).catch(() => {})}>
      Move
    </button>
    <button type="button" id="out" onClick={leave}>
      Out
    </button>
  </>
);

async function mount(fullScreen: boolean, over: object = {}) {
  const snap = {
    ...{ status: "connected", code: "ABC234", me: "p0", isOwner: true, phase: "playing" },
    players: [{ id: "p0", name: "Ann", ready: true, connected: true, isOwner: true, isYou: true }],
    ...{ config: {}, view: {}, closed: null, fixedOwner: null, roomMeta: null, ...over },
  };
  const session = {
    ...{ getSnapshot: () => snap, subscribe: () => () => {}, leave: vi.fn(), serverNow: () => 0 },
    act: vi.fn(async () => {
      throw new Error("Not now");
    }),
    chat: {},
  };
  const onExit = vi.fn();
  const game = {
    definition: { id: "toy", version: 1, minPlayers: 1, maxPlayers: 4, defaultConfig: {} },
    ...{ title: "Toy", description: "", Board, fullScreen },
  } as unknown as AnyGameModule;
  await act(async () =>
    root.render(<Room game={game} session={session as never} onExit={onExit} />),
  );
  return { session, onExit };
}
const click = (id: string) =>
  act(async () => (host.querySelector(`#${id}`) as HTMLElement).click());

test("the board fills the screen, with the chat and without the buttons of the shell", async () => {
  await mount(true);
  expect(host.querySelector(".rt-board #move")).not.toBeNull();
  expect(host.querySelector(".rt-board #chat")).not.toBeNull();
  expect([...host.querySelectorAll("button")].map((b) => b.id)).toEqual(["move", "out"]);
});

test("what is refused still shows, and the game itself has the way out", async () => {
  const { session, onExit } = await mount(true);
  await click("move");
  expect(host.querySelector("[role=alert]")?.textContent).toContain("Not now");
  await click("out");
  expect(session.leave).toHaveBeenCalledTimes(1);
  expect(onExit).toHaveBeenCalledWith(true);
});

test("it says when the line is gone", async () => {
  await mount(true, { status: "reconnecting" });
  expect(host.querySelector("[role=status]")?.textContent).toContain("Reconnecting");
});

test("in the lobby, and for other games, nothing changes", async () => {
  await mount(true, { phase: "lobby" });
  expect(host.querySelector(".rt-board")).toBeNull();
  await mount(false);
  expect(host.querySelector(".rt-board")).toBeNull();
  expect(host.textContent).toContain("Leave");
});
