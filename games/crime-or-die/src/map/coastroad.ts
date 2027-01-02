/**
 * Where a road runs along the edge of the city, with a promenade and lamps. An island with a bridge has one all the way round. On one
 * without it is only at the ferry: for the rest a garden or wild land lies at the sea. The map maker and the drawing both ask this.
 */
import { isWild } from "./farislands";
import { TAU } from "./num";
import type { Coast } from "./types";

/** Metres of the street along the wall of the nature island and of the prison, to both sides of the ferry. */
export const FERRY_STREET = 84;
/** The same for the ferry quarter of the rich island, along its ring road, and metres from there to the sea. */
export const [QUARTER, AT_FERRY] = [170, 182] as const;

/** For every point of the coast: whether the road runs there. */
export function coastRoadAt({ city, far, field, x, y }: Coast): (i: number) => boolean {
  if (field && !field.ring) return () => false;
  const wild = isWild(far);
  if (!far || !(wild || far.parts.includes("mansions"))) return () => true;
  const n = city.length / 2;
  const at = (i: number): [number, number] => {
    const k = ((i % n) + n) % n;
    return [city[k * 2] as number, city[k * 2 + 1] as number];
  };
  const between = ([ax, ay]: [number, number], [bx, by]: [number, number]) =>
    Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
  const { dock } = far;
  /** So many points to one side of the ferry. */
  const reach = (way: 1 | -1): number => {
    if (wild) {
      let [k, long] = [0, 0];
      while (long <= FERRY_STREET && k < n / 2) {
        long += between(at(dock + way * k), at(dock + way * (k + 1)));
        k++;
      }
      return k - 1;
    }
    // Both sides of the quarter run to the middle of the island, so it is wider at the sea than at the ring road.
    const ring = Math.max(QUARTER, between(at(dock), [x, y]) - AT_FERRY);
    return Math.floor((QUARTER / ring / TAU) * n);
  };
  const [before, after] = [reach(-1), reach(1)];
  return (i) => {
    const off = (((i - dock) % n) + n) % n;
    return off <= after || off >= n - before;
  };
}
