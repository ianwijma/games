/** Interest (2C, d80, d153): the radius, the view kept, the chunks sent, the widest zoom. */
import { describe, expect, it } from "vitest";
import { HALF_H, HALF_W, ZOOM_MAX, ZOOM_MIN } from "../client/geometry";
import { viewFields, viewSpan, widestZoom } from "../client/viewspan";
import { parseControls } from "../parse";
import { WORLD } from "../tuning";
import { centreChunk, chunksPerSide, interestChunks, radiusOf, viewOf } from "./interest";

const view = (n: number) => ({ vw: n, vh: n });

describe("radius (d153)", () => {
  it("32 gives 2, 33 gives 3, 64 gives 3, 96 gives 4, 97 and 256 give 4 (the cap)", () => {
    expect(radiusOf(view(32))).toBe(2);
    expect(radiusOf(view(33))).toBe(3);
    expect(radiusOf(view(64))).toBe(3);
    expect(radiusOf(view(65))).toBe(4);
    expect(radiusOf(view(96))).toBe(4);
    expect(radiusOf(view(97))).toBe(4);
    expect(radiusOf(view(256))).toBe(4);
  });

  it("never gives less than 2; no view at all gives 2; the larger of vw and vh counts", () => {
    expect(radiusOf(view(1))).toBe(2);
    expect(radiusOf(null)).toBe(2);
    expect(radiusOf({ vw: 10, vh: 90 })).toBe(4);
    expect(radiusOf({ vw: 90, vh: 10 })).toBe(4);
  });
});

describe("the margin ring (belts hand over from it)", () => {
  it("nothing in the outer ring of chunks is on screen at the widest zoom, whatever the canvas", () => {
    // A run on screen hands over from a run in a chunk the seat holds: the interest square has a ring
    // beyond what the widest zoom (ZOOM_MIN 0.7, raised on a big screen so it never shows more than 96
    // tiles) can show, so only the ring nobody sees can miss a hand-over (`beltsend.ts`).
    const chunk = WORLD.chunk;
    for (let w = 200; w <= 4000; w += 37) {
      for (let h = 200; h <= 2400; h += 53) {
        const { vw, vh } = viewFields(w, h);
        const r = radiusOf({ vw, vh });
        const reach = Math.max(vw, vh) / 2;
        // From any spot of the centre chunk the nearest tile of a chunk r away is more than
        // (r - 1) chunks off, and the screen reaches no further than that.
        expect(reach, `canvas ${w} x ${h}`).toBeLessThanOrEqual((r - 1) * chunk);
      }
    }
    expect(viewFields(4000, 2400).vw).toBeLessThanOrEqual(96);
    expect(radiusOf({ vw: 96, vh: 96 })).toBe(4);
  });
});

describe("the view a seat keeps", () => {
  it("takes the view of a sample that has both, keeps the old one otherwise", () => {
    const first = viewOf({ x: 0, y: 0, vw: 40, vh: 50 }, null);
    expect(first).toEqual({ vw: 40, vh: 50 });
    expect(viewOf({ x: 1, y: 0 }, first)).toEqual({ vw: 40, vh: 50 });
    expect(viewOf({ x: 1, y: 0, vw: 10 }, first)).toEqual({ vw: 40, vh: 50 });
    expect(viewOf(null, first)).toEqual({ vw: 40, vh: 50 });
    expect(viewOf({ x: 0, y: 0 }, null)).toBeNull();
  });

  it("vw and vh out of range are clamped, anything that is not a number is missing", () => {
    expect(parseControls({ x: 0, y: 0, vw: 0, vh: -5 })).toEqual({ x: 0, y: 0, vw: 1, vh: 1 });
    expect(parseControls({ x: 0, y: 0, vw: 9999, vh: 256.2 })).toEqual({
      x: 0,
      y: 0,
      vw: 256,
      vh: 256,
    });
    expect(parseControls({ x: 0, y: 0, vw: 31.2, vh: 40 })).toEqual({ x: 0, y: 0, vw: 32, vh: 40 });
    expect(parseControls({ x: 0, y: 0, vw: "big", vh: Number.NaN })).toEqual({ x: 0, y: 0 });
    expect(parseControls({ x: 0, y: 0, vw: Infinity })).toEqual({ x: 0, y: 0 });
  });
});

describe("the chunks of a seat", () => {
  const SIDE = 256; // 16 chunks a side

  it("is a square of (2 r + 1) chunks around the character's chunk, nearest first", () => {
    const list = interestChunks(8 * 16 + 5, 8 * 16 + 9, SIDE, 2);
    expect(list).toHaveLength(25);
    expect(list[0]).toEqual({ cx: 8, cy: 8, key: "8,8" });
    // The chunk the character stands in is at distance 0; nothing is listed twice.
    expect(new Set(list.map((c) => c.key)).size).toBe(25);
    // Nearest first: the distance from the character never goes down along the list.
    const dist = (c: { cx: number; cy: number }) => {
      const x = 8 * 16 + 5;
      const y = 8 * 16 + 9;
      return Math.hypot(
        Math.max(c.cx * 16 - x, 0, x - (c.cx + 1) * 16),
        Math.max(c.cy * 16 - y, 0, y - (c.cy + 1) * 16),
      );
    };
    for (let i = 1; i < list.length; i++) {
      expect(dist(list[i] as never)).toBeGreaterThanOrEqual(dist(list[i - 1] as never));
    }
  });

  it("clamps at the map's edges: no chunk outside the map is ever listed", () => {
    const corner = interestChunks(0.5, 0.5, SIDE, 4);
    expect(corner).toHaveLength(25); // 5 x 5 of the 9 x 9 square is on the map
    for (const c of corner) expect(c.cx >= 0 && c.cy >= 0).toBe(true);
    const far = interestChunks(SIDE - 0.5, SIDE - 0.5, SIDE, 4);
    expect(far).toHaveLength(25);
    for (const c of far) expect(c.cx <= 15 && c.cy <= 15).toBe(true);
    // A position that is not on the map still names a chunk of it.
    expect(centreChunk(-40, 1e9, SIDE)).toEqual({ cx: 0, cy: 15 });
    expect(centreChunk(Number.NaN, 5, SIDE)).toEqual({ cx: 0, cy: 0 });
  });

  it("at 65,536 tiles a view at a corner asks for no chunk outside 0..4,095", () => {
    const side = 65_536;
    expect(chunksPerSide(side)).toBe(4096);
    for (const [x, y] of [
      [0, 0],
      [65_535.9, 65_535.9],
      [0, 65_535.9],
      [65_535.9, 0],
    ] as [number, number][]) {
      for (const c of interestChunks(x, y, side, 4)) {
        expect(c.cx).toBeGreaterThanOrEqual(0);
        expect(c.cy).toBeGreaterThanOrEqual(0);
        expect(c.cx).toBeLessThanOrEqual(4095);
        expect(c.cy).toBeLessThanOrEqual(4095);
      }
    }
  });

  it("covers the widest view plus 16 tiles on each side, for any spot in the centre chunk", () => {
    const side = 4096;
    for (let widest = 1; widest <= 96; widest++) {
      const r = radiusOf(view(widest));
      for (const off of [0, 0.25, 7.5, 15.99]) {
        const x = 100 * 16 + off;
        const y = 100 * 16 + (15.99 - off);
        const list = interestChunks(x, y, side, r);
        const minCx = Math.min(...list.map((c) => c.cx));
        const maxCx = Math.max(...list.map((c) => c.cx));
        const minCy = Math.min(...list.map((c) => c.cy));
        const maxCy = Math.max(...list.map((c) => c.cy));
        // The tiles covered: whole chunks from minC to maxC + 1.
        const need = widest / 2 + 16;
        expect(x - minCx * 16, `w ${widest} off ${off}`).toBeGreaterThanOrEqual(need);
        expect((maxCx + 1) * 16 - x).toBeGreaterThanOrEqual(need);
        expect(y - minCy * 16).toBeGreaterThanOrEqual(need);
        expect((maxCy + 1) * 16 - y).toBeGreaterThanOrEqual(need);
      }
    }
  });
});

describe("the widest zoom of a canvas (d153, d259)", () => {
  it("is ZOOM_MIN on a phone and a laptop", () => {
    expect(widestZoom(390, 844)).toBe(ZOOM_MIN);
    expect(widestZoom(1440, 900)).toBe(ZOOM_MIN);
    expect(widestZoom(0, 0)).toBe(ZOOM_MIN);
  });

  it("is raised on a screen that shows more than 96 tiles, so it never shows more than it sent", () => {
    const w = 3840;
    const h = 2160;
    expect(viewSpan(w, h, ZOOM_MIN)).toBeGreaterThan(96);
    const z = widestZoom(w, h);
    expect(z).toBeGreaterThan(ZOOM_MIN);
    expect(z).toBeLessThanOrEqual(ZOOM_MAX);
    expect(viewSpan(w, h, z)).toBeLessThanOrEqual(96 + 1e-9);
    const fields = viewFields(w, h);
    expect(fields.vw).toBeLessThanOrEqual(96);
    expect(radiusOf(fields)).toBe(4);
  });

  it("sends the bounding box of the canvas, rounded up, from the widest zoom only", () => {
    const { vw, vh } = viewFields(390, 844);
    expect(vw).toBe(Math.ceil(390 / (2 * HALF_W * ZOOM_MIN) + 844 / (2 * HALF_H * ZOOM_MIN)));
    expect(vh).toBe(vw);
    // A turn of the device changes it; the current zoom does not enter at all.
    expect(viewFields(844, 390).vw).toBe(
      Math.ceil(844 / (2 * HALF_W * ZOOM_MIN) + 390 / (2 * HALF_H * ZOOM_MIN)),
    );
  });
});
