/** What is off the screen is not drawn, and nothing that can be seen is ever left out. */
import { describe, expect, test } from "vitest";
import { makeCity, stepsOf } from "../map/generate";
import { defaults } from "../map/settings";
import { type Bounds, Packer, runsOf } from "./gl";
import { hillMesh } from "./ground";
import { coastMesh } from "./ground/coast";
import { bigSolids } from "./meshes";
import { SOLID_BYTES, Solids, solidTiles } from "./solids";

const city = makeCity(defaults());
const inside = (b: Bounds, x: number, y: number) =>
  x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;

describe("boxes in tiles", () => {
  const island = city.islands[0];
  if (!island) throw new Error("No island");
  const data = bigSolids(island, city.terrain).slice();
  const tiles = [...solidTiles(data, 400)];

  test("every box is in one tile, and lies inside it with its shadow", () => {
    const text = (d: Uint8Array, i: number) =>
      d.subarray(i * SOLID_BYTES, (i + 1) * SOLID_BYTES).join();
    const all = Array.from({ length: data.length / SOLID_BYTES }, (_, i) => text(data, i));
    const back = tiles.flatMap((t) =>
      Array.from({ length: t.data.length / SOLID_BYTES }, (_, i) => text(t.data, i)),
    );
    expect(all.length).toBeGreaterThan(4000);
    expect(back.sort()).toEqual(all.sort());
    for (const { data: own, bounds } of tiles) {
      const f = new Float32Array(own.buffer, own.byteOffset, own.byteLength / 4);
      for (let i = 0; i < f.length; i += SOLID_BYTES / 4) {
        // A shadow of 42 metres is the longest there is.
        for (const at of [i, i + 2]) {
          const [x, y] = [f[at] as number, f[at + 1] as number];
          expect(inside(bounds, x - 42, y - 42) && inside(bounds, x + 42, y + 42)).toBe(true);
        }
      }
    }
  });

  test("in a tile they keep their order", () => {
    const s = new Solids();
    for (const k of [0, 1, 2, 3, 4, 5]) {
      s.at(k % 2 ? 900 : 10, 10).box([0, 2], [0, 1], [k, k + 1], [k, 0, 0]);
    }
    const order = [...solidTiles(s.out.done(), 400)].map((t) =>
      Array.from({ length: t.data.length / SOLID_BYTES }, (_, i) => t.data[i * SOLID_BYTES + 40]),
    );
    expect(order).toEqual([
      [0, 2, 4],
      [1, 3, 5],
    ]);
  });

  test("somebody who plays sees a small part of them", () => {
    const { x, y } = island;
    const seen = tiles.filter(
      ({ bounds: b }) => b.x1 > x - 80 && b.x0 < x + 80 && b.y1 > y - 80 && b.y0 < y + 80,
    );
    const bytes = seen.reduce((n, t) => n + t.data.length, 0);
    expect(bytes / data.length).toBeLessThan(0.1);
  });
});

describe("flat things in runs", () => {
  const [first] = stepsOf(city);
  const coast = first?.type === "coast" ? first.coasts[0] : undefined;
  if (!coast) throw new Error("No coast");
  const meshes = { coast: coastMesh(coast), hills: hillMesh(city.terrain) };
  for (const [name, mesh] of Object.entries(meshes)) {
    test(`the runs of the ${name} follow each other, and hold all their points`, () => {
      const data = mesh.slice();
      const f = new Float32Array(data.buffer);
      const runs = runsOf(data, 12, 11);
      let next = 0;
      for (const { first, count, bounds } of runs) {
        expect(first).toBe(next);
        expect(count % 3).toBe(0);
        next = first + count;
        for (let i = first; i < next; i++) {
          expect(inside(bounds, f[i * 3] as number, f[i * 3 + 1] as number)).toBe(true);
        }
      }
      expect(next).toBe(data.length / 12);
      expect(next).toBeGreaterThan(5000);
    });
  }

  test("what lies deep gets more room, because the shader pulls it inwards", () => {
    const mesh = (deep: number) => {
      const out = new Packer();
      for (const x of [0, 5, 9]) {
        out.f(x, 0);
        out.b(1, 255, 255, deep * 4);
      }
      return runsOf(out.done(), 12, 11)[0]?.bounds.x0 as number;
    };
    expect(mesh(0)).toBeGreaterThan(-5);
    expect(mesh(20)).toBeLessThan(-40);
  });
});
