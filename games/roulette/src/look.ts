/** The table of the site as a roulette table: wood, brass and felt, in the light of one lamp. */
import type { Colour, Material, Paint, Part, Point, Scenery } from "@games/stage";
import {
  BLACK,
  createShape,
  FIELDS,
  OUT,
  type Plate,
  RED,
  type Shot,
  type Skin,
  signOf,
  type WheelLook,
} from "@games/wheels";
import { CHIP } from "./chips";
import { ASIDE, BOXES, type Box, CLOTH, isTall } from "./cloth";

const DISPLAY = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const CREAM = "#fffaf0";
const SIGNS = { red: "#b8332b", black: "#1f1712", green: "#1d7a4b" } as const;

/** The colour of everybody, by their seat. Next to it there is always their name or a letter. */
export const COLOURS: readonly Colour[] = [
  ...([
    "#e0ab45",
    "#3f8fd9",
    "#c94f9b",
    "#e2762f",
    "#3aa39a",
    "#8d6fe0",
    "#9db33c",
    "#d9535f",
  ] as const),
  ...([
    "#5b7bb0",
    "#a9764a",
    "#58b368",
    "#b59be8",
    "#d8c25a",
    "#2f6f8f",
    "#e59aa8",
    "#7a8a52",
  ] as const),
  ...(["#7fc4e8", "#a03f6d", "#c9cdd3", "#6a5acd"] as const),
];
export const colourOf = (seat: number): Colour => COLOURS[seat % COLOURS.length] as Colour;
/** The colour of your own chips, by what they are worth. The amount is always on them too. */
const WORTHS: readonly (readonly [worth: number, colour: Colour])[] = [
  ...([
    [100_000, "#e0ab45"],
    [50_000, "#c8443c"],
    [25_000, "#2f9a6a"],
    [10_000, "#6b4fc4"],
    [5000, "#a5562c"],
    [2500, "#4f86c6"],
    [1000, "#e0ab45"],
  ] as const),
  ...([
    [500, "#7d4bb3"],
    [250, "#d4568f"],
    [100, "#2b2320"],
    [50, "#e2762f"],
    [25, "#2b8f5c"],
    [10, "#2f74c9"],
    [5, "#c8443c"],
  ] as const),
];
/** What is between two chips looks like the smaller one. */
export const worthColour = (worth: number): Colour =>
  WORTHS.find(([from]) => worth >= from)?.[1] ?? "#c9cdd3";
/** Dark letters on a light colour. */
export const inkOn = (colour: Colour): Colour => {
  const n = Number.parseInt(colour.slice(1), 16);
  const bright = ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11;
  return bright > 150 ? "#2b1c05" : CREAM;
};

/** Where the middle of the wheel is: behind the cloth. */
export const WHEEL_AT: Point = [0, 0, -(CLOTH.z + 9 + OUT)];
/** Behind the wheel there is a lot of cloth: on a phone that stands up you see far. */
const [HALF, BACK, FRONT] = [60, WHEEL_AT[2] - OUT - 52, CLOTH.z + 6] as const;

const FELT: Material = { kind: "felt", colour: "#25785a", dark: "#154a34" };
const WOOD: Material = { kind: "wood", colour: "#94623a", dark: "#5a371e" };
const BRASS: Material = { kind: "metal", colour: "#f0c56a", dark: "#8a5f10" };

export const LOOK: WheelLook = {
  room: "#1a1411",
  light: {
    from: [-0.32, 1, -0.24],
    ...{
      sun: "#fff4e2",
      strength: 0.8,
      sky: "#fff1dc",
      ground: "#6b5a48",
      around: 0.42,
      soft: 2.4,
    },
  },
  view: { tilt: 60, wide: 0.24 },
  bowl: { kind: "wood", colour: "#a06a3e", dark: "#5a371e" },
  metal: { kind: "metal", colour: "#f0c56a", dark: "#8a5f10" },
  cone: { kind: "wood", colour: "#94623a", dark: "#4d2e18" },
  ball: CREAM,
  signs: SIGNS,
  ink: CREAM,
  font: DISPLAY,
  glow: "#ffcf66",
};

/** Straight down on the cloth, a bit from your side: then every row is as high as the next. */
export const TABLE_SHOT: Shot = {
  ...{ tilt: 80, at: [0, 0, 0] },
  show: [-1, 1].flatMap((x) =>
    [-1, 1].flatMap((z) => [0, 1].map((): Point => [x * (CLOTH.x + 0.7), 0, z * (CLOTH.z + 0.8)])),
  ),
};
/** The whole wheel. As many points as the other one, so the camera can go from one to the other. */
export const wheelShot = (tilt: number): Shot => ({
  ...{ tilt, at: WHEEL_AT },
  show: Array.from({ length: 8 }, (_, k): Point => {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    return [OUT * 1.02 * Math.cos(a), 8, OUT * 1.02 * Math.sin(a)];
  }),
});

function lozenge(ctx: CanvasRenderingContext2D, { x0, x1, z0, z1 }: Box, edge: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x0 + edge, z0 + edge, x1 - x0 - 2 * edge, z1 - z0 - 2 * edge, r);
}

/** The cloth. `names`: whose name is on every number. */
const clothPaint =
  (names: () => readonly (Plate | null)[]): Paint =>
  (ctx) => {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (const [field, own] of BOXES.entries()) {
      const [x, z] = [(own.x0 + own.x1) / 2, (own.z0 + own.z1) / 2];
      ctx.strokeStyle = "rgb(255 250 240 / 0.78)";
      ctx.lineWidth = 0.22;
      ctx.strokeRect(own.x0, own.z0, own.x1 - own.x0, own.z1 - own.z0);
      const { label } = FIELDS[field] as (typeof FIELDS)[number];
      ctx.save();
      if (field <= 36) {
        ctx.fillStyle = SIGNS[signOf(field)];
        lozenge(ctx, own, 0.55, 2.2);
        ctx.fill();
        const plate = names()[field];
        if (plate) {
          // The end of the lozenge in the colour of whose number it is.
          ctx.save();
          ctx.clip();
          ctx.fillStyle = plate.colour;
          ctx.fillRect(own.x0, own.z0, 4.3, own.z1 - own.z0);
          ctx.fillStyle = plate.ink;
          ctx.font = `800 2.5px ${DISPLAY}`;
          ctx.fillText(plate.text, own.x0 + 2.55, z + 0.1);
          ctx.restore();
        }
        ctx.fillStyle = CREAM;
        ctx.font = `800 4.6px ${DISPLAY}`;
        ctx.fillText(label, field === 0 ? x : x + ASIDE, z + 0.25);
      } else if (field === RED || field === BLACK) {
        // As on every table: no word, but the colour itself.
        ctx.beginPath();
        ctx.moveTo(x, own.z0 + 1.3);
        ctx.lineTo(own.x1 - 1, z);
        ctx.lineTo(x, own.z1 - 1.3);
        ctx.lineTo(own.x0 + 1, z);
        ctx.closePath();
        ctx.fillStyle = SIGNS[field === RED ? "red" : "black"];
        ctx.fill();
        ctx.lineWidth = 0.18;
        ctx.stroke();
      } else {
        ctx.translate(isTall(field) ? x : x + 1.7 * ASIDE, z);
        if (isTall(field)) ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = "rgb(255 250 240 / 0.92)";
        ctx.font = `700 ${isTall(field) ? 3.3 : 3}px ${DISPLAY}`;
        ctx.fillText(label, 0, 0.2);
      }
      ctx.restore();
    }
  };

export function scenery(names: () => readonly (Plate | null)[]): Scenery {
  const rail = 3;
  const side = (x: number): Part[] => [
    {
      from: [x - rail, -3, BACK - 2],
      to: [x + rail, 3.4, FRONT + 4],
      ...{ round: 2.6, material: { ...WOOD, along: "z" } },
    },
  ];
  return {
    parts: [
      { from: [-HALF, -4, BACK], to: [HALF, 0, FRONT], round: 0, material: FELT },
      { from: [-HALF, -3, BACK - 6], to: [HALF, 3.6, BACK + 0.6], round: 2.6, material: WOOD },
      // In front it is broad: that is what your buttons lie on.
      {
        from: [-HALF - rail, -3, FRONT - 0.6],
        to: [HALF + rail, 3.6, FRONT + 60],
        ...{ round: 2.6, material: WOOD },
      },
      ...side(-HALF),
      ...side(HALF),
      { from: [-HALF, 0, FRONT - 1.4], to: [HALF, 0.2, FRONT - 1], round: 0.08, material: BRASS },
    ],
    signs: {
      cloth: {
        ...{ at: [0, 0.03, 0], width: CLOTH.x * 2 + 1, height: CLOTH.z * 2 + 1 },
        ...{ faces: "up", sharp: 20, paint: clothPaint(names) },
      },
    },
    show: TABLE_SHOT.show,
    reach: { from: [-HALF - 8, -3, BACK - 8], to: [HALF + 8, 14, FRONT + 10] },
  };
}

/** A chip of clay in the colour of who it belongs to, with six light blocks in its edge. */
export function chipShape() {
  const { radius, thick } = CHIP;
  const [top, inner, edge] = [thick / 2, radius * 0.6, 0.07];
  const clay: Skin = { kind: "dyed", colour: "#ffffff" };
  const light: Skin = { kind: "plain", colour: "#fff6e2" };
  const shape = createShape()
    .ring(
      [
        [0.001, top],
        [inner, top],
      ],
      light,
      { parts: 30 },
    )
    .ring(
      [
        [inner, top],
        [inner + 0.18, top + 0.02],
      ],
      { kind: "dyed", colour: "#8a8a8a" },
      { parts: 30 },
    );
  const outside = [
    [inner + 0.18, top + 0.02],
    [radius - edge, top + 0.02],
    [radius, top - edge],
    [radius, -top],
  ] as const;
  for (let k = 0; k < 12; k++) {
    const [from, to] = [(k / 12) * Math.PI * 2, ((k + 1) / 12) * Math.PI * 2];
    const wide = k % 2 === 0 ? -0.06 : 0.06;
    shape.ring(outside, k % 2 === 0 ? light : clay, {
      ...{ parts: 4, span: [from - wide, to + wide] },
    });
  }
  return shape.done();
}

/** The marker that goes on the number that came out: turned brass. */
export const markerShape = () =>
  createShape()
    .ring(
      [
        [0.001, 5.2],
        [0.7, 5],
        [1, 4.4],
        [0.7, 3.7],
        [0.5, 3],
        [0.7, 2],
        [1.5, 1.1],
        [1.9, 0.6],
        [1.9, 0],
      ],
      LOOK.metal,
      { smooth: true, parts: 28 },
    )
    .done();
