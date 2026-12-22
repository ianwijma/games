/**
 * The character cap of a world (2C): the 65th new character is refused at the let-in, a saved one
 * always rejoins, and a world at the cap still saves and loads (the save takes 256).
 */
import { describe, expect, it } from "vitest";
import { characterCount } from "./characters";
import { GENERATOR_VERSION } from "./gen";
import { M } from "./messages";
import { saves } from "./saves";
import { captureOf, leaveACharacter } from "./saves.fixtures";
import { admitReason, joinPlayer } from "./seats";
import { createRig, type Rig } from "./testing";
import { TUNING } from "./tuning";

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
