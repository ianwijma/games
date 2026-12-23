/** Where 20 seats start: one spot each, beside the pit, on walkable ground. */
import { describe, expect, it } from "vitest";
import { mineOrDie } from "./module";
import { freeSpawn, spawnOf } from "./seats";
import { createRig } from "./testing";
import { TUNING } from "./tuning";
import { isBlocked } from "./world";

describe("spawn spots", () => {
  it("20 seats get 20 spots, each at least 1.5 tiles from every other", () => {
    for (const side of [64, 128, 1024]) {
      const spots = Array.from({ length: TUNING.maxSeats }, (_, i) => spawnOf(side, i));
      for (let a = 0; a < spots.length; a++) {
        for (let b = a + 1; b < spots.length; b++) {
          const p = spots[a] as (typeof spots)[number];
          const q = spots[b] as (typeof spots)[number];
          const apart = Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y));
          expect(apart, `${side}: ${a} ${b}`).toBeGreaterThanOrEqual(1.5);
        }
      }
    }
  });

  it("every spot is walkable ground within the cleared start area, in many worlds", () => {
    for (const seed of [1, 2, 3, 77, 2024]) {
      const rig = createRig(20, { seed, config: { side: 128, seed } });
      for (let i = 0; i < TUNING.maxSeats; i++) {
        const at = spawnOf(128, i);
        const blocked = isBlocked(rig.world, Math.floor(at.x), Math.floor(at.y));
        expect(blocked, `${seed}: seat ${i}`).toBe(false);
        expect(Math.hypot(at.x - 64.5, at.y - 64.5)).toBeLessThan(12);
        expect(rig.head.players[rig.ids[i] as string]).toMatchObject({ x: at.x, y: at.y });
      }
    }
  });

  it("the first four stay where they were, and a late joiner takes the first free spot", () => {
    expect(spawnOf(128, 0)).toEqual({ x: 62, y: 64.5, face: 0 });
    expect(spawnOf(128, 3)).toEqual({ x: 64.5, y: 67, face: 3 });
    const rig = createRig(5);
    const free = freeSpawn(rig.head, rig.world);
    expect(free).toEqual(spawnOf(128, 5));
  });
});

describe("the lobby", () => {
  it("draws a seat for every player the game allows, and says so", () => {
    expect(mineOrDie.lobby?.seats).toBe(TUNING.maxSeats);
    expect(mineOrDie.description).toContain("1 to 20 players");
  });
});
