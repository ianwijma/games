/**
 * A part of a land as lists of numbers for the graphics card: the slow half of drawing one. It knows no card and no screen, so a worker can do
 * it. Who puts them on the card is `viewlands.ts`.
 */
import { HANGS, type LandPart, PLANT_STRIDE, SOILS, type Soil } from "../map/land";
import type { Middle } from "../map/middle";
import { sizeOf } from "../map/plants";
import { SPOT, SPOT_STRIDE, type SpotName } from "../map/types";
import { type Bounds, boundsIn, Packer } from "./gl";
import { Heaps, LEAF_BYTES, leavesOf, roughLeaf, trunkOf } from "./leaves";
import type { Prop } from "./palette";
import { SPOT_PROPS } from "./props";
import { SOLID_BYTES, Solids } from "./solids";
import { SURFACE } from "./surfaces";

const LOOK: Readonly<Record<Soil, number>> = {
  ...{ shallow: SURFACE.shallow, sand: SURFACE.sand },
  ...{ grass: SURFACE.meadow, rock: SURFACE.rock },
  ...{ jungle: SURFACE.litter, dense: SURFACE.litter, river: SURFACE.river, mud: SURFACE.mud },
  flooded: SURFACE.swamp,
};
/** The same from high above, where a forest is a roof of leaves. */
const ROOF: Readonly<Record<Soil, number>> = {
  ...LOOK,
  ...{ jungle: SURFACE.canopy, dense: SURFACE.thicket, flooded: SURFACE.mire },
};
const PROPS = (Object.keys(SPOT) as SpotName[]).map((name): Prop => SPOT_PROPS[name]);
const NO_ZONE = 255;
/** Bytes of one corner of the ground: see `GROUND_FIELDS`. */
const GROUND_BYTES = 12;
/** So many metres at most a heap of leaves reaches from its middle, with what the wind does. What leans goes off the screen, never onto it. */
const LEAF_REACH = 9;

export interface PartLists {
  readonly from: Middle;
  readonly ground: Uint8Array<ArrayBuffer>;
  readonly solids: Uint8Array<ArrayBuffer>;
  readonly leaves: Uint8Array<ArrayBuffer>;
  readonly shades: Uint8Array<ArrayBuffer>;
  /** Where in the world all of it is, to leave out what is not on the screen. Leaves throw no long shadow, so for those it is less. */
  readonly bounds: Bounds;
  readonly leafy: Bounds;
}

/** In the world, and so many metres more to every side. */
function roundIn({ x, y }: Middle, all: readonly Bounds[], more: number): Bounds {
  return {
    x0: x + Math.min(...all.map((b) => b.x0)) - more,
    y0: y + Math.min(...all.map((b) => b.y0)) - more,
    x1: x + Math.max(...all.map((b) => b.x1)) + more,
    y1: y + Math.max(...all.map((b) => b.y1)) + more,
  };
}

/** From this level on a tree is one heap of leaves, and nobody sees its trunk. */
const ROUGH = 2;
/** `high`: how high the ground is at a place in the world. `level`: that of the piece. */
export function listsOfPart(
  part: LandPart,
  high: (x: number, y: number) => number,
  level = 0,
): PartLists {
  const { from } = part;
  const look = part.roofed ? ROOF : LOOK;
  const isRough = level >= ROUGH;
  const flat = new Packer();
  for (let k = 0; k < part.clear.length; k++) {
    flat.f(part.ground[k * 2] as number, part.ground[k * 2 + 1] as number);
    const soil = SOILS[part.soil[Math.floor(k / 3)] as number] ?? "rock";
    flat.b(look[soil], NO_ZONE, part.clear[k] as number, 0);
  }
  const boxes = new Solids((x, y) => high(from.x + x, from.y + y));
  for (let s = 0; s < part.spotKind.length; s++) {
    const at = (k: number) => part.spots[s * SPOT_STRIDE + k] as number;
    const dice = Math.abs(at(0) * 0.137 + at(1) * 0.291) % 1;
    const prop = PROPS[part.spotKind[s] as number];
    prop?.solids?.(boxes.at(at(0), at(1), at(2), at(3), at(4)), dice);
  }
  const [grown, under] = [new Heaps(), new Packer()];
  for (let k = 0; k < part.plantKind.length; k++) {
    const at = (n: number) => part.plants[k * PLANT_STRIDE + n] as number;
    const [kind, x, y, dice] = [part.plantKind[k] as number, at(0), at(1), at(2)];
    if (isRough) {
      roughLeaf(kind, x, y, dice, grown);
      continue;
    }
    leavesOf(kind, x, y, dice, grown, under);
    // From a bit higher up most trunks are a line of one pixel.
    if (level === 0 || sizeOf(kind, dice).trunk > 1) trunkOf(boxes.at(x, y), kind, dice);
  }
  const [ground, solids, leaves, shades] = [
    flat.done(),
    boxes.out.done(),
    grown.done(),
    under.done(),
  ];
  const low = boundsIn(shades, LEAF_BYTES);
  const over = boundsIn(leaves, LEAF_BYTES);
  const stands = [boundsIn(ground, GROUND_BYTES), boundsIn(solids, SOLID_BYTES)];
  return {
    ...{ from, ground, solids, leaves, shades },
    bounds: roundIn(from, [...stands, over], HANGS),
    leafy: roundIn(from, [over, low], LEAF_REACH),
  };
}
