export { pushStick as push } from "@games/claw";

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
