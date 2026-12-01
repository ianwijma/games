/**
 * Two floating sticks (plan C4). The left stick appears where the left thumb lands in the left half
 * of the screen and moves; the right stick appears in the right half, aims, and fires once pulled
 * past FIRE_PULL of its radius. Each finger is tracked by pointerId, so both work at once. A short
 * touch that does not move is a tap (card selection, spectate switch), not a stick.
 */
import { FIRE_PULL } from "./bindings";
import type { InputHost, InputModule } from "./input-desktop";

/** Stick radius in CSS pixels. */
export const STICK_RADIUS = 56;
/** Below this fraction of the radius a stick reads as centred. */
const DEAD = 0.15;
/** A touch is a tap when it moved less than this (px) and ended within TAP_MS. */
const TAP_SLOP = 10;
const TAP_MS = 350;

export interface StickReading {
  /** -1..1 each, length at most 1 (zero inside the dead zone). */
  x: number;
  y: number;
  /** 0..1 pull, before the dead zone. */
  pull: number;
  angle: number;
}

/** Pure stick maths: where the finger is relative to where it landed. */
export function readStick(
  ox: number,
  oy: number,
  px: number,
  py: number,
  radius = STICK_RADIUS,
): StickReading {
  const dx = px - ox;
  const dy = py - oy;
  const dist = Math.hypot(dx, dy);
  const pull = Math.min(1, dist / radius);
  const angle = Math.atan2(dy, dx);
  if (pull < DEAD) return { x: 0, y: 0, pull, angle };
  // Rescale so the dead zone edge is zero and full pull is one.
  const mag = (pull - DEAD) / (1 - DEAD);
  return { x: Math.cos(angle) * mag, y: Math.sin(angle) * mag, pull, angle };
}

/** Does this pull fire? */
export function firesAt(pull: number): boolean {
  return pull >= FIRE_PULL;
}

interface Finger {
  id: number;
  side: "left" | "right" | "tap";
  ox: number;
  oy: number;
  t0: number;
  moved: boolean;
  ring: HTMLElement | null;
  knob: HTMLElement | null;
}

function makeStick(parent: HTMLElement, side: "left" | "right", x: number, y: number) {
  const ring = document.createElement("div");
  ring.className = `bx-stick bx-stick-${side}`;
  ring.style.width = `${STICK_RADIUS * 2}px`;
  ring.style.height = `${STICK_RADIUS * 2}px`;
  ring.style.transform = `translate(${x - STICK_RADIUS}px, ${y - STICK_RADIUS}px)`;
  const knob = document.createElement("div");
  knob.className = "bx-knob";
  ring.appendChild(knob);
  parent.appendChild(ring);
  return { ring, knob };
}

export function createTouchInput(
  layer: HTMLElement,
  host: InputHost,
  visuals: HTMLElement,
): InputModule {
  const fingers = new Map<number, Finger>();
  let leftId: number | null = null;
  let rightId: number | null = null;

  function remove(f: Finger): void {
    f.ring?.remove();
    fingers.delete(f.id);
  }

  function release(f: Finger): void {
    if (f.side === "left" && leftId === f.id) {
      leftId = null;
      host.move(0, 0);
    } else if (f.side === "right" && rightId === f.id) {
      rightId = null;
      host.fire(false);
    }
    remove(f);
  }

  function onDown(e: PointerEvent): void {
    if (e.pointerType === "mouse") return;
    e.preventDefault();
    layer.setPointerCapture?.(e.pointerId);
    const rect = layer.getBoundingClientRect();
    const x = e.clientX;
    const y = e.clientY;
    let side: Finger["side"] = "tap";
    if (host.enabled()) {
      const wantLeft = x - rect.left < rect.width / 2;
      if (wantLeft && leftId === null) side = "left";
      else if (!wantLeft && rightId === null) side = "right";
    }
    const f: Finger = {
      id: e.pointerId,
      side,
      ox: x,
      oy: y,
      t0: e.timeStamp,
      moved: false,
      ring: null,
      knob: null,
    };
    if (side !== "tap") {
      const s = makeStick(visuals, side, x - rect.left, y - rect.top);
      f.ring = s.ring;
      f.knob = s.knob;
      if (side === "left") leftId = f.id;
      else rightId = f.id;
    }
    fingers.set(f.id, f);
  }

  function onMove(e: PointerEvent): void {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    e.preventDefault();
    if (Math.hypot(e.clientX - f.ox, e.clientY - f.oy) > TAP_SLOP) f.moved = true;
    if (f.side === "tap") return;
    if (!host.enabled()) {
      release(f);
      return;
    }
    const s = readStick(f.ox, f.oy, e.clientX, e.clientY);
    if (f.knob) {
      const k = Math.min(1, s.pull) * STICK_RADIUS;
      f.knob.style.transform = `translate(${Math.cos(s.angle) * k}px, ${Math.sin(s.angle) * k}px)`;
    }
    if (f.side === "left") {
      host.move(s.x, s.y);
    } else {
      if (s.pull >= DEAD) host.aimAngle(s.angle, true);
      host.fire(firesAt(s.pull));
    }
  }

  function onUp(e: PointerEvent): void {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const isTap = !f.moved && e.timeStamp - f.t0 <= TAP_MS;
    release(f);
    if (isTap) host.tap(e.clientX, e.clientY, "touch");
  }

  function onCancel(e: PointerEvent): void {
    const f = fingers.get(e.pointerId);
    if (f) release(f);
  }

  layer.addEventListener("pointerdown", onDown);
  layer.addEventListener("pointermove", onMove);
  layer.addEventListener("pointerup", onUp);
  layer.addEventListener("pointercancel", onCancel);

  function reset(): void {
    for (const f of [...fingers.values()]) remove(f);
    leftId = null;
    rightId = null;
  }

  return {
    reset,
    destroy() {
      layer.removeEventListener("pointerdown", onDown);
      layer.removeEventListener("pointermove", onMove);
      layer.removeEventListener("pointerup", onUp);
      layer.removeEventListener("pointercancel", onCancel);
      reset();
    },
  };
}
