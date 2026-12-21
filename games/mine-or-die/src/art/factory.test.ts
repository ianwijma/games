/** The factory art draws every rotation of the mine and every belt shape without throwing. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ctx } from "./draw";
import {
  drawBelt,
  drawBeltItem,
  drawBeltTop,
  drawChest,
  drawChestShadow,
  drawMine,
  drawMineShadow,
  MINE_OUT,
} from "./factory";
import { drawItem } from "./icons";

const num = (a: unknown): string => (typeof a === "number" ? a.toFixed(2) : "");

/** A canvas context that records every call, so two drawings can be compared. */
function recorded(draw: (c: Ctx) => void): string {
  const log: string[] = [];
  const call =
    (key: string) =>
    (...args: unknown[]) => {
      log.push(`${key}(${args.map(num).join(",")})`);
    };
  const c = new Proxy(
    {},
    {
      get: (_t, key) => call(String(key)),
      set: (_t, key, value) => {
        log.push(`${String(key)}=${String(value)}`);
        return true;
      },
    },
  ) as unknown as Ctx;
  draw(c);
  return log.join("\n");
}

beforeEach(() => vi.stubGlobal("Path2D", class {}));
afterEach(() => vi.unstubAllGlobals());

describe("factory art", () => {
  it("draws the mine in all four rotations, each different", () => {
    const drawn = [0, 1, 2, 3].map((rot) => recorded((c) => drawMine(c, rot)));
    for (const d of drawn) expect(d.length).toBeGreaterThan(100);
    expect(new Set(drawn).size).toBe(4);
    expect(recorded((c) => drawMineShadow(c)).length).toBeGreaterThan(0);
  });

  it("has an output tile per rotation, one step outside the 2 x 2 footprint", () => {
    expect(MINE_OUT).toEqual([
      [2, 0],
      [1, 2],
      [-1, 1],
      [0, -1],
    ]);
  });

  it("draws straight belts in four directions and the eight turns", () => {
    const seen = new Set<string>();
    for (let dir = 0; dir < 4; dir++) seen.add(recorded((c) => drawBelt(c, dir, null, 0)));
    for (let from = 0; from < 4; from++) {
      for (const dir of [(from + 1) % 4, (from + 3) % 4]) {
        seen.add(recorded((c) => drawBelt(c, dir, from, 0.3)));
      }
    }
    expect(seen.size).toBe(12);
  });

  it("slides the belt surface with the phase and repeats after one", () => {
    const at = (p: number) => recorded((c) => drawBeltTop(c, 0, null, p));
    expect(at(0.25)).not.toBe(at(0));
    expect(at(1)).toBe(at(0));
    const turn = (p: number) => recorded((c) => drawBeltTop(c, 1, 0, p));
    expect(turn(0.5)).not.toBe(turn(0));
  });

  it("draws the chest in its wood, iron and orange, with a shadow, and its icon", () => {
    const chest = recorded((c) => drawChest(c));
    expect(chest.length).toBeGreaterThan(100);
    // Iron bands and rivets, the mine's orange on the latch.
    for (const colour of ["#6a645c", "#c8c4bc", "#e0802c"]) expect(chest).toContain(colour);
    expect(recorded((c) => drawChestShadow(c)).length).toBeGreaterThan(0);
    const icon = recorded((c) => drawItem(c, "chest"));
    expect(icon.length).toBeGreaterThan(20);
    expect(icon).not.toBe(recorded((c) => drawItem(c, "mine")));
  });

  it("draws an item on a belt", () => {
    expect(recorded((c) => drawBeltItem(c, "iron-ore", 0.5, 0.5)).length).toBeGreaterThan(0);
    expect(recorded((c) => drawBeltItem(c, "gear", 0.5, 0.5)).length).toBeGreaterThan(0);
  });
});
