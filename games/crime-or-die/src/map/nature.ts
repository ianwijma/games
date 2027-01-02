/**
 * Wild land: grassland, woodland, wetland, savannah, bushland and two deserts. It takes the place of farms on
 * whole blocks of the countryside, so everything that works there works here too. One number decides who
 * may be neighbours: how dry it is. Next to each other they differ by one step at most, so a marsh never
 * touches a desert. The ideas are in research 38.
 */
import { blob, type Extras, type Point, smooth } from "./extras";
import { cos, type Rng, sin, TAU } from "./num";
import { area, type Box, holder, inset, type Poly, spanAt, tightBox } from "./poly";
import { numberOf, type Settings } from "./settings";
import { PARK, PATH, ROAD, SPOT, type SpotName } from "./types";

export type Nature =
  | "grassland"
  | "woodland"
  | "wetland"
  | "savannah"
  | "bushland"
  | "sandy-desert"
  | "red-desert";

/** From wet to dry. A farm counts as 1. */
const DRY: Record<Nature, number> = {
  wetland: 0,
  grassland: 1,
  woodland: 1,
  savannah: 2,
  bushland: 2,
  "sandy-desert": 3,
  "red-desert": 3,
};
const FARM = 1;
export const NATURE_PARK: Record<Nature, number> = {
  grassland: PARK.grassland,
  woodland: PARK.woodland,
  wetland: PARK.wetland,
  savannah: PARK.savannah,
  bushland: PARK.bushland,
  "sandy-desert": PARK.sandy,
  "red-desert": PARK.red,
};

/** What grows in each climate, compared with the settings. */
const CLIMATES: Record<string, readonly [wet: number, green: number, half: number, dry: number]> = {
  green: [1, 1, 0, 0],
  mild: [0.6, 1, 0.8, 0],
  dry: [0, 0.5, 1, 1],
  all: [1, 1, 1, 1],
};

export interface Land {
  block: number;
  x: number;
  y: number;
  size: number;
}

/** Which blocks of the countryside are wild, and what grows there. */
export function chooseNature(
  settings: Settings,
  lands: readonly Land[],
  island: { index: number; x: number; y: number },
  rng: Rng,
): Map<number, Nature> {
  const out = new Map<number, Nature>();
  const share = numberOf(settings, "wild-share") / 100;
  if (share <= 0 || lands.length === 0) return out;
  const part = (n: string) => numberOf(settings, `wild-${n}`);
  // The dice always fall the same number of times, whatever the settings say.
  const [climateRoll, angle, desertRoll] = [rng.next(), rng.range(0, TAU), rng.next()];
  const wish = String(settings["wild-climate"]);
  // Mixed: green round the main city, and something else on every other island.
  const climate =
    wish !== "mixed" ? wish : island.index === 0 ? "mild" : climateRoll < 0.4 ? "green" : "dry";
  const [wet, green, half, dry] = CLIMATES[climate] ?? CLIMATES.all ?? [1, 1, 1, 1];
  const parts: Record<Nature, number> = {
    wetland: part("wetland") * wet,
    grassland: part("grassland") * green,
    woodland: part("woodland") * green,
    savannah: part("savannah") * half,
    bushland: part("bushland") * half,
    "sandy-desert": 0,
    "red-desert": 0,
  };
  const kind = String(settings["desert-kind"]);
  // Gold and red sand clash, so an island has one of them.
  const red = kind === "red" || (kind === "mixed" && desertRoll < 0.5);
  parts[red ? "red-desert" : "sandy-desert"] = part("desert") * dry;
  const names = Object.keys(DRY) as Nature[];
  const total = names.reduce((sum, n) => sum + parts[n], 0);
  if (total <= 0) return out;

  // The farms stay close to the city, and the wild lies behind them.
  const far = (l: Land) =>
    (l.x - island.x) * (l.x - island.x) + (l.y - island.y) * (l.y - island.y);
  const want = lands.reduce((sum, l) => sum + l.size, 0) * share;
  const ranked = lands
    .map((l) => ({ l, s: far(l) * rng.range(0.8, 1.2) }))
    .sort((p, q) => q.s - p.s || p.l.block - q.l.block);
  const wild: Land[] = [];
  let got = 0;
  for (const { l } of ranked) {
    if (got > 0 && got + l.size / 2 > want) break;
    wild.push(l);
    got += l.size;
  }

  // Sorted along one direction over the island, from wet to dry.
  const [c, s] = [cos(angle), sin(angle)];
  const along = wild
    .map((l) => ({ l, s: l.x * c + l.y * s + rng.range(-160, 160) }))
    .sort((p, q) => p.s - q.s || p.l.block - q.l.block)
    .map(({ l }) => l);
  const steps = [0, 1, 2, 3].map((d) =>
    names.reduce((sum, n) => sum + (DRY[n] === d ? parts[n] : 0), 0),
  );
  const step = new Map<number, number>();
  let done = 0;
  for (const l of along) {
    let at = ((done + l.size / 2) / got) * total;
    let d = 0;
    while (d < 3 && at >= (steps[d] as number)) at -= steps[d++] as number;
    while (d > 0 && steps[d] === 0) d--;
    while (d < 3 && steps[d] === 0) d++;
    step.set(l.block, d);
    done += l.size;
  }
  settle(lands, step);

  /** The first of a step decides, and who lies next to it mostly follows. */
  for (const l of along) {
    const d = step.get(l.block) as number;
    const [pick, follow] = [rng.next(), rng.next()];
    const options = names.filter((n) => DRY[n] === d && parts[n] > 0);
    // A step that had to come in between is made too when it is switched off.
    if (options.length === 0)
      options.push(d === 1 ? "grassland" : d === 0 ? "wetland" : "bushland");
    const beside = wild.find(
      (o) => o !== l && touch(l, o) && options.includes(out.get(o.block) as Nature),
    );
    if (beside && follow < 0.5) {
      out.set(l.block, out.get(beside.block) as Nature);
      continue;
    }
    let roll = pick * options.reduce((sum, n) => sum + (parts[n] || 1), 0);
    let chosen = options[0] as Nature;
    for (const n of options) {
      roll -= parts[n] || 1;
      if (roll < 0) {
        chosen = n;
        break;
      }
    }
    out.set(l.block, chosen);
  }
  return out;
}

/** About whether two blocks lie side by side: they are closer than their sizes together. */
export const touch = (a: Land, b: Land): boolean => {
  const reach = 0.72 * (Math.sqrt(a.size) + Math.sqrt(b.size)) + 24;
  return (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y) < reach * reach;
};

/** Makes blocks wetter until no two neighbours differ by more than one step. It only goes down, so it ends. */
export function settle(lands: readonly Land[], step: Map<number, number>) {
  for (let changed = true; changed; ) {
    changed = false;
    for (const a of lands) {
      const own = step.get(a.block);
      if (own === undefined) continue;
      for (const b of lands) {
        if (a === b || !touch(a, b)) continue;
        const other = step.get(b.block) ?? FARM;
        if (own <= other + 1) continue;
        step.set(a.block, other + 1);
        changed = true;
        break;
      }
    }
  }
}

const HECTARE = 10_000;

/** Metres of a square of `Kept`. */
const CELL = 32;
/** A piece of a line with room on both sides of it, or a round: then both ends are its middle. */
interface Bare {
  a: Point;
  b: Point;
  room: number;
  isRound: boolean;
}
/**
 * Where no plant comes: along paths, and in rounds such as water, a clearing or a camp. On a grid, so a plant only looks at what lies
 * close to it. On a big island that is a few pieces of path, and not the thousands that there are.
 */
class Kept {
  private readonly cells = new Map<number, Bare[]>();
  private static key(i: number, j: number) {
    return i * 1_000_003 + j;
  }
  private add(own: Bare) {
    const { a, b } = own;
    // A hair more than its room, so what is rounded off never puts it in one square too few.
    const room = own.room + 0.001;
    const [i0, i1] = [Math.min(a[0], b[0]) - room, Math.max(a[0], b[0]) + room];
    const [j0, j1] = [Math.min(a[1], b[1]) - room, Math.max(a[1], b[1]) + room];
    for (let i = Math.floor(i0 / CELL); i <= Math.floor(i1 / CELL); i++) {
      for (let j = Math.floor(j0 / CELL); j <= Math.floor(j1 / CELL); j++) {
        const key = Kept.key(i, j);
        const list = this.cells.get(key);
        if (list) list.push(own);
        else this.cells.set(key, [own]);
      }
    }
  }
  round(x: number, y: number, r: number) {
    this.add({ a: [x, y], b: [x, y], room: r, isRound: true });
  }
  line(points: readonly Point[], half: number) {
    for (let i = 0; i + 1 < points.length; i++) {
      this.add({ a: points[i] as Point, b: points[i + 1] as Point, room: half, isRound: false });
    }
  }
  /** Whether nothing of it lies within `r` metres. */
  open(x: number, y: number, r: number): boolean {
    const [i1, j1] = [Math.floor((x + r) / CELL), Math.floor((y + r) / CELL)];
    for (let i = Math.floor((x - r) / CELL); i <= i1; i++) {
      for (let j = Math.floor((y - r) / CELL); j <= j1; j++) {
        for (const { a, b, room, isRound } of this.cells.get(Kept.key(i, j)) ?? []) {
          if (isRound ? near(a[0] - x, a[1] - y, room + r) : offLine(x, y, a, b) < room + r) {
            return false;
          }
        }
      }
    }
    return true;
  }
}

/** One block of wild land, in its own directions: `u` along its long side, `v` across. */
class Wild {
  readonly box: Box;
  readonly inner: Poly;
  readonly hectares: number;
  private readonly kept = new Kept();
  /** Whether it lies on the block, and not too close to its edge. Every single plant asks. */
  readonly isOn: (x: number, y: number) => boolean;
  constructor(
    readonly out: Extras,
    readonly land: Poly,
    readonly rng: Rng,
  ) {
    this.box = tightBox(land);
    this.inner = inset(land, (tag) => (tag === ROAD.highway ? 9 : 5));
    this.isOn = holder(this.inner);
    this.hectares = this.inner.x.length < 3 ? 0 : area(this.inner) / HECTARE;
  }
  at(u: number, v: number): Point {
    const { ux, uy } = this.box;
    return [u * ux - v * uy, u * uy + v * ux];
  }
  has(x: number, y: number, r = 0): boolean {
    if (!this.isOn(x, y)) return false;
    if (r === 0) return true;
    return [0, 1, 2, 3, 4, 5].every((k) => {
      const a = (k / 6) * TAU;
      return this.isOn(x + cos(a) * r, y + sin(a) * r);
    });
  }
  /** A spot with this much room round it, away from what is there. Null when there is none. */
  spot(r: number, tries = 24): Point | null {
    const { u0, u1, v0, v1 } = this.box;
    for (let k = 0; k < tries; k++) {
      const [x, y] = this.at(this.rng.range(u0, u1), this.rng.range(v0, v1));
      if (this.has(x, y, r) && this.open(x, y, r)) return [x, y];
    }
    return null;
  }
  open(x: number, y: number, r: number): boolean {
    return this.kept.open(x, y, r);
  }
  keep(x: number, y: number, r: number) {
    this.kept.round(x, y, r);
  }
  /** Ground of another kind, without straight sides. */
  patch(x: number, y: number, r: number, kind: number) {
    this.out.path(blob(x, y, r, this.rng), kind);
  }
  /** A winding line right across the block. `drift`: how far it leaves the straight one. */
  across(way: "u" | "v", at: number, drift: number): Point[] {
    const { box, rng } = this;
    const [a0, a1] = way === "u" ? [box.u0, box.u1] : [box.v0, box.v1];
    const count = Math.max(3, Math.round((a1 - a0) / 70));
    const raw = Array.from({ length: count + 1 }, (_, k): Point => {
      const a = a0 + ((a1 - a0) * k) / count;
      const b = at + (k === 0 || k === count ? 0 : rng.range(-drift, drift));
      return way === "u" ? this.at(a, b) : this.at(b, a);
    });
    // Only the longest piece that lies on the block.
    let best: Point[] = [];
    let now: Point[] = [];
    for (const p of smooth(raw, false, 2)) {
      if (this.isOn(p[0], p[1])) now.push(p);
      else now = [];
      if (now.length > best.length) best = now;
    }
    return best;
  }
  stroke(points: Point[], wide: number, kind: number, room = 1.5) {
    if (points.length < 2) return;
    this.out.stroke(points, false, wide / 2, kind);
    this.kept.line(points, wide / 2 + room);
  }
  /** Keeps so many metres on both sides of a line free. */
  avoid(points: Point[], half: number) {
    this.kept.line(points, half);
  }
  put(name: SpotName, x: number, y: number, angle = this.rng.range(0, TAU)) {
    if (this.isOn(x, y)) this.out.spot(SPOT[name], x, y, cos(angle), sin(angle));
  }
  /** So many of them per hectare, loose over the block. `where`: only there. */
  sow(name: SpotName, perHectare: number, room: number, where?: (x: number, y: number) => boolean) {
    const { u0, u1, v0, v1 } = this.box;
    const { rng } = this;
    const wide = ((u1 - u0) * (v1 - v0)) / HECTARE;
    const count = Math.round(wide * perHectare);
    for (let k = 0; k < count; k++) {
      const [x, y] = this.at(rng.range(u0, u1), rng.range(v0, v1));
      const angle = rng.range(0, TAU);
      if (!this.isOn(x, y) || !this.open(x, y, room) || (where && !where(x, y))) continue;
      this.out.spot(SPOT[name], x, y, cos(angle), sin(angle));
    }
  }
  /** A ring of the same thing round a spot. */
  ring(name: SpotName, x: number, y: number, r: number, count: number) {
    for (let k = 0; k < count; k++) {
      const a = ((k + this.rng.range(-0.3, 0.3)) / count) * TAU;
      this.put(name, x + cos(a) * r, y + sin(a) * r, a);
    }
  }
  /** Tents round a fire, with a car that brought them. */
  camp(tents: number) {
    const at = this.spot(13);
    if (!at) return;
    const [x, y] = at;
    this.keep(x, y, 12);
    this.patch(x, y, 9, PATH.dirt);
    this.put("fire", x, y);
    this.ring("tent", x, y, 7.5, tents);
    this.put("car", x + 11, y + 2);
  }
}
const near = (dx: number, dy: number, r: number): boolean => dx * dx + dy * dy < r * r;
function offLine(x: number, y: number, [ax, ay]: Point, [bx, by]: Point): number {
  const [ex, ey] = [bx - ax, by - ay];
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
  const [dx, dy] = [x - ax - ex * t, y - ay - ey * t];
  return Math.sqrt(dx * dx + dy * dy);
}

/** Lays one block of wild land. Its ground takes the colour of its `PARK`. */
export function layNature(
  out: Extras,
  land: Poly,
  nature: Nature,
  tracks: number,
  rng: Rng,
  /** Paths that somebody else lays over it: nothing comes on them. */
  paths: readonly Point[][] = [],
) {
  const w = new Wild(out, land, rng);
  if (w.hectares < 0.3) return;
  for (const p of paths) w.avoid(p, 2.6);
  // A dirt track from road to road, that bends where the ground asks for it.
  const { u0, u1 } = w.box;
  const wet = nature === "wetland";
  if (u1 - u0 > 110 && rng.next() * 100 < tracks) {
    const line = w.across("v", u0 + (u1 - u0) * rng.range(0.3, 0.7), wet ? 6 : 34);
    const first = line[0];
    const last = line[line.length - 1];
    if (wet) wetGround(w);
    w.stroke(line, wet ? 7 : 4.6, PATH.dirt, 3);
    if (first && last && line.length > 4) {
      reachRoad(w, first, last);
      // Jumps come on tracks, but not between the pools of a marsh.
      if (!wet) out.tracks.push([first, last]);
    }
  } else if (wet) wetGround(w);
  LAYOUTS[nature](w);
}

/** The ends of a track run on to the road, over the verge. */
function reachRoad(w: Wild, first: Point, last: Point) {
  const { ux, uy } = w.box;
  for (const [x, y] of [first, last]) {
    const u = x * ux + y * uy;
    const v = y * ux - x * uy;
    const span = spanAt(w.land, -uy, ux, -u);
    if (!span) continue;
    const end = Math.abs(span[0] - v) < Math.abs(span[1] - v) ? span[0] : span[1];
    if (Math.abs(end - v) < 14) w.out.stroke([w.at(u, v), w.at(u, end)], false, 2.3, PATH.dirt);
  }
}

/** Creeks that all run the same way, and pools on them. That direction is what makes it look real. */
function wetGround(w: Wild) {
  const { rng, box } = w;
  const deep = box.v1 - box.v0;
  const count = Math.max(1, Math.round(deep / 58));
  for (let k = 0; k < count; k++) {
    const at = box.v0 + (deep * (k + rng.range(0.3, 0.7))) / count;
    const line = w.across("u", at, 24).slice(1, -1);
    const wide = rng.range(9, 19);
    w.stroke(line, wide, PATH.water, 1);
    // It ends in a pool, not in a straight line.
    for (const end of [line[0], line[line.length - 1]]) {
      if (end) w.patch(end[0], end[1], wide * 0.72, PATH.water);
    }
    for (let i = 3; i < line.length - 3; i += 4) {
      const [x, y] = line[i] as Point;
      const r = rng.range(12, 30);
      if (rng.next() < 0.5 && w.has(x, y, r * 1.2)) {
        w.patch(x, y, r, PATH.water);
        w.keep(x, y, r);
      }
    }
  }
}

const LAYOUTS: Record<Nature, (w: Wild) => void> = {
  grassland(w) {
    const { rng, hectares } = w;
    const style = rng.int(4);
    if (style === 0) {
      // A flower meadow: bands of colour that lie about.
      for (let k = 0; k < hectares * 0.7; k++) {
        const at = w.spot(16, 4);
        if (at) w.patch(at[0], at[1], rng.range(9, 20), PATH.flowers);
      }
    } else if (style === 1) {
      // Turbines in a row, each with its own patch of gravel.
      const { u0, u1, v0, v1 } = w.box;
      const v = v0 + (v1 - v0) * rng.range(0.35, 0.65);
      for (let u = u0 + 60; u < u1 - 50; u += 115) {
        const [x, y] = w.at(u, v + rng.range(-14, 14));
        if (!w.has(x, y, 14) || !w.open(x, y, 8)) continue;
        w.patch(x, y, 8, PATH.dirt);
        w.keep(x, y, 9);
        w.put("turbine", x, y, 0.4);
      }
    } else if (style === 2) {
      // Hay in round bales, and a stone wall that nobody needs any more.
      w.sow("bales", 3, 3);
      const line = w.across("u", (w.box.v0 + w.box.v1) / 2 + rng.range(-60, 60), 20);
      for (let i = 0; i < line.length; i++) {
        const [x, y] = line[i] as Point;
        if (w.open(x, y, 2) && i % 7 !== 3) w.put("rock", x, y);
      }
    } else {
      // A festival, with a stage, tents and mud.
      const at = w.spot(46);
      if (at) {
        const [x, y] = at;
        w.keep(x, y, 44);
        w.patch(x, y, 20, PATH.dirt);
        w.put("bandstand", x, y - 24, 0);
        for (let k = 0; k < 26; k++) {
          const a = rng.range(0.1, 0.9) * (TAU / 2);
          const r = rng.range(24, 42);
          w.put(k % 5 === 0 ? "stall" : "tent", x + cos(a) * r, y + sin(a) * r);
        }
        w.ring("lamp", x, y, 21, 6);
      }
    }
    w.camp(2);
    w.sow("tree", 1.6, 5);
    w.sow("bush", 9, 2);
    w.sow("tuft", 26, 1);
  },

  woodland(w) {
    const { rng, hectares } = w;
    const pine = rng.next() < 0.45;
    // Clearings where the light falls in: one with a cabin, one with water, one where they cut.
    const cabin = w.spot(18);
    if (cabin) {
      const [x, y] = cabin;
      w.keep(x, y, 15);
      w.patch(x, y, 14, PATH.clearing);
      w.put("cabin", x, y);
      w.put("pallet", x + 9, y + 4);
      w.put("fire", x - 8, y + 5);
    }
    if (hectares > 6 && rng.next() < 0.6) {
      const lake = w.spot(48) ?? w.spot(34);
      if (lake) {
        const [x, y] = lake;
        const r = w.has(x, y, 48) ? 40 : 27;
        w.patch(x, y, r + 5, PATH.clearing);
        w.patch(x, y, r, PATH.water);
        w.keep(x, y, r + 5);
        w.out.path(
          [
            [x - 1.2, y],
            [x + 1.2, y],
            [x + 1.2, y + r + 3],
            [x - 1.2, y + r + 3],
          ],
          PATH.planks,
        );
        w.put("boat", x + 4, y + r * 0.45, 1.6);
        w.ring("reeds", x, y, r, 14);
      }
    }
    const cut = w.spot(26);
    if (cut && rng.next() < 0.6) {
      const [x, y] = cut;
      w.patch(x, y, 24, PATH.dirt);
      w.keep(x, y, 22);
      for (let k = 0; k < 14; k++) w.put("stump", x + rng.range(-17, 17), y + rng.range(-17, 17));
      w.put("logs", x - 5, y);
      w.put("logs", x + 6, y + 3);
    }
    for (let k = 0; k < hectares * 0.35; k++) {
      const at = w.spot(12, 5);
      if (!at) continue;
      w.patch(at[0], at[1], rng.range(8, 13), PATH.clearing);
      w.keep(at[0], at[1], 8);
    }
    w.camp(3);
    w.sow(pine ? "pine" : "tree", 78, 4);
    w.sow(pine ? "tree" : "pine", 12, 4);
    w.sow("bush", 26, 1.5);
    w.sow("boulder", 0.8, 5);
  },

  wetland(w) {
    const { rng } = w;
    // Drops of dry land with trees on them, long in the direction of the water.
    const { ux, uy } = w.box;
    for (let k = 0; k < w.hectares * 0.5; k++) {
      const at = w.spot(17, 6);
      if (!at) continue;
      const [x, y] = at;
      const [long, wide] = [rng.range(16, 30), rng.range(6, 10)];
      const drop = Array.from({ length: 14 }, (_, i): Point => {
        const a = (i / 14) * TAU;
        // Blunt at one end, pointed at the other.
        const [p, q] = [cos(a) * long, sin(a) * wide * (1 - 0.55 * cos(a))];
        return [x + p * ux - q * uy, y + p * uy + q * ux];
      });
      if (!drop.every(([px, py]) => w.isOn(px, py))) continue;
      w.out.path(smooth(drop, true, 1), PATH.clearing);
      for (let i = 0; i < 5; i++) {
        const p = rng.range(-0.7, 0.6) * long;
        w.put(i % 4 === 3 ? "bush" : "tree", x + p * ux, y + p * uy);
      }
      w.keep(x, y, 9);
    }
    // A walk of planks with a cabin on poles at the end of it.
    const { u0, u1 } = w.box;
    const walk = w.across("v", u0 + (u1 - u0) * rng.range(0.15, 0.85), 26);
    if (walk.length > 6) {
      w.out.stroke(walk, false, 1.2, PATH.planks);
      // On the first dry spot along it.
      const dry = walk.slice(2, -2).find(([x, y]) => w.open(x, y, 6) && w.has(x, y, 10));
      if (dry) {
        w.out.path(blob(...dry, 9, rng), PATH.planks);
        w.put("cabin", ...dry);
        w.put("boat", dry[0] + 12, dry[1] + 3);
      }
    }
    w.sow("reeds", 60, 0.5);
    w.sow("deadtree", 1.6, 3);
  },

  savannah(w) {
    const { rng } = w;
    const hole = w.spot(30);
    if (hole) {
      // Where all the paths meet: water, with fresh green round it.
      const [x, y] = hole;
      w.patch(x, y, 28, PATH.clearing);
      w.patch(x, y, 15, PATH.water);
      w.keep(x, y, 17);
      w.ring("reeds", x, y, 16, 8);
      w.ring("bush", x, y, 24, 9);
    }
    const rocks = w.spot(16);
    if (rocks) {
      const [x, y] = rocks;
      w.keep(x, y, 14);
      w.put("boulder", x, y);
      w.ring("boulder", x, y, 7, 4);
      w.ring("rock", x, y, 12, 9);
    }
    // Low green discs of old termite hills, at about even distances.
    for (let k = 0; k < w.hectares * 0.8; k++) {
      const at = w.spot(14, 4);
      if (!at) continue;
      w.patch(at[0], at[1], rng.range(6, 9), PATH.clearing);
      w.put("termite", at[0], at[1]);
      w.keep(at[0], at[1], 10);
    }
    w.camp(4);
    w.sow("acacia", 11, 6);
    w.sow("bush", 7, 2);
    w.sow("tuft", 48, 1);
  },

  bushland(w) {
    const { rng } = w;
    const place = w.spot(22);
    if (place) {
      // Something people left behind: a tank, a wind pump, a car without wheels.
      const [x, y] = place;
      w.patch(x, y, 17, PATH.dirt);
      w.keep(x, y, 16);
      w.put("windmill", x - 6, y - 5);
      w.put("wreck", x + 7, y + 4);
      w.put("barrel", x + 2, y - 8);
      w.put("shed", x + 6, y - 6);
    }
    for (let k = 0; k < w.hectares * 0.5; k++) {
      const at = w.spot(14, 4);
      if (at) w.patch(at[0], at[1], rng.range(7, 14), PATH.dirt);
    }
    w.camp(2);
    w.sow("gum", 20, 4);
    w.sow("bush", 34, 1.5);
    w.sow("tuft", 40, 1);
    w.sow("rock", 3, 2);
    w.sow("deadtree", 1.2, 3);
  },

  "sandy-desert"(w) {
    const { rng } = w;
    const oasis = w.spot(44) ?? w.spot(28);
    if (oasis && rng.next() < 0.6) {
      const [x, y] = oasis;
      w.patch(x, y, 30, PATH.clearing);
      w.patch(x, y, 15, PATH.water);
      w.keep(x, y, 32);
      w.ring("palm", x, y, 18, 13);
      w.ring("palm", x, y, 25, 11);
      w.ring("tent", x, y, 34, 4);
    } else {
      ruin(w);
    }
    if (rng.next() < 0.45) {
      const pump = w.spot(24);
      if (pump) {
        const [x, y] = pump;
        w.keep(x, y, 22);
        w.patch(x, y, 19, PATH.dirt);
        for (let k = 0; k < 3; k++) w.put("oilpump", x - 11 + k * 11, y + (k % 2) * 7, 0.3);
        w.put("barrel", x + 3, y - 9);
        w.put("tank", x - 4, y - 14);
      }
    }
    w.sow("tuft", 1.6, 1);
    w.sow("cactus", 0.9, 2);
    w.sow("rock", 0.8, 2);
    w.sow("bones", 0.12, 3);
  },

  "red-desert"(w) {
    const { rng, hectares } = w;
    if (hectares > 8 && rng.next() < 0.6) {
      // One big rock you see from far away.
      const r = Math.min(62, Math.sqrt(hectares) * 13);
      const at = w.spot(r * 1.15) ?? w.spot(r * 0.6);
      if (at) {
        const [x, y] = at;
        const own = w.has(x, y, r * 1.1) ? r : r * 0.55;
        w.patch(x, y, own, PATH.ore);
        w.patch(x + own * 0.1, y - own * 0.1, own * 0.6, PATH.dirt);
        w.keep(x, y, own + 4);
        for (let k = 0; k < own * 0.7; k++) {
          const a = rng.range(0, TAU);
          const d = Math.sqrt(rng.next()) * own * 0.8;
          w.put("redrock", x + cos(a) * d, y + sin(a) * d);
        }
      }
    } else {
      const mast = w.spot(20);
      if (mast) {
        const [x, y] = mast;
        w.keep(x, y, 16);
        w.patch(x, y, 13, PATH.dirt);
        w.put("radiomast", x, y);
        w.put("shed", x + 8, y + 4);
        w.put("wreck", x - 9, y - 3);
      }
    }
    // Dry creeks, with the only trees along them.
    const creek = w.across("u", (w.box.v0 + w.box.v1) / 2 + rng.range(-80, 80), 40);
    w.stroke(creek, 6, PATH.sand, 0);
    for (let i = 1; i < creek.length; i += 3) {
      const [x, y] = creek[i] as Point;
      if (rng.next() < 0.7) w.put("gum", x + rng.range(5, 9), y + rng.range(-6, 6));
    }
    w.camp(1);
    w.sow("tuft", 46, 1);
    w.sow("redrock", 1.4, 3);
    w.sow("bones", 0.15, 3);
  },
};

/** Walls and columns that stick out of the sand. */
function ruin(w: Wild) {
  const at = w.spot(22);
  if (!at) return;
  const [x, y] = at;
  w.keep(x, y, 20);
  w.patch(x, y, 17, PATH.paved);
  for (let k = 0; k < 8; k++) {
    w.put("column", x - 12 + (k % 4) * 8, y + (k < 4 ? -6 : 6), 0);
  }
  w.ring("rock", x, y, 17, 6);
}
