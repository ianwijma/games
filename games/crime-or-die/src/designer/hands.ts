/** Moving over the map: mouse, wheel, one or two fingers, and the keyboard. */
import type { CityView } from "../draw/index";

/** The closest and the furthest you can look, in metres from top to bottom. */
const CLOSEST = 16;

/** A map you can move over: the city itself, or the street map on the phone. That one has the lands beside the city in its `bounds`. */
export type Movable = Pick<CityView, "camera" | "bounds" | "toMap"> &
  Partial<Pick<CityView, "whole">>;

export function limitZoom(view: Movable, height: number): number {
  const size = ({ x0, y0, x1, y1 }: Movable["bounds"]) => Math.max(x1 - x0, y1 - y0);
  const { bounds, whole = bounds } = view;
  // Four times the city, and all of the lands beside it with some sea.
  return Math.min(Math.max(size(bounds) * 4, size(whole) * 1.5), Math.max(CLOSEST, height));
}

/** Zooms while the spot under the finger or the mouse stays where it is. */
export function zoomAt(view: Movable, factor: number, px: number, py: number) {
  const [x, y] = view.toMap(px, py);
  view.camera.height = limitZoom(view, view.camera.height * factor);
  const [nx, ny] = view.toMap(px, py);
  view.camera.x += x - nx;
  view.camera.y += y - ny;
}

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  w: [0, -1],
  s: [0, 1],
};

/** A finger that moves less than this many pixels taps. */
const TAP = 7;

/**
 * Starts listening. `moved` is called after every change of the camera, `tapped` when someone points
 * at a spot on the screen without dragging. `grabbed` comes first of all, as soon as the map is touched:
 * when it says true, that touch was only to let go of something. Returns how to stop.
 */
export function attachHands(
  canvas: HTMLCanvasElement,
  view: Movable,
  moved: () => void,
  tapped: (x: number, y: number) => void,
  grabbed: () => boolean,
): () => void {
  const fingers = new Map<number, { x: number; y: number }>();
  /** Where the only finger went down, until it drags or a second one comes. */
  let touch: { x: number; y: number } | null = null;
  const spot = (e: MouseEvent) => {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const down = (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, spot(e));
    const letGo = grabbed();
    touch = fingers.size === 1 && e.button === 0 && !letGo ? spot(e) : null;
  };
  const move = (e: PointerEvent) => {
    const before = fingers.get(e.pointerId);
    if (!before) return;
    const now = spot(e);
    if (touch && Math.hypot(now.x - touch.x, now.y - touch.y) > TAP) touch = null;
    const scale = view.camera.height / canvas.clientHeight;
    if (fingers.size === 1) {
      view.camera.x -= (now.x - before.x) * scale;
      view.camera.y -= (now.y - before.y) * scale;
    } else {
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const was = Math.hypot(before.x - other.x, before.y - other.y);
        const is = Math.hypot(now.x - other.x, now.y - other.y);
        view.camera.x -= ((now.x - before.x) / 2) * scale;
        view.camera.y -= ((now.y - before.y) / 2) * scale;
        if (was > 5 && is > 5) zoomAt(view, was / is, (now.x + other.x) / 2, (now.y + other.y) / 2);
      }
    }
    fingers.set(e.pointerId, now);
    moved();
  };
  const up = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (touch && e.type === "pointerup") tapped(touch.x, touch.y);
    touch = null;
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    const { x, y } = spot(e);
    const lines = e.deltaMode === 1 ? 30 : 1;
    // A pinch on a touchpad arrives as a wheel with ctrl held, in much smaller steps.
    zoomAt(view, Math.exp(e.deltaY * lines * (e.ctrlKey ? 0.01 : 0.0015)), x, y);
    moved();
  };
  const twice = (e: MouseEvent) => {
    const { x, y } = spot(e);
    zoomAt(view, e.shiftKey ? 2.5 : 0.4, x, y);
    moved();
  };
  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const go = KEYS[e.key];
    if (go) {
      grabbed();
      view.camera.x += go[0] * view.camera.height * 0.08;
      view.camera.y += go[1] * view.camera.height * 0.08;
    } else if (e.key === "+" || e.key === "=" || e.key === "-") {
      zoomAt(view, e.key === "-" ? 1.25 : 0.8, canvas.clientWidth / 2, canvas.clientHeight / 2);
    } else return;
    e.preventDefault();
    moved();
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", wheel, { passive: false });
  canvas.addEventListener("dblclick", twice);
  canvas.addEventListener("keydown", key);
  return () => {
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    canvas.removeEventListener("wheel", wheel);
    canvas.removeEventListener("dblclick", twice);
    canvas.removeEventListener("keydown", key);
  };
}
