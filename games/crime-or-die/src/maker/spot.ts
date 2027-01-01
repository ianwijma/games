/** A spot on the map as text: "x, y, height", in metres. */
import type { Camera } from "../draw/index";

export const spotText = (c: Camera): string =>
  `${Math.round(c.x)}, ${Math.round(c.y)}, ${Math.round(c.height)}`;

/**
 * Reads "300, -200, 180" or "300 -200" (which keeps the height you have), or takes the spot out of a
 * whole link. Null when there is no spot in it.
 */
export function readSpot(text: string, now: Camera): Camera | null {
  if (text.includes("view-x=")) {
    const q = new URLSearchParams(text.slice(text.indexOf("?") + 1));
    const [x, y, height] = ["view-x", "view-y", "view-height"].map((k) => Number(q.get(k)));
    return height && Number.isFinite(x) && Number.isFinite(y)
      ? { x: x as number, y: y as number, height }
      : null;
  }
  const numbers = text.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  if (numbers.length !== 2 && numbers.length !== 3) return null;
  const [x, y, height] = numbers as [number, number, number | undefined];
  return { x, y, height: height && height > 0 ? height : now.height };
}
