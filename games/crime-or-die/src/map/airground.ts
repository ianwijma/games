/**
 * Fills the ground of an airport after its plan: runways, bent taxiways, concrete, terminal, planes,
 * hangars, and the road with its car parks. Everything is placed in `u` and `v`: see `Site`.
 */
import type { Box, Parts, Spot } from "./airplans/kinds";
import { onMap, onSite, type Raise } from "./airport";
import { type Stand, type Track, waysOf } from "./airroutes";
import { bendy, circle, type Extras, type Point, rounded } from "./extras";
import { clamp, cos, type Rng, sin, TAU } from "./num";
import type { Site } from "./onplan";
import { holds, inset, type Poly } from "./poly";
import { numberOf, type Settings } from "./settings";
import { type Gate, PARKING, PATH, SPORT, SPOT, type SpotName } from "./types";

/** A building or a car park on the ground: middle, size, and the direction of its front line. */
interface Placed {
  u: number;
  v: number;
  wide: number;
  deep: number;
  du: number;
  dv: number;
}
/** A line to drive along, before and after stretching the plan. */
interface Lane {
  drawn: readonly Spot[];
  by: number | undefined;
  at: Point[];
}

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const length = ([x, y]: Point): number => Math.sqrt(x * x + y * y);

/** The spot on a line from a to b that lies closest to p, as a part of it, and how far off p is. */
function onLine(p: readonly number[], a: readonly number[], b: readonly number[]) {
  const [ax, ay, bx, by, px, py] = [...a, ...b, ...p] as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const [ex, ey] = [bx - ax, by - ay];
  const t = clamp(((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1);
  const [dx, dy] = [ax + ex * t - px, ay + ey * t - py];
  return { t, off: Math.sqrt(dx * dx + dy * dy) };
}

/** A line without the parts at both ends that lie off the ground. */
function trimmed(points: Point[], solid: (u: number, v: number) => boolean): Point[] {
  const cutStart = (line: Point[]): Point[] => {
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i] as Point, line[i + 1] as Point];
      const steps = Math.max(1, Math.ceil(length(minus(b, a)) / 1.5));
      for (let k = 0; k < steps; k++) {
        const p: Point = [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps];
        if (solid(...p)) return [p, ...line.slice(i + 1)];
      }
    }
    return line;
  };
  return cutStart(cutStart(points).reverse()).reverse();
}

/** The same line, so many metres longer at both ends. */
function longer(points: Point[], by: number): Point[] {
  const more = (end: Point, before: Point): Point => {
    const d = minus(end, before);
    const far = length(d) || 1;
    return [end[0] + (d[0] / far) * by, end[1] + (d[1] / far) * by];
  };
  const n = points.length;
  if (n < 2) return points;
  return [
    more(points[0] as Point, points[1] as Point),
    ...points.slice(1, -1),
    more(points[n - 1] as Point, points[n - 2] as Point),
  ];
}

export function layAirport(
  settings: Settings,
  out: Extras,
  site: Site,
  land: Poly,
  raise: Raise,
  rng: Rng,
) {
  const life = numberOf(settings, "airport-life") / 100;
  const { plan } = site;
  const small = plan.small === true;
  const [TAXI, SHOULDER, BEND] = small ? [5, 0, 25] : [10, 5, 48];
  /** Everything on the plan, and by how much it moves. */
  const groups: { parts: Parts; by: number | undefined }[] = [
    { parts: plan, by: undefined },
    ...(plan.moving ?? []).map((parts) => ({ parts, by: parts.by })),
  ];

  const at = (u: number, v: number): Point => onMap(site, u, v);
  const turned = (du: number, dv: number): Point => [
    site.ux * du - site.uy * dv,
    site.uy * du + site.ux * dv,
  ];
  const strip = plan.strip?.land.map((p) => at(...onSite(site, p)));
  const island: Poly | null = strip
    ? { x: strip.map((p) => p[0]), y: strip.map((p) => p[1]), tag: strip.map(() => 0) }
    : null;
  const solid = (u: number, v: number): boolean => {
    const p = at(u, v);
    return holds(land, ...p) || (island !== null && holds(island, ...p));
  };
  const free = (u: number, v: number, r: number): boolean =>
    [-1, 1].every((s) => solid(u + s * r, v) && solid(u, v + s * r));
  const put = (name: SpotName, u: number, v: number, du = 1, dv = 0, r = 2): boolean => {
    if (!free(u, v, r)) return false;
    out.spot(SPOT[name], ...at(u, v), ...turned(du, dv));
    return true;
  };
  const map = (points: Point[]): Point[] => points.map(([u, v]) => at(u, v));
  const shape = (points: Point[], kind: number) => out.path(map(points), kind);
  const line = (points: Point[], half: number, kind: number) =>
    out.stroke(map(points), false, half, kind);

  /** Every box of one sort, on its place. `flip`: its front looks the other way. */
  const boxes = (of: (p: Parts) => readonly Box[] | undefined, flip = false): Placed[] =>
    groups.flatMap(({ parts, by }) =>
      (of(parts) ?? []).map(([x, y, wide, deep, turn = 0]) => {
        const [u, v] = onSite(site, [x, y], by);
        const a = (turn / 360) * TAU;
        const s = flip ? -1 : 1;
        // In a plan that is the other way round the front still looks at the same thing.
        return { u, v, wide, deep, du: cos(a) * s, dv: sin(a) * s * site.mirror };
      }),
    );
  /** The direction the front of a box looks in. */
  const ahead = (b: Placed): Point => [b.dv, -b.du];
  const corners = (b: Placed, more = 0): Point[] => {
    const [w, d] = [b.wide / 2 + more, b.deep / 2 + more];
    return (
      [
        [-w, -d],
        [w, -d],
        [w, d],
        [-w, d],
      ] as const
    ).map(([s, t]): Point => [b.u + b.du * s - b.dv * t, b.v + b.dv * s + b.du * t]);
  };
  const lines = (of: (p: Parts) => readonly (readonly Spot[])[] | undefined): Point[][] =>
    groups.flatMap(({ parts, by }) =>
      (of(parts) ?? []).map((l) => l.map((p) => onSite(site, p, by))),
    );

  // --- Where planes drive ---

  const runways = plan.runways.map((r) => ({
    ...r,
    a: onSite(site, r.from),
    b: onSite(site, r.to),
  }));
  const taxi: Lane[] = groups.flatMap(({ parts, by }) =>
    [...(parts.ways ?? []), ...(parts.lanes ?? [])].map((drawn) => ({
      drawn,
      by,
      at: drawn.map((p) => onSite(site, p, by)),
    })),
  );
  /** Where the end of a lane meets another one, or a runway: the line it meets, and the way in. */
  const joints: { p: Point; way: Point; back: number; a: Point; b: Point; runway: boolean }[] = [];
  for (const lane of taxi) {
    const n = lane.drawn.length;
    for (const [end, next] of [
      [0, 1],
      [n - 1, n - 2],
    ] as const) {
      const drawn = lane.drawn[end] as Spot;
      const hosts = [
        ...taxi.flatMap((o) =>
          o === lane
            ? []
            : o.drawn.slice(1).map((_, i) => ({
                from: o.drawn[i] as Spot,
                to: o.drawn[i + 1] as Spot,
                a: o.at[i] as Point,
                b: o.at[i + 1] as Point,
                runway: false,
              })),
        ),
        ...runways
          .filter((r) => !r.grass)
          .map((r) => ({ from: r.from, to: r.to, a: r.a, b: r.b, runway: true })),
      ];
      const host = hosts.find((h) => onLine(drawn, h.from, h.to).off < 3.5);
      if (!host) continue;
      const p = lane.at[end] as Point;
      // Parts of a stretched plan do not all move as far. Then the end slides along until it fits.
      const [, rise] = minus(host.b, host.a);
      if (onLine(p, host.a, host.b).off > 1 && Math.abs(rise) > 1) {
        const t = clamp((p[1] - host.a[1]) / rise, 0, 1);
        p[0] = host.a[0] + (host.b[0] - host.a[0]) * t;
      }
      const [ex, ey] = minus(p, lane.at[next] as Point);
      const back = length([ex, ey]) || 1;
      joints.push({
        p,
        way: [ex / back, ey / back],
        back,
        a: host.a,
        b: host.b,
        runway: host.runway,
      });
    }
  }
  const bends = taxi.map((l) => bendy(l.at, BEND));
  // Every corner opens like a trumpet: a bend to the left and one to the right.
  const horns = joints.flatMap(({ p, way, back, a, b }) => {
    const whole = minus(b, a);
    const long = length(whole) || 1;
    return [-1, 1].flatMap((s) => {
      const d: Point = [(whole[0] / long) * s, (whole[1] / long) * s];
      const room = Math.min(70, length(minus(s > 0 ? b : a, p)));
      // No plane turns back on itself.
      if (room < 24 || way[0] * d[0] + way[1] * d[1] < -0.35) return [];
      const from = Math.min(70, back * 0.95);
      const ends: Point[] = [
        [p[0] - way[0] * from, p[1] - way[1] * from],
        p,
        [p[0] + d[0] * room, p[1] + d[1] * room],
      ];
      return [bendy(ends, BEND * 0.94)];
    });
  });

  // --- The ground ---

  // A road for service cars, just inside the fence.
  const ring = inset(land, () => 7);
  if (ring.x.length > 2) {
    const points = ring.x.map((x, i): Point => [x, ring.y[i] as number]);
    out.stroke(points, true, 2.6, PATH.lot);
  }
  if (strip) {
    const middle = strip.reduce((m, p): Point => [m[0] + p[0], m[1] + p[1]], [0, 0] as Point);
    const [mx, my] = [middle[0] / strip.length, middle[1] / strip.length];
    // Loose rock all round, and grass on top.
    out.deck(
      strip.map(([x, y]): Point => {
        const far = length([x - mx, y - my]) || 1;
        return [x + ((x - mx) / far) * 13, y + ((y - my) / far) * 13];
      }),
      PATH.rock,
    );
    out.path(strip, PATH.grass);
    const [su, sv] = [strip.map((p) => p[0]), strip.map((p) => p[1])];
    out.stroke(
      su.map((x, i): Point => [mx + (x - mx) * 0.985, my + ((sv[i] as number) - my) * 0.985]),
      true,
      2.6,
      PATH.lot,
    );
  }
  for (const r of runways) if (r.grass) line([r.a, r.b], r.wide / 2, PATH.clearing);
  for (const p of lines((q) => q.aprons)) shape(rounded(p, 12), PATH.quay);
  // The road first: where it meets a taxiway it goes under it.
  const roads = lines((p) => p.roads).map((p) => trimmed(bendy(p, 30), solid));
  for (const p of roads) line(p, 8, PATH.paved);
  const parks = boxes((p) => p.carParks);
  for (const b of parks) shape(rounded(corners(b, 2), 5), PATH.lot);
  // Its asphalt runs on over the pavement of the road outside.
  for (const p of roads) line(longer(p, 5), 5.2, PATH.lot);
  if (SHOULDER > 0) {
    for (const p of [...bends, ...horns]) line(p, TAXI + SHOULDER, PATH.shoulder);
    for (const r of runways) {
      const [ex, ey] = minus(r.b, r.a);
      const long = length([ex, ey]) || 1;
      const [du, dv] = [(ex / long) * 60, (ey / long) * 60];
      const ends: Point[] = [
        [r.a[0] - du, r.a[1] - dv],
        [r.b[0] + du, r.b[1] + dv],
      ];
      line(ends, r.wide / 2 + 7, PATH.shoulder);
    }
  }
  for (const p of [...bends, ...horns]) line(p, TAXI, PATH.taxi);
  for (const p of [...bends, ...horns]) line(p, 0.36, PATH.marking);

  /** So many metres from every lane where planes drive. */
  const offLanes = (u: number, v: number, r: number): boolean =>
    taxi.every((l) =>
      l.at.slice(1).every((p, i) => onLine([u, v], l.at[i] as Point, p).off > TAXI + SHOULDER + r),
    );
  // The mouths of the tunnel: a wall across the road, on both sides of the taxiway.
  for (const p of roads) {
    for (let i = 0; i + 1 < p.length; i++) {
      const [a, b] = [p[i] as Point, p[i + 1] as Point];
      const [ex, ey] = minus(b, a);
      const far = length([ex, ey]) || 1;
      let under = false;
      for (let d = 0; d <= far; d += 2) {
        const [u, v] = [a[0] + (ex * d) / far, a[1] + (ey * d) / far];
        const now = !offLanes(u, v, 1);
        if (now !== under && d > 0) {
          const [nu, nv] = [(-ey / far) * 9.5, (ex / far) * 9.5];
          line(
            [
              [u - nu, v - nv],
              [u + nu, v + nv],
            ],
            0.9,
            PATH.wall,
          );
        }
        under = now;
      }
    }
  }
  const halls = boxes((p) => p.halls, true);

  // --- Buildings ---

  const buildings: Placed[] = [];
  /** So many metres from every building. */
  const offWalls = (u: number, v: number, r: number): boolean =>
    buildings.every((b) => {
      const [x, y] = [u - b.u, v - b.v];
      return (
        Math.abs(x * b.du + y * b.dv) > b.wide / 2 + r ||
        Math.abs(y * b.du - x * b.dv) > b.deep / 2 + r
      );
    });
  /** Not on a runway, a taxiway or a building, with `r` metres to spare. */
  const open = (u: number, v: number, r: number): boolean =>
    free(u, v, r) &&
    runways.every((q) => onLine([u, v], q.a, q.b).off > q.wide / 2 + r) &&
    offLanes(u, v, r) &&
    roads.every((p) => p.slice(1).every((q, i) => onLine([u, v], p[i] as Point, q).off > 6 + r)) &&
    offWalls(u, v, r);

  // --- Buildings ---

  const build = (b: Placed, high: number, design: string) => {
    buildings.push(b);
    if (corners(b, -1).every(([u, v]) => solid(u, v)))
      raise(...at(b.u, b.v), ...turned(b.du, b.dv), b.wide, b.deep, high, design);
  };
  for (const b of halls) build(b, small ? 7 : 15, small ? "warehouse" : "terminal");
  for (const { parts, by } of groups) {
    for (const [from, to] of parts.piers ?? []) {
      const [a, b] = [onSite(site, from, by), onSite(site, to, by)];
      const [ex, ey] = minus(b, a);
      const long = length([ex, ey]) || 1;
      const [u, v] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const bent = (parts.piers?.length ?? 0) > 5;
      // The pieces of a bent terminal touch each other on the outside.
      const pier = { u, v, wide: long + (bent ? 1 : 0), deep: bent ? 24 : 22 };
      build({ ...pier, du: ex / long, dv: ey / long }, 10, "concourse");
    }
    for (const [box, design, high] of parts.others ?? []) {
      const [b] = boxes((p) => (p === parts ? [box] : undefined), true);
      if (b) build(b, high, design);
    }
  }
  const towers = boxes((p) => p.towers);
  for (const b of towers) build(b, small ? 14 : 44, "control-tower");
  const hangars = boxes((p) => p.hangars);
  for (const b of hangars) build(b, small ? 7 : 15, "hangar");
  const cargo = boxes((p) => p.cargo);
  for (const b of cargo) build(b, 12, "distribution-hall");
  const fire = boxes((p) => p.fire);
  for (const b of fire) build(b, 8, "warehouse");
  for (const b of boxes((p) => p.garages, true)) build(b, 17, "parking-garage");

  // --- Runways ---

  for (const r of runways) {
    if (r.grass) continue;
    const [ex, ey] = minus(r.b, r.a);
    const long = length([ex, ey]) || 1;
    const [du, dv] = [ex / long, ey / long];
    const [u, v] = [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2];
    const field = (cu: number, cv: number, l: number, w: number, kind: number, s = 1) =>
      out.field(...at(cu, cv), ...turned(du * s, dv * s), l, w, kind);
    if (!small) {
      for (const s of [-1, 1]) {
        const far = (long / 2 + 30) * s;
        field(u + du * far, v + dv * far, 60, r.wide, SPORT.blast, -s);
      }
    }
    field(u, v, long, r.wide, SPORT.runway);
    for (let d = 0; d <= long; d += 60) {
      for (const s of [-1, 1]) {
        const off = (r.wide / 2 + 2) * s;
        const [lu, lv] = [r.a[0] + du * d - dv * off, r.a[1] + dv * d + du * off];
        const others = runways.filter((q) => q !== r && !q.grass);
        if (others.every((q) => onLine([lu, lv], q.a, q.b).off > q.wide / 2 + 3))
          put("runlight", lu, lv, 1, 0, 1);
      }
    }
  }

  // --- Planes ---

  /** Carts, stairs and a tanker round a parked plane. */
  const busy = (u: number, v: number) => {
    const things: [SpotName, number][] = [
      ["baggage", 0.6],
      ["stairs", 0.35],
      ["fueltruck", 0.3],
    ];
    for (const [name, often] of things) {
      if (rng.next() > often * Math.min(1.4, life)) continue;
      const [s, t] = [rng.next() < 0.5 ? -1 : 1, rng.next() < 0.5 ? -1 : 1];
      const [pu, pv] = [u + s * rng.range(9, 13), v + t * rng.range(9, 13)];
      put(name, pu, pv, rng.next() < 0.5 ? 1 : 0, 1);
    }
  };
  // A few stands stay free for the planes that come and go: see `traffic/planes.ts`.
  const stands: Stand[] = groups.flatMap(({ parts, by }) => [
    ...(parts.stands ?? []).map(([x, y, nose]): Stand => {
      const a = (nose / 360) * TAU;
      return { p: onSite(site, [x, y], by), d: [cos(a) * site.mirror, sin(a)] };
    }),
    ...(parts.rows ?? []).map(
      ([y, from, to]): Stand => ({
        p: onSite(site, [from + Math.floor((to - from) / 28) * 14, y], by),
        d: [0, 1],
      }),
    ),
  ]);
  const tracks: Track[] = [
    ...taxi.flatMap((l) =>
      l.at.slice(1).map((b, i): Track => ({ a: l.at[i] as Point, b, runway: -1 })),
    ),
    ...runways.flatMap((r, i): Track[] => (r.grass ? [] : [{ a: r.a, b: r.b, runway: i }])),
  ];
  // Over the water to a runway in the sea.
  const decks = (plan.strip?.bridges ?? []).map(
    (l): Track => ({ a: onSite(site, l[0] as Spot), b: onSite(site, l[1] as Spot), runway: -1 }),
  );
  tracks.push(...decks);
  const ways =
    life > 0
      ? waysOf(
          tracks,
          stands.filter(({ p }) => free(...p, small ? 6 : 18)),
          BEND,
        )
      : [];
  // Not all next to each other: every third one of the best.
  const chosen = ways.filter((_, i) => i % 3 === 0).slice(0, small ? 2 : 3);
  const kept = ({ p }: Stand) => chosen.some((w) => length(minus(w.stand.p, p)) < 4);
  const strip0 = chosen[0] && runways[chosen[0].runway];
  if (strip0 && chosen[0]) {
    const [a, b] = chosen[0].back ? [strip0.b, strip0.a] : [strip0.a, strip0.b];
    const flat = (points: Point[]) => Float32Array.from(points.flatMap(([u, v]) => at(u, v)));
    const [[ax, ay], [bx, by]] = [at(...a), at(...b)];
    const gates = chosen.map(({ stand: { p, d }, out: way, into }): Gate => {
      const [[x, y], [dx, dy]] = [at(...p), turned(...d)];
      return { x, y, dx, dy, out: flat(way), into: flat(into) };
    });
    const bridges = decks.map((d) => Float32Array.from([...at(...d.a), ...at(...d.b)]));
    out.airfields.push({ small, ax, ay, bx, by, gates, bridges });
  }
  for (const { parts, by } of groups) {
    for (const [x, y, nose] of parts.stands ?? []) {
      const [u, v] = onSite(site, [x, y], by);
      const a = (nose / 360) * TAU;
      const [du, dv] = [cos(a) * site.mirror, sin(a)];
      out.field(...at(u, v), ...turned(du, dv), 44, 44, SPORT.stand);
      if (kept({ p: [u, v], d: [du, dv] })) {
        // The arm waits for the next one.
        put("jetbridge", u + du * 23 + dv * 7, v + dv * 23 - du * 7, -du, -dv, 1);
        continue;
      }
      if (rng.next() > 0.76 * Math.min(1.25, life)) continue;
      if (!put("jet", u + du, v + dv, du, dv, 18)) continue;
      // From the wall to the door at the front.
      put("jetbridge", u + du * 22 + dv * 7, v + dv * 22 - du * 7, -du, -dv, 1);
      busy(u, v);
    }
    for (const [y, from, to] of parts.rows ?? []) {
      for (let x = from; x <= to; x += 14) {
        const [u, v] = onSite(site, [x, y], by);
        if (kept({ p: [u, v], d: [0, 1] })) continue;
        // Each a bit crooked.
        if (rng.next() < 0.75 * life) put("propplane", u + rng.range(-0.6, 0.6), v, 0, 1, 6);
      }
    }
  }
  for (const b of hangars) {
    const [fu, fv] = ahead(b);
    if (rng.next() < 0.6 * life) {
      const d = b.deep / 2 + 12;
      put("propplane", b.u + fu * d + b.du * rng.range(-9, 9), b.v + fv * d, fu, fv, 6);
    }
  }
  for (const b of cargo) {
    const [fu, fv] = ahead(b);
    for (let s = -b.wide / 2 + 6; s < b.wide / 2 - 3; s += 9) {
      const spot = (d: number): Point => [b.u + b.du * s + fu * d, b.v + b.dv * s + fv * d];
      if (rng.next() < 0.55 * life) put("truck", ...spot(-b.deep / 2 - 9), -fu, -fv, 5);
      if (rng.next() < 0.45 * life) put("container", ...spot(b.deep / 2 + 10), b.du, b.dv, 7);
    }
    if (rng.next() < 0.7 * life) {
      const d = b.deep / 2 + 42;
      put("jet", b.u + fu * d, b.v + fv * d, -fu, -fv, 20);
    }
  }
  if (life > 0 && chosen.length === 0) {
    // Without planes that move one is always about to leave, and one on the way there.
    const plane: SpotName = small ? "propplane" : "jet";
    const last = runways[runways.length - 1] as (typeof runways)[number];
    const [ex, ey] = minus(last.b, last.a);
    const long = length([ex, ey]) || 1;
    const start = small ? 22 : 60;
    put(
      plane,
      last.a[0] + (ex / long) * start,
      last.a[1] + (ey / long) * start,
      ex / long,
      ey / long,
      8,
    );
    let best = 0;
    let way: [Point, Point] | null = null;
    for (const l of taxi) {
      l.at.slice(1).forEach((p, i) => {
        const far = length(minus(p, l.at[i] as Point));
        if (far > best) [best, way] = [far, [l.at[i] as Point, p]];
      });
    }
    if (way && rng.next() < 0.85) {
      const [a, b] = way as [Point, Point];
      const t = rng.range(0.3, 0.6);
      const d = minus(b, a);
      put(plane, a[0] + d[0] * t, a[1] + d[1] * t, d[0] / best, d[1] / best, 8);
    }
  }

  // --- What stands loose on the field ---

  // Helicopters on their own pads, near the fire station.
  const base = fire[0] ?? hangars[0];
  let pads = 0;
  if (base) {
    for (let k = 0; k < 40 && pads < 3; k++) {
      const a = (k * 0.618034 - Math.floor(k * 0.618034)) * TAU;
      const [u, v] = [base.u + cos(a) * (44 + k * 2), base.v + sin(a) * (44 + k * 2)];
      if (!open(u, v, 13)) continue;
      shape(circle(u, v, 11, 16), PATH.quay);
      buildings.push({ u, v, wide: 22, deep: 22, du: 1, dv: 0 });
      if (rng.next() < 0.75 * life) put("heli", u, v, cos(a), sin(a), 8);
      pads++;
    }
  }
  const fuel = groups.flatMap(({ parts, by }) =>
    (parts.fuel ?? []).map((p) => onSite(site, p, by)),
  );
  const tank = small ? 6 : 15;
  for (const [u, v] of fuel) {
    shape(circle(u, v, tank * 0.98, 14), PATH.soil);
    put(small ? "tank" : "bigtank", u, v, 1, 0, tank * 0.8);
  }
  const main = runways[runways.length - 1] as (typeof runways)[number];
  for (const [name, r, from] of [
    ["windsock", 6, 0.3],
    ["radar", 9, 0.72],
  ] as const) {
    for (let k = 0; k < 30; k++) {
      const t = from + (k % 6) * 0.05;
      const [ex, ey] = minus(main.b, main.a);
      const far = length([ex, ey]) || 1;
      const off = 34 + Math.floor(k / 6) * 14;
      const s = ex > 0 ? 1 : -1;
      const u = main.a[0] + ex * t - (ey / far) * off * s;
      const v = main.a[1] + ey * t + (ex / far) * off * s;
      if (!open(u, v, r)) continue;
      put(name, u, v, 1, 0, 3);
      break;
    }
  }
  for (const p of lines((q) => q.aprons)) {
    const mean = (k: 0 | 1) => p.reduce((sum, q) => sum + q[k], 0) / p.length;
    for (const q of p) {
      const [ex, ey] = [mean(0) - q[0], mean(1) - q[1]];
      const far = length([ex, ey]) || 1;
      const [u, v] = [q[0] + (ex / far) * 7, q[1] + (ey / far) * 7];
      if (open(u, v, 3)) put("mast", u, v, 1, 0, 1);
    }
  }

  // --- Cars ---

  for (const b of parks) {
    const places = Math.floor((b.wide - 5) / PARKING.wide);
    const rows = Math.floor((b.deep - 2) / PARKING.row);
    if (places < 2 || rows < 1) continue;
    const [w, d] = [places * PARKING.wide, rows * PARKING.row];
    out.field(...at(b.u, b.v), ...turned(b.du, b.dv), w, d, SPORT.parking);
    const full = rng.range(0.45, 0.85);
    const spot = (s: number, t: number): Point => [
      b.u + b.du * s - b.dv * t,
      b.v + b.dv * s + b.du * t,
    ];
    for (let r = 0; r < rows; r++) {
      const top = r * PARKING.row - d / 2;
      for (let k = 0; k < places; k++) {
        const s = (k + 0.5) * PARKING.wide - w / 2;
        for (const t of [PARKING.place / 2, PARKING.row - PARKING.place / 2]) {
          if (rng.next() > full) continue;
          const way = rng.next() < 0.5 ? 1 : -1;
          put("car", ...spot(s, top + t), -b.dv * way, b.du * way, 1.5);
        }
      }
      for (const s of [-0.5, 0.5]) {
        if (r % 2 === 0) put("lamp", ...spot(s * w, top + PARKING.row / 2), 1, 0, 1);
      }
    }
  }
  // Taxis along the kerb in front of the hall, and palms behind them.
  for (const p of roads) {
    let next = 6;
    for (let i = 0; i + 1 < p.length; i++) {
      const [a, b] = [p[i] as Point, p[i + 1] as Point];
      const [ex, ey] = minus(b, a);
      const far = length([ex, ey]);
      for (; next < far; next += 11) {
        const [du, dv] = [ex / far, ey / far];
        const [u, v] = [a[0] + du * next, a[1] + dv * next];
        if (!offLanes(u, v, 8) || !offWalls(u, v, 8)) continue;
        const door = halls.some((h) => length([h.u - u, h.v - v]) < h.wide / 2 + 28);
        if (rng.next() < (door ? 0.6 : 0.12)) put("car", u - dv * 3, v + du * 3, du, dv, 1.5);
        for (const s of [-1, 1]) {
          if (rng.next() < 0.3)
            put(rng.next() < 0.7 ? "palm" : "lamp", u - dv * 6.8 * s, v + du * 6.8 * s, 1, 0, 1);
        }
      }
      next -= far;
    }
  }

  // --- The fence ---

  for (const p of lines((q) => q.fences)) line(p, 0.25, PATH.fence);
  const wall = inset(land, () => 2);
  const n = wall.x.length;
  // Besides the road there is one way in for trucks, where the fence comes closest to the cargo.
  const yard = cargo[0] ?? hangars[0];
  let gate: Point | null = null;
  if (yard && n > 2) {
    let least = Infinity;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = toSite(site, wall.x[i] as number, wall.y[i] as number);
      const b = toSite(site, wall.x[j] as number, wall.y[j] as number);
      const { t, off } = onLine([yard.u, yard.v], a, b);
      // Not from the coast road.
      if (off >= least || a[1] < site.deep * 0.25 || t < 0.1 || t > 0.9) continue;
      least = off;
      gate = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    if (gate) {
      const [ex, ey] = minus([yard.u, yard.v], gate);
      const far = length([ex, ey]) || 1;
      const [du, dv] = [ex / far, ey / far];
      const end = Math.max(12, far - Math.max(yard.wide, yard.deep) / 2 - 4);
      line(
        [
          [gate[0] - du * 12, gate[1] - dv * 12],
          [gate[0] + du * end, gate[1] + dv * end],
        ],
        4.5,
        PATH.lot,
      );
      const [gu, gv] = [gate[0] + du * 8, gate[1] + dv * 8];
      if (offWalls(gu, gv, 3)) put("gate", gu, gv, du, dv, 3);
    }
  }
  const fence: Point[] = [];
  const flush = () => {
    if (fence.length > 1) out.stroke([...fence], false, 0.25, PATH.fence);
    fence.length = 0;
  };
  for (let i = 0; i <= n; i++) {
    const [ax, ay] = [wall.x[i % n] as number, wall.y[i % n] as number];
    const j = (i + 1) % n;
    const [ex, ey] = [(wall.x[j] as number) - ax, (wall.y[j] as number) - ay];
    const far = length([ex, ey]) || 1;
    for (let d = 0; d < far && i < n; d += 6) {
      const [x, y] = [ax + (ex * d) / far, ay + (ey * d) / far];
      const here = toSite(site, x, y);
      const cut =
        (gate && length(minus(here, gate)) < 9) ||
        roads.some((p) => p.slice(1).some((q, k) => onLine(here, p[k] as Point, q).off < 10));
      if (cut) flush();
      else if (fence.length > 1 && d > 0) fence[fence.length - 1] = [x, y];
      else fence.push([x, y]);
    }
  }
  flush();

  // --- Bridges to a runway in the sea ---

  for (const bridge of plan.strip?.bridges ?? []) {
    const [a, b] = [onSite(site, bridge[0] as Spot), onSite(site, bridge[1] as Spot)];
    const [ex, ey] = minus(b, a);
    const long = length([ex, ey]) || 1;
    const [du, dv] = [ex / long, ey / long];
    const pieces = Math.max(3, Math.ceil(long / 8));
    for (let k = 0; k < pieces; k++) {
      const t = (k + 0.5) / pieces;
      const high = deckHigh(t, long);
      const [x, y] = at(a[0] + ex * t, a[1] + ey * t);
      out.spot(SPOT.taxideck, x, y, ...turned(du, dv), high + 0.01);
    }
  }
}

/** How high a bridge for planes lies: up over the coast road, and down again on the other side. */
export const deckHigh = (t: number, long: number): number =>
  6 * Math.max(0, Math.min(1, (t * long) / 40, ((1 - t) * long) / 40));

/** From the finished map to u and v. */
function toSite(s: Site, x: number, y: number): Point {
  const [dx, dy] = [x - s.wx, y - s.wy];
  return [dx * s.ux + dy * s.uy, dy * s.ux - dx * s.uy];
}
