/**
 * The bays of a car park. The map has them as one rectangle, but a plot can have slanted sides, and then they would go
 * on over the pavement and the street (feedback 144). Only bays that lie inside the plot are painted.
 */
import { holds, type Poly, polyAt } from "../map/poly";
import { FIELD_STRIDE, type Island, PARKING, SPORT } from "../map/types";

/** Metres that a corner of a bay can lie over the edge: nobody sees that. */
const EDGE = 0.2;
/** From the middle of one row to the next: places, a lane, places. */
const { row: ROW, place: PLACE, wide: WIDE } = PARKING;

type Grounds = Pick<Island, "fields" | "lots">;

/** Per car park the plot it lies on. Those that lie on none, such as in the harbour, are not in it. */
function plotsOf({ fields, lots }: Grounds): Map<number, Poly> {
  const parks: { i: number; x: number; y: number }[] = [];
  for (let i = 0; i < fields.length; i += FIELD_STRIDE) {
    if (fields[i + 6] !== SPORT.parking) continue;
    parks.push({ i, x: fields[i] as number, y: fields[i + 1] as number });
  }
  const out = new Map<number, Poly>();
  for (let l = 0; l < lots.kind.length && out.size < parks.length; l++) {
    const poly = polyAt(lots, l);
    const [x0, x1] = [Math.min(...poly.x), Math.max(...poly.x)];
    const [y0, y1] = [Math.min(...poly.y), Math.max(...poly.y)];
    for (const { i, x, y } of parks) {
      if (x < x0 || x > x1 || y < y0 || y > y1 || out.has(i)) continue;
      if (holds(poly, x, y)) out.set(i, poly);
    }
  }
  return out;
}

/** All fields of an island, with the car parks cut to their plots. `gone`: a field that is not there after all. */
export function fieldsOf(
  island: Grounds,
  gone: (sport: number, x: number, y: number) => boolean = () => false,
): Float32Array<ArrayBuffer> {
  const { fields } = island;
  const plots = plotsOf(island);
  const out: number[] = [];
  for (let i = 0; i < fields.length; i += FIELD_STRIDE) {
    const own = fields.subarray(i, i + FIELD_STRIDE);
    const [x, y, ux, uy, wide, deep] = own as unknown as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    if (gone(own[6] as number, x, y)) continue;
    const plot = plots.get(i);
    /** Whether a part of it lies on the plot, in metres from its middle. */
    const lies = (a0: number, a1: number, b0: number, b1: number): boolean =>
      !plot ||
      [a0 + EDGE, a1 - EDGE].every((a) =>
        [b0 + EDGE, b1 - EDGE].every((b) => holds(plot, x + a * ux - b * uy, y + a * uy + b * ux)),
      );
    if (lies(-wide / 2, wide / 2, -deep / 2, deep / 2)) {
      out.push(...own);
      continue;
    }
    const put = (a0: number, a1: number, b0: number, b1: number) => {
      const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
      const at = [x + a * ux - b * uy, y + a * uy + b * ux, ux, uy];
      out.push(...at, a1 - a0, b1 - b0, SPORT.parking);
    };
    const columns = Math.floor(wide / WIDE + 0.01);
    for (let b0 = -deep / 2; b0 + PLACE < deep / 2 + 0.01; b0 += ROW) {
      const double = b0 + ROW < deep / 2 + 0.01;
      // Bays next to each other with the same thing left of them are one piece again.
      let [from, kind] = [0, ""];
      for (let k = 0; k <= columns; k++) {
        const a0 = -wide / 2 + k * WIDE;
        const near = k < columns && lies(a0, a0 + WIDE, b0, b0 + PLACE);
        const far = k < columns && double && lies(a0, a0 + WIDE, b0 + ROW - PLACE, b0 + ROW);
        const now = near && far ? "both" : near ? "near" : far ? "far" : "";
        if (now === kind) continue;
        const piece = [-wide / 2 + from * WIDE, a0] as const;
        if (kind === "both") put(...piece, b0, b0 + ROW);
        else if (kind === "near") put(...piece, b0, b0 + PLACE);
        else if (kind === "far") put(...piece, b0 + ROW - PLACE, b0 + ROW);
        [from, kind] = [k, now];
      }
    }
  }
  return Float32Array.from(out);
}
