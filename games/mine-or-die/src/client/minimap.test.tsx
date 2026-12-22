// @vitest-environment jsdom
/**
 * The minimap and the full-screen overview (spec 2C, "Minimap", d124, d145): the grid's pixels, where
 * a tile lands on the map, pan and zoom, and the pieces: a quiet box before the grid, the cells and
 * dots after, a tap opens the overview, its close button returns.
 */
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AreaCache, createAreaCache } from "../area/guest";
import { cellTiles } from "../overview/geometry";
import { toTile, type View } from "./geometry";
import { Minimap, Overview } from "./Minimap";
import {
  buildingCells,
  CLASS_RGB,
  cellsAcross,
  clampView,
  DOT_RGB,
  emptyLive,
  fitSize,
  type MinimapLive,
  mapPoint,
  paintOverview,
  panBy,
  SCALE_MAX,
  startView,
  viewCorners,
  zoomAt,
} from "./mapview";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("the grid as pixels", () => {
  it("one pixel a cell: terrain classes, and a building dot over any terrain", () => {
    // ground, trees, rock, ore, water, then ground, trees and ore with a dot (8, 9, B), ground.
    const px = paintOverview("01234" + "89B0", 3);
    const rgb = (i: number) => [px[i * 4], px[i * 4 + 1], px[i * 4 + 2], px[i * 4 + 3]];
    expect(rgb(0)).toEqual([...(CLASS_RGB[0] ?? []), 255]);
    expect(rgb(1)).toEqual([...(CLASS_RGB[1] ?? []), 255]);
    expect(rgb(2)).toEqual([...(CLASS_RGB[2] ?? []), 255]);
    expect(rgb(3)).toEqual([...(CLASS_RGB[3] ?? []), 255]);
    expect(rgb(4)).toEqual([...(CLASS_RGB[4] ?? []), 255]);
    expect(rgb(5)).toEqual([...DOT_RGB, 255]); // 8: ground + a building
    expect(rgb(6)).toEqual([...DOT_RGB, 255]); // 9: trees + a building
    expect(rgb(7)).toEqual([...DOT_RGB, 255]); // B: ore + a building
    expect(rgb(8)).toEqual([...(CLASS_RGB[0] ?? []), 255]);
  });

  it("counts the cells that hold a building", () => {
    expect(buildingCells("00890B3V")).toBe(4);
    expect(buildingCells("")).toBe(0);
  });

  it("a character outside the alphabet reads as ground", () => {
    expect(Array.from(paintOverview("z", 1).slice(0, 3))).toEqual([...(CLASS_RGB[0] ?? [])]);
  });
});

describe("where a tile is on the map", () => {
  it("is the position in cells times the px of a cell", () => {
    // 128 tiles: 4-tile cells, 32 a side; drawn 96 px wide, so 3 px a cell.
    expect(cellTiles(128)).toBe(4);
    expect(cellsAcross(128)).toBe(32);
    expect(mapPoint(64, 32, 128, 96, 32)).toEqual({ x: 48, y: 24 });
    // A 65,536 map has 512-tile cells and 128 of them: tile 32,768 is the middle.
    expect(cellTiles(65_536)).toBe(512);
    expect(mapPoint(32_768, 32_768, 65_536, 96, 128)).toEqual({ x: 48, y: 48 });
  });

  it("the view's corners average to the camera", () => {
    const v: View = { x: 60, y: 40, zoom: 1.5, w: 844, h: 326 };
    const c = viewCorners(v);
    expect(c).toHaveLength(4);
    const mx = c.reduce((a, p) => a + p.x, 0) / 4;
    const my = c.reduce((a, p) => a + p.y, 0) / 4;
    const mid = toTile(v, v.w / 2, v.h / 2);
    expect(mx).toBeCloseTo(mid.x, 6);
    expect(my).toBeCloseTo(mid.y, 6);
  });
});

describe("pan and zoom of the overview", () => {
  const W = 800;
  const H = 300;

  it("starts with the whole map, centred", () => {
    const v = startView(W, H);
    expect(v.scale).toBe(1);
    expect(fitSize(W, H)).toBe(300);
    expect(v.ox).toBe(250);
    expect(v.oy).toBe(0);
  });

  it("zooms around a point and keeps the map point under it", () => {
    const v0 = startView(W, H);
    const px = 400;
    const py = 150;
    const before = { x: (px - v0.ox) / (300 * v0.scale), y: (py - v0.oy) / (300 * v0.scale) };
    const v1 = zoomAt(v0, 4, px, py, W, H);
    expect(v1.scale).toBe(4);
    const after = { x: (px - v1.ox) / (300 * v1.scale), y: (py - v1.oy) / (300 * v1.scale) };
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });

  it("zoom stays between 1 and the maximum, and a zoomed map cannot be dragged off", () => {
    expect(zoomAt(startView(W, H), 0.1, 10, 10, W, H).scale).toBe(1);
    const far = zoomAt(startView(W, H), 1e6, 400, 150, W, H);
    expect(far.scale).toBe(SCALE_MAX);
    const dragged = panBy(far, 1e6, 1e6, W, H);
    expect(dragged.ox).toBe(0);
    expect(dragged.oy).toBe(0);
    const other = panBy(far, -1e9, -1e9, W, H);
    expect(other.ox).toBe(W - 300 * SCALE_MAX);
    expect(other.oy).toBe(H - 300 * SCALE_MAX);
    expect(clampView(far, W, H)).toEqual(far);
  });
});

// -- the pieces --------------------------------------------------------------------------------

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  // jsdom has no canvas: the pieces then skip the drawing and still say what they would draw.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

function cacheWithGrid(width: number, grid: string): AreaCache {
  const cache = createAreaCache();
  cache.overview.grid = grid;
  cache.overview.width = width;
  cache.overview.ver = 3;
  return cache;
}

const liveWith = (): { current: MinimapLive } => ({
  current: {
    ...emptyLive(),
    side: 128,
    players: [
      { x: 10, y: 10, colour: "#f28c28", me: true },
      { x: 90, y: 20, colour: "#4f9dff", me: false },
      { x: 40, y: 100, colour: "#ff7ab8", me: false },
    ],
    view: [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 20 },
      { x: 0, y: 20 },
    ],
  },
});

/** The board's wiring: the minimap opens the overview, whose close button returns. */
function Harness({ cache, live }: { cache: AreaCache; live: { current: MinimapLive } }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Minimap cache={cache} live={live} onOpen={() => setOpen(true)} />
      {open && <Overview cache={cache} live={live} onClose={() => setOpen(false)} />}
    </>
  );
}

const click = (el: Element | null) => {
  expect(el).not.toBeNull();
  act(() => {
    el?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

describe("the minimap", () => {
  it("is a quiet box with nothing to tap before the grid arrives", () => {
    act(() =>
      root.render(<Minimap cache={createAreaCache()} live={liveWith()} onOpen={vi.fn()} />),
    );
    const box = host.querySelector(".mod-minimap");
    expect(box?.getAttribute("data-state")).toBe("waiting");
    expect(host.querySelector("button")).toBeNull();
    expect(host.querySelector("canvas")).toBeNull();
  });

  it("shows the cells of the grid and a dot for every player", () => {
    const grid = "0".repeat(32 * 32);
    act(() =>
      root.render(<Minimap cache={cacheWithGrid(32, grid)} live={liveWith()} onOpen={vi.fn()} />),
    );
    const button = host.querySelector<HTMLButtonElement>("button.mod-minimap");
    expect(button?.getAttribute("data-state")).toBe("ready");
    expect(button?.getAttribute("data-cells")).toBe(String(32 * 32));
    expect(button?.getAttribute("data-ver")).toBe("3");
    expect(host.querySelector("canvas")?.getAttribute("data-dots")).toBe("3");
  });

  it("a tap opens the overview and its close button returns to the board", () => {
    const cache = cacheWithGrid(32, "0".repeat(32 * 32));
    act(() => root.render(<Harness cache={cache} live={liveWith()} />));
    expect(host.querySelector(".mod-overview")).toBeNull();

    click(host.querySelector("button.mod-minimap"));
    const overview = host.querySelector(".mod-overview");
    expect(overview).not.toBeNull();
    // The whole map's canvas draws the same players, and nothing asks for a chunk.
    expect(overview?.querySelector("canvas")?.getAttribute("data-dots")).toBe("3");
    expect(overview?.textContent).toContain("One cell is 4 x 4 tiles.");

    click(overview?.querySelector('button[aria-label="Close the map"]') ?? null);
    expect(host.querySelector(".mod-overview")).toBeNull();
    expect(host.querySelector("button.mod-minimap")).not.toBeNull();
  });

  it("the overview says a dot can be many buildings once cells are coarse", () => {
    const cache = cacheWithGrid(128, "0".repeat(128 * 128));
    const live = liveWith();
    live.current.side = 4096;
    act(() => root.render(<Overview cache={cache} live={live} onClose={vi.fn()} />));
    expect(host.textContent).toContain("One cell is 32 x 32 tiles. A dot can be many buildings.");
  });

  it("the zoom buttons are there, and Escape asks to close", () => {
    const onClose = vi.fn();
    const cache = cacheWithGrid(32, "0".repeat(32 * 32));
    act(() => root.render(<Overview cache={cache} live={liveWith()} onClose={onClose} />));
    expect(host.querySelector('button[aria-label="Zoom in"]')).not.toBeNull();
    expect(host.querySelector('button[aria-label="Zoom out"]')).not.toBeNull();
    act(() => {
      host
        .querySelector("dialog")
        ?.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
