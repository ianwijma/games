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

/** From one ring to the next, cut up by the roads that run out from the centre. */
interface Layer {
  /** Null: the pieces meet in the centre itself, on a normal crossing. */
  inner: Ring | null;
  outer: Ring;
  /** Sorted by angle. None: one round piece. */
  rays: Ray[];
}

const PLANS = ["loop-and-spokes", "shore-ring", "cross", "main-street", "none"];

const round = (angle: number) => angle - TAU * Math.floor(angle / TAU);
const byAngle = (a: Ray, b: Ray) => a.angle - b.angle;

/** Four roads that cross in the centre. They go straight on into a bridge where there is one. */
function fourArms(anchors: Ray[], road: number, rng: Rng): Ray[] {
  const start = anchors[0]?.angle ?? rng.range(0, TAU);
  const arms: Ray[] = [];
  for (let k = 0; k < 4; k++) {
    const angle = round(start + (k * TAU) / 4 + (k === 0 ? 0 : rng.range(-0.12, 0.12)));
    const near = anchors.find(
      (a) => turn(a.angle, angle) < 0.32 && !arms.some((b) => b.angle === a.angle),
    );
    arms.push({ angle: near?.angle ?? angle, road });
  }
  return arms.sort(byAngle);
}

/** Both lists as one. A bridge road keeps its class where an arm runs into it. */
function together(arms: Ray[], anchors: Ray[]): Ray[] {
  const extra = anchors.filter((a) => !arms.some((b) => turn(a.angle, b.angle) < 0.01));
  return [...arms, ...extra].sort(byAngle);
}

/** Straight cuts through the whole island: one long main street and a few roads across it. */
function mainStreet(plan: Plan, shape: Poly, rng: Rng): Poly[] {
  const angle = plan.anchors[0]?.angle ?? rng.range(0, TAU);
  const split = (shapes: Poly[], direction: number, shift: number, road: number) => {
    const nx = -sin(direction);
    const ny = cos(direction);
    const c = nx * plan.x + ny * plan.y + shift;
    return shapes.flatMap((p) => [...cut(p, nx, ny, c, road), ...cut(p, -nx, -ny, -c, road)]);
  };
  let shapes = split([shape], angle, 0, ROAD.boulevard);
  const gap = Math.max(450, plan.mean * 0.62);
  const count = Math.floor((plan.mean * 0.8) / gap);
  const first = rng.range(-0.15, 0.15) * gap;
  for (let k = -count; k <= count; k++) {
    const lean = rng.range(-0.1, 0.1);
    shapes = split(shapes, angle + TAU / 4 + lean, first + k * gap, ROAD.boulevard);
  }
  return shapes;
}

/** The big shapes one island starts from, by its main road plan. */
function mainRoads(settings: Settings, plan: Plan, rng: Rng, edge: (a: number) => number): Poly[] {
  const chosen = settings["main-road-plan"];
  const kind = chosen === "mixed" ? PLANS[(plan.index + rng.int(5)) % 5] : chosen;
  const shore: Ring = { road: ROAD.avenue, at: edge };
  const whole = () => sectors(plan, [{ inner: null, outer: shore, rays: [] }]);
  if (plan.theme >= 0) {
    // An islet: the bridge roads run to the middle, with a few more so it has a corner to go round.
    const arms: Ray[] = plan.anchors.map((a) => ({ ...a }));
    const start = arms[0]?.angle ?? rng.range(0, TAU);
    for (let k = 1; k < 4 && arms.length < 3; k++) {
      const angle = round(start + (k * TAU) / 4);
      if (arms.every((a) => turn(a.angle, angle) > 0.6)) arms.push({ angle, road: ROAD.avenue });
    }
    return sectors(plan, [{ inner: null, outer: shore, rays: arms.sort(byAngle) }]);
  }
  if (kind === "none") return whole();
  if (kind === "main-street") return mainStreet(plan, oriented(whole()[0] as Poly), rng);

  const rays: Ray[] = plan.anchors.map((a) => ({ ...a })).sort(byAngle);
  // A loop goes round the whole downtown, never just round a square. Small islands get a smaller one.
  const downtown = Math.sqrt(numberOf(settings, "downtown-share") / 100) * plan.mean;
  const wanted = (plan.mean * numberOf(settings, "loop-size")) / 100;
  const r = Math.max(wanted, downtown * 1.2, 320);
  const loop: Ring = { road: ROAD.highway, at: (a) => Math.min(r, edge(a) * 0.62) };

  if (kind === "cross") {
    const arms = fourArms(plan.anchors, ROAD.highway, rng);
    const all = together(arms, rays);
    // More bridges than arms: a loop round downtown catches the roads that are left.
    if (all.length === arms.length)
      return sectors(plan, [{ inner: null, outer: shore, rays: arms }]);
    return sectors(plan, [
      { inner: null, outer: loop, rays: arms },
      { inner: loop, outer: shore, rays: all },
    ]);
  }
  if (kind === "shore-ring") {
    // A highway follows the big shape of the coast, not every bump in it.
    const smooth = (a: number) => {
      let sum = 0;
      for (let k = -6; k <= 6; k++) sum += edge(a + k * 0.05);
      return Math.min((sum / 13) * 0.76, edge(a) * 0.86);
    };
    const ring: Ring = { road: ROAD.highway, at: smooth };
    const arms = fourArms(plan.anchors, ROAD.boulevard, rng);
    return sectors(plan, [
      { inner: null, outer: ring, rays: arms },
      { inner: ring, outer: shore, rays: together(arms, rays) },
    ]);
  }
  const spokes = Math.round(numberOf(settings, "spokes"));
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
    rays.push({ angle: round(from + widest * rng.range(0.42, 0.58)), road: ROAD.boulevard });
  }
  rays.sort(byAngle);
  return sectors(plan, [
    { inner: null, outer: loop, rays: [] },
    { inner: loop, outer: shore, rays },
  ]);
}

/** The shapes between the rings and the roads out of the centre. */
function sectors(plan: Plan, layers: Layer[]): Poly[] {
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
  const out: Poly[] = [];
  for (const { inner, outer, rays } of layers) {
    if (rays.length === 0) out.push(circle(outer));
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
      if (inner) {
        steps = stepsOf(inner);
        for (let s = steps; s >= 0; s--) {
          const angle = a.angle + ((end - a.angle) * s) / steps;
          at(p, angle, inner.at(angle), s === 0 ? a.road : inner.road);
        }
      } else at(p, 0, 0, a.road);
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
  const zones = new Uint8Array(cells.length).fill(plan.theme < 0 ? SUBURBS : plan.theme);
  if (plan.theme >= 0) return { zones, info };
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

/**
 * A block without its half of the roads round it. A block with deep dents can lose nearly
 * everything that way, which leaves a plain of asphalt: then a street cuts it in two first.
 */
function kerbsOf(p: Poly, widths: Widths, tries = 4): Poly[] {
  const half = (tag: number) => (widths[tag] as number) / 2;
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
    return pieces.flatMap((piece) => kerbsOf(piece, widths, tries - 1));
  }
  return size < 250 ? [] : [kerb];
}

/** Cuts one big block into rows of blocks. Returns the blocks up to the middle of their roads. */
export function streets(
  p: Poly,
  depth: number,
  length: number,
  order: number,
  widths: Widths,
  rng: Rng,
): Poly[] {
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
  // The blocks take a point every 30 m or so. On an islet a dent can lie between two of them.
  const near = plan.theme < 0 ? [0] : [-12, -6, 0, 6, 12].map((m) => m / plan.mean);
  const edge = (angle: number) => Math.min(...near.map((a) => cityRadiusAt(plan, angle + a)));
  const roads = new Rng(seeds.roads, 20, plan.index);
  const cells = bigBlocks(settings, plan, mainRoads(settings, plan, roads, edge), roads);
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
      for (const kerb of kerbsOf(oriented(bend(block, warp)), widths)) {
        // Scraps too small to build on, and now and then a whole block, become a small park.
        const green = area(kerb) < 1400 || rng.next() * 100 < pocket;
        list.push(kerb, green && zone !== 7 ? PARKS : zone);
      }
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
