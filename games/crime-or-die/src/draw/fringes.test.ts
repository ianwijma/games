/** Two kinds of ground run into each other, and never over a road, a pavement or a garden that has nothing to do with it. */
import { describe, expect, test } from "vitest";
import { makeCity } from "../map/generate";
import { holder, type PolySet, polyAt } from "../map/poly";
import { defaults } from "../map/settings";
import { type Island, PARK, PATH } from "../map/types";
import { FRINGE, fringeTiles, mouthTiles, PATCHES } from "./fringes";
import type { Tile } from "./gl";
import { NO_ZONE, POINT } from "./ground/triangles";
import { LOT_SURFACE, PARK_SURFACE, SURFACE } from "./surfaces";

const city = makeCity(defaults());
const wild = city.islands.find((i) => i.far?.parts.includes("nature")) as Island;
const rich = city.islands.find((i) => i.far?.parts.includes("mansions")) as Island;
const home = city.islands[0] as Island;

interface Spot {
  x: number;
  y: number;
  surface: number;
  zone: number;
  seen: number;
}
function spotsOf(tiles: Iterable<Tile>): Spot[] {
  const out: Spot[] = [];
  for (const { data } of tiles) {
    const f = new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4);
    for (let at = 0; at < data.byteLength; at += POINT) {
      const [surface, zone, seen] = data.subarray(at + 8, at + 11) as unknown as number[];
      const [x, y] = [f[at / 4] as number, f[at / 4 + 1] as number];
      out.push({ x, y, surface, zone, seen } as Spot);
    }
  }
  return out;
}
/** Whether a spot is in one of these shapes, or less than so far outside. */
function within(set: PolySet, which: (i: number) => boolean, more: number) {
  const all = [...set.kind.keys()].filter(which).map((i) => {
    const p = polyAt(set, i);
    const box = [Math.min(...p.x), Math.min(...p.y), Math.max(...p.x), Math.max(...p.y)];
    return { isIn: holder(p), box: box as [number, number, number, number] };
  });
  const near = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [
    Math.cos((k * Math.PI) / 4) * more,
    Math.sin((k * Math.PI) / 4) * more,
  ]) as [number, number][];
  return (x: number, y: number): boolean =>
    all.some(
      ({ isIn, box: [x0, y0, x1, y1] }) =>
        x > x0 - more &&
        x < x1 + more &&
        y > y0 - more &&
        y < y1 + more &&
        (isIn(x, y) || near.some(([dx, dy]) => isIn(x + dx, y + dy))),
    );
}
const surfaceOf = (b: Island, i: number): number => {
  const park = b.lotPark[i] as number;
  return (
    park === PARK.none ? LOT_SURFACE[b.lots.kind[i] as number] : PARK_SURFACE[park]
  ) as number;
};

describe("two kinds of ground that meet", () => {
  const all = spotsOf(fringeTiles(wild, undefined, 400));
  const borders = all.filter((s) => s.zone < FRINGE + 4);

  test("run into each other from both sides, half of each on the border", () => {
    const { wood, marsh, scrub } = SURFACE;
    for (const surface of [wood, marsh, scrub]) {
      const own = borders.filter((s) => s.surface === surface);
      expect(own.length).toBeGreaterThan(300);
      expect(Math.max(...own.map((s) => s.seen))).toBe(128);
      // It ends little by little.
      expect(own.some((s) => s.seen === 0)).toBe(true);
    }
    // The patches of one side show where those of the other side do not.
    expect(new Set(borders.map((s) => s.zone % 2)).size).toBe(2);
    expect(all.every((s) => s.zone >= FRINGE && s.zone < FRINGE + 2 * PATCHES.length)).toBe(true);
  });

  test("only lie on wild land, and never on ground that is the same already", () => {
    const own = [SURFACE.wood, SURFACE.marsh, SURFACE.scrub, SURFACE.park];
    for (const surface of own) {
      const isElsewhere = within(wild.lots, (i) => surfaceOf(wild, i) !== surface, 0.05);
      const bad = borders.filter((s) => s.surface === surface && !isElsewhere(s.x, s.y));
      expect(bad.slice(0, 3)).toEqual([]);
    }
  });

  test("behind a beach the wild land runs out over the grass", () => {
    const more = spotsOf(fringeTiles(wild, wild, 400));
    expect(more.length).toBeGreaterThan(all.length + 500);
    // Right at its own edge you see all of it.
    expect(more.some((s) => s.seen === 255 && s.zone < FRINGE + 4)).toBe(true);
  });

  test("a garden stops at its hedge, and where it is open it runs out", () => {
    const own = spotsOf(fringeTiles(rich, rich, 400)).filter((s) => s.seen === 128);
    const isHedge = within(rich.paths, (i) => rich.paths.kind[i] === PATH.hedge, 0.8);
    expect(own.length).toBeGreaterThan(200);
    // At the end of a hedge the next piece of the border begins.
    expect(own.filter((s) => isHedge(s.x, s.y)).length / own.length).toBeLessThan(0.04);
  });

  test("in the city there is a street between them, so only paths and clearings fray", () => {
    const own = spotsOf(fringeTiles(home, home, 400));
    const isLot = within(home.lots, (i) => home.lotPark[i] !== PARK.none, 0.05);
    expect(own.length).toBeGreaterThan(1000);
    // Those of which you see all lie on the side of the path itself.
    expect(own.filter((s) => s.seen < 255 && !isLot(s.x, s.y)).slice(0, 3)).toEqual([]);
  });
});

describe("a dirt path that ends on something firm", () => {
  const all = spotsOf(mouthTiles(home, home.blocks, 400));
  const dirt = all.filter((s) => s.surface === SURFACE.dirt);

  test("comes along a bit, over the tiles or the pavement and nowhere else", () => {
    const isFirm = within(
      home.paths,
      (i) =>
        ([PATH.paved, PATH.alley, PATH.planks, PATH.lot] as number[]).includes(
          home.paths.kind[i] as number,
        ),
      0.05,
    );
    const isBlock = within(home.blocks, () => true, 0.05);
    expect(dirt.length).toBeGreaterThan(500);
    expect(Math.max(...dirt.map((s) => s.seen))).toBe(255);
    expect(dirt.filter((s) => !isFirm(s.x, s.y) && !isBlock(s.x, s.y)).slice(0, 3)).toEqual([]);
  });

  test("the tiles lie over the dirt again", () => {
    const tiles = all.filter((s) => s.surface !== SURFACE.dirt);
    expect(tiles.length).toBeGreaterThan(100);
    expect(tiles.every((s) => s.zone === NO_ZONE && s.seen === 255)).toBe(true);
  });
});

test("it stays small next to the ground itself", () => {
  let points = 0;
  for (const isle of city.islands) {
    for (const { data } of fringeTiles(isle, isle, 400)) points += data.byteLength / POINT;
    for (const { data } of mouthTiles(isle, isle.blocks, 400)) points += data.byteLength / POINT;
  }
  expect(points / 3).toBeLessThan(180_000);
});
