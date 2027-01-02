/** One floor of a car park building as you see it when you are on it: whatever lies above is left out. */
import { parkedIn } from "../drive/parked";
import { middleNear } from "../map/middle";
import { EDGE, type Garage } from "../shops/garages";
import { CONCRETE, DARK, YELLOW } from "./palette";
import { canWrite, dotsOf } from "./signs";
import { type Colour, PATTERN, Solids } from "./solids";
import { drawVehicle } from "./vehicles";

const FLOOR: Colour = [92, 88, 100];
const LINE: Colour = [206, 202, 210];
const WALL: Colour = [150, 144, 156];

/** Which floor to show for somebody at a spot. On a ramp that is the one it starts from, up to its end. */
export function shownFloor(g: Garage, x: number, y: number, h: number): number {
  const [a, b] = g.toPlan(x, y);
  if (b < g.strip || a <= g.a0 || a >= g.a1) return g.floorAt(h);
  return Math.max(0, Math.min(g.floors, Math.floor(h / g.storey + 0.005)));
}

/** How much of the next floor to show for somebody on a ramp: none at the foot, all of it near the top. */
export function nextFloor(g: Garage, x: number, y: number, h: number): number {
  const [a, b] = g.toPlan(x, y);
  if (b < g.strip || a <= g.a0 || a >= g.a1) return 0;
  const part = h / g.storey - Math.floor(h / g.storey + 0.005);
  const t = Math.max(0, Math.min(1, (part - 0.25) / 0.5));
  return t * t * (3 - 2 * t);
}

/** What stays dry below its roof. */
export const roofOf = (g: Garage | undefined) => (g ? roofOver(g.house) : null);
/** The same for any building, from the corner on the left of its front. */
export function roofOver({ x, y, ux, uy, width: wide, depth: deep }: Garage["house"]) {
  const [a, b] = [-wide / 2, -deep / 2];
  return { x: x + a * ux - b * uy, y: y + a * uy + b * ux, ux, uy, wide, deep };
}

/** The ramp up from a floor, or on the roof the one that leads down: one lane each way. */
export function rampSolids(g: Garage, floor: number, ground: number): Solids {
  const s = new Solids(() => ground, middleNear(g.house.x, g.house.y));
  const { ux, uy, depth: d } = g.house;
  const { a0, a1, strip, storey, floors } = g;
  const [x, y] = g.toMap(0, 0);
  const o = () => s.at(x, y, ux, uy, floor * storey);
  const mid = strip + (d - EDGE - strip) / 2;
  const wide = d - EDGE - strip;
  const [z0, z1] = floor === floors ? [-storey, 0] : [0, storey];
  const rise = (z1 - z0) / (a1 - a0);
  o().beam([a0, mid, z0 - 0.15], [a1, mid, z1 - 0.15], wide, [112, 106, 118], PATTERN.plain, 0.3);
  const line = (from: number, to: number, b: number, thick: number, colour: Colour) => {
    const z = (a: number) => z0 + (a - a0) * rise + 0.05;
    o().beam([from, b, z(from)], [to, b, z(to)], thick, colour, PATTERN.plain, 0.05);
  };
  // Up on the right, down on the other side, with dashes in between.
  for (let a = a0 + 0.6; a < a1 - 1.2; a += 2.6) line(a, a + 1.4, mid, 0.14, LINE);
  for (const b of [strip + 0.45, d - EDGE - 0.35]) line(a0, a1, b, 0.12, YELLOW);
  for (const way of [1, -1]) {
    const lane = mid - (way * wide) / 4;
    for (let k = 0; k < 3; k++) {
      const a = a0 + ((a1 - a0) * (k + 0.5)) / 3;
      const z = (p: number) => z0 + (p - a0) * rise + 0.08;
      const [p, q] = [a - way * 0.8, a + way * 0.4];
      for (const side of [-1, 1]) {
        const [from, to] = [
          [p, lane + side * 0.95, z(p)],
          [q, lane, z(q)],
        ] as const;
        o().beam(from, to, 0.28, way > 0 ? YELLOW : LINE, PATTERN.plain, 0.06);
      }
    }
  }
  return s;
}

/** One floor, without its ramp. */
export function garageSolids(
  g: Garage,
  floor: number,
  ground: number,
  taken: ReadonlySet<string>,
  rich = false,
): Solids {
  const s = new Solids(() => ground, middleNear(g.house.x, g.house.y));
  const { width: w, depth: d, ux, uy } = g.house;
  const { a0, a1, strip, storey, floors, door } = g;
  const h = floor * storey;
  const at = (a: number, b: number, turn = 0) => {
    const [x, y] = g.toMap(a, b);
    const [c, n] = [Math.cos(turn), Math.sin(turn)];
    return s.at(x, y, ux * c - uy * n, uy * c + ux * n, h);
  };
  const o = () => at(0, 0);
  const slab: [number, number] = [-0.3, 0.02];
  // The floor, with the strip of the ramps left open.
  o().box([0, w], [0, strip], slab, FLOOR);
  o().box([0, a0], [strip, d], slab, FLOOR);
  o().box([a1, w], [strip, d], slab, FLOOR);
  const top = floor === floors;

  // Places with their lines.
  const from = (w - Math.floor((w - 2 * a0) / 2.7) * 2.7) / 2;
  const count = Math.floor((w - 2 * a0) / 2.7);
  for (const { b, inward } of g.rows) {
    const back = inward ? b + 5 : b;
    for (let k = 0; k <= count; k++) {
      const a = from + k * 2.7;
      o().box([a - 0.06, a + 0.06], [b, b + 5], [0.02, 0.04], LINE);
      // Columns where two rows meet, with a yellow foot.
      if (k % 4 !== 0 || top || back < 1) continue;
      o().box([a - 0.25, a + 0.25], [back - 0.25, back + 0.25], [0.02, 0.9], YELLOW);
      o().box([a - 0.22, a + 0.22], [back - 0.22, back + 0.22], [0.9, 2.5], CONCRETE);
    }
  }
  // Lamps over the lanes. On the roof they stand on poles.
  for (let r = 0; r < g.rows.length; r += 2) {
    const lane = (g.rows[r]?.b ?? 0) + 8;
    for (let a = 10; a < w - 6; a += 13) {
      if (top) {
        o().box([a - 0.09, a + 0.09], [lane - 3.1, lane - 2.9], [0, 3.6], DARK);
        o().box(
          [a - 0.4, a + 0.4],
          [lane - 3.2, lane - 2.8],
          [3.6, 3.72],
          [255, 226, 170],
          PATTERN.light,
        );
      } else
        o().box(
          [a - 0.8, a + 0.8],
          [lane - 0.08, lane + 0.08],
          [0.03, 0.05],
          [226, 230, 210],
          PATTERN.light,
        );
    }
  }

  // The walls: high on the ground floor, low above it.
  const high = floor === 0 ? 2.6 : 1.1;
  const wall = (p: [number, number], q: [number, number], up = high) => {
    o().box(p, q, [-0.3, up], WALL);
    o().box(p, q, [up, up + 0.05], [186, 180, 190]);
  };
  if (floor === 0) {
    wall([door[1], w], [0, EDGE]);
    wall([0, door[0]], [0, EDGE]);
    // The way out, in light on the floor.
    o().box([door[0], door[1]], [0, 0.35], [0.03, 0.06], [255, 214, 90], PATTERN.light);
  } else wall([0, w], [0, EDGE]);
  wall([0, w], [d - EDGE, d]);
  wall([0, EDGE], [0, d]);
  wall([w - EDGE, w], [0, d]);
  wall([a0, a1], [strip - 0.2, strip + 0.2], 1.1);
  if (floor === 0) wall([a1 - 0.2, a1 + 0.2], [strip, d], 1.1);
  if (top) wall([a0 - 0.2, a0 + 0.2], [strip, d], 1.1);

  // The number of the floor, big on the ground in the lane at the end.
  const word = `P${floor + 1}`;
  if (canWrite(word)) {
    const rows = dotsOf(word);
    const across = Math.max(...rows.map((r) => r.length));
    // The right way up for who looks at the screen.
    const turn = Math.abs(ux) > 0.3 ? (ux < 0 ? Math.PI : 0) : uy < 0 ? Math.PI : 0;
    const spot = at(3.4, d / 2, turn);
    rows.forEach((row, j) => {
      for (const run of row.matchAll(/#+/g)) {
        const a = (run.index - across / 2) * 0.42;
        const b = (j - rows.length / 2) * 0.55;
        spot.box([a, a + run[0].length * 0.42], [b, b + 0.55], [0.02, 0.05], YELLOW);
      }
    });
  }

  for (const bay of g.bays) {
    if (bay.floor !== floor || taken.has(bay.key)) continue;
    const { vehicle, colour } = parkedIn(g.zone, bay.dice);
    const own = at(bay.a, bay.b, bay.inward ? Math.PI / 2 : -Math.PI / 2);
    drawVehicle(own, vehicle, { colour, dice: bay.dice, plain: !rich });
  }
  return s;
}
