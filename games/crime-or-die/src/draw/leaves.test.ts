/** The leaves of a forest, as they go to the card: see `leaves.ts` and `leafsheet.ts`. */
import { describe, expect, test } from "vitest";
import { PLANTS, sizeOf } from "../map/plants";
import { Packer } from "./gl";
import { LEAF_CELL, LEAF_COLUMNS, LEAF_ROWS, leafSheet } from "./leafsheet";
import { Heaps, LEAF_BYTES, LEAF_STEPS, leavesOf, trunkOf } from "./leaves";
import { SOLID_BYTES, Solids } from "./solids";

describe("the sheet with leaves", () => {
  const sheet = leafSheet();
  test("is the same every time", () => {
    expect(Buffer.from(leafSheet()).equals(Buffer.from(sheet))).toBe(true);
  });
  test("has a picture in every cell, with room round it", () => {
    for (let cell = 0; cell < LEAF_COLUMNS * LEAF_ROWS; cell++) {
      let [full, edge] = [0, 0];
      for (let y = 0; y < LEAF_CELL; y++) {
        for (let x = 0; x < LEAF_CELL; x++) {
          const column = (cell % LEAF_COLUMNS) * LEAF_CELL + x;
          const row = Math.floor(cell / LEAF_COLUMNS) * LEAF_CELL + y;
          if (sheet[(row * LEAF_CELL * LEAF_COLUMNS + column) * 4 + 3] !== 255) continue;
          full++;
          if (x === 0 || y === 0 || x === LEAF_CELL - 1 || y === LEAF_CELL - 1) edge++;
        }
      }
      expect(full / LEAF_CELL ** 2, `cell ${cell}`).toBeGreaterThan(0.2);
      expect(edge).toBe(0);
    }
  });
});

describe("a plant", () => {
  test("has leaves within its own size, and the highest of all go first", () => {
    const heaps = new Heaps();
    PLANTS.forEach((_, kind) => {
      for (const dice of [0, 0.31, 0.5, 0.77, 0.999]) {
        const own = new Heaps();
        const shades = new Packer();
        leavesOf(kind, 100, -40, dice, own, shades);
        leavesOf(kind, 100, -40, dice, heaps, shades);
        const { wide, high } = sizeOf(kind, dice);
        const data = own.done();
        const places = new Float32Array(data.buffer);
        expect(own.count).toBeGreaterThan(0);
        for (let k = 0; k < own.count; k++) {
          const at = k * LEAF_BYTES;
          const [x, y] = [(places[at / 4] as number) - 100, (places[at / 4 + 1] as number) + 40];
          const size = (data[at + 8] as number) / LEAF_STEPS;
          expect(Math.hypot(x, y) + size / 2).toBeLessThan(wide * 0.5 * 1.35 + 0.3);
          expect((data[at + 9] as number) / LEAF_STEPS).toBeLessThanOrEqual(high + 0.13);
        }
      }
    });
    const data = heaps.done();
    const highs = Array.from({ length: heaps.count }, (_, k) => data[k * LEAF_BYTES + 9] as number);
    expect(highs).toEqual([...highs].sort((a, b) => b - a));
  });

  test("keeps every heap when there are more than fit at first", () => {
    const heaps = new Heaps();
    for (let k = 0; k < 5000; k++) {
      const form = { size: 1, high: k % 40, way: 0, stirs: 0 };
      heaps.put([k, 0], form, "fern", [1, 2, 3], 1);
    }
    const places = new Float32Array(heaps.done().buffer);
    const seen = new Set(Array.from({ length: 5000 }, (_, k) => places[(k * LEAF_BYTES) / 4]));
    expect(seen.size).toBe(5000);
  });

  test("has a trunk as thick as the rules say, and no bush has one", () => {
    PLANTS.forEach((_, kind) => {
      const s = new Solids();
      trunkOf(s.at(0, 0), kind, 0.5);
      const { trunk } = sizeOf(kind, 0.5);
      expect(s.out.size > 0).toBe(trunk > 0);
      if (trunk === 0) return;
      const wide = new Float32Array(s.out.done().slice().buffer)[8] as number;
      expect(s.out.size % SOLID_BYTES).toBe(0);
      expect(wide).toBeLessThan(trunk * 2 + 0.001);
    });
  });
});
