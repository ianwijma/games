/** Step 5: avenues cut an island into big blocks, zones colour them, streets cut them up. */
import { cutOut, middleOf, onMap } from "./airport";
import { pickStation } from "./busstation";
import { layDistricts } from "./districts";
import { endsAtField, hasRing } from "./fieldedge";
import type { Layout } from "./islands";
import { makeNetwork } from "./network";
import { atan2, clamp, cos, Rng, sin, TAU, turn } from "./num";
import { edgeOf, type Plan, type Warp } from "./plan";
import {
  area,
  type Box,
  centroid,
  cut,
  emptyPoly,
  extent,
  holds,
  inset,
  oriented,
  type Poly,
  PolyList,
  polyAt,
  tightBox,
} from "./poly";
import { halfWay, railsIn } from "./railway";
import { cutAlong, toWater } from "./rivers";
import { AIRPORT, numberOf, PARKS, type Settings, SUBURBS, ZONE_LABELS, ZONES } from "./settings";
import { THEMES } from "./themes";
import { BELT } from "./towns";
import { layTransit } from "./transit";
import { type District, type Ground, type Label, ROAD, type Water, type Widths } from "./types";
import { layViaducts } from "./viaducts";

const middle = (b: Box, t: number): [number, number] => {
  const u = b.u0 + (b.u1 - b.u0) * t;
  const v = (b.v0 + b.v1) / 2;
  return [u * b.ux - v * b.uy, u * b.uy + v * b.ux];
};

/** Cuts shapes in two, over and over, until each is about as big as a big block should be. */
function bigBlocks(settings: Settings, plan: Plan, shapes: Poly[], rng: Rng): Poly[] {
  const size = numberOf(settings, "big-block-size");
  const wobble = (numberOf(settings, "road-angle") / 360) * TAU;
  const out: Poly[] = [];
  const todo = shapes.map(oriented).reverse();
  while (todo.length > 0) {
    const p = todo.pop() as Poly;
    const a = area(p);
    if (a < 100) continue;
    const box = tightBox(p);
    const long = box.u1 - box.u0;
    const [cx, cy] = centroid(p);
    const dx = cx - plan.x;
    const dy = cy - plan.y;
    const far = Math.min(1, Math.sqrt(dx * dx + dy * dy) / plan.mean);
    const target = size * size * (0.7 + 0.5 * far);
    if (a < target * 1.6 && long < size * 2.4) {
      out.push(p);
      continue;
    }
    const road = a > target * 14 ? ROAD.boulevard : ROAD.avenue;
    let pieces: Poly[] = [];
    for (let attempt = 0; attempt < 2; attempt++) {
      const lean = attempt === 0 ? rng.range(-wobble, wobble) : 0;
      const [mx, my] = middle(box, attempt === 0 ? rng.range(0.4, 0.6) : 0.5);
      const c = cos(lean);
      const s = sin(lean);
      const nx = box.ux * c - box.uy * s;
      const ny = box.ux * s + box.uy * c;
      const d = nx * mx + ny * my;
      const one = cut(p, nx, ny, d, road);
      const two = cut(p, -nx, -ny, -d, road);
      pieces = [...one, ...two];
      if (pieces.length > 1 && pieces.every((q) => area(q) > target * 0.12)) break;
    }
    if (pieces.length < 2) out.push(p);
    else todo.push(...pieces);
  }
  return out;
}

/** Gives every big block a zone, so that each zone gets its share of the land. */
function zoneOf(
  settings: Settings,
  plan: Plan,
  cells: Poly[],
  rng: Rng,
  edge: (a: number) => number,
  /** The big block with the top of the hill, or -1. */
  peak: number,
) {
  const info = cells.map((p) => {
    const [x, y] = centroid(p);
    const angle = atan2(y - plan.y, x - plan.x);
    const dx = x - plan.x;
    const dy = y - plan.y;
    const metres = Math.sqrt(dx * dx + dy * dy);
    // `far` is a part of the way to the coast, `off` counts in sizes of the island.
    return { x, y, angle, far: metres / edge(angle), off: metres / plan.mean, size: area(p) };
  });
  const most = info.reduce((far, c) => Math.max(far, c.off), 0) || 1;
  type Info = (typeof info)[number];
  const total = info.reduce((sum, c) => sum + c.size, 0);
  const zones = new Uint8Array(cells.length).fill(plan.theme < 0 ? SUBURBS : plan.theme);
  if (plan.theme >= 0) return { zones, info };
  const free = new Set(info.keys());
  const near = (angle: number, far: number) => {
    const r = edge(angle) * far;
    const x = plan.x + cos(angle) * r;
    const y = plan.y + sin(angle) * r;
    return (c: Info) => Math.sqrt((c.x - x) * (c.x - x) + (c.y - y) * (c.y - y)) / plan.mean;
  };
  /** Gives a zone so many square metres out of a set of big blocks, the lowest score first. */
  const hand = (from: Set<number>, zone: number, want: number, score: (c: Info) => number) => {
    if (want <= 0) return 0;
    const order = [...from]
      .map((i) => ({ i, s: score(info[i] as Info) * rng.range(0.94, 1.06) }))
      .sort((a, b) => a.s - b.s || a.i - b.i);
    let got = 0;
    for (const { i } of order) {
      const size = (info[i] as Info).size;
      if (got > 0 && got + size / 2 > want) break;
      zones[i] = zone;
      from.delete(i);
      free.delete(i);
      got += size;
    }
    return got;
  };

  // --- The second city and the towns, each a small city of its own with open land round it ---
  let [townLand, belt] = [0, 0];
  // The top of a hill is never built on: there is a lookout. It counts as open land too.
  if (free.has(peak) && numberOf(settings, "countryside-share") > 0) {
    zones[peak] = 7;
    free.delete(peak);
    belt += (info[peak] as Info).size;
  }
  for (const t of plan.towns) {
    const off = (c: Info) => Math.sqrt((c.x - t.x) * (c.x - t.x) + (c.y - t.y) * (c.y - t.y));
    const own = new Set([...free].filter((i) => off(info[i] as Info) < t.r));
    const size = [...own].reduce((sum, i) => sum + (info[i] as Info).size, 0);
    const side = (c: Info, angle: number) => turn(atan2(c.y - t.y, c.x - t.x), angle);
    townLand += size;
    hand(own, t.city ? 0 : 1, size * (t.city ? 0.13 : 0.18), off);
    if (t.city) {
      hand(own, 2, size * 0.17, (c) => side(c, t.rich) * 0.5 + off(c) / t.r);
      hand(own, 3, size * 0.2, (c) => side(c, t.rich + TAU / 2) * 0.5 + off(c) / t.r);
      hand(own, 5, size * 0.12, (c) => side(c, t.rich + TAU * 0.4) * 0.7 - off(c) / t.r + 3);
    }
    hand(own, PARKS, size * 0.05, (c) => Math.abs(off(c) / t.r - 0.6) + 0.1);
    for (const i of own) {
      zones[i] = SUBURBS;
      free.delete(i);
    }
    for (const i of [...free]) {
      const c = info[i] as Info;
      // Not where it is closer to downtown: that is the city itself.
      if (off(c) > t.r * (1 + BELT) || c.off * plan.mean < off(c)) continue;
      zones[i] = 7;
      free.delete(i);
      belt += c.size;
    }
  }
  const rest = total - townLand - belt;
  const give = (zone: number, percent: number, score: (c: Info) => number) =>
    hand(free, zone, (rest * percent) / 100, score);
  const share = (i: number) => numberOf(settings, `${ZONES[i]}-share`);
  const port = near(plan.working, 0.95);
  const old = near(plan.working, 0.6);
  // The countryside begins on top of the hills, when there are any.
  const { hill } = plan;
  const hills = hill
    ? (c: Info) =>
        Math.sqrt((c.x - hill.x) * (c.x - hill.x) + (c.y - hill.y) * (c.y - hill.y)) / plan.mean
    : near(plan.hills, 0.95);
  const parkAngle = rng.range(0, TAU);
  const parkFar = Math.sqrt(share(0) / 100) + 0.12;
  give(0, share(0), (c) => c.off);
  give(1, share(1), old);
  give(5, share(5), port);
  give(6, share(6), (c) => turn(c.angle, plan.leisure) * 0.6 + (1 - c.far) * 1.8);
  // The land begins where the city stops: as far from the centre as can be, and rather in the hills.
  // What lies round the towns is a part of it.
  // Without a sea the town runs out into the land on all sides, so then it is the way to the edge that counts.
  const edgewise = endsAtField(settings);
  hand(free, 7, (total * share(7)) / 100 - belt, (c) =>
    edgewise ? 1 - c.far : hills(c) * 0.5 + (1 - c.off / most) * 1.4,
  );
  give(
    PARKS,
    share(PARKS) * 0.5,
    (c) => Math.abs(c.far - parkFar) + turn(c.angle, parkAngle) * 0.3,
  );
  give(PARKS, share(PARKS) * 0.5, () => rng.range(0.1, 1));
  give(2, share(2), (c) => c.off * 0.7 + turn(c.angle, plan.rich) * 0.45);
  give(3, share(3), (c) => c.off * 0.7 + turn(c.angle, plan.poor) * 0.45);
  return { zones, info };
}

/**
 * Long edges get extra points first, one every `step` metres, so they follow the bends of the map.
 */
function bend(p: Poly, warp: Warp, step = 90): Poly {
  const out = emptyPoly();
  const n = p.x.length;
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    const ax = p.x[i] as number;
    const ay = p.y[i] as number;
    const ex = (p.x[j] as number) - ax;
    const ey = (p.y[j] as number) - ay;
    const steps = clamp(Math.round(Math.sqrt(ex * ex + ey * ey) / step), 1, 40);
    for (let s = 0; s < steps; s++) {
      const [x, y] = warp(ax + (ex * s) / steps, ay + (ey * s) / steps);
      out.x.push(x);
      out.y.push(y);
      out.tag.push(p.tag[i] as number);
    }
  }
  return out;
}

/**
 * A block without its half of the roads round it. `reach` is that half per road class. A block with
 * deep dents can lose nearly everything that way, which leaves a plain of asphalt: then a street cuts
 * it in two first.
 */
function kerbsOf(p: Poly, reach: number[], tries = 4): Poly[] {
  const half = (tag: number) => reach[tag] as number;
  const kerb = inset(p, half);
  const size = kerb.x.length < 3 ? 0 : area(kerb);
  let wanted = area(p);
  p.x.forEach((x, i) => {
    const j = (i + 1) % p.x.length;
    const [ex, ey] = [(p.x[j] as number) - x, (p.y[j] as number) - (p.y[i] as number)];
    wanted -= Math.sqrt(ex * ex + ey * ey) * half(p.tag[i] as number);
  });
  if (tries > 0 && wanted > 1500 && size < wanted * 0.7) {
    const box = tightBox(p);
    const at = (box.u0 + box.u1) / 2;
    const pieces = [
      ...cut(p, box.ux, box.uy, at, ROAD.street),
      ...cut(p, -box.ux, -box.uy, -at, ROAD.street),
    ];
    return pieces.flatMap((piece) => kerbsOf(piece, reach, tries - 1));
  }
  if (size >= 250) return [kerb];
  return wanted > 1500 ? withoutTip(p, half) : [];
}

/**
 * The kerb of a block with a thin point on one of its corners. That point folds over when the roads round
 * it are taken off, and takes the whole block with it. So it goes: a few corners, the ones that leave most.
 */
function withoutTip(p: Poly, half: (tag: number) => number): Poly[] {
  const n = p.x.length;
  let [best, most]: [Poly | null, number] = [null, 250];
  for (let first = 0; first < n; first++) {
    for (let count = 1; count <= 3 && n - count >= 3; count++) {
      const keep = [...p.x.keys()].filter((i) => (i - first + n) % n >= count);
      const rest: Poly = {
        x: keep.map((i) => p.x[i] as number),
        y: keep.map((i) => p.y[i] as number),
        tag: keep.map((i) => p.tag[i] as number),
      };
      const kerb = inset(rest, half);
      if (kerb.x.length < 3 || area(kerb) <= most) continue;
      // Never outside the block itself: there is a road.
      if (!kerb.x.every((x, i) => holds(p, x, kerb.y[i] as number))) continue;
      [best, most] = [kerb, area(kerb)];
    }
  }
  return best ? [best] : [];
}

/** Cuts one big block into rows of blocks. Returns the blocks up to the middle of their roads. */
function streets(p: Poly, depth: number, length: number, order: number, reach: number[], rng: Rng) {
  const street = (reach[ROAD.street] as number) * 2;
  const box = tightBox(p);
  // The rows are shared out over what is left between the main roads and the water around it.
  const land = inset(p, (tag) => reach[tag] as number);
  const e = extent(land.x.length < 3 ? p : land, box.ux, box.uy);
  const lines = (lo: number, hi: number, size: number, jitter: number) => {
    const count = Math.max(1, Math.round((hi - lo + street) / (size + street)));
    const pitch = (hi - lo + street) / count;
    const at: number[] = [];
    for (let k = 1; k < count; k++) {
      at.push(lo - street / 2 + pitch * (k + (jitter > 0 ? rng.range(-jitter, jitter) : 0)));
    }
    return at;
  };
  const slice = (shapes: Poly[], nx: number, ny: number, at: number[]): Poly[][] => {
    const rows: Poly[][] = [];
    let rest = shapes;
    for (const c of at) {
      rows.push(rest.flatMap((q) => cut(q, -nx, -ny, -c, ROAD.street)));
      rest = rest.flatMap((q) => cut(q, nx, ny, c, ROAD.street));
    }
    rows.push(rest);
    return rows;
  };
  const rows = slice([p], -box.uy, box.ux, lines(e.v0, e.v1, depth, 0));
  const shared = lines(e.u0, e.u1, length, 0);
  return rows.flatMap((row) => {
    const own = rng.next() * 100 >= order;
    return slice(row, box.ux, box.uy, own ? lines(e.u0, e.u1, length, 0.28) : shared).flat();
  });
}

const [DOWNTOWN, OLD, RICH, POOR, HOMES, WORKS, LEISURE, LAND] = [0, 1, 2, 3, 4, 5, 6, 7];
/**
 * Which zones a block along the border can go over to, per zone. Blocks of the works and the land are
 * too big for houses, so those only grow outwards.
 */
const OVER: Record<number, (number | undefined)[]> = {
  [DOWNTOWN as number]: [OLD, RICH, POOR, HOMES, LEISURE],
  [OLD as number]: [DOWNTOWN, RICH, POOR, HOMES, WORKS, LEISURE],
  [RICH as number]: [DOWNTOWN, OLD, HOMES, LEISURE, LAND],
  [POOR as number]: [DOWNTOWN, OLD, HOMES, WORKS, LEISURE, LAND],
  [HOMES as number]: [OLD, RICH, POOR, WORKS, LEISURE, LAND],
  [LEISURE as number]: [DOWNTOWN, OLD, RICH, HOMES],
};

/** Tells which big block lies at a spot, or -1. */
function finder(cells: Poly[]): (x: number, y: number) => number {
  const boxes = cells.map((p) => [
    Math.min(...p.x),
    Math.max(...p.x),
    Math.min(...p.y),
    Math.max(...p.y),
  ]) as [number, number, number, number][];
  return (x, y) =>
    boxes.findIndex(
      ([x0, x1, y0, y1], i) =>
        x >= x0 && x <= x1 && y >= y0 && y <= y1 && holds(cells[i] as Poly, x, y),
    );
}

/** The other zone a block looks at over a main road, if it can become a part of that one. */
function neighbour(
  block: Poly,
  zone: number,
  zones: Uint8Array,
  at: (x: number, y: number) => number,
): number {
  const n = block.x.length;
  let best = -1;
  let long = 40;
  for (let i = 0; i < n; i++) {
    if (block.tag[i] === ROAD.street) continue;
    const j = (i + 1) % n;
    const [ax, ay] = [block.x[i] as number, block.y[i] as number];
    const [ex, ey] = [(block.x[j] as number) - ax, (block.y[j] as number) - ay];
    const len = Math.sqrt(ex * ex + ey * ey);
    if (len <= long) continue;
    // Outside lies to the other side of the edge than the block.
    const cell = at(ax + ex / 2 + (ey / len) * 30, ay + ey / 2 - (ex / len) * 30);
    const other = cell < 0 ? zone : (zones[cell] as number);
    if (other === zone || !OVER[zone]?.includes(other)) continue;
    [best, long] = [other, len];
  }
  return best;
}

export function layStreets(
  settings: Settings,
  plan: Plan,
  seeds: { roads: number; zones: number; districts: number; streets: number; transit: number },
  {
    plans,
    warp,
    bridges,
    terrain,
    rails,
  }: Pick<Layout, "plans" | "warp" | "bridges" | "terrain" | "rails">,
  widths: Widths,
): Ground {
  const edge = edgeOf(plan);
  const { shapes: dry, crossings } = cutAlong(settings, plan.roads.shapes, plan.routes, warp);
  const site = plan.airport;
  const { shapes, field } = site
    ? cutOut(site, dry, plan.roads.whole)
    : { shapes: dry, field: null };
  const reach = widths.map((w) => w / 2);
  const cells = bigBlocks(settings, plan, shapes, new Rng(seeds.roads, 23, plan.index));
  const [px, py] = plan.hill?.peak ?? [0, 0];
  const peak = plan.hill ? cells.findIndex((p) => holds(bend(p, warp), px, py)) : -1;
  const zoneDice = new Rng(seeds.zones, 21, plan.index);
  const { zones } = zoneOf(settings, plan, cells, zoneDice, edge, peak);

  const rng = new Rng(seeds.streets, 22, plan.index);
  const order = numberOf(settings, "street-order");
  const pocket = numberOf(settings, "pocket-parks");
  const mixing = numberOf(settings, "zone-mixing");
  const mixDice = new Rng(seeds.zones, 24, plan.index);
  const cellAt = finder(cells);
  const { quarters, of } = layDistricts(settings, plan, cells, zones, cellAt, seeds.districts);
  const districts = quarters.map((q): District => {
    const [x, y] = warp(q.x, q.y);
    return { name: q.name, zone: q.zone, theme: q.theme, landmark: -1, x, y };
  });
  const list = new PolyList();
  /** The blocks up to the middle of their roads. */
  const whole: Poly[] = [];
  const blockDistrict: number[] = [];
  // The airport is one block, whatever its shape.
  if (field) {
    list.push(
      inset(oriented(bend(field, warp)), (tag) => reach[tag] as number),
      AIRPORT,
    );
    blockDistrict.push(-1);
  }
  cells.forEach((cell, i) => {
    const quarter = quarters[of[i] as number];
    const district = districts[of[i] as number];
    const theme = THEMES[quarter?.theme ?? -1];
    /** Its landmark comes on one of these blocks. */
    const heart = theme !== undefined && quarter?.heart === i;
    const zone = zones[i] as number;
    const name = ZONES[zone];
    const depth = numberOf(settings, `${name}-block-depth`);
    const length = numberOf(settings, `${name}-block-length`);
    // In the hills the roads wind, and the ground between two points rises.
    const { hill } = plan;
    const [hx, hy] = centroid(cell);
    const steep =
      hill &&
      Math.abs(hx - hill.x) < hill.along + hill.deep &&
      Math.abs(hy - hill.y) < hill.along + hill.deep;
    // A racecourse, a mall or a quarry takes the whole big block.
    const parts = heart && theme.big ? [cell] : streets(cell, depth, length, order, reach, rng);
    whole.push(...parts);
    const kerbs: { kerb: Poly; kind: number }[] = [];
    for (const block of parts) {
      // Along its border a zone runs into the next one, a block here and a block there.
      const other =
        plan.theme < 0 && mixDice.next() * 100 < mixing
          ? neighbour(oriented(block), zone, zones, cellAt)
          : -1;
      const own = other < 0 ? zone : other;
      for (const kerb of kerbsOf(oriented(bend(block, warp, steep ? 42 : 90)), reach)) {
        // Scraps too small to build on, and now and then a whole block, become a small park.
        const green = area(kerb) < 1400 || rng.next() * 100 < pocket;
        kerbs.push({ kerb, kind: green && own !== LAND ? PARKS : own });
      }
    }
    const chosen = heart ? plotOf(kerbs.map((k) => k.kerb)) : -1;
    kerbs.forEach(({ kerb, kind }, k) => {
      if (k === chosen && district) district.landmark = blockDistrict.length;
      list.push(kerb, k === chosen ? zone : kind);
      blockDistrict.push(of[i] as number);
    });
  });

  const [nx, ny] = warp(plan.x, plan.y - edge(TAU * 0.75) * 1.0);
  const labels: Label[] = [{ text: plan.name, x: nx, y: ny, big: true }];
  for (const { name, zone, theme, x, y } of districts) {
    const about = THEMES[theme]?.name ?? ZONE_LABELS[ZONES[zone] as (typeof ZONES)[number]];
    labels.push({ text: name, sub: about, x, y, big: false });
  }
  for (const t of plan.towns) {
    const [x, y] = warp(t.x, t.y - t.r * 0.8);
    labels.push({ text: t.name, x, y, big: true });
  }
  if (site) {
    const [x, y] = middleOf(site);
    labels.push({ text: ZONE_LABELS.airport, x, y, big: false });
  }
  const waters = plan.routes.map((r, i) =>
    toWater(
      settings,
      plan,
      r,
      warp,
      crossings.filter((c) => c.water === i),
    ),
  );
  const cutting = plan.routes.findIndex((r) => r.kind === "railway");
  const railway = rails && [rails.from, rails.to].includes(plan.index) && cutting >= 0;
  const main = railway && rails.from === plan.index;
  const railIn = railway
    ? railsIn(
        waters[cutting] as Water,
        crossings.filter((c) => c.water === cutting),
        halfWay(rails.sea, main === true),
        widths,
        { main: main === true, to: plans[main ? rails.to : rails.from]?.name ?? "" },
      )
    : null;
  const blocks = list.pack();
  const lean = !hasRing(settings);
  const roads = makeNetwork(cells, crossings, warp, false, lean);
  const middle = warp(plan.x, plan.y);
  const buses = plan.theme < 0 && numberOf(settings, "bus-lines") > 0;
  const landmarks = new Set(districts.map((d) => d.landmark));
  const station = buses ? pickStation(blocks, middle, landmarks) : -1;
  const transit = layTransit({
    settings,
    plan,
    net: roads,
    districts,
    blocks,
    bridges,
    widths,
    terrain,
    middle,
    airport: site ? onMap(site, 0, site.deep) : null,
    station: station < 0 ? null : centroid(polyAt(blocks, station)),
    plans,
    blockDistrict,
    rails: railIn,
    seed: seeds.transit,
  });
  const small = makeNetwork(whole, crossings, warp, true, lean);
  // Off for now: there is no setting for it, so only the tests ask for them. See `RAISED`.
  const viaducts =
    plan.theme < 0 && settings.viaducts === true
      ? layViaducts({
          roads,
          streets: small,
          transit,
          crossings,
          widths,
          gap: numberOf(settings, "interchange-gap"),
        })
      : [];
  return {
    index: plan.index,
    blocks,
    waters,
    crossings,
    districts,
    blockDistrict: Int16Array.from(blockDistrict),
    roads,
    streets: small,
    transit,
    viaducts,
    station,
    labels,
  };
}

/** The best block for a landmark: not too small, not too thin, and on a main road. */
function plotOf(kerbs: Poly[], least = 5000): number {
  let best = -1;
  let most = 0;
  kerbs.forEach((p, k) => {
    const size = area(p);
    if (size < least) return;
    const box = tightBox(p);
    const thin = (box.v1 - box.v0) / (box.u1 - box.u0);
    const full = size / ((box.v1 - box.v0) * (box.u1 - box.u0));
    const seen = p.tag.some((tag) => tag === ROAD.avenue || tag === ROAD.boulevard) ? 1.3 : 1;
    const score = Math.min(1, size / 12_000) * Math.min(1, thin * 2) * full * full * seen;
    if (score > most) [best, most] = [k, score];
  });
  return best < 0 && least > 2600 ? plotOf(kerbs, 2600) : best;
}
