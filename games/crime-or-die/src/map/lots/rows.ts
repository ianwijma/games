/** An ordinary block: rows of lots with their backs to each other, alleys between them, and now and then a hidden court. */
import { band, type Extras, type Point } from "../extras";
import { clamp } from "../num";
import { area, type Box, clip, holds, type Poly, tightBox } from "../poly";
import { ZONES } from "../settings";
import { BUILDING, PARK, PATH, ROAD, SPOT } from "../types";
import { dressAlley } from "../yards";
import { build, furnish } from "./house";
import { pavementOf, type ZoneRules } from "./rules";
import { COUNTRY, type Site, type Works } from "./works";

/** How much lies about in the alleys of each zone, in the order of `ZONES`. */
const DIRTY = [1, 0.9, 0.3, 1.2, 0.25, 0.8, 0.5, 0.2, 0];

/** Zones without a blade of grass next to the highway: downtown, both coasts and the works. */
const STONY = [0, 1, 3, 5, 6];

/** How a block is divided. `u` runs along its long side and `v` across, as in `box`. */
interface Grid {
  box: Box;
  long: number;
  deep: number;
  rows: number;
  columns: number;
  /** Where the lots of every row meet: the same places in each row, so alleys run straight on. */
  bounds: number[];
  /** Per place in `bounds`: whether an alley runs there. */
  open: boolean[];
  /** Whether alleys run behind the lots too. */
  back: boolean;
  /** At which of `bounds` the hidden court lies, or -1, and half of how wide it is. */
  courtAt: number;
  courtHalf: number;
  middleLine: number;
}

function divide({ rng }: Works, { land, zone }: Site, r: ZoneRules): Grid {
  const box = tightBox(land);
  const deep = box.v1 - box.v0;
  const long = box.u1 - box.u0;
  // On the land every lot lies at a road.
  const rows = clamp(Math.round(deep / r.lotDepth), 1, zone === COUNTRY ? 2 : 60);
  const columns = clamp(Math.round(long / r.lotWidth), 1, 400);
  const bounds: number[] = [];
  const open: boolean[] = [];
  for (let k = 0; k <= columns; k++) {
    const inside = k > 0 && k < columns;
    bounds.push(box.u0 + (long * (k + (inside ? rng.range(-0.22, 0.22) : 0))) / columns);
    open.push(inside && rng.next() * 100 < r.alleys);
  }
  let back = rows > 1 && rng.next() * 100 < r.back;
  // A hidden court lies where an alley between the lots meets the alley behind them.
  let court = rows === 2 && columns > 1 && rng.next() * 100 < r.courts;
  let courtAt = court ? 1 + rng.int(columns - 1) : -1;
  const courtHalf = Math.min(rng.range(8, 13), deep * 0.2, (long / columns) * 0.4);
  const middleLine = box.v0 + deep / 2;
  if (court) {
    // In a slanted block that spot can lie on the street.
    const u = bounds[courtAt] as number;
    const reach = courtHalf + 6;
    court = [-1, 1].every((s) =>
      [-1, 1].every((t) => {
        const [a, b] = [u + s * reach, middleLine + t * reach];
        return holds(land, a * box.ux - b * box.uy, a * box.uy + b * box.ux);
      }),
    );
    if (!court) courtAt = -1;
  }
  if (court) {
    open[courtAt] = true;
    back = true;
  }
  return { box, long, deep, rows, columns, bounds, open, back, courtAt, courtHalf, middleLine };
}

/** The alleys between the lots and behind them, with what lies about there, and the court. */
function layAlleys(w: Works, { land, zone }: Site, grid: Grid) {
  const { extras, alley, dress } = w;
  const { box, deep, rows, columns, bounds, open, back, courtAt, courtHalf, middleLine } = grid;
  const dirt = w.alleyDirt * (DIRTY[zone] as number);
  for (let k = 1; k < columns; k++) {
    if (!open[k]) continue;
    const u = bounds[k] as number;
    extras.path(band(land, box.ux, box.uy, u - alley / 2, u + alley / 2), PATH.alley);
    const end = (v: number): Point => [u * box.ux - v * box.uy, u * box.uy + v * box.ux];
    const stop = k === courtAt ? courtHalf : 1;
    dressAlley(extras, land, end(box.v0), end(middleLine - stop), alley / 2, dirt, dress);
    dressAlley(extras, land, end(middleLine + stop), end(box.v1), alley / 2, dirt, dress);
    const lamp = end(middleLine);
    if (k !== courtAt && holds(land, ...lamp)) extras.spot(SPOT.lamp, ...lamp, -box.uy, box.ux);
  }
  for (let row = 1; back && row < rows; row++) {
    const v = box.v0 + (deep * row) / rows;
    extras.path(band(land, -box.uy, box.ux, v - alley / 2, v + alley / 2), PATH.alley);
    const at = (u: number): Point => [u * box.ux - v * box.uy, u * box.uy + v * box.ux];
    // From crossing to crossing, so nothing stands in the way of another alley.
    const stops = [box.u0, ...bounds.filter((_, k) => open[k]), box.u1];
    for (let k = 0; k + 1 < stops.length; k++) {
      const gap = alley / 2 + 1;
      const a = (stops[k] as number) + (k > 0 ? gap : 0);
      const b = (stops[k + 1] as number) - (k + 2 < stops.length ? gap : 0);
      const shift = courtAt >= 0 ? courtHalf : 0;
      dressAlley(extras, land, at(a + shift), at(b - shift), alley / 2, dirt, dress);
    }
  }
  if (courtAt < 0) return;
  const u = bounds[courtAt] as number;
  const x = u * box.ux - middleLine * box.uy;
  const y = u * box.uy + middleLine * box.ux;
  const wide = band(land, box.ux, box.uy, u - courtHalf, u + courtHalf);
  const square = band(wide, -box.uy, box.ux, middleLine - courtHalf, middleLine + courtHalf);
  extras.path(square, PATH.alley);
  const poor = zone === 0 || zone === 1 || zone === 3;
  extras.court(x, y, box.ux, box.uy, courtHalf, poor, w.rng);
}

/** Every block that is nothing of its own: see `HANDLERS` in `whole.ts`. */
export function layRows(w: Works, o: Site, r: ZoneRules) {
  const { extras, alley, rng, kinds } = w;
  const { land, zone } = o;
  const grid = divide(w, o, r);
  layAlleys(w, o, grid);
  const { box, deep, rows, columns, bounds, open, courtAt, courtHalf, middleLine } = grid;
  const behind = grid.back ? alley / 2 : 0;
  for (let row = 0; row < rows; row++) {
    const v0 = box.v0 + (deep * row) / rows;
    const v1 = box.v0 + (deep * (row + 1)) / rows;
    let strip = land;
    if (row > 0) strip = clip(strip, -box.uy, box.ux, v0 + behind, ROAD.none);
    if (row < rows - 1) strip = clip(strip, box.uy, -box.ux, -(v1 - behind), ROAD.none);
    if (strip.x.length < 3) continue;
    // The far rows look the other way, at the street behind.
    const flip = row >= rows / 2;
    const [ux, uy] = flip ? [-box.ux, -box.uy] : [box.ux, box.uy];
    for (let k = 0; k < columns; k++) {
      const u0 = (bounds[k] as number) + (open[k] ? alley / 2 : 0);
      const u1 = (bounds[k + 1] as number) - (open[k + 1] ? alley / 2 : 0);
      let lot = strip;
      if (k > 0) lot = clip(lot, box.ux, box.uy, u0, ROAD.none);
      if (k < columns - 1) lot = clip(lot, -box.ux, -box.uy, -u1, ROAD.none);
      if (lot.x.length < 3) continue;
      const size = area(lot);
      if (size < 40) continue;
      // Next to a court the building takes the bigger part that is left: beside it or in front.
      let site = lot;
      if (k === courtAt || k + 1 === courtAt) {
        const side =
          k === courtAt
            ? clip(lot, box.ux, box.uy, (bounds[k] as number) + courtHalf, ROAD.none)
            : clip(lot, -box.ux, -box.uy, -((bounds[k + 1] as number) - courtHalf), ROAD.none);
        const front =
          row === 0
            ? clip(lot, box.uy, -box.ux, -(middleLine - courtHalf), ROAD.none)
            : clip(lot, -box.uy, box.ux, middleLine + courtHalf, ROAD.none);
        site = area(side) > area(front) ? side : front;
      }
      const small = size < 0.3 * r.lotWidth * r.lotDepth;
      const [first, last] = [k === 0, k === columns - 1];
      const corner = ((flip ? last : first) ? 1 : 0) + ((flip ? first : last) ? 2 : 0);
      const made =
        !small &&
        site.x.length > 2 &&
        rng.next() * 100 >= r.empty &&
        build(w, o, r, site, ux, uy, corner);
      const from = extras.pathCount;
      if (site.x.length > 2) furnish(w, o, site, ux, uy, made);
      const b = kinds.length - 1;
      w.addLot(lot, zone, made ? b : -1, PARK.none, from);
      if (!made) continue;
      w.candidates.push({
        building: b,
        x: w.at(b, BUILDING.x),
        y: w.at(b, BUILDING.y),
        zone,
        size: w.at(b, BUILDING.width) * w.at(b, BUILDING.depth),
        main: lot.tag.some((tag) => tag === ROAD.avenue || tag === ROAD.boulevard),
        district: w.ground.blockDistrict[o.b] as number,
      });
    }
  }
}

/**
 * Beside a highway lies grass outside the dense parts of town. A crash barrier only in the countryside:
 * in town it is a wide street with a pavement, and nobody fences that off. Every block gets this first.
 */
export function verge(extras: Extras, kerb: Poly, zone: number, pavement: number) {
  const wide = pavementOf(ROAD.highway, pavement);
  if (wide < 1) return;
  const n = kerb.x.length;
  const grass = !STONY.includes(zone);
  for (let i = 0; i < n; i++) {
    if (kerb.tag[i] !== ROAD.highway) continue;
    const j = (i + 1) % n;
    const [ax, ay] = [kerb.x[i] as number, kerb.y[i] as number];
    const [ex, ey] = [(kerb.x[j] as number) - ax, (kerb.y[j] as number) - ay];
    const len = Math.sqrt(ex * ex + ey * ey);
    // It stops where the pavement of another street begins.
    const from = kerb.tag[(i - 1 + n) % n] === ROAD.highway ? 0 : wide * 1.5;
    const to = len - (kerb.tag[j] === ROAD.highway ? 0 : wide * 1.5);
    if (to - from < 1) continue;
    const at = (along: number, off: number): Point => [
      ax + (ex * along - ey * off) / len,
      ay + (ey * along + ex * off) / len,
    ];
    if (grass) extras.path([at(from, 0), at(to, 0), at(to, wide), at(from, wide)], PATH.clearing);
    if (ZONES[zone] !== "countryside") continue;
    extras.stroke([at(from, wide * 0.3), at(to, wide * 0.3)], false, 0.22, PATH.picket);
  }
}
