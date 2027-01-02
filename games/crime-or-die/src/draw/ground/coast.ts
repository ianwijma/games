/** The edge of an island as triangles: beach, quay, cliff and shallow water. */
import { coastRoadAt } from "../../map/coastroad";
import type { Coast } from "../../map/types";
import { Packer } from "../gl";
import { SURFACE } from "../surfaces";
import { NO_ZONE, triangle } from "./triangles";

/** Width of the pavement along the beach, in metres. */
export const PROMENADE = 5;

const minus = (a: [number, number], b: [number, number]): [number, number] => [
  a[0] - b[0],
  a[1] - b[1],
];

/**
 * Per kind of shore, in the order of `SHORE`: the ground behind the sand and rock, what covers the
 * drop to the water, how far out the water stays shallow, and how clearly you see that.
 */
export const SHORE_LOOK: {
  back: number;
  face: number;
  shallow: number;
  clear: number;
  foam: number;
}[] = [
  { back: SURFACE.grass, face: SURFACE.rock, shallow: 42, clear: 215, foam: 5 },
  { back: SURFACE.grass, face: SURFACE.rock, shallow: 95, clear: 245, foam: 6 },
  { back: SURFACE.quay, face: SURFACE.wall, shallow: 14, clear: 60, foam: 0 },
  { back: SURFACE.pavement, face: SURFACE.wall, shallow: 22, clear: 130, foam: 2 },
  { back: SURFACE.grass, face: SURFACE.cliff, shallow: 28, clear: 170, foam: 8 },
  { back: SURFACE.grass, face: SURFACE.rock, shallow: 30, clear: 160, foam: 5 },
  { back: SURFACE.reeds, face: SURFACE.mud, shallow: 70, clear: 200, foam: 0 },
  // Try-out of task 12: no water here.
  { back: SURFACE.grass, face: SURFACE.grass, shallow: 0, clear: 0, foam: 0 },
];

/** The island before anything is built: the water's edge and one big slab of asphalt. */
export function coastMesh(coast: Coast): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  const n = coast.shoreKind.length;
  const at = (a: Float32Array, i: number) => a[i] as number;
  const { shore, city, sand, rock, drop } = coast;
  const [mx, my] = [coast.x, coast.y];
  const look = (i: number) => SHORE_LOOK[coast.shoreKind[i] as number] as (typeof SHORE_LOOK)[0];
  /** A spot at point i, so many metres from the water inland. Less than 0 is out at sea. */
  const spot = (i: number, inland: number): [number, number] => {
    const [x, y] = [at(shore, i * 2), at(shore, i * 2 + 1)];
    const [ex, ey] = [at(city, i * 2) - x, at(city, i * 2 + 1) - y];
    const d = Math.hypot(ex, ey) || 1;
    const t = Math.min(inland, d) / d;
    return [x + ex * t, y + ey * t];
  };
  const out2sea = (i: number, m: number): [number, number] => {
    const [x, y] = [at(shore, i * 2), at(shore, i * 2 + 1)];
    const d = Math.hypot(x - mx, y - my) || 1;
    return [x + ((x - mx) / d) * m, y + ((y - my) / d) * m];
  };
  type Side = (i: number) => [number, number];
  const strip = (
    from: Side,
    to: Side,
    surface: (i: number) => number,
    alpha: (i: number) => [number, number] = () => [255, 255],
    deep: (i: number) => [number, number] = () => [0, 0],
  ) => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const s = surface(i);
      if (s < 0) continue;
      const [a, b] = [alpha(i), alpha(j)];
      const [p, q] = [deep(i), deep(j)];
      const corners = [
        [...from(i), a[0], p[0]],
        [...from(j), b[0], q[0]],
        [...to(j), b[1], q[1]],
        [...to(i), a[1], p[1]],
      ] as [number, number, number, number][];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [x, y, see, down] = corners[k] as [number, number, number, number];
        out.f(x, y);
        out.b(s, NO_ZONE, Math.round(see), Math.min(255, Math.round(down * 4)));
      }
    }
  };
  // Kinds run into each other over a few points, or the water would show a seam.
  const soft = (pick: (i: number) => number, reach: number) => {
    const from = Array.from({ length: n }, (_, i) => pick(i));
    return from.map((_, i) => {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += from[(i + k + n) % n] as number;
      return sum / (reach * 2 + 1);
    });
  };
  const shallow = soft((i) => look(i).shallow, 7);
  const clear = soft((i) => look(i).clear, 7);
  const foam = soft((i) => look(i).foam, 3);
  const of = (list: number[], i: number) => list[i] as number;
  const edge: Side = (i) => spot(i, 0);
  const below = (i: number): number => at(drop, i);
  // Try-out of task 12: the land round a town, as one big meadow. In the real thing its own pieces are drawn there.
  if (coast.field) {
    strip(
      edge,
      (i) => out2sea(i, 9000),
      () => SURFACE.meadow,
    );
  }

  strip(
    edge,
    (i) => out2sea(i, of(shallow, i)),
    () => SURFACE.shallow,
    (i) => [of(clear, i), of(clear, i) * 0.4],
  );
  strip(
    (i) => out2sea(i, of(shallow, i)),
    (i) => out2sea(i, of(shallow, i) * 3.4),
    () => SURFACE.shallow,
    (i) => [of(clear, i) * 0.4, 0],
  );
  strip(
    edge,
    (i) => out2sea(i, of(foam, i)),
    (i) => (of(foam, i) > 0.5 ? SURFACE.foam : -1),
    () => [235, 0],
    (i) => [below(i), below(i)],
  );
  // The shadow of high ground on the water, on the side away from the sun.
  const SUN = [0.55, 0.65];
  const shaded = (i: number): number => {
    const [x, y] = [at(shore, i * 2) - mx, at(shore, i * 2 + 1) - my];
    const d = Math.hypot(x, y) || 1;
    return Math.max(0, (x * (SUN[0] as number) + y * (SUN[1] as number)) / d) * at(drop, i);
  };
  strip(
    edge,
    (i) => {
      const [x, y] = spot(i, 0);
      const long = at(drop, i) * 0.9;
      return [x + (SUN[0] as number) * long, y + (SUN[1] as number) * long];
    },
    (i) => (shaded(i) > 1.2 ? SURFACE.shade : -1),
    () => [105, 105],
  );
  // What covers the drop: a slope of rock, or a straight wall when there is no rock.
  const wallTop = (i: number) => at(sand, i) + at(rock, i);
  strip(
    (i) => spot(i, at(sand, i)),
    (i) => spot(i, wallTop(i)),
    (i) => (at(drop, i) > 0.2 || at(rock, i) > 0.5 ? look(i).face : -1),
    undefined,
    (i) => [below(i), 0],
  );
  const beach = (i: number) => (at(sand, i) > 0.3 || at(sand, (i + 1) % n) > 0.3 ? 1 : 0);
  const mud = (i: number) => look(i).face === SURFACE.mud;
  strip(
    edge,
    (i) => spot(i, at(sand, i)),
    (i) => (beach(i) ? (mud(i) ? SURFACE.mud : SURFACE.sand) : -1),
    undefined,
    (i) => [below(i), below(i)],
  );
  strip(
    edge,
    (i) => spot(i, Math.min(5, at(sand, i) * 0.4)),
    (i) => (beach(i) && !mud(i) ? SURFACE.wet : -1),
    () => [255, 150],
    (i) => [below(i), below(i)],
  );
  const road: Side = (i) => [at(city, i * 2), at(city, i * 2 + 1)];
  // Behind it lies grass, or the concrete of the port. Marsh and paving lie on top of the grass, and
  // end little by little: marsh in loose clumps, paving in a curve towards the road.
  let round = 0;
  for (let i = 0; i < n; i++) round += Math.hypot(...minus(road(i), road((i + 1) % n)));
  const back = (s: number, metres: number) =>
    soft((i) => (look(i).back === s ? 1 : 0), Math.max(1, Math.round((metres * n) / round)));
  const [marsh, paved] = [back(SURFACE.reeds, 45), back(SURFACE.pavement, 75)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const top: Side = (i) => spot(i, wallTop(i));
  strip(top, road, (i) => (look(i).back === SURFACE.quay ? SURFACE.quay : SURFACE.grass));
  strip(
    top,
    road,
    (i) =>
      of(marsh, i) + of(marsh, (i + 1) % n) > 0 && look(i).back !== SURFACE.quay
        ? SURFACE.reeds
        : -1,
    (i) => [of(marsh, i) * 255, of(marsh, i) * 255],
  );
  strip(
    (i) => {
      const [[ax, ay], [bx, by]] = [top(i), road(i)];
      const t = ease(Math.max(0, of(paved, i) * 2 - 1));
      return [bx + (ax - bx) * t, by + (ay - by) * t];
    },
    road,
    (i) => (of(paved, i) + of(paved, (i + 1) % n) > 0 ? SURFACE.pavement : -1),
  );
  // A promenade next to the coast road.
  const wide = (i: number) => {
    const [x, y] = road(i);
    const d = Math.hypot(at(shore, i * 2) - x, at(shore, i * 2 + 1) - y);
    return spot(i, Math.max(wallTop(i), d - PROMENADE));
  };
  const hasRoad = coastRoadAt(coast);
  strip(wide, road, (i) => (hasRoad(i) && hasRoad((i + 1) % n) ? SURFACE.pavement : -1));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    triangle(
      out,
      mx,
      my,
      at(city, i * 2),
      at(city, i * 2 + 1),
      at(city, j * 2),
      at(city, j * 2 + 1),
      SURFACE.asphalt,
      NO_ZONE,
    );
  }
  return out.done();
}
