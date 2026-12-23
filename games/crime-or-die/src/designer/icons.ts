/**
 * Icons of banks, safehouses and so on over the map, always the same size on the screen. Up close they
 * go away: there you see the sign on the roof. The same pictures as on those roofs.
 */
import { CELL, COLUMNS, cellOf, drawSprites, type Picture } from "../draw/sprites";
import { drawTransit } from "../draw/transit-map";
import type { CityView } from "../draw/view";
import type { PlaceKind } from "../map/index";

interface Icon {
  picture: Picture;
  /** From how close until how far away, in metres of map from the top of the screen to the bottom. */
  from: number;
  to: number;
  /** On the screen, in pixels. */
  size: number;
}
/** The ones you need most stay longest. In the order they are drawn: the last one lies on top. */
const ICONS: [PlaceKind, Icon][] = [
  ["ramp", { picture: "markjump", from: 420, to: 2600, size: 15 }],
  ["jump", { picture: "markjump", from: 420, to: 2600, size: 15 }],
  ["store", { picture: "markstore", from: 420, to: 3000, size: 16 }],
  ["respray", { picture: "markspray", from: 420, to: 5200, size: 19 }],
  ["chop-shop", { picture: "markchop", from: 420, to: 7000, size: 20 }],
  ["bank", { picture: "markbank", from: 420, to: 7000, size: 20 }],
  ["police", { picture: "markpolice", from: 420, to: 9000, size: 21 }],
  ["hospital", { picture: "markhospital", from: 420, to: 9000, size: 21 }],
  ["safehouse", { picture: "marksafe", from: 420, to: 16_000, size: 23 }],
];

export class Icons {
  private readonly sheet = drawSprites();
  /** What was drawn last, so nothing is drawn twice. */
  private last = "";

  draw(canvas: HTMLCanvasElement, view: CityView, on: boolean, lines: boolean) {
    const [wide, high] = [canvas.clientWidth, canvas.clientHeight];
    const sharp = Math.min(3, window.devicePixelRatio || 1);
    const { x, y, height } = view.camera;
    const parts = [view.places.length, view.transit.length];
    const now = [on, lines, wide, high, sharp, x, y, height, ...parts].join();
    if (now === this.last) return;
    this.last = now;
    if (canvas.width !== wide * sharp) canvas.width = wide * sharp;
    if (canvas.height !== high * sharp) canvas.height = high * sharp;
    const c = canvas.getContext("2d");
    if (!c) return;
    c.setTransform(sharp, 0, 0, sharp, 0, 0);
    c.clearRect(0, 0, wide, high);
    if (lines) drawTransit(c, view.transit, (px, py) => view.toScreen(px, py), height);
    if (!on) return;
    c.imageSmoothingEnabled = false;
    for (const [kind, icon] of ICONS) {
      if (height < icon.from || height > icon.to) continue;
      const cell = cellOf(icon.picture) % 64;
      const [sx, sy] = [(cell % COLUMNS) * CELL, Math.floor(cell / COLUMNS) * CELL];
      for (const p of view.places) {
        if (p.kind !== kind) continue;
        const [px, py] = view.toScreen(p.x, p.y);
        if (px < -20 || py < -20 || px > wide + 20 || py > high + 20) continue;
        const half = icon.size / 2;
        c.drawImage(this.sheet, sx, sy, CELL, CELL, px - half, py - half, icon.size, icon.size);
      }
    }
  }
}
