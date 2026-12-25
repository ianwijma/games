// @vitest-environment jsdom
/**
 * The owner's lobby on a slow relay: the real session, with nothing delivered until `settle`.
 * Every write must build on what this page sent last, not on what the relay has confirmed.
 */
import type { LobbySeat } from "@games/react";
import { createRealtimeTable } from "@games/realtime/testing";
import { act, useSyncExternalStore } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { game } from "../game";
import { emptyInventory } from "../inventory";
import type { Character, Config, SavedLobby } from "../types";
import { LobbySeatSlot } from "./LobbyCharacters";
import { RoomSettings, Settings } from "./Settings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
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

const character = (id: string, name: string, lastDevice: string): Character => ({
  id,
  name,
  lastDevice,
  x: 20,
  y: 20,
  inv: emptyInventory(),
});
const saved: SavedLobby = {
  characters: [character("c5", "Rook", "dev-b"), character("c6", "Sable", "dev-c")],
  made: {
    seed: 1,
    side: 128,
    orePlenty: "normal",
    difficulty: "normal",
    priceMode: "fixed",
    dayMinutes: 30,
  },
};

/** What the page needs of the owner's session. */
interface Owner {
  subscribe(listener: () => void): () => void;
  getSnapshot(): { config: unknown };
  configure(config: never): Promise<void>;
}

/** The owner's page of the lobby, wired to its session as the shell wires it. */
function Page({
  owner,
  seats,
  save,
}: {
  owner: Owner;
  seats: readonly LobbySeat[];
  save?: SavedLobby | undefined;
}) {
  const snap = useSyncExternalStore(owner.subscribe, owner.getSnapshot);
  const props = {
    config: snap.config as Config,
    onChange: (next: Config) => void owner.configure(next as never),
    disabled: false,
    seats,
    ...(save && { saved: save }),
  };
  return (
    <>
      <Settings {...props} />
      <RoomSettings {...props} />
      {seats.map((seat) => (
        <div key={seat.id} data-seat={seat.id}>
          <LobbySeatSlot {...props} seat={seat} />
        </div>
      ))}
    </>
  );
}

/** A lobby of three on a real session. */
async function lobby() {
  const table = await createRealtimeTable(game, { players: 3 });
  const [owner, guest] = table.sessions;
  if (!owner || !guest) throw new Error("no sessions");
  const seats: LobbySeat[] = table.sessions.map((s, i) => ({
    id: s.getSnapshot().me as string,
    name: `P${i}`,
    device: `dev-${"abc"[i]}`,
    ...(i === 0 && { isOwner: true }),
  }));
  return {
    owner,
    seats,
    show: (save?: SavedLobby) =>
      act(() => root.render(<Page owner={owner as never} seats={seats} save={save} />)),
    settle: () => act(() => table.settle()),
    seen: () => guest.getSnapshot().config as Config,
    tap: (i: number) =>
      act(() =>
        (host.querySelector(`[data-seat="${seats[i]?.id}"] button`) as HTMLElement).click(),
      ),
  };
}

describe("the lobby on a slow relay", () => {
  it("the save read before the reload's first write is answered: guests keep the characters", async () => {
    const t = await lobby();
    t.show(saved);
    await t.settle();
    await t.tap(1);
    await t.settle();
    expect(t.seen().played).toHaveProperty("c5");
    // The owner reloads: the page is up before the save is read.
    act(() => root.unmount());
    root = createRoot(host);
    t.show();
    t.show(saved);
    await t.settle();
    expect(t.seen().played).toHaveProperty("c5");
  });

  it("two suggestions accepted within one round trip both stay, and so does a setting", async () => {
    const t = await lobby();
    t.show(saved);
    await t.settle();
    await t.tap(1);
    await t.tap(2);
    // The room's own setting: those of a saved world cannot change.
    const wait = host.querySelector("select") as HTMLSelectElement;
    act(() => {
      wait.value = "10";
      wait.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await t.settle();
    const picks = t.seen().picks ?? {};
    expect(picks[t.seats[1]!.id]?.c).toBe("c5");
    expect(picks[t.seats[2]!.id]?.c).toBe("c6");
    expect(Object.keys(t.seen().played ?? {}).sort()).toEqual(["c5", "c6"]);
    expect(t.seen().ownerWait).toBe(10);
  });
});
