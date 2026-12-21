/**
 * The cull walks the diamond of tiles that projects on the screen, not its bounding square: it
 * visits the same tiles the frame used to keep from the square, and nothing else.
 */
import { describe, expect, it } from "vitest";
import { cullOf, newCull, REACH_DOWN, REACH_SIDE, REACH_UP, rowSpan, type Span } from "./cull";
import { toScreen, toTile, type View } from "./geometry";

const views: View[] = [
  // The owner's measurement: zoom 0.24 on a 1680 x 973 screen, over the middle of a 128 map.
  { x: 64, y: 64, zoom: 0.24, w: 1680, h: 973 },
  { x: 10.5, y: 100.25, zoom: 1, w: 390, h: 700 },
  { x: 64, y: 64, zoom: 2, w: 800, h: 600 },
  { x: -20, y: 150, zoom: 0.7, w: 1280, h: 720 },
];

/** The frame's old way: every tile of the diamond's bounding box, kept when its corner is on screen. */
function oldWay(view: View): { kept: Set<string>; box: number } {
  const z = view.zoom;
  const corners = [
    toTile(view, -REACH_SIDE * z, -REACH_DOWN * z),
    toTile(view, view.w + REACH_SIDE * z, -REACH_DOWN * z),
    toTile(view, -REACH_SIDE * z, view.h + REACH_UP * z),
    toTile(view, view.w + REACH_SIDE * z, view.h + REACH_UP * z),
  ];
  const x0 = Math.floor(Math.min(...corners.map((p) => p.x)));
  const x1 = Math.ceil(Math.max(...corners.map((p) => p.x)));
  const y0 = Math.floor(Math.min(...corners.map((p) => p.y)));
  const y1 = Math.ceil(Math.max(...corners.map((p) => p.y)));
  const kept = new Set<string>();
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const o = toScreen(view, x, y);
      if (o.x < -REACH_SIDE * z || o.x > view.w + REACH_SIDE * z) continue;
      if (o.y < -REACH_DOWN * z || o.y > view.h + REACH_UP * z) continue;
      kept.add(`${x},${y}`);
    }
  }
  return { kept, box: (x1 - x0 + 1) * (y1 - y0 + 1) };
}

function walked(view: View): string[] {
  const cull = cullOf(view, newCull());
  const span: Span = { x0: 0, x1: 0 };
  const out: string[] = [];
  for (let y = cull.y0; y <= cull.y1; y++) {
    if (!rowSpan(view, cull, y, span)) continue;
    for (let x = span.x0; x <= span.x1; x++) out.push(`${x},${y}`);
  }
  return out;
}

describe("the tile cull", () => {
  it("visits the tiles the old frame kept from the bounding box, and no others", () => {
    for (const view of views) {
      const { kept } = oldWay(view);
      const mine = new Set(walked(view));
      const missing = [...kept].filter((t) => !mine.has(t));
      const extra = [...mine].filter((t) => !kept.has(t));
      expect({ view, missing, extra }).toEqual({ view, missing: [], extra: [] });
    }
  });

  it("visits each tile once", () => {
    for (const view of views) {
      const all = walked(view);
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it("zoomed out, visits about half the tiles the bounding box held", () => {
    const view = views[0] as View;
    const { box, kept } = oldWay(view);
    const visited = walked(view).length;
    expect(visited).toBe(kept.size);
    // The measured frame walked 90,902 tiles to draw 44,362: a square for a diamond.
    expect(visited / box).toBeLessThan(0.6);
    expect(visited).toBeGreaterThan(30_000);
  });
});
