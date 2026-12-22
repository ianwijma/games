// @vitest-environment jsdom
import type { SessionSnapshot } from "@games/game";
import type { RealtimeBoardProps, RealtimeSession, RealtimeView } from "@games/realtime";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RealtimePlay } from "./RealtimePlay";
import type { RealtimeGameModule } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Props = RealtimeBoardProps<unknown, unknown, never, unknown, unknown, unknown>;

/** What the last mounted board was given. */
let seen: Props | null = null;

function Board(props: Props) {
  seen = props;
  return <div id="board" />;
}

const game = {
  kind: "realtime",
  definition: { id: "join-actions-test" },
  title: "t",
  description: "d",
  Board,
  createWorker: () => new Worker("x"),
} as unknown as RealtimeGameModule<unknown, unknown, never, unknown>;

const letIn = vi.fn(() => true);
const refuse = vi.fn(() => true);

const noMessages: never[] = [];

function makeSession() {
  const handle = { setControls: vi.fn(), detach: vi.fn(), act: vi.fn(), frame: vi.fn() };
  return {
    chat: { send: () => "sent", getSnapshot: () => noMessages, subscribe: () => () => {} },
    serverNow: () => 0,
    attach: () => handle,
    backToLobby: () => Promise.resolve(),
    kept: { get: () => ({ state: "missing" }), keys: () => [] },
    approveJoiners: () => true,
    letIn,
    refuse,
  } as unknown as RealtimeSession<unknown, unknown, never, unknown, unknown, unknown>;
}

const snapOf = (isOwner: boolean) =>
  ({
    status: "connected",
    phase: "playing",
    me: "me",
    isOwner,
    config: {},
    players: [{ id: "me", name: "Me", isYou: true, connected: true }],
    view: { seat: 0, joiners: [] } as unknown as RealtimeView<unknown>,
  }) as unknown as SessionSnapshot<RealtimeView<unknown>, unknown>;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  seen = null;
  letIn.mockClear();
  refuse.mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const mount = (isOwner: boolean) =>
  act(() =>
    root.render(
      <RealtimePlay
        game={game}
        session={makeSession()}
        snap={snapOf(isOwner)}
        leave={() => Promise.resolve()}
      />,
    ),
  );

test("the owner's board gets the let-in actions of the session", () => {
  mount(true);
  const actions = seen?.joinActions;
  expect(actions?.approve).toBe(true);
  actions?.letIn("late1");
  actions?.refuse("late2");
  expect(letIn).toHaveBeenCalledWith("late1");
  expect(refuse).toHaveBeenCalledWith("late2");
});

test("a guest's board gets none", () => {
  mount(false);
  expect(seen).not.toBeNull();
  expect(seen?.joinActions).toBeUndefined();
});
