/**
 * The one input module that owns every touch on the world view (spec 1A, "Touch order on the
 * canvas"). Each gesture is decided once, in this order:
 *
 *  1. A second finger down: pinch zoom. Any one-finger gesture in progress ends, sending nothing.
 *  2. A touch that starts on a control drawn over the world (HUD, hotbar, buttons, sheet): that
 *     control only. This module never sees it as a finger.
 *  3. A touch that starts on a building's ghost (a mouse: anywhere, while a building is held):
 *     it drags or stretches the ghost. Nothing else reads it.
 *  4. A touch that moves more than 10 px before it lifts: the stick, if it started in the bottom
 *     part of the world view (`STICK_ZONE`, full width); otherwise it is ignored (no camera drag in
 *     step 1). Where it started is the stick's centre, and the centre stays there (d186).
 *  5. A touch that starts on a building outside the stick zone and stays still for 500 ms: a hold,
 *     which asks to remove it. In the stick zone a still thumb may be about to steer: no hold.
 *  6. A touch that lifts within 10 px and 500 ms: a tap, picked by the caller.
 *
 * The state machine is plain data in, calls out, so it is tested without a browser. `bindGestures`
 * wires it to pointer events.
 */

/** A touch is a tap when it stays within this many px and lifts within `TAP_MS`. */
export const TAP_SLOP = 10;
export const TAP_MS = 500;
/** How far the thumb may pull the stick, px. */
export const STICK_RADIUS = 64;
/** The stick starts in the bottom this share of the world view's height (full width). */
export const STICK_ZONE = 0.4;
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

/** Where the knob is drawn relative to the ring's centre: the thumb's offset, held to the ring. */
export function knobOffset(s: StickState, radius = STICK_RADIUS): { x: number; y: number } {
  const dx = s.px - s.ox;
  const dy = s.py - s.oy;
  const len = Math.hypot(dx, dy);
  const k = len > radius ? radius / len : 1;
  return { x: dx * k, y: dy * k };
}

/** The stick as it is drawn: its ring (fixed where the touch began), the finger, and what it reads. */
export interface StickState extends StickReading {
  ox: number;
  oy: number;
  px: number;
  py: number;
}

export interface GestureHost {
  /** The stick moved (a state) or ended (null). */
  stick(state: StickState | null): void;
  /** A tap, in client px. A mouse click says so. */
  tap(x: number, y: number, mouse?: boolean): void;
  /** A pinch: multiply the zoom by this since the last call. */
  pinch(factor: number): void;
  /** A touch on the ghost began, moved or ended (rule 3), in client px. */
  ghost?(phase: "start" | "move" | "end", x: number, y: number, mouse: boolean): void;
  /** A touch held still on a building for `TAP_MS` (rule 5), in client px. */
  hold?(x: number, y: number): void;
  /** A mouse moved with no button down, in client px. */
  hover?(x: number, y: number): void;
}

export interface Finger {
  id: number;
  x: number;
  y: number;
  /** Event time, ms. */
  t: number;
  /** A mouse: it can tap but never steers or pinches. */
  mouse?: boolean;
  /** Started in the stick zone: the bottom part of the world view. */
  zone: boolean;
  /** Started on a control drawn over the world. */
  control: boolean;
  /** Started on the ghost of a building being placed. */
  ghost?: boolean;
  /** Started on a building (a hold there asks to remove it). */
  building?: boolean;
}

type Role = "pending" | "stick" | "ignored" | "pinch" | "ghost" | "held";

interface Tracked {
  id: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  t0: number;
  zone: boolean;
  mouse: boolean;
  building: boolean;
  role: Role;
  /** The stick's centre: where the touch began, never moved. */
  ox: number;
  oy: number;
}

export interface Gestures {
  down(f: Finger): void;
  move(id: number, x: number, y: number): void;
  up(id: number, x: number, y: number, t: number): void;
  cancel(id: number): void;
  /** `TAP_MS` passed on a finger that has not moved: a hold on a building asks to remove it. */
  hold(id: number): void;
  /** A mouse moved with no button down. */
  hover(x: number, y: number): void;
  /** Forget every finger, ending a stick or a ghost drag without a tap. */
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
    const r = readStick(f.ox, f.oy, f.x, f.y);
    host.stick({ ...r, ox: f.ox, oy: f.oy, px: f.x, py: f.y });
  }

  function release(f: Tracked): void {
    fingers.delete(f.id);
    if (f.role === "stick") host.stick(null);
    if (f.role === "ghost") host.ghost?.("end", f.x, f.y, f.mouse);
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
        zone: e.zone,
        mouse: e.mouse === true,
        building: e.building === true,
        role: e.ghost === true ? "ghost" : "pending",
        ox: e.x,
        oy: e.y,
      };
      const others = [...fingers.values()];
      if (others.length > 0 && !f.mouse) {
        const first = others[0] as Tracked;
        if (others.length === 1 && first.role !== "pinch") {
          // Rule 1: the one-finger gesture ends without sending anything.
          if (first.role === "stick") host.stick(null);
          if (first.role === "ghost") host.ghost?.("end", first.x, first.y, first.mouse);
          first.role = "pinch";
          f.role = "pinch";
          fingers.set(f.id, f);
          pinchDist = pinchSpan();
          return;
        }
        f.role = "ignored"; // a third finger
      }
      fingers.set(f.id, f);
      if (f.role === "ghost") host.ghost?.("start", f.x, f.y, f.mouse);
    },
    move(id, x, y) {
      const f = fingers.get(id);
      if (!f) return;
      f.x = x;
      f.y = y;
      if (f.role === "ghost") {
        host.ghost?.("move", x, y, f.mouse);
      } else if (f.role === "pinch") {
        const span = pinchSpan();
        if (pinchDist > 0 && span > 0) host.pinch(span / pinchDist);
        if (span > 0) pinchDist = span;
      } else if (f.role === "pending") {
        if (Math.hypot(x - f.x0, y - f.y0) > TAP_SLOP) {
          // Rule 4: past the slop it can never be a tap.
          if (f.zone && !f.mouse) {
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
      const still = Math.hypot(x - f.x0, y - f.y0) <= TAP_SLOP && t - f.t0 <= TAP_MS;
      const tap = f.role === "pending" && still;
      // A mouse click on the ghost is a click: it places (a touch on the ghost never taps).
      const click = f.role === "ghost" && f.mouse && still;
      release(f);
      if (tap)
        host.tap(x, y, f.mouse); // Rule 6
      else if (click) host.tap(x, y, true);
    },
    cancel(id) {
      const f = fingers.get(id);
      if (f) release(f);
    },
    hold(id) {
      const f = fingers.get(id);
      // A thumb in the stick zone may be about to steer: it never becomes a remove hold.
      if (f?.role !== "pending" || !f.building || f.zone) return;
      if (Math.hypot(f.x - f.x0, f.y - f.y0) > TAP_SLOP) return;
      f.role = "held"; // Rule 5
      host.hold?.(f.x0, f.y0);
    },
    hover(x, y) {
      host.hover?.(x, y);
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
 * box needs `touch-action: none`. `world` is the world view's box (default: `root`): the stick
 * zone is its bottom `STICK_ZONE`.
 */
export interface Probe {
  /** Is this client point on the ghost (a mouse: is a building held at all)? */
  ghost(x: number, y: number, mouse: boolean): boolean;
  /** Is there a building under this client point? */
  building(x: number, y: number): boolean;
}

export function bindGestures(
  root: HTMLElement,
  g: Gestures,
  world: HTMLElement = root,
  probe?: Probe,
): () => void {
  // One hold timer per finger on a building; any lift or cancel clears it.
  const holds = new Map<number, ReturnType<typeof setTimeout>>();
  const stopHold = (id: number): void => {
    const timer = holds.get(id);
    if (timer !== undefined) clearTimeout(timer);
    holds.delete(id);
  };
  const onDown = (e: PointerEvent): void => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const target = e.target instanceof Element ? e.target : null;
    const control = target?.closest("[data-control]") != null;
    const box = world.getBoundingClientRect();
    const mouse = e.pointerType === "mouse";
    const ghost = !control && probe ? probe.ghost(e.clientX, e.clientY, mouse) : false;
    const zone = e.clientY >= box.top + box.height * (1 - STICK_ZONE) && e.clientY <= box.bottom;
    const building =
      !control && !ghost && !mouse && !zone && probe ? probe.building(e.clientX, e.clientY) : false;
    g.down({
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      t: e.timeStamp,
      mouse,
      zone,
      control,
      ghost,
      building,
    });
    if (building) {
      const id = e.pointerId;
      holds.set(
        id,
        setTimeout(() => {
          holds.delete(id);
          g.hold(id);
        }, TAP_MS),
      );
    }
    if (!control) {
      try {
        root.setPointerCapture?.(e.pointerId);
      } catch {
        // A pointer that is already gone: nothing to capture.
      }
    }
  };
  const onMove = (e: PointerEvent): void => {
    if (e.pointerType === "mouse" && e.buttons === 0) {
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest("[data-control]") == null) g.hover(e.clientX, e.clientY);
    }
    g.move(e.pointerId, e.clientX, e.clientY);
  };
  const onUp = (e: PointerEvent): void => {
    stopHold(e.pointerId);
    g.up(e.pointerId, e.clientX, e.clientY, e.timeStamp);
  };
  const onCancel = (e: PointerEvent): void => {
    stopHold(e.pointerId);
    g.cancel(e.pointerId);
  };
  root.addEventListener("pointerdown", onDown);
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerup", onUp);
  root.addEventListener("pointercancel", onCancel);
  return () => {
    root.removeEventListener("pointerdown", onDown);
    root.removeEventListener("pointermove", onMove);
    root.removeEventListener("pointerup", onUp);
    root.removeEventListener("pointercancel", onCancel);
    for (const id of [...holds.keys()]) stopHold(id);
    g.reset();
  };
}
