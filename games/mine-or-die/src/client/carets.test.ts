/** Which tiles show an in caret and which an out caret, for each building and each turn (d211). */
import { describe, expect, it } from "vitest";
import { DIRS, KIND_IDS, KINDS, outputTile } from "../kinds";
import type { BuildingKind, Rot } from "../types";
import { type Caret, caretsOf, ghostCarets } from "./carets";

const ROTS: Rot[] = [0, 1, 2, 3];
const at = (kind: BuildingKind, rot: Rot, x = 10, y = 10) => ({ kind, x, y, rot });
const key = (c: Caret): string => `${c.role}@${c.x},${c.y}>${c.dir}`;
const keys = (cs: Caret[]): string[] => cs.map(key).sort();

describe("carets of one building", () => {
  it("a belt shows an in caret behind it pointing in and an out caret ahead pointing away, in every turn", () => {
    for (const rot of ROTS) {
      const [dx, dy] = DIRS[rot] as readonly [number, number];
      expect(keys(caretsOf(at("belt", rot)))).toEqual(
        keys([
          { role: "out", x: 10 + dx, y: 10 + dy, dir: rot },
          { role: "in", x: 10 - dx, y: 10 - dy, dir: rot },
        ]),
      );
    }
  });

  it("a mine shows one out caret on its output tile, pointing away, and no in caret", () => {
    for (const rot of ROTS) {
      const out = outputTile(at("mine", rot));
      expect(caretsOf(at("mine", rot))).toEqual([{ role: "out", x: out.x, y: out.y, dir: rot }]);
    }
  });

  it("an arm takes in behind and gives out in front", () => {
    for (const rot of ROTS) {
      const [dx, dy] = DIRS[rot] as readonly [number, number];
      expect(keys(caretsOf(at("arm", rot)))).toEqual(
        keys([
          { role: "out", x: 10 + dx, y: 10 + dy, dir: rot },
          { role: "in", x: 10 - dx, y: 10 - dy, dir: rot },
        ]),
      );
    }
  });

  it("a splitter takes in behind and gives out on its left and right", () => {
    for (const rot of ROTS) {
      const [dx, dy] = DIRS[rot] as readonly [number, number];
      const left = ((rot + 3) % 4) as Rot;
      const right = ((rot + 1) % 4) as Rot;
      const [lx, ly] = DIRS[left] as readonly [number, number];
      const [rx, ry] = DIRS[right] as readonly [number, number];
      expect(keys(caretsOf(at("splitter", rot)))).toEqual(
        keys([
          { role: "in", x: 10 - dx, y: 10 - dy, dir: rot },
          { role: "out", x: 10 + lx, y: 10 + ly, dir: left },
          { role: "out", x: 10 + rx, y: 10 + ry, dir: right },
        ]),
      );
    }
  });

  it("a combiner takes in on its left and right and gives out in front", () => {
    for (const rot of ROTS) {
      const [dx, dy] = DIRS[rot] as readonly [number, number];
      const left = ((rot + 3) % 4) as Rot;
      const right = ((rot + 1) % 4) as Rot;
      const [lx, ly] = DIRS[left] as readonly [number, number];
      const [rx, ry] = DIRS[right] as readonly [number, number];
      expect(keys(caretsOf(at("combiner", rot)))).toEqual(
        keys([
          { role: "out", x: 10 + dx, y: 10 + dy, dir: rot },
          { role: "in", x: 10 + lx, y: 10 + ly, dir: ((left + 2) % 4) as Rot },
          { role: "in", x: 10 + rx, y: 10 + ry, dir: ((right + 2) % 4) as Rot },
        ]),
      );
    }
  });

  it("a chest takes in on all four sides and gives out nowhere", () => {
    const cs = caretsOf(at("chest", 0));
    expect(cs.every((c) => c.role === "in")).toBe(true);
    expect(keys(cs)).toEqual(
      keys([
        { role: "in", x: 11, y: 10, dir: 2 },
        { role: "in", x: 9, y: 10, dir: 0 },
        { role: "in", x: 10, y: 11, dir: 3 },
        { role: "in", x: 10, y: 9, dir: 1 },
      ]),
    );
  });

  it("every in caret points at the building and every out caret away from it, for every kind", () => {
    for (const kind of KIND_IDS) {
      for (const rot of ROTS) {
        const b = at(kind, rot, 20, 20);
        const size = KINDS[kind].size;
        for (const c of caretsOf(b)) {
          const [dx, dy] = DIRS[c.dir] as readonly [number, number];
          // one step further along the caret's way: nearer to the building for an in caret
          const inside = (x: number, y: number) =>
            x >= 20 && x < 20 + size && y >= 20 && y < 20 + size;
          const next = { x: c.x + dx, y: c.y + dy };
          const prev = { x: c.x - dx, y: c.y - dy };
          if (c.role === "in") expect(inside(next.x, next.y)).toBe(true);
          else expect(inside(prev.x, prev.y)).toBe(true);
        }
      }
    }
  });
});

describe("carets of ghosts", () => {
  const ghost = (
    kind: BuildingKind,
    x: number,
    y: number,
    rot: Rot,
    ok: boolean | null = true,
  ) => ({
    kind,
    x,
    y,
    rot,
    ok,
  });

  it("a single ghost shows its building's carets, refused or not", () => {
    expect(keys(ghostCarets([ghost("arm", 5, 5, 0)]))).toEqual(keys(caretsOf(at("arm", 0, 5, 5))));
    expect(ghostCarets([ghost("arm", 5, 5, 0, false)])).toHaveLength(2);
  });

  it("a line of belts shows one in caret behind the first and one out caret ahead of the last", () => {
    const line = [0, 1, 2, 3].map((n) => ghost("belt", 5 + n, 5, 0));
    expect(keys(ghostCarets(line))).toEqual(
      keys([
        { role: "in", x: 4, y: 5, dir: 0 },
        { role: "out", x: 9, y: 5, dir: 0 },
      ]),
    );
  });

  it("belts waiting for the host's verdict show none", () => {
    expect(ghostCarets([ghost("belt", 5, 5, 0, null)])).toEqual([]);
  });
});
