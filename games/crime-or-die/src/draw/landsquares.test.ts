/** A land beside the city on the map of the phone: see `landsquares.ts`. What both maps look like otherwise: `maps.test.ts`. */
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { jungleBy, jungleMaker } from "../map/jungle/jungle";
import type { Soil } from "../map/land";
import { KnownLand } from "../map/lands";
import { hash } from "../map/num";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { TEST_LAND, testMaker } from "../tools/testland";
import { BigMap } from "./bigmap";
import type { LandHelp, LandJob, LandMade } from "./landhelp";
import { Squares } from "./squares";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

/** A canvas that knows the colour of every spot of it, in the metres in which it was drawn. */
class Sheet {
  width = 0;
  height = 0;
  readonly fills: { colour: string; all: number[][] }[] = [];
  private from: [number, number] = [0, 0];
  private all: number[][] = [];
  fillStyle = "";
  getContext = () => this;
  setTransform() {}
  translate(x: number, y: number) {
    this.from = [x, y];
  }
  beginPath() {
    this.all = [];
  }
  moveTo(x: number, y: number) {
    this.all.push([x + this.from[0], y + this.from[1]]);
  }
  lineTo(x: number, y: number) {
    this.all.at(-1)?.push(x + this.from[0], y + this.from[1]);
  }
  closePath() {}
  stroke() {}
  setLineDash() {}
  fill() {
    this.fills.push({ colour: this.fillStyle, all: this.all });
  }
  fillRect(x: number, y: number, wide: number, high: number) {
    this.fills.push({ colour: this.fillStyle, all: [[x, y, x + wide, y, x + wide, y + high]] });
  }
  at(x: number, y: number): string | null {
    for (const { colour, all } of [...this.fills].reverse()) {
      // How often it goes round the spot, as the browser counts. So two shapes the other way round would be a hole.
      let turns = 0;
      for (const t of all) {
        const p = (n: number) => t[n] as number;
        const side = (a: number, b: number) =>
          (p(b) - p(a)) * (y - p(a + 1)) - (p(b + 1) - p(a + 1)) * (x - p(a));
        const [s, q, r] = [side(0, 2), side(2, 4), side(4, 0)];
        if (s > 0 && q > 0 && r > 0) turns++;
        if (s < 0 && q < 0 && r < 0) turns--;
      }
      if (turns !== 0) return colour;
    }
    return null;
  }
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
const COLOURS: Record<Soil, string> = {
  ...{ shallow: "#25457a", sand: "#c9b88a", grass: "#3d6a48", rock: "#5d5a68" },
  ...{ jungle: "#25553a", dense: "#1b4330", river: "#2a4c86", mud: "#6b573f", flooded: "#27504e" },
};

describe("the jungle on the map", () => {
  test("is what lies there: of 1500 spots hardly any has another colour, from close by and from far away", () => {
    const known = fresh();
    const { middle, reach } = known.land;
    const seen = new Set<string>();
    for (const [level, most] of [
      [0, 25],
      [2, 40],
      [4, 130],
    ] as const) {
      let other = 0;
      for (let n = 0; n < 50; n++) {
        const side = 128 * 2 ** level;
        const at = (k: number) =>
          Math.floor((((hash(3, n, k, level) % 1600) / 1600 - 0.5) * reach * 1.8) / side);
        const [i, j] = [at(0), at(1)];
        const squares = new Squares({ islands: [], bridges: [], widths: [] } as unknown as City, [
          known,
        ]);
        sheets = [];
        // A picture as big as this square: the one of the city, and one of the land in each after it.
        const spot = [(i + 0.5) * side, (j + 0.5) * side] as const;
        for (let p = 0; p < 30 && paints(squares, known, spot, 256 / side); p++);
        const own = laid.filter(({ sheet }) => sheet.fills[0]?.colour !== "#16264a");
        for (let s = 0; s < 10; s++) {
          const [x, y] = [0, 1].map(
            (k) => spot[k as 0 | 1] + ((hash(4, n * 10 + s, k, level) % 1000) / 1000 - 0.5) * side,
          ) as [number, number];
          const soil = known.soil(middle.x + x, middle.y + y);
          const colours = own.map(({ sheet }) => sheet.at(x, y)).filter((c) => c !== null);
          const want = soil && COLOURS[soil];
          if (soil) seen.add(soil);
          // Mud and narrow rivers are left out from far away, and deep water has no edge.
          if (want !== (colours.at(-1) ?? null)) other++;
        }
      }
      expect(other, `level ${level}`).toBeLessThan(most);
    }
    expect([...seen]).toEqual(expect.arrayContaining(["jungle", "dense", "sand", "shallow"]));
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
    expect(laid.map(({ sheet }) => sheet.at(13, 7))).toContain(COLOURS.grass);
  });
});
