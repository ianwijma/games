"use client";
/**
 * The minimap and the full-screen overview (spec 2C, "Minimap", d124, d145). Both draw the overview
 * grid the owner sent (the area cache's `overviewGrid`), one pixel a cell, scaled up without
 * smoothing, then the players' dots and the view's rectangle on top. Neither fetches a chunk and
 * neither widens the interest: only the cache's overview is read.
 *
 * The board writes the players and the view into a ref every frame (`MinimapLive`); these pieces
 * redraw from it ten times a second, so the board does not re-render for a moving dot.
 */
import {
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { type AreaCache, overviewGrid } from "../area/guest";
import { cellTiles } from "../overview/geometry";
import { useSheetGuard } from "./guard";
import {
  clampView,
  fitSize,
  type MapView,
  type MinimapLive,
  mapPoint,
  paintOverview,
  panBy,
  zoomAt,
} from "./mapview";

/** The minimap's side in CSS px; a tap target well over 44 px. */
export const MINIMAP_PX = 96;

/** Redraw every this many ms: a dot moves at walking speed, so 10 a second is smooth enough. */
const REDRAW_MS = 100;

const BACKDROP = "#17181c";
const VIEW_LINE = "rgb(242 239 230 / 0.9)";
const DOT_EDGE = "#101114";
const ME_RING = "#f2efe6";

/** The grid as a canvas of one pixel a cell, remade only when the grid changes; null before it. */
function useGridImage(grid: string | null, width: number): HTMLCanvasElement | null {
  return useMemo(() => {
    if (grid === null || width < 1 || typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = width;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.putImageData(new ImageData(paintOverview(grid, width), width, width), 0, 0);
    return canvas;
  }, [grid, width]);
}

const dpr = (): number =>
  typeof window === "undefined" ? 1 : Math.min(2, Math.max(1, window.devicePixelRatio || 1));

/**
 * Draws the map at `mv`, the viewport rectangle and the dots into `canvas`, whose box is
 * `boxW` x `boxH` CSS px. Sets `data-dots` first, so a page without a canvas context still says
 * what it would draw.
 */
function drawMap(
  canvas: HTMLCanvasElement,
  image: HTMLCanvasElement | null,
  width: number,
  live: MinimapLive,
  mv: MapView,
  boxW: number,
  boxH: number,
  big: boolean,
): void {
  canvas.dataset.dots = String(live.players.length);
  const ratio = dpr();
  const pw = Math.round(boxW * ratio);
  const ph = Math.round(boxH * ratio);
  if (pw < 1 || ph < 1) return;
  if (canvas.width !== pw) canvas.width = pw;
  if (canvas.height !== ph) canvas.height = ph;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.fillStyle = BACKDROP;
  ctx.fillRect(0, 0, boxW, boxH);
  if (!image) return;
  const px = fitSize(boxW, boxH) * mv.scale;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, mv.ox, mv.oy, px, px);

  const at = (x: number, y: number) => {
    const p = mapPoint(x, y, live.side, px, width);
    return { x: mv.ox + p.x, y: mv.oy + p.y };
  };

  // The view: the ground the world view shows, a diamond on the map.
  if (live.view.length > 0) {
    ctx.beginPath();
    live.view.forEach((c, i) => {
      const p = at(c.x, c.y);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.lineWidth = big ? 2 : 1.5;
    ctx.strokeStyle = VIEW_LINE;
    ctx.stroke();
  }

  // The dots, yours last and ringed, so it never hides under another.
  const dot = (colour: string, x: number, y: number, r: number, ring: boolean) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.lineWidth = ring ? 2 : 1.5;
    ctx.strokeStyle = ring ? ME_RING : DOT_EDGE;
    ctx.stroke();
  };
  for (const pl of live.players) {
    if (pl.me) continue;
    const p = at(pl.x, pl.y);
    dot(pl.colour, p.x, p.y, big ? 5 : 3, false);
  }
  for (const pl of live.players) {
    if (!pl.me) continue;
    const p = at(pl.x, pl.y);
    dot(pl.colour, p.x, p.y, big ? 7 : 4.5, true);
  }
}

/** The small map under the HUD. A tap opens the overview. */
export function Minimap({
  cache,
  live,
  onOpen,
}: {
  cache: AreaCache;
  live: RefObject<MinimapLive>;
  onOpen(): void;
}) {
  const { grid, width, ver } = overviewGrid(cache);
  const image = useGridImage(grid, width);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ready = grid !== null && width > 0;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || (typeof document !== "undefined" && document.hidden)) return;
    drawMap(
      canvas,
      image,
      width,
      live.current,
      { scale: 1, ox: 0, oy: 0 },
      MINIMAP_PX,
      MINIMAP_PX,
      false,
    );
  }, [image, width, live]);

  useEffect(() => {
    if (!ready) return;
    draw();
    const timer = setInterval(draw, REDRAW_MS);
    return () => clearInterval(timer);
  }, [ready, draw]);

  if (!ready) {
    // Before the grid arrives: a quiet box in the minimap's place, nothing to tap.
    return (
      <div className="mod-minimap" data-state="waiting" role="img" aria-label="Map not here yet">
        <span>Map</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      className="mod-minimap"
      data-control
      data-state="ready"
      data-ver={ver ?? undefined}
      data-cells={width * width}
      aria-label="Open the map"
      onClick={onOpen}
    >
      <canvas ref={canvasRef} width={MINIMAP_PX} height={MINIMAP_PX} />
    </button>
  );
}

const ZOOM_STEP = 1.6;

const XIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
    <path
      d="M6 6l12 12M18 6L6 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);

const ZoomIcon = ({ plus }: { plus: boolean }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
    <path
      d={plus ? "M12 5v14M5 12h14" : "M5 12h14"}
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * The whole map, full screen: drag to pan, pinch, wheel or the two buttons to zoom. It reads the
 * overview cells only. A native dialog gives the focus trap and the inert world behind it.
 */
export function Overview({
  cache,
  live,
  onClose,
}: {
  cache: AreaCache;
  live: RefObject<MinimapLive>;
  onClose(): void;
}) {
  const { grid, width } = overviewGrid(cache);
  const image = useGridImage(grid, width);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const view = useRef<MapView>({ scale: 1, ox: 0, oy: 0 });
  const touches = useRef(new Map<number, { x: number; y: number }>());
  useSheetGuard(dialogRef);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el || el.open) return;
    // jsdom and very old browsers have no showModal: the dialog is then just shown.
    if (typeof el.showModal === "function") el.showModal();
    else el.setAttribute("open", "");
  }, []);

  const box = useCallback((): { w: number; h: number } => {
    const canvas = canvasRef.current;
    return { w: canvas?.clientWidth ?? 0, h: canvas?.clientHeight ?? 0 };
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { w, h } = box();
    if (w > 0 && h > 0) view.current = clampView(view.current, w, h);
    drawMap(canvas, image, width, live.current, view.current, w, h, true);
  }, [box, image, width, live]);

  useEffect(() => {
    draw();
    const timer = setInterval(draw, REDRAW_MS);
    const canvas = canvasRef.current;
    const observer =
      typeof ResizeObserver === "undefined" || !canvas ? null : new ResizeObserver(draw);
    if (canvas) observer?.observe(canvas);
    return () => {
      clearInterval(timer);
      observer?.disconnect();
    };
  }, [draw]);

  const zoomBy = (factor: number, x?: number, y?: number): void => {
    const { w, h } = box();
    view.current = zoomAt(view.current, factor, x ?? w / 2, y ?? h / 2, w, h);
    draw();
  };

  const local = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
    const r = canvasRef.current?.getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    touches.current.set(e.pointerId, local(e));
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    const held = touches.current;
    const before = held.get(e.pointerId);
    if (!before) return;
    const now = local(e);
    const { w, h } = box();
    if (held.size === 1) {
      view.current = panBy(view.current, now.x - before.x, now.y - before.y, w, h);
    } else if (held.size === 2) {
      // Two fingers: the gap between them is the zoom, their middle is the pan.
      const other = [...held.entries()].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const gap0 = Math.hypot(before.x - other.x, before.y - other.y);
        const gap1 = Math.hypot(now.x - other.x, now.y - other.y);
        const mid0 = { x: (before.x + other.x) / 2, y: (before.y + other.y) / 2 };
        const mid1 = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
        if (gap0 > 0 && gap1 > 0)
          view.current = zoomAt(view.current, gap1 / gap0, mid0.x, mid0.y, w, h);
        view.current = panBy(view.current, mid1.x - mid0.x, mid1.y - mid0.y, w, h);
      }
    }
    held.set(e.pointerId, now);
    draw();
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    touches.current.delete(e.pointerId);
  };

  const cell = cellTiles(live.current.side);

  return (
    <dialog
      ref={dialogRef}
      className="mod-overview"
      data-control
      aria-label="Map of the whole world"
      data-ver={overviewGrid(cache).ver ?? undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        // The world's own keys (move, inventory) stay quiet while this is open.
        e.stopPropagation();
        if (e.code === "Escape") {
          e.preventDefault();
          onClose();
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas
        ref={canvasRef}
        className="mod-overview-canvas"
        role="img"
        aria-label="The whole map"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={(e) => {
          const at = local(e);
          zoomBy(Math.exp(-e.deltaY * 0.0015), at.x, at.y);
        }}
      />
      <button
        type="button"
        className="mod-dialog-x mod-overview-close"
        data-control
        aria-label="Close the map"
        onClick={onClose}
      >
        <XIcon />
      </button>
      <div className="mod-overview-zoom" data-control>
        <button
          type="button"
          className="mod-dialog-x"
          data-control
          aria-label="Zoom in"
          onClick={() => zoomBy(ZOOM_STEP)}
        >
          <ZoomIcon plus />
        </button>
        <button
          type="button"
          className="mod-dialog-x"
          data-control
          aria-label="Zoom out"
          onClick={() => zoomBy(1 / ZOOM_STEP)}
        >
          <ZoomIcon plus={false} />
        </button>
      </div>
      <p className="mod-overview-note">
        {grid === null
          ? "The map has not arrived yet."
          : cell > 4
            ? `One cell is ${cell} x ${cell} tiles. A dot can be many buildings.`
            : `One cell is ${cell} x ${cell} tiles.`}
      </p>
    </dialog>
  );
}
