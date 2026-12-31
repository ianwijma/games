/** Rectangles of the map where something is worked out, and what lies in them. */

export interface Area {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
/** Whether a spot lies in one of these, or so many metres beside it. */
export const within = (list: readonly Area[], x: number, y: number, more = 0): boolean =>
  list.some((a) => x > a.x0 - more && x < a.x1 + more && y > a.y0 - more && y < a.y1 + more);
/** The same areas, so many metres bigger on every side. */
export const wider = (list: readonly Area[], more: number): Area[] =>
  list.map(({ x0, y0, x1, y1 }) => ({
    x0: x0 - more,
    y0: y0 - more,
    x1: x1 + more,
    y1: y1 + more,
  }));
/** What a search gives for all of them together, everything once. */
export function together<T>(list: readonly Area[], find: (a: Area) => Iterable<T>): T[] {
  const [first] = list;
  if (first && list.length === 1) return [...find(first)];
  return [...new Set(list.flatMap((a) => [...find(a)]))];
}
