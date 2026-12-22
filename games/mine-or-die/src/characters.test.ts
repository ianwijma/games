/**
 * 2B characters in Mine or Die (d19, d20, d36, d123, d140, d162, d227, d228): a seat plays one
 * character, a player who leaves keeps it as an unassigned one with its items, the owner's pick is
 * the let-in, a new character is the default and `bound` counts every character at full width.
 * Pure rules on the rig, with every event applied to a second copy (a guest's page), and the
 * let-in through the whole runtime (`createRealtimeTable`).
 */
import { createRandom, type PlayerId } from "@games/game";
import { createRealtimeTable, type RealtimeTable } from "@games/realtime/testing";
import { afterEach, describe, expect, it } from "vitest";
import { charactersIn, freeCharacters, joinOptions, shelve, suggestFor } from "./characters";
import { game } from "./game";
import { bound, setWorldLimit, worldFull } from "./limit";
import { parseAction } from "./parse";
import { admitReason, joinPlayer, leavePlayer } from "./seats";
import { applyEventTo } from "./sync";
import { createRig } from "./testing";
import { tools } from "./tools/host";
import { TUNING } from "./tuning";
import type { Action, Config, Controls, Event, Snapshot, State } from "./types";

type Table = RealtimeTable<State, Controls, Action, Config, Snapshot, Event>;

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

afterEach(() => setWorldLimit(null));

const DEVICE_A = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const DEVICE_B = "11111111-2222-4333-8444-555555555555";

/** A rig and a guest's copy that takes every event the host emits. */
function pair(players = 2) {
  const rig = createRig(players);
  const guest: State = JSON.parse(JSON.stringify(rig.state));
  let seen = 0;
  const sync = () => {
    for (const e of rig.events.slice(seen)) applyEventTo(guest, e);
    seen = rig.events.length;
  };
  const ctx = () => ({
    tick: rig.tick,
    random: createRandom(rig.tick + 1),
    seats: rig.state.seats,
    emit: (e: Event) => rig.events.push(e),
    owner: rig.owner,
    keep: () => {},
  });
  /** Someone joins (the owner's pick first, when given). */
  const join = (id: string, name: string, pick?: { c: string | null; device: string }) => {
    if (pick) {
      rig.act(0, { type: "pick", player: id, character: pick.c, device: pick.device });
    }
    joinPlayer(rig.state, { id, name }, ctx());
    sync();
  };
  const leave = (id: string) => {
    leavePlayer(rig.state, id, ctx());
    sync();
  };
  const act = (seat: number, action: Action) => {
    const events = rig.act(seat, action);
    sync();
    return events;
  };
  return { rig, guest, join, leave, act, sync };
}

/** What the host and a guest must agree on after every step. */
const people = (s: State) => ({
  seats: s.seats,
  players: s.players,
  plays: s.plays,
  characters: s.characters,
  picks: s.picks,
  nextChar: s.nextChar,
  names: s.names,
});

describe("the new character is the default (d162, d227)", () => {
  it("each lobby seat plays its own new character", () => {
    const rig = createRig(3);
    expect(Object.keys(rig.state.plays)).toEqual(["p0", "p1", "p2"]);
    expect(new Set(Object.values(rig.state.plays).map((p) => p.c)).size).toBe(3);
    expect(rig.state.characters).toEqual({});
  });

  it("a joiner with no pick plays a new character next to the pit with an empty inventory", () => {
    const { rig, guest, join } = pair();
    join("p2", "Dana");
    const plays = must(rig.state.plays.p2);
    expect(plays).toEqual({ c: "c3", name: "Dana", device: "" });
    expect(rig.state.players.p2?.inv.every((s) => s === null)).toBe(true);
    expect(rig.state.nextChar).toBe(4);
    expect(people(guest)).toEqual(people(rig.state));
  });

  it("with no free character the prompt has no choice (plain Let in)", () => {
    const rig = createRig(2);
    const options = joinOptions(rig.state, "p2", DEVICE_A);
    expect(options.choice).toBe(false);
    expect(options.free).toEqual([]);
    expect(options.canCreate).toBe(true);
  });
});

describe("a player who leaves keeps the character (d36)", () => {
  it("it is unassigned with its position and items, in every copy", () => {
    const { rig, guest, join, leave } = pair();
    join("p2", "Dana", { c: null, device: DEVICE_B });
    const p = must(rig.state.players.p2);
    p.inv[0] = { item: "gear", n: 7 };
    p.x = 70;
    p.y = 60;
    leave("p2");
    expect(rig.state.players.p2).toBeUndefined();
    expect(rig.state.plays.p2).toBeUndefined();
    expect(rig.state.seats).toEqual(["p0", "p1"]);
    expect(rig.state.characters.c3).toMatchObject({
      id: "c3",
      name: "Dana",
      x: 70,
      y: 60,
      lastDevice: DEVICE_B,
    });
    expect(rig.state.characters.c3?.inv[0]).toEqual({ item: "gear", n: 7 });
    expect(people(guest)).toEqual(people(rig.state));
  });

  it("its items are out of reach: nobody can act as it, and a build over it is refused", () => {
    const { rig, join, leave } = pair();
    join("p2", "Dana");
    leave("p2");
    expect(() => rig.act(2, { type: "move", from: 0, to: 1 })).toThrow();
    const ch = must(rig.state.characters.c3);
    rig.give(0, "mine", 1);
    rig.place(0, ch.x, ch.y - 1.5);
    const slot = must(rig.state.players.p0).inv.findIndex((s) => s?.item === "mine");
    expect(() =>
      rig.act(0, {
        type: "place",
        slot,
        item: "mine",
        x: Math.floor(ch.x),
        y: Math.floor(ch.y),
        rot: 0,
      }),
    ).toThrow();
  });

  it("what the hand crafting queue held goes back into the inventory", () => {
    const rig = createRig(2);
    rig.give(1, "wood", 6);
    rig.act(1, { type: "craft", recipe: "plank", n: 2 });
    const before = must(rig.state.players.p1);
    expect(before.craft[0]?.held).toEqual([2]);
    const ch = must(shelve(rig.state, "p1"));
    const wood = ch.inv.filter((s) => s?.item === "wood").reduce((n, s) => n + (s?.n ?? 0), 0);
    expect(wood).toBe(6);
  });
});

describe("the device suggestion (d123)", () => {
  const ch = (id: string, lastDevice: string) => ({
    id,
    name: id,
    inv: [],
    x: 0,
    y: 0,
    lastDevice,
  });

  it("suggests the unassigned character this device played last, the newest of several", () => {
    const list = [ch("c1", DEVICE_A), ch("c2", DEVICE_B), ch("c3", DEVICE_A)];
    expect(suggestFor(list, DEVICE_A)).toBe("c3");
    expect(suggestFor(list, DEVICE_B)).toBe("c2");
  });

  it("suggests nothing for an unknown or empty device", () => {
    expect(suggestFor([ch("c1", DEVICE_A)], "other")).toBeNull();
    expect(suggestFor([ch("c1", "")], "")).toBeNull();
    expect(suggestFor([ch("c1", DEVICE_A)], undefined)).toBeNull();
  });

  it("the prompt reads it from the state's unassigned characters", () => {
    const { rig, join, leave } = pair();
    join("p2", "Dana", { c: null, device: DEVICE_B });
    leave("p2");
    const options = joinOptions(rig.state, "p3", DEVICE_B);
    expect(options.suggested).toBe("c3");
    expect(options.choice).toBe(true);
    expect(joinOptions(rig.state, "p3", DEVICE_A).suggested).toBeNull();
  });
});

describe("the owner's pick is the let-in (d123, d140, d227)", () => {
  function withFree(count = 1) {
    const p = pair();
    for (let i = 0; i < count; i++) {
      const id = `q${i}`;
      p.join(id, `Guest ${i}`, { c: null, device: i === 0 ? DEVICE_B : DEVICE_A });
      must(p.rig.state.players[id]).inv[0] = { item: "gear", n: i + 1 };
      p.leave(id);
    }
    return p;
  }

  it("play as the suggested character: its items and place come back, the device is kept", () => {
    const { rig, guest, join } = withFree();
    const ch = must(rig.state.characters.c3);
    join("p3", "Dana", { c: "c3", device: DEVICE_B });
    expect(rig.state.plays.p3).toEqual({ c: "c3", name: "Guest 0", device: DEVICE_B });
    expect(rig.state.characters.c3).toBeUndefined();
    expect(rig.state.players.p3).toMatchObject({ x: ch.x, y: ch.y });
    expect(rig.state.players.p3?.inv[0]).toEqual({ item: "gear", n: 1 });
    expect(rig.state.picks.p3).toBeUndefined();
    expect(people(guest)).toEqual(people(rig.state));
  });

  it("pick another unassigned character, or a new one", () => {
    const { rig, join } = withFree(2);
    join("p3", "Dana", { c: "c4", device: DEVICE_B });
    expect(rig.state.plays.p3?.c).toBe("c4");
    expect(Object.keys(rig.state.characters)).toEqual(["c3"]);
    join("p4", "Eli", { c: null, device: DEVICE_B });
    expect(rig.state.plays.p4?.c).toBe("c5");
    expect(rig.state.players.p4?.inv.every((s) => s === null)).toBe(true);
    expect(Object.keys(rig.state.characters)).toEqual(["c3"]);
  });

  it("the pick is owner-only and checked", () => {
    const { rig, act } = withFree();
    const pick = (by: number, player: string, character: string | null, device = DEVICE_B) =>
      act(by, { type: "pick", player, character, device });
    expect(() => pick(1, "p3", "c3")).toThrow(/owner/i);
    expect(() => pick(0, "p3", "c9")).toThrow(/not a character/i);
    expect(() => pick(0, "p1", "c3")).toThrow(/already in/i);
    pick(0, "p3", "c3");
    // Another joiner cannot take the character a pick holds.
    expect(() => pick(0, "p4", "c3", DEVICE_A)).toThrow(/taken/i);
    // The same joiner may change their mind.
    act(0, { type: "pick", player: "p3", character: null, device: DEVICE_B });
    expect(rig.state.picks.p3).toEqual({ c: null, device: DEVICE_B });
  });

  it("keeps at most picksMax picks, the oldest goes", () => {
    const { rig, act } = withFree();
    for (let i = 0; i < TUNING.picksMax + 2; i++) {
      act(0, { type: "pick", player: `j${i}`, character: null, device: "" });
    }
    expect(Object.keys(rig.state.picks)).toHaveLength(TUNING.picksMax);
    expect(rig.state.picks.j0).toBeUndefined();
    expect(rig.state.picks[`j${TUNING.picksMax + 1}`]).toBeDefined();
  });

  it("a character a pick holds cannot be reassigned; a pick whose character is gone waits (admit)", () => {
    const { rig, act } = withFree(2);
    act(0, { type: "pick", player: "p3", character: "c3", device: DEVICE_B });
    expect(() => act(0, { type: "assign", player: "p1", character: "c3" })).toThrow(/taken/i);
    // Defence in depth: if the character is gone anyway, the let-in waits for a new pick.
    delete rig.state.characters.c3;
    expect(admitReason(rig.state, { id: "p3", name: "Dana" })).toMatch(/taken/i);
  });

  it("parseAction checks the shape and the device", () => {
    expect(parseAction({ type: "pick", player: "p3", character: null, device: DEVICE_A })).toEqual({
      type: "pick",
      player: "p3",
      character: null,
      device: DEVICE_A,
    });
    // A device that is not a short plain id is "unknown", never stored.
    const odd = parseAction({ type: "pick", player: "p3", character: "c3", device: "<b>" });
    expect(odd).toMatchObject({ device: "" });
    expect(() => parseAction({ type: "pick", player: "__proto__", character: null })).toThrow();
    expect(() => parseAction({ type: "pick", player: "p3", character: "x1" })).toThrow();
    expect(parseAction({ type: "assign", player: "p1", character: "c3" })).toEqual({
      type: "assign",
      player: "p1",
      character: "c3",
    });
    expect(parseAction({ type: "goOn" })).toEqual({ type: "goOn" });
  });
});

describe("reassign (d123): the owner moves a seat to another character", () => {
  it("swaps: the old one is put down with its items, the chosen one comes in", () => {
    const { rig, guest, join, leave, act } = pair();
    join("p2", "Dana", { c: null, device: DEVICE_B });
    must(rig.state.players.p2).inv[0] = { item: "gear", n: 4 };
    leave("p2");
    must(rig.state.players.p1).inv[3] = { item: "plank", n: 9 };
    act(0, { type: "assign", player: "p1", character: "c3" });
    expect(rig.state.plays.p1?.c).toBe("c3");
    expect(rig.state.players.p1?.inv[0]).toEqual({ item: "gear", n: 4 });
    expect(rig.state.players.p1?.inv[3]).toBeNull();
    const down = must(rig.state.characters.c2);
    expect(down.inv[3]).toEqual({ item: "plank", n: 9 });
    expect(rig.state.characters.c3).toBeUndefined();
    expect(people(guest)).toEqual(people(rig.state));
    // Back again, and to a new character.
    act(0, { type: "assign", player: "p1", character: "c2" });
    expect(rig.state.players.p1?.inv[3]).toEqual({ item: "plank", n: 9 });
    act(0, { type: "assign", player: "p1", character: null });
    expect(rig.state.plays.p1?.c).toBe("c4");
    expect(rig.state.characters.c2).toBeDefined();
    expect(people(guest)).toEqual(people(rig.state));
  });

  it("is owner-only, needs a seated player and a free character; the same one is a no-op", () => {
    const { rig, act } = pair();
    expect(() => act(1, { type: "assign", player: "p1", character: null })).toThrow(/owner/i);
    const assign = (player: string, character: string | null) =>
      act(0, { type: "assign", player, character });
    expect(() => assign("p9", null)).toThrow(/not a player/i);
    expect(() => assign("p1", "c5")).toThrow(/not a character/i);
    const before = JSON.stringify(rig.state);
    expect(act(0, { type: "assign", player: "p1", character: "c2" })).toEqual([]);
    expect(JSON.stringify(rig.state)).toBe(before);
  });

  it("a new character that does not fit the world is refused", () => {
    const { rig, act } = pair();
    setWorldLimit(bound(rig.state, rig.state.seats));
    expect(() => act(0, { type: "assign", player: "p1", character: null })).toThrow(
      "The world is full for this version.",
    );
  });
});

describe("characters count in the bound at full width (d143)", () => {
  it("an unassigned character grows `bound`, a played one is not counted twice", () => {
    const { rig, join, leave } = pair();
    const base = bound(rig.state, rig.state.seats);
    join("p2", "Dana");
    const seated = bound(rig.state, rig.state.seats);
    leave("p2");
    const shelved = bound(rig.state, rig.state.seats);
    expect(seated).toBeGreaterThan(base);
    // The character at a full record is narrower than a full player record, but it is there.
    expect(shelved).toBeGreaterThan(base);
    expect(shelved).toBeLessThan(seated);
  });

  it("worldFull reads a change in characters through its last argument", () => {
    const rig = createRig(2);
    const base = bound(rig.state, rig.state.seats);
    setWorldLimit(base);
    expect(worldFull(rig.state, rig.state.seats, [], 0)).toBe(false);
    expect(worldFull(rig.state, rig.state.seats, [], 1)).toBe(true);
  });

  it("every pick reserves a seat; a new character reserves its record as well", () => {
    const { rig, join, leave } = pair();
    join("p2", "Dana");
    leave("p2");
    const seats = [...rig.state.seats, "p3"];
    // Limit that takes the seat and the existing character moving in, but not a new character.
    setWorldLimit(bound(rig.state, seats, [], 0, -1));
    expect(admitReason(rig.state, { id: "p3", name: "Eli" })).toBe(
      "The world is full for this version.",
    );
    rig.state.picks.p3 = { c: "c3", device: "" };
    expect(admitReason(rig.state, { id: "p3", name: "Eli" })).toBeNull();
    // The prompt reads the same check ahead.
    delete rig.state.picks.p3;
    const options = joinOptions(rig.state, "p3", "");
    expect(options.canPick).toBe(true);
    expect(options.canCreate).toBe(false);
    // Not even the seat fits: no pick is possible.
    setWorldLimit(bound(rig.state, rig.state.seats));
    expect(joinOptions(rig.state, "p3", "").canPick).toBe(false);
  });
});

describe("the world waits on its slip until the owner goes on (2B)", () => {
  it("a resumed day is paused: no tick moves anything, only the owner's settings pass", () => {
    const rig = createRig(2);
    rig.state.waiting = true;
    const before = JSON.stringify(rig.state);
    rig.step([{ x: 1, y: 0 }]);
    expect(JSON.stringify(rig.state)).toBe(before);
    expect(() => rig.act(0, { type: "move", from: 0, to: 1 })).toThrow(/waiting/i);
    expect(rig.act(0, { type: "setDayLength", minutes: 20 })).toHaveLength(1);
    expect(() => rig.act(1, { type: "goOn" })).toThrow(/owner/i);
    expect(rig.state.waiting).toBe(true);
    expect(rig.act(0, { type: "goOn" })).toEqual([{ t: "wait", on: false }]);
    expect(rig.state.waiting).toBeUndefined();
    rig.step([{ x: 1, y: 0 }]);
    expect(JSON.stringify(rig.state)).not.toBe(before);
    // Idempotent: a second tap changes nothing and says nothing.
    expect(rig.act(0, { type: "goOn" })).toEqual([]);
  });

  it("a guest's copy follows the wait event", () => {
    const rig = createRig(2);
    const guest: State = JSON.parse(JSON.stringify(rig.state));
    guest.waiting = true;
    rig.state.waiting = true;
    for (const e of rig.act(0, { type: "goOn" })) applyEventTo(guest, e);
    expect(guest.waiting).toBeUndefined();
  });
});

describe("through the runtime (createRealtimeTable)", () => {
  async function newTable(players: number): Promise<Table> {
    const t = (await createRealtimeTable(game, { players, tools })) as Table;
    await t.run(t.sessions[0]?.configure({ seed: 21 }) as Promise<void>);
    await t.start();
    return t;
  }
  const hostRound = (t: Table) => must(t.hostGame());
  const idOf = (t: Table, i: number): PlayerId => must(t.sessions[i]?.getSnapshot().me);

  it("a mid-day joiner: the pick, then the let-in, seats the chosen character in every copy", async () => {
    const t = await newTable(3);
    await t.advance(500);
    const gone = idOf(t, 2);
    await t.run(t.sessions[2]?.leaveConfirmed() as Promise<void>);
    await t.advance(500);
    // The one who left put their character down.
    const freed = must(freeCharacters(hostRound(t).game)[0]);
    expect(freeCharacters(hostRound(t).game).map((c) => c.id)).toEqual([freed.id]);
    expect(gone).not.toBe("");
    const j = await t.addPlayer("Dana");
    await t.advance(300);
    const id = idOf(t, j);
    const pick = await t.act(0, {
      type: "pick",
      player: id,
      character: freed.id,
      device: DEVICE_B,
    });
    expect(pick.outcome).toBe("accepted");
    expect(t.sessions[0]?.letIn(id)).toBe(true);
    await t.advance(500);
    for (const round of [hostRound(t), must(t.game(1)), must(t.game(j))]) {
      expect(round.game.seats).toContain(id);
      expect(round.game.plays[id]).toMatchObject({ c: freed.id, device: DEVICE_B });
      expect(round.game.characters[freed.id]).toBeUndefined();
      expect(round.game.picks[id]).toBeUndefined();
    }
    expect(charactersIn(hostRound(t).game).map((c) => c.seat)).toContain(id);
  });

  it("the plain Let in (no pick) seats a new character", async () => {
    const t = await newTable(2);
    await t.advance(500);
    const j = await t.addPlayer("Dana");
    await t.advance(300);
    const id = idOf(t, j);
    expect(t.sessions[0]?.letIn(id)).toBe(true);
    await t.advance(500);
    expect(hostRound(t).game.plays[id]).toMatchObject({ c: "c3", name: "Dana" });
    expect(must(t.game(j)).game.plays[id]?.c).toBe("c3");
  });

  it("a new character that does not fit keeps the joiner pending with the full message", async () => {
    const t = await newTable(2);
    await t.advance(500);
    const j = await t.addPlayer("Dana");
    await t.advance(300);
    const id = idOf(t, j);
    const head = hostRound(t);
    setWorldLimit(bound(head.game, [...head.seats, id], [], 0) - 1);
    expect(t.sessions[0]?.letIn(id)).toBe(true);
    await t.advance(500);
    expect(hostRound(t).game.seats).not.toContain(id);
    expect(t.sessions[0]?.getSnapshot().view?.joiners?.[0]?.why).toBe(
      "The world is full for this version.",
    );
  });
});
