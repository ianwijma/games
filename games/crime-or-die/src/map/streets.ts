/** Step 3 to 5: main roads cut an island into big blocks, zones colour them, streets cut them up. */
import { cityRadiusAt, type Plan, type Warp } from "./islands";
import { atan2, clamp, cos, Rng, sin, TAU, turn } from "./num";
import {
  area,
  type Box,
  centroid,
  cut,
  emptyPoly,
  extent,
  inset,
  oriented,
  type Poly,
  PolyList,
  tightBox,
} from "./poly";
import { numberOf, PARKS, type Settings, SUBURBS, ZONE_LABELS, ZONES } from "./settings";
import { type Ground, type Label, ROAD, type Widths } from "./types";

interface Ring {
  road: number;
  at: (angle: number) => number;
}
interface Ray {
  angle: number;
  road: number;
}

const PLANS = ["loop-and-spokes", "shore-ring", "cross"];

/** The rings and the roads out of the centre for one island, from the chosen main road plan. */
function skeleton(settings: Settings, plan: Plan, rng: Rng, edge: (a: number) => number) {
  const chosen = settings["main-road-plan"];
  const kind = chosen === "mixed" ? PLANS[(plan.index + rng.int(3)) % 3] : chosen;
  const rays: Ray[] = plan.anchors.map((a) => ({ ...a }));
  const rings: Ring[] = [];
  let spokes = Math.round(numberOf(settings, "spokes"));
  const square = Math.max(40, plan.mean * 0.035);
  if (kind === "loop-and-spokes") {
    const r = (plan.mean * numberOf(settings, "loop-size")) / 100;
    rings.push({ road: ROAD.highway, at: (a) => Math.min(r, edge(a) * 0.85) });
  } else if (kind === "shore-ring") {
    // A highway follows the big shape of the coast, not every bump in it.
    const smooth = (a: number) => {
      let sum = 0;
      for (let k = -6; k <= 6; k++) sum += edge(a + k * 0.05);
      return Math.min((sum / 13) * 0.76, edge(a) * 0.86);
    };
    rings.push(
      { road: ROAD.boulevard, at: (a) => Math.min(square, edge(a) * 0.4) },
      { road: ROAD.highway, at: smooth },
    );
  } else if (kind === "cross") {
    spokes = 4;
    rings.push({ road: ROAD.boulevard, at: (a) => Math.min(square, edge(a) * 0.4) });
  } else {
    return { rays: [], rings };
  }
  if (rays.length === 0) rays.push({ angle: rng.range(0, TAU), road: ROAD.boulevard });
  // Every new road goes in the widest gap that is left.
  while (rays.length < spokes) {
    rays.sort((a, b) => a.angle - b.angle);
    let widest = 0;
    let from = 0;
    for (let i = 0; i < rays.length; i++) {
      const a = (rays[i] as Ray).angle;
      const b = i + 1 < rays.length ? (rays[i + 1] as Ray).angle : (rays[0] as Ray).angle + TAU;
      if (b - a > widest) {
        widest = b - a;
        from = a;
      }
    }
    const angle = from + widest * rng.range(0.42, 0.58);
    rays.push({ angle: angle - TAU * Math.floor(angle / TAU), road: ROAD.boulevard });
  }
  rays.sort((a, b) => a.angle - b.angle);
  return { rays, rings };
}

/** The big shapes between the rings and the roads out of the centre. */
function sectors(plan: Plan, rays: Ray[], rings: Ring[], edge: (a: number) => number): Poly[] {
  /** How many points a ring gets: one every 30 m or so. */
  const samples = (ring: Ring) => {
    const r = (ring.at(0) + ring.at(TAU / 4) + ring.at(TAU / 2) + ring.at((TAU * 3) / 4)) / 4;
    return Math.round(clamp((r * TAU) / 30, 20, 4000));
  };
  const at = (p: Poly, angle: number, r: number, tag: number) => {
    p.x.push(plan.x + cos(angle) * r);
    p.y.push(plan.y + sin(angle) * r);
    p.tag.push(tag);
  };
  const circle = (ring: Ring): Poly => {
    const p = emptyPoly();
    const count = samples(ring);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      at(p, a, ring.at(a), ring.road);
    }
    return p;
  };
  const shore: Ring = { road: ROAD.avenue, at: edge };
  if (rings.length === 0) return [circle(shore)];
  const out = [circle(rings[0] as Ring)];
  const all = [...rings, shore];
  for (let k = 0; k + 1 < all.length; k++) {
    const inner = all[k] as Ring;
    const outer = all[k + 1] as Ring;
    for (let i = 0; i < rays.length; i++) {
      const a = rays[i] as Ray;
      const b = rays[(i + 1) % rays.length] as Ray;
      const end = i + 1 < rays.length ? b.angle : b.angle + TAU;
      const stepsOf = (ring: Ring) =>
        Math.max(1, Math.round(((end - a.angle) / TAU) * samples(ring)));
      const p = emptyPoly();
      let steps = stepsOf(outer);
      for (let s = 0; s <= steps; s++) {
        const angle = a.angle + ((end - a.angle) * s) / steps;
        at(p, angle, outer.at(angle), s === steps ? b.road : outer.road);
      }
      steps = stepsOf(inner);
      for (let s = steps; s >= 0; s--) {
        const angle = a.angle + ((end - a.angle) * s) / steps;
        at(p, angle, inner.at(angle), s === 0 ? a.road : inner.road);
      }
      out.push(p);
    }
  }
  return out;
}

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
) {
  const info = cells.map((p) => {
    const [x, y] = centroid(p);
    const angle = atan2(y - plan.y, x - plan.x);
    const dx = x - plan.x;
    const dy = y - plan.y;
    return { x, y, angle, far: Math.sqrt(dx * dx + dy * dy) / edge(angle), size: area(p) };
  });
  type Info = (typeof info)[number];
  const total = info.reduce((sum, c) => sum + c.size, 0);
  const zones = new Uint8Array(cells.length).fill(SUBURBS);
  const free = new Set(info.keys());
  const near = (angle: number, far: number) => {
    const r = edge(angle) * far;
    const x = plan.x + cos(angle) * r;
    const y = plan.y + sin(angle) * r;
    return (c: Info) => Math.sqrt((c.x - x) * (c.x - x) + (c.y - y) * (c.y - y)) / plan.mean;
  };
  const give = (zone: number, percent: number, score: (c: Info) => number) => {
    if (percent <= 0) return;
    const want = (total * percent) / 100;
    const order = [...free]
      .map((i) => ({ i, s: score(info[i] as Info) * rng.range(0.94, 1.06) }))
      .sort((a, b) => a.s - b.s || a.i - b.i);
    let got = 0;
    for (const { i } of order) {
      const size = (info[i] as Info).size;
      if (got > 0 && got + size / 2 > want) break;
      zones[i] = zone;
      free.delete(i);
      got += size;
    }
  };
  const share = (i: number) => numberOf(settings, `${ZONES[i]}-share`);
  const port = near(plan.working, 0.95);
  const old = near(plan.working, 0.6);
  const hills = near(plan.hills, 0.95);
  const parkAngle = rng.range(0, TAU);
  const parkFar = Math.sqrt(share(0) / 100) + 0.12;
  give(0, share(0), (c) => c.far);
  give(1, share(1), old);
  give(5, share(5), port);
  give(6, share(6), (c) => turn(c.angle, plan.leisure) * 0.6 + (1 - c.far) * 1.8);
  give(7, share(7), hills);
  give(
    PARKS,
    share(PARKS) * 0.5,
    (c) => Math.abs(c.far - parkFar) + turn(c.angle, parkAngle) * 0.3,
  );
  give(PARKS, share(PARKS) * 0.5, () => rng.range(0.1, 1));
  give(2, share(2), (c) => c.far * 0.7 + turn(c.angle, plan.rich) * 0.45);
  give(3, share(3), (c) => c.far * 0.7 + turn(c.angle, plan.poor) * 0.45);
  return { zones, info };
}

/** Long edges get extra points first, so they follow the bends of the map. */
function bend(p: Poly, warp: Warp): Poly {
  const out = emptyPoly();
  const n = p.x.length;
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    const ax = p.x[i] as number;
    const ay = p.y[i] as number;
    const ex = (p.x[j] as number) - ax;
    const ey = (p.y[j] as number) - ay;
    const steps = clamp(Math.round(Math.sqrt(ex * ex + ey * ey) / 90), 1, 40);
    for (let s = 0; s < steps; s++) {
      const [x, y] = warp(ax + (ex * s) / steps, ay + (ey * s) / steps);
      out.x.push(x);
      out.y.push(y);
      out.tag.push(p.tag[i] as number);
    }
  }
  return out;
}

/** Cuts one big block into rows of blocks. Returns the blocks up to the middle of their roads. */
function streets(p: Poly, depth: number, length: number, order: number, widths: Widths, rng: Rng) {
  const street = widths[ROAD.street] as number;
  const box = tightBox(p);
  // The rows are shared out over what is left between the main roads around it.
  const edge = Math.min((widths[ROAD.avenue] as number) / 2, (box.v1 - box.v0) / 4);
  const e = extent(p, box.ux, box.uy);
  e.u0 += edge;
  e.u1 -= edge;
  e.v0 += edge;
  e.v1 -= edge;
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

export function layStreets(
  settings: Settings,
  plan: Plan,
  seeds: { roads: number; zones: number; streets: number },
  warp: Warp,
  widths: Widths,
): Ground {
  const beach = numberOf(settings, "beach-width");
  const edge = (angle: number) => cityRadiusAt(plan, angle, beach);
  const roads = new Rng(seeds.roads, 20, plan.index);
  const { rays, rings } = skeleton(settings, plan, roads, edge);
  const cells = bigBlocks(settings, plan, sectors(plan, rays, rings, edge), roads);
  const { zones, info } = zoneOf(settings, plan, cells, new Rng(seeds.zones, 21, plan.index), edge);

  const rng = new Rng(seeds.streets, 22, plan.index);
  const order = numberOf(settings, "street-order");
  const pocket = numberOf(settings, "pocket-parks");
  const list = new PolyList();
  cells.forEach((cell, i) => {
    const zone = zones[i] as number;
    const name = ZONES[zone];
    const depth = numberOf(settings, `${name}-block-depth`);
    const length = numberOf(settings, `${name}-block-length`);
    for (const block of streets(cell, depth, length, order, widths, rng)) {
      const kerb = inset(oriented(bend(block, warp)), (tag) => (widths[tag] as number) / 2);
      const size = kerb.x.length < 3 ? 0 : area(kerb);
      if (size < 250) continue;
      // Scraps too small to build on, and now and then a whole block, become a small park.
      const green = size < 1400 || rng.next() * 100 < pocket;
      list.push(kerb, green && zone !== 7 ? PARKS : zone);
    }
  });

  const [nx, ny] = warp(plan.x, plan.y - edge(TAU * 0.75) * 1.0);
  const labels: Label[] = [{ text: plan.name, x: nx, y: ny, big: true }];
  ZONES.forEach((name, zone) => {
    // The biggest big block near the middle of the zone carries the name.
    let sx = 0;
    let sy = 0;
    let sum = 0;
    info.forEach((c, i) => {
      if (zones[i] !== zone) return;
      sx += c.x * c.size;
      sy += c.y * c.size;
      sum += c.size;
    });
    if (sum === 0) return;
    let best = Infinity;
    let bx = 0;
    let by = 0;
    info.forEach((c, i) => {
      if (zones[i] !== zone) return;
      const dx = c.x - sx / sum;
      const dy = c.y - sy / sum;
      const d = dx * dx + dy * dy;
      if (d < best) {
        best = d;
        [bx, by] = warp(c.x, c.y);
      }
    });
    labels.push({ text: ZONE_LABELS[name], x: bx, y: by, big: false });
  });
  return { index: plan.index, blocks: list.pack(), labels };
}
