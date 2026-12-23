/**
 * Farmland. A whole block at once: a track from road to road, now and then a farm, and fields in one
 * of a few styles. Open land with room to drive, so most of it has no house at all.
 */
import type { Raise } from "./airport";
import { blob, circle, type Extras, type Point } from "./extras";
import { clamp, type Rng } from "./num";
import { area, type Box, cut, holds, inset, type Poly, spanAt, tightBox } from "./poly";
import { numberOf, type Settings } from "./settings";
import { PATH, ROAD, SPORT, SPOT, type SpotName } from "./types";

export type FarmStyle = "open" | "hedges" | "strips" | "fruit" | "small";
export interface FarmRules {
  /** A `FarmStyle`, or "mixed": every block rolls for one. */
  style: string;
  /** How wide a field is, in metres. The styles make them bigger or smaller. */
  field: number;
  /** Blocks with a farm, and blocks with a track, in a hundred. */
  farms: number;
  tracks: number;
}

export const farmRules = (settings: Settings): FarmRules => ({
  style: String(settings.farmland),
  field: numberOf(settings, "field-width"),
  farms: numberOf(settings, "farms"),
  tracks: numberOf(settings, "farm-tracks"),
});

/** How often each style comes up in a hundred when they are mixed. */
const OFTEN: [style: FarmStyle, often: number][] = [
  ["open", 36],
  ["hedges", 26],
  ["strips", 16],
  ["fruit", 14],
  ["small", 8],
];

const pick = <T>(list: [item: T, often: number][], rng: Rng): T => {
  let roll = rng.next() * list.reduce((sum, [, often]) => sum + often, 0);
  for (const [item, often] of list) {
    roll -= often;
    if (roll < 0) return item;
  }
  return (list[0] as [T, number])[0];
};

export const styleOf = (rules: FarmRules, rng: Rng): FarmStyle =>
  rules.style === "mixed" ? pick(OFTEN, rng) : (rules.style as FarmStyle);

/** What a field is used for. The first group is only a kind of ground, the others need more. */
type Crop = "wheat" | "maize" | "crops" | "soil" | "hay" | "rapeseed" | "tulips";
type Use = Crop | "pasture" | "wood" | "solar" | "orchard" | "vines" | "glass";

const LOOKS: Record<
  Exclude<FarmStyle, "small">,
  {
    /** Compared with the field width of the settings. */
    size: number;
    /** Metres left open between two fields. */
    gap: number;
    uses: [Use, number][];
  }
> = {
  open: {
    size: 1,
    gap: 4,
    uses: [
      ["wheat", 26],
      ["crops", 18],
      ["soil", 16],
      ["maize", 14],
      ["rapeseed", 11],
      ["hay", 10],
      ["solar", 5],
    ],
  },
  hedges: {
    size: 0.56,
    gap: 6,
    uses: [
      ["pasture", 27],
      ["hay", 18],
      ["wheat", 15],
      ["crops", 13],
      ["wood", 9],
      ["maize", 8],
      ["soil", 6],
      ["rapeseed", 4],
    ],
  },
  strips: {
    size: 0.27,
    gap: 4.4,
    uses: [
      ["crops", 24],
      ["tulips", 22],
      ["wheat", 16],
      ["soil", 14],
      ["hay", 12],
      ["rapeseed", 8],
      ["pasture", 4],
    ],
  },
  fruit: {
    size: 0.5,
    gap: 5,
    uses: [
      ["vines", 36],
      ["orchard", 34],
      ["glass", 12],
      ["tulips", 9],
      ["hay", 9],
    ],
  },
};

/** A part of the block in its own directions: `u` along its long side, `v` across. */
type Area = [u0: number, u1: number, v0: number, v1: number];

/** The yard of a farm: along the road, and away from it. In metres. */
const YARD = { wide: 74, deep: 58 };

class Block {
  readonly box: Box;
  /** The land without the verge along the road. */
  readonly inner: Poly;
  constructor(
    readonly out: Extras,
    readonly land: Poly,
    readonly raise: Raise,
    readonly rng: Rng,
  ) {
    this.box = tightBox(land);
    this.inner = inset(land, (tag) => (tag === ROAD.highway ? 9 : 5));
  }

  at(u: number, v: number): Point {
    const { ux, uy } = this.box;
    return [u * ux - v * uy, u * uy + v * ux];
  }
  has(u: number, v: number): boolean {
    return holds(this.inner, ...this.at(u, v));
  }

  /** Colours an area as far as it lies on the block. False when next to nothing of it does. */
  ground([u0, u1, v0, v1]: Area, kind: number, least = 4): boolean {
    const { ux, uy } = this.box;
    // A block can have dents, which can leave an area in pieces.
    const pieces = [this.inner]
      .flatMap((p) => cut(p, ux, uy, u0, 0))
      .flatMap((p) => cut(p, -ux, -uy, -u1, 0))
      .flatMap((p) => cut(p, -uy, ux, v0, 0))
      .flatMap((p) => cut(p, uy, -ux, -v1, 0))
      .filter((p) => p.x.length > 2 && area(p) >= least);
    for (const { x, y } of pieces) {
      // Without the tags, which are roads: on a path they mean something else.
      this.out.path({ x, y, tag: x.map(() => 0) }, kind);
    }
    return pieces.length > 0;
  }

  /** `turn` 0 faces along `u`, 1 along `v`, 2 and 3 the other way. */
  put(name: SpotName, u: number, v: number, turn = 0) {
    if (!this.has(u, v)) return;
    const { ux, uy } = this.box;
    const [dx, dy] = turn % 2 === 0 ? [ux, uy] : [-uy, ux];
    const s = turn > 1 ? -1 : 1;
    this.out.spot(SPOT[name], ...this.at(u, v), dx * s, dy * s);
  }

  /** How far the land reaches across at `u`. Null outside it. */
  across(u: number): [number, number] | null {
    return spanAt(this.inner, -this.box.uy, this.box.ux, -u);
  }

  /** The road on this side of the block is a highway, which nobody gets off here. */
  closed(side: number): boolean {
    const { land, box } = this;
    const middle = (box.v0 + box.v1) / 2;
    return land.tag.some((tag, i) => {
      if (tag !== ROAD.highway) return false;
      const j = (i + 1) % land.x.length;
      const v = (k: number) => (land.y[k] as number) * box.ux - (land.x[k] as number) * box.uy;
      const u = (k: number) => (land.x[k] as number) * box.ux + (land.y[k] as number) * box.uy;
      return Math.abs(u(j) - u(i)) > Math.abs(v(j) - v(i)) && (v(i) - middle) * side > 0;
    });
  }
}

/**
 * Lays one block of farmland. `flat`: it does not lie on a slope, so big flat things fit. Without
 * `rules.farms` there is no house on it.
 */
export function layFarm(
  out: Extras,
  land: Poly,
  style: Exclude<FarmStyle, "small">,
  rules: FarmRules,
  flat: boolean,
  raise: Raise,
  rng: Rng,
) {
  const b = new Block(out, land, raise, rng);
  if (b.inner.x.length < 3) return;
  const { u0, u1, v0, v1 } = b.box;
  const long = u1 - u0;
  const look = LOOKS[style];
  const half = 2.3;
  const track =
    long > 110 && rng.next() * 100 < rules.tracks ? u0 + long * rng.range(0.32, 0.68) : null;
  let fields: Area[] =
    track === null
      ? [[u0, u1, v0, v1]]
      : [
          [u0, track - half, v0, v1],
          [track + half, u1, v0, v1],
        ];
  if (rng.next() * 100 < rules.farms) {
    const yard = layYard(b, track === null ? null : track + half, style, flat);
    if (yard) fields = fields.flatMap((f) => without(f, yard));
  }
  let last: Use | null = null;
  let glass = 0;
  const target = rules.field * look.size;
  const all = fields.flatMap((f) =>
    style === "strips" ? strips(f, target, rules.field, rng) : split(f, target, rng),
  );
  for (const whole of all) {
    const g = look.gap / 2;
    const f: Area = [whole[0] + g, whole[1] - g, whole[2] + g, whole[3] - g];
    if (f[1] - f[0] < 9 || f[3] - f[2] < 9) continue;
    if (style === "open" && flat && watered(b, f)) continue;
    let use = pick(look.uses, rng);
    if (use === last) use = pick(look.uses, rng);
    if (use === "glass" && (++glass > 2 || !flat)) use = "orchard";
    if (use === "solar" && !flat) use = "hay";
    last = use;
    grow(b, f, use);
    if (style === "hedges") hedge(b, whole);
    // A ditch on one side of every strip.
    if (style === "strips")
      b.ground([whole[1] - 1.1, whole[1] + 1.1, whole[2], whole[3]], PATH.water, 20);
  }
  if (track !== null) {
    b.ground([track - half, track + half, v0 - 9, v1 + 9], PATH.dirt);
    const ends = b.across(track);
    if (ends) out.tracks.push([b.at(track, ends[0]), b.at(track, ends[1])]);
  }
  if (style === "open" || style === "strips") windbreak(b);
}

/** What is left of an area next to and behind a yard that lies at one of its two roads. */
function without(f: Area, y: Area): Area[] {
  if (y[1] <= f[0] || y[0] >= f[1]) return [f];
  const [lo, hi] = [Math.max(f[0], y[0]), Math.min(f[1], y[1])];
  const atStart = y[2] - f[2] < f[3] - y[3];
  const parts: Area[] = [
    [f[0], y[0], f[2], f[3]],
    [y[1], f[1], f[2], f[3]],
    atStart ? [lo, hi, y[3], f[3]] : [lo, hi, f[2], y[2]],
  ];
  return parts.filter((p) => p[1] - p[0] > 12 && p[3] - p[2] > 12);
}

/** Cuts an area in two, over and over, until no side is much longer than a field. */
function split(f: Area, target: number, rng: Rng): Area[] {
  const [wide, deep] = [f[1] - f[0], f[3] - f[2]];
  if (Math.max(wide, deep) < target * 1.55) return [f];
  const at = rng.range(0.36, 0.64);
  const [one, two]: [Area, Area] =
    wide > deep
      ? [
          [f[0], f[0] + wide * at, f[2], f[3]],
          [f[0] + wide * at, f[1], f[2], f[3]],
        ]
      : [
          [f[0], f[1], f[2], f[2] + deep * at],
          [f[0], f[1], f[2] + deep * at, f[3]],
        ];
  return [...split(one, target, rng), ...split(two, target, rng)];
}

/** Long narrow fields next to each other, all running from road to road. */
function strips(f: Area, target: number, field: number, rng: Rng): Area[] {
  const [wide, deep] = [f[1] - f[0], f[3] - f[2]];
  const count = Math.max(1, Math.round(wide / target));
  const rows = Math.max(1, Math.round(deep / (field * 1.9)));
  const at = [f[0]];
  for (let k = 1; k < count; k++) at.push(f[0] + (wide * (k + rng.range(-0.18, 0.18))) / count);
  at.push(f[1]);
  return at
    .slice(1)
    .flatMap((u1, k) =>
      Array.from(
        { length: rows },
        (_, r): Area => [
          at[k] as number,
          u1,
          f[2] + (deep * r) / rows,
          f[2] + (deep * (r + 1)) / rows,
        ],
      ),
    );
}

/** A round field with an arm that waters it, or two side by side. False when there is no room. */
function watered(b: Block, f: Area): boolean {
  const { rng, box } = b;
  const [wide, deep] = [f[1] - f[0], f[3] - f[2]];
  const r = Math.min(150, Math.min(wide, deep) / 2);
  if (r < 52 || rng.next() > 0.6) return false;
  const count = clamp(Math.floor(Math.max(wide, deep) / (r * 2)), 1, 3);
  const spots = Array.from({ length: count }, (_, k): [number, number] => {
    const t = (k + 0.5) / count;
    return wide > deep ? [f[0] + wide * t, f[2] + deep / 2] : [f[0] + wide / 2, f[2] + deep * t];
  }).filter(([u, v]) => circle(0, 0, r, 12).every(([du, dv]) => b.has(u + du, v + dv)));
  if (spots.length === 0) return false;
  for (const [u, v] of spots) {
    const [x, y] = b.at(u, v);
    b.out.path(circle(x, y, r, 36), PATH.crops);
    b.out.field(x, y, box.ux, box.uy, r * 2, r * 2, SPORT.watered);
  }
  return true;
}

function grow(b: Block, f: Area, use: Use) {
  const { rng } = b;
  const [u0, u1, v0, v1] = f;
  const [wide, deep] = [u1 - u0, v1 - v0];
  const spot = (): [number, number] => [rng.range(u0 + 3, u1 - 3), rng.range(v0 + 3, v1 - 3)];
  switch (use) {
    case "pasture": {
      if (!b.ground(f, PATH.clearing, 200)) return;
      fence(b, f);
      if (rng.next() < 0.35 && Math.min(wide, deep) > 40) {
        const [u, v] = [rng.range(u0 + 16, u1 - 16), rng.range(v0 + 16, v1 - 16)];
        if (circle(0, 0, 13, 8).every(([du, dv]) => b.has(u + du, v + dv))) {
          b.out.path(blob(...b.at(u, v), 9, rng), PATH.water);
          return;
        }
      }
      for (let k = 1 + rng.int(4); k > 0; k--) b.put("tree", ...spot());
      return;
    }
    case "wood":
      for (let u = u0 + 4; u < u1 - 2; u += 8) {
        for (let v = v0 + 4; v < v1 - 2; v += 8) {
          const [du, dv] = [rng.range(-3, 3), rng.range(-3, 3)];
          if (rng.next() < 0.78) b.put("tree", u + du, v + dv);
        }
      }
      return;
    case "solar": {
      if (!b.ground(f, PATH.clearing, 400)) return;
      const [mu, mv] = [(u0 + u1) / 2, (v0 + v1) / 2];
      const [hu, hv] = [Math.min(wide / 2 - 8, 62), Math.min(deep / 2 - 8, 40)];
      for (let v = mv - hv; v <= mv + hv; v += 7.5) {
        for (let u = mu - hu; u <= mu + hu; u += 6.6) b.put("solar", u, v);
      }
      fence(b, f);
      return;
    }
    case "orchard": {
      if (!b.ground(f, PATH.orchard, 200)) return;
      const rowsAlong = wide > deep;
      const [a0, a1, c0, c1] = rowsAlong ? [u0, u1, v0, v1] : [v0, v1, u0, u1];
      for (let c = c0 + 5; c < c1 - 3; c += 9) {
        for (let a = a0 + 5; a < a1 - 3; a += 8) {
          if (rng.next() < 0.05) continue;
          if (rowsAlong) b.put("fruittree", a, c);
          else b.put("fruittree", c, a);
        }
      }
      return;
    }
    case "vines":
      b.ground(f, PATH.vines, 200);
      return;
    case "glass": {
      const [w, d] = [Math.min(wide - 6, 64), Math.min(deep - 6, 46)];
      const [mu, mv] = [(u0 + u1) / 2, (v0 + v1) / 2];
      if (w < 24 || d < 20 || !clear(b, mu, mv, w, d)) {
        b.ground(f, PATH.tulips, 200);
        return;
      }
      b.ground([mu - w / 2 - 4, mu + w / 2 + 4, mv - d / 2 - 4, mv + d / 2 + 4], PATH.dirt);
      const [x, y] = b.at(mu, mv);
      b.raise(x, y, b.box.ux, b.box.uy, w, d, 5, "greenhouses");
      return;
    }
    default: {
      const kind = PATH[use];
      // One field that is being worked on: half of it is ploughed, with the tractor in between.
      const busy =
        use !== "tulips" && use !== "soil" && wide > 60 && deep > 40 && rng.next() < 0.16;
      if (busy) {
        const at = u0 + wide * rng.range(0.3, 0.7);
        b.ground([u0, at, v0, v1], PATH.soil, 100);
        b.ground([at, u1, v0, v1], kind, 100);
        b.put("tractor", at - 1.5, v0 + deep * rng.range(0.2, 0.8), 1);
      } else if (!b.ground(f, kind, 100)) return;
      if (use === "hay") {
        // Bales in the rows they fell in.
        for (let v = v0 + 9; v < v1 - 5; v += 17) {
          for (let u = u0 + rng.range(6, 22); u < u1 - 4; u += rng.range(15, 34))
            b.put("bales", u, v);
        }
      }
    }
  }
}

/** A building of this size, all four corners on the land? */
const clear = (b: Block, u: number, v: number, w: number, d: number): boolean =>
  [-1, 1].every((s) => [-1, 1].every((t) => b.has(u + (s * w) / 2, v + (t * d) / 2)));

/** A picket fence round a field, with a gate. */
function fence(b: Block, [u0, u1, v0, v1]: Area) {
  const [t, gate] = [0.14, b.rng.range(0.2, 0.7)];
  const at = u0 + (u1 - u0) * gate;
  b.ground([u0, at, v0, v0 + t * 2], PATH.picket, 0.5);
  b.ground([at + 5, u1, v0, v0 + t * 2], PATH.picket, 0.5);
  b.ground([u0, u1, v1 - t * 2, v1], PATH.picket, 0.5);
  b.ground([u0, u0 + t * 2, v0, v1], PATH.picket, 0.5);
  b.ground([u1 - t * 2, u1, v0, v1], PATH.picket, 0.5);
}

/** A hedge along two sides of a field, so each hedge comes once, with a gap to drive through. */
function hedge(b: Block, [u0, u1, v0, v1]: Area) {
  const { rng } = b;
  const thick = 0.9;
  const side = (
    from: number,
    to: number,
    line: (a: number, z: number) => Area,
    tree: (a: number) => [number, number],
  ) => {
    if (to - from < 24) return;
    const gap = from + (to - from) * rng.range(0.2, 0.75);
    b.ground(line(from, gap), PATH.hedge, 3);
    b.ground(line(gap + 7, to), PATH.hedge, 3);
    for (let a = from + rng.range(4, 14); a < to; a += rng.range(11, 27)) {
      if (Math.abs(a - gap - 3.5) > 6) b.put("tree", ...tree(a));
    }
  };
  side(
    v0,
    v1,
    (a, z) => [u0 - thick, u0 + thick, a, z],
    (a) => [u0, a],
  );
  side(
    u0,
    u1,
    (a, z) => [a, z, v0 - thick, v0 + thick],
    (a) => [a, v0],
  );
}

/** A row of trees against the wind along one side of the block. */
function windbreak(b: Block) {
  const { rng, land, box, out } = b;
  if (rng.next() < 0.35) return;
  const way = rng.int(4);
  const [nx, ny] = ([
    [box.ux, box.uy],
    [-box.uy, box.ux],
    [-box.ux, -box.uy],
    [box.uy, -box.ux],
  ][way] ?? [1, 0]) as [number, number];
  const n = land.x.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ax, ay] = [land.x[i] as number, land.y[i] as number];
    const [ex, ey] = [(land.x[j] as number) - ax, (land.y[j] as number) - ay];
    const len = Math.sqrt(ex * ex + ey * ey);
    // The land lies on the (-ey, ex) side of its edge.
    if (len < 12 || (-ey * nx + ex * ny) / len < 0.8) continue;
    const start = Math.ceil(len / 9);
    for (let k = 0; k < start; k++) {
      if (rng.next() < 0.08) continue;
      const t = (k + 0.5) / start;
      out.spot(SPOT.tree, ax + ex * t - (ey / len) * 3, ay + ey * t + (ex / len) * 3);
    }
  }
}

/**
 * A farm at one of the two long roads, next to the track when there is one: the house in front, barns
 * and silos behind. Returns the land it takes.
 */
function layYard(b: Block, beside: number | null, style: FarmStyle, flat: boolean): Area | null {
  const { rng, box } = b;
  const { wide, deep } = YARD;
  const ways = [-1, 1].filter((s) => !b.closed(s));
  const side = ways[rng.int(Math.max(1, ways.length))];
  if (side === undefined || box.v1 - box.v0 < deep + 30) return null;
  const middle =
    beside === null ? box.u0 + (box.u1 - box.u0) * rng.range(0.25, 0.75) : beside + wide / 2;
  // Where the road is slanted, the yard begins where all of it lies on the land.
  const ends = [-wide / 2, 0, wide / 2].map((d) => b.across(middle + d));
  if (ends.some((e) => e === null)) return null;
  const reach = ends as [number, number][];
  const line = side < 0 ? Math.max(...reach.map((e) => e[0])) : Math.min(...reach.map((e) => e[1]));
  /** Metres along the road from the middle of the yard, and metres away from the road. */
  const at = (a: number, d: number): [number, number] => [middle + a, line - d * side];
  if (![-0.49, 0.49].every((a) => b.has(...at(a * wide, deep)))) return null;
  const piece = (a0: number, a1: number, d0: number, d1: number): Area => {
    const [p, q] = [line - d0 * side, line - d1 * side];
    return [middle + a0, middle + a1, Math.min(p, q), Math.max(p, q)];
  };
  const raise = (a: number, d: number, w: number, depth: number, high: number, design: string) => {
    const [u, v] = at(a, d);
    if (!clear(b, u, v, w, depth)) return;
    // Its front looks at the road.
    b.raise(...b.at(u, v), -box.ux * side, -box.uy * side, w, depth, high, design);
  };
  const put = (name: SpotName, a: number, d: number, turn = rng.int(4)) =>
    b.put(name, ...at(a, d), turn);

  b.ground(piece(-wide / 2, wide / 2 - 2, -9, deep - 2), PATH.dirt);
  // The house stands in its own garden, away from the track.
  b.ground(piece(8, 34, -1, 25), PATH.clearing);
  raise(21, 13, 17, 12, 7, "farmhouse");
  raise(-17, 43, 31, 17, 8, "barn");
  if (rng.next() < 0.62) raise(-26, 17, 15, 18, 6.5, "barn");
  if (style === "fruit" && flat) raise(20, 43, 24, 15, 4, "greenhouses");
  else for (let k = rng.int(4); k > 0; k--) put("silo", 3 + k * 7, 46, 0);
  put("tractor", -3, rng.range(10, 28));
  if (rng.next() < 0.5) put("truck", -11, 20, 1);
  if (style === "strips" && rng.next() < 0.45) put("windmill", 25, 35, 0);
  for (let k = 0; k < 5; k++) if (rng.next() < 0.7) put("bales", -15 + k * 3.2, 30, 0);
  for (const a of [10, 32]) for (const d of [4, 22]) if (rng.next() < 0.75) put("tree", a, d);
  return piece(-wide / 2, wide / 2, 0, deep);
}
