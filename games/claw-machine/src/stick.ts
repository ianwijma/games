/** Closer to the middle than this part of the way, nothing happens: a thumb is never quite still. */
const QUIET = 0.12;

/**
 * What a thumb means that lies `x`, `y` pixels from the middle of a stick with room for `most`: where the
 * knob goes, and how fast the claw goes that way (0 to 1 all together). A small push goes slowly.
 */
export function push(x: number, y: number, most: number) {
  const long = Math.hypot(x, y);
  const k = long > most ? most / long : 1;
  const knob = { x: x * k, y: y * k };
  const far = Math.max(0, (long * k) / most - QUIET) / (1 - QUIET);
  const fast = 0.6 * far + 0.4 * far * far;
  return { knob, x: long > 0 ? (x / long) * fast : 0, y: long > 0 ? (y / long) * fast : 0 };
}

const KEYS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
export const isArrow = (key: string): boolean => key in KEYS;

/** All arrow keys that are down, as one push. */
export function arrows(down: Iterable<string>): { x: number; y: number } {
  let [x, y] = [0, 0];
  for (const key of down) {
    const [dx, dy] = KEYS[key] ?? [0, 0];
    x += dx;
    y += dy;
  }
  const long = Math.hypot(x, y) || 1;
  return { x: x / long, y: y / long };
}
