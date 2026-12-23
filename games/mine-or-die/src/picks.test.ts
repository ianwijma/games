/**
 * The lobby's character picks (`config.picks`) count only when the Start uses a saved world: a
 * Start without one makes its own characters (after Back to lobby the config still holds picks).
 * And saves whose ids already clash load, with every item kept.
 */
import { createRandom } from "@games/game";
import type { Json } from "@games/protocol";
import { describe, expect, it } from "vitest";
import { charNumber } from "./characters";
import { game } from "./game";
import { saves, toSave } from "./saves";
import { leaveACharacter, rigInDay } from "./saves.fixtures";
import { createRig, type Rig } from "./testing";
import type { Config, Head } from "./types";
import { invOf } from "./worldstate";

const CTX = { gameVersion: game.version };
const pick = (c: string) => ({ c, device: "" });
/** The envelope's data as it is stored, so a test can also break it. */
const dataOf = (rig: Rig) =>
  JSON.parse(JSON.stringify(toSave(rig.head, rig.world))) as { head: Head; world: Json };
const load = (data: unknown) => saves.fromSave(JSON.parse(JSON.stringify(data)) as Json, CTX);

/** Every character id of a head is used once and is below `nextChar`. */
function expectSoundIds(head: Head): void {
  const ids = [...Object.keys(head.characters), ...Object.values(head.plays).map((p) => p.c)];
  expect(new Set(ids).size, `ids ${ids}`).toBe(ids.length);
  for (const id of ids) expect(charNumber(id), id).toBeLessThan(head.nextChar);
}

describe("picks and a Start without a save", () => {
  it.each<[string, number, NonNullable<Config["picks"]>]>([
    ["a solo owner who played c5", 1, { p0: pick("c5") }],
    ["an owner who played c2, with a guest", 2, { p0: pick("c2") }],
  ])("%s: the fresh world has its own characters", (_name, players, picks) => {
    const rig = createRig(players, { config: { picks } });
    expectSoundIds(rig.head);
    expect(rig.head.plays.p0?.c).toBe("c1");
    const data = dataOf(rig);
    expect(() => load(data)).not.toThrow();
    expect(JSON.stringify(data)).not.toContain('"want"');
  });

  it("a Continue gives a new character for a pick the save does not have", () => {
    const saved = load(dataOf(rigInDay(1)));
    const fresh = game.setup({
      players: [{ id: "q0", name: "Qa" }],
      config: { seed: 2024, picks: { q0: pick("c9") } },
      random: createRandom(1),
      round: 1,
    });
    const { head } = saves.rejoin(saved, fresh, { ...CTX, mode: "continue" }).state;
    expect(head.plays.q0?.c).toBe("c3");
    expectSoundIds(head);
  });
});

describe("repair on load", () => {
  it("raises a nextChar that is too low", () => {
    const data = dataOf(rigInDay(1));
    data.head.nextChar = 1;
    const { head } = load(data);
    expect(head.nextChar).toBe(3);
    expectSoundIds(head);
  });

  it("gives the second of two seats with one id its own, and both keep their items", () => {
    const rig = rigInDay(1);
    invOf(rig.world, "p0")[0] = { item: "wood", n: 3 };
    invOf(rig.world, "p1")[0] = { item: "stone", n: 4 };
    const data = dataOf(rig);
    (data.head.plays.p1 as { c: string }).c = data.head.plays.p0?.c as string;
    const { head, world } = load(data);
    expectSoundIds(head);
    expect(head.plays.p0?.c).toBe("c1");
    const inv = (world as unknown as { inv: Record<string, unknown[]> }).inv;
    expect(inv.p0?.[0]).toEqual({ item: "wood", n: 3 });
    expect(inv.p1?.[0]).toEqual({ item: "stone", n: 4 });
  });

  it("a seat that shares an id with a put-down character gets its own; both keep their items", () => {
    const rig = rigInDay(1);
    leaveACharacter(rig, "p7", "Rook", "");
    const data = dataOf(rig);
    const left = Object.keys(data.head.characters)[0] as string;
    (data.head.plays.p1 as { c: string }).c = left;
    const { head, world } = load(data);
    expectSoundIds(head);
    expect(Object.keys(head.characters)).toEqual([left]);
    const { charInv } = world as unknown as { charInv: Record<string, unknown[]> };
    expect(charInv[left]?.[0]).toEqual({ item: "gear", n: 7 });
  });
});
