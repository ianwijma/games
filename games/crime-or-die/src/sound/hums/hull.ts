import type { Loose } from "../../play/loose";

/** The part of a car that is closest to who hears it. Of a ship that can be fifty metres from its middle. */
export function onHull(c: Loose, { x, y }: { x: number; y: number }): { x: number; y: number } {
  const [dx, dy] = [Math.cos(c.dir), Math.sin(c.dir)];
  const half = Math.max(0, (c.long - c.wide) / 2);
  const a = Math.max(-half, Math.min(half, (x - c.x) * dx + (y - c.y) * dy));
  return { x: c.x + dx * a, y: c.y + dy * a };
}
