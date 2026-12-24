import { GameError } from "@games/game";
import { describe, expect, it, vi } from "vitest";
import { createRealtimeTable, type RealtimeTable } from "./testing";
import {
  defineRealtimeGame,
  MAX_AHEAD_TICKS,
  MAX_SAVE_BYTES,
  type RoundState,
  TICK_MS,
} from "./types";

/** Deterministic letters that deflate can only shrink to about 60%. */
function noise(length: number): string {
  let x = 12345;
  let out = "";
  for (let i = 0; i < length; i++) {
    x = (x * 16807) % 2147483647; // Park-Miller: the product stays exact in a double
    out += String.fromCharCode(97 + (x % 26));
  }
  return out;
}

// -- a small dummy game ------------------------------------------------------

interface S {
  x: number[];
  total: number;
  endAt: number;
}
type C = { dx: number };
type A = { type: "add"; v: number };
type Ev = { type: "add"; v: number } | { type: "tick"; n: number };
type Snap = { x: number[] };

const dummy = defineRealtimeGame<S, C, A, { endAt?: number }, Snap, Ev>({
  id: "dummy",
  version: 1,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: {},
  neutralControls: { dx: 0 },
  parseControls: (raw) => (typeof (raw as C)?.dx === "number" ? (raw as C) : null),
  parseAction(raw) {
    const a = raw as A;
    if (a?.type !== "add" || typeof a.v !== "number") throw new GameError("bad action");
    return a;
  },
  setup: ({ players, config }) => ({ x: players.map(() => 0), total: 0, endAt: config.endAt ?? 0 }),
  createScratch: () => null,
  tick(state, _scratch, inputs, ctx) {
    inputs.forEach((input, i) => {
      state.x[i] = (state.x[i] as number) + input.controls.dx + 1000 * input.shots.length;
    });
    if (ctx.tick % 10 === 0) ctx.emit({ type: "tick", n: ctx.tick });
  },
  action(state, _scratch, _actor, action, ctx) {
    if (action.v < 0) throw new GameError("negative");
    state.total += action.v;
    ctx.emit({ type: "add", v: action.v });
  },
  playerGone() {},
  result: (state) =>
    state.endAt > 0 && state.total >= state.endAt ? { winner: null, placements: [] } : null,
  snapshot: (state) => ({ x: [...state.x] }),
  applyEvent(state, event) {
    if (event.type === "add") state.total += event.v;
  },
  predict: (snapshot, seat, controls) => ({
    x: (snapshot.x[seat] as number) + controls.reduce((sum, c) => sum + c.dx, 0),
    y: 0,
  }),
});

type Table = RealtimeTable<S, C, A, { endAt?: number }, Snap, Ev>;

const make = (players = 2) => createRealtimeTable(dummy, { players, seed: 5 });
const idOf = (t: Table, i: number) => t.sessions[i]?.getSnapshot().me as string;
const host = (t: Table) => t.hostGame() as RoundState<S>;
const kind = (k: string) => (m: { data: unknown }) => (m.data as { k?: string }).k === k;
const tickOf = (t: Table, i: number) => t.sessions[i]?.attach().frame().latest?.tick as number;

describe("real-time table", () => {
  it("starts a round and both players receive advancing snapshots", async () => {
    const t = await make();
    await t.start();
    await t.ticks(30);
    const first = [tickOf(t, 0), tickOf(t, 1)];
    expect(first.every((n) => n >= 20)).toBe(true);
    await t.ticks(30);
    expect(tickOf(t, 0)).toBeGreaterThan(first[0] as number);
    expect(tickOf(t, 1)).toBeGreaterThan(first[1] as number);
    // The relay was told the round is playing and holds a recent save.
    expect(t.savedGame()?.tick).toBeGreaterThan(0);
  });

  it("carries a guest's controls to the simulation and acks them", async () => {
    const t = await make();
    const watcher = t.sessions[1]?.attach();
    await t.start();
    t.setControls(1, { dx: 1 });
    await t.ticks(30);
    expect(host(t).game.x[1]).toBeGreaterThan(10);
    expect(host(t).game.x[0]).toBe(0);
    const frame = watcher?.frame();
    expect(frame?.latest?.acks[1]).toBeGreaterThan(0);
    // Own movement is predicted from the newest snapshot plus unacknowledged samples.
    expect(frame?.predicted?.x).toBeGreaterThanOrEqual(
      (frame?.latest?.snapshot.x[1] as number) ?? 0,
    );
    expect(frame?.shown?.from.tick).toBeLessThanOrEqual(frame?.shown?.to.tick as number);
  });

  it("ends held controls within 250 ms when the 'stop' sample is lost", async () => {
    const t = await make();
    await t.start();
    t.setControls(1, { dx: 1 });
    await t.ticks(15);
    t.dropVolatile(1, (m) => m.from === idOf(t, 1));
    t.setControls(1, { dx: 0 }); // never arrives
    const before = host(t).game.x[1] as number;
    await t.advance(300);
    const stopped = host(t).game.x[1] as number;
    expect(stopped - before).toBeLessThanOrEqual(8);
    await t.advance(500);
    expect(host(t).game.x[1]).toBe(stopped);
  });

  it("accepts and refuses actions, applying each once on every device", async () => {
    const t = await make();
    await t.start();
    expect(await t.act(1, { type: "add", v: 2 })).toEqual({ outcome: "accepted" });
    expect(await t.act(1, { type: "add", v: -1 })).toEqual({
      outcome: "refused",
      message: "negative",
    });
    expect(await t.act(0, { type: "add", v: 3 })).toEqual({ outcome: "accepted" });
    await t.ticks(10);
    expect(host(t).game.total).toBe(5);
    expect(t.game(0)?.game.total).toBe(5);
    expect(t.game(1)?.game.total).toBe(5);
  });

  it("retries an action lost on the way and one whose answer was lost, applying each once", async () => {
    const t = await make();
    await t.start();
    const handle = t.sessions[1]?.attach();
    if (!handle) throw new Error("no handle");
    const guest = idOf(t, 1);

    // Lost before the host saw it.
    const undo = t.delay(1, "up", 60);
    const lost = handle.act({ type: "add", v: 4 });
    let dropped = false;
    for (let i = 0; i < 20 && !dropped; i++) {
      await t.advance(10);
      dropped = t.loseQueued((m) => kind("a")(m) && m.from === guest);
    }
    expect(dropped).toBe(true);
    undo();
    await t.advance(1000);
    expect(await lost).toEqual({ outcome: "accepted" });
    expect(host(t).game.total).toBe(4);

    // Handled, but the batch with the answer is lost.
    const slow = t.delay(1, "down", 80);
    const unanswered = handle.act({ type: "add", v: 6 });
    let gone = false;
    for (let i = 0; i < 100 && !gone; i++) {
      await t.advance(10);
      gone =
        host(t).game.total === 10 &&
        t.loseQueued(
          (m) => kind("b")(m) && m.to === guest && (m.data as { v: unknown[] }).v.length > 0,
        );
    }
    expect(gone).toBe(true);
    slow();
    await t.advance(1500);
    expect(await unanswered).toEqual({ outcome: "accepted" });
    expect(host(t).game.total).toBe(10);
    await t.ticks(30);
    expect(host(t).game.total).toBe(10);
  });

  it("answers a guest's outstanding action after a reload and gets it a full game", async () => {
    const t = await make();
    await t.start();
    const handle = t.sessions[1]?.attach();
    t.delay(1, "down", 300);
    void handle?.act({ type: "add", v: 7 });
    await t.advance(120);
    expect(host(t).game.total).toBe(7);
    await t.reload(1);
    await t.advance(800);
    expect(t.game(1)?.acts[idOf(t, 1)]?.n).toBe(1);
    expect(t.game(1)?.game.total).toBe(7);
    // The next action continues the numbering and nothing was applied twice.
    expect(await t.act(1, { type: "add", v: 1 })).toEqual({ outcome: "accepted" });
    expect(host(t).game.total).toBe(8);
    expect(host(t).acts[idOf(t, 1)]?.n).toBe(2);
  });

  it("recovers from a killed host: the next player loads the save, everyone restores, at most 0.5 s is replayed", async () => {
    const t = await make(3);
    await t.start();
    const frames = [1, 2].map((i) => t.sessions[i]?.attach());
    t.setControls(1, { dx: 1 });
    await t.ticks(40);
    const old = host(t).tick;
    const saved = t.savedGame()?.tick as number;
    expect(old - saved).toBeLessThanOrEqual(15);
    const next = await t.killHost();
    expect(next).toBeGreaterThan(0);
    await t.ticks(2);
    for (const f of frames) expect(f?.frame().restored).toBe(true);
    for (const i of [1, 2]) expect(t.game(i)?.tick).toBeLessThanOrEqual(old);
    expect(t.game(1)?.tick).toBe(t.game(2)?.tick);
    expect(t.game(1)?.tick as number).toBeGreaterThanOrEqual(saved);
    expect(old - (t.game(1)?.tick as number)).toBeLessThanOrEqual(15);
    await t.ticks(30);
    expect(host(t).tick).toBeGreaterThan(saved + 20);
    expect(tickOf(t, next === 1 ? 2 : 1)).toBeGreaterThan(saved + 20);
  });

  it("replaces a frozen host that keeps its socket, and lets it return as a guest", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(20);
    const frozen = t.hostIndex();
    t.freeze(frozen);
    await t.advance(3500);
    const roomHost = t.hub.snapshot().rooms[0]?.hostId;
    expect(roomHost).not.toBe(idOf(t, frozen));
    const before = host(t).tick;
    await t.ticks(30);
    expect(host(t).tick).toBeGreaterThan(before + 20);
    await t.wake(frozen);
    await t.ticks(20);
    expect(t.sessions[frozen]?.getSnapshot().isHost).toBe(false);
    expect(t.game(frozen)?.tick).toBe(t.game(roomHost === idOf(t, 1) ? 2 : 1)?.tick);
  });

  it("ignores a worker's late output after A to B to A", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(20);
    t.freezeSimulation(0); // A's worker stops; its page lives
    await t.advance(3500);
    expect(t.hub.snapshot().rooms[0]?.hostId).not.toBe(idOf(t, 0));
    await t.ticks(10);
    const hostB = t.hostIndex();
    await t.disconnect(hostB); // B is gone; A returns as host
    await t.advance(500);
    expect(t.hub.snapshot().rooms[0]?.hostId).toBe(idOf(t, 0));
    const saved = t.savedGame()?.tick as number;
    await t.wakeSimulation(0); // the first term's late callbacks
    await t.ticks(30);
    expect(t.savedGame()?.tick).toBeGreaterThan(saved);
    expect(host(t).tick).toBeGreaterThan(saved);
  });

  it("pauses the host instead of running ahead while a confirmation is held", async () => {
    const t = await make();
    await t.start();
    await t.ticks(30);
    const release = t.holdConfirmations();
    const start = host(t).tick;
    await t.advance(1500);
    expect(host(t).tick - start).toBeLessThanOrEqual(15 + 7);
    const paused = host(t).tick;
    await release();
    await t.advance(500);
    expect(host(t).tick).toBeGreaterThan(paused + 10);
  });

  it("asks for a full game when a batch number is missing", async () => {
    const t = await make();
    await t.start();
    const watcher = t.sessions[1]?.attach();
    const guest = idOf(t, 1);
    t.delay(1, "down", 50);
    let lost = false;
    for (let i = 0; i < 100 && !lost; i++) {
      await t.advance(10);
      lost = t.loseQueued((m) => kind("b")(m) && m.to === guest);
    }
    expect(lost).toBe(true);
    watcher?.frame(); // drain
    await t.advance(1500);
    expect(watcher?.frame().restored).toBe(true);
    expect(t.game(1)?.batch).toBeGreaterThan(0);
    expect(Math.abs((t.game(1)?.batch as number) - (host(t).batch as number))).toBeLessThanOrEqual(
      1,
    );
  });

  it("keeps a seat that returns after Start out of the round until the next lobby", async () => {
    const t = await make(3);
    await t.disconnect(2);
    await t.start();
    await t.reconnect(2);
    await t.ticks(20);
    const late = t.sessions[2]?.getSnapshot();
    expect(late?.phase).toBe("playing");
    expect(late?.view?.seat).toBeNull();
    expect(late?.view?.game).toBeNull();
    expect(late?.view?.inputEnabled).toBe(false);
    expect(t.game(0)?.seats).toHaveLength(2);
    await t.backToLobby();
    expect(t.sessions[2]?.getSnapshot().phase).toBe("lobby");
  });

  it("a seat that waits gets no gameplay frames, also after it became host", async () => {
    const t = await make(3);
    await t.disconnect(2);
    await t.start();
    await t.reconnect(2);
    const seen: string[] = [];
    t.dropVolatile(2, (m) => {
      seen.push((m.data as { k?: string }).k ?? "");
      return false;
    });
    await t.ticks(30);
    expect(seen.filter((k) => k === "s")).toEqual([]);
    expect(t.sessions[2]?.attach().frame().latest).toBeNull();
    for (let i = 0; i < 2 && t.hostIndex() !== 2; i++) await t.killHost();
    await t.ticks(30);
    expect(t.hostIndex()).toBe(2);
    const frame = t.sessions[2]?.attach().frame();
    expect(frame?.latest).toBeNull();
    expect(frame?.game).toBeNull();
    expect(t.sessions[2]?.getSnapshot().view?.game).toBeNull();
  });

  it("a seat that waited still sees the winner and placements at results", async () => {
    const t = await make(3);
    await run(t, () => t.sessions[0]?.configure({ endAt: 10 }));
    await t.disconnect(2);
    await t.start();
    await t.reconnect(2);
    await t.ticks(10);
    const answer = t.sessions[1]?.attach().act({ type: "add", v: 10 });
    await t.advance(1500);
    expect(await answer).toEqual({ outcome: "accepted" });
    const waiting = t.sessions[2]?.getSnapshot();
    expect(waiting?.phase).toBe("ended");
    expect(waiting?.view?.seat).toBeNull();
    expect(waiting?.view?.result).not.toBeNull();
    expect(waiting?.view?.result).toEqual(t.sessions[0]?.getSnapshot().view?.result);
  });

  it("a press replaced before the next control sample is still sent once", async () => {
    const t = await make();
    await t.start();
    await t.ticks(3);
    for (const player of [0, 1]) {
      t.setControls(player, { dx: 1 }, { x: 0, y: 0, aim: 0 });
      t.setControls(player, { dx: 0 }); // released before any sample was taken
    }
    await t.ticks(6);
    expect(host(t).game.x.map((v) => v >= 1000)).toEqual([true, true]);
  });

  it("held controls do not cross into the next round", async () => {
    const t = await make();
    await run(t, () => t.sessions[0]?.configure({ endAt: 10 }));
    await t.start();
    t.setControls(1, { dx: 1 });
    await t.ticks(5);
    const answer = t.sessions[1]?.attach().act({ type: "add", v: 10 });
    await t.advance(1500);
    expect(await answer).toEqual({ outcome: "accepted" });
    await t.backToLobby();
    await t.start();
    await t.ticks(60);
    expect(host(t).game.x).toEqual([0, 0]);
  });

  it("plays a second round after the first ended; leftovers of round one do nothing", async () => {
    const t = await make();
    await run(t, () => t.sessions[0]?.configure({ endAt: 10 }));
    await t.start();
    const round = t.game(0)?.round as number;
    const handle = t.sessions[1]?.attach();
    const first = handle?.act({ type: "add", v: 10 });
    const second = handle?.act({ type: "add", v: 1 });
    await t.advance(1500);
    expect(await first).toEqual({ outcome: "accepted" });
    expect(await second).toEqual({ outcome: "cancelled" });
    for (const i of [0, 1]) {
      expect(t.sessions[i]?.getSnapshot().phase).toBe("ended");
      expect(t.sessions[i]?.getSnapshot().view?.result).not.toBeNull();
    }
    await t.backToLobby();
    expect(t.sessions[1]?.getSnapshot().view).toBeNull();
    await t.start();
    expect(t.game(0)?.round).not.toBe(round);
    t.setControls(1, { dx: 1 });
    await t.ticks(60);
    expect(host(t).game.total).toBe(0);
    expect(t.game(1)?.game.total).toBe(0);
    expect(t.game(1)?.acts).toEqual({});
    expect(t.sessions[1]?.getSnapshot().view?.result).toBeNull();
  });

  it("ends a relay restart with everyone on the saved game", async () => {
    const t = await make(3);
    await t.start();
    t.setControls(1, { dx: 1 });
    await t.ticks(60);
    const file = t.snapshot();
    const saved = file.rooms[0]?.checkpoint?.state as unknown as { game: RoundState<S> };
    const savedTick = saved.game.tick;
    await t.ticks(30); // play on, then the relay "crashes" back to the file
    await t.restart({ snapshot: file });
    await t.advance(10); // the new worker's first full game is a message away
    expect(t.hostIndex()).toBeGreaterThanOrEqual(0);
    for (const i of [0, 1, 2]) expect(t.game(i)?.tick).toBe(savedTick);
    await t.ticks(30);
    expect(host(t).tick).toBeGreaterThan(savedTick + 20);
  });

  it("hands the role to a player in front when the host's tab is hidden", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(20);
    const old = t.hostIndex();
    await t.setVisible(old, false);
    await t.ticks(5);
    expect(t.hub.snapshot().rooms[0]?.hostId).not.toBe(idOf(t, old));
    const saved = t.savedGame()?.tick as number;
    await t.ticks(30);
    expect(host(t).tick).toBeGreaterThan(saved + 20);
    expect(t.sessions[old]?.getSnapshot().isHost).toBe(false);
  });
});

describe("review fixes", () => {
  it("1: a page whose first news is 'you are host' during play still sends its own controls and actions", async () => {
    const t = await make(2);
    await t.start();
    await t.ticks(30);
    const h = t.hostIndex();
    await t.disconnect(1 - h);
    await t.reload(h);
    await t.ticks(10);
    expect(t.hostIndex()).toBe(h);
    t.setControls(h, { dx: 1 });
    const before = host(t).game.x[h] as number;
    await t.ticks(30);
    expect((host(t).game.x[h] as number) - before).toBeGreaterThan(10);
    const answer = await Promise.race([
      t.act(h, { type: "add", v: 1 }),
      t.ticks(60).then(() => "no answer"),
    ]);
    expect(answer).toEqual({ outcome: "accepted" });
  });
});

describe("review fixes (sizes)", () => {
  it("9: a save over the size limit is not sent, is logged once, and the host pauses", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const big = {
        ...dummy,
        tick(state: S, scratch: unknown, inputs: never, ctx: never) {
          (dummy.tick as (...a: unknown[]) => void)(state, scratch, inputs, ctx);
          if ((ctx as { tick: number }).tick === 10) {
            // Text deflate cannot shrink below the limit (a plain run of "x" would pack to nothing).
            (state as S & { pad?: string }).pad = noise(MAX_SAVE_BYTES * 3);
          }
        },
      } as typeof dummy;
      const t = await createRealtimeTable(big, { players: 2, seed: 5 });
      await t.start();
      await t.ticks(90);
      expect(t.savedGame()?.tick).toBe(7);
      expect(host(t).tick).toBeLessThanOrEqual(7 + MAX_AHEAD_TICKS);
      const logged = errors.mock.calls.filter((c) => String(c[0]).includes("save message"));
      expect(logged).toHaveLength(1);
      expect(String(logged[0]?.[0])).toMatch(/\d{5,} bytes/);
    } finally {
      errors.mockRestore();
    }
  });
});

describe("review fixes (rounds)", () => {
  it("2: a guest offline across back-to-lobby and a new Start drops the old round and waits", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(30);
    const h = t.hostIndex();
    const g = [0, 1, 2].find((i) => i !== h) as number;
    const oldRound = t.game(g)?.round;
    await t.disconnect(g);
    await t.backToLobby();
    await t.start(); // the offline seat is not connected, so it has no seat in round two
    await t.ticks(30);
    await t.reconnect(g);
    await t.advance(5000);
    const view = t.sessions[g]?.getSnapshot().view;
    expect(view?.seat ?? null).toBeNull();
    expect(view?.game ?? null).toBeNull();
    expect(view?.round).not.toBe(oldRound);
  });
});

describe("review fixes (stuck hosts)", () => {
  it("3: two stuck-worker hosts in a row, then a working third gets the role", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(30);
    const a = t.hostIndex();
    t.freezeSimulation(a);
    await t.advance(3500);
    const b = t.hostIndex();
    t.freezeSimulation(b);
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) {
      await t.advance(3500);
      seen.push(t.hostIndex());
    }
    expect(seen).toContain([0, 1, 2].find((i) => i !== a && i !== b));
  });
});

describe("review fixes (host tab)", () => {
  it("8: a host whose tab returns restarts from the last confirmed save, not the last one sent", async () => {
    const t = await make(2);
    await t.start();
    const h = t.hostIndex();
    await t.setVisible(1 - h, false); // nobody in front to take the role
    await t.ticks(5);
    const release = t.holdConfirmations();
    await t.ticks(10); // the save at tick 7 is sent and stays unconfirmed
    expect(host(t).tick).toBeGreaterThanOrEqual(7);
    await t.setVisible(h, false);
    await t.setVisible(h, true);
    expect(t.hostIndex()).toBe(h);
    await t.advance(10); // the worker's load is a message away
    expect(host(t).tick).toBeLessThan(7);
    await release();
  });
});

describe("review fixes (results)", () => {
  it("4: a guest that reloads at the results screen gets the result", async () => {
    const t = await createRealtimeTable(
      { ...dummy, result: (s: S) => (s.total >= 1 ? { winner: null, placements: [] } : null) },
      { players: 2, seed: 5 },
    );
    await t.start();
    await t.ticks(10);
    const g = 1 - t.hostIndex();
    await Promise.race([t.act(g, { type: "add", v: 1 }), t.ticks(60)]);
    await t.ticks(10);
    expect(t.sessions[g]?.getSnapshot().phase).toBe("ended");
    await t.reload(g);
    await t.advance(3000);
    const snap = t.sessions[g]?.getSnapshot();
    expect(snap?.phase).toBe("ended");
    expect(snap?.view?.result ?? null).not.toBeNull();
  });
});

describe("review fixes (second review)", () => {
  it("2: a restore to an older round cancels queued actions instead of applying them to it", async () => {
    const t = await make(2);
    await t.start();
    await t.ticks(10);
    const file = t.snapshot(); // round A is saved here
    await t.backToLobby();
    await t.start(); // round B
    await t.ticks(10);
    const outcomes: string[] = [];
    for (const i of [0, 1]) {
      const handle = t.sessions[i]?.attach();
      // The first goes out at once; the second waits behind it, queued for round B.
      void handle?.act({ type: "add", v: 1 }).then((a) => outcomes.push(a.outcome));
      void handle?.act({ type: "add", v: 100 }).then((a) => outcomes.push(`b:${a.outcome}`));
    }
    await t.advance(40);
    await t.restart({ snapshot: file });
    await t.advance(3000);
    // Nothing queued for round B may run in round A.
    expect(host(t).game.total).toBeLessThan(100);
    expect(outcomes.filter((o) => o.startsWith("b:") && o !== "b:cancelled")).toEqual([]);
    expect(outcomes.filter((o) => o === "b:cancelled")).toHaveLength(2);
  });

  it("2: a restore to the lobby answers queued actions as cancelled", async () => {
    const t = await make(2);
    const file = t.snapshot(); // lobby
    await t.start();
    await t.ticks(10);
    let answered = 0;
    for (const i of [0, 1]) {
      const handle = t.sessions[i]?.attach();
      for (let k = 0; k < 2; k++) void handle?.act({ type: "add", v: 1 }).then(() => answered++);
    }
    await t.advance(40);
    await t.restart({ snapshot: file });
    await t.advance(3000);
    expect(answered).toBe(4);
    for (const i of [0, 1]) expect(t.sessions[i]?.getSnapshot().phase).toBe("lobby");
  });

  it("3: a late lobby confirmation does not stop the round the next Start began", async () => {
    const t = await createRealtimeTable(dummy, { players: 2, seed: 5, latencyMs: 25 });
    const owner = t.sessions[0] as NonNullable<(typeof t.sessions)[0]>;
    await t.run(Promise.all([owner.configure({}), owner.start()]));
    await t.ticks(30);
    expect(owner.getSnapshot().phase).toBe("playing");
    expect(t.hostGame()).not.toBeNull();
    expect(host(t).tick).toBeGreaterThan(10);
    expect(t.savedGame()?.tick).toBeGreaterThan(0);
    expect(t.game(1)).not.toBeNull();
    expect(tickOf(t, 1)).toBeGreaterThan(10);
  });

  it("4: a seat that was away at Start and returned during play joins the next round", async () => {
    const t = await make(3);
    await t.disconnect(2);
    await t.start();
    await t.reconnect(2);
    await t.ticks(10);
    expect(t.game(0)?.seats).toHaveLength(2);
    await t.backToLobby();
    await t.start();
    expect(t.game(0)?.seats).toHaveLength(3);
    expect(t.sessions[2]?.getSnapshot().view?.seat).toBe(2);
  });

  it("9: a shot reports the pair its board was shown, not one worked out later", async () => {
    const t = await make();
    await t.start();
    await t.ticks(30);
    const seen: { from: number; to: number; frac: number }[] = [];
    t.dropVolatile(1, (m) => {
      const d = m.data as { k?: string; s?: { from: number; to: number; frac: number } };
      if (m.from === idOf(t, 1) && d.k === "c" && d.s) seen.push(d.s);
      return false;
    });
    const handle = t.sessions[1]?.attach() as NonNullable<
      ReturnType<Table["sessions"][0]["attach"]>
    >;
    const shown = handle.frame().shown;
    expect(shown).not.toBeNull();
    handle.setControls({ dx: 0 }, { x: 1, y: 2, aim: 3 });
    await t.advance(150); // more snapshots arrive and time moves before and between the samples
    expect(seen.length).toBeGreaterThan(2);
    for (const s of seen) {
      expect(s).toMatchObject({ from: shown?.from.tick, to: shown?.to.tick, frac: shown?.frac });
    }
  });

  it("11: a hidden board keeps the game state current but not an unbounded effect queue", async () => {
    const t = await make();
    await t.start();
    const hidden = t.sessions[1]?.attach() as NonNullable<
      ReturnType<Table["sessions"][0]["attach"]>
    >;
    await t.ticks(3300); // 110 s: 330 "tick" events, never drawn
    expect(t.game(1)?.tick).toBeDefined();
    const events = hidden.frame().events;
    expect(events.length).toBeGreaterThan(0);
    expect(events.length).toBeLessThanOrEqual(8); // about 2 s of effects
    const newest = events[events.length - 1] as { tick: number };
    const latest = hidden.frame().latest?.tick as number;
    expect(latest - newest.tick).toBeLessThanOrEqual(15);
  }, 30_000);

  it("6: a successor owner sees the role during play, after the owner was away for 15 s", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(10);
    const first = t.hostIndex();
    expect(t.sessions[first]?.getSnapshot().isOwner).toBe(true);
    await t.disconnect(first);
    await t.advance(16_500);
    const owners = [0, 1, 2]
      .filter((i) => i !== first)
      .map((i) => t.sessions[i]?.getSnapshot().isOwner);
    expect(owners.filter(Boolean)).toHaveLength(1);
    const next = [0, 1, 2].find((i) => i !== first && t.sessions[i]?.getSnapshot().isOwner);
    for (const i of [0, 1, 2].filter((j) => j !== first)) {
      const known = t.sessions[i]?.getSnapshot().players.find((p) => p.isOwner);
      expect(known?.id).toBe(idOf(t, next as number));
    }
  });
});

describe("review fixes (third review)", () => {
  it("1: a retried Back to lobby from an older round does not abort the round the relay was restored to", async () => {
    const t = await make(2);
    await t.start();
    await t.ticks(10);
    const file = t.snapshot(); // round A, playing
    await t.backToLobby();
    await t.start(); // round B
    await t.ticks(10);
    t.holdConfirmations(); // the relay never stores what the owner does next
    const owner = t.sessions[0] as NonNullable<(typeof t.sessions)[0]>;
    const outcome = owner.backToLobby().then(
      () => "ok",
      (error: Error) => error.name,
    );
    await t.advance(40);
    await t.restart({ snapshot: file }); // back to round A
    await t.advance(3000);
    expect(owner.getSnapshot().phase).toBe("playing");
    const saved = file.rooms[0]?.checkpoint?.state as unknown as { game: RoundState<S> };
    expect(t.game(0)?.round).toBe(saved.game.round);
    expect(await outcome).toBe("GameError");
  });

  it("2: a seat that missed Start hosts the room when it comes to the front after every tab was hidden", async () => {
    const t = await make(3);
    await t.disconnect(2);
    await t.start();
    await t.reconnect(2);
    await t.ticks(10);
    for (const i of [0, 1, 2]) await t.setVisible(i, false);
    await t.advance(20_000); // the watchdog runs out of candidates
    await t.setVisible(2, true);
    await t.advance(4_000);
    expect(t.hostIndex()).toBe(2);
    // It hosts without getting a gameplay view of its own.
    expect(t.sessions[2]?.getSnapshot().view?.game).toBeNull();
    await t.ticks(30);
    expect(host(t).tick).toBeGreaterThan(10);
  });

  it("4: gameplay broadcasts name the round's seats, never 'all' (the relay's roster may be newer)", async () => {
    const t = await make(2);
    await t.start();
    const h = t.hostIndex();
    const to: unknown[] = [];
    t.dropVolatile(h, (m) => {
      if ((m.data as { k?: string }).k === "s") to.push(m.to);
      return false;
    });
    await t.ticks(10);
    expect(to.length).toBeGreaterThan(0);
    expect(to.every((x) => Array.isArray(x) && x.length === 1)).toBe(true);
  });

  it("7: a tap whose trigger was released before the sample fires one shot, not a held burst", async () => {
    const t = await make();
    await t.start();
    await t.ticks(3);
    const g = 1 - t.hostIndex();
    t.setControls(g, { dx: 1 }, { x: 0, y: 0, aim: 0 });
    t.setControls(g, { dx: 0 }); // released before any sample was taken
    await t.ticks(15);
    expect(host(t).game.x[g]).toBe(1000); // one shot, and no held dx afterwards
  });

  it("8: after a rollback to an older round's results, a player who won a later round sees the older result", async () => {
    const withTotal = {
      ...dummy,
      result: (s: S) =>
        s.endAt > 0 && s.total >= s.endAt
          ? { winner: null, placements: [`total ${s.total}`] }
          : null,
    };
    const t = await createRealtimeTable(withTotal, { players: 3, seed: 5 });
    await run(t, () => t.sessions[0]?.configure({ endAt: 10 }));
    await t.disconnect(2);
    await t.start(); // round A: seats 0 and 1, seat 2 waits
    await t.reconnect(2);
    await t.ticks(10);
    expect(await t.act(1, { type: "add", v: 10 })).toEqual({ outcome: "accepted" });
    await t.ticks(30);
    expect(t.sessions[2]?.getSnapshot().phase).toBe("ended");
    const file = t.snapshot(); // round A's results
    await t.backToLobby();
    await run(t, () => t.sessions[0]?.configure({ endAt: 12 }));
    await t.start(); // round B: seat 2 plays
    await t.ticks(10);
    expect(await t.act(2, { type: "add", v: 12 })).toEqual({ outcome: "accepted" });
    await t.ticks(30);
    expect(t.sessions[2]?.getSnapshot().view?.result?.placements).toEqual(["total 12"]);
    await t.restart({ snapshot: file });
    await t.advance(3000);
    for (const i of [0, 1, 2]) {
      expect(t.sessions[i]?.getSnapshot().view?.result?.placements).toEqual(["total 10"]);
    }
  });

  it("9: a guest that reloads at results gets the final board, not only the result", async () => {
    const t = await createRealtimeTable(
      { ...dummy, result: (s: S) => (s.total >= 1 ? { winner: null, placements: [] } : null) },
      { players: 2, seed: 5 },
    );
    await t.start();
    await t.ticks(10);
    const g = 1 - t.hostIndex();
    await Promise.race([t.act(g, { type: "add", v: 1 }), t.ticks(60)]);
    await t.ticks(10);
    await t.reload(g);
    await t.advance(3000);
    const copy = t.game(g);
    expect(copy).not.toBeNull();
    expect(copy?.game.total).toBe(1);
  });

  it("10: after a host change a stationary player's neutral default is sent as a stand-in until the board supplies controls", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(10);
    const sent: { from: string; z: unknown }[] = [];
    for (const i of [0, 1, 2]) {
      t.dropVolatile(i, (m) => {
        const d = m.data as { k?: string; z?: unknown };
        if (d.k === "c") sent.push({ from: m.from, z: d.z });
        return false;
      });
    }
    for (const i of [0, 1, 2]) t.setControls(i, { dx: 0 });
    await t.ticks(5);
    await t.killHost();
    await t.ticks(30);
    const g = [0, 1, 2].find(
      (i) => i !== t.hostIndex() && t.sessions[i]?.getSnapshot().status === "connected",
    ) as number;
    const mark = sent.length;
    await t.ticks(10);
    const after = sent.slice(mark).filter((m) => m.from === idOf(t, g));
    expect(after.length).toBeGreaterThan(3);
    expect(after.every((m) => m.z === 1)).toBe(true);
    t.setControls(g, { dx: 0 });
    const mark2 = sent.length;
    await t.ticks(10);
    const fresh = sent.slice(mark2).filter((m) => m.from === idOf(t, g));
    expect(fresh.length).toBeGreaterThan(3);
    expect(fresh.every((m) => m.z === undefined)).toBe(true);
  });

  it("12: an event that fails to apply on a guest is repaired by a full game, not skipped", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      let failed = false;
      const fragile = {
        ...dummy,
        applyEvent(state: S, event: Ev) {
          if (event.type === "add" && event.v === 13 && !failed) {
            failed = true;
            throw new Error("rules bug");
          }
          (dummy.applyEvent as (s: S, e: Ev) => void)(state, event);
        },
      } as typeof dummy;
      const t = await createRealtimeTable(fragile, { players: 2, seed: 5 });
      await t.start();
      await t.ticks(10);
      const g = 1 - t.hostIndex();
      expect(await t.act(1 - g, { type: "add", v: 13 })).toEqual({ outcome: "accepted" });
      await t.advance(3000);
      expect(failed).toBe(true);
      expect(t.game(g)?.game.total).toBe(13);
      expect(t.game(g)?.batch).toBe(host(t).batch);
      expect(
        errors.mock.calls.filter((c) => String(c[0]).includes("applying an event")),
      ).toHaveLength(1);
    } finally {
      errors.mockRestore();
    }
  });

  it("12: a rules exception in an action refuses it and one in a tick is logged; the round goes on", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const rough = {
        ...dummy,
        tick(state: S, scratch: unknown, inputs: never, ctx: never) {
          if ((ctx as { tick: number }).tick === 12) throw new Error("tick bug");
          (dummy.tick as (...a: unknown[]) => void)(state, scratch, inputs, ctx);
        },
        action(state: S, scratch: unknown, actor: string, action: A, ctx: never) {
          if (action.v === 99) throw new Error("action bug");
          (dummy.action as (...a: unknown[]) => void)(state, scratch, actor, action, ctx);
        },
      } as typeof dummy;
      const t = await createRealtimeTable(rough, { players: 2, seed: 5 });
      await t.start();
      expect(await t.act(1, { type: "add", v: 99 })).toEqual({
        outcome: "refused",
        message: "Something went wrong",
      });
      await t.ticks(60);
      expect(host(t).tick).toBeGreaterThan(40);
      expect(t.savedGame()?.tick).toBeGreaterThan(14);
      expect(await t.act(1, { type: "add", v: 2 })).toEqual({ outcome: "accepted" });
    } finally {
      errors.mockRestore();
    }
  });
});

describe("review fixes (fourth review)", () => {
  it("1: Back to lobby is stamped with the round the UI shows, not the round a fresh host restored", async () => {
    const t = await make(2);
    await t.start();
    await t.ticks(10);
    const file = t.snapshot(); // round A, playing
    await t.backToLobby();
    await t.start(); // round B: the owner's confirmed view shows B
    await t.ticks(10);
    const roundB = t.game(0)?.round;
    await t.disconnect(1); // only the owner comes back, so it is named host
    const release = t.holdConfirmations(); // the takeover confirmation never reaches the owner yet
    await t.restart({ snapshot: file }); // the owner is promoted host and restores round A
    expect(t.hostIndex()).toBe(0);
    expect(t.game(0)?.round).not.toBe(roundB);
    const owner = t.sessions[0] as NonNullable<(typeof t.sessions)[0]>;
    const outcome = owner.backToLobby().then(
      () => "ok",
      (error: Error) => error.name,
    );
    await t.advance(100);
    await release();
    await t.advance(3000);
    expect(await outcome).toBe("GameError");
    expect(owner.getSnapshot().phase).toBe("playing");
    const saved = file.rooms[0]?.checkpoint?.state as unknown as { game: RoundState<S> };
    expect(host(t).round).toBe(saved.game.round);
  });

  it("2: a guest that kept another round's live board gets the results round's final game from the next host", async () => {
    // Round A ends, the relay saves its results, round B starts, then the relay is restored to A's
    // results.
    const scenario = async () => {
      const t = await make(3);
      await t.run(t.sessions[0]?.configure({ endAt: 5 }) as Promise<void>);
      await t.start();
      await t.ticks(10);
      await t.act(t.hostIndex(), { type: "add", v: 10 });
      await t.ticks(10);
      expect(t.sessions[0]?.getSnapshot().phase).toBe("ended");
      const file = t.snapshot(); // results of round A
      const savedA = file.rooms[0]?.checkpoint?.state as unknown as { game: RoundState<S> };
      const roundA = savedA.game.round;
      await t.backToLobby();
      await t.start(); // round B: every guest holds its live board
      await t.ticks(10);
      expect(t.game(0)?.round).not.toBe(roundA);
      await t.setVisible(2, false); // a hidden tab never asks for a full game itself
      const undo = [0, 1, 2].map((i) => t.delay(i, "up", 1500)); // all replies come late
      await t.restart({ snapshot: file });
      const first = t.hostIndex();
      await t.killHost(); // the first replacement host is gone before it delivered
      for (const f of undo) f();
      await t.advance(20_000);
      return { t, first, roundA };
    };
    const { t, first, roundA } = await scenario();
    const left = [0, 1, 2].filter((i) => i !== first);
    for (const i of left) {
      expect(t.sessions[i]?.getSnapshot().phase).toBe("ended");
      expect(t.game(i)?.round).toBe(roundA);
    }
  });

  it("4: a refused session command is never reported as accepted when the relay restarts before the answers", async () => {
    const t = await make(2);
    await t.start();
    await t.ticks(10);
    const g = 1 - t.hostIndex();
    const guest = t.sessions[g] as NonNullable<(typeof t.sessions)[0]>;
    const undo = t.delay(g, "down", 5000); // the answers are still on the way
    const outcomes: string[] = [];
    for (const ready of [false, true]) {
      void guest.setReady(ready).then(
        () => outcomes.push("ok"),
        (error: Error) => outcomes.push(error.name),
      );
    }
    await t.advance(600); // the host handled what reached it and saved
    const file = t.snapshot();
    undo();
    await t.restart({ snapshot: file }); // in-flight answers die with the relay
    await t.advance(6000);
    expect(outcomes).toEqual(["GameError", "GameError"]);
  });
});

/** Runs a session call to its end, like `table.run`, for calls that return a promise. */
async function run(t: Table, call: () => Promise<void> | undefined) {
  const pending = call();
  if (pending) await t.run(pending);
}

describe("result stats", () => {
  type SS = S & { ids: string[] };
  // The result carries whatever `stats` builder is given; keys use the real seat ids.
  const withStats = (stats: ((ids: string[]) => unknown) | null) =>
    createRealtimeTable(
      {
        ...dummy,
        setup: (a: Parameters<typeof dummy.setup>[0]) => ({
          ...dummy.setup(a),
          ids: a.players.map((p) => p.id),
        }),
        result: (s: SS) =>
          s.total >= 1
            ? {
                winner: null,
                placements: [...s.ids],
                ...(stats ? { stats: stats(s.ids) } : {}),
              }
            : null,
      } as unknown as typeof dummy,
      { players: 2, seed: 5 },
    );

  const finish = async (stats: ((ids: string[]) => unknown) | null) => {
    const t = await withStats(stats);
    await t.start();
    await t.ticks(10);
    const g = 1 - t.hostIndex();
    await Promise.race([t.act(g, { type: "add", v: 1 }), t.ticks(60)]);
    await t.ticks(10);
    return t.sessions[g]?.getSnapshot().view?.result as
      | { placements: string[]; stats?: unknown }
      | null
      | undefined;
  };

  it("keeps valid stats for a guest at the results screen", async () => {
    const stats = (ids: string[]) =>
      Object.fromEntries(ids.map((id, i) => [id, { kos: i, dmg: 12.5 }]));
    const result = await finish(stats);
    expect(result?.stats).toEqual(stats(result?.placements ?? []));
  });

  it("drops malformed stats but keeps the result", async () => {
    const bad: ((ids: string[]) => unknown)[] = [
      (ids) => ({ [ids[0] as string]: { kos: Number.NaN } }),
      (ids) => ({ [ids[0] as string]: { kos: "3" } }),
      () => ({ nobody: { kos: 1 } }),
      (ids) => ({ [ids[0] as string]: [1, 2] }),
      (ids) => ({
        [ids[0] as string]: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`k${i}`, i])),
      }),
      () => [1],
      () => "x",
    ];
    for (const stats of bad) {
      const result = await finish(stats);
      expect(result?.placements.length).toBe(2);
      expect(result && "stats" in result).toBe(false);
    }
  });

  it("leaves stats absent when the game gives none", async () => {
    const result = await finish(null);
    expect(result?.placements.length).toBe(2);
    expect(result && "stats" in result).toBe(false);
  });
});

void TICK_MS;

describe("2A design repro", () => {
  it("confirmation lost after storage: the new host installs the latest stored head, not the last confirmed one", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(30);
    const confirmed = t.savedGame()?.tick as number; // stored and confirmed so far
    t.holdConfirmations(); // the relay stores what the host commits, `committed` never arrives
    await t.advance(1500);
    const stored = t.savedGame()?.tick as number;
    expect(stored).toBeGreaterThan(confirmed);
    const next = await t.killHost();
    expect(next).toBeGreaterThan(0);
    await t.advance(10); // the worker's load is a message away
    // The new host starts from the stored head: at or past it, well past the last confirmed.
    expect(host(t).tick).toBeGreaterThanOrEqual(stored);
    expect(host(t).tick).toBeGreaterThan(confirmed);
  });
});

describe("packed saves", () => {
  /** The dummy game with a pad in its state from tick 10: `pad(n)` gives the text. */
  const padded = (pad: (n: number) => string, at = 10) =>
    ({
      ...dummy,
      tick(state: S, scratch: unknown, inputs: never, ctx: never) {
        (dummy.tick as (...a: unknown[]) => void)(state, scratch, inputs, ctx);
        if ((ctx as { tick: number }).tick === at) {
          (state as S & { pad?: string }).pad = pad(MAX_SAVE_BYTES * 2);
        }
      },
    }) as typeof dummy;
  const padOf = (g: RoundState<S> | null) => (g?.game as (S & { pad?: string }) | undefined)?.pad;

  it("a save over the limit as plain JSON still goes when it packs under it", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const t = await createRealtimeTable(
        padded((n) => "abc".repeat(n / 3)),
        { players: 2, seed: 5 },
      );
      await t.start();
      await t.ticks(90);
      // The relay holds a recent save with the whole pad, though its JSON is twice the limit.
      expect((t.savedGame()?.tick as number) > 20).toBe(true);
      expect(padOf(t.savedGame())).toHaveLength(MAX_SAVE_BYTES * 2);
      expect(errors.mock.calls.filter((c) => String(c[0]).includes("save message"))).toEqual([]);
      const stored = t.snapshot().rooms[0]?.checkpoint?.state;
      expect(typeof stored).toBe("string");
      expect(stored as string).toMatch(/^~z1:/);
      expect((stored as string).length).toBeLessThan(MAX_SAVE_BYTES);
    } finally {
      errors.mockRestore();
    }
  });

  it("a save that stays over the limit once packed is not sent and the run pauses", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const t = await createRealtimeTable(padded(noise), { players: 2, seed: 5 });
      await t.start();
      await t.ticks(90);
      expect(t.savedGame()?.tick).toBe(7);
      expect(host(t).tick).toBeLessThanOrEqual(7 + MAX_AHEAD_TICKS);
      expect(errors.mock.calls.filter((c) => String(c[0]).includes("save message"))).toHaveLength(
        1,
      );
    } finally {
      errors.mockRestore();
    }
  });

  it("a dropped save does not move `latest`: a host that comes back commits a state it sent, not the dropped one", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      // The pad is there before the first save, so every save is dropped.
      const t = await createRealtimeTable(padded(noise, 2), { players: 2, seed: 5 });
      await t.start();
      await t.ticks(30);
      const h = t.hostIndex();
      const before = t.snapshot().rooms[0]?.checkpoint?.seq as number;
      await t.disconnect(1 - h);
      await t.disconnect(h);
      await t.reconnect(h);
      await t.advance(500);
      // The comeback commits the head again: the relay holds a newer checkpoint, and it is not
      // one of the dropped (padded) states.
      expect(t.hostIndex()).toBe(h);
      expect(t.snapshot().rooms[0]?.checkpoint?.seq as number).toBeGreaterThan(before);
      expect(t.savedGame()).not.toBeNull();
      expect(padOf(t.savedGame())).toBeUndefined();
    } finally {
      errors.mockRestore();
    }
  });

  it("loseQueued matches a packed save on its unpacked data", async () => {
    const t = await createRealtimeTable(
      padded((n) => "abc".repeat(n / 3), 2),
      { players: 2, seed: 5 },
    );
    await t.start();
    const h = t.hostIndex();
    t.delay(h, "up", 400); // the host's saves stay in flight for a while
    await t.ticks(12);
    const lost = t.loseQueued((m) => {
      const pad = (m.data as { game?: { game?: { pad?: string } } } | null)?.game?.game?.pad;
      return m.channel === "commit" && typeof pad === "string";
    });
    expect(lost).toBe(true);
  });

  it("a new host restores from a packed save and play goes on", async () => {
    const t = await createRealtimeTable(
      padded((n) => "abc".repeat(n / 3)),
      { players: 3, seed: 5 },
    );
    await t.start();
    await t.ticks(60);
    const saved = t.savedGame()?.tick as number;
    expect(saved).toBeGreaterThan(20);
    const old = t.hostIndex();
    const next = await t.killHost();
    expect(next).not.toBe(old);
    await t.ticks(30);
    expect(host(t).tick).toBeGreaterThan(saved);
    expect(padOf(host(t))).toHaveLength(MAX_SAVE_BYTES * 2);
    const guest = [0, 1, 2].find((i) => i !== old && i !== next) as number;
    expect(t.game(guest)?.tick).toBeGreaterThanOrEqual(saved);
  });

  it("packing never touches the rules: the same seed and inputs give the same state", async () => {
    const run = async (pad: (n: number) => string) => {
      const t = await createRealtimeTable(padded(pad), { players: 2, seed: 9 });
      await t.start();
      t.setControls(1, { dx: 1 });
      await t.ticks(60);
      const { pad: _pad, ...rest } = host(t).game as S & { pad?: string };
      return { x: rest.x, total: rest.total, tick: host(t).tick };
    };
    // Same game twice: identical. A different pad (packs to another size) leaves the rules' numbers alone.
    expect(await run((n) => "abc".repeat(n / 3))).toEqual(await run((n) => "abc".repeat(n / 3)));
    expect(await run((n) => "abc".repeat(n / 3))).toEqual(await run((n) => "wxyz".repeat(n / 4)));
  });
});
