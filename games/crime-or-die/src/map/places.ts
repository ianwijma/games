/**
 * Step 6b: the places a player looks for. Banks, safehouses, the police, a hospital, stores and jumps.
 * A building that is already there gets the job, so nothing has to be squeezed in. The rules come
 * from docs/crime-or-die/map.md section 8.
 */
import { clamp, type Rng } from "./num";
import type { Plan } from "./plan";
import { holds, type Poly, polyAt } from "./poly";
import { numberOf, type Settings, ZONES } from "./settings";
import { Stream } from "./stream";
import { FIELD_EDGE } from "./towngate";
import {
  type Bridge,
  type Coast,
  type Ground,
  type Place,
  type PlaceKind,
  ROAD,
  SHORE,
  type SpotName,
} from "./types";

/** A building that could be something. */
export interface Candidate {
  building: number;
  x: number;
  y: number;
  zone: number;
  /** Square metres of the building itself. */
  size: number;
  /** On an avenue or a boulevard. */
  main: boolean;
  /** Which district, or -1. */
  district: number;
}
type Spot = readonly [x: number, y: number];
/** A spot at the water, and which way the water lies. */
interface Door {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

const DOWNTOWN = ZONES.indexOf("downtown");
const POOR = ZONES.indexOf("poor-side");
const HOMES = ZONES.indexOf("suburbs");
const WORKS = ZONES.indexOf("industry");
const LEISURE = ZONES.indexOf("leisure-coast");
const LAND = ZONES.indexOf("countryside");

/** Square metres of a building that is no smaller than the inside of a safehouse: 38 by 24 metres (feedback 254). */
const ROOMY = 900;
/** Kinds that keep away from each other. Lists of their own, so `away` can remember them. */
const BANK: PlaceKind[] = ["bank"];
const SAFEHOUSE: PlaceKind[] = ["safehouse"];
const HOSPITAL: PlaceKind[] = ["hospital"];
const POLICE: PlaceKind[] = ["police"];
const GARAGES: PlaceKind[] = ["respray", "chop-shop"];
const STORE: PlaceKind[] = ["store"];

const off = (a: { x: number; y: number }, x: number, y: number): number =>
  Math.sqrt((a.x - x) * (a.x - x) + (a.y - y) * (a.y - y));

export function choosePlaces(
  settings: Settings,
  plan: Plan,
  coast: Coast,
  ground: Ground,
  bridges: Bridge[],
  candidates: Candidate[],
  /** Hospitals with a block of their own. They come before any other building. */
  wards: Candidate[],
  /** Dirt tracks through the fields, from road to road. */
  tracks: [Spot, Spot][],
  /** Where the middle of the island lies on the finished map. */
  [mx, my]: Spot,
  rng: Rng,
): Place[] {
  const out: Place[] = [];
  const small = plan.theme >= 0;
  const last = candidates.reduce((most, c) => Math.max(most, c.building), 0) + 1;
  /** Per building: 1 once it has a job. */
  const taken = new Uint8Array(last);
  const size = (plan.mean * 2.56) / 1000;
  const hub = plan.index === 0;
  const share = (name: string) => numberOf(settings, name) / 100;
  const of = (kind: PlaceKind) => out.filter((p) => p.kind === kind);

  const take = (kind: PlaceKind, c: Candidate) => {
    taken[c.building] = 1;
    out.push({ kind, x: c.x, y: c.y, dx: 1, dy: 0, building: c.building, block: -1 });
  };
  /** The free building with the lowest score. Null when there is none, or only `Infinity`. */
  const best = (score: (c: Candidate) => number, among: Candidate[] = candidates) => {
    let found: Candidate | null = null;
    let least = Infinity;
    for (let i = 0; i < among.length; i++) {
      const c = among[i] as Candidate;
      if (taken[c.building]) continue;
      const s = score(c);
      if (s >= least) continue;
      least = s;
      found = c;
    }
    return found;
  };
  /**
   * Per group of kinds and per building: how far the nearest one is, and how many of `out` were looked
   * at for that. Only new ones are looked at again, or a big island would take minutes.
   */
  const known = new Map<PlaceKind[], { near: Float64Array; seen: Uint32Array }>();
  /** As far as it goes from all places of these kinds, up to `enough` metres. */
  const away = (c: Candidate, kinds: PlaceKind[], enough: number): number => {
    let own = known.get(kinds);
    if (!own) {
      own = { near: new Float64Array(last).fill(Infinity), seen: new Uint32Array(last) };
      known.set(kinds, own);
    }
    let near = own.near[c.building] as number;
    for (let k = own.seen[c.building] as number; k < out.length; k++) {
      const p = out[k] as Place;
      if (kinds.includes(p.kind)) near = Math.min(near, off(p, c.x, c.y));
    }
    own.near[c.building] = near;
    own.seen[c.building] = out.length;
    return Math.min(near, enough);
  };

  // --- Banks: downtown first, then near every bridge or gate, then where it is far to the next one ---
  if (!small && share("bank-density") > 0) {
    const wanted = hub ? 8 + (size - 5) * 2 : 4 + ((size - 3.5) * 4) / 3;
    const count = Math.max(1, Math.round(Math.max(2, wanted) * share("bank-density")));
    const built = (c: Candidate) => c.zone !== LAND && c.size > 180;
    const first = best((c) => (c.zone === DOWNTOWN && c.size > 300 ? off(c, mx, my) : Infinity));
    if (first) take("bank", first);
    const heads = bridges
      .filter((b) => b.from === plan.index || b.to === plan.index)
      .map(({ line, from }): Spot => {
        const at = from === plan.index ? 0 : line.length - 3;
        return [line[at] as number, line[at + 1] as number];
      });
    for (const { x, y } of coast.gates ?? []) heads.push([x, y]);
    for (const [x, y] of hub && count > 5 ? [[mx, my] as Spot, ...heads] : heads) {
      if (of("bank").length >= count) break;
      const near = best((c) =>
        built(c) && off(c, x, y) < 900 && away(c, BANK, 600) >= 600
          ? off(c, x, y) - (c.main ? 150 : 0)
          : Infinity,
      );
      if (near) take("bank", near);
    }
    while (of("bank").length < count) {
      const next = best((c) => (built(c) ? -away(c, BANK, 9e9) - (c.main ? 120 : 0) : Infinity));
      if (!next || away(next, BANK, 9e9) < 250) break;
      take("bank", next);
    }
  }

  // --- Safehouses: not too close to the middle and not too far from it. Each gives what lies around it: one at the water has a jetty ---
  /** With a sea all round every one of them lies at the water (row 135). Without one, a house in a street is fine too. */
  const hasSea = coast.shoreKind.some((kind) => kind !== FIELD_EDGE);
  const waters = small ? [] : shores(coast, ground);
  const homes = small ? 0 : Math.round(numberOf(settings, "safehouses")) + (hub ? 1 : 0);
  for (let k = 0; k < homes && numberOf(settings, "safehouses") > 0; k++) {
    let door: Door | null = null;
    let house: Candidate | null = null;
    let least = Infinity;
    for (const c of candidates) {
      if (taken[c.building]) continue;
      if (c.zone === LAND || c.zone === WORKS || c.size < 60) continue;
      const far = off(c, mx, my);
      const apart = away(c, SAFEHOUSE, 2500);
      // As big as what is inside it, or it looks like a cupboard that holds a hall.
      const small = c.size < ROOMY ? (ROOMY - c.size) * 1.5 : 0;
      const score = Math.abs(far - 800) * 0.4 + (2500 - apart) * 0.8 + small;
      if (score >= least) continue;
      let near = 150;
      let own: Door | null = null;
      for (const w of waters) {
        const d = off(w, c.x, c.y);
        if (d < near) [near, own] = [d, w];
      }
      if ((!own && hasSea) || score + near >= least) continue;
      [least, house, door] = [score + near, c, own];
    }
    if (!house) break;
    const [own, way] = [house as Candidate, door as Door | null];
    take("safehouse", own);
    // The way out over the water belongs to it.
    if (way) out.push({ kind: "jetty", ...way, building: own.building, block: -1 });
  }

  // --- The police and the hospital, on main roads and never next to each other ---
  const city = candidates.length * 0.0042;
  for (const { building, x, y } of share("emergency-services") > 0 ? wards : []) {
    out.push({ kind: "hospital", x, y, dx: 1, dy: 0, building, block: -1 });
  }
  if (!small) {
    const count = Math.max(1, Math.round((city / 8) * share("emergency-services")));
    for (let k = 0; k < count && share("emergency-services") > 0; k++) {
      for (const [kind, own, other] of [
        ["hospital", HOSPITAL, POLICE],
        ["police", POLICE, HOSPITAL],
      ] as const) {
        if (kind === "hospital" && k < wards.length) continue;
        const next = best((c) => {
          if (c.zone === LAND || c.zone === WORKS) return Infinity;
          const room = c.size < 420 ? (420 - c.size) * 3 : 0;
          const apart = 800 - away(c, other, 800);
          const spread = k === 0 ? off(c, mx, my) * 0.5 : -away(c, own, 9e9);
          return spread + room + apart * 6 + (c.main ? 0 : 500) + (c.zone === HOMES ? 300 : 0);
        });
        if (next) take(kind, next);
      }
    }
  }

  // --- Where stolen cars go, and where they get another colour ---
  if (!small && numberOf(settings, "car-services") > 0) {
    const chop = best((c) =>
      c.zone === WORKS || c.zone === POOR
        ? (c.zone === WORKS ? 0 : 5000) + (c.main ? 0 : 200) + rng.range(0, 900)
        : Infinity,
    );
    if (chop) take("chop-shop", chop);
    for (let k = 0; k < 2 * Math.round(numberOf(settings, "car-services")); k++) {
      const next = best((c) => {
        const fits = c.zone === WORKS || c.zone === POOR || c.zone === HOMES || c.zone === LEISURE;
        if (!fits || c.size < 90) return Infinity;
        return -away(c, GARAGES, 2600) + (c.main ? 0 : 700) + rng.range(0, 200);
      });
      if (next && away(next, GARAGES, 2600) > 300) take("respray", next);
    }
  }

  // --- Stores: a few in every district ---
  const perDistrict = ground.districts.map((): Candidate[] => []);
  for (const c of candidates) if (c.size >= 70) perDistrict[c.district]?.push(c);
  ground.districts.forEach((d, k) => {
    const often = d.zone === DOWNTOWN ? 5 : d.zone === LAND || d.zone === WORKS ? 0.6 : 2.4;
    const count = Math.floor(often * share("stores") + rng.next());
    const own = perDistrict[k] as Candidate[];
    for (let n = 0; n < count; n++) {
      const next = best((c) => {
        const near = away(c, STORE, 700);
        // A factory stands behind a fence. There is no store in one.
        if (near < 160 || c.zone === WORKS) return Infinity;
        return (c.main ? 0 : 400) - near + rng.range(0, 260);
      }, own);
      if (next) take("store", next);
    }
  });

  // --- Jumps ---
  const land = (Math.PI * plan.mean * plan.mean) / 1e6;
  const wanted = small ? 1 : Math.round(land * numberOf(settings, "jumps"));
  if (numberOf(settings, "jumps") > 0) {
    const trucks = straights(ground)
      .filter(calmLanding(ground, settings))
      .filter(offPlatform(ground));
    const ramps = [...tracks.flatMap(([a, b]) => track(a, b)), ...channelRamps(ground, rng)];
    const outside = spread(ramps, Math.ceil(wanted * 0.35), 170, rng);
    out.push(...outside, ...spread(trucks, wanted - outside.length, 160, rng, outside));
  }
  return out;
}

/** Spots along rivers and coast where a jetty fits, looking out over the water. */
function shores(coast: Coast, ground: Ground): Door[] {
  const out: Door[] = [];
  for (const water of ground.waters) {
    if (water.kind !== "river") continue;
    const s = new Stream(water);
    for (let at = water.town[0] + 1; at < water.town[1] - 1; at += 1) {
      for (const side of [-1, 1]) {
        const [x, y] = s.spot(at, side * s.half(at));
        const [ix, iy] = s.spot(at, 0);
        const d = Math.sqrt((ix - x) * (ix - x) + (iy - y) * (iy - y)) || 1;
        out.push({ x, y, dx: (ix - x) / d, dy: (iy - y) / d });
      }
    }
  }
  const n = coast.shoreKind.length;
  const calm: number[] = [SHORE.park, SHORE.wall, SHORE.sand, SHORE.marsh];
  for (let i = 0; i < n; i += 3) {
    if (!calm.includes(coast.shoreKind[i] as number)) continue;
    const [x, y] = [coast.shore[i * 2] as number, coast.shore[i * 2 + 1] as number];
    const [cx, cy] = [coast.city[i * 2] as number, coast.city[i * 2 + 1] as number];
    const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) || 1;
    out.push({ x, y, dx: (x - cx) / d, dy: (y - cy) / d });
  }
  return out;
}

const RUN = { up: 105, down: 85 } as const;

/**
 * Straight pieces of main road with room for a run-up, a jump and a landing. A truck with its ramp
 * down stands there against the kerb.
 */
function straights({ blocks }: Ground): Place[] {
  const out: Place[] = [];
  for (let b = 0; b < blocks.kind.length; b++) {
    const [from, to] = [blocks.start[b] as number, blocks.start[b + 1] as number];
    const n = to - from;
    const at = (k: number): Spot => {
      const i = (from + (k % n)) * 2;
      return [blocks.xy[i] as number, blocks.xy[i + 1] as number];
    };
    const way = (k: number): [number, number, number] => {
      const [[ax, ay], [bx, by]] = [at(k), at(k + 1)];
      const len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)) || 1;
      return [(bx - ax) / len, (by - ay) / len, len];
    };
    for (let k = 0; k < n; ) {
      const tag = blocks.tag[from + k];
      const [ux, uy, first] = way(k);
      let [end, long] = [k + 1, first];
      // The next edges count as long as the road hardly bends.
      while (end < n && blocks.tag[from + end] === tag) {
        const [vx, vy, more] = way(end);
        if (ux * vx + uy * vy < 0.992) break;
        long += more;
        end++;
      }
      if ((tag === ROAD.avenue || tag === ROAD.boulevard) && long > RUN.up + RUN.down + 12) {
        const goal = RUN.up + (long - RUN.up - RUN.down) * 0.5;
        // Where that lies on the bent edge.
        let [walk, i] = [0, k];
        while (walk + way(i)[2] < goal) walk += way(i++)[2];
        const [dx, dy] = way(i);
        const [ax, ay] = at(i);
        const t = goal - walk;
        out.push({
          kind: "jump",
          x: ax + dx * t + dy * 2.1,
          y: ay + dy * t - dx * 2.1,
          dx,
          dy,
          building: -1,
          block: b,
        });
      }
      k = end;
    }
  }
  return out;
}

/**
 * Tells whether no street comes out on the other side of the road, from just before a jump to where
 * you have stopped after it.
 */
function calmLanding({ blocks }: Ground, settings: Settings): (p: Place) => boolean {
  // Every block in all the squares of a grid it touches, so only a few are looked at per spot.
  const CELL = 150;
  const cells = new Map<number, Poly[]>();
  const key = (i: number, j: number) => i * 1_000_003 + j;
  const square = (v: number) => Math.floor(v / CELL);
  for (let b = 0; b < blocks.kind.length; b++) {
    const p = polyAt(blocks, b);
    for (let i = square(Math.min(...p.x)); i <= square(Math.max(...p.x)); i++) {
      for (let j = square(Math.min(...p.y)); j <= square(Math.max(...p.y)); j++) {
        const list = cells.get(key(i, j));
        if (list) list.push(p);
        else cells.set(key(i, j), [p]);
      }
    }
  }
  const built = (x: number, y: number) =>
    cells.get(key(square(x), square(y)))?.some((p) => holds(p, x, y)) === true;
  const wide = Math.max(numberOf(settings, "avenue-width"), numberOf(settings, "boulevard-width"));
  return (p) => {
    // In a bend you would end up on the pavement.
    for (let d = -RUN.up; d <= RUN.down; d += 5) {
      if (built(p.x + p.dx * d, p.y + p.dy * d)) return false;
    }
    let [seen, gaps] = [0, 0];
    for (let d = -24; d <= 72; d += 6) {
      // Across the road: past the widest one, so a bit into the block on a narrower one.
      const off = wide + 1;
      if (built(p.x + p.dx * d + p.dy * off, p.y + p.dy * d - p.dx * off)) seen++;
      else gaps++;
    }
    // Along the coast or a river there is never a block, and no street either.
    return seen === 0 || gaps === 0;
  };
}

/** Tells whether you would not land on a platform for trams. On a wide road you fly past those. */
function offPlatform({ transit }: Ground): (p: Place) => boolean {
  const stops = transit.stops.filter((s) => s.system === "tram" && s.half < 11);
  return (p) =>
    stops.every((s) => {
      const ahead = (s.x - p.x) * p.dx + (s.y - p.y) * p.dy;
      const beside = Math.abs((s.y - p.y) * p.dx - (s.x - p.x) * p.dy);
      return ahead < -60 || ahead > 120 || beside > s.half + 1;
    });
}

/** A ramp of earth on a dirt track, when that is long enough. Now and then the other way round. */
function track([ax, ay]: Spot, [bx, by]: Spot): Place[] {
  const long = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
  if (long < 190) return [];
  const [dx, dy] = [(bx - ax) / long, (by - ay) / long];
  const t = clamp(long * 0.52, 95, long - 85);
  return [{ kind: "ramp", x: ax + dx * t, y: ay + dy * t, dx, dy, building: -1, block: -1 }];
}

/**
 * Ramps on the floor of a storm channel, where it runs straight on. Never right before a bridge, or
 * you would fly into it, and not next to a way out.
 */
function channelRamps({ waters, crossings }: Ground, rng: Rng): Place[] {
  const out: Place[] = [];
  waters.forEach((water, w) => {
    if (water.kind !== "channel") return;
    const s = new Stream(water);
    for (let at = water.town[0] + 3; at < water.town[1] - 3; at++) {
      const [[ax, ay], [bx, by]] = [s.way(at - 2), s.way(at + 2)];
      if (ax * bx + ay * by < 0.97) continue;
      if (water.ramps.some((r) => Math.abs((r.top + r.foot) / 2 - at) < 2.4)) continue;
      const way = rng.next() < 0.5 ? -1 : 1;
      const [dx, dy] = [s.way(at)[0] * way, s.way(at)[1] * way];
      const [x, y] = s.spot(at, (rng.next() < 0.5 ? -1 : 1) * s.half(at) * 0.35);
      const free = crossings.every((c) => {
        if (c.water !== w) return true;
        const [ex, ey] = [(c.ax + c.bx) / 2 - x, (c.ay + c.by) / 2 - y];
        const ahead = ex * dx + ey * dy;
        return ahead < -25 || ahead > 85 || Math.abs(ey * dx - ex * dy) > 90;
      });
      if (!free) continue;
      out.push({ kind: "ramp", x, y, dx, dy, building: -1, block: -1, deep: water.deep });
    }
  });
  return out;
}

/** A choice from a list, never two closer than `gap` metres, or that close to one of `others`. */
function spread(
  list: Place[],
  count: number,
  gap: number,
  rng: Rng,
  others: Place[] = [],
): Place[] {
  const left = list.map((p) => ({ p, dice: rng.next() })).sort((a, b) => a.dice - b.dice);
  const out: Place[] = [];
  for (const { p } of left) {
    if (out.length >= count) break;
    const clear = (q: Place) => off(q, p.x, p.y) >= gap;
    if (out.every(clear) && others.every(clear)) out.push(p);
  }
  return out;
}

/** What a building looks like once it has this job, how high it gets, and the sign on its roof. */
export const JOBS: Partial<Record<PlaceKind, { design: string; high: number; mark: SpotName }>> = {
  bank: { design: "bank", high: 13, mark: "markbank" },
  safehouse: { design: "safehouse", high: 8, mark: "marksafe" },
  hospital: { design: "hospital", high: 20, mark: "markhospital" },
  police: { design: "police-station", high: 14, mark: "markpolice" },
  "chop-shop": { design: "chop-shop", high: 8, mark: "markchop" },
  respray: { design: "respray", high: 6, mark: "markspray" },
  store: { design: "store", high: 6, mark: "markstore" },
};
