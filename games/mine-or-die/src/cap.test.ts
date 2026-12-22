/**
 * The character cap of a world (2C): the 65th new character is refused at the let-in, a saved one
 * always rejoins, and a world at the cap still saves and loads (the save takes 256).
 */
import { createEnvelope, createRandom } from "@games/game";
import { createRealtimeTable, type RealtimeTable } from "@games/realtime/testing";
import { describe, expect, it } from "vitest";
import { characterCount } from "./characters";
import { game } from "./game";
import { GENERATOR_VERSION } from "./gen";
import { M } from "./messages";
import { saves } from "./saves";
import { captureOf, leaveACharacter, saveGame } from "./saves.fixtures";
import { admitReason, joinPlayer, leavePlayer } from "./seats";
import { createRig, type Rig } from "./testing";
import { tools } from "./tools/host";
import { TUNING } from "./tuning";
import type { Action, Config, Controls, Event, Head, Snapshot } from "./types";

const DEVICE = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const CTX = { gameVersion: 16, generatorVersion: GENERATOR_VERSION };

/** A rig whose world holds `n` characters: two played, the rest left unassigned. */
function worldOf(n: number): Rig {
  const rig = createRig(2, { seed: 7 });
  for (let i = 0; characterCount(rig.head) < n; i++) {
    leaveACharacter(rig, `p${i + 2}`, `Guest ${i}`, DEVICE);
  }
  return rig;
}

describe("the character cap", () => {
  it("is 64 and well below what a save accepts (256)", () => {
    expect(TUNING.maxCharacters).toBe(64);
    expect(TUNING.maxCharacters * 2).toBeLessThanOrEqual(256);
  });

  it("the 65th new character is refused with the joiner's message; the 64th passes", () => {
    const rig = worldOf(TUNING.maxCharacters - 1);
    expect(characterCount(rig.head)).toBe(63);
    expect(admitReason(rig.head, { id: "late", name: "Late" })).toBeNull();
    joinPlayer(rig.head, rig.world, { id: "late", name: "Late" }, rig.ctx());
    expect(characterCount(rig.head)).toBe(64);
    expect(admitReason(rig.head, { id: "later", name: "Later" })).toBe(
      "This world has no room for a new character.",
    );
    expect(M.noRoomForCharacter).toBe("This world has no room for a new character.");
    // An explicit "new character" pick is the same thing.
    rig.head.picks.later = { c: null, device: DEVICE };
    expect(admitReason(rig.head, { id: "later", name: "Later" })).toBe(M.noRoomForCharacter);
  });

  it("an existing character always rejoins, in a full world too", () => {
    const rig = worldOf(TUNING.maxCharacters);
    const free = Object.keys(rig.head.characters);
    expect(free.length).toBeGreaterThan(0);
    rig.head.picks.back = { c: free[0] as string, device: DEVICE };
    expect(admitReason(rig.head, { id: "back", name: "Back" })).toBeNull();
    joinPlayer(rig.head, rig.world, { id: "back", name: "Back" }, rig.ctx());
    expect(rig.head.plays.back?.c).toBe(free[0]);
    expect(characterCount(rig.head)).toBe(TUNING.maxCharacters);
  });

  it("300 leave-and-rejoins with two characters keep the names small and the save loading", () => {
    const rig = createRig(2, { seed: 7 });
    let c: string | null = null;
    for (let i = 0; i < 300; i++) {
      const id = `g${i}`;
      rig.head.picks[id] = { c, device: DEVICE };
      joinPlayer(rig.head, rig.world, { id, name: `Guest ${i}` }, rig.ctx());
      c = rig.head.plays[id]?.c ?? null;
      leavePlayer(rig.head, rig.world, id, rig.ctx());
    }
    const data = JSON.parse(JSON.stringify(captureOf(rig).world));
    const loaded = saves.fromSave(data, CTX);
    expect(Object.keys(loaded.head.names).length).toBeLessThanOrEqual(8);
    for (const id of loaded.head.seats) expect(loaded.head.names[id]).toBeDefined();
  });

  it("Continue with new players never passes the cap, keeps every character, and tells the joiner", () => {
    const rig = createRig(2, { seed: 7 });
    let saved = saves.fromSave(JSON.parse(JSON.stringify(captureOf(rig).world)), CTX);
    const everSeen = new Set<string>();
    for (let k = 0; k < 8; k++) {
      const fresh = game.setup({
        players: Array.from({ length: TUNING.maxSeats }, (_, i) => ({
          id: `r${k}p${i}`,
          name: `P${k}-${i}`,
        })),
        config: { seed: 7 },
        random: createRandom(1),
        round: 1,
      });
      const out = saves.rejoin?.(saved, fresh, { ...CTX, mode: "continue" });
      if (!out) throw new Error("no rejoin");
      const head = out.state.head;
      const ids = [...Object.keys(head.characters), ...Object.values(head.plays).map((p) => p.c)];
      expect(ids.length).toBeLessThanOrEqual(TUNING.maxCharacters);
      for (const id of everSeen) expect(ids).toContain(id);
      for (const id of ids) everSeen.add(id);
      if (ids.length >= TUNING.maxCharacters) {
        const out2 = head.seats.length;
        expect(out2).toBeLessThan(TUNING.maxSeats);
        const left = fresh.seats.find((s) => !head.seats.includes(s)) as string;
        expect(admitReason(head, { id: left, name: "Left" })).toBe(M.noRoomForCharacter);
      }
      saved = saves.fromSave(JSON.parse(JSON.stringify(out.state)), CTX);
    }
    expect(everSeen.size).toBe(TUNING.maxCharacters);
  });

  /** Continue `rig`'s world into a room of `ids` (the first is the owner), none of them picking. */
  function continueInto(rig: Rig, ids: string[], owner = ids[0] as string) {
    const saved = saves.fromSave(JSON.parse(JSON.stringify(captureOf(rig).world)), CTX);
    const fresh = game.setup({
      players: ids.map((id) => ({ id, name: id.toUpperCase() })),
      config: { seed: 7 },
      random: createRandom(1),
      round: 1,
    });
    const out = saves.rejoin?.(saved, fresh, { ...CTX, mode: "continue", owner });
    if (!out) throw new Error("no rejoin");
    return out;
  }

  it("Continue into a full world: the owner always gets in, the others are refused", () => {
    const rig = worldOf(TUNING.maxCharacters);
    const out = continueInto(rig, ["own", "g1", "g2", "g3"]);
    const head = out.state.head;
    expect(out.refused.sort()).toEqual(["g1", "g2", "g3"]);
    expect(head.seats).toEqual(["own"]);
    expect(head.players.own).toBeDefined();
    // The owner plays an existing character: the world still holds 64.
    const had = [
      ...Object.keys(rig.head.characters),
      ...Object.values(rig.head.plays).map((p) => p.c),
    ];
    expect(had).toContain(head.plays.own?.c);
    expect(characterCount(head)).toBe(TUNING.maxCharacters);
    // A refused seat is told why, and is let in as an existing free character.
    expect(admitReason(head, { id: "g1", name: "G1" })).toBe(M.noRoomForCharacter);
    const free = Object.keys(head.characters)[0] as string;
    head.picks.g1 = { c: free, device: DEVICE };
    expect(admitReason(head, { id: "g1", name: "G1" })).toBeNull();
  });

  it("Continue into a world with room for one: the owner gets it, the others are refused", () => {
    const rig = worldOf(TUNING.maxCharacters - 1);
    const out = continueInto(rig, ["own", "g1", "g2"]);
    expect(out.refused.sort()).toEqual(["g1", "g2"]);
    expect(out.state.head.seats).toEqual(["own"]);
    expect(characterCount(out.state.head)).toBe(TUNING.maxCharacters);
    // The owner leads even when listed last.
    const last = continueInto(worldOf(TUNING.maxCharacters - 1), ["g1", "g2", "own"], "own");
    expect(last.refused.sort()).toEqual(["g1", "g2"]);
    expect(last.state.head.seats).toEqual(["own"]);
  });

  it("through the session: a full world continued by four seats seats the owner, the rest wait and can be let in", async () => {
    const rig = worldOf(TUNING.maxCharacters);
    const env = createEnvelope(saveGame, {
      worldId: "00000000-0000-4000-8000-0000000000cc",
      name: "Full",
      createdAt: 1_700_000_000_000,
      savedAt: 1_700_000_100_000,
      kind: "background",
      ended: false,
      revision: 1,
      generatorVersion: GENERATOR_VERSION,
      run: { rng: 1, tick: rig.tick, round: 1, acts: {} },
      state: captureOf(rig),
    });
    const t = (await createRealtimeTable(game, {
      players: 4,
      tools,
      sessionOptions: (i) => (i === 0 ? { fromSave: env } : {}),
    })) as RealtimeTable<Head, Controls, Action, Config, Snapshot, Event>;
    await t.start();
    await t.advance(500);
    const round = t.hostGame() as { game: Head; seats: string[] };
    expect(round.seats).toHaveLength(1);
    const ownerId = round.seats[0] as string;
    expect(round.game.players[ownerId]).toBeDefined();
    expect(round.game.plays[ownerId]).toBeDefined();
    const owner = t.sessions[0];
    const waiting = owner?.joiners() ?? [];
    expect(waiting).toHaveLength(3);
    // The pick UI offers existing characters; one of the three is let in as one.
    const [first] = waiting;
    const free = Object.keys(round.game.characters)[0] as string;
    const picked = await t.act(0, {
      type: "pick",
      player: first?.id as string,
      character: free,
      device: DEVICE,
    });
    expect(picked.outcome).toBe("accepted");
    expect(owner?.letIn(first?.id as string)).toBe(true);
    await t.advance(500);
    expect((t.hostGame() as { seats: string[] }).seats).toContain(first?.id);
    // Another is let in with no pick: a new character, and there is no room for one.
    const second = owner?.joiners().find((j) => j.id !== first?.id);
    expect(owner?.letIn(second?.id as string)).toBe(true);
    await t.advance(500);
    expect(owner?.joiners().find((j) => j.id === second?.id)?.why).toBe(M.noRoomForCharacter);
  });

  it("a world at the cap saves and loads, characters and all", () => {
    const rig = worldOf(TUNING.maxCharacters);
    expect(characterCount(rig.head)).toBe(TUNING.maxCharacters);
    const data = JSON.parse(JSON.stringify(captureOf(rig).world));
    const loaded = saves.fromSave(data, CTX);
    expect(Object.keys(loaded.head.characters).length + Object.keys(loaded.head.plays).length).toBe(
      TUNING.maxCharacters,
    );
  });
});
