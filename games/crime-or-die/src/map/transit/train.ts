/** The railway to another island. */
import { Kerbs } from "../kerbs";
import {
  ASHORE,
  digTrainStop,
  piersOf,
  type RailInput,
  stopsAt,
  straightened,
  trainRails,
  type WayIn,
} from "../trainstation";
import { lengthOf, pieceOf } from "./paths";
import type { Pavement, Planner } from "./planner";

/** One line, from its big station near downtown to the middle of the sea. The other island has the other half. */
export function layRailway(planner: Planner, o: RailInput) {
  const { climbs, half, kerb, real, main, to } = o;
  const line = planner.lines.length;
  // The roads beside the cutting are small streets.
  const kerbs = new Kerbs(planner.o.blocks, true);
  const at = stopsAt(o);
  const path = straightened(o.path, at);
  const long = lengthOf(path);
  const stops = at.map((d, n): number => {
    const [ax, ay, bx, by] = pieceOf(path, d - 6, d + 6).reduce<number[]>(
      (all, v, i, { length }) => (i < 2 || i >= length - 2 ? all.concat(v) : all),
      [],
    ) as [number, number, number, number];
    const [ex, ey] = [bx - ax, by - ay];
    const len = Math.sqrt(ex * ex + ey * ey) || 1;
    const [dx, dy] = [ex / len, ey / len];
    const [x, y] = [(ax + bx) / 2, (ay + by) / 2];
    const plan = n > 0 ? "halt" : main ? "central" : "terminus";
    const base = planner.baseOf(planner.stops.length, line, x, y, dx, dy);
    // Both ends of its deck, each on the street beside the cutting.
    const exits: Pavement[] = [];
    const ends: WayIn[] = [];
    const edges = [half * real(d, 1), half * real(d, -1)] as const;
    /** The block right across the street, or a bit further along when a side street begins there. */
    const across = (side: 1 | -1): number | undefined => {
      for (const along of [0, 8, -8, 16, -16, 26, -26, 40, -40, 60, -60]) {
        const [px, py] = [x + dx * along, y + dy * along];
        const found = kerbs.beside(px, py, dx, dy, side, kerb * real(d, side), 0);
        if (found) return found.block;
      }
      return undefined;
    };
    const beside = [across(1), across(-1)] as const;
    // Where nothing is built at all there is still a street, and every station has a way in.
    const alone = beside.every((b) => b === undefined) ? kerbs.closest(x, y) : undefined;
    for (const side of [1, -1] as const) {
      const block = beside[side > 0 ? 0 : 1] ?? alone;
      if (block === undefined) continue;
      const off = side * (edges[side > 0 ? 0 : 1] + ASHORE);
      ends.push({ side, kerb: planner.beside.length + exits.length });
      // With its left side to the deck.
      const spot = { x: x - dy * off, y: y + dx * off, dx: -dx * side, dy: -dy * side };
      exits.push({ system: "train", ...spot, block });
    }
    planner.stations.push(digTrainStop(plan, base, edges, ends));
    return planner.stopAt({ system: "train", x, y, dx, dy, half, line, at: d }, exits);
  });
  const rails = trainRails(long, climbs, at);
  planner.lines.push({
    ...{ system: "train", name: "R1", to, layer: 0, path, stops },
    ...{ parts: new Float32Array(0), rails, legs: piersOf(path, rails) },
    ends: [{ kind: "road" }, { kind: "sea" }],
  });
}
