/**
 * Two floating sticks (plan C4). The left stick appears where the left thumb lands in the left half
 * of the screen and moves; the right stick appears in the right half, aims, and fires once pulled
 * past FIRE_PULL of its radius. Each finger is tracked by pointerId, so both work at once. A short
 * touch that does not move is a tap (card selection, spectate switch), not a stick.
 */
import { FIRE_PULL } from "./bindings";
import type { InputHost, InputModule } from "./input-desktop";

/** Stick radius in CSS pixels. */
export const STICK_RADIUS = 72;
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

/**
 * Follow the thumb: when the finger is farther than `radius` from the origin, the origin moves toward
 * it by the excess, so the finger stays on the rim instead of the direction jumping when it drifts.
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

/** Does this pull fire? */
export function firesAt(pull: number): boolean {
  return pull >= FIRE_PULL;
}

interface Finger {
  id: number;
  side: "left" | "right" | "tap";
  /** Stick origin (follows the thumb), client px. */
  ox: number;
  oy: number;
  /** Where the finger landed, for the tap slop. */
  sx: number;
  sy: number;
  /** Layer offset, to place the ring. */
  rx: number;
  ry: number;
  t0: number;
  moved: boolean;
  ring: HTMLElement | null;
  knob: HTMLElement | null;
}

function placeRing(f: Finger): void {
  if (f.ring) {
    f.ring.style.transform = `translate(${f.ox - f.rx - STICK_RADIUS}px, ${f.oy - f.ry - STICK_RADIUS}px)`;
  }
}

function makeStick(parent: HTMLElement, side: "left" | "right", x: number, y: number) {
  const ring = document.createElement("div");
  ring.className = `bx-stick bx-stick-${side}`;
  ring.style.width = `${STICK_RADIUS * 2}px`;
  ring.style.height = `${STICK_RADIUS * 2}px`;
  ring.style.transform = `translate(${x - STICK_RADIUS}px, ${y - STICK_RADIUS}px)`;
  if (side === "right") {
    // Inner ring at the fire radius: pull past it to shoot.
    const fire = document.createElement("div");
    fire.className = "bx-stick-fire";
    fire.style.width = `${FIRE_PULL * STICK_RADIUS * 2}px`;
    fire.style.height = `${FIRE_PULL * STICK_RADIUS * 2}px`;
    ring.appendChild(fire);
  }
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
    // The origin is where the thumb lands, even near an edge: moving it would start the stick
    // already pulled (and firing).
    const f: Finger = {
      id: e.pointerId,
      side,
      ox: x,
      oy: y,
      sx: x,
      sy: y,
      rx: rect.left,
      ry: rect.top,
      t0: e.timeStamp,
      moved: false,
      ring: null,
      knob: null,
    };
    // The ring appears once the finger moves past the tap slop (see onMove), so a tap on a card
    // does not flash one.
    if (side === "left") leftId = f.id;
    else if (side === "right") rightId = f.id;
    fingers.set(f.id, f);
  }

  function onMove(e: PointerEvent): void {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    e.preventDefault();
    if (Math.hypot(e.clientX - f.sx, e.clientY - f.sy) > TAP_SLOP) f.moved = true;
    if (f.side === "tap") return;
    if (!host.enabled()) {
      release(f);
      return;
    }
    if (!f.moved) return; // still a possible tap: no ring, no input
    [f.ox, f.oy] = followThumb(f.ox, f.oy, e.clientX, e.clientY);
    if (!f.ring) {
      const s0 = makeStick(visuals, f.side, 0, 0);
      f.ring = s0.ring;
      f.knob = s0.knob;
    }
    placeRing(f);
    const s = readStick(f.ox, f.oy, e.clientX, e.clientY);
    if (f.knob) {
      const k = Math.min(1, s.pull) * STICK_RADIUS;
      f.knob.style.transform = `translate(${Math.cos(s.angle) * k}px, ${Math.sin(s.angle) * k}px)`;
      f.knob.classList.toggle("bx-knob-fire", f.side === "right" && firesAt(s.pull));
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
