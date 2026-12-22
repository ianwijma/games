/**
 * 2A in Mine or Die: the owner leads and players join a running round (d89, d130, d195, d226,
 * d227). Pure rules on the rig; the let-in through the whole runtime (`createRealtimeTable`), each
 * named by its interleaving.
 */
import { createRandom } from "@games/game";
import type { RoundState } from "@games/realtime";
import { createRealtimeTable, type RealtimeTable } from "@games/realtime/testing";
import { describe, expect, it } from "vitest";
import { TICKS_PER_MINUTE } from "./day";
import { game } from "./game";
import { pitCentre } from "./gen";
import { normaliseConfig, parseAction } from "./parse";
import { admitReason, joinPlayer } from "./seats";
import { applyEventTo, snapshotOf } from "./sync";
import { createRig } from "./testing";
import { tools } from "./tools/host";
import { TUNING } from "./tuning";
import type { Action, Config, Controls, Event, Head, Snapshot } from "./types";

type Table = RealtimeTable<Head, Controls, Action, Config, Snapshot, Event>;
type Round = RoundState<Head>;

const C = pitCentre(128);
const SEED = 21;

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

async function newTable(players: number, config: Config = {}): Promise<Table> {
  const t = (await createRealtimeTable(game, { players, tools })) as Table;
  await t.run(t.sessions[0]?.configure({ seed: SEED, ...config }) as Promise<void>);
  await t.start();
  return t;
}

const hostRound = (t: Table): Round => must(t.hostGame());
const idOf = (t: Table, i: number): string => must(t.sessions[i]?.getSnapshot().me);
const owner = (t: Table) => must(t.sessions[0]);

/** The owner's tap, and the tick boundary that takes it. */
async function letIn(t: Table, i: number): Promise<void> {
  expect(owner(t).letIn(idOf(t, i))).toBe(true);
  await t.advance(500);
}

/** A joiner on the roster, pending, as the owner sees it. */
async function join(t: Table, name = "Dana"): Promise<number> {
  const j = await t.addPlayer(name);
  await t.advance(300);
  return j;
}

describe("the settings (d130)", () => {
  it("the lobby's values are copied into the round and read by the hooks", () => {
    expect(game.ownerWaitMs?.({}, null)).toBe(120_000);
    // The owner can always refuse (d228): no setting, the hook is always true.
    expect(game.approveJoiners?.({}, null)).toBe(true);
    expect(game.ownerWaitMs?.({ ownerWait: 10 }, null)).toBe(600_000);
    const rig = createRig(2, { config: { ownerWait: 5 } });
    expect(rig.state.ownerWait).toBe(5);
    // In a round the round's value wins over the lobby's.
    expect(game.ownerWaitMs?.({ ownerWait: 1 }, rig.head)).toBe(300_000);
    expect(game.approveJoiners?.({}, rig.head)).toBe(true);
    expect(createRig(1).state).toMatchObject({ ownerWait: 2 });
  });

  it("the config takes 1, 2, 5 or 10 minutes; anything else is dropped; no approval setting", () => {
    for (const m of TUNING.ownerWaitChoices) {
      expect(normaliseConfig({ ownerWait: m }).ownerWait).toBe(m);
    }
    expect(normaliseConfig({ ownerWait: 3 }).ownerWait).toBeUndefined();
    expect(normaliseConfig({ ownerWait: "5" }).ownerWait).toBeUndefined();
    expect(normaliseConfig({ approveJoiners: true })).not.toHaveProperty("approveJoiners");
  });

  it("the lobby's picks cover every seat of a full room, not four", () => {
    const picks = Object.fromEntries(
      Array.from({ length: TUNING.maxSeats }, (_, i) => [`p${i}`, { c: `c${i + 1}`, device: "" }]),
    );
    const out = normaliseConfig({ picks }).picks ?? {};
    expect(Object.keys(out)).toHaveLength(TUNING.maxSeats);
    expect(TUNING.picksMax).toBeGreaterThanOrEqual(TUNING.maxSeats - 1);
  });

  it("settings action: owner only, a known wait only, in a day and in the shift", () => {
    const rig = createRig(2, { config: { dayMinutes: 10 } });
    const set: Action = { type: "setJoinSettings", ownerWait: 5 };
    expect(() => rig.act(1, set)).toThrow("Only the owner can do that.");
    expect(rig.state).toMatchObject({ ownerWait: 2 });
    expect(() => rig.act(0, { type: "setJoinSettings", ownerWait: 3 })).toThrow(
      "That is not an owner wait.",
    );
    const events = rig.act(0, set);
    expect(rig.state).toMatchObject({ ownerWait: 5 });
    expect(events).toEqual([{ t: "joinset", ownerWait: 5 }]);
    // A guest's copy takes it from the event.
    const copy = createRig(2).head;
    applyEventTo(copy, must(events[0]));
    expect(copy).toMatchObject({ ownerWait: 5 });
    // The hooks follow.
    expect(game.ownerWaitMs?.({}, rig.head)).toBe(300_000);
    // Also in the shift; not once the run is over.
    rig.state.phase = "shift";
    rig.act(0, { type: "setJoinSettings", ownerWait: 1 });
    expect(rig.state.ownerWait).toBe(1);
    rig.state.phase = "over";
    expect(() => rig.act(0, set)).toThrow("The day is over.");
  });

  it("parseAction checks the shape", () => {
    expect(parseAction({ type: "setJoinSettings", ownerWait: 5 })).toEqual({
      type: "setJoinSettings",
      ownerWait: 5,
    });
    expect(() => parseAction({ type: "setJoinSettings", ownerWait: "5" })).toThrow();
  });

  it("a settings change in a running round reaches the relay's wait", async () => {
    const t = await newTable(2, { ownerWait: 10 });
    await t.advance(500);
    expect(hostRound(t).game).toMatchObject({ ownerWait: 10 });
    expect(t.ownerState()?.waitMs).toBe(600_000);
    // A guest may not.
    expect(await t.act(1, { type: "setJoinSettings", ownerWait: 1 })).toEqual({
      outcome: "refused",
      message: "Only the owner can do that.",
    });
    expect((await t.act(0, { type: "setJoinSettings", ownerWait: 1 })).outcome).toBe("accepted");
    await t.advance(500);
    expect(t.ownerState()?.waitMs).toBe(60_000);
    for (let i = 0; i < 2; i++) {
      expect(must(t.game(i)).game, `seat ${i}`).toMatchObject({ ownerWait: 1 });
    }
  });
});

describe("the owner can always refuse (d228)", () => {
  it("Refuse works with no setting: the joiner is closed out, never seated", async () => {
    const t = await newTable(2);
    await t.advance(500);
    const j = await join(t);
    expect(owner(t).approveJoiners()).toBe(true);
    const id = idOf(t, j);
    expect(owner(t).refuse(id)).toBe(true);
    await t.advance(500);
    expect(hostRound(t).seats).toEqual([idOf(t, 0), idOf(t, 1)]);
    expect(hostRound(t).game.players[id]).toBeUndefined();
    expect(t.sessions[j]?.getSnapshot().closed).toBeTruthy();
    expect(owner(t).joiners()).toHaveLength(0);
  });
});

describe("playerJoined and playerGone", () => {
  it("a joiner stands next to the pit with an empty inventory, in every copy", async () => {
    const t = await newTable(2);
    await t.advance(1000);
    const j = await join(t);
    expect(owner(t).joiners()).toHaveLength(1);
    expect(t.game(j)).toBeNull(); // pending: no game data
    await letIn(t, j);
    const id = idOf(t, j);
    const head = hostRound(t);
    expect(head.seats).toEqual([idOf(t, 0), idOf(t, 1), id]);
    // The rules' own list follows the core's, so the snapshot rows keep their seat order.
    expect(head.game.seats).toEqual(head.seats);
    expect(snapshotOf(head.game).p).toHaveLength(3);
    const me = must(head.game.players[id]);
    expect(me.job).toBeNull();
    expect(Math.abs(me.x - C)).toBeLessThanOrEqual(4);
    expect(Math.abs(me.y - C)).toBeLessThanOrEqual(4);
    expect(head.game.names[id]).toBe("Dana");
    for (let i = 0; i < t.sessions.length; i++) {
      const copy = must(t.game(i));
      expect(copy.game.seats, `seat ${i}`).toEqual(head.seats);
      expect(copy.game.players[id], `seat ${i}`).toMatchObject({ x: me.x, y: me.y });
    }
    // Its own seat is the third; it can play.
    expect(t.sessions[j]?.getSnapshot().view?.seat).toBe(2);
    t.setControls(j, { x: 1, y: 0 });
    await t.ticks(15);
    expect(must(hostRound(t).game.players[id]).x).toBeGreaterThan(me.x);
  });

  it("a second joiner takes a spot nobody stands on", async () => {
    const t = await newTable(2);
    const a = await join(t, "Ann");
    await letIn(t, a);
    const head = hostRound(t);
    const spots = head.seats.map((id) => {
      const p = must(head.game.players[id]);
      return `${p.x},${p.y}`;
    });
    expect(new Set(spots).size).toBe(3);
  });

  it("a departed player's figure leaves the map and the character stays, unassigned", async () => {
    const t = await newTable(3);
    await t.advance(500);
    const gone = idOf(t, 2);
    await t.run(t.sessions[2]?.leaveConfirmed() as Promise<void>);
    await t.advance(500);
    const head = hostRound(t);
    expect(head.seats).toEqual([idOf(t, 0), idOf(t, 1)]);
    expect(head.game.seats).toEqual(head.seats);
    expect(snapshotOf(head.game).p).toHaveLength(2); // no row, no figure
    // The character is kept, unassigned and out of reach (2B, d36).
    expect(head.game.players[gone]).toBeUndefined();
    const record = must(Object.values(head.game.characters)[0]);
    expect(record).not.toHaveProperty("inv"); // its items are the world's
    expect(head.game.names[gone]).toBeDefined();
    expect(await t.act(1, { type: "work", x: 0, y: 0 })).toMatchObject({ outcome: "refused" });
    // Guests' copies lost the figure too.
    expect(must(t.game(1)).game.seats).toEqual(head.seats);
  });

  it("a departed player's vote is gone with them", () => {
    const rig = createRig(2);
    rig.state.votes = [must(rig.ids[1])];
    const events: Event[] = [];
    game.playerGone(rig.head, rig.scratch, must(rig.ids[1]), {
      tick: 1,
      random: createRandom(1),
      seats: rig.ids,
      emit: (e) => events.push(e),
      owner: rig.owner,
      keep: () => {},
      world: rig.world,
    });
    expect(rig.state.seats).toEqual([rig.ids[0]]);
    expect(rig.state.votes).toEqual([]);
    expect(events).toEqual([
      { t: "left", p: "p1", ch: expect.objectContaining({ id: "c2", name: "p1" }) },
      { t: "votes", votes: [] },
    ]);
  });

  it("late joiner's day samples: `from` is the minute they joined", () => {
    const rig = createRig(2, { config: { dayMinutes: 10 } });
    rig.run(3 * TICKS_PER_MINUTE + 20);
    joinPlayer(rig.head, rig.world, { id: "late", name: "Late" }, rig.ctx());
    rig.ids.push("late"); // the rig's inputs follow the seats
    rig.connected.push(true);
    rig.run(2 * TICKS_PER_MINUTE);
    const s = rig.world.samples;
    expect(s.minute).toBe(5);
    const row = must(s.players.late);
    expect(row.from).toBe(3);
    expect(row.act).toHaveLength(s.minute - row.from);
    // The first two players have a row from minute 0.
    expect(must(s.players[must(rig.ids[0])]).from).toBe(0);
  });
});

describe("admit (d143, d227)", () => {
  it("passes in a running day", () => {
    const rig = createRig(2);
    expect(admitReason(rig.head, { id: "late", name: "Late" })).toBeNull();
    expect(game.admit?.(rig.head, { id: "late", name: "Late" })).toBeNull();
  });

  it("refuses in phase over, passes in the shift", () => {
    const rig = createRig(2);
    rig.state.phase = "shift";
    expect(admitReason(rig.head, { id: "late", name: "Late" })).toBeNull();
    rig.state.phase = "over";
    expect(admitReason(rig.head, { id: "late", name: "Late" })).toBe("This run is over.");
  });

  it("let in between days: a tap during the shift admits and spawns at the pit", async () => {
    const t = await newTable(2);
    await t.advance(500);
    expect((await t.tool(0, "quota")).outcome).toBe("accepted");
    expect((await t.tool(0, "dayEnd")).outcome).toBe("accepted");
    await t.advance(500);
    expect(hostRound(t).game.phase).toBe("shift");

    const j = await join(t);
    await letIn(t, j);
    const head = hostRound(t);
    expect(head.game.phase).toBe("shift");
    expect(head.seats).toContain(idOf(t, j));
    const me = must(head.game.players[idOf(t, j)]);
    expect(Math.abs(me.x - C)).toBeLessThanOrEqual(4);
    expect(owner(t).joiners()).toEqual([]);

    // They are in the next day: the owner continues and the new player acts.
    expect((await t.act(0, { type: "continueDay" })).outcome).toBe("accepted");
    await t.advance(500);
    const next = hostRound(t).game;
    expect(next.phase).toBe("day");
    expect(next.seats).toContain(idOf(t, j));
    // Seated: a craft with nothing to craft from is refused for its items, not for the seat.
    expect(await t.act(j, { type: "craft", recipe: "plank", n: 1 })).toEqual({
      outcome: "refused",
      message: "Not enough items.",
    });
  });

  it("a let-in after the run is over is refused and the joiner stays pending", async () => {
    const t = await newTable(2, { dayMinutes: 10 });
    // The day's end by the test tool, not ten minutes of ticks with an area encode in each.
    expect((await t.tool(0, "dayEnd")).outcome).toBe("accepted");
    await t.advance(300);
    expect(hostRound(t).game.phase).toBe("over");
    const j = await join(t);
    expect(owner(t).letIn(idOf(t, j))).toBe(true);
    await t.advance(500);
    expect(hostRound(t).seats).toHaveLength(2);
    expect(owner(t).joiners()).toEqual([
      { id: idOf(t, j), name: "Dana", why: "This run is over." },
    ]);
    expect(t.sessions[j]?.getSnapshot().view?.pending).toEqual({ why: "This run is over." });
  });

  it("a let-in and a place on one tick both pass: there is no size limit (2C)", async () => {
    const t = await newTable(2);
    await t.advance(500);
    expect((await t.tool(0, "give", { item: "belt", amount: 1 })).outcome).toBe("accepted");
    await t.advance(100);
    const j = await join(t);

    const handle = t.sessions[0]?.attach();
    expect(owner(t).letIn(idOf(t, j))).toBe(true);
    const answer = must(handle).act({
      type: "place",
      slot: 0,
      item: "belt",
      x: C - 4,
      y: C,
      rot: 0,
    });
    await t.advance(500);
    expect(hostRound(t).seats).toContain(idOf(t, j));
    expect(await answer).toEqual({ outcome: "accepted" });
    handle?.detach();
  });
});
