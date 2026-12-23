/** The owner's lobby and its save: when it is read, when a late answer is dropped. */
import type { Json } from "@games/protocol";
import { describe, expect, it } from "vitest";
import { type LobbySave, watchLobbySave } from "./lobby-save";

function harness() {
  let snap: { phase: string | null; isOwner?: boolean } = { phase: null };
  const listeners = new Set<() => void>();
  const reads: ((data: Json | null) => void)[] = [];
  const seen: LobbySave[] = [];
  const stop = watchLobbySave(
    {
      getSnapshot: () => snap,
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    () => new Promise((resolve) => reads.push(resolve)),
    (save) => seen.push(save),
  );
  return {
    reads,
    stop,
    last: () => seen.at(-1) ?? { data: null, spent: false },
    set(phase: string | null, isOwner = true) {
      snap = { phase, isOwner };
      for (const l of listeners) l();
    },
    /** Answers read `i` and lets the answer arrive. */
    async answer(i: number, data: Json) {
      reads[i]?.(data);
      await Promise.resolve();
    },
  };
}

describe("watchLobbySave", () => {
  it("reads once for the owner in the lobby and hands the data over", async () => {
    const h = harness();
    h.set("lobby", false);
    expect(h.reads).toHaveLength(0);
    h.set("lobby");
    h.set("lobby");
    expect(h.reads).toHaveLength(1);
    await h.answer(0, "save");
    expect(h.last()).toEqual({ data: "save", spent: false });
  });

  it("drops an answer asked before the page stopped being the owner", async () => {
    const h = harness();
    h.set("lobby");
    h.set("lobby", false);
    h.set("lobby");
    await h.answer(1, "new");
    await h.answer(0, "old");
    expect(h.last().data).toBe("new");
  });

  it("drops an answer that comes after a round began, and never reads again", async () => {
    const h = harness();
    h.set("lobby");
    h.set("playing");
    await h.answer(0, "late");
    expect(h.last()).toEqual({ data: null, spent: true });
    // Back to lobby: the next Start makes a new world.
    h.set("lobby");
    expect(h.reads).toHaveLength(1);
    expect(h.last().spent).toBe(true);
  });

  it("drops an answer that comes after the page let go", async () => {
    const h = harness();
    h.set("lobby");
    h.stop();
    await h.answer(0, "late");
    expect(h.last().data).toBeNull();
  });
});
