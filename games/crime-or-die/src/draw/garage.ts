/** One floor of a car park building as you see it when you are on it: whatever lies above is left out. */
import { EDGE, type Garage } from "../play/garages";
import { CONCRETE, DARK, YELLOW } from "./palette";
import { parkedIn } from "./props";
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

/** What stays dry below its roof. */
export function roofOf(g: Garage | undefined) {
  if (!g) return null;
  const [x, y] = g.toMap(0, 0);
  const { ux, uy, width, depth } = g.house;
  return { x, y, ux, uy, wide: width, deep: depth };
}

export function garageSolids(
  g: Garage,
  floor: number,
  ground: number,
  taken: ReadonlySet<string>,
): Solids {
  const s = new Solids(() => ground);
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
  const mid = strip + (d - EDGE - strip) / 2;
  const wide = d - EDGE - strip;
  const top = floor === floors;
  // Up to the next floor, or on the roof down to the last one.
  const [z0, z1] = top ? [-storey, 0] : [0, storey];
  o().beam([a0, mid, z0 - 0.15], [a1, mid, z1 - 0.15], wide, [112, 106, 118], PATTERN.plain, 0.3);
  for (let k = 0; k < 4; k++) {
    // Arrows that point up.
    const t = (k + 0.5) / 4;
    const [a, z] = [a0 + (a1 - a0) * t, z0 + (z1 - z0) * t + 0.08];
    const rise = (z1 - z0) / (a1 - a0);
    for (const side of [-1, 1]) {
      const [p, q] = [a - 0.9, a + 0.5];
      o().beam(
        [p, mid + side * 1.3, z - 0.9 * rise],
        [q, mid, z + 0.5 * rise],
        0.34,
        YELLOW,
        PATTERN.plain,
        0.06,
      );
    }
  }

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
    drawVehicle(own, vehicle, { colour, dice: bay.dice, plain: true });
  }
  return s;
}
