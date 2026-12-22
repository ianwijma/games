import { unpack } from "@games/net";
import { describe, expect, it } from "vitest";
import { createTable } from "./testing";
import { defineGame } from "./types";

interface Book {
  lines: string[];
}
type BookAction = { type: "write"; text: string };
interface BookView {
  count: number;
  last: string | null;
  mine: number;
}

/** State well over the 1,024-character packing threshold, and compressible. */
const book = defineGame<Book, BookAction, BookView, Record<string, never>>({
  id: "book",
  version: 1,
  minPlayers: 3,
  maxPlayers: 3,
  defaultConfig: {},
  setup: () => ({
    lines: Array.from({ length: 60 }, (_, i) => `line ${i}: the quick brown fox jumps over`),
  }),
  apply(state, action) {
    state.lines.push(action.text);
  },
  view: (state, viewer) => ({
    count: state.lines.length,
    last: state.lines[state.lines.length - 1] ?? null,
    mine: viewer === null ? 0 : viewer.length,
  }),
});

const checkpointState = (snapshot: { rooms: { checkpoint?: { state: unknown } | null }[] }) =>
  snapshot.rooms[0]?.checkpoint?.state;

describe("packed state", () => {
  it("the relay stores a big checkpoint packed and a new host continues from it", async () => {
    const table = await createTable(book, { players: 3 });
    await table.start();
    await table.act(0, { type: "write", text: "first" });

    const stored = checkpointState(table.snapshot());
    expect(typeof stored).toBe("string");
    expect(stored as string).toMatch(/^~z1:/);
    // The packed form really is the saved game.
    const state = (await unpack(stored as string)) as unknown as { game: Book };
    expect(state.game.lines).toHaveLength(61);
    expect(state.game.lines.at(-1)).toBe("first");

    const old = table.hostIndex();
    const next = await table.killHost();
    expect(next).not.toBe(-1);
    expect(next).not.toBe(old);

    // The new host took over from the unpacked checkpoint: it continues the very same game.
    const alive = [0, 1, 2].filter((i) => i !== old);
    const actor = alive[0] as number;
    await table.act(actor, { type: "write", text: "second" });
    for (const i of alive) {
      expect(table.view(i).count).toBe(62);
      expect(table.view(i).last).toBe("second");
    }
    expect(checkpointState(table.snapshot())).toMatch(/^~z1:/);
  });

  it("a small state stays plain JSON at the relay", async () => {
    const small = defineGame<{ n: number }, { type: "add" }, { n: number }, Record<string, never>>({
      id: "small",
      version: 1,
      minPlayers: 2,
      maxPlayers: 2,
      defaultConfig: {},
      setup: () => ({ n: 0 }),
      apply(state) {
        state.n += 1;
      },
      view: (state) => state,
    });
    const table = await createTable(small);
    await table.start();
    await table.act(0, { type: "add" });
    expect(typeof checkpointState(table.snapshot())).toBe("object");
  });
});
