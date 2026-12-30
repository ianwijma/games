/** The machine: three steps with three holes each, so nobody stands in front of somebody else. */
import type { Colour, Form, Material, Part, Point, StageLook } from "@games/stage";
import { HOLES } from "../round";
import { holed, moved, ring, type Shape, sized, well } from "./shapes";
import { PAINT, type Paint } from "./toys";

/**
 * From one hole to the next, from one row to the row behind it, and how much higher that one is. In centimetres. The rows lie
 * further apart: an upright phone has the room for it, and two thumbs need it.
 */
export const GAP = 17;
export const DEEP = 20;
export const STAIR = 5;
export const HOLE = 6.7;

/** The middle of a hole, on the deck. */
export const spotOf = (hole: number): Point => {
  const [column, row] = [hole % 3, Math.floor(hole / 3)];
  return [(column - 1) * GAP, row * STAIR, (1 - row) * DEEP];
};

export interface BonkLook extends StageLook {
  /** What the holes are in, and the box around it. */
  deck: Material;
  side: Material;
  /** The ring around a hole is a lamp. */
  ring: readonly [on: Colour, off: Colour];
  paint: Paint;
  /** What has to be in the picture. Default: the whole machine. */
  show?: readonly Point[];
}

const HALF = DEEP / 2;
/** From the outer holes to the edge. */
const EDGE = 3.2;

export function partsOf(look: BonkLook): Part[] {
  const wide = GAP * 1.5 + EDGE;
  const { deck, side } = look;
  const out: Part[] = [];
  for (const row of [0, 1, 2]) {
    const [y, z] = [row * STAIR, (1 - row) * DEEP];
    // The front of the step, and the strips beside its holes.
    out.push({
      from: [-wide + EDGE, y - STAIR - 6, z + HALF - 0.6],
      to: [wide - EDGE, y - 0.02, z + HALF],
      round: 0,
      material: side,
    });
    for (const s of [-1, 1])
      out.push({
        from: [s < 0 ? -wide : wide - EDGE, y - 12, z - HALF],
        to: [s < 0 ? -wide + EDGE : wide, y, z + HALF],
        round: 0,
        material: deck,
      });
  }
  // The box around it.
  const back = -1.5 * DEEP;
  for (const s of [-1, 1])
    out.push({
      from: [s < 0 ? -wide - 2.4 : wide, -24, back - 2],
      to: [s < 0 ? -wide : wide + 2.4, STAIR * 2 + 2, 1.5 * DEEP + 1.6],
      round: 1,
      material: side,
    });
  out.push(
    {
      from: [-wide - 2.4, -24, 1.5 * DEEP],
      to: [wide + 2.4, 1.2, 1.5 * DEEP + 2.6],
      round: 1,
      material: side,
    },
    {
      from: [-wide - 2.4, -24, back - 3],
      to: [wide + 2.4, STAIR * 2 + 7, back],
      round: 1,
      material: side,
    },
  );
  return out;
}

const form = ({ points, triangles }: Shape, material: Form["material"]): Form => ({
  points,
  triangles,
  material,
});

export function formsOf(look: BonkLook): Form[] {
  return Array.from({ length: HOLES }, (_, hole) => {
    const at = spotOf(hole);
    return [
      form(moved(holed(GAP / 2, HALF, HOLE), at), look.deck),
      form(moved(well(HOLE, 14), at), { kind: "plain", colour: "#0d0c0c" }),
      form(moved(sized(ring(HOLE + 0.35, 1), [1, 0.75, 1]), at), {
        kind: "lamp",
        colour: look.ring[0],
        dark: look.ring[1],
        lamp: hole,
      }),
    ];
  }).flat();
}

/** What has to be in the picture: the edges of the box, and a head that is all the way up at the back. */
export const showOf = (): Point[] => {
  const wide = GAP * 1.5 + 2;
  return [
    [-wide, 0, DEEP * 1.5 + 2],
    [wide, 0, DEEP * 1.5 + 2],
    [-wide, STAIR * 2 + 20, -DEEP],
    [wide, STAIR * 2 + 20, -DEEP],
  ];
};

const GREY: Omit<BonkLook, "paint"> = {
  room: "#23272d",
  light: {
    from: [-26, 70, 42],
    sun: "#fff3df",
    strength: 0.78,
    sky: "#dfe8f5",
    ground: "#6d675f",
    around: 0.42,
    soft: 4,
  },
  view: { tilt: [44, 56], wide: 0.33 },
  deck: { kind: "plain", colour: "#a9afb7" },
  side: { kind: "plain", colour: "#7c838c" },
  ring: ["#ffc94d", "#4a4f57"],
};
/** Clay on a grey machine. Only for the grey test. */
export const GREY_LOOK: BonkLook = { ...GREY, paint: PAINT };
/** The same from lower: you see them come up better, and the holes lie closer to each other. */
export const LOW_LOOK: BonkLook = { ...GREY_LOOK, view: { tilt: [36, 42], wide: 0.36 } };
