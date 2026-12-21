/**
 * The splitter and the combiner (spec 1C "Splitter and combiner: building, art"): 1 x 1 belt pieces
 * in the factory's iron, flat like a belt so items ride over them. Each has a bold orange arrow on
 * top, readable at phone zoom 1: the splitter's points to its input (back), the combiner's to its
 * output (front). Small dark notches in the edge mark the other ports: the splitter's two outputs,
 * the combiner's two inputs. The sides come from `KINDS`, so a tier 2 piece is a new row, not new art.
 *
 * Every drawing sits in tile space with the tile's north corner at the origin, like the belt.
 */
import { KINDS, type Side, sideRot } from "../kinds";
import type { BuildingKind } from "../types";
import { box, type Ctx, circle, darken, LC, lighten, P, type Pt, poly } from "./draw";

const DIR: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** Height of the plate's top above the ground: level with a belt's surface, so items ride across. */
export const NODE_TOP = 6;

/** The plate colour of each piece: cool steel for the splitter, warm brass for the combiner. */
export const NODE_COLOUR: Partial<Record<BuildingKind, string>> = {
  splitter: "#5f6a78",
  combiner: "#80693f",
};

/** The arrow's orange, the mine's chevron yellow-orange made bolder. */
const ARROW = "#ff9a2e";

/**
 * A bold arrow lying on the plate, centred on (cx, cy), pointing along `d`: a fat shaft and a wide
 * head with a dark outline and a light inner edge, so it reads on the plate at zoom 1.
 */
export function drawFlatArrow(
  c: Ctx,
  cx: number,
  cy: number,
  d: readonly [number, number],
  z: number,
  size = 1,
): void {
  const n: readonly [number, number] = [-d[1], d[0]];
  const at = (t: number, s: number): Pt =>
    P(cx + (d[0] * t + n[0] * s) * size, cy + (d[1] * t + n[1] * s) * size, z);
  const shape = [
    at(-0.34, 0.13),
    at(-0.02, 0.13),
    at(-0.02, 0.32),
    at(0.4, 0),
    at(-0.02, -0.32),
    at(-0.02, -0.13),
    at(-0.34, -0.13),
  ];
  poly(c, shape, { fill: ARROW, stroke: LC, width: 2.6, join: "round" });
  poly(c, [at(-0.3, 0.05), at(0.02, 0.05), at(0.02, 0.17), at(0.28, 0)], {
    fill: lighten(ARROW, 0.35),
    alpha: 0.7,
  });
}

/** A port notch: a dark slot cut into the plate's edge on `side`, with a bright lip. */
function drawNotch(c: Ctx, rot: number, side: Side): void {
  const d = DIR[sideRot(rot as 0 | 1 | 2 | 3, side)] as readonly [number, number];
  const n: readonly [number, number] = [-d[1], d[0]];
  const edge = 0.5 - 0.08; // the plate's edge from the tile's centre
  const at = (t: number, s: number): Pt =>
    P(0.5 + d[0] * t + n[0] * s, 0.5 + d[1] * t + n[1] * s, NODE_TOP);
  poly(c, [at(edge, 0.17), at(edge - 0.17, 0.12), at(edge - 0.17, -0.12), at(edge, -0.17)], {
    fill: "#0a0908",
    stroke: "#d8d2c6",
    width: 1.4,
    join: "round",
  });
}

/** A splitter (`kind` "splitter") or a combiner ("combiner") facing `rot`, one tile. */
export function drawNode(c: Ctx, kind: "splitter" | "combiner", rot: number): void {
  const info = KINDS[kind];
  const colour = NODE_COLOUR[kind] as string;
  // The arrow points to the splitter's input and to the combiner's output.
  const arrowSide: Side = kind === "splitter" ? (info.ins[0] as Side) : (info.outs[0] as Side);
  const ports: readonly Side[] = kind === "splitter" ? info.outs : info.ins;
  const r = ((rot % 4) + 4) % 4;
  // the dark bed, slightly bigger than the plate
  poly(c, [P(0.03, 0.03), P(0.97, 0.03), P(0.97, 0.97), P(0.03, 0.97)], {
    fill: "#1a1816",
    stroke: LC,
    width: 2.4,
    join: "round",
  });
  box(c, 0.08, 0.08, 0.84, 0.84, NODE_TOP, colour);
  // a darker recess for the arrow, and a rivet in each corner
  poly(
    c,
    [P(0.2, 0.2, NODE_TOP), P(0.8, 0.2, NODE_TOP), P(0.8, 0.8, NODE_TOP), P(0.2, 0.8, NODE_TOP)],
    {
      fill: darken(colour, 0.38),
      stroke: darken(colour, 0.6),
      width: 1,
      join: "round",
    },
  );
  for (const [x, y] of [
    [0.15, 0.15],
    [0.85, 0.15],
    [0.85, 0.85],
    [0.15, 0.85],
  ] as const) {
    const q = P(x, y, NODE_TOP);
    circle(c, q[0], q[1], 1.3, { fill: "#c8c4bc" });
  }
  for (const side of ports) drawNotch(c, r, side);
  drawFlatArrow(
    c,
    0.5,
    0.5,
    DIR[sideRot(r as 0 | 1 | 2 | 3, arrowSide)] as readonly [number, number],
    NODE_TOP,
  );
}
