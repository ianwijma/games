/**
 * Minimap (plan C2, C5): the board outline, towns, the box lid, yourself and VISIBLE players, on a
 * small canvas. It reads the same scene as the main renderer, whose token list is already
 * filtered by the field of view, so an unseen enemy cannot show up here, unless the room setting
 * "Players on the map" asks for it (`scene.radar`, built by the scene builder).
 */
import { PLAYER_STYLES } from "../art/sprites";
import type { MapData } from "../rules/map";
import { isBuilding } from "./render";
import type { Scene, SceneToken } from "./types";

export interface Minimap {
  /** Re-reads the canvas size. Call from a ResizeObserver. */
  resize(): void;
  draw(scene: Scene): void;
  destroy(): void;
}

export function createMinimap(canvas: HTMLCanvasElement, map: MapData): Minimap {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");
  const g: CanvasRenderingContext2D = ctx;
  let W = 1;
  let H = 1;
  let dpr = 1;
  let scale = 1;
  let offX = 0;
  let offY = 0;
  let layer: HTMLCanvasElement | null = null;

  function path(target: CanvasRenderingContext2D): void {
    target.beginPath();
    map.outline.forEach(([x, y], i) => {
      if (i === 0) target.moveTo(x, y);
      else target.lineTo(x, y);
    });
    target.closePath();
  }

  /** The board itself never changes: paint it once per size. */
  function buildLayer(): void {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const t = c.getContext("2d");
    if (!t) return;
    t.setTransform(scale, 0, 0, scale, offX, offY);
    path(t);
    t.fillStyle = "#6fb457";
    t.fill();
    t.lineJoin = "round";
    t.lineWidth = Math.max(1.5 / scale, 0.5);
    t.strokeStyle = "#fffaf0";
    t.stroke();
    t.fillStyle = "rgba(160,92,46,0.9)";
    for (const w of map.walls) if (isBuilding(w)) t.fillRect(w.x, w.y, w.w, w.h);
    t.strokeStyle = "rgba(255,250,240,0.45)";
    t.lineWidth = Math.max(1 / scale, 0.3);
    for (const town of map.towns) {
      t.beginPath();
      t.arc(town.x, town.y, town.r, 0, Math.PI * 2);
      t.stroke();
    }
    layer = c;
  }

  function resize(): void {
    dpr = Math.min(2, (typeof devicePixelRatio === "number" && devicePixelRatio) || 1);
    const w = Math.max(1, Math.round((canvas.clientWidth || canvas.width) * dpr));
    const h = Math.max(1, Math.round((canvas.clientHeight || canvas.height) * dpr));
    if (w === W && h === H && layer) return;
    W = w;
    H = h;
    canvas.width = W;
    canvas.height = H;
    scale = Math.min(W / map.width, H / map.height);
    offX = (W - map.width * scale) / 2;
    offY = (H - map.height * scale) / 2;
    buildLayer();
  }

  function dot(t: SceneToken, r: number): void {
    g.fillStyle = PLAYER_STYLES[t.style % PLAYER_STYLES.length]?.colour ?? "#c44a32";
    g.beginPath();
    g.arc(t.x, t.y, r, 0, Math.PI * 2);
    g.fill();
  }

  resize();

  return {
    resize,
    draw(scene) {
      if (!layer) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      g.drawImage(layer, 0, 0);
      g.setTransform(scale, 0, 0, scale, offX, offY);
      const px = Math.max(3 * dpr, 1) / scale;

      // The lid: everything outside the opening is covered, the next opening is outlined.
      const lid = scene.lid;
      if (lid) {
        const [x0, y0, x1, y1] = lid.rect;
        g.beginPath();
        g.rect(-1, -1, map.width + 2, map.height + 2);
        g.rect(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0));
        g.fillStyle = "rgba(122,78,42,0.78)";
        g.fill("evenodd");
        if (lid.next) {
          g.strokeStyle = "#fffaf0";
          g.lineWidth = Math.max(1.5 * dpr, 1) / scale;
          g.strokeRect(
            lid.next[0],
            lid.next[1],
            lid.next[2] - lid.next[0],
            lid.next[3] - lid.next[1],
          );
        }
      }

      // What the viewer sees: the cone, drawn faintly.
      const v = scene.viewer;
      if (v && !v.full) {
        g.beginPath();
        g.moveTo(v.pos.x, v.pos.y);
        g.arc(v.pos.x, v.pos.y, v.range, v.aim - v.half, v.aim + v.half);
        g.closePath();
        g.fillStyle = "rgba(255,250,240,0.16)";
        g.fill();
      }

      // The "Players on the map" setting: living players outside the view, as dots.
      for (const t of scene.radar) dot(t, px * 0.75);

      // Visible players, the viewer on top with a ring.
      let self: SceneToken | null = null;
      for (const t of scene.tokens) {
        if (t.seat === scene.viewerSeat) self = t;
        else dot(t, px * (t.alive ? 0.75 : 0.5));
      }
      if (self) {
        g.fillStyle = "#fffaf0";
        g.beginPath();
        g.arc(self.x, self.y, px * 1.25, 0, Math.PI * 2);
        g.fill();
        dot(self, px * 0.85);
      }
    },
    destroy() {
      layer = null;
    },
  };
}
