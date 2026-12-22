/**
 * `lateJoin` in a real-time room (2A, d44, d125, d140, d143, d227): a joiner is pending until the
 * owner taps "Let in"; the worker adds the seat at a tick boundary (departures first); the seat is
 * Seated, and gets its full game, only when the relay confirmed the head that holds it. Each test
 * is named by its interleaving. The game is a small fixture, not Mine or Die.
 */
import { GameError } from "@games/game";
import { createFakeClock } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { RealtimeSimulation } from "./simulation";
import { createRealtimeTable, type RealtimeTable } from "./testing";
import { defineRealtimeGame, type RoundState, TICK_MS } from "./types";
import type { SimToPage } from "./worker";

/** What one seat costs in `used` (a stand-in for Mine or Die's footprint of a seat). */
const FOOT = 10;

interface S {
  ticks: number;
  /** Bytes the world holds; `admit` refuses when a new seat would pass `limit`. */
  used: number;
  limit: number;
  approve: boolean;
  /** One record per player, kept after the player left. */
  pos: Record<string, number>;
  /** Who plays now. */
  live: string[];
  gone: string[];
  joined: string[];
  log: string[];
}
type A =
  | { type: "place"; n: number }
  | { type: "remove"; n: number }
  | { type: "setLimit"; v: number }
  | { type: "setApprove"; v: boolean };
type Ctl = { dx: number };
type Cfg = Record<string, never>;
type Snap = { t: number; n: number };

function makeGame(late: boolean) {
  return defineRealtimeGame<S, Ctl, A, Cfg, Snap, string>({
    id: late ? "late-join-test" : "late-join-off",
    version: 1,
    minPlayers: 2,
    maxPlayers: 4,
    defaultConfig: {},
    owner: "fixed",
    ...(late && { lateJoin: true as const }),
    ownerWaitMs: () => 20_000,
    approveJoiners: (_config, state) => state?.approve === true,
    admit: (state) => (state.used + FOOT > state.limit ? "The world is full." : null),
    neutralControls: { dx: 0 },
    parseControls: (raw) => (typeof (raw as Ctl)?.dx === "number" ? (raw as Ctl) : null),
    parseAction(raw) {
      const a = raw as A;
      if (!["place", "remove", "setLimit", "setApprove"].includes(a?.type)) {
        throw new GameError("bad action");
      }
      return a;
    },
    setup: ({ players }) => ({
      ticks: 0,
      used: players.length * FOOT,
      limit: 1000,
      approve: false,
      pos: Object.fromEntries(players.map((p) => [p.id, 0])),
      live: players.map((p) => p.id),
      gone: [],
      joined: [],
      log: [],
    }),
    createScratch: () => null,
    tick(state, _scratch, inputs) {
      for (const input of inputs) {
        state.pos[input.player] = (state.pos[input.player] ?? 0) + input.controls.dx;
      }
      state.ticks++;
    },
    action(state, _scratch, _actor, action) {
      if (action.type === "place") {
        if (state.used + action.n > state.limit) throw new GameError("The world is full.");
        state.used += action.n;
      } else if (action.type === "remove") state.used -= action.n;
      else if (action.type === "setLimit") state.limit = action.v;
      else state.approve = action.v;
    },
    playerJoined(state, _scratch, player, ctx) {
      state.pos[player.id] = 0;
      state.live.push(player.id);
      state.joined.push(player.id);
      state.used += FOOT;
      state.log.push(`joined:${player.id}`);
      ctx.emit(`joined:${player.id}`);
    },
    playerGone(state, _scratch, player, ctx) {
      state.live = state.live.filter((id) => id !== player);
      state.gone.push(player);
      state.log.push(`gone:${player}`);
      ctx.emit(`gone:${player}`);
    },
    result: () => null,
    snapshot: (state) => ({ t: state.ticks, n: state.live.length }),
    applyEvent() {},
    predict: () => ({ x: 0, y: 0 }),
  });
}

const game = makeGame(true);
type Table = RealtimeTable<S, Ctl, A, Cfg, Snap, string>;

const make = (players = 3) => createRealtimeTable(game, { players, seed: 3 });
const view = (t: Table, i: number) => t.sessions[i]?.getSnapshot().view;
const idOf = (t: Table, i: number) => t.sessions[i]?.getSnapshot().me as string;
const owner = (t: Table) => t.sessions[0] as Table["sessions"][number];
const GAMEPLAY = ["f", "s", "b", "ka"];

/** Everything delivered to one player, in order: its `k` and payload. */
function listen(t: Table, player: number) {
  const list: { k: string; d: Record<string, unknown> }[] = [];
  const off = t.observe(({ direction, player: p, message }) => {
    if (direction !== "down" || p !== player || message.channel === "commit") return;
    const d = (message.data ?? {}) as Record<string, unknown>;
    list.push({ k: String(d.k ?? ""), d });
  });
  return { list, off, count: (kinds: string[]) => list.filter((m) => kinds.includes(m.k)).length };
}

/** The player leaves for good, and the relay has removed its seat when this resolves. */
const leave = (t: Table, player: number) =>
  t.run(t.sessions[player]?.leaveConfirmed() as Promise<void>);
/** Names of the pending joiners the owner sees, and of the players it lists. */
const joinerNames = (t: Table) => namesOf(owner(t).joiners());
const playerNames = (t: Table) => namesOf(owner(t).getSnapshot().players);
const namesOf = (list: { name: string }[]) => list.map((p) => p.name);

/** Lets the owner's tap through: the worker adds the seat, the relay stores it, the full arrives. */
async function letIn(t: Table, player: number) {
  expect(owner(t).letIn(idOf(t, player))).toBe(true);
  await t.advance(500);
}

describe("late join: the joiner's device id (2B d123)", () => {
  it("a pending joiner carries the device it joined with; a bad or absent one carries none", async () => {
    const cases: [unknown, string | undefined][] = [
      [{ device: "dev-dana" }, "dev-dana"],
      [{ device: 42 }, undefined],
      [{ device: "x".repeat(65) }, undefined],
      [{ device: "" }, undefined],
      [undefined, undefined],
    ];
    for (const [meta, device] of cases) {
      const t = await make(2);
      await t.start();
      await t.ticks(10);
      const i = await t.addPlayer("Dana", meta as never);
      await t.advance(500);
      const [joiner] = owner(t).joiners();
      expect(joiner).toEqual({
        id: idOf(t, i),
        name: "Dana",
        why: null,
        ...(device !== undefined && { device }),
      });
      expect("device" in (joiner as object)).toBe(device !== undefined);
    }
  });
});

describe("late join: the owner's tap seats a pending joiner", () => {
  it("three seats, a fourth is pending with no game data, then let in; a fifth is refused", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(10);
    const dana = t.sessions.length;
    const heard = listen(t, dana);
    const j = await t.addPlayer("Dana");
    expect(j).toBe(dana);
    await t.advance(500);

    // Pending: on the roster, nothing else.
    expect(view(t, j)).toMatchObject({ game: null, seat: null, pending: { why: null } });
    expect(t.sessions[j]?.getSnapshot().isPlayer).toBe(false);
    expect(owner(t).getSnapshot().view?.joiners).toEqual([
      { id: idOf(t, j), name: "Dana", why: null },
    ]);
    expect(owner(t).joiners()).toHaveLength(1);
    expect(heard.count(GAMEPLAY)).toBe(0);
    // No guest sees the control.
    expect(view(t, 1)?.joiners).toBeUndefined();

    // The tap: the worker adds the seat at its next tick boundary.
    await letIn(t, j);
    const head = t.hostGame() as RoundState<S>;
    expect(head.seats).toEqual([idOf(t, 0), idOf(t, 1), idOf(t, 2), idOf(t, j)]);
    expect(head.seatGen).toBe(1);
    expect(head.game.joined).toEqual([idOf(t, j)]);
    expect(t.savedGame()?.seats).toContain(idOf(t, j));

    // Only now does the joiner get the game, and it is a player.
    expect(heard.count(["f"])).toBeGreaterThanOrEqual(1);
    expect(view(t, j)?.pending).toBeUndefined();
    expect(view(t, j)?.game?.seats).toHaveLength(4);
    expect(view(t, j)?.seat).toBe(3);
    expect(t.sessions[j]?.getSnapshot().isPlayer).toBe(true);
    expect(playerNames(t)).toContain("Dana");
    expect(owner(t).joiners()).toEqual([]);
    expect(view(t, 1)?.game?.seats).toHaveLength(4);
    expect(view(t, 1)?.game?.seatGen).toBe(1);

    // Its input counts.
    t.setControls(j, { dx: 2 });
    await t.ticks(10);
    expect((t.hostGame() as RoundState<S>).game.pos[idOf(t, j)]).toBeGreaterThan(0);
    expect(view(t, j)?.inputEnabled).toBe(true);

    // The room is full: a fifth cannot even join.
    await expect(t.addPlayer("Eve")).rejects.toThrow();
  });

  it("pending survives a reload of the joiner and a host re-announcement", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(10);
    const j = await t.addPlayer("Dana");
    await t.advance(300);

    await t.reload(j);
    await t.advance(500);
    expect(view(t, j)).toMatchObject({ game: null, pending: { why: null } });
    expect(owner(t).joiners()).toHaveLength(1);

    // The owner drops and returns: a new host epoch, the same checkpoint.
    const epoch = t.epoch();
    await t.disconnect(0);
    await t.advance(1_000);
    expect(view(t, j)?.pending).toBeDefined();
    await t.reconnect(0);
    await t.advance(1_500);
    expect(t.epoch()).not.toBe(epoch);
    expect(view(t, j)).toMatchObject({ game: null, pending: { why: null } });
    expect(joinerNames(t)).toEqual(["Dana"]);
    expect((t.hostGame() as RoundState<S>).seats).toHaveLength(3);
  });

  it("an admitted seat that reconnects is not prompted again (drop is not departure)", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(10);
    const j = await t.addPlayer("Dana");
    await letIn(t, j);
    const before = t.hostGame() as RoundState<S>;
    expect(before.seatGen).toBe(1);

    await t.disconnect(j);
    await t.advance(1_000);
    expect(owner(t).joiners()).toEqual([]);
    await t.reconnect(j);
    await t.advance(1_000);
    await t.disconnect(1);
    await t.advance(500);
    await t.reconnect(1);
    await t.advance(1_000);

    const after = t.hostGame() as RoundState<S>;
    expect(after.seats).toEqual(before.seats); // same index, same generation: not a departure
    expect(after.seatGen).toBe(1);
    expect(after.game.gone).toEqual([]);
    expect(owner(t).joiners()).toEqual([]);
    expect(view(t, j)?.pending).toBeUndefined();
    expect(view(t, j)?.game?.seats).toEqual(after.seats);
    expect(view(t, 1)?.game?.seats).toEqual(after.seats);
    expect(view(t, 1)?.inputEnabled).toBe(true);
  });

  it("a join while the owner is away stays pending and is shown when play is on again", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(10);
    await t.setVisible(0, false);
    expect(t.hostGame()).toBeNull(); // the run is stopped: no tick boundary can come
    const j = await t.addPlayer("Dana");
    await t.advance(2_000);
    expect(view(t, j)?.pending).toBeDefined();
    expect(owner(t).letIn(idOf(t, j))).toBe(false); // no run to take the tap

    await t.setVisible(0, true);
    await t.advance(1_500);
    expect(joinerNames(t)).toEqual(["Dana"]);
    expect(view(t, j)?.pending).toBeDefined();
    expect((t.hostGame() as RoundState<S>).seats).toHaveLength(3);
    await letIn(t, j);
    expect((t.hostGame() as RoundState<S>).seats).toHaveLength(4);
  });
});

describe("late join: approval off and on", () => {
  it("approval off: the control has no Refuse; the tap seats the joiner", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(10);
    expect(owner(t).approveJoiners()).toBe(false);
    const j = await t.addPlayer("Dana");
    await t.advance(300);
    expect(owner(t).joiners()).toHaveLength(1);
    await letIn(t, j);
    expect(view(t, j)?.game).not.toBeNull();
  });

  it("approval on: Let in and Refuse; a refused seat is kicked and never gets game data", async () => {
    const t = await make(3);
    await t.start();
    expect((await t.act(0, { type: "setApprove", v: true })).outcome).toBe("accepted");
    await t.advance(1_000);
    expect(owner(t).approveJoiners()).toBe(true);

    const eve = t.sessions.length;
    const heardEve = listen(t, eve);
    await t.addPlayer("Eve");
    await t.advance(300);
    expect(joinerNames(t)).toEqual(["Eve"]);
    expect(owner(t).refuse(idOf(t, eve))).toBe(true);
    await t.advance(500);
    expect(t.sessions[eve]?.getSnapshot().closed).toMatchObject({ reason: "kicked" });
    expect(heardEve.count(GAMEPLAY)).toBe(0);
    expect(owner(t).joiners()).toEqual([]);
    expect((t.hostGame() as RoundState<S>).seats).toHaveLength(3);
    expect(owner(t).refuse(idOf(t, 1))).toBe(false); // a seat is not refused, only a pending joiner

    // The next joiner is let in as usual.
    const dana = await t.addPlayer("Dana");
    await t.advance(300);
    await letIn(t, dana);
    expect((t.hostGame() as RoundState<S>).seats).toHaveLength(4);
  });
});

describe("late join: admission reserve (d143)", () => {
  it("at the limit a let-in is refused and the joiner stays pending; after room is made the next passes", async () => {
    const t = await make(3);
    await t.start();
    await t.act(0, { type: "setLimit", v: 35 }); // three seats use 30; a fourth would use 40
    const j = await t.addPlayer("Dana");
    await t.advance(300);
    const heard = listen(t, j);

    expect(owner(t).letIn(idOf(t, j))).toBe(true);
    await t.advance(500);
    expect((t.hostGame() as RoundState<S>).seats).toHaveLength(3);
    expect(owner(t).joiners()).toEqual([
      { id: idOf(t, j), name: "Dana", why: "The world is full." },
    ]);
    expect(view(t, j)?.pending).toEqual({ why: "The world is full." });
    expect(view(t, j)?.game).toBeNull();
    expect(heard.count(GAMEPLAY)).toBe(0);
    expect(t.savedGame()?.seats).toHaveLength(3);

    // A building is removed: the next tap passes.
    await t.act(0, { type: "remove", n: 10 });
    await letIn(t, j);
    expect((t.hostGame() as RoundState<S>).seats).toHaveLength(4);
    expect(view(t, j)?.game).not.toBeNull();
    expect(view(t, j)?.pending).toBeUndefined();
  });

  it("a let-in and a place taking the last bytes on one tick: the let-in passes, the place is refused", () => {
    const { sim } = simOf(game, 3);
    // 3 seats use 30 of 40: room for one seat or for 10 more bytes, not both.
    sim.handle({ t: "action", player: "p1", n: 1, action: { type: "setLimit", v: 40 } });
    sim.handle({ t: "letin", player: { id: "late", name: "Late" } });
    sim.handle({ t: "action", player: "p1", n: 2, action: { type: "place", n: 10 } });
    const state = sim.current() as RoundState<S>;
    expect(state.seats).toEqual(["p1", "p2", "p3", "late"]); // admissions run before the actions
    expect(state.game.used).toBe(40); // the seat took the last bytes
    expect(state.acts.p1).toMatchObject({ n: 2, ok: false, error: "The world is full." });
  });
});

describe("late join: the seat lifecycle", () => {
  it("fourth seat replaced ten times: seats never pass 4, seatGen rises by 2, no wire record is left", async () => {
    const t = await make(4);
    await t.start();
    await t.ticks(10);
    const snaps: number[] = [];
    t.observe(({ direction, player, message }) => {
      const d = message.data as { k?: string; a?: number[] } | undefined;
      if (direction === "down" && player === 1 && d?.k === "s") snaps.push((d.a ?? []).length);
    });
    let leaver = 3;
    const left: string[] = [];
    for (let cycle = 1; cycle <= 10; cycle++) {
      left.push(idOf(t, leaver));
      await leave(t, leaver);
      await t.advance(200);
      const j = await t.addPlayer(`Guest ${cycle}`);
      await t.advance(200);
      await letIn(t, j);
      const head = t.hostGame() as RoundState<S>;
      expect(head.seats).toHaveLength(4);
      expect(head.seats).not.toContain(left[left.length - 1]);
      expect(head.seatGen).toBe(2 * cycle);
      expect(view(t, j)?.game?.seatGen).toBe(2 * cycle);
      expect(view(t, 1)?.game?.seats).toEqual(head.seats);
      leaver = j;
    }
    const head = t.hostGame() as RoundState<S>;
    // No wire record of a departed seat: the head's action answers are for current seats only.
    expect(Object.keys(head.acts).every((id) => head.seats.includes(id))).toBe(true);
    // The departed players' records stay in State, as the game's hook decides.
    expect(head.game.gone).toEqual(left);
    for (const id of left) expect(head.game.pos[id]).toBeDefined();
    expect(head.game.live).toEqual(head.seats);
    // Every snapshot's acks had one entry per seat (4 throughout: a seat is replaced one for one).
    expect(snaps.length).toBeGreaterThan(20);
    expect(snaps.every((n) => n === 4 || n === 3)).toBe(true);
    expect(snaps.slice(-5).every((n) => n === 4)).toBe(true);
    expect(owner(t).getSnapshot().players).toHaveLength(4); // a departed seat leaves the list
  });

  it("leave and let-in on one tick: the departure is applied first, the let-in passes", () => {
    const { sim, clock, out } = simOf(game, 4);
    expect((sim.current() as RoundState<S>).seats).toHaveLength(4);
    // Both arrive before the next tick: a seat leaves, and the owner's tap for a new one.
    sim.handle({ t: "gone", player: "p4" });
    sim.handle({ t: "letin", player: { id: "late", name: "Late" } });
    expect((sim.current() as RoundState<S>).seats).toHaveLength(4); // nothing yet: a tick boundary
    clock.advance(TICK_MS * 2 + 1);
    const state = sim.current() as RoundState<S>;
    expect(state.seats).toEqual(["p1", "p2", "p3", "late"]);
    expect(state.seatGen).toBe(2);
    expect(state.game.log).toEqual(["gone:p4", "joined:late"]); // departure first
    expect(state.game.gone).toEqual(["p4"]);
    const changes = out.flatMap((m) => (m.t === "batch" ? (m.seats ?? []) : []));
    expect(changes).toEqual([
      { g: 1, seats: ["p1", "p2", "p3"] },
      { g: 2, seats: ["p1", "p2", "p3", "late"] },
    ]);
    const snapshot = out.find(
      (m): m is Extract<SimToPage, { t: "snapshot" }> => m.t === "snapshot",
    );
    expect(snapshot?.sg).toBe(2);
    expect(snapshot?.acks).toHaveLength(4);
  });

  it("a seat that dropped is sent no snapshot or batch until its full game went out again", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(10);
    await t.disconnect(1);
    const heard = listen(t, 1);
    await t.advance(500); // the host ticks on; the seat is not ready, so nothing is sent to it
    expect(heard.count(["s", "b"])).toBe(0);
    await t.reconnect(1);
    await t.advance(300);
    const kinds = heard.list.map((m) => m.k).filter((k) => ["f", "s", "b"].includes(k));
    expect(kinds[0]).toBe("f");
    expect(kinds).toContain("s");
  });

  it("a departure's knock-out events travel in a batch under the old seating, the seats event after", () => {
    const { sim, clock, out } = simOf(game, 4);
    sim.handle({ t: "gone", player: "p4" });
    clock.advance(TICK_MS * 2 + 1);
    const batches = out.filter((m): m is Extract<SimToPage, { t: "batch" }> => m.t === "batch");
    const goneAt = batches.findIndex((b) => b.events.some(([, e]) => e === "gone:p4"));
    const seatsAt = batches.findIndex((b) => (b.seats ?? []).length > 0);
    expect(goneAt).toBeGreaterThanOrEqual(0);
    expect(batches[goneAt]?.seats).toBeUndefined(); // still the old seating
    expect(seatsAt).toBeGreaterThan(goneAt);
  });

  it("a seat change flushes its batch before the save, so the save never runs ahead of the seats event", () => {
    const { sim, clock, out } = simOf(game, 3);
    sim.handle({ t: "letin", player: { id: "late", name: "Late" } });
    clock.advance(TICK_MS * 2 + 1);
    const seatsAt = out.findIndex((m) => m.t === "batch" && (m.seats ?? []).length > 0);
    const saveAt = out.findIndex((m) => m.t === "save");
    expect(seatsAt).toBeGreaterThanOrEqual(0);
    expect(saveAt).toBeGreaterThan(seatsAt);
    const save = out[saveAt] as Extract<SimToPage, { t: "save" }>;
    const batchNo = Math.max(
      ...out.flatMap((m, i) => (m.t === "batch" && i < saveAt ? [m.b] : [])),
    );
    expect((save.state as RoundState<S>).batch).toBe(batchNo);
  });

  it("a peer that drops between the tap and the tick boundary is seated as not connected", () => {
    const seen: boolean[] = [];
    const spy = {
      ...game,
      tick(...args: Parameters<typeof game.tick>) {
        const seat = args[2].find((i) => i.player === "late");
        if (seat) seen.push(seat.connected);
        return game.tick(...args);
      },
    } as typeof game;
    const { sim, clock } = simOf(spy, 3);
    sim.handle({ t: "letin", player: { id: "late", name: "Late" }, connected: true });
    sim.handle({ t: "connected", player: "late", connected: false }); // dropped before the boundary
    clock.advance(TICK_MS * 2 + 1);
    expect((sim.current() as RoundState<S>).seats).toContain("late");
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((c) => c === false)).toBe(true);
  });

  it("a let-in queued for a peer that left is dropped", () => {
    const { sim, clock } = simOf(game, 3);
    sim.handle({ t: "letin", player: { id: "late", name: "Late" } });
    sim.handle({ t: "gone", player: "late" });
    clock.advance(TICK_MS * 3);
    expect((sim.current() as RoundState<S>).seats).toEqual(["p1", "p2", "p3"]);
  });

  it("owner drops between let-in and storage: the joiner stays pending, gets no full, is prompted again", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(10);
    const j = await t.addPlayer("Dana");
    await t.advance(300);
    const heard = listen(t, j);
    const dana = idOf(t, j);

    const slow = t.delay(0, "up", 300); // the owner's commits are slow to reach the relay
    expect(owner(t).letIn(dana)).toBe(true);
    await t.advance(40); // the tick boundary passed: the head holding Dana is in flight
    expect(
      t.loseQueued((m) => {
        const round = (m.data as { game?: { seats?: string[] } } | null)?.game;
        return m.channel === "commit" && (round?.seats ?? []).includes(dana);
      }),
    ).toBe(true);
    await t.disconnect(0);
    slow();
    // Whatever else was in flight died with the socket; the relay never stored a head with Dana.
    await t.advance(2_000);
    expect(t.savedGame()?.seats).not.toContain(dana);
    await t.reconnect(0);
    await t.advance(1_500);

    expect((t.hostGame() as RoundState<S>).seats).toHaveLength(3);
    expect(heard.count(["f", "s", "b"])).toBe(0);
    expect(view(t, j)).toMatchObject({ game: null, pending: { why: null } });
    expect(joinerNames(t)).toEqual(["Dana"]); // prompted again
    await letIn(t, j);
    expect(view(t, j)?.game?.seats).toContain(dana);
  });

  it("owner drops between storage and committed: seated from the checkpoint, no second prompt", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(10);
    const j = await t.addPlayer("Dana");
    await t.advance(300);
    const dana = idOf(t, j);
    const heard = listen(t, j);

    const release = t.holdConfirmations(); // the relay stores, the ack never arrives
    expect(owner(t).letIn(dana)).toBe(true);
    await t.advance(400);
    expect(t.savedGame()?.seats).toContain(dana); // stored
    expect(view(t, j)?.game).toBeNull(); // but never confirmed: no full yet
    expect(heard.count(["f"])).toBe(0);
    expect(t.sessions[j]?.getSnapshot().isPlayer).toBe(false);

    await t.disconnect(0);
    await t.advance(1_000);
    await t.reconnect(0);
    await t.advance(1_500);

    // The new term's first full goes to every connected seat of the head, Dana included.
    expect(heard.count(["f"])).toBeGreaterThanOrEqual(1);
    expect(view(t, j)?.pending).toBeUndefined();
    expect(view(t, j)?.game?.seats).toContain(dana);
    expect(owner(t).joiners()).toEqual([]); // no second prompt
    expect(t.sessions[j]?.getSnapshot().isPlayer).toBe(true);
    await release(); // the host was held at MAX_AHEAD_TICKS until the relay confirms
    await t.advance(500);
    // Only now is its input accepted.
    t.setControls(j, { dx: 3 });
    await t.ticks(10);
    expect((t.hostGame() as RoundState<S>).game.pos[dana]).toBeGreaterThan(0);
    expect(playerNames(t)).toContain("Dana");
  });

  it("rf from an unconfirmed seat: no full; after committed it gets one", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(10);
    const j = await t.addPlayer("Dana");
    await t.advance(300);
    const heard = listen(t, j);
    const release = t.holdConfirmations();
    expect(owner(t).letIn(idOf(t, j))).toBe(true);
    await t.advance(400);
    expect(t.hostGame()?.seats).toContain(idOf(t, j)); // Admitted

    const round = (t.hostGame() as RoundState<S>).round;
    // Two asks, more than FULL_MIN_GAP_MS apart (the held host would lose its term after 3 s).
    for (let n = 0; n < 2; n++) {
      t.sendRaw(j, "host", { k: "rf", r: round, b: 0 });
      await t.advance(1_100);
    }
    expect(heard.count(["f"])).toBe(0);
    expect(heard.count(["s", "b"])).toBe(0); // not in the audience either

    await release();
    await t.advance(500);
    expect(heard.count(["f"])).toBeGreaterThanOrEqual(1);
    expect(view(t, j)?.game?.seats).toContain(idOf(t, j));
  });

  it("join races Start: before and after the Start commit both end pending, the room never locks", async () => {
    const t = await make(2);
    // The owner's page hears of the first joiner late: the relay has it before Start, the host
    // does not.
    await t.run(Promise.all([0, 1].map((i) => t.sessions[i]?.setReady(true) as Promise<void>)));
    const slow = t.delay(0, "down", 1_000);
    const before = t.sessions.length;
    const early = await t.addPlayer("Early");
    expect(early).toBe(before);
    await t.run(owner(t).start()); // the Start commit reaches the relay after Early's join
    slow();
    await t.advance(2_000);
    const late = await t.addPlayer("Late");
    await t.advance(1_000);

    expect(t.snapshot().rooms[0]?.locked).toBe(false);
    for (const j of [early, late]) {
      expect(view(t, j)).toMatchObject({ game: null, pending: { why: null } });
    }
    expect((t.hostGame() as RoundState<S>).seats).toHaveLength(2);
    expect(joinerNames(t)).toEqual(["Early", "Late"]);
    await letIn(t, early);
    expect((t.hostGame() as RoundState<S>).seats).toContain(idOf(t, early));
  });

  it("join while no host: pending after the takeover; a seat that left meanwhile is removed at the first tick", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(10);
    const gone = idOf(t, 2);
    await t.disconnect(0);
    await t.advance(1_000);
    const j = await t.addPlayer("Dana"); // joins during the owner's wait
    await leave(t, 2); // and a seat leaves while there is no host
    await t.advance(1_000);
    expect(t.hostIndex()).toBe(-1);

    await t.reconnect(0);
    await t.advance(1_500);
    const head = t.hostGame() as RoundState<S>;
    expect(head.seats).toEqual([idOf(t, 0), idOf(t, 1)]); // removed at the first tick
    expect(head.game.gone).toEqual([gone]);
    expect(head.seatGen).toBe(1);
    expect(view(t, j)).toMatchObject({ game: null, pending: { why: null } });
    expect(joinerNames(t)).toEqual(["Dana"]);
    expect(view(t, 1)?.game?.seats).toEqual(head.seats);
  });

  it("pending guest sends input: the worker gets none and the seat gets no game data", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(10);
    const j = await t.addPlayer("Dana");
    await t.advance(300);
    const heard = listen(t, j);
    const before = t.hostGame() as RoundState<S>;
    const dana = idOf(t, j);
    const base = { r: before.round, e: t.epoch() };

    t.sendRaw(j, "host", { k: "c", ...base, g: 1, n: 1, t: t.clock.now(), f: 1, c: { dx: 9 } });
    t.sendRaw(j, "host", { k: "a", ...base, n: 1, a: { type: "place", n: 5 } });
    t.sendRaw(j, "host", { k: "rf", r: before.round, b: 0 });
    t.sendRaw(j, "host", { k: "kq", r: before.round, key: null });
    await t.advance(2_500);

    const after = t.hostGame() as RoundState<S>;
    expect(after.game.used).toBe(before.game.used);
    expect(after.game.pos[dana]).toBeUndefined();
    expect(after.acts[dana]).toBeUndefined();
    expect(after.seats).toHaveLength(3);
    expect(heard.count(GAMEPLAY)).toBe(0);
    expect(view(t, j)?.game).toBeNull();
  });

  it("snapshot before seats event: the guest skips the newer snapshot, applies the next after the event; a lost batch makes it send rf", async () => {
    const t = await make(3);
    await t.start();
    await t.ticks(10);
    const j = await t.addPlayer("Dana");
    await t.advance(300);

    // The normal order: the batch that announces the new generation goes out at the boundary, before
    // the save and before any snapshot of that generation, so no snapshot is dropped.
    const order: string[] = [];
    t.observe(({ direction, player, message }) => {
      const d = message.data as { k?: string; sg?: number; sv?: unknown } | undefined;
      if (direction !== "down" || player !== 1 || !d) return;
      if (d.k === "s" && d.sg === 1) order.push("snapshot sg 1");
      if (d.k === "b" && d.sv) order.push("seats event");
    });
    await letIn(t, j);
    expect(order[0]).toBe("seats event");
    expect(order).toContain("snapshot sg 1");
    expect(view(t, 1)?.game?.seatGen).toBe(1);
    const h1 = (t.sessions[1] as Table["sessions"][number]).attach();
    const tickAfter = h1.frame().latest?.tick as number;
    await t.ticks(10);
    expect(h1.frame().latest?.tick as number).toBeGreaterThan(tickAfter); // snapshots apply again

    // A seat leaves and the batch with its seats event is lost on the way to guest 1: the guest
    // skips the snapshots of the newer generation, then asks for a full game after a second.
    const gone = idOf(t, 2);
    const slow = t.delay(1, "down", 300);
    await leave(t, 2);
    await t.advance(150); // the tick boundary passed: the batch is in flight to guest 1
    expect(
      t.loseQueued((m) => {
        const d = m.data as { k?: string; sv?: unknown } | undefined;
        return m.to === idOf(t, 1) && d?.k === "b" && d.sv !== undefined;
      }),
    ).toBe(true);
    slow();
    await t.advance(400);
    const staleTick = h1.frame().latest?.tick as number;
    expect(view(t, 1)?.game?.seatGen).toBe(1); // it never learned of the departure
    await t.advance(400);
    expect(view(t, 1)?.game?.seatGen).toBe(1);
    expect(h1.frame().latest?.tick as number).toBe(staleTick); // generation 2 snapshots are skipped
    await t.advance(1_500); // `rf` after SEATS_WAIT_MS, answered with a full game
    expect(view(t, 1)?.game?.seatGen).toBe(2);
    expect(view(t, 1)?.game?.seats).not.toContain(gone);
    expect(h1.frame().latest?.tick as number).toBeGreaterThan(staleTick + 10);
  });

  it("no auto let-in: a joiner stays pending for a minute of play; the tap is applied at the next tick boundary", async () => {
    const t = await make(3);
    await t.start();
    const j = await t.addPlayer("Dana");
    await t.advance(60_000);
    expect(view(t, j)).toMatchObject({ game: null, pending: { why: null } });
    expect((t.hostGame() as RoundState<S>).seats).toHaveLength(3);
    expect((t.hostGame() as RoundState<S>).seatGen).toBe(0);
    expect(owner(t).joiners()).toHaveLength(1);

    const tick = (t.hostGame() as RoundState<S>).tick;
    expect(owner(t).letIn(idOf(t, j))).toBe(true);
    await t.advance(100);
    const head = t.hostGame() as RoundState<S>;
    expect(head.seats).toContain(idOf(t, j));
    expect(head.game.log.some((l) => l.startsWith("joined:"))).toBe(true);
    expect(head.tick - tick).toBeLessThanOrEqual(5);
  });
});

describe("late join: the definition", () => {
  it("lateJoin without owner: fixed is refused when the game is defined", () => {
    const bad = () =>
      defineRealtimeGame<S, Ctl, A, Cfg, Snap, string>({
        ...game,
        id: "late-no-owner",
        owner: undefined,
      });
    expect(bad).toThrow(/lateJoin.*owner: "fixed"/);
    expect(() => makeGame(true)).not.toThrow();
  });
});

describe("late join: rounds without the opt-in are unchanged", () => {
  it("no seatGen in the head, no sg in snapshots, no seats event, no joiners in the view", async () => {
    const off = makeGame(false);
    const t = await createRealtimeTable(off, { players: 3, seed: 3 });
    const kinds: Record<string, unknown>[] = [];
    t.observe(({ direction, player, message }) => {
      if (direction !== "down" || player !== 1) return;
      kinds.push((message.data ?? {}) as Record<string, unknown>);
    });
    await t.start();
    await t.ticks(30);
    const head = t.hostGame() as RoundState<S>;
    expect("seatGen" in head).toBe(false);
    const keys = ["f", "round", "tick", "rng", "seats", "game", "batch", "acts"];
    expect(Object.keys(head)).toEqual(keys);
    const snapshots = kinds.filter((d) => d.k === "s");
    expect(snapshots.length).toBeGreaterThan(5);
    expect(snapshots.every((d) => !("sg" in d))).toBe(true);
    expect(kinds.filter((d) => d.k === "b").every((d) => !("sv" in d))).toBe(true);
    expect(t.sessions[1]?.getSnapshot().view).not.toHaveProperty("joiners");
    expect(t.sessions[1]?.getSnapshot().view).not.toHaveProperty("pending");
    expect(t.sessions[0]?.letIn("nobody")).toBe(false);
    expect(t.sessions[0]?.joiners()).toEqual([]);
  });
});

/** A bare simulation on a fake clock with `seats` players p1.. and a limit of 1000. */
function simOf(definition: ReturnType<typeof makeGame>, seats: number) {
  const clock = createFakeClock();
  const out: SimToPage[] = [];
  const sim = new RealtimeSimulation(definition, clock, (m) => out.push(m));
  const players = Array.from({ length: seats }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}` }));
  sim.handle({ t: "start", sim: 1, players, config: {}, seed: 1, round: 1, offset: 0 });
  return { sim, clock, out };
}
