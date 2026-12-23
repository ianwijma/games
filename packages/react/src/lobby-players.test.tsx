// @vitest-environment jsdom
/** The lobby's seat cards and the two places a game can draw in them. */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Room } from "./Room";
import type { AnyGameModule, LobbyHooks } from "./types";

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

const Board = () => null;

const player = (n: number, over: object = {}) => ({
  id: `p${n}`,
  name: `Player ${n}`,
  ready: true,
  connected: true,
  isOwner: n === 0,
  isYou: n === 0,
  ...over,
});

async function mount(
  players: object[],
  { lobby, isOwner = true }: { lobby?: LobbyHooks<{ n: number }>; isOwner?: boolean } = {},
) {
  const snap = {
    status: "connected",
    code: "ABC234",
    me: "p0",
    isOwner,
    phase: "lobby",
    players,
    config: { n: 1 },
    view: null,
    closed: null,
    fixedOwner: null,
    roomMeta: null,
  };
  const session = {
    getSnapshot: () => snap,
    subscribe: () => () => {},
    configure: vi.fn(async () => {}),
    start: vi.fn(async () => {}),
    setReady: vi.fn(async () => {}),
    leave: vi.fn(),
    serverNow: () => Date.now(),
    chat: {},
  };
  const game = {
    definition: { id: "toy", version: 1, minPlayers: 1, maxPlayers: 20, defaultConfig: { n: 1 } },
    title: "Toy",
    description: "",
    Board,
    lobby,
  } as unknown as AnyGameModule;
  await act(async () =>
    root.render(<Room game={game} session={session as never} onExit={() => {}} chat={false} />),
  );
  return session;
}

const cards = () => [...host.querySelectorAll(".seat-card")];

describe("the players panel", () => {
  test("a card per player, one card for every open seat, and the count", async () => {
    await mount([
      player(0),
      player(1, { ready: false }),
      player(2, { connected: false }),
      player(3),
    ]);
    expect(cards()).toHaveLength(5);
    expect(cards().map((c) => c.querySelector(".seat-state")?.textContent)).toEqual([
      "Host",
      "Not ready",
      "Away",
      "✓ Ready",
      undefined,
    ]);
    expect(cards()[0]?.textContent).toContain("Player 0 · you");
    expect(cards()[4]?.textContent).toContain("16 open");
    expect(host.querySelector(".lobby-count")?.textContent).toBe("4 of 20");
    // A game that supplies nothing gets cards without a slot.
    expect(host.querySelector(".seat-slot, .lobby-extra")).toBeNull();
  });

  test("a full lobby has no open card; many seats make the cards compact", async () => {
    await mount(Array.from({ length: 20 }, (_, i) => player(i)));
    expect(cards()).toHaveLength(20);
    expect(host.querySelector(".seat-card.open")).toBeNull();
    expect(host.querySelector(".seat-cards.compact")).not.toBeNull();
  });

  test("the game's slots get their seat, the seats and the settings", async () => {
    const lobby: LobbyHooks<{ n: number }> = {
      seatSlot: ({ seat, config, disabled, onChange }) => (
        <button type="button" onClick={() => onChange({ n: config.n + 1 })}>
          {seat.name} {disabled ? "guest" : "owner"} {seat.isOwner ? "host" : ""}
        </button>
      ),
      panelExtra: ({ seats }) => <p>{seats.length} seats here</p>,
    };
    const session = await mount([player(0), player(1)], { lobby });
    const slots = [...host.querySelectorAll(".seat-slot button")];
    expect(slots.map((b) => b.textContent?.trim())).toEqual([
      "Player 0 owner host",
      "Player 1 owner",
    ]);
    expect(host.querySelector(".lobby-extra")?.textContent).toBe("2 seats here");
    await act(async () => (slots[1] as HTMLButtonElement).click());
    expect(session.configure).toHaveBeenCalledWith({ n: 2 });
  });

  test("a guest's slot is disabled", async () => {
    await mount([player(0, { isYou: false }), player(1, { isYou: true })], {
      isOwner: false,
      lobby: { seatSlot: ({ disabled }) => <p>{disabled ? "read only" : "editable"}</p> },
    });
    expect(host.querySelector(".seat-slot")?.textContent).toBe("read only");
  });
});
