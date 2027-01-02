/** What `map/land.ts` asks of every maker of lands, tried with the one that there is. A real land gets the same test. */
import { describe, expect, test } from "vitest";
import { HANGS, type LandPart, SOILS, SQUARE, type Square } from "../map/land";
import { KnownLand } from "../map/lands";
import { GRAIN } from "../map/middle";
import { holds } from "../map/poly";
import { SPOT_STRIDE } from "../map/types";
import { TEST_LAND, testMaker } from "./testland";

const { middle, reach } = TEST_LAND;
const fresh = () => new KnownLand(TEST_LAND, testMaker);
const squares: Square[] = [];
for (let i = -8; i < 8; i++) for (let j = -8; j < 8; j++) squares.push({ level: 0, i, j });
/** All numbers of a part, with the last bit of each. */
const bytes = (p: LandPart) =>
  [p.ground, p.soil, p.clear, p.spots, p.spotKind].map((list) =>
    Buffer.from(list.buffer, list.byteOffset, list.byteLength).toString("base64"),
  );

describe("a land", () => {
  test("is the same in every order, to the last bit", () => {
    const first = fresh();
    const one = squares.map((at) => [first.piece(at).from, bytes(first.piece(at))]);
    // Backwards, and a new land for each piece: nothing that was made before may count.
    const other = [...squares].reverse().map((at) => {
      const own = fresh().piece(at);
      return [own.from, bytes(own)];
    });
    expect(other.reverse()).toEqual(one);
    expect(one.filter(([, all]) => (all as string[])[3] !== "").length).toBeGreaterThan(40);
  });

  test("is plain data, so a worker can make it", () => {
    const land = fresh();
    for (const made of [land.plan, land.far(1), land.piece({ level: 0, i: 0, j: 0 })]) {
      expect(structuredClone(made)).toEqual(made);
    }
  });

  test("counts from a middle close by, on whole steps, and stays within its reach", () => {
    const land = fresh();
    for (const part of [land.far(1), land.far(20), ...squares.map((at) => land.piece(at))]) {
      expect([part.from.x % GRAIN, part.from.y % GRAIN].map(Math.abs)).toEqual([0, 0]);
      const check = (list: Float32Array, stride: number) => {
        for (let k = 0; k < list.length; k += stride) {
          const [x, y] = [list[k] as number, list[k + 1] as number];
          expect(Math.hypot(x, y)).toBeLessThan(reach + GRAIN);
          const [wx, wy] = [part.from.x + x - middle.x, part.from.y + y - middle.y];
          expect(Math.hypot(wx, wy)).toBeLessThan(reach);
        }
      };
      check(part.ground, 2);
      check(part.spots, SPOT_STRIDE);
      expect(part.ground.length).toBe(part.soil.length * 6);
      expect(part.clear.length).toBe(part.soil.length * 3);
      expect(Math.max(0, ...part.soil)).toBeLessThan(SOILS.length);
    }
  });

  test("a piece has only what stands in its square, and nothing reaches far over the edge", () => {
    const land = fresh();
    for (const at of squares) {
      const { from, spots, ground } = land.piece(at);
      for (let k = 0; k < ground.length; k += 2) {
        const x = from.x + (ground[k] as number) - middle.x - at.i * SQUARE;
        const y = from.y + (ground[k + 1] as number) - middle.y - at.j * SQUARE;
        expect([x, y].every((v) => v > -HANGS && v < SQUARE + HANGS)).toBe(true);
      }
      for (let k = 0; k < spots.length; k += SPOT_STRIDE) {
        const x = from.x + (spots[k] as number) - middle.x;
        const y = from.y + (spots[k + 1] as number) - middle.y;
        expect([Math.floor(x / SQUARE), Math.floor(y / SQUARE)]).toEqual([at.i, at.j]);
      }
    }
  });

  test("is dry inside of its water line and wet outside, and there is open sea before its reach ends", () => {
    const land = fresh();
    const [shore = new Float64Array()] = land.plan.shores;
    const poly = { x: [] as number[], y: [] as number[], tag: [] };
    let most = 0;
    for (let k = 0; k < shore.length; k += 2) {
      poly.x.push(shore[k] as number);
      poly.y.push(shore[k + 1] as number);
      most = Math.max(most, Math.hypot(shore[k] as number, shore[k + 1] as number));
    }
    expect(most + 100).toBeLessThanOrEqual(reach);
    const found = new Set<string | null>();
    for (let x = -reach; x <= reach; x += 23.7) {
      for (let y = -reach; y <= reach; y += 23.7) {
        const soil = land.soil(middle.x + x, middle.y + y);
        found.add(soil);
        expect(soil === "sand" || soil === "grass", `${x} ${y}`).toBe(holds(poly, x, y));
      }
    }
    expect([...found].sort()).toEqual(["grass", null, "sand", "shallow"].sort());
  });
});
