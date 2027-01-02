/** A land beside the city on the map of the phone: see `landsquares.ts`. What both maps look like otherwise: `maps.test.ts`. */
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { jungleBy, jungleMaker } from "../map/jungle/jungle";
import { KnownLand } from "../map/lands";
import { hash } from "../map/num";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { TEST_LAND, testMaker } from "../tools/testland";
import { BigMap } from "./bigmap";
import type { LandHelp, LandJob, LandMade } from "./landhelp";
import { INKS, pixelsOf } from "./landsquares";
import { Squares } from "./squares";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

/** A canvas that writes down what the city draws on it, and keeps the pixels of a land. */
class Sheet {
  width = 0;
  height = 0;
  fillStyle = "";
  readonly fills: string[] = [];
  pixels: Uint8ClampedArray | null = null;
  private path: number[] = [];
  getContext = () => this;
  setTransform() {}
  beginPath() {
    this.path = [];
  }
  moveTo(...at: number[]) {
    this.path.push(...at);
  }
  lineTo = this.moveTo;
  closePath() {}
  stroke() {}
  setLineDash() {}
  fill() {
    this.fills.push(`${this.fillStyle} ${this.path}`);
  }
  fillRect(...box: number[]) {
    this.fills.push(`${this.fillStyle} ${box}`);
  }
  createImageData = (wide: number, high: number) => ({
    data: new Uint8ClampedArray(wide * high * 4),
  });
  putImageData({ data }: { data: Uint8ClampedArray }) {
    this.pixels = data;
  }
}
/** The colour of a pixel, or null when nothing is there, and "edge" for one with more than one colour in it. */
function colourAt(pixels: Uint8ClampedArray, px: number, py: number): number | "edge" | null {
  const [r, g, b, clear] = pixels.subarray((py * 256 + px) * 4) as unknown as number[];
  if (clear === 0) return null;
  const ink = ((r as number) << 16) | ((g as number) << 8) | (b as number);
  return clear === 255 && Object.values(INKS).includes(ink) ? ink : "edge";
}
/** Every square that was made, and what was laid on the map in one picture. */
let sheets: Sheet[] = [];
let laid: { sheet: Sheet; at: number[] }[] = [];
const map = {
  fillRect() {},
  drawImage: (sheet: Sheet, ...at: number[]) => laid.push({ sheet, at }),
} as unknown as CanvasRenderingContext2D;

let city: City;
beforeAll(() => {
  vi.stubEnv("NEXT_PUBLIC_TEST_TOOLS", "1");
  const createElement = () => {
    const own = new Sheet();
    sheets.push(own);
    return own;
  };
  vi.stubGlobal("document", { createElement });
  city = makeCity({ ...defaults(), "island-count": 1, "hub-size": 2.5, seed: "h" });
});
afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
let seed = 700;
const fresh = () => new KnownLand({ ...jungleBy(city), seed: ++seed }, jungleMaker);
beforeEach(() => {
  [sheets, laid] = [[], []];
});
/** One picture of 512 by 512 pixels, with that spot of the land in its middle. */
function paints(
  squares: Squares,
  { land }: KnownLand,
  [x, y]: readonly [number, number],
  k: number,
) {
  laid = [];
  const half = 256 / k;
  const corner = [land.middle.x + x - half, land.middle.y + y - half] as const;
  return squares.paint(map, [512, 512], ...corner, k);
}

describe("the jungle on the map", () => {
  test("is what lies there: hardly any spot has another colour, from close by and from far away", () => {
    const known = fresh();
    const { middle, reach } = known.land;
    const seen = new Set<string>();
    // Of each level, and which part of the spots may be another one: an edge is one pixel wide there, or a cell of the net.
    for (const [level, most] of [
      [0, 0.03],
      [2, 0.05],
      [4, 0.2],
    ] as const) {
      let [other, all] = [0, 0];
      const side = 128 * 2 ** level;
      for (let n = 0; n < 40; n++) {
        const [i, j] = [0, 1].map((k) =>
          Math.floor((((hash(3, n, k, level) % 1600) / 1600 - 0.5) * reach * 1.8) / side),
        ) as [number, number];
        const [x0, y0] = [i * side, j * side];
        const pixels = pixelsOf(known.flat({ level, i, j }), { x0, y0, side, sharp: 256 / side });
        for (let s = 0; s < 100; s++) {
          const [px, py] = [hash(4, n, s, level) % 256, hash(5, n, s, level) % 256];
          const colour = colourAt(pixels, px, py);
          if (colour === "edge") continue;
          const [x, y] = [x0 + ((px + 0.5) * side) / 256, y0 + ((py + 0.5) * side) / 256];
          const soil = known.soil(middle.x + x, middle.y + y);
          if (soil) seen.add(soil);
          all++;
          if (colour !== (soil && INKS[soil])) other++;
        }
      }
      expect(all).toBeGreaterThan(3000);
      expect(other / all, `level ${level}`).toBeLessThan(most);
    }
    expect([...seen].sort()).toEqual(
      expect.arrayContaining(["dense", "flooded", "jungle", "river", "sand", "shallow"]),
    );
  });

  test("leaves no line between two triangles, and none between two squares", () => {
    // A square in two halves, along a side that no row of dots is on, and with its corners between the dots.
    const corners = [-3.3, -3.1, 131.7, 7.9, 133.3, 130.2, -2.2, 131.9];
    const of = (...n: number[]) =>
      n.flatMap((k) => [corners[k * 2], corners[k * 2 + 1]]) as number[];
    const part = {
      ...{ from: { x: 0, y: 0 }, spots: new Float32Array(0), spotKind: new Uint8Array(0) },
      ...{ plants: new Float32Array(0), plantKind: new Uint8Array(0) },
      ground: Float32Array.from([...of(0, 1, 2), ...of(0, 2, 3)]),
      soil: Uint8Array.from([2, 2]),
      clear: new Uint8Array(6).fill(255),
    };
    const pixels = pixelsOf(part, { x0: 0, y0: 16, side: 64, sharp: 4 });
    expect(
      new Set(Array.from({ length: 256 * 256 }, (_, p) => colourAt(pixels, p % 256, p >> 8))),
    ).toEqual(new Set([INKS.grass]));
    // And deep in the jungle every pixel has something in it, up to the last one of a square.
    const inland = pixelsOf(fresh().flat({ level: 3, i: 0, j: 0 }), {
      ...{ x0: 0, y0: 0, side: 1024, sharp: 0.25 },
    });
    expect(inland.filter((_, n) => n % 4 === 3).every((clear) => clear === 255)).toBe(true);
  });

  test("makes one square in a picture at most, those of the city first, and is whole in the end", () => {
    const known = fresh();
    const squares = new Squares(city, [known]);
    let pictures = 0;
    for (let more = true; more; pictures++) {
      const before = sheets.length;
      more = paints(squares, known, [600, 500], 1);
      expect(sheets.length - before).toBeLessThanOrEqual(1);
      expect(pictures).toBeLessThan(100);
    }
    const all = sheets.length;
    expect(paints(squares, known, [600, 500], 1)).toBe(false);
    expect(sheets.length).toBe(all);
  });

  test("leaves the map of the city as it is, and asks nothing, while no land is on the screen", () => {
    const known = fresh();
    const help = vi.fn(() => null);
    const both = [new Squares(city), new Squares(city, [known], help)].map((squares) => {
      sheets = [];
      for (let n = 0; n < 40; n++) {
        laid = [];
        if (!squares.paint(map, [512, 512], -600, -600, 0.4)) break;
      }
      return { made: sheets.map((s) => s.fills), laid: laid.map(({ at }) => at) };
    });
    expect(both[1]).toEqual(both[0]);
    expect([known.isPlanned, help.mock.calls.length]).toEqual([false, 0]);
  });

  test("is done at some moment on a big screen too: that takes more squares than it keeps otherwise", () => {
    const squares = new Squares(city);
    const big = () => {
      laid = [];
      return squares.paint(map, [2600, 2600], -1300, -1300, 1);
    };
    let pictures = 0;
    while (big()) expect(++pictures).toBeLessThan(200);
    expect(laid.length).toBeGreaterThan(64);
    const all = sheets.length;
    expect([big(), sheets.length]).toEqual([false, all]);
  });

  test("waits for a worker that makes its plan: asked once, and the worker may go after it", () => {
    const known = fresh();
    const asked: { job: LandJob; hears: (m: LandMade) => void; fails: (why: string) => void }[] =
      [];
    const rests = vi.fn();
    const help: LandHelp = {
      ask: (job, hears, fails) => {
        asked.push({ job, hears, fails });
        return () => {};
      },
      rests,
    };
    const squares = new Squares(city, [known], () => help);
    for (let n = 0; n < 40; n++) expect(paints(squares, known, [600, 500], 1)).toBe(true);
    expect([asked.length, asked[0]?.job.of, known.isPlanned]).toEqual([1, "plan", false]);
    asked[0]?.hears({ plan: jungleMaker.plan(known.land) });
    expect([known.isPlanned, rests.mock.calls.length]).toEqual([true, 1]);
    for (let n = 0; n < 60 && paints(squares, known, [600, 500], 1); n++);
    expect(paints(squares, known, [600, 500], 1)).toBe(false);
    // Another one, and the worker cannot do it: then the page does.
    const second = fresh();
    const others = new Squares(city, [second], () => help);
    paints(others, second, [600, 500], 1);
    asked[1]?.fails("no memory");
    expect(second.isPlanned).toBe(true);
  });

  test("the map goes as far as the land, and a small land is on it too", () => {
    const [known, test] = [fresh(), new KnownLand(TEST_LAND, testMaker)];
    const alone = new BigMap(city, new Squares(city)).bounds;
    const { bounds } = new BigMap(city, new Squares(city, [known]));
    const { middle, reach } = known.land;
    expect(bounds.x1).toBeGreaterThan(middle.x + reach);
    expect(bounds.y0).toBeLessThan(-reach);
    expect(alone.x1).toBeLessThan(middle.x - reach);
    const squares = new Squares(city, [test]);
    for (let n = 0; n < 60 && paints(squares, test, [0, 0], 0.5); n++);
    const colours = laid.flatMap(({ sheet }) =>
      sheet.pixels ? [colourAt(sheet.pixels, 9, 9)] : [],
    );
    expect(colours).toContain(INKS.grass);
  });
});
