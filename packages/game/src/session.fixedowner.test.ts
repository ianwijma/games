/**
 * `owner: "fixed"` (2A, d116) in a turn-based room: the relay binds the owner, the owner role never
 * moves, the owner's takeover commit ends the wait, the guests show the relay's countdown.
 */
import { localTransport, memoryStorage, RoomClient } from "@games/net";
import { createFakeClock, Hub } from "@games/relay-core";
import { describe, expect, it, vi } from "vitest";
import { OWNER_GRACE_MS } from "./engine";
import { createSession, type Session } from "./session";
import { createTable, type Table } from "./testing";
import { defineGame } from "./types";

interface Counter {
  count: number;
}
type Act = { type: "inc" };
interface Cfg {
  wait: number;
}

const base = {
  version: 1,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: { wait: 60 } as Cfg,
  setup: (): Counter => ({ count: 0 }),
  apply(state: Counter) {
    state.count++;
  },
  view: (state: Counter) => ({ count: state.count }),
  isOver: (state: Counter) => state.count >= 2,
};

const fixed = defineGame<Counter, Act, { count: number }, Cfg>({
  ...base,
  id: "fixed-counter",
  owner: "fixed",
  // The wait is a setting: seconds in the config, minutes once a round has begun.
  ownerWaitMs: (config, game) => (game ? 90_000 : config.wait * 1000),
  validateConfig: (raw) => ({ wait: (raw as Cfg).wait }),
});

const plain = defineGame<Counter, Act, { count: number }, Cfg>({
  ...base,
  id: "plain-counter",
  validateConfig: (raw) => ({ wait: (raw as Cfg).wait }),
});

type CounterTable = Table<Act, { count: number }, Cfg>;

const room = (table: CounterTable) => table.snapshot().rooms[0];
const ownerOf = (table: CounterTable) => room(table)?.fixedOwner;
const snap = (table: CounterTable, i: number) => table.sessions[i]?.getSnapshot();

describe("owner: fixed, turn-based", () => {
  it("fixed-owner turn room: the relay binds the owner, a drop is a wait, its takeover commit ends it", async () => {
    const table = await createTable(fixed, { players: 3 });
    // create carried fixedOwner: the wait is the hook's value at create (config, no game).
    expect(ownerOf(table)).toMatchObject({ waitMs: 60_000, deadline: null, loading: false });
    expect(snap(table, 0)?.fixedOwner).toMatchObject({ waitMs: 60_000, deadline: null });
    expect(table.hostIndex()).toBe(0);
    await table.start();

    await table.disconnect(0);
    // No guest is ever host; every guest shows the relay's deadline.
    expect(table.hostIndex()).toBe(-1);
    const deadline = ownerOf(table)?.deadline as number;
    expect(deadline).toBe(table.clock.now() + 90_000); // round running: the hook's second value
    expect(snap(table, 1)?.fixedOwner?.deadline).toBe(deadline);
    expect(snap(table, 2)?.fixedOwner?.deadline).toBe(deadline);

    // Back before the deadline: the takeover commit carries `ready`, nothing else is needed.
    await table.advance(30_000);
    await table.reconnect(0);
    expect(table.hostIndex()).toBe(0);
    expect(ownerOf(table)).toMatchObject({ deadline: null, loading: false });
    expect(snap(table, 1)?.fixedOwner).toMatchObject({ deadline: null, loading: false });
    // The game goes on.
    await table.act(1, { type: "inc" });
    expect(table.view(0).count).toBe(1);
  });

  it("an owner gone for 60 s keeps the role; nobody else hosts", async () => {
    const table = await createTable(fixed, { players: 3 });
    await table.start();
    const ownerId = snap(table, 0)?.me;
    await table.disconnect(0);
    await table.advance(60_000);
    expect(OWNER_GRACE_MS).toBeLessThan(60_000);
    expect(table.hostIndex()).toBe(-1);
    for (const i of [1, 2]) {
      expect(snap(table, i)?.players.find((p) => p.isOwner)?.id).toBe(ownerId);
      expect(snap(table, i)?.isHost).toBe(false);
    }
    await table.reconnect(0);
    expect(snap(table, 0)?.isOwner).toBe(true);
    expect(snap(table, 0)?.isHost).toBe(true);
  });

  it("the wait runs out: the relay closes the room and guests are told", async () => {
    const table = await createTable(fixed, { players: 3 });
    await table.start();
    await table.disconnect(0);
    await table.advance(89_000);
    expect(snap(table, 1)?.closed).toBeNull();
    await table.advance(2_000);
    for (const i of [1, 2]) {
      expect(snap(table, i)?.closed).toMatchObject({ reason: "room-closed", why: "owner-gone" });
    }
  });

  it("the owner's Leave closes the room for everyone", async () => {
    const table = await createTable(fixed, { players: 3 });
    await table.start();
    await table.run(table.sessions[0]?.leaveConfirmed() as Promise<void>);
    for (const i of [1, 2]) {
      expect(snap(table, i)?.closed).toMatchObject({ reason: "room-closed", why: "owner-left" });
    }
    expect(table.snapshot().rooms).toHaveLength(0);
  });

  it("a guest's actions are held while the owner is away and go out when it is back", async () => {
    const table = await createTable(fixed, { players: 3 });
    await table.start();
    await table.disconnect(0);
    let done = false;
    const guest = table.sessions[1] as Session<Act, { count: number }, Cfg>;
    const pending = guest.act({ type: "inc" }).then(() => {
      done = true;
    });
    await table.advance(5_000);
    expect(done).toBe(false);
    await table.reconnect(0);
    await table.settle();
    await pending;
    expect(table.view(0).count).toBe(1);
  });

  it("the wait length follows the hook: set in the lobby, clamped to the relay range", async () => {
    const table = await createTable(fixed, { players: 2 });
    expect(ownerOf(table)?.waitMs).toBe(60_000);
    await table.run(table.sessions[0]?.configure({ wait: 300 }) as Promise<void>);
    expect(ownerOf(table)?.waitMs).toBe(300_000);
    await table.run(table.sessions[0]?.configure({ wait: 1 }) as Promise<void>);
    expect(ownerOf(table)?.waitMs).toBe(10_000);
    await table.run(table.sessions[0]?.configure({ wait: 99_999 }) as Promise<void>);
    expect(ownerOf(table)?.waitMs).toBe(3_600_000);
    await table.run(table.sessions[0]?.configure({ wait: 60 }) as Promise<void>);
    // A round begins: the hook gets the round's state.
    await table.start();
    expect(ownerOf(table)?.waitMs).toBe(90_000);
  });

  it("a running countdown keeps its length when the setting changes", async () => {
    const table = await createTable(fixed, { players: 2 });
    await table.run(table.sessions[0]?.configure({ wait: 120 }) as Promise<void>);
    await table.disconnect(0);
    const deadline = ownerOf(table)?.deadline as number;
    expect(deadline).toBe(table.clock.now() + 120_000);
    await table.advance(10_000);
    expect(ownerOf(table)?.deadline).toBe(deadline);
  });

  it("visible results recovery: the owner drops at results and its takeover commit ends the wait", async () => {
    const table = await createTable(fixed, { players: 3 });
    await table.start();
    await table.act(0, { type: "inc" });
    await table.act(1, { type: "inc" });
    expect(snap(table, 1)?.phase).toBe("ended");
    await table.disconnect(0);
    expect(ownerOf(table)?.deadline).not.toBeNull();
    await table.reconnect(0);
    expect(ownerOf(table)).toMatchObject({ deadline: null, loading: false });
    for (const i of [0, 1, 2]) {
      expect(snap(table, i)?.phase).toBe("ended");
      expect(table.view(i).count).toBe(2);
    }
  });

  it("leaves a game without the opt-in as it was: the owner role passes after the grace", async () => {
    const table = await createTable(plain, { players: 3 });
    expect(ownerOf(table)).toBeUndefined();
    expect(snap(table, 0)?.fixedOwner).toBeNull();
    await table.start();
    await table.disconnect(0);
    await table.advance(OWNER_GRACE_MS + 2_000);
    expect(snap(table, 1)?.closed).toBeNull();
    expect(snap(table, 1)?.players.find((p) => p.isOwner)?.id).not.toBe(snap(table, 0)?.me);
  });

  it("an old relay's welcome has no fixedOwner: the page plays as without the opt-in and warns", async () => {
    const clock = createFakeClock();
    const queue: (() => void)[] = [];
    const hub = new Hub({ clock });
    const transport = localTransport(hub, { defer: (f) => void queue.push(f) });
    const settle = async () => {
      for (let idle = 0; idle < 3; ) {
        if (queue.length > 0) {
          idle = 0;
          while (queue.length > 0) queue.shift()?.();
        } else idle++;
        await Promise.resolve();
      }
    };
    // A creator that predates the option: it never sends `fixedOwner`.
    const old = new RoomClient({
      transport,
      game: fixed.id,
      gameVersion: fixed.version,
      mode: "turn",
      storage: memoryStorage(),
      clock,
    });
    const made = old.create({ name: "Old", maxPeers: 4 });
    await settle();
    const { code } = await made;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const guest = createSession(fixed, {
      transport,
      storage: memoryStorage(),
      clock,
      seed: 1,
      reconnect: { minMs: 1, maxMs: 1 },
    });
    const joined = guest.join(code, { name: "New" });
    await settle();
    await joined;
    expect(guest.getSnapshot().fixedOwner).toBeNull();
    expect(guest.getSnapshot().closed).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    guest.destroy();
    old.close();
  });

  it("a bad ownerWaitMs hook (throws, NaN) falls back to the default; an extreme value is clamped", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const bad = (hook: () => number) =>
      defineGame<Counter, Act, { count: number }, Cfg>({
        ...base,
        id: "bad-wait",
        owner: "fixed",
        ownerWaitMs: hook,
        validateConfig: (raw) => ({ wait: (raw as Cfg).wait }),
      });
    const throwing = await createTable(
      bad(() => {
        throw new Error("boom");
      }),
      { players: 2 },
    );
    expect(ownerOf(throwing)?.waitMs).toBe(120_000);
    const nan = await createTable(
      bad(() => Number.NaN),
      { players: 2 },
    );
    expect(ownerOf(nan)?.waitMs).toBe(120_000);
    const huge = await createTable(
      bad(() => 1e12),
      { players: 2 },
    );
    expect(ownerOf(huge)?.waitMs).toBe(3_600_000);
    warn.mockRestore();
  });
});
