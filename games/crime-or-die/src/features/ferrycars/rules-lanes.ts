/**
 * The ways of the cars of the game that take the ferry (row 496): off the road into the lanes of a landing, up the ramp to a place on
 * its deck, and on the other side off again and back into the traffic. Everything here is in metres to the right for who looks at the
 * sea, and metres from the shore, as in `ferryLanding` in `map/quays/ferries.ts`. Who drives them: `features/ferrycars/`. No screen.
 */
import type { Point } from "../../map/extras";
import { APRON, QUEUE } from "../../map/quays/ferries";
import type { Landing } from "../../map/quays/kinds";
import { CRAFT, RAMP } from "../../traffic/ferries";
import type { Flow } from "../../traffic/flow";
import type { Lane } from "../../traffic/lanes";
import { Line, rounded } from "../../traffic/line";

/** Which of the two lanes that they use, and how many stand before them. */
export interface Slot {
  lane: 0 | 1;
  row: 0 | 1 | 2;
}
export const SLOTS: readonly Slot[] = [0, 1, 2].flatMap((row) =>
  [0, 1].map((lane) => ({ lane, row }) as Slot),
);
/** Metres from one car to the next, waiting and on deck. */
export const APART = 6.4;
/** From the shore to where the ship begins, and to its middle. The ramp lies before that. */
const EDGE = APRON + 1;
const MIDDLE = EDGE + CRAFT.long / 2;
const FOOT = EDGE - RAMP.long;
/** From the middle of the deck to the first car of a lane. Before it is room for two more. */
const FIRST = 12.8;

/** On the map, from metres to the right and from the shore. */
export function onLanding(l: Landing, right: number, out: number): Point {
  const d = out - APRON;
  return [l.x + l.dx * d - l.dy * right, l.y + l.dy * d + l.dx * right];
}
/** And back. */
export function atLanding(l: Landing, x: number, y: number): [right: number, out: number] {
  const [ex, ey] = [x - l.x, y - l.y];
  return [ey * l.dx - ex * l.dy, ex * l.dx + ey * l.dy + APRON];
}
/** Where on the deck the car of a slot stands when it sails to this landing: `a` towards the second one, `b` to the right of that. */
export function placeOf({ lane, row }: Slot, to: 0 | 1): { a: number; b: number } {
  const way = to === 1 ? 1 : -1;
  return { a: way * (FIRST - APART * row), b: way * (QUEUE.to[lane] as number) };
}

/** The road before a landing: the lane at its side, where they leave that and where they come back on it. */
export interface Gateway {
  lane: Lane;
  out: number;
  back: number;
  /** Per slot, from the road to the deck. `waits`: where it waits, `foot`: right before the ramp, `parks`: on board. In metres along it. */
  on: { slot: Slot; line: Line; waits: number; foot: number; parks: number }[];
  /** Per lane, from the far end of the deck to the road. `looks`: where it waits for a gap. `clear`: past those who wait. */
  off: { line: Line; looks: number; clear: number }[];
}

/** The same line with a point every metre and a half, so it can go up a ramp. */
function sloped(l: Landing, points: Point[], room: number): Line {
  const bent = rounded(
    points.map((p) => p[0]),
    points.map((p) => p[1]),
    room,
  );
  const many = Math.max(2, Math.ceil(bent.long / 1.5));
  const [x, y, high]: [number[], number[], number[]] = [[], [], []];
  for (let k = 0; k <= many; k++) {
    const p = bent.locate((bent.long * k) / many, { x: 0, y: 0 });
    const out = atLanding(l, p.x, p.y)[1];
    x.push(p.x);
    y.push(p.y);
    high.push(CRAFT.deck * Math.min(1, Math.max(0, (out - FOOT) / RAMP.long)));
  }
  return new Line(x, y, undefined, high);
}

/** Null: its road is not close enough yet, or there is no lane at that side of it. */
export function gatewayOf(flow: Flow, l: Landing): Gateway | null {
  const gate = atLanding(l, ...l.gate)[1];
  let [lane, least] = [null as Lane | null, 40];
  for (const own of flow.lanesNear()) {
    const { s, off } = own.line.nearest(...l.gate);
    if (off >= least || s < 24 || s > own.line.long - 28) continue;
    const [tx, ty] = own.line.way(s);
    // The landing is on its right.
    if (tx * l.dy - ty * l.dx > 0.55) [lane, least] = [own, off];
  }
  if (!lane) return null;
  const { line } = lane;
  const spot = (s: number): Point => {
    const p = line.locate(s, { x: 0, y: 0 });
    return [p.x, p.y];
  };
  const beyond = gate - least;
  const meets = (right: number) => line.nearest(...onLanding(l, right, beyond)).s;
  const [into, from] = [meets(3.7), meets(-3.7)];
  const [out, back] = [into - 11, from + 11];
  if (out < 6 || back > line.long - 10) return null;
  const at = (right: number, d: number) => onLanding(l, right, d);
  const along = (own: Line, right: number, d: number) => own.nearest(...at(right, d)).s;
  // In the drive they keep to the right, and just before the lines they choose their lane.
  const fans = Math.min(-7, Math.max(gate + 7, -18));
  const on = SLOTS.map((slot) => {
    const [waits, ship] = [QUEUE.at[slot.lane] as number, QUEUE.to[slot.lane] as number];
    const parks = MIDDLE + FIRST - APART * slot.row;
    const own = sloped(
      l,
      [
        ...[spot(out), spot(into), at(3.7, gate + 5), at(3.7, fans), at(waits, fans + 9)],
        ...[at(waits, QUEUE.line + 1), at(ship, FOOT), at(ship, EDGE + 2), at(ship, parks + 8)],
      ],
      7,
    );
    const stops = QUEUE.line - 2.9 - APART * slot.row;
    const spots = { waits: along(own, waits, stops), foot: along(own, ship, FOOT - 3.5) };
    return { slot, line: own, ...spots, parks: along(own, ship, parks) };
  });
  const off = [0, 1].map((n) => {
    // They came in on the left for who drives, so on the right for who looks at the sea.
    const ship = -(QUEUE.to[n] as number);
    const own = sloped(
      l,
      [
        ...[at(ship, EDGE + CRAFT.long), at(ship, EDGE - 1), at(QUEUE.off, QUEUE.line + 3)],
        ...[at(-3.7, 0), at(-3.7, gate + 5), spot(from), spot(back)],
      ],
      7,
    );
    const looks = along(own, -3.7, gate + 4);
    return { line: own, looks, clear: along(own, QUEUE.off, QUEUE.line + 1) };
  });
  return { lane, out, back, on, off };
}
