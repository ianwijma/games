/**
 * What lies between the coast road and the sea, except in the harbour: beaches with towels, green
 * shores with a path and little coves, cliffs, a promenade on the sea wall, marsh with a boardwalk.
 * And the lamps on the bridges.
 */
import { clearSea } from "./airport";
import type { Piece } from "./coastpiece";
import { coastRoadAt } from "./coastroad";
import { type Extras, type Point, smooth } from "./extras";
import { isWild } from "./farislands";
import { gateRoads } from "./fieldedge";
import { clamp, cos, type Rng, sin, TAU } from "./num";
import type { Site } from "./onplan";
import { layFunfairPier, layMarina, layPier } from "./piers";
import { holder } from "./poly";
import { numberOf, type Settings } from "./settings";
import { type Land, outline, riversTaken, roadsTaken, type Taken } from "./taken";
import { FIELD_EDGE } from "./towngate";
import {
  type Bridge,
  type Coast,
  PARKING,
  PATH,
  SHORE,
  SPORT,
  SPOT,
  type SpotName,
  type Water,
} from "./types";

export function pieceOf(coast: Coast, i: number): Piece {
  const { shore, city } = coast;
  const n = coast.shoreKind.length;
  const get = (a: Float32Array, k: number): Point => [
    a[((k + n) % n) * 2] as number,
    a[((k + n) % n) * 2 + 1] as number,
  ];
  const [sx, sy] = get(shore, i);
  const [cx, cy] = get(city, i);
  const [px, py] = get(shore, i - 1);
  const [qx, qy] = get(shore, i + 1);
  const long = Math.sqrt((qx - sx) * (qx - sx) + (qy - sy) * (qy - sy)) || 1;
  const wide = Math.sqrt((qx - px) * (qx - px) + (qy - py) * (qy - py)) || 1;
  const deep = Math.sqrt((sx - cx) * (sx - cx) + (sy - cy) * (sy - cy)) || 1;
  const [ax, ay] = [(qx - px) / wide, (qy - py) / wide];
  const [ox, oy] = [(sx - cx) / deep, (sy - cy) / deep];
  return {
    i,
    long,
    deep,
    sand: coast.sand[i] as number,
    rock: coast.rock[i] as number,
    drop: coast.drop[i] as number,
    ax,
    ay,
    ox,
    oy,
    at: (inland, along = 0) => [sx - ox * inland + ax * along, sy - oy * inland + ay * along],
  };
}

/** Stretches of one kind of shore: the numbers of their points, in order. */
function runsOf(coast: Coast, kind: number): number[][] {
  const n = coast.shoreKind.length;
  const is = (i: number) => coast.shoreKind[(i + n) % n] === kind;
  const out: number[][] = [];
  for (let i = 0; i < n; i++) {
    if (!is(i) || is(i - 1)) continue;
    const run = [i];
    for (let k = i + 1; is(k) && run.length < n; k++) run.push(k % n);
    out.push(run);
  }
  if (out.length === 0 && is(0)) out.push(Array.from({ length: n }, (_, i) => i));
  return out.sort((a, b) => b.length - a.length);
}

export function dressShore(
  out: Extras,
  settings: Settings,
  coast: Coast,
  bridges: Bridge[],
  waters: Water[],
  land: Land,
  airport: Site | null,
  rng: Rng,
) {
  const at = (name: string) => numberOf(settings, name);
  const taken = roadsTaken(bridges, coast, waters);
  if (airport) clearSea(airport, taken);
  // No lamp on a road that comes in at a gate. A highway and a boulevard do not differ much, so the widest counts for all.
  const wideRoad = Math.max(at("highway-width"), at("boulevard-width")) / 2 + 2;
  for (const { from, gate } of gateRoads(coast)) {
    for (let t = 0; t <= 1; t += 0.1) {
      const [x, y] = [from[0] + (gate.x - from[0]) * t, from[1] + (gate.y - from[1]) * t];
      taken.add(x, y, wideRoad);
    }
  }
  const town = outline(coast.city);
  const isTown = holder(town);
  /** Nobody lives here: no lamps, no kiosks, no road for a car park. Of the beaches only the sand is left, with driftwood on it. */
  const wild = isWild(coast.far);
  /** Without a road there are no lamps and no places for cars. */
  const hasRoad = coastRoadAt(coast);
  /** The beaches of the rich island belong to somebody. */
  const isPrivate = coast.far?.parts.includes("mansions") === true;
  const life = wild ? 0 : at("beach-life") / 100;
  const put = (name: SpotName, p: Point, dx: number, dy: number, r: number): boolean => {
    if (!taken.free(p[0], p[1], r) || (name === "boat" && life === 0)) return false;
    // Two steps along a sharp bend can end up on the other side of the road.
    if (r > 1 && name !== "boat" && isTown(p[0], p[1])) return false;
    if (r > 1.5) taken.add(p[0], p[1], r);
    out.spot(SPOT[name], p[0], p[1], dx, dy);
    return true;
  };
  /** Visits a run every so many metres. */
  const every = (run: number[], step: number, visit: (p: Piece, k: number) => void) => {
    let next = step * rng.range(0.3, 0.7);
    let k = 0;
    for (const i of run) {
      const p = pieceOf(coast, i);
      for (; next < p.long; next += step) visit(p, k++);
      next -= p.long;
    }
  };

  for (const kind of [...Object.values(SHORE), FIELD_EDGE]) {
    if (kind === SHORE.marsh || kind === SHORE.cliff || (wild && kind !== SHORE.wall)) continue;
    // The arm of a lamp hangs over the road, so it faces the other way along the coast.
    for (const run of runsOf(coast, kind)) {
      every(run, 32, (p) => {
        if (hasRoad(p.i)) put("lamp", p.at(p.deep - 2.4), p.ax, p.ay, 0.5);
      });
    }
  }

  const beaches = runsOf(coast, SHORE.sand);
  // The big things first; towels go wherever there is room left.
  const wide = beaches.flat().filter((i) => (coast.sand[i] as number) > 16);
  const pickAt = (part: number): Piece | null => {
    const i = wide[Math.floor(clamp(part, 0, 0.999) * wide.length)];
    return i === undefined ? null : pieceOf(coast, i);
  };
  // An islet is smaller than such a pier.
  const around = coast.shoreKind.length * (pieceOf(coast, 0).long || 1);
  const fairs = around > 5000 && !coast.far ? Math.round(at("funfair-piers")) : 0;
  for (let k = 0; k < fairs; k++) {
    // A few tries: a bridge or another pier can be in the way.
    for (let t = 0; t < 6; t++) {
      const p = pickAt((k + rng.range(0.25, 0.75)) / fairs);
      const site = p && { p, taken, land, town };
      if (site && layFunfairPier(out, site, at("funfair-pier-length"), rng)) break;
    }
  }
  const piers = coast.far ? 0 : Math.round(at("piers"));
  for (let k = 0; k < piers; k++) {
    for (let t = 0; t < 6; t++) {
      const p = pickAt((k + rng.next()) / piers);
      if (p && layPier(out, { p, taken, land, town }, rng)) break;
    }
  }
  const marinas = coast.far ? 0 : Math.round(at("marinas"));
  const calm = [...runsOf(coast, SHORE.wall), ...runsOf(coast, SHORE.rocks), ...beaches].flat();
  for (let k = 0; k < marinas && calm.length > 0; k++) {
    for (let t = 0; t < 8; t++) {
      const i = calm[Math.floor(((k + rng.next()) / marinas) * calm.length)] as number;
      if (layMarina(out, { p: pieceOf(coast, i), taken, land, town }, rng)) break;
    }
  }
  for (const i of coast.groynes) groyne(pieceOf(coast, i));
  for (const run of beaches) beach(run);
  for (const run of runsOf(coast, SHORE.park)) park(run);
  for (const run of runsOf(coast, SHORE.cliff)) cliff(run);
  for (const run of runsOf(coast, SHORE.wall)) promenade(run);
  for (const run of runsOf(coast, SHORE.rocks)) rocks(run);
  for (const run of runsOf(coast, SHORE.marsh)) marsh(run);
  if (isPrivate) ownJetties();
  lighthouse();
  lampsOnBridges(out, coast, bridges, riversTaken(waters), rng);

  /** A wall of boulders or old posts, from the dry sand into the sea. */
  function groyne(p: Piece) {
    const line: Point[] = [p.at(Math.min(24, p.sand * 0.6)), p.at(-34)];
    if (!taken.free(...p.at(-10), 14)) return;
    const wood = rng.next() < 0.5;
    out.stroke(line, false, wood ? 1.1 : 2.6, wood ? PATH.planks : PATH.rock);
    for (let d = 20; d > -36; d -= wood ? 9 : 4) {
      if (!wood) out.spot(SPOT.rock, ...p.at(d, rng.range(-2, 2)), p.ax, p.ay);
    }
    for (let d = 20; d > -36; d -= 6) taken.add(...p.at(d), 3);
  }

  /** Sand without people: what the sea left there, grass at the back, and a bench where a path comes out. */
  function wildBeach(run: number[]) {
    every(run, 46, (p) => {
      const name = rng.next() < 0.5 ? "logs" : rng.next() < 0.5 ? "deadtree" : "rock";
      if (p.sand > 9) put(name, p.at(rng.range(4, p.sand)), p.ax, p.ay, 2);
    });
    every(run, 7, (p) => {
      const back = p.deep - p.sand - p.rock;
      if (back < 4) return;
      const name = rng.next() < 0.75 ? "tuft" : rng.next() < 0.6 ? "bush" : "pine";
      put(name, p.at(p.deep - rng.range(1, back)), 1, 0, 1.4);
    });
    every(run, 240, (p) => put("bench", p.at(p.sand + p.rock + 3), p.ax, p.ay, 1.6));
    boulders(run, 0.6);
  }

  /** The beach of the mansions behind it: raked sand, a few loungers in a row that nobody lies on, and palms at the back. */
  function ownBeach(run: number[]) {
    every(run, 74, (p) => {
      if (p.sand < 13 || life === 0) return;
      const many = 2 + rng.int(3);
      for (let k = 0; k < many; k++) {
        const spot = p.at(p.sand * 0.55, (k - (many - 1) / 2) * 5);
        if (!put("lounger", spot, p.ox, p.oy, 1.4)) continue;
        put("parasol", [spot[0] + p.ax * 1.8, spot[1] + p.ay * 1.8], 1, 0, 0);
      }
    });
    every(run, 11, (p) => {
      const back = p.deep - p.sand - p.rock;
      if (back > 5) put("palm", p.at(p.deep - rng.range(2.5, back - 1.5)), 1, 0, 1.6);
    });
    every(run, 130, (p) => {
      if (p.sand > 9) out.stroke([p.at(p.deep), p.at(p.sand - 2)], false, 1.1, PATH.planks);
    });
    boulders(run, 0.3);
  }

  /** For about every mansion at the sea a jetty of its own, with a boat at it. Nowhere near the ferry, or on a cliff. */
  function ownJetties() {
    const n = coast.shoreKind.length;
    const [dx, dy] = pieceOf(coast, coast.far?.dock ?? 0).at(0);
    const run = Array.from({ length: n }, (_, i) => i).filter((i) => {
      const [x, y] = [coast.shore[i * 2] as number, coast.shore[i * 2 + 1] as number];
      const isFar = (x - dx) * (x - dx) + (y - dy) * (y - dy) > 340 * 340;
      return isFar && coast.shoreKind[i] !== SHORE.cliff && coast.shoreKind[i] !== SHORE.marsh;
    });
    every(run, 112, (p) => {
      const long = rng.range(20, 34);
      if (!taken.free(...p.at(-long / 2), long / 2 + 5)) return;
      // In a narrow bay it would end on the beach of the neighbours.
      const isWet = [0.4, 0.7, 1, 1.4].every((t) =>
        [-5, 5].every((s) => !land.at(...p.at(-long * t, s))),
      );
      if (!isWet) return;
      const begin = -Math.min(p.deep - 1, p.sand + p.rock + 1.5);
      const box = (a: number, b: number, half: number): Point[] => [
        p.at(-a, -half),
        p.at(-b, -half),
        p.at(-b, half),
        p.at(-a, half),
      ];
      out.deck(box(begin, long, 1.1), PATH.planks);
      // Wider at its end, for a chair and a drink.
      out.deck(box(long - 0.2, long + 4, 3.2), PATH.planks);
      put("lounger", p.at(-long - 2, 1.4), p.ax, p.ay, 0);
      out.spot(SPOT.lamp, ...p.at(-long - 3.2, -2.4), p.ox, p.oy);
      const side = rng.next() < 0.5 ? -1 : 1;
      for (const [s, chance] of [
        [side, 0.85],
        [-side, 0.3],
      ] as const) {
        const at_ = p.at(-long * rng.range(0.5, 0.7), s * 3.2);
        if (rng.next() < chance * Math.min(1, life)) out.spot(SPOT.boat, ...at_, p.ox, p.oy);
      }
      taken.add(...p.at(-long / 2), long / 2 + 5);
    });
  }

  function beach(run: number[]) {
    if (wild) return wildBeach(run);
    if (isPrivate) return ownBeach(run);
    every(run, 300, (p) => {
      if (p.sand < 14) return;
      const spot = p.at(p.sand - 3);
      if (!put("kiosk", spot, p.ox, p.oy, 5) || life === 0) return;
      for (let k = 0; k < 7; k++) {
        const t = p.at(p.sand - rng.range(9, 19), rng.range(-13, 13));
        if (put("table", t, p.ax, p.ay, 1.6)) put("parasol", t, 1, 0, 0);
      }
    });
    every(run, 190, (p) => {
      if (p.sand > 18) put("lifeguard", p.at(Math.min(16, p.sand * 0.4)), p.ox, p.oy, 3);
    });
    every(run, 230, (p) => {
      if (p.sand < 34 || life === 0) return;
      const [x, y] = p.at(p.sand * 0.62);
      if (!taken.free(x, y, 11)) return;
      out.field(x, y, p.ax, p.ay, 17, 8.5, SPORT.volleyball);
      taken.add(x, y, 11);
    });
    // Between the sand and the road: a lawn with palms, and a car park now and then.
    every(run, 260, (p) => {
      if (p.deep - p.sand - p.rock > 34) carPark(p, 14);
    });
    every(run, 13, (p) => {
      const back = p.deep - p.sand - p.rock;
      if (back > 6) put("palm", p.at(p.deep - rng.range(6.5, 9)), 1, 0, 1.6);
      if (back > 17) {
        const name = rng.next() < 0.5 ? "palm" : rng.next() < 0.5 ? "bush" : "bench";
        put(name, p.at(p.deep - rng.range(11, back - 2)), p.ax, p.ay, 1.6);
      }
    });
    for (const i of run) {
      const p = pieceOf(coast, i);
      if (p.sand < 7) continue;
      const many = ((p.long * p.sand) / 120) * life * rng.range(0.4, 1.5);
      for (let k = Math.floor(many + rng.next()); k > 0; k--) towel(p);
      if (rng.next() < 0.02) put("boat", p.at(4), p.ox, p.oy, 3);
    }
    boulders(run, 0.5);
  }

  function towel(p: Piece) {
    const spot = p.at(rng.range(5.5, Math.max(6, p.sand - 2)), rng.next() * p.long);
    const lean = rng.range(-0.4, 0.4);
    const [dx, dy] = [p.ox + p.ax * lean, p.oy + p.ay * lean];
    const len = Math.sqrt(dx * dx + dy * dy);
    if (!put(rng.next() < 0.18 ? "lounger" : "towel", spot, dx / len, dy / len, 1.2)) return;
    taken.add(...spot, 0.9);
    if (rng.next() < 0.45) {
      put("parasol", [spot[0] + p.ax * 1.7, spot[1] + p.ay * 1.7], 1, 0, 0);
    }
  }

  /** Loose rocks where the shore is rocky, some of them in the water. */
  function boulders(run: number[], much: number) {
    for (const i of run) {
      const p = pieceOf(coast, i);
      if (p.rock < 3 || rng.next() > much) continue;
      const spot = p.at(rng.range(-9, p.rock * 0.7), rng.next() * p.long);
      if (taken.free(...spot, 0)) out.spot(SPOT.rock, ...spot, p.ax, p.ay);
    }
  }

  /** A row of places beside the coast road, with the sea in view. */
  function carPark(p: Piece, places: number) {
    if (wild || !hasRoad(p.i)) return;
    const long = places * PARKING.wide;
    const middle = p.at(p.deep - 7 - PARKING.row / 2);
    const [ux, uy] = [p.ax, p.ay];
    for (const s of [-1, 0, 1]) {
      const [x, y] = [middle[0] + ux * s * long * 0.5, middle[1] + uy * s * long * 0.5];
      if (!taken.free(x, y, 9)) return;
    }
    // The road bends, so check that both ends are still on this strip.
    for (const s of [-1, 1]) {
      const [x, y] = [middle[0] + ux * s * long * 0.5, middle[1] + uy * s * long * 0.5];
      if (!onStrip(p.i, x, y, 9)) return;
      if (isTown(x - p.ox * 10, y - p.oy * 10)) return;
    }
    const box = (l: number, w: number): Point[] =>
      (
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const
      ).map(([a, b]) => [
        middle[0] + ux * a * l + p.ox * b * w,
        middle[1] + uy * a * l + p.oy * b * w,
      ]);
    out.path(box(long / 2 + 3, PARKING.row / 2 + 1), PATH.lot);
    out.field(...middle, ux, uy, long, PARKING.row, SPORT.parking);
    for (let k = 0; k < places; k++) {
      for (const side of [-1, 1]) {
        if (rng.next() < 0.4) continue;
        const along = (k + 0.5 - places / 2) * PARKING.wide;
        const off = side * (PARKING.row / 2 - PARKING.place / 2);
        out.spot(
          SPOT.car,
          middle[0] + ux * along + p.ox * off,
          middle[1] + uy * along + p.oy * off,
          p.ox * side,
          p.oy * side,
        );
      }
    }
    for (let s = -long / 2; s <= long / 2; s += 8) {
      taken.add(middle[0] + ux * s, middle[1] + uy * s, 10);
    }
  }

  /** The piece of shore this spot belongs to, looking round point i, and how far off it is. */
  function nearest(i: number, x: number, y: number): { p: Piece; off: number } {
    const n = coast.shoreKind.length;
    let best = Infinity;
    let near = i;
    for (let k = -14; k <= 14; k++) {
      const j = (i + k + n) % n;
      const p = pieceOf(coast, j);
      const [mx, my] = p.at(p.deep / 2);
      const d = Math.abs((x - mx) * p.ax + (y - my) * p.ay);
      if (d < best) {
        best = d;
        near = j;
      }
    }
    return { p: pieceOf(coast, near), off: best };
  }

  /** Is this spot between road and water, near point i, with `r` metres to spare? */
  function onStrip(i: number, x: number, y: number, r: number): boolean {
    const { p, off } = nearest(i, x, y);
    const [sx, sy] = p.at(0);
    const inland = (sx - x) * p.ox + (sy - y) * p.oy;
    return off < 14 && inland > p.sand + p.rock + r && inland < p.deep - r + 2;
  }

  /** A path that follows the shore, halfway between the edge and the road. */
  function trail(run: number[], part: number, half: number, ground: number): Point[] {
    const line: Point[] = [];
    /** Where the first and the last piece it passes meet the road. */
    let ends: [Point, Point] | null = null;
    let sway = 0;
    every(run, 38, (p) => {
      const edge = p.sand + p.rock + 5;
      if (p.deep - edge < 12) return;
      sway = clamp(sway + rng.range(-0.16, 0.16), -0.24, 0.24);
      line.push(p.at(edge + (p.deep - edge - 6) * clamp(part + sway, 0.08, 0.9)));
      const road = p.at(p.deep - 3);
      ends = [ends ? ends[0] : road, road];
    });
    if (line.length < 3 || !ends) return [];
    // It starts and ends at the road, not in the middle of the grass.
    line.unshift((ends as [Point, Point])[0]);
    line.push((ends as [Point, Point])[1]);
    const neat = smooth(line, false, 2);
    // Where a bridge comes over, or two parts of the shore are not next to each other, it stops.
    let piece: Point[] = [];
    const flush = () => {
      if (piece.length > 2) out.stroke(piece, false, half, ground);
      piece = [];
    };
    neat.forEach((q, k) => {
      const last = neat[k - 1];
      const gap = last ? Math.abs(last[0] - q[0]) + Math.abs(last[1] - q[1]) : 0;
      if (gap > 90 || !taken.free(q[0], q[1], 1)) flush();
      if (taken.free(q[0], q[1], 1)) piece.push(q);
    });
    flush();
    for (const [x, y] of neat) taken.add(x, y, half + 1.2);
    return neat;
  }

  /** Woods and open grass take turns. */
  function plants(run: number[], thick: number) {
    let wood = false;
    let left = 0;
    for (const i of run) {
      const p = pieceOf(coast, i);
      left -= p.long;
      if (left < 0) {
        wood = rng.next() < 0.45;
        left = rng.range(40, 170);
      }
      const edge = p.sand + p.rock + 3;
      const room = p.deep - edge - 7;
      if (room < 4) continue;
      const many = ((p.long * room) / (wood ? 62 : 420)) * thick;
      for (let k = Math.floor(many + rng.next()); k > 0; k--) {
        const roll = rng.next();
        const name = roll < (wood ? 0.72 : 0.3) ? "tree" : roll < 0.92 ? "bush" : "rock";
        put(name, p.at(edge + rng.next() * room, rng.next() * p.long), 1, 0, 1.9);
      }
    }
  }

  function park(run: number[]) {
    every(run, 950, (p) => {
      if (p.deep - p.sand - p.rock > 52) carPark(p, 16);
    });
    every(run, 420, (p) => viewpoint(p));
    trail(run, 0.42, 1.5, PATH.dirt);
    // A little beach: a few towels, and steps down to it.
    let sandy = false;
    for (const i of run) {
      const p = pieceOf(coast, i);
      if (p.sand > 9 && !sandy) {
        const top = p.at(p.sand + p.rock + 7, p.long * 3);
        if (taken.free(...p.at(p.sand, p.long * 3), 2)) {
          out.stroke([top, p.at(p.sand - 3, p.long * 3)], false, 1.1, PATH.planks);
        }
      }
      sandy = p.sand > 9;
      if (p.sand > 6 && rng.next() < 0.16 * life * (p.sand / 10)) towel(p);
      if (p.sand > 9 && rng.next() < 0.03 && !isPrivate) put("boat", p.at(4), p.ox, p.oy, 3);
    }
    every(run, 95, (p) => {
      const edge = p.sand + p.rock + 4;
      if (p.deep - edge > 14)
        put(rng.next() < 0.7 ? "bench" : "table", p.at(edge), p.ax, p.ay, 1.6);
    });
    plants(run, 1);
    boulders(run, 0.42);
    skerries(run, 330);
  }

  /** A paved round spot on a point, with benches that look out to sea. */
  function viewpoint(p: Piece) {
    const edge = p.sand + p.rock + 8;
    if (p.deep - edge < 26 || p.sand > 3) return;
    const [x, y] = p.at(edge);
    if (!taken.free(x, y, 7)) return;
    const ring = Array.from({ length: 14 }, (_, k): Point => {
      const a = (k / 14) * TAU;
      return [x + cos(a) * 5.5, y + sin(a) * 5.5];
    });
    out.stroke([[x, y], p.at(p.deep - 4)], false, 1.4, PATH.paved);
    out.path(ring, PATH.paved);
    for (const s of [-2.6, 2.6]) out.spot(SPOT.bench, ...p.at(edge - 3, s), p.ax, p.ay);
    out.spot(SPOT.lamp, ...p.at(edge + 4, 3), p.ax, p.ay);
    taken.add(x, y, 7);
  }

  /** Rocks out in the water. */
  function skerries(run: number[], step: number) {
    every(run, step, (p) => {
      if (p.sand > 4) return;
      const far = -rng.range(12, 46);
      for (let k = 0; k < 5; k++) {
        const [x, y] = p.at(far + rng.range(-7, 7), rng.range(-11, 11));
        if (taken.free(x, y, 2)) out.spot(SPOT.rock, x, y, p.ax, p.ay);
      }
    });
  }

  function cliff(run: number[]) {
    every(run, 480, (p) => viewpoint(p));
    trail(run, 0.16, 1.2, PATH.dirt);
    every(run, 210, (p) => {
      if (rng.next() < 0.6 && p.drop > 8) {
        put("seastack", p.at(-rng.range(18, 58), rng.range(-20, 20)), p.ox, p.oy, 9);
      }
    });
    plants(run, 0.55);
    boulders(run, 0.6);
    skerries(run, 150);
  }

  /** Paving on the sea wall: benches, trees, and stairs and boats where it is a good address. */
  function promenade(run: number[]) {
    every(run, 11, (p, k) => {
      const spot = p.at(clamp(p.deep - 6.5, 3, 8));
      if (k % 4 === 1) put("bench", spot, p.ax, p.ay, 1.4);
      else if (k % 4 === 3) put("planter", spot, p.ax, p.ay, 1.4);
      else if (p.deep > 13) put(k % 8 === 0 ? "palm" : "tree", spot, 1, 0, 1.8);
    });
    every(run, 210, (p) => {
      if (p.deep > 12) put("kiosk", p.at(p.deep - 6), p.ox, p.oy, 4);
    });
    // The ferry needs its room there.
    if (coast.far) return;
    // Private little jetties, a boat or two at each.
    let jetties = rng.next() < 0.55;
    every(run, 34, (p, k) => {
      if (k % 9 === 8) jetties = rng.next() < 0.55;
      if (!jetties || rng.next() < 0.3) return;
      const long = rng.range(13, 24);
      if (!taken.free(...p.at(-long / 2), long / 2 + 4)) return;
      const side = (d: number, s: number): Point => p.at(-d, s);
      out.deck([side(-1, -1), side(long, -1), side(long, 1), side(-1, 1)], PATH.planks);
      for (const s of [-1, 1]) {
        if (rng.next() < 0.6 * Math.min(1, life)) {
          out.spot(SPOT.boat, ...p.at(-long * 0.55, s * 3), p.ox, p.oy);
        }
      }
      taken.add(...p.at(-long / 2), long / 2 + 3);
    });
    every(run, 23, (p) => {
      if (taken.free(...p.at(1.2), 0)) out.spot(SPOT.bollard, ...p.at(1.2), p.ax, p.ay);
    });
  }

  /** Tipped stone along the water, and a paved path behind it. */
  function rocks(run: number[]) {
    trail(run, 0.5, 1.3, PATH.paved);
    for (const i of run) {
      const p = pieceOf(coast, i);
      for (let k = 0; k < 2; k++) {
        const spot = p.at(rng.range(-3, p.rock), rng.next() * p.long);
        if (rng.next() < 0.7 && taken.free(...spot, 0)) out.spot(SPOT.rock, ...spot, p.ax, p.ay);
      }
    }
    every(run, 60, (p) => put("bench", p.at(p.rock + 3), p.ax, p.ay, 1.4));
    plants(run, 0.7);
  }

  /** Creeks that wind to the sea, and a boardwalk over the reeds. */
  function marsh(run: number[]) {
    every(run, 105, (p) => {
      const deep = p.deep * rng.range(0.4, 0.85);
      if (deep < 24 || !taken.free(...p.at(deep / 2), 8)) return;
      const line: Point[] = [];
      let off = 0;
      for (let d = 1; d <= deep; d += 9) {
        line.push(p.at(d, off));
        off += rng.range(-9, 9);
      }
      const neat = smooth(line, false, 1);
      // It stays in the marsh, and off whatever lies there.
      const wet = ([x, y]: Point) =>
        coast.shoreKind[nearest(p.i, x, y).p.i] === SHORE.marsh && taken.free(x, y, 4);
      if (!neat.every(wet)) return;
      for (const [x, y] of neat) taken.add(x, y, 6);
      // It gets narrower inland.
      const third = Math.ceil(neat.length / 3);
      for (let k = 0; k < 3; k++) {
        out.stroke(neat.slice(k * third, (k + 1) * third + 1), false, 3.4 - k, PATH.water);
      }
    });
    const walk = trail(run, 0.34, 1, PATH.planks);
    for (let k = 40; k < walk.length; k += 60) {
      const [x, y] = walk[k] as Point;
      put("shed", [x + 4, y + 3], 1, 0, 1.4);
    }
    every(run, 24, (p) => {
      const name = rng.next() < 0.3 ? "tree" : "bush";
      put(name, p.at(p.sand + 6 + rng.next() * (p.deep - p.sand - 14)), 1, 0, 4);
    });
    every(run, 260, (p) => put("boat", p.at(-6), p.ax, p.ay, 4));
  }

  /** One for every island, on its boldest point. */
  function lighthouse() {
    let best: Piece | null = null;
    let score = 0;
    const n = coast.shoreKind.length;
    for (let i = 0; i < n; i += 3) {
      const kind = coast.shoreKind[i];
      if (kind !== SHORE.cliff && kind !== SHORE.park && kind !== SHORE.rocks) continue;
      const p = pieceOf(coast, i);
      if (p.sand > 2 || p.deep - p.rock < 22) continue;
      const [x, y] = p.at(0);
      const far = Math.sqrt((x - coast.x) * (x - coast.x) + (y - coast.y) * (y - coast.y));
      const s = far + p.drop * 40;
      if (s <= score || !taken.free(...p.at(p.rock + 11), 11)) continue;
      score = s;
      best = p;
    }
    if (best) put("lighthouse", best.at(best.rock + 11), best.ax, best.ay, 8);
  }
}

function lampsOnBridges(out: Extras, coast: Coast, bridges: Bridge[], mouths: Taken, rng: Rng) {
  const isTown = holder(outline(coast.city));
  for (const { line, from, to, kind } of bridges) {
    if (from !== coast.index && to !== coast.index) continue;
    // Each island lights its own half. A bridge can come in along the coast road, where the side
    // of the bridge is the middle of that road.
    const points = line.length / 3;
    const own = (i: number) => (from === coast.index ? i < points / 2 : i >= points / 2);
    let next = 30;
    let side = 1;
    for (let i = 0; i + 3 < line.length; i += 3) {
      const [ax, ay, half] = [0, 1, 2].map((k) => line[i + k] as number) as [
        number,
        number,
        number,
      ];
      const [ex, ey] = [(line[i + 3] as number) - ax, (line[i + 4] as number) - ay];
      const len = Math.sqrt(ex * ex + ey * ey);
      if (len === 0) continue;
      const [ux, uy] = [ex / len, ey / len];
      // A causeway lies on a bank of rocks.
      const overWater = i > 0 && i + 6 < line.length && own(i / 3);
      for (let d = 0; kind === "causeway" && overWater && d < len; d += 5) {
        for (const s of [-1, 1]) {
          const off = (half + rng.range(3, 7)) * s;
          const at = d + rng.range(0, 4);
          const [x, y] = [ax + ux * at - uy * off, ay + uy * at + ux * off];
          if (!isTown(x, y) && mouths.free(x, y, 0)) out.spot(SPOT.rock, x, y, ux, uy);
        }
      }
      for (; next < len; next += 28) {
        const off = (half + 0.6) * side;
        const [x, y] = [ax + ux * next - uy * off, ay + uy * next + ux * off];
        if (own(i / 3) && !isTown(x, y)) out.spot(SPOT.lamp, x, y, ux * side, uy * side);
        side = -side;
      }
      next -= len;
    }
  }
}
