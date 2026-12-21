/** Keyboard movement: WASD or the arrows, as directions on the screen (not along the tile axes). */
import { TUNING } from "../tuning";
import { screenToMove } from "./geometry";

/** Key code -> the direction it asks for on the screen (right and down positive). */
export const MOVE_KEYS: ReadonlyMap<string, readonly [number, number]> = new Map([
  ["KeyW", [0, -1]],
  ["ArrowUp", [0, -1]],
  ["KeyS", [0, 1]],
  ["ArrowDown", [0, 1]],
  ["KeyA", [-1, 0]],
  ["ArrowLeft", [-1, 0]],
  ["KeyD", [1, 0]],
  ["ArrowRight", [1, 0]],
]);

/**
 * The move the held keys ask for: keys that cancel each other cancel, diagonals are not faster.
 * The keys walk (`TUNING.keyWalkFraction` of full speed); with `run` (Shift held) they run flat out.
 */
export function keyMove(held: ReadonlySet<string>, run = false): { x: number; y: number } {
  let sx = 0;
  let sy = 0;
  for (const code of held) {
    const d = MOVE_KEYS.get(code);
    if (!d) continue;
    sx += d[0];
    sy += d[1];
  }
  sx = Math.max(-1, Math.min(1, sx));
  sy = Math.max(-1, Math.min(1, sy));
  const len = Math.hypot(sx, sy);
  const speed = run ? 1 : TUNING.keyWalkFraction;
  return screenToMove((len > 1 ? sx / len : sx) * speed, (len > 1 ? sy / len : sy) * speed);
}

/** Is this event's target a place where typing goes (the chat's field)? Then keys are not ours. */
export function typing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}
