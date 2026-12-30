/** The machine: three steps with three holes each, so nobody stands in front of somebody else, and a board with a name behind it. */
import type {
  Colour,
  Form,
  Material,
  Paint as PaintSign,
  Part,
  Point,
  Sign,
  StageLook,
  Turn,
} from "@games/stage";
import { turned } from "@games/stage";
import { FULL, HOLES } from "../round";
import { holed, moved, ring, type Shape, sized, well } from "./shapes";
import { TOPPINGS, type ToppingId } from "./toppings";
import { BUTTON_WIDE, type Paint } from "./toys";

/**
 * From one hole to the next, from one row to the row behind it, and how much higher that one is. In centimetres. The rows lie
 * further apart: an upright phone has the room for it, and two thumbs need it.
 */
export const GAP = 17;
export const DEEP = 20;
export const STAIR = 5;
export const HOLE = 6.7;

const rowOf = (hole: number) => Math.floor(hole / 3);
/** The middle of a hole, on the deck. */
export const spotOf = (hole: number): Point => [
  ((hole % 3) - 1) * GAP,
  rowOf(hole) * STAIR,
  (1 - rowOf(hole)) * DEEP,
];

export interface BonkLook extends StageLook {
  /** What the holes are in, the box around it, and its edges and rings. */
  deck: Material;
  side: Material;
  trim: Material;
  /** The bulbs under the name. */
  bulb: readonly [on: Colour, off: Colour];
  /** The lamps at the front, that say how far the big one is loaded. */
  power: readonly [on: Colour, off: Colour];
  /** The plate with its name: what it is made of, and what is painted on it, in centimetres with the middle at 0, 0. */
  plate: Material;
  name: PaintSign;
  paint: Paint;
  /** What stands on top of the board. Default: nothing. */
  top?: ToppingId;
  /** What has to be in the picture. Default: the whole machine. */
  show?: readonly Point[];
}

const HALF = DEEP / 2;
/** From the outer holes to the edge, and how thick the box is. */
const EDGE = 3.2;
const THICK = 2.4;
const WIDE = GAP * 1.5 + EDGE;
const FRONT = 1.5 * DEEP;
const BACK = -FRONT;

/** The board behind the holes leans back, so you can read it from above. */
const BOARD = { low: STAIR * 2 + 1, high: STAIR * 2 + 16.5 };
const LEANS = { at: [0, BOARD.low, BACK], back: 0.45 } satisfies Turn;
/** Bulbs under the name, from left to right. Each is a lamp with that number, and those of the big one come after them. */
export const BULBS = 13;
export const NAME = { width: 44, height: 8.6 } as const;
/** The panel at the front slants towards you. */
const PANEL = { low: -10, high: 11.6, middle: -4.4, z: FRONT + THICK + 7.4 };
const SLANTS: Turn = { at: [0, PANEL.low, PANEL.z], back: 0.78 };
const round = (x: number, r: number, far: number, material: Material): Part => ({
  from: [x - r, PANEL.middle - r, PANEL.z - far],
  to: [x + r, PANEL.middle + r, PANEL.z + far],
  round: far,
  material,
  turn: SLANTS,
});

export function partsOf({ deck, side, trim, plate, bulb, power }: BonkLook): Part[] {
  const out: Part[] = [];
  const along = (material: Material, way: "x" | "y" | "z"): Material => ({
    ...material,
    along: way,
  });
  for (const row of [0, 1, 2]) {
    const [y, z] = [row * STAIR, (1 - row) * DEEP];
    // The front of the step with a bright edge, and the strips beside its holes.
    out.push(
      {
        from: [-WIDE, y - STAIR - 6, z + HALF - 0.6],
        to: [WIDE, y - 0.05, z + HALF],
        round: 0,
        material: side,
      },
      {
        from: [-WIDE, y - 0.45, z + HALF - 0.3],
        to: [WIDE, y + 0.2, z + HALF + 0.35],
        round: 0.3,
        material: trim,
      },
    );
    for (const s of [-1, 1])
      out.push({
        from: [s < 0 ? -WIDE : WIDE - EDGE, y - 12, z - HALF],
        to: [s < 0 ? -WIDE + EDGE : WIDE, y, z + HALF],
        round: 0,
        material: deck,
      });
  }
  // The box around it.
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-WIDE - THICK, -WIDE] : [WIDE, WIDE + THICK];
    out.push({
      from: [a, -26, BACK - 2],
      to: [b, STAIR * 2 + 2, FRONT + THICK],
      round: 0.9,
      material: along(side, "z"),
    });
  }
  out.push(
    {
      from: [-WIDE - THICK, -26, FRONT],
      to: [WIDE + THICK, 0.9, FRONT + THICK],
      round: 0.9,
      material: side,
    },
    {
      from: [-WIDE - THICK, -26, BACK - 3],
      to: [WIDE + THICK, BOARD.low + 1, BACK],
      round: 0.9,
      material: side,
    },
    {
      from: [-WIDE - THICK, BOARD.low, BACK - 2.8],
      to: [WIDE + THICK, BOARD.high, BACK],
      round: 1,
      material: side,
      turn: LEANS,
    },
    {
      from: [-NAME.width / 2 - 0.9, BOARD.low + 4.4, BACK - 0.4],
      to: [NAME.width / 2 + 0.9, BOARD.high - 1.2, BACK + 0.6],
      round: 0.5,
      material: plate,
      turn: LEANS,
    },
  );
  for (let k = 0; k < BULBS; k++) {
    const x = (k / (BULBS - 1) - 0.5) * (WIDE * 2 - 4);
    const r = 1.05;
    out.push({
      from: [x - r, BOARD.low + 2.3 - r, BACK + 0.3 - r],
      to: [x + r, BOARD.low + 2.3 + r, BACK + 0.3 + r],
      round: r,
      material: { kind: "lamp", colour: bulb[0], dark: bulb[1], lamp: k },
      turn: LEANS,
    });
  }
  // The panel at the front, as on every machine that you stand at: a big button, and beside it how far that is loaded.
  out.push(
    {
      from: [-WIDE - THICK, -26, FRONT],
      to: [WIDE + THICK, PANEL.low + 0.4, PANEL.z],
      round: 0.9,
      material: side,
    },
    {
      from: [-WIDE - THICK, PANEL.low, PANEL.z - 2.4],
      to: [WIDE + THICK, PANEL.low + PANEL.high, PANEL.z],
      round: 0.8,
      material: side,
      turn: SLANTS,
    },
  );
  for (let k = 0; k < FULL; k++) {
    // Four on each side, and those beside the button come last.
    const at = k % 2 === 0 ? -1 : 1;
    const x = at * (23.6 - Math.floor(k / 2) * 4.9);
    const lamp: Material = { kind: "lamp", colour: power[0], dark: power[1], lamp: BULBS + k };
    out.push(round(x, 1.9, 0.5, trim), round(x, 1.4, 1.4, lamp));
  }
  return out;
}

/** Where the big button is, and how far it leans back. */
export const BUTTON_LEANS = 0.78;
export const BUTTON: Point = turned([0, PANEL.middle, PANEL.z], SLANTS);

const form = ({ points, triangles }: Shape, material: Material): Form => ({
  points,
  triangles,
  material,
});
/** Something that leans back so far, at that place. */
const leaning = ({ points, triangles }: Shape, at: Point, back: number): Shape => {
  const turn: Turn = { at: [0, 0, 0], back };
  const out: number[] = [];
  for (let i = 0; i < points.length; i += 6) {
    const place = turned(points.slice(i, i + 3) as unknown as Point, turn);
    out.push(place[0] + at[0], place[1] + at[1], place[2] + at[2]);
    out.push(...turned(points.slice(i + 3, i + 6) as unknown as Point, turn, true));
  }
  return { points: out, triangles };
};
/** The ring around the button lies flat on the slanting panel: a quarter turn further than upright. */
const around = leaning(ring(BUTTON_WIDE + 0.5, 0.75), BUTTON, BUTTON_LEANS - Math.PI / 2);
const TOP: Point = turned([0, BOARD.high, BACK - 1.4], LEANS);

export const formsOf = ({ deck, trim, top }: BonkLook): Form[] => [
  ...Array.from({ length: HOLES }, (_, hole) => {
    const at = spotOf(hole);
    return [
      form(moved(holed(GAP / 2, HALF, HOLE), at), deck),
      form(moved(well(HOLE, 14), at), { kind: "plain", colour: "#0d0a08" }),
      form(moved(sized(ring(HOLE + 0.35, 1), [1, 0.75, 1]), at), trim),
    ];
  }).flat(),
  form(around, trim),
  ...(top ? TOPPINGS[top].made(BULBS - 1) : []).map(({ shape, material }) =>
    form(leaning(shape, TOP, LEANS.back), material),
  ),
];

export const signsOf = ({ name }: BonkLook): Record<"name", Sign> => ({
  name: {
    at: [0, (BOARD.low + BOARD.high + 3.2) / 2, BACK + 0.65],
    ...NAME,
    ...{ faces: "front", sharp: 18, turn: LEANS, paint: name },
  },
});

/**
 * What has to be in the picture: the plates at the front, the name with what stands on it, and somebody who is all the way up at
 * the back.
 */
export const showOf = (top?: ToppingId): Point[] => {
  const wide = WIDE - 0.6;
  const over = turned([0, BOARD.high + (top ? TOPPINGS[top].high : 0), BACK - 1.4], LEANS);
  return [
    ...(top ? [over] : []),
    [-wide, PANEL.low, PANEL.z],
    [wide, PANEL.low, PANEL.z],
    [-wide, BOARD.high - 1, BACK - 6],
    [wide, BOARD.high - 1, BACK - 6],
    [0, STAIR * 2 + 24, -DEEP],
  ];
};
