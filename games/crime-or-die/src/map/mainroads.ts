/** Step 3: the highways and boulevards of one island. They cut it into a few big shapes. */
import { cityRadiusAt, type Plan } from "./islands";
import { clamp, cos, Rng, sin, TAU, turn } from "./num";
import { type CutLine, cut, emptyPoly, oriented, type Poly, split } from "./poly";
import { numberOf, type Settings } from "./settings";
import { ROAD } from "./types";

interface Ring {
  road: number;
  at: (angle: number) => number;
}
export interface Ray {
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

/** The main roads of an island, before the map is bent. */
export interface RoadPlan {
  kind: string;
  /** The shapes between the main roads. They fill the whole city, up to the coast road. */
  shapes: Poly[];
  /** The whole city as one shape. */
  whole: Poly;
  /** How far the loop round downtown lies from the centre. 0 without one. */
  loop: number;
}

/** The five plans islands draw from. No two islands get the same one until all five are used. */
const DECK = ["loop-and-spokes", "shore-ring", "cross", "coastal-trunk", "riverside"];

export function planKind(settings: Settings, seed: number, index: number): string {
  const chosen = String(settings["main-road-plan"]);
  if (chosen !== "mixed") return chosen;
  const rng = new Rng(seed, 19);
  const deck = [...DECK];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [deck[i], deck[j]] = [deck[j] as string, deck[i] as string];
  }
  return deck[index % deck.length] as string;
}

export const round = (angle: number) => angle - TAU * Math.floor(angle / TAU);
const byAngle = (a: Ray, b: Ray) => a.angle - b.angle;

/** Distance from the centre to the coast road. */
export function edgeOf(plan: Plan): (angle: number) => number {
  // The blocks take a point every 30 m or so. On an islet a dent can lie between two of them.
  const near = plan.theme < 0 ? [0] : [-12, -6, 0, 6, 12].map((m) => m / plan.mean);
  return (angle) => Math.min(...near.map((a) => cityRadiusAt(plan, angle + a)));
}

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
  const halve = (shapes: Poly[], direction: number, shift: number, road: number) => {
    const nx = -sin(direction);
    const ny = cos(direction);
    const c = nx * plan.x + ny * plan.y + shift;
    return shapes.flatMap((p) => [...cut(p, nx, ny, c, road), ...cut(p, -nx, -ny, -c, road)]);
  };
  let shapes = halve([shape], angle, 0, ROAD.boulevard);
  const gap = Math.max(450, plan.mean * 0.62);
  const count = Math.floor((plan.mean * 0.8) / gap);
  const first = rng.range(-0.15, 0.15) * gap;
  for (let k = -count; k <= count; k++) {
    const lean = rng.range(-0.1, 0.1);
    shapes = halve(shapes, angle + TAU / 4 + lean, first + k * gap, ROAD.boulevard);
  }
  return shapes;
}

/** One highway a few hundred metres behind the leisure coast. Both ends run out to the coast road. */
function trunk(plan: Plan, edge: (a: number) => number, rng: Rng): CutLine {
  const line: CutLine = { x: [], y: [], left: [], right: [] };
  const span = rng.range(1.7, 2.2);
  const from = plan.leisure - span / 2;
  const inland = clamp(plan.mean * rng.range(0.16, 0.22), 200, 480);
  const steps = Math.round((span * plan.mean) / 60);
  /** It follows the big shape of the coast, not every bump. */
  const calm = (a: number) => {
    let sum = 0;
    for (let k = -6; k <= 6; k++) sum += edge(a + k * 0.05);
    return Math.min(sum / 13, edge(a) + inland * 0.4);
  };
  const reach = Math.max(3, Math.round(steps * 0.14));
  for (let s = -reach; s <= steps + reach; s++) {
    const angle = from + (span * s) / steps;
    const past = Math.max(-s, s - steps, 0) / reach;
    const r = calm(angle) - inland * (1 - past * past * 1.35);
    line.x.push(plan.x + cos(angle) * r);
    line.y.push(plan.y + sin(angle) * r);
    line.left.push(ROAD.highway);
    line.right.push(ROAD.highway);
  }
  return line;
}

export function planRoads(settings: Settings, plan: Plan, seed: number): RoadPlan {
  const rng = new Rng(seed, 20, plan.index);
  const edge = edgeOf(plan);
  const kind = plan.theme >= 0 ? "islet" : planKind(settings, seed, plan.index);
  const shore: Ring = { road: ROAD.avenue, at: edge };
  const whole = () => sectors(plan, [{ inner: null, outer: shore, rays: [] }]).map(oriented);
  const done = (shapes: Poly[], loop = 0): RoadPlan => ({
    kind,
    shapes: shapes.map(oriented),
    whole: whole()[0] as Poly,
    loop,
  });
  if (kind === "islet") {
    // The bridge roads run to the middle, with a few more so there is a corner to go round.
    const arms: Ray[] = plan.anchors.map((a) => ({ ...a }));
    const start = arms[0]?.angle ?? rng.range(0, TAU);
    for (let k = 1; k < 4 && arms.length < 3; k++) {
      const angle = round(start + (k * TAU) / 4);
      if (arms.every((a) => turn(a.angle, angle) > 0.6)) arms.push({ angle, road: ROAD.avenue });
    }
    return done(sectors(plan, [{ inner: null, outer: shore, rays: arms.sort(byAngle) }]));
  }
  if (kind === "none") return done(whole());
  if (kind === "main-street") return done(mainStreet(plan, whole()[0] as Poly, rng));

  const rays: Ray[] = plan.anchors.map((a) => ({ ...a })).sort(byAngle);
  // A loop goes round the whole downtown, never just round a square. Small islands get a smaller one.
  const downtown = Math.sqrt(numberOf(settings, "downtown-share") / 100) * plan.mean;
  const wanted = (plan.mean * numberOf(settings, "loop-size")) / 100;
  const r = Math.max(wanted, downtown * 1.2, 320);
  const loop: Ring = { road: ROAD.highway, at: (a) => Math.min(r, edge(a) * 0.62) };

  if (kind === "coastal-trunk" || kind === "riverside") {
    // Boulevards that cross downtown, and the bridge roads. The highway is the trunk, or it follows
    // the river, which comes later.
    const four = fourArms(plan.anchors, ROAD.boulevard, rng);
    const arms = together(four, rays);
    // With many bridges the centre would be one big star of asphalt. Then a loop catches them.
    const star = arms.length <= 6;
    const layers: Layer[] = star
      ? [{ inner: null, outer: shore, rays: arms }]
      : [
          { inner: null, outer: loop, rays: four },
          { inner: loop, outer: shore, rays: arms },
        ];
    const shapes = sectors(plan, layers).map(oriented);
    if (kind === "riverside") return done(shapes, star ? 0 : r);
    const line = trunk(plan, edge, rng);
    const cuts = shapes.flatMap((p) => split(p, line));
    return done(cuts, star ? 0 : r);
  }
  if (kind === "cross") {
    const arms = fourArms(plan.anchors, ROAD.highway, rng);
    const all = together(arms, rays);
    // More bridges than arms: a loop round downtown catches the roads that are left.
    if (all.length === arms.length) {
      return done(sectors(plan, [{ inner: null, outer: shore, rays: arms }]));
    }
    return done(
      sectors(plan, [
        { inner: null, outer: loop, rays: arms },
        { inner: loop, outer: shore, rays: all },
      ]),
      r,
    );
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
    return done(
      sectors(plan, [
        { inner: null, outer: ring, rays: arms },
        { inner: ring, outer: shore, rays: together(arms, rays) },
      ]),
    );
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
  return done(
    sectors(plan, [
      { inner: null, outer: loop, rays: [] },
      { inner: loop, outer: shore, rays },
    ]),
    r,
  );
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
