/**
 * A town in the middle of a land. Every other one ends at the sea, and this one at a line where the land goes on: no sand, no rock, no drop
 * and no bay, a ring road all round just inside of it, and main roads that come out at its gates.
 *
 * Only `atField` makes one. What it gives has no entry in the list of settings, as with `RAISED`, so no panel, link, preset or save knows it.
 */
import type { Extras, Point } from "./extras";
import { atan2, TAU, turn } from "./num";
import type { Warp } from "./plan";
import type { Settings } from "./settings";
import type { TownGate } from "./towngate";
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
export const atField = (gates: readonly TownGate[]): Settings => ({
  ...ALONE,
  [GATES]: gates.map(({ kind, x, y, road }) => [kind, x, y, road].join()).join(";"),
});

/** The gates of a town, or null for one that lies at the sea. */
export function gatesIn(settings: Settings): TownGate[] | null {
  const text = settings[GATES];
  if (typeof text !== "string" || text === "") return null;
  return text.split(";").map((one): TownGate => {
    const [kind, ...numbers] = one.split(",");
    const [x, y, road] = numbers.map(Number);
    if (kind !== "road" || x === undefined || y === undefined || road === undefined) {
      throw new Error(`This is no gate: ${one}`);
    }
    return { kind, x, y, road };
  });
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Seen from a spot in the town: on which side a gate lies, and how far. */
export function towards({ x, y }: TownGate, cx: number, cy: number) {
  const [dx, dy] = [x - cx, y - cy];
  return { angle: atan2(dy, dx), far: Math.sqrt(dx * dx + dy * dy) };
}

/** Bends an outline so that it runs through every gate. `radius`: per ray, seen from the spot `cx, cy`. */
export function throughGates(
  radius: Float64Array,
  gates: readonly TownGate[],
  cx: number,
  cy: number,
) {
  const n = radius.length;
  const before = Float64Array.from(radius);
  const seen = gates.map((g) => towards(g, cx, cy));
  seen.forEach(({ angle, far }, k) => {
    // Each gate pulls half of the way to the next one, so no two pull at the same spot.
    const half = seen.filter((_, m) => m !== k).map((other) => turn(other.angle, angle) / 2);
    const reach = Math.min(0.7, ...half);
    const at = (angle / TAU - Math.floor(angle / TAU)) * n;
    const i = Math.floor(at);
    const [a, b] = [before[i % n] as number, before[(i + 1) % n] as number];
    const pull = far / (a + (b - a) * (at - i)) - 1;
    for (let r = 0; r < n; r++) {
      const off = turn((r / n) * TAU, angle) / reach;
      if (off < 1) radius[r] = (radius[r] as number) * (1 + pull * smooth(1 - off));
    }
  });
}

/** Metres round a gate in which the map goes back to straight. */
const CALM = 300;
/** How much room an airport leaves to a gate. Near both of them the map is not bent, but each in its own way. */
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

/** The last piece of road to every road gate: from the middle of the ring road, where the main road of the town ends, to the gate itself. */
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
    const half = (widths[gate.road] as number) / 2;
    const [dx, dy] = [from[0] - gate.x, from[1] - gate.y];
    // A bit further in than the edge, so there is no gap where that edge runs askew.
    const t = 1 + half / (Math.sqrt(dx * dx + dy * dy) || 1);
    const inner: Point = [gate.x + dx * t, gate.y + dy * t];
    out.stroke([inner, [gate.x, gate.y]], false, half, PATH.lot);
  }
}
