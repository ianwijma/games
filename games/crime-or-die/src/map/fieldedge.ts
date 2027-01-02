/**
 * TRY-OUT for task 12 of the world generation plan, never merged. A town that ends at a field, where every other one ends at the sea.
 *
 * There is no entry in the list of settings for it, as with `viaducts`, so no link, panel or save knows of it:
 * - `town-edge`: "field" switches it on.
 * - `town-ring`: "none" leaves out the road all round, and then the blocks run out into the field.
 * - `town-gates`: "x,y,road;x,y,road": where the main roads come in, in metres from the middle of the town. Not given: by dice.
 * - `town-river`: true lets the river and the storm channel run, to see what they do without a sea.
 */
import { atan2, clamp, cos, Rng, sin, TAU, turn } from "./num";
import type { Warp } from "./plan";
import type { Settings } from "./settings";
import { ROAD } from "./types";

/** A spot where a main road of the land comes into the town. */
export interface Gate {
  x: number;
  y: number;
  /** A road class. */
  road: number;
}

export const endsAtField = (settings: Settings): boolean => settings["town-edge"] === "field";
export const hasRing = (settings: Settings): boolean =>
  !endsAtField(settings) || settings["town-ring"] !== "none";
/** Metres between the edge of the town and the line where the land takes over. */
export const marginOf = (settings: Settings): number => (hasRing(settings) ? 46 : 24);

/** The gates of a town this many metres across. The plan of the land decides them, so here they know nothing of its outline. */
export function gatesOf(settings: Settings, seed: number, size: number): Gate[] {
  const given = settings["town-gates"];
  if (typeof given === "string") {
    return given.split(";").map((text) => {
      const [x = 0, y = 0, road = ROAD.boulevard] = text.split(",").map(Number);
      return { x, y, road };
    });
  }
  const rng = new Rng(seed, 90);
  const count = clamp(Math.round(size / 2500) + 2, 3, 6);
  const start = rng.range(0, TAU);
  return Array.from({ length: count }, (_, k): Gate => {
    const angle = start + ((k + rng.range(-0.14, 0.14)) / count) * TAU;
    const far = size * rng.range(0.41, 0.5);
    const [x, y] = [Math.round(cos(angle) * far), Math.round(sin(angle) * far)];
    return { x, y, road: k < 2 ? ROAD.highway : ROAD.boulevard };
  });
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Bends an outline so that it runs through every gate. `radius`: per ray, from the middle. */
export function throughGates(radius: Float64Array, gates: Gate[]) {
  const n = radius.length;
  const before = Float64Array.from(radius);
  const angles = gates.map((g) => atan2(g.y, g.x));
  gates.forEach((g, k) => {
    const angle = angles[k] as number;
    // Each gate pulls half of the way to the next one, so no two pull at the same spot.
    const half = angles.filter((_, m) => m !== k).map((other) => turn(other, angle) / 2);
    const reach = Math.min(0.7, ...half);
    const at = (angle / TAU - Math.floor(angle / TAU)) * n;
    const i = Math.floor(at);
    const [a, b] = [before[i % n] as number, before[(i + 1) % n] as number];
    const pull = Math.sqrt(g.x * g.x + g.y * g.y) / (a + (b - a) * (at - i)) - 1;
    for (let r = 0; r < n; r++) {
      const off = turn((r / n) * TAU, angle) / reach;
      if (off < 1) radius[r] = (radius[r] as number) * (1 + pull * smooth(1 - off));
    }
  });
}

/** Metres round a gate where the map goes back to straight. */
const CALM = 300;
/** The same map, but every gate stays exactly where the land wants it. */
export function heldAt(warp: Warp, gates: { x: number; y: number }[]): Warp {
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

/** How much room an airport leaves to a gate: near both of them the map is not bent, but each in its own way. */
export const AIRPORT_ROOM = CALM + 30;
