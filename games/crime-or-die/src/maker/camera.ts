/** Where the camera of the map maker goes by itself: to a street, and to a piece of the map that no board covers. */
import { limitZoom } from "../designer/hands";
import type { Camera, CityView } from "../draw/index";
import type { Journey } from "../map/journey";
import type { City } from "../map/types";
import { isSmall } from "./browser";

/** A street corner near the middle of the screen, or in the main downtown when far away. */
export function streetNear(v: CityView, c: City): Camera {
  const hub = c.islands[0];
  const target = v.camera.height > 3000 && hub ? { x: hub.x, y: hub.y } : v.camera;
  let best = Infinity;
  const camera = { x: target.x, y: target.y, height: 85 };
  for (const island of c.islands) {
    const { xy, start } = island.blocks;
    for (let b = 0; b + 1 < start.length; b++) {
      const i = (start[b] as number) * 2;
      const dx = (xy[i] as number) - target.x;
      const dy = (xy[i + 1] as number) - target.y;
      const d = dx * dx + dy * dy;
      if (d < best) {
        best = d;
        camera.x = xy[i] as number;
        camera.y = xy[i + 1] as number;
      }
    }
  }
  return camera;
}

/** A piece of the map, this wide and high, in the part of the screen that no board covers. */
export function besideTheBoard(
  v: CityView,
  x: number,
  y: number,
  wide: number,
  high: number,
): Camera {
  const { clientWidth: w, clientHeight: h } = v.canvas;
  // A phone has the upper part left, a big screen what lies to the right of the board.
  const [freeW, freeH] = isSmall() ? [w, h * 0.38] : [w - 440, h];
  const height = limitZoom(v, Math.max((high * h) / (freeH - 70), (wide * h) / (freeW - 60)));
  const scale = height / h;
  const [offX, offY] = isSmall() ? [0, (h - freeH) / 2] : [-(w - freeW) / 2, 0];
  return { x: x + offX * scale, y: y + offY * scale, height };
}

/** The box round a whole trip: its lowest and highest x, and then the same of y. */
export function boxOf(journey: Journey): [number, number, number, number] {
  const box = [Infinity, -Infinity, Infinity, -Infinity] as [number, number, number, number];
  for (const leg of journey.legs) {
    for (const path of leg.kind === "walk" ? [leg.path] : leg.paths) {
      for (let i = 0; i < path.length; i += 2) {
        box[0] = Math.min(box[0], path[i] as number);
        box[1] = Math.max(box[1], path[i] as number);
        box[2] = Math.min(box[2], path[i + 1] as number);
        box[3] = Math.max(box[3], path[i + 1] as number);
      }
    }
  }
  return box;
}
