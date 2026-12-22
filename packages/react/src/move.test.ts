import { describe, expect, test } from "vitest";
import {
  clearHandoff,
  HANDOFF_MAX_AGE_MS,
  type HandoffStorage,
  handoffKey,
  handoffOnLoad,
  readHandoff,
  writeHandoff,
} from "./move";

function memory(): HandoffStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
}

const NOW = 1_000_000;
const handoff = { worldId: "w1", from: "v1", at: NOW - 1000 };

describe("the move's handoff (step 4 and 7)", () => {
  test("written under its own key per game and read back", () => {
    const s = memory();
    writeHandoff(s, "mine-or-die", handoff);
    expect(s.data.has(handoffKey("mine-or-die"))).toBe(true);
    expect(readHandoff(s, "mine-or-die", NOW)).toEqual(handoff);
    expect(readHandoff(s, "other", NOW)).toBeNull();
  });

  test("unreadable, stale, from the future, or for another game: ignored and deleted", () => {
    const key = handoffKey("g");
    const cases = [
      "not json",
      "null",
      "[]",
      JSON.stringify({ worldId: "", from: "v1", at: NOW }),
      JSON.stringify({ worldId: "w", from: 1, at: NOW }),
      JSON.stringify({ worldId: "w", from: "v1", at: "now" }),
      JSON.stringify({ ...handoff, at: NOW - HANDOFF_MAX_AGE_MS - 1 }),
      JSON.stringify({ ...handoff, at: NOW + HANDOFF_MAX_AGE_MS + 1 }),
      JSON.stringify({ ...handoff, game: "another" }),
    ];
    for (const raw of cases) {
      const s = memory();
      s.set(key, raw);
      expect(readHandoff(s, "g", NOW)).toBeNull();
      expect(s.data.has(key)).toBe(false);
    }
  });

  test("ten minutes old is still good", () => {
    const s = memory();
    writeHandoff(s, "g", { ...handoff, at: NOW - HANDOFF_MAX_AGE_MS });
    expect(readHandoff(s, "g", NOW)).not.toBeNull();
  });

  test("a newer site opens a room for the world and keeps the handoff until create resolves", () => {
    const s = memory();
    writeHandoff(s, "g", handoff);
    expect(handoffOnLoad(s, "g", "v2", NOW)).toEqual({ action: "open", worldId: "w1" });
    expect(s.data.has(handoffKey("g"))).toBe(true);
    // A reload before create (an even newer site) repeats the step.
    expect(handoffOnLoad(s, "g", "v3", NOW)).toEqual({ action: "open", worldId: "w1" });
    clearHandoff(s, "g");
    expect(handoffOnLoad(s, "g", "v3", NOW)).toEqual({ action: "none" });
  });

  test("the same version shows the world on top with Still the old version and deletes the handoff", () => {
    const s = memory();
    writeHandoff(s, "g", handoff);
    expect(handoffOnLoad(s, "g", "v1", NOW)).toEqual({ action: "stillOld", worldId: "w1" });
    expect(s.data.has(handoffKey("g"))).toBe(false);
  });

  test("a page that does not know its version never opens a room by itself", () => {
    const s = memory();
    writeHandoff(s, "g", handoff);
    expect(handoffOnLoad(s, "g", undefined, NOW)).toEqual({ action: "stillOld", worldId: "w1" });
  });

  test("no handoff, no action", () => {
    expect(handoffOnLoad(memory(), "g", "v2", NOW)).toEqual({ action: "none" });
  });
});
