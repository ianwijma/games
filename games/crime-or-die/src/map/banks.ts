/**
 * What a river and a storm channel look like: water between walls in town and between rocks outside
 * it, a promenade on one bank and a long park on the other, boats, low bridges. And the dry concrete
 * channel with its ramps, puddles and wrecks.
 */
import { circle, type Extras, type Point, polyOf } from "./extras";
import { clamp, type Rng } from "./num";
import { endOf } from "./railway";
import { numberOf, type Settings } from "./settings";
import { inStation } from "./stations";
import { Stream } from "./stream";
import type { Land } from "./taken";
import { CLIMB, climbAt } from "./trainstation";
import {
  type Crossing,
  FADES,
  type Ground,
  PATH,
  ROAD,
  SPOT,
  type SpotName,
  type Station,
  type Widths,
} from "./types";

/** Points with how deep they lie, in metres. */
type Sunk = [at: Point, deep: number, fades?: boolean];

function sink(out: Extras, points: Sunk[], kind: number) {
  const p = polyOf(points.map(([q]) => q));
  p.tag = points.map(([, deep, fades]) => Math.round(clamp(deep * 4, 0, 63)) + (fades ? FADES : 0));
  out.path(p, kind);
}

/** The first and the last spot along the water that has land beside it, on one bank. */
type Ends = [first: number, last: number];
/** How precisely those are found, as a part of the distance between two points of the line. */
const STEP = 0.1;

export function dressWaters(
  out: Extras,
  settings: Settings,
  ground: Ground,
  widths: Widths,
  land: Land,
  rng: Rng,
) {
  const life = numberOf(settings, "river-life") / 100;
  ground.waters.forEach((water, w) => {
    const s = new Stream(water);
    const bridges = ground.crossings.filter((c) => c.water === w);
    // The coast rarely lies square to the water, so each bank has its own ends. Measured in steps of
    // a few metres: with whole points the water stopped short of a narrow beach.
    const endsOf = (side: number): Ends => {
      const dry = (at: number) => land.at(...s.spot(at, side * (s.half(at) + 2)));
      let [first, last] = water.town;
      while (last + STEP < s.count - 1 && dry(last + STEP)) last += STEP;
      while (first - STEP > 0 && dry(first - STEP)) first -= STEP;
      return [first, last];
    };
    const [right, left] = [endsOf(-1), endsOf(1)];
    if (water.kind === "river") {
      river(out, s, bridges, (side) => (side > 0 ? left : right), widths, life, rng);
      return;
    }
    const shore = Math.max(right[1], left[1]);
    if (water.kind === "railway") {
      const { stations, stops } = ground.transit;
      const own = stations.filter((o) => stops[o.stop]?.system === "train");
      cutting(out, s, bridges, shore, widths, own);
    } else channel(out, s, bridges, shore, widths, life, rng);
  });
  for (const c of ground.crossings) deck(out, c, widths);
}

/** Far enough from every bridge? */
const clearOf = (bridges: Crossing[], [x, y]: Point, r: number): boolean =>
  bridges.every((c) => {
    const [ex, ey] = [c.bx - c.ax, c.by - c.ay];
    const long = ex * ex + ey * ey || 1;
    const t = clamp(((x - c.ax) * ex + (y - c.ay) * ey) / long, 0, 1);
    const [dx, dy] = [c.ax + ex * t - x, c.ay + ey * t - y];
    return dx * dx + dy * dy > r * r;
  });

function deck(out: Extras, c: Crossing, widths: Widths) {
  const [ex, ey] = [c.bx - c.ax, c.by - c.ay];
  const len = Math.sqrt(ex * ex + ey * ey) || 1;
  const [dx, dy] = [ex / len, ey / len];
  const half = (widths[c.road] as number) / 2;
  const at = (along: number, off: number): Point => [
    c.ax + dx * (along + off * c.skew) - dy * off,
    c.ay + dy * (along + off * c.skew) + dx * off,
  ];
  const side = c.road === ROAD.highway ? 1.6 : 3;
  const box = (more: number, wide: number): Point[] => [
    at(-more, -wide),
    at(len + more, -wide),
    at(len + more, wide),
    at(-more, wide),
  ];
  out.path(box(0, half + side), PATH.paved);
  // A bit longer, so there is no seam with the road on the bank.
  out.path(box(1, half), PATH.deck);
  for (const s of [-1, 1]) {
    for (const t of [0.12, 0.88]) {
      out.spot(SPOT.lamp, ...at(len * t, s * (half + side * 0.7)), dx * s, dy * s);
    }
  }
}

function river(
  out: Extras,
  s: Stream,
  bridges: Crossing[],
  ends: (side: number) => Ends,
  widths: Widths,
  life: number,
  rng: Rng,
) {
  const { deep, banks, rises } = s.water;
  const [townFrom, town] = s.water.town;
  const inland = s.step(0);
  /** From the middle line to the road, and how much of that is bank. */
  const edge = (side: number): number => banks[side > 0 ? 0 : 1];
  const bank = (at: number, side: number): number => edge(side) - s.half(at);
  // At the source: the road round it, a strip of park, and then the water.
  const road = widths[s.water.road] as number;
  const top = rises ? (road / 2 + 1) / inland : 0;
  const pond = Math.min(s.half(0) * 1.2, edge(1) - 5, edge(-1) - 5);
  const from = rises ? top + (pond + 12) / inland : 0;
  /** Outside the dense part of town the banks are rocks and grass. */
  const wild = (at: number): boolean => at < s.water.wild;
  const stops: number[] = [from];
  for (let i = Math.floor(from) + 1; i < s.count; i++) stops.push(i);
  // The walls stop where the land does, not at the next point of the line.
  for (const end of [...ends(-1), ...ends(1)]) {
    if (end > from && !stops.includes(end)) stops.push(end);
  }
  stops.sort((a, b) => a - b);

  // Water first, then the walls down to it, then the banks: what is higher covers what is lower.
  if (rises) {
    const middle = s.spot(from, 0);
    const [l, r] = [edge(1), -edge(-1)];
    out.path([s.spot(top, l), s.spot(from, l), s.spot(from, r), s.spot(top, r)], PATH.clearing);
    sink(
      out,
      circle(...middle, pond + 3, 20).map((p): Sunk => [p, 0]),
      PATH.stones,
    );
    sink(
      out,
      circle(...middle, pond, 20).map((p): Sunk => [p, deep]),
      PATH.river,
    );
  }
  for (let k = 0; k + 1 < stops.length; k++) {
    const [a, b] = [stops[k] as number, stops[k + 1] as number];
    const [ha, hb] = [s.half(a), s.half(b)];
    // It fades into the sea.
    const [fadeA, fadeB] = [!rises && a === 0, b >= s.count - 1];
    sink(
      out,
      [
        [s.spot(a, -ha), deep, fadeA],
        [s.spot(b, -hb), deep, fadeB],
        [s.spot(b, hb), deep, fadeB],
        [s.spot(a, ha), deep, fadeA],
      ],
      PATH.river,
    );
    const natural = wild(a);
    const [top0, foot0] = natural ? [1.5, -4.5] : [0, -0.7];
    for (const side of [-1, 1]) {
      if (a >= ends(side)[1] || b <= ends(side)[0]) continue;
      sink(
        out,
        [
          [s.spot(a, side * (ha + top0)), 0],
          [s.spot(b, side * (hb + top0)), 0],
          [s.spot(b, side * (hb + foot0)), deep],
          [s.spot(a, side * (ha + foot0)), deep],
        ],
        natural ? PATH.stones : PATH.bank,
      );
    }
  }

  // The banks. The wide one is a park with a path, the other a promenade.
  /** A strip along one bank, `in0` metres from the water to `out0` metres from the water. */
  const strip = (
    a: number,
    b: number,
    side: number,
    inner: (at: number) => number,
    outer: (at: number) => number,
    kind: number,
  ) => {
    out.path(
      [
        s.spot(a, side * inner(a)),
        s.spot(b, side * inner(b)),
        s.spot(b, side * outer(b)),
        s.spot(a, side * outer(a)),
      ],
      kind,
    );
  };
  const water = (more: number) => (at: number) => s.half(at) + more;
  const paved = (side: number) => (at: number) => s.half(at) + bank(at, side) * 0.42;
  const begin = rises ? from : Math.min(ends(-1)[0], ends(1)[0]);
  for (const [k, a] of stops.entries()) {
    const b = stops[k + 1];
    if (b === undefined) break;
    const natural = wild(a);
    for (const side of [-1, 1]) {
      if (a >= ends(side)[1] || b <= ends(side)[0]) continue;
      if (a >= town || b <= townFrom) {
        strip(a, b, side, water(0), water(4), PATH.quay);
        continue;
      }
      const wide = bank(b, side) > 14;
      const inner = water(natural ? 1.2 : 0);
      strip(a, b, side, inner, () => edge(side), wide || natural ? PATH.clearing : PATH.paved);
      if (wide) strip(a, b, side, paved(side), (at) => paved(side)(at) + 3.4, PATH.paved);
      if (!natural) {
        strip(a, b, side, water(0), water(1.1), PATH.quay);
        strip(a, b, side, water(1.1), water(1.35), PATH.fence);
      }
    }
  }
  if (life === 0) return;

  /** `off` metres from the water on this side. */
  const put = (
    name: SpotName,
    at: number,
    side: number,
    off: number,
    way: "along" | "water",
    r: number,
  ) => {
    const p = s.spot(at, side * (s.half(at) + off));
    if (!clearOf(bridges, p, r + 14)) return;
    const [dx, dy] = s.way(at);
    const [ux, uy] = way === "along" ? [dx * side, dy * side] : [dy * side, -dx * side];
    out.spot(SPOT[name], ...p, ux, uy);
  };
  const float = (name: SpotName, at: number, off: number, back: boolean, r: number) => {
    const p = s.spot(at, off);
    if (!clearOf(bridges, p, r + 13)) return;
    const [dx, dy] = s.way(at);
    out.spot(SPOT[name], ...p, back ? -dx : dx, back ? -dy : dy, -deep * 0.7);
  };
  const start = rises ? from + 0.6 : townFrom + 1;
  const leafy = rises ? from + (pond + 3) / inland : Math.max(begin, townFrom);
  for (const side of [-1, 1]) {
    // Trees and lamps in a row, benches that look at the water.
    let n = 0;
    for (let at = leafy + 0.2; at < town - 0.3; at += 10 / s.step(Math.floor(at)), n++) {
      const wide = bank(at, side);
      if (wide > 14) {
        if (n % 3 === 0) put("lamp", at, side, wide * 0.42 + 4.4, "along", 1);
        if (n % 4 === 1) put("bench", at, side, wide * 0.42 - 1.6, "along", 1);
        if (rng.next() < 0.62) {
          const near = rng.next() < 0.5;
          const off = near ? rng.range(3, wide * 0.36) : rng.range(wide * 0.62, wide - 3);
          const name = rng.next() < 0.75 ? "tree" : "bush";
          put(name, at + rng.range(-0.08, 0.08), side, off, "along", 2);
        }
      } else if (n % 3 === 0) put("lamp", at, side, wide - 1, "along", 1);
      else if (n % 3 === 1) {
        put(rng.next() < 0.8 ? "tree" : "planter", at, side, wide - 2, "along", 1.5);
      } else if (rng.next() < 0.5) put("bench", at, side, 2.8, "along", 1);
    }
    if (edge(side) - s.half(town) > 26) {
      for (let at = leafy + 3; at < town - 2; at += rng.range(5, 12)) {
        const roll = rng.next();
        const name =
          roll < 0.3 ? "kiosk" : roll < 0.55 ? "playset" : roll < 0.75 ? "statue" : "table";
        put(name, at, side, bank(at, side) * 0.76, name === "kiosk" ? "water" : "along", 4);
      }
    }
    // Moored boats: big ones near the sea, small ones further up, at jetties where it is wild.
    for (let at = start; at < town - 0.4; ) {
      const h = s.half(at);
      const roll = rng.next();
      if (wild(at)) {
        if (roll < 0.3 * Math.min(1.5, life) && clearOf(bridges, s.spot(at, side * h), 22)) {
          const w = 1.1 / s.step(Math.floor(at));
          strip(at - w, at + w, side, water(-11), water(2), PATH.planks);
          float("boat", at + 0.1, side * (h - 8), rng.next() < 0.5, 6);
        }
        at += rng.range(0.7, 2);
        continue;
      }
      const [name, long, half]: [SpotName, number, number] =
        at / town > 0.7 && roll < 0.3
          ? ["barge", 46, 5]
          : roll < 0.45
            ? ["trawler", 28, 4]
            : roll < 0.6
              ? ["tug", 25, 5]
              : ["boat", 10, 2.2];
      const size = long / s.step(Math.floor(at));
      if (h > half * 5 && rng.next() < 0.42 * life) {
        float(name, at + size / 2, side * (h - half - 1), rng.next() < 0.5, long * 0.4);
      }
      at += size + rng.range(0.1, 1);
    }
  }
}

function channel(
  out: Extras,
  s: Stream,
  bridges: Crossing[],
  shore: number,
  widths: Widths,
  life: number,
  rng: Rng,
) {
  const { deep, ramps, town, banks } = s.water;
  /** How far the sides slope in. */
  const lean = 6.5;
  const step = s.step(0);
  const edge = (side: number): number => banks[side > 0 ? 0 : 1];
  const back = ((widths[s.water.road] as number) / 2 + 4) / step;
  const from = back + lean / step;
  const stops = [from];
  for (let i = Math.floor(from) + 1; i < shore; i++) stops.push(i);
  stops.push(shore);
  const quad = (
    [a, b]: [number, number],
    one: (h: number) => number,
    two: (h: number) => number,
    [z0, z1]: [number, number],
    kind: number,
  ) => {
    const [ha, hb] = [s.half(a), s.half(b)];
    sink(
      out,
      [
        [s.spot(a, one(ha)), z0],
        [s.spot(b, one(hb)), z0],
        [s.spot(b, two(hb)), z1],
        [s.spot(a, two(ha)), z1],
      ],
      kind,
    );
  };
  for (let k = 0; k + 1 < stops.length; k++) {
    const part: [number, number] = [stops[k] as number, stops[k + 1] as number];
    quad(
      part,
      (h) => h - lean,
      (h) => lean - h,
      [deep, deep],
      PATH.channel,
    );
    quad(
      part,
      () => 1.6,
      () => -1.6,
      [deep, deep],
      PATH.puddle,
    );
    for (const side of [-1, 1]) {
      quad(
        part,
        (h) => side * h,
        (h) => side * (h - lean),
        [0, deep],
        PATH.slope,
      );
    }
  }
  // The floor runs on under the sea a little, until you can no longer see it.
  const wet = Math.min(shore + 0.7, s.count - 1);
  const [hs, hw] = [s.half(shore) - lean * 0.5, s.half(wet) - lean * 0.5];
  sink(
    out,
    [
      [s.spot(shore, hs), deep],
      [s.spot(shore, -hs), deep],
      [s.spot(wet, -hw), deep, true],
      [s.spot(wet, hw), deep, true],
    ],
    PATH.channel,
  );
  // The closed end inland: a sloping wall with the mouth of a sewer in it.
  const h0 = s.half(from);
  sink(
    out,
    [
      [s.spot(back, h0), 0],
      [s.spot(back, -h0), 0],
      [s.spot(from, lean - h0), deep],
      [s.spot(from, h0 - lean), deep],
    ],
    PATH.slope,
  );
  for (const side of [-1, 1]) {
    sink(
      out,
      [
        [s.spot(back, side * h0), 0],
        [s.spot(from, side * h0), 0],
        [s.spot(from, side * (h0 - lean)), deep],
      ],
      PATH.slope,
    );
  }
  out.spot(SPOT.culvert, ...s.spot(from - 1.5 / step, 0), ...s.way(from), -deep * 0.7);

  // Wide enough for a truck.
  const wide = 7.5;
  slopes(out, s, wide);
  verges(out, s, [back, ...stops], bridges, shore, () => false);
  waysIn(out, s, wide);
  if (life === 0) return;

  // What people leave down there.
  const names: [SpotName, number][] = [
    ["wreck", 0.2],
    ["trash", 0.3],
    ["tyres", 0.16],
    ["crate", 0.1],
    ["barrel", 0.12],
    ["fire", 0.05],
    ["pallet", 0.07],
  ];
  for (let at = from + 0.5; at < town[1]; at += rng.range(0.25, 1.1) / life) {
    let roll = rng.next();
    let name: SpotName = "trash";
    for (const [own, often] of names) {
      roll -= often;
      if (roll >= 0) continue;
      name = own;
      break;
    }
    const room = s.half(at) - lean - 2;
    const off = rng.range(0.35, 1) * room * (rng.next() < 0.5 ? -1 : 1);
    if (ramps.some((r) => Math.abs((r.top + r.foot) / 2 - at) < 1.2)) continue;
    const [ux, uy] = s.way(at + rng.range(-0.4, 0.4));
    out.spot(SPOT[name], ...s.spot(at, off), ux, uy, -deep * 0.7);
  }
}

/** Ramps along the side walls, so many metres wide. */
function slopes(out: Extras, s: Stream, wide: number) {
  const { deep, ramps } = s.water;
  for (const r of ramps) {
    const parts = 6;
    for (let k = 0; k < parts; k++) {
      const [t, u] = [k / parts, (k + 1) / parts];
      const [a, b] = [r.top + (r.foot - r.top) * t, r.top + (r.foot - r.top) * u];
      const [ha, hb] = [s.half(a), s.half(b)];
      sink(
        out,
        [
          [s.spot(a, r.side * ha), deep * t],
          [s.spot(b, r.side * hb), deep * u],
          [s.spot(b, r.side * (hb - wide)), deep * u],
          [s.spot(a, r.side * (ha - wide)), deep * t],
        ],
        PATH.ramp,
      );
      // The side of the ramp, down to the floor.
      sink(
        out,
        [
          [s.spot(a, r.side * (ha - wide)), deep * t],
          [s.spot(b, r.side * (hb - wide)), deep * u],
          [s.spot(b, r.side * (hb - wide - 0.4)), deep],
          [s.spot(a, r.side * (ha - wide - 0.4)), deep],
        ],
        PATH.bank,
      );
    }
  }
}

/** The verge between the road and the edge, with a fence that is open at the ramps, and where `isOpen` says so. */
function verges(
  out: Extras,
  s: Stream,
  verge: readonly number[],
  bridges: Crossing[],
  shore: number,
  isOpen: (spot: Point) => boolean,
) {
  const { ramps, town, banks } = s.water;
  const [back, step] = [verge[0] as number, s.step(0)];
  const edge = (side: number): number => banks[side > 0 ? 0 : 1];
  const gate = (at: number, side: number) =>
    ramps.some((r) => {
      const off = (at - r.top) * (r.foot > r.top ? 1 : -1);
      return r.side === side && off > -13 / step && off < 1.5 / step;
    });
  for (const side of [-1, 1]) {
    const line: Point[] = [];
    const flush = () => {
      if (line.length > 1) out.stroke([...line], false, 0.2, PATH.fence);
      line.length = 0;
    };
    for (let k = 0; k + 1 < verge.length; k++) {
      const [a, b] = [verge[k] as number, verge[k + 1] as number];
      out.path(
        [
          s.spot(a, side * s.half(a)),
          s.spot(b, side * s.half(b)),
          s.spot(b, side * edge(side)),
          s.spot(a, side * edge(side)),
        ],
        a < town[1] ? PATH.soil : PATH.quay,
      );
    }
    for (let at = back; at < shore; at += 5 / step) {
      const p = s.spot(at, side * (s.half(at) + 1.2));
      if (gate(at, side) || isOpen(p) || !clearOf(bridges, p, 11)) flush();
      else line.push(p);
    }
    flush();
  }
}

/** From the road to every ramp, over the verge. */
function waysIn(out: Extras, s: Stream, wide: number) {
  const { ramps, banks } = s.water;
  const step = s.step(0);
  const edge = (side: number): number => banks[side > 0 ? 0 : 1];
  for (const r of ramps) {
    const way = r.foot > r.top ? 1 : -1;
    const [a, b] = [r.top - (way * 11) / step, r.top];
    const h = s.half(r.top);
    out.path(
      [
        s.spot(a, r.side * (edge(r.side) + 0.6)),
        s.spot(b, r.side * (edge(r.side) + 0.6)),
        s.spot(b, r.side * (h - wide)),
        s.spot(a, r.side * (h - wide * 0.4)),
      ],
      PATH.lot,
    );
  }
}

/** How wide a ramp to the railway is, and how far its walls lean in at the foot. */
const [RAMP, LEAN] = [4.8, 0.5];

/**
 * The cutting of the railway: upright walls, loose stone on the floor, a fence along the edge, and ramps down. Past the
 * coast road its floor goes up, until the rails lie high enough to go over the sea. There it ends.
 */
function cutting(
  out: Extras,
  s: Stream,
  bridges: Crossing[],
  shore: number,
  widths: Widths,
  stations: readonly Station[],
) {
  const { climbs = s.count - 1 } = s.water;
  const back = endOf(s, widths);
  /** Metres past the spot where the floor begins to go up. */
  const past = (at: number): number => {
    let sum = 0;
    for (let i = Math.floor(climbs); i < at; i++) {
      sum += (Math.min(i + 1, at) - Math.max(i, climbs)) * s.step(Math.min(i, s.count - 2));
    }
    return sum;
  };
  const stops = [back];
  for (let i = Math.floor(back) + 1; i < climbs; i++) stops.push(i);
  let last = climbs;
  while (last < s.count - 1 && past(last) < CLIMB) {
    stops.push(last);
    last += 0.2;
  }
  stops.push(last);
  const deepAt = (at: number): number => -climbAt(past(at));
  const across = (at: number, off: number): Point => s.spot(at, off);
  // Along the coast it stands in the water, on a quay of its own.
  for (const side of [-1, 1]) {
    if (last <= shore) break;
    const [h0, h1] = [s.half(shore), s.half(last)];
    out.path(
      [
        across(shore - 0.3, side * h0),
        across(last, side * h1),
        across(last, side * (h1 + 3)),
        across(shore - 0.3, side * (h0 + 3)),
      ],
      PATH.quay,
    );
  }
  for (let k = 0; k + 1 < stops.length; k++) {
    const [a, b] = [stops[k] as number, stops[k + 1] as number];
    const [ha, hb] = [s.half(a), s.half(b)];
    const [za, zb] = [deepAt(a), deepAt(b)];
    sink(
      out,
      [
        [across(a, ha - LEAN), za],
        [across(b, hb - LEAN), zb],
        [across(b, LEAN - hb), zb],
        [across(a, LEAN - ha), za],
      ],
      PATH.trackbed,
    );
    for (const side of [-1, 1]) {
      sink(
        out,
        [
          [across(a, side * ha), 0],
          [across(b, side * hb), 0],
          [across(b, side * (hb - LEAN)), zb],
          [across(a, side * (ha - LEAN)), za],
        ],
        PATH.retaining,
      );
    }
  }
  // The wall at the inland end.
  const [h, foot] = [s.half(back), back + LEAN / s.step(0)];
  sink(
    out,
    [
      [across(back, h), 0],
      [across(back, -h), 0],
      [across(foot, -h), deepAt(foot)],
      [across(foot, h), deepAt(foot)],
    ],
    PATH.retaining,
  );
  slopes(out, s, RAMP);
  const land = Math.min(last, shore);
  verges(
    out,
    s,
    [...stops.filter((at) => at < land), land],
    bridges,
    land,
    // Where you walk onto the deck of a station.
    (p) => {
      const near = stations.find((o) => Math.abs(inStation(o, ...p)[0]) < 60);
      if (!near) return false;
      const [a, b] = inStation(near, ...p);
      const floor = near.floors.find((f) => f.kind === "hall");
      return Math.abs(b) < 60 && floor !== undefined && a > floor.a[0] - 4 && a < floor.a[1] + 4;
    },
  );
  // Along the wall at the end too, or somebody walks into it in the dark.
  out.stroke([across(back - 0.02, h + 1), across(back - 0.02, -h - 1)], false, 0.2, PATH.fence);
  waysIn(out, s, RAMP);
}
