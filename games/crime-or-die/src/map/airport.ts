/**
 * The airport: one flat piece of coast on the main island, with two runways in an L, one of them
 * pointing at the sea. `siteFor` finds the place, `layAirport` fills it: runways and taxiways, a
 * terminal with two piers and planes round them, hangars, cargo, fuel, a tower and a car park.
 */
import { band, type Extras, type Point, polyOf } from "./extras";
import type { Plan, Warp } from "./islands";
import { edgeOf } from "./mainroads";
import { clamp, cos, type Rng, sin, TAU, turn } from "./num";
import { type CutLine, holds, inset, type Poly, split } from "./poly";
import { numberOf, type Settings } from "./settings";
import { PARKING, PATH, ROAD, SHORE, SPORT, SPOT, type SpotName, type Widths } from "./types";

/**
 * Where the airport lies. `u` runs along the coast, `v` inland from the coast road. The map is not
 * bent here, only moved, or the runways would not be straight.
 */
export interface Site {
  /** The spot with u = 0 and v = 0, before and after the map is bent. */
  x: number;
  y: number;
  wx: number;
  wy: number;
  /** The direction of u. The direction of v is a quarter turn further. */
  ux: number;
  uy: number;
  /** Half the length along the coast. */
  half: number;
  /** How far inland it goes, and how far inland the coast road comes at the most. */
  deep: number;
  shore: number;
  /** At which end the second runway lies, 1 or -1. */
  cross: number;
}

const spotOn = (s: Site, u: number, v: number): Point => [
  s.x + s.ux * u - s.uy * v,
  s.y + s.uy * u + s.ux * v,
];

/** The best piece of coast for an airport, or null when there is no room for one. */
export function siteFor(settings: Settings, plan: Plan, rng: Rng): Site | null {
  const edge = edgeOf(plan);
  const cbd = Math.sqrt(numberOf(settings, "downtown-share") / 100) * plan.mean;
  const core = Math.max(cbd + 140, plan.roads.loop + 110);
  const fit = clamp(plan.mean / 2150, 0.4, 1.5);
  const { kind, drop } = plan.coast;
  const rays = kind.length;
  for (const size of [1, 0.88, 0.76, 0.64]) {
    const half = (numberOf(settings, "airport-length") / 2) * fit * size;
    const deep = numberOf(settings, "airport-depth") * fit * size;
    if (half < 300 || deep < 380) break;
    let best: Site | null = null;
    let least = Infinity;
    for (let k = 0; k < 96; k++) {
      const a = (k / 96) * TAU;
      const r = edge(a);
      const [ux, uy] = [-sin(a), cos(a)];
      const site: Site = {
        x: plan.x + cos(a) * r,
        y: plan.y + sin(a) * r,
        wx: 0,
        wy: 0,
        ux,
        uy,
        half,
        deep,
        shore: 0,
        cross: 1,
      };
      let cost = rng.range(0, 0.4);
      // Where the coast road runs, seen from here. It may not bulge too far inland.
      const reach = half / r;
      let out = 0;
      for (let t = -12; t <= 12; t++) {
        const b = a + (t / 12) * reach * 1.05;
        const q = edge(b);
        const [dx, dy] = [plan.x + cos(b) * q - site.x, plan.y + sin(b) * q - site.y];
        const v = dy * ux - dx * uy;
        site.shore = Math.max(site.shore, v);
        out = Math.min(out, v);
        const ray = Math.round((b / TAU - Math.floor(b / TAU)) * rays) % rays;
        if (kind[ray] === SHORE.quay) cost += 1;
        else if (kind[ray] === SHORE.sand) cost += 0.12;
        cost += Math.max(0, (drop[ray] as number) - 6) * 0.015;
      }
      if (site.shore > deep * 0.36 || out < -deep * 0.3) continue;
      site.deep = deep + site.shore * 0.5;
      const inside = (x: number, y: number, room: number): boolean => {
        const [dx, dy] = [x - site.x, y - site.y];
        const [u, v] = [dx * ux + dy * uy, dy * ux - dx * uy];
        return Math.abs(u) < half + room && v < site.deep + room && v > -400;
      };
      if (
        [-half, 0, half].some((u) => {
          const [x, y] = spotOn(site, u, site.deep);
          const [dx, dy] = [x - plan.x, y - plan.y];
          return Math.sqrt(dx * dx + dy * dy) < core;
        })
      ) {
        continue;
      }
      // No bridge lands here, and no river runs through.
      if (
        plan.anchors.some((b) => {
          const q = edge(b.angle);
          return inside(plan.x + cos(b.angle) * q, plan.y + sin(b.angle) * q, 90);
        })
      ) {
        continue;
      }
      if (
        plan.routes.some((route) =>
          route.x.some((x, i) => i >= route.wet - 2 && inside(x, route.y[i] as number, 170)),
        )
      ) {
        continue;
      }
      for (const p of plan.roads.shapes) {
        p.tag.forEach((tag, i) => {
          if (tag === ROAD.highway && inside(p.x[i] as number, p.y[i] as number, 0)) cost += 0.02;
        });
      }
      // A straight piece of coast wastes the least land.
      cost += (site.shore / deep) * 3.2;
      cost += clamp(1 - turn(a, plan.hills) / 0.9, 0, 1) * 1.6;
      cost += clamp(1 - turn(a, plan.leisure) / 0.8, 0, 1) * 1.2;
      cost += clamp(1 - turn(a, plan.working) / 0.6, 0, 1);
      if (cost < least) {
        least = cost;
        best = site;
      }
    }
    if (best) {
      best.cross = rng.next() < 0.5 ? 1 : -1;
      return best;
    }
  }
  return null;
}

/**
 * Keeps the map from bending under an airport. Around it the bends come back little by little. `bend`
 * is how far the map moves at most: the further, the longer that takes, or it would fold over a
 * narrow strait.
 */
export function flatten(warp: Warp, sites: Site[], bend: number): Warp {
  if (sites.length === 0) return warp;
  const FADE = Math.max(520, bend * 7);
  const fixed = sites.map((s) => {
    const [x, y] = spotOn(s, 0, s.deep / 2);
    const [wx, wy] = warp(x, y);
    return { s, dx: wx - x, dy: wy - y };
  });
  for (const { s, dx, dy } of fixed) [s.wx, s.wy] = [s.x + dx, s.y + dy];
  return (x, y) => {
    let [wx, wy] = warp(x, y);
    for (const { s, dx, dy } of fixed) {
      const [ex, ey] = [x - s.x, y - s.y];
      const u = Math.abs(ex * s.ux + ey * s.uy) - s.half - 40;
      const v = Math.abs(ey * s.ux - ex * s.uy - s.deep / 2) - s.deep / 2 - 40;
      const [a, b] = [Math.max(0, u), Math.max(0, v)];
      const far = Math.sqrt(a * a + b * b);
      if (far >= FADE) continue;
      const t = 1 - far / FADE;
      const hold = t * t * (3 - 2 * t);
      wx += (x + dx - wx) * hold;
      wy += (y + dy - wy) * hold;
    }
    return [wx, wy];
  };
}

/** Marks the airport's own land while the city is cut up. No road has this tag. */
const OURS = 98;

/** Takes the airport out of the city. Returns what is left, and the airport as a shape of its own. */
export function cutOut(site: Site, shapes: Poly[], whole: Poly): { shapes: Poly[]; field: Poly } {
  const { half, deep } = site;
  const round = Math.min(90, half * 0.2);
  const corners: [number, number][] = [[-half, -500]];
  for (const side of [-1, 1]) {
    for (let k = 0; k <= 5; k++) {
      // A quarter circle: in along the side, then along the back, and the other way round.
      const a = ((side < 0 ? k : 5 - k) / 5) * (TAU / 4);
      corners.push([side * (half - round + round * cos(a)), deep - round + round * sin(a)]);
    }
  }
  corners.push([half, -500]);
  const points = corners.map(([u, v]) => spotOn(site, u, v));
  const line: CutLine = {
    x: points.map((p) => p[0]),
    y: points.map((p) => p[1]),
    left: points.map(() => ROAD.boulevard),
    right: points.map(() => ROAD.boulevard),
  };
  // Which side of the line is ours follows from the direction it runs in.
  const mark = (tag: number, other: number): CutLine => ({
    ...line,
    left: points.map(() => other),
    right: points.map(() => tag),
  });
  const [mx, my] = spotOn(site, 0, deep * 0.6);
  const own = split(whole, line).find((p) => holds(p, mx, my)) ?? whole;
  const rest = shapes.flatMap((p) => split(p, mark(OURS, ROAD.boulevard)));
  return {
    shapes: rest.filter((p) => !p.tag.includes(OURS) && !insideOf(site, p)),
    field: own,
  };
}

/** A shape that never touched the line can still lie inside the airport. */
function insideOf(site: Site, p: Poly): boolean {
  return p.x.every((x, i) => {
    const [dx, dy] = [x - site.x, (p.y[i] as number) - site.y];
    const u = dx * site.ux + dy * site.uy;
    const v = dy * site.ux - dx * site.uy;
    return Math.abs(u) < site.half + 1 && v < site.deep + 1;
  });
}

type Way = "u" | "-u" | "v" | "-v";
/** Puts up a building: its middle, which way its front looks, width, depth, height, design. */
export type Raise = (
  x: number,
  y: number,
  ux: number,
  uy: number,
  width: number,
  depth: number,
  height: number,
  design: string,
) => void;

export function layAirport(
  settings: Settings,
  out: Extras,
  site: Site,
  land: Poly,
  widths: Widths,
  raise: Raise,
  rng: Rng,
) {
  const life = numberOf(settings, "airport-life") / 100;
  const { half, ux, uy, cross } = site;
  /** The front line of the kerb of the road behind the airport. */
  const back = site.deep - (widths[ROAD.boulevard] as number) / 2 - 5;
  const at = (u: number, v: number): Point => [
    site.wx + ux * u - uy * v,
    site.wy + uy * u + ux * v,
  ];
  const way = (w: Way): Point =>
    w === "u" ? [ux, uy] : w === "-u" ? [-ux, -uy] : w === "v" ? [-uy, ux] : [uy, -ux];
  const free = (u: number, v: number, r: number) =>
    [-1, 1].every((s) => holds(land, ...at(u + s * r, v)) && holds(land, ...at(u, v + s * r)));
  const put = (name: SpotName, u: number, v: number, w: Way = "u", r = 2): boolean => {
    if (!free(u, v, r)) return false;
    out.spot(SPOT[name], ...at(u, v), ...way(w));
    return true;
  };
  const ground = (u0: number, u1: number, v0: number, v1: number, kind: number) => {
    if (u1 - u0 < 0.5 || v1 - v0 < 0.5) return;
    const [ox, oy] = [site.wx * ux + site.wy * uy, site.wy * ux - site.wx * uy];
    const part = band(land, ux, uy, ox + u0, ox + u1);
    out.path(band(part, -uy, ux, oy + v0, oy + v1), kind);
  };
  /** Lines on the ground: along u, or along v when `w` says so. */
  const lines = (u: number, v: number, long: number, wide: number, kind: number, w: Way = "u") =>
    out.field(...at(u, v), ...way(w), long, wide, kind);
  const build = (
    u: number,
    v: number,
    w: Way,
    wide: number,
    deep: number,
    high: number,
    name: string,
  ) => raise(...at(u, v), ...way(w), wide, deep, high, name);

  // From the sea inland: runway, grass, taxiway, apron, terminal, car park, road.
  const RUNWAY = 46;
  const TAXI = 20;
  const near = site.shore + 34;
  const v1 = near + 24 + RUNWAY / 2;
  const vTaxi = v1 + 78;
  const u2 = cross * (half - 84);
  const uTaxi = u2 - cross * 74;
  const from = -cross * (half - 62);
  /** The apron runs from the far end to the taxiway of the second runway. */
  const [a0, a1] = [Math.min(from, uTaxi - cross * 26), Math.max(from, uTaxi - cross * 26)];
  const landside = clamp(site.deep * 0.2, 96, 150);
  const front = back - landside;
  const apron = vTaxi + 34;
  const mid = (a0 + a1) / 2 + cross * (a1 - a0) * 0.12;

  ground(-half, half, site.shore - 400, back + 20, PATH.grass);
  // A road for service cars, just inside the fence.
  const ring = inset(land, () => 7);
  if (ring.x.length > 2) {
    const points = ring.x.map((x, i): Point => [x, ring.y[i] as number]);
    out.stroke(points, true, 3, PATH.lot);
  }

  // Concrete only where planes stand: round the piers and the cargo, and in front of the hangars.
  const apronDeep = front - apron;
  const wide = clamp((a1 - a0) * 0.36, 130, 330);
  const cargo = mid + cross * (wide / 2 + 60);
  const end = mid - cross * (wide / 2 + 84);
  const pier = clamp(apronDeep - 92, 0, 190);
  const paved = front - Math.min(apronDeep, pier + 78);
  const near0 = front - Math.min(apronDeep, 118);
  const span = (a: number, b: number): [number, number] => [Math.min(a, b), Math.max(a, b)];
  ground(...span(end, uTaxi - cross * 26), paved, front + 6, PATH.quay);
  ground(...span(from, end), near0, front + 6, PATH.quay);
  const strip = (u: number, v: number, long: number, wide: number, kind: number, w: Way = "u") =>
    lines(u, v, long, wide, kind, w);
  // Taxiways first, so the runways lie on top where they meet.
  const long1 = half * 2 - 124;
  // The second runway starts as close to the sea as the coast road allows.
  let sea = near;
  while (sea > -300 && free(u2 - 22, sea - 34, 8) && free(u2 + 22, sea - 34, 8)) sea -= 6;
  const v2 = [sea, back - 26] as const;
  const long2 = v2[1] - v2[0];
  strip((from + uTaxi) / 2, vTaxi, Math.abs(uTaxi - from) + TAXI, TAXI, SPORT.taxiway);
  strip(uTaxi, (vTaxi + v2[1] - 20) / 2, v2[1] - 20 - vTaxi, TAXI, SPORT.taxiway, "v");
  for (const t of [0.02, 0.34, 0.66]) {
    const u = from + (uTaxi - from) * t;
    strip(u, (v1 + vTaxi) / 2, vTaxi - v1, TAXI, SPORT.taxiway, "v");
  }
  for (const t of [0.25, 0.62, 0.97]) {
    const v = vTaxi + (v2[1] - 20 - vTaxi) * t;
    strip((u2 + uTaxi) / 2, v, Math.abs(u2 - uTaxi), TAXI, SPORT.taxiway);
  }
  for (const [u, to] of [
    [end + cross * 40, paved],
    [mid, paved],
    [cargo, paved],
    [(from + end) / 2, near0],
    [from + cross * 14, near0],
  ] as const) {
    strip(u, (vTaxi + to) / 2 + 4, to - vTaxi + 8, TAXI, SPORT.taxiway, "v");
  }
  strip(u2, (v2[0] + v2[1]) / 2, long2, RUNWAY * 0.86, SPORT.runway, "v");
  strip(0, v1, long1, RUNWAY, SPORT.runway);
  for (let u = -long1 / 2; u <= long1 / 2; u += 60) {
    for (const s of [-1, 1]) put("runlight", u, v1 + s * (RUNWAY / 2 + 2), "u", 1);
  }
  for (let v = v2[0]; v <= v2[1]; v += 60) {
    for (const s of [-1, 1]) {
      if (Math.abs(v - v1) > RUNWAY) put("runlight", u2 + s * (RUNWAY * 0.43 + 2), v, "u", 1);
    }
  }
  put("windsock", from + cross * 90, v1 + 42, "u", 3);

  // The terminal looks at the car park. Its piers reach out over the apron.
  const hall = 36;
  const vHall = front + hall / 2 + 4;
  build(mid, vHall, "-u", wide, hall, 15, "terminal");
  const piers = pier < 60 ? [] : wide > 220 ? [-0.32, 0.32] : [0];
  for (const t of piers) {
    const u = mid + t * wide;
    build(u, front + 4 - pier / 2, "v", pier, 20, 10, "concourse");
    for (let k = 0; k < Math.floor((pier - 14) / 50); k++) {
      const v = front - 34 - k * 50;
      for (const s of [-1, 1] as const) {
        lines(u + s * 34, v, 44, 44, SPORT.stand, s > 0 ? "-u" : "u");
        if (rng.next() > 0.78 * Math.min(1.25, life)) continue;
        // The nose points at the building.
        if (put("jet", u + s * 35, v, s > 0 ? "-u" : "u", 20)) {
          put("jetbridge", u + s * 13, v + 7, s > 0 ? "u" : "-u", 2);
          busy(u + s * 35, v);
        }
      }
    }
  }
  if (piers.length !== 1) {
    // Between and beside the piers planes stand with their nose to the hall.
    const step = 46;
    const room = (piers.length === 2 ? wide * 0.32 - 73 : wide / 2 - 24) * 2;
    const count = room < 0 ? 0 : Math.floor(room / step) + 1;
    for (let k = 0; k < count; k++) {
      const u = (k - (count - 1) / 2) * step;
      lines(mid + u, front - 26, 44, 44, SPORT.stand, "v");
      if (rng.next() < 0.7 * life && put("jet", mid + u, front - 25, "v", 20))
        busy(mid + u, front - 25);
    }
  }
  /** Carts, stairs and a tanker round a parked plane. */
  function busy(u: number, v: number) {
    const things: [SpotName, number][] = [
      ["baggage", 0.6],
      ["stairs", 0.35],
      ["fueltruck", 0.3],
    ];
    for (const [name, often] of things) {
      if (rng.next() > often * Math.min(1.4, life)) continue;
      const [s, t] = [rng.next() < 0.5 ? -1 : 1, rng.next() < 0.5 ? -1 : 1];
      put(name, u + s * rng.range(9, 13), v + t * rng.range(9, 13), rng.next() < 0.5 ? "u" : "v");
    }
  }
  build(mid - cross * (wide / 2 + 26), vHall - 4, "-u", 20, 20, 44, "control-tower");
  put("radar", mid - cross * (wide / 2 + 62), vHall, "u", 6);

  // Hangars and small planes at the far end, cargo next to the second runway.
  const far = from + cross * 6;
  const size = clamp(apronDeep * 0.24, 34, 62);
  // Small planes in rows, wing to wing, each a bit crooked.
  for (let u = far + cross * 12; (end - u) * cross > 8; u += cross * 13.5) {
    for (const v of [near0 + 12, near0 + 34]) {
      // The doors of the hangars stay free.
      if (v < front + 12 - size && rng.next() < 0.62 * life)
        put("propplane", u + rng.range(-0.6, 0.6), v, "v", 6);
    }
  }
  for (
    let u = far + cross * (size / 2 + 4);
    (end - u) * cross > size / 2;
    u += cross * (size + 12)
  ) {
    const v = front - size / 2 + 26;
    if (!free(u, v, size * 0.72)) continue;
    build(u, v, "u", size, size, 15, "hangar");
    if (rng.next() < 0.6 * life) put("propplane", u + rng.range(-9, 9), v - size / 2 - 12, "-v", 6);
  }
  for (let u = cargo; (uTaxi - cross * 60 - u) * cross > 32; u += cross * 72) {
    if (!put("hall", u, front + 4, "u", 14)) continue;
    for (let k = -2; k <= 2; k++) {
      if (rng.next() < 0.5 * life) put("truck", u + k * 9, front + 26, "v", 5);
      if (rng.next() < 0.6 * life) put("container", u + k * 13, front - 20, "u", 7);
    }
    if (rng.next() < 0.6 * life) put("jet", u, front - 52, "v", 21);
  }
  // Fuel in walled squares, as far from the people as possible.
  for (let k = 0; k < 3; k++) {
    const [u, v] = [far + cross * (24 + k * 38), back - 30];
    if (!free(u, v, 18) || (end - u) * cross < 20) break;
    ground(u - 18, u + 18, v - 18, v + 18, PATH.soil);
    put("bigtank", u, v, "u", 15);
  }
  // Someone is always about to leave.
  if (life > 0) {
    put("jet", u2, v2[1] - 60, "-v", 20);
    if (rng.next() < 0.8) put("jet", from + (uTaxi - from) * 0.5, vTaxi, "u", 20);
    for (const k of [0, 1]) {
      if (rng.next() < 0.6) put("heli", end + cross * 22, front - 24 - k * 26, "u", 8);
    }
  }
  for (let u = a0 + 40; u < a1; u += 90) {
    const hangars = (end - u) * cross > 0;
    put("mast", u, (hangars ? near0 : paved) - 2, "u", 1);
  }

  // Taxis at the door, and a car park that fills what is left up to the road.
  const door = vHall + hall / 2;
  ground(mid - wide / 2 - 70, mid + wide / 2 + 70, door, back + 2, PATH.lot);
  ground(mid - wide / 2, mid + wide / 2, door, door + 7, PATH.paved);
  for (let u = -wide / 2 + 6; u < wide / 2; u += 12) {
    if (rng.next() < 0.5) put("car", mid + u, door + 9.5, "u", 2);
    if (rng.next() < 0.35) put(rng.next() < 0.6 ? "palm" : "planter", mid + u, door + 3, "u", 1);
  }
  const rows = clamp(Math.floor((back - door - 22) / PARKING.row), 0, 5);
  const places = Math.floor((wide + 90) / PARKING.wide);
  if (rows > 0) {
    const [w, d] = [places * PARKING.wide, rows * PARKING.row];
    const v0 = back - 6 - d;
    lines(mid, v0 + d / 2, w, d, SPORT.parking);
    const full = rng.range(0.5, 0.85);
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < places; k++) {
        const u = mid - w / 2 + (k + 0.5) * PARKING.wide;
        for (const v of [PARKING.place / 2, PARKING.row - PARKING.place / 2]) {
          if (rng.next() < full) {
            put("car", u, v0 + r * PARKING.row + v, rng.next() < 0.5 ? "v" : "-v", 1.5);
          }
        }
      }
      if (r % 2 === 0) {
        for (const s of [-0.5, 0, 0.5]) put("lamp", mid + s * w, v0 + r * PARKING.row + 8, "v", 1);
      }
    }
  }

  // The fence goes all the way round. Only the front of the terminal is open, and one service gate.
  const wall = inset(land, () => 2);
  const line: Point[] = [];
  const flush = () => {
    if (line.length > 1) out.stroke([...line], false, 0.25, PATH.fence);
    line.length = 0;
  };
  const open = wide / 2 + 74;
  const n = wall.x.length;
  for (let i = 0; i <= n; i++) {
    const [ax, ay] = [wall.x[i % n] as number, wall.y[i % n] as number];
    const j = (i + 1) % n;
    const [ex, ey] = [(wall.x[j] as number) - ax, (wall.y[j] as number) - ay];
    const len = Math.sqrt(ex * ex + ey * ey) || 1;
    for (let d = 0; d < len && i < n; d += 6) {
      const [x, y] = [ax + (ex * d) / len, ay + (ey * d) / len];
      const u = (x - site.wx) * ux + (y - site.wy) * uy;
      const v = (y - site.wy) * ux - (x - site.wx) * uy;
      const landward = v > back - 12;
      if (landward && Math.abs(u - mid) < open) flush();
      else if (landward && Math.abs(u - cargo - cross * 36) < 8) flush();
      else line.push([x, y]);
    }
  }
  flush();
  // From the building to the fence, so nobody just drives round the terminal.
  for (const s of [-1, 1]) {
    const u = mid + s * (wide / 2);
    out.stroke(
      [at(u, vHall), at(mid + s * open, vHall), at(mid + s * open, back)],
      false,
      0.25,
      PATH.fence,
    );
  }
  put("gate", cargo + cross * 36, back - 8, "v", 6);
}

/** The outline of the ground the airport stands on, for the label and the checks. */
export const outlineOf = (site: Site): Poly =>
  polyOf(
    [
      [-site.half, 0],
      [site.half, 0],
      [site.half, site.deep],
      [-site.half, site.deep],
    ].map(([u, v]): Point => {
      const [x, y] = spotOn(site, u as number, v as number);
      return [x + site.wx - site.x, y + site.wy - site.y];
    }),
  );
