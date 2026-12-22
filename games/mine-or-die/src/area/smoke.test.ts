import { describe, expect, it } from "vitest";
import { chunkInstalled, installedKeys, overviewGrid, ownInventory } from "./guest";
import { openTable } from "./harness";

describe("the area in the runtime", () => {
  it("a guest gets the chunk under its character, its inventory and the overview", async () => {
    const r = await openTable(2);
    await r.t.advance(3000);
    const cache = r.cacheOf(1);
    expect(installedKeys(cache).length).toBeGreaterThan(0);
    expect(ownInventory(cache)).not.toBeNull();
    expect(overviewGrid(cache).grid).not.toBeNull();
    const p = r.head().players[r.idOf(1)];
    expect(
      chunkInstalled(cache, `${Math.floor((p?.x ?? 0) / 16)},${Math.floor((p?.y ?? 0) / 16)}`),
    ).toBe(true);
  });
});
