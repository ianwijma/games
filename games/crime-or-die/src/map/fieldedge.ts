/**
 * A town in the middle of a land. Every other one ends at the sea, and this one at a line where the land goes on: no sand, no rock, no drop
 * and no bay, a ring road all round just inside of it, and main roads that come out at its gates.
 *
 * Only `atField` makes one. What it gives has no entry in the list of settings, as with `RAISED`, so no panel, link, preset or save knows it.
 */
import { blur, RAYS, type Shoreline } from "./coast";
import type { Extras, Point } from "./extras";
import { atan2, cos, sin, TAU, turn } from "./num";
import { type Plan, rayAt, type Warp } from "./plan";
import type { Settings } from "./settings";
import { FIELD_EDGE, type TownGate } from "./towngate";
import { type Coast, PATH, type Widths } from "./types";

/** The setting that holds the gates, as text. A town with this one lies at a field, and one without it at the sea. */
const GATES = "town-gates";

/** One town and nothing else: no other island, and nothing that needs a sea. More open land than usual, because it lies all round. */
const ALONE: Settings = {
  ...{ "island-count": 1, "islet-count": 0, "boat-islands": "none", railway: false },
  ...{ "nature-island": false, "prison-island": false },
  ...{ "leisure-coast-share": 0, "countryside-share": 18 },
};

/** What a town needs in its settings to lie in the middle of a land, with these gates. They keep to `GATE_RULES`. */
export function atField(gates: readonly TownGate[]): Settings {
  if (gates.length === 0) throw new Error("A town in the middle of a land needs a gate");
  const text = gates.map((g) => {
    if (g.kind !== "road") throw new Error(`A town has nothing for a ${g.kind} yet`);
    return [g.kind, g.x, g.y, g.road].join();
  });
  return { ...ALONE, [GATES]: text.join(";") };
}

/** The gates of a town, or null for one that lies at the sea. */
export function gatesIn(settings: Settings): TownGate[] | null {
  const text = settings[GATES];
  if (typeof text !== "string" || text === "") return null;
  return text.split(";").map((one): TownGate => {
    // A highway or a boulevard: those are the main roads.
    const found = /^road,(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),([12])$/.exec(one);
    if (!found) throw new Error(`This is no gate: ${one}`);
    const [x, y, road] = found.slice(1).map(Number) as [number, number, number];
    return { kind: "road", x, y, road };
  });
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Seen from a spot in the town: on which side something lies, and how far. */
export interface Aim {
  angle: number;
  far: number;
}
export function towards({ x, y }: TownGate, cx: number, cy: number): Aim {
  const [dx, dy] = [x - cx, y - cy];
  return { angle: atan2(dy, dx), far: Math.sqrt(dx * dx + dy * dy) };
}

/** In radians: seen from downtown two gates lie at least so far apart. Closer together their main roads would melt into one. */
const CLEAR = (30 / 360) * TAU;
/**
 * Downtown mostly lies to one side, so many metres from the middle of a town. How many of those it can be here: from there every gate has
 * to lie well apart from the others. In the middle they always do, by `GATE_RULES`.
 */
export function asideFor(gates: readonly TownGate[], angle: number, metres: number): number {
  const isClear = (far: number) => {
    const seen = gates.map((g) => towards(g, cos(angle) * far, sin(angle) * far).angle);
    return seen.every((a, k) => seen.every((b, m) => m <= k || turn(a, b) >= CLEAR));
  };
  const steps = 20;
  for (let k = steps; k > 0; k--) if (isClear((metres * k) / steps)) return (metres * k) / steps;
  return 0;
}

/** Bends an outline so that it runs through all of these. `radius`: per ray, seen from the same spot. */
export function runThrough(radius: Float64Array, aims: readonly Aim[]) {
  const before = Float64Array.from(radius);
  aims.forEach(({ angle, far }, k) => {
    // Each one pulls half of the way to the next, so no two pull at the same spot.
    const half = aims.filter((_, m) => m !== k).map((other) => turn(other.angle, angle) / 2);
    const reach = Math.min(0.7, ...half);
    const pull = far / rayAt(before, angle) - 1;
    for (let r = 0; r < RAYS; r++) {
      const off = turn((r / RAYS) * TAU, angle) / reach;
      if (off < 1) radius[r] = (radius[r] as number) * (1 + pull * smooth(1 - off));
    }
  });
}

/**
 * The same outline, with room for a road at every gate: a round piece of ground that just touches it. Seen from a centre that lies to one
 * side a gate can be the tip of a needle, too thin for the ring road to come near.
 */
function withRoom(radius: Float64Array, gates: readonly Aim[]): Float64Array {
  const out = Float64Array.from(radius);
  for (const gate of gates) {
    const { angle, far } = gate;
    // It stays on its own side of the next gate, or that one would end up inside of the town.
    const others = gates.filter((g) => g !== gate).map((g) => turn(g.angle, angle) / 2);
    const s = sin(Math.min(TAU / 4, ...others));
    const round = Math.min(120, far * 0.3, (far * s) / (1 + s));
    const middle = far - round;
    for (let i = 0; i < RAYS; i++) {
      const off = turn((i / RAYS) * TAU, angle);
      const beside = middle * sin(off);
      if (off > TAU / 4 || beside >= round) continue;
      const end = middle * cos(off) + Math.sqrt(round * round - beside * beside);
      out[i] = Math.max(out[i] as number, end);
    }
  }
  fillBays(out);
  // Where that ground meets an edge that runs askew, the line between two rays passes a few metres outside of the gate.
  runThrough(out, gates);
  return out;
}

/** How steeply the edge may go out at most: so many metres for every metre round the town. At 3 the ring road stays 100 m away from some gates. */
const STEEP = 1.7;
/**
 * Beside that ground, and where a bay hides behind a point, the edge would jump hundreds of metres from one ray to the next. That is one
 * straight piece, while the map around it bends. So the town fills the bay up, until the edge runs askew and not straight out.
 */
function fillBays(radius: Float64Array) {
  const least = 1 - (STEEP * TAU) / RAYS;
  // Twice round, because what it begins with can lie in the middle of a bay.
  for (const way of [1, -1]) {
    for (let k = 1; k <= RAYS * 2; k++) {
      const i = (way * k + RAYS * 2) % RAYS;
      const before = radius[(i - way + RAYS) % RAYS] as number;
      radius[i] = Math.max(radius[i] as number, before * least);
    }
  }
}

/**
 * How far the ring road may go out on every ray: nowhere closer than so many metres to the edge. Not counted along the ray, because beside
 * a gate that sticks out the edge nearly follows it.
 */
function within(outline: Float64Array, metres: number): Float64Array {
  return outline.map((own, i) => {
    let most = own - metres;
    for (const way of [-1, 1]) {
      for (let k = 1; k < RAYS / 4; k++) {
        const r = outline[(i + way * k + RAYS) % RAYS] as number;
        const beside = r * sin((k / RAYS) * TAU);
        // All of the town is wider than that, so no ray further on comes close either.
        if (beside >= metres) break;
        const along = r * cos((k / RAYS) * TAU);
        most = Math.min(most, along - Math.sqrt(metres * metres - beside * beside));
      }
    }
    return most;
  });
}

/** Metres from the middle of the ring road to a gate, and to the rest of the edge at least. */
const [TO_GATE, TO_EDGE] = [46, 30] as const;
/** The edge of such a town: a strip of grass behind its ring road, and nothing else. `gates`: seen from its centre. */
export function layFieldEdge(radius: Float64Array, mean: number, gates: Aim[]): Shoreline {
  const outline = withRoom(radius, gates);
  const perRay = (mean * TAU) / RAYS;
  const rays = (metres: number) => Math.max(1, Math.round(metres / perRay));
  // The road follows the big shape of the edge, as along a coast.
  const road = blur(outline, rays(70), 3).map((r) => r - TO_GATE);
  // A gate can stick out, and a big shape does not. So the road is led to it, or it would pass hundreds of metres away.
  runThrough(
    road,
    gates.map(({ angle, far }) => ({ angle, far: far - TO_GATE })),
  );
  const most = within(outline, TO_EDGE);
  const inside = (all: Float64Array) => all.map((r, i) => Math.min(r, most[i] as number));
  const none = () => new Float32Array(RAYS);
  return {
    ...{ water: outline, road: inside(blur(inside(road), rays(12), 2)) },
    kind: new Uint8Array(RAYS).fill(FIELD_EDGE),
    ...{ sand: none(), rock: none(), drop: none(), stretches: [], quays: [], groynes: [] },
  };
}

/** The line where the land takes over, as points, on the map before it is bent. */
export function edgeLine({ x, y, coast }: Plan): { x: number[]; y: number[] } {
  const at = (pick: (angle: number) => number, from: number) =>
    Array.from(coast.water, (r, i) => from + pick((i / RAYS) * TAU) * r);
  return { x: at(cos, x), y: at(sin, y) };
}

/** Metres round a gate in which the map goes back to straight. */
const CALM = 300;
/** Metres from a gate to an airport at least, on the map before it is bent. Both hold the map still, each in its own way, so never both at one spot. */
export const AIRPORT_ROOM = CALM + 30;

/** The same bends, but every gate stays exactly where the land wants it. No spot moves further than it did, so `mostBent` still holds. */
export function heldAt(warp: Warp, gates: readonly TownGate[]): Warp {
  if (gates.length === 0) return warp;
  return (x, y) => {
    let [wx, wy] = warp(x, y);
    for (const g of gates) {
      const [dx, dy] = [x - g.x, y - g.y];
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d >= CALM) continue;
      const hold = smooth(1 - d / CALM);
      wx += (x - wx) * hold;
      wy += (y - wy) * hold;
    }
    return [wx, wy];
  };
}

/** The last piece of road to every road gate: from the outline of the city, on the ring road, to the gate itself. */
export function gateRoads({ city, x, y, gates = [] }: Coast): { from: Point; gate: TownGate }[] {
  const n = city.length / 2;
  return gates.map((gate) => {
    const { angle } = towards(gate, x, y);
    const at = (angle / TAU - Math.floor(angle / TAU)) * n;
    const [i, part] = [Math.floor(at), at - Math.floor(at)];
    const between = (k: 0 | 1): number => {
      const [a, b] = [i, i + 1].map((p) => city[(p % n) * 2 + k] as number) as [number, number];
      return a + (b - a) * part;
    };
    return { from: [between(0), between(1)], gate };
  });
}

/** Those pieces as asphalt. */
export function layGateRoads(out: Extras, coast: Coast, widths: Widths) {
  for (const { from, gate } of gateRoads(coast)) {
    if (gate.kind !== "road") continue;
    const half = (widths[gate.road] as number) / 2;
    const [dx, dy] = [from[0] - gate.x, from[1] - gate.y];
    // A bit further in than the edge, so there is no gap where that edge runs askew.
    const t = 1 + half / (Math.sqrt(dx * dx + dy * dy) || 1);
    const inner: Point = [gate.x + dx * t, gate.y + dy * t];
    out.stroke([inner, [gate.x, gate.y]], false, half, PATH.lot);
  }
}
