/**
 * The one input module that owns every touch on the world view (spec 1A, "Touch order on the
 * canvas"). Each gesture is decided once, in this order:
 *
 *  1. A second finger down: pinch zoom. Any one-finger gesture in progress ends, sending nothing.
 *  2. A touch that starts on a control drawn over the world (HUD, hotbar, buttons, sheet): that
 *     control only. This module never sees it as a finger.
 *  (3 and 5 are 1B's: dragging a building's ghost, and a held touch that removes one.)
 *  4. A touch that moves more than 10 px before it lifts: the stick, if it started in the left half
 *     of the screen; otherwise it is ignored (no camera drag in step 1).
 *  6. A touch that lifts within 10 px and 500 ms: a tap, picked by the caller.
 *
 * The state machine is plain data in, calls out, so it is tested without a browser. `bindGestures`
 * wires it to pointer events.
 */

/** A touch is a tap when it stays within this many px and lifts within `TAP_MS`. */
export const TAP_SLOP = 10;
export const TAP_MS = 500;
/** How far the thumb may pull the floating stick, px. */
export const STICK_RADIUS = 64;
/** Below this share of the radius the stick reads as centred. */
const DEAD = 0.15;

export interface StickReading {
  /** -1..1 on the screen (right and down positive), length at most 1; zero inside the dead zone. */
  x: number;
  y: number;
}

/** Where the finger is relative to where the stick is: the dead zone cut out, full pull = 1. */
export function readStick(
  ox: number,
  oy: number,
  px: number,
  py: number,
  radius = STICK_RADIUS,
): StickReading {
  const dx = px - ox;
  const dy = py - oy;
  const pull = Math.min(1, Math.hypot(dx, dy) / radius);
  if (pull < DEAD) return { x: 0, y: 0 };
  const angle = Math.atan2(dy, dx);
  const mag = (pull - DEAD) / (1 - DEAD);
  return { x: Math.cos(angle) * mag, y: Math.sin(angle) * mag };
}

/**
 * The stick follows the thumb: past the radius, the origin moves toward the finger by the excess,
 * so the finger stays on the rim and the direction does not jump when it drifts.
 */
export function followThumb(
  ox: number,
  oy: number,
  px: number,
  py: number,
  radius = STICK_RADIUS,
): [number, number] {
  const dx = px - ox;
  const dy = py - oy;
  const dist = Math.hypot(dx, dy);
  if (dist <= radius) return [ox, oy];
  const k = (dist - radius) / dist;
  return [ox + dx * k, oy + dy * k];
}

/** The floating stick as it is drawn: its ring, the finger on it, and what it reads. */
export interface StickState extends StickReading {
  ox: number;
  oy: number;
  px: number;
  py: number;
}

export interface GestureHost {
  /** The stick moved (a state) or ended (null). */
  stick(state: StickState | null): void;
  /** A tap, in client px. */
  tap(x: number, y: number): void;
  /** A pinch: multiply the zoom by this since the last call. */
  pinch(factor: number): void;
}

export interface Finger {
  id: number;
  x: number;
  y: number;
  /** Event time, ms. */
  t: number;
  /** A mouse: it can tap but never steers or pinches. */
  mouse?: boolean;
  /** Started in the left half of the screen. */
  left: boolean;
  /** Started on a control drawn over the world. */
  control: boolean;
}

type Role = "pending" | "stick" | "ignored" | "pinch";

interface Tracked {
  id: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  t0: number;
  left: boolean;
  mouse: boolean;
  role: Role;
  ox: number;
  oy: number;
}

export interface Gestures {
  down(f: Finger): void;
  move(id: number, x: number, y: number): void;
  up(id: number, x: number, y: number, t: number): void;
  cancel(id: number): void;
  /** Forget every finger, ending a stick without a tap. */
  reset(): void;
  /** How many fingers on the world view are being followed. */
  count(): number;
}

export function createGestures(host: GestureHost): Gestures {
  const fingers = new Map<number, Tracked>();
  let pinchDist = 0;

  const inPinch = (): Tracked[] => [...fingers.values()].filter((f) => f.role === "pinch");
  const pinchSpan = (): number => {
    const p = inPinch();
    const a = p[0];
    const b = p[1];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  function steer(f: Tracked): void {
    [f.ox, f.oy] = followThumb(f.ox, f.oy, f.x, f.y);
    const r = readStick(f.ox, f.oy, f.x, f.y);
    host.stick({ ...r, ox: f.ox, oy: f.oy, px: f.x, py: f.y });
  }

  function release(f: Tracked): void {
    fingers.delete(f.id);
    if (f.role === "stick") host.stick(null);
    if (f.role === "pinch") {
      // The pinch is over; the finger left on the glass does nothing more.
      for (const other of inPinch()) other.role = "ignored";
      pinchDist = 0;
    }
  }

  return {
    down(e) {
      if (e.control) return;
      const f: Tracked = {
        id: e.id,
        x0: e.x,
        y0: e.y,
        x: e.x,
        y: e.y,
        t0: e.t,
        left: e.left,
        mouse: e.mouse === true,
        role: "pending",
        ox: e.x,
        oy: e.y,
      };
      const others = [...fingers.values()];
      if (others.length > 0 && !f.mouse) {
        const first = others[0] as Tracked;
        if (others.length === 1 && first.role !== "pinch") {
          // Rule 1: the one-finger gesture ends without sending anything.
          if (first.role === "stick") host.stick(null);
          first.role = "pinch";
          f.role = "pinch";
          fingers.set(f.id, f);
          pinchDist = pinchSpan();
          return;
        }
        f.role = "ignored"; // a third finger
      }
      fingers.set(f.id, f);
    },
    move(id, x, y) {
      const f = fingers.get(id);
      if (!f) return;
      f.x = x;
      f.y = y;
      if (f.role === "pinch") {
        const span = pinchSpan();
        if (pinchDist > 0 && span > 0) host.pinch(span / pinchDist);
        if (span > 0) pinchDist = span;
      } else if (f.role === "pending") {
        if (Math.hypot(x - f.x0, y - f.y0) > TAP_SLOP) {
          // Rule 4: past the slop it can never be a tap.
          if (f.left && !f.mouse) {
            f.role = "stick";
            steer(f);
          } else f.role = "ignored";
        }
      } else if (f.role === "stick") {
        steer(f);
      }
    },
    up(id, x, y, t) {
      const f = fingers.get(id);
      if (!f) return;
      const tap =
        f.role === "pending" && Math.hypot(x - f.x0, y - f.y0) <= TAP_SLOP && t - f.t0 <= TAP_MS;
      release(f);
      if (tap) host.tap(x, y); // Rule 6
    },
    cancel(id) {
      const f = fingers.get(id);
      if (f) release(f);
    },
    reset() {
      for (const f of [...fingers.values()]) release(f);
    },
    count: () => fingers.size,
  };
}

/**
 * Pointer events on the world's box into a `Gestures`. A touch that starts on an element marked
 * `data-control` is a control's own: the module never tracks it, so it cannot move the stick. The
 * box needs `touch-action: none`.
 */
export function bindGestures(root: HTMLElement, g: Gestures): () => void {
  const onDown = (e: PointerEvent): void => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const target = e.target instanceof Element ? e.target : null;
    const control = target?.closest("[data-control]") != null;
    const box = root.getBoundingClientRect();
    g.down({
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      t: e.timeStamp,
      mouse: e.pointerType === "mouse",
      left: e.clientX < box.left + box.width / 2,
      control,
    });
    if (!control) {
      try {
        root.setPointerCapture?.(e.pointerId);
      } catch {
        // A pointer that is already gone: nothing to capture.
      }
    }
  };
  const onMove = (e: PointerEvent): void => g.move(e.pointerId, e.clientX, e.clientY);
  const onUp = (e: PointerEvent): void => g.up(e.pointerId, e.clientX, e.clientY, e.timeStamp);
  const onCancel = (e: PointerEvent): void => g.cancel(e.pointerId);
  root.addEventListener("pointerdown", onDown);
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerup", onUp);
  root.addEventListener("pointercancel", onCancel);
  return () => {
    root.removeEventListener("pointerdown", onDown);
    root.removeEventListener("pointermove", onMove);
    root.removeEventListener("pointerup", onUp);
    root.removeEventListener("pointercancel", onCancel);
    g.reset();
  };
}
