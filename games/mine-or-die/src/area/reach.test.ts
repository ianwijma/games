/**
 * `reachMask`: the tiles of a chunk a building can answer for. The reach after an origin is the
 * widest footprint less one (a 3 x 3 crafter covers two tiles past its origin), one before it.
 */
import { describe, expect, it } from "vitest";
import { KINDS } from "../kinds";
import { createRig } from "../testing";
import { WORLD } from "../tuning";
import { reachMask } from "./chunk";

const CHUNK = WORLD.chunk;

describe("reachMask", () => {
  it("covers a 2 x 2 from the origin and one tile before, as the widest 2C building needs", () => {
    const widest = Math.max(...Object.values(KINDS).map((k) => k.size));
    expect(widest).toBe(2);
    const rig = createRig(1);
    rig.put("mine", 5 * CHUNK + 4, 5 * CHUNK + 4, 0);
    const near = reachMask(rig.world, 5, 5, widest);
    const at = (x: number, y: number): number => near[y * CHUNK + x] as number;
    expect(at(3, 3)).toBe(1);
    expect(at(5, 5)).toBe(1);
    expect(at(6, 6)).toBe(0);
    expect(at(2, 4)).toBe(0);
  });

  it("covers a 3 x 3 footprint (a synthetic wide building) to two tiles past the origin", () => {
    const rig = createRig(1);
    rig.put("mine", 5 * CHUNK + 4, 5 * CHUNK + 4, 0);
    const near = reachMask(rig.world, 5, 5, 3);
    const at = (x: number, y: number): number => near[y * CHUNK + x] as number;
    expect(at(6, 6)).toBe(1);
    expect(at(6, 4)).toBe(1);
    expect(at(7, 7)).toBe(0);
    expect(at(3, 3)).toBe(1);
  });

  it("reaches into the next chunk from a building at its edge", () => {
    const rig = createRig(1);
    rig.put("mine", 5 * CHUNK + CHUNK - 1, 5 * CHUNK + 2, 0);
    const near = reachMask(rig.world, 6, 5, 3);
    expect(near[2 * CHUNK + 0]).toBe(1);
    expect(near[2 * CHUNK + 1]).toBe(1);
    expect(near[2 * CHUNK + 2]).toBe(0);
  });
});
