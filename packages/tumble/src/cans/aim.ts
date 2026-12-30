/**
 * A ring to aim with. As on the pad of a laptop: where the thumb is does not matter, only how it moves, so it never lies on what you
 * aim at. Letting go throws. A mouse is the ring itself, and a click throws. Keys and a controller push it.
 */
import type { Spot } from "./run";

/** The ring goes a bit further than your thumb, so every corner is in reach. */
const FURTHER = 1.25;
/** It stays so far inside the picture, in CSS pixels. */
const EDGE = 14;

export interface AimOptions {
  /** Where it begins. It is asked again a moment later, because a stall may not know its size at once. */
  middle: () => Spot;
  fire: (x: number, y: number) => void;
  /** Whether there is something to throw. When not, only the ring moves. */
  live: () => boolean;
  /** A thumb is on it, or not any more. */
  held?: (on: boolean) => void;
}
export interface Aim {
  /** Pushes the ring so many CSS pixels further. */
  push(x: number, y: number): void;
  fire(): void;
  /** Back to the middle: something else stands there. */
  home(): void;
  stop(): void;
}

/** `area`: where somebody drags. `ring`: is put with its left top corner at the place, so give it half its size as a margin. */
export function createAim(area: HTMLElement, ring: HTMLElement, options: AimOptions): Aim {
  const { middle, fire, live, held = () => {} } = options;
  const at: Spot = { x: 0, y: 0 };
  const place = () => {
    const { width, height } = area.getBoundingClientRect();
    const keep = (v: number, most: number) => Math.max(EDGE, Math.min(most - EDGE, v));
    Object.assign(at, { x: keep(at.x, width), y: keep(at.y, height) });
    ring.style.transform = `translate(${at.x}px, ${at.y}px)`;
  };
  const home = () => {
    Object.assign(at, middle());
    place();
  };
  home();
  let soon = requestAnimationFrame(home);
  let used = false;
  /** Somebody aims. A slow phone may not have drawn a picture yet: then the ring goes to its middle first. */
  const use = () => {
    if (used) return;
    used = true;
    cancelAnimationFrame(soon);
    home();
  };

  let thumb: { id: number; x: number; y: number } | null = null;
  const to = (e: PointerEvent) => {
    const box = area.getBoundingClientRect();
    Object.assign(at, { x: e.clientX - box.left, y: e.clientY - box.top });
    place();
  };
  const down = (e: PointerEvent) => {
    if (thumb || !live() || (e.pointerType === "mouse" && e.button !== 0)) return;
    use();
    if (e.pointerType === "mouse") {
      to(e);
      fire(at.x, at.y);
      return;
    }
    thumb = { id: e.pointerId, x: e.clientX, y: e.clientY };
    area.setPointerCapture(e.pointerId);
    held(true);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType === "mouse") {
      use();
      to(e);
    } else if (e.pointerId === thumb?.id) {
      at.x += (e.clientX - thumb.x) * FURTHER;
      at.y += (e.clientY - thumb.y) * FURTHER;
      thumb = { id: e.pointerId, x: e.clientX, y: e.clientY };
      place();
    }
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId !== thumb?.id) return;
    thumb = null;
    held(false);
    if (e.type === "pointerup") fire(at.x, at.y);
  };
  area.addEventListener("pointerdown", down);
  area.addEventListener("pointermove", move);
  area.addEventListener("pointerup", end);
  area.addEventListener("pointercancel", end);
  window.addEventListener("resize", place);

  return {
    push(x, y) {
      use();
      at.x += x;
      at.y += y;
      place();
    },
    fire() {
      use();
      fire(at.x, at.y);
    },
    home() {
      cancelAnimationFrame(soon);
      used = false;
      home();
      soon = requestAnimationFrame(home);
    },
    stop() {
      cancelAnimationFrame(soon);
      area.removeEventListener("pointerdown", down);
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerup", end);
      area.removeEventListener("pointercancel", end);
      window.removeEventListener("resize", place);
    },
  };
}
