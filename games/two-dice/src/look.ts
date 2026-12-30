/** A craps table of the site: wood, brass and felt, with rubber pyramids on the back wall, in the light of one lamp. */
import type { Colour, Form, Material, Part, Point, Scenery, StageLook } from "@games/stage";
import { type DiceLook, TABLE } from "@games/tumble";
import { createShape, type Shot, type Skin } from "@games/wheels";
import { BETS, CHIP, GONE } from "./cloth";
import { type Cloth, clothPaint } from "./print";

export const CREAM = "#fffaf0";
const [W, D] = [TABLE.wide, TABLE.deep];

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
/** Dark letters on a light colour. */
export const inkOn = (colour: Colour): Colour => {
  const n = Number.parseInt(colour.slice(1), 16);
  const bright = ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11;
  return bright > 150 ? "#2b1c05" : CREAM;
};

const WOOD: Material = { kind: "wood", colour: "#94623a", dark: "#5a371e" };
const BRASS: Material = { kind: "metal", colour: "#f0c56a", dark: "#8a5f10" };
export const LOOK: StageLook = {
  room: "#1a1411",
  light: {
    from: [-0.35, 1, 0.2],
    ...{ sun: "#fff0d8", strength: 0.82, sky: "#fff1dc", ground: "#6b5a48" },
    ...{ around: 0.42, soft: 1.6 },
  },
  view: { tilt: 69, wide: 0.27 },
};
/** The red glass of a casino, with sharp edges. */
export const DICE: DiceLook = { colour: "#d1242c", spots: "#fff8ea", clear: 0.42, round: 0.08 };

const corners = (x: number, high: number, z0: number, z1: number): Point[] =>
  [-1, 1].flatMap((side) => [0, high].flatMap((y) => [z0, z1].map((z): Point => [side * x, y, z])));
/** The whole table, for a throw. */
export const WHOLE: Shot = {
  ...{ tilt: 69, at: [0, 0, 0] },
  show: corners(W + 0.7, 2.5, -D - 2.4, D + 1.2),
};
/** What is printed, more from above: so every field is as big as it can be. */
export const PRINT: Shot = {
  ...{ tilt: 76, at: [0, 0, 0] },
  show: corners(W + 0.2, 0, BETS[3]?.z0 ?? -16, (BETS[0]?.z1 ?? 9) + 0.5),
};
/** Close to dice that lie, or are going to lie, here. */
export function closeTo(places: readonly Point[]): Shot {
  const [xs, zs] = [places.map((p) => p[0]), places.map((p) => p[2])];
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const half = (from: number, to: number) => Math.max((to - from) / 2 + 2.6, 4.6);
  const deep = half(z0, z1);
  return {
    ...{ tilt: 66, at: [(x0 + x1) / 2, 0, (z0 + z1) / 2] },
    show: corners(half(x0, x1), 2, -deep, deep),
  };
}

/** Rows of rubber pyramids, so nobody can throw a number on purpose. Their tips are where the dice bounce. */
function pyramids(): Form {
  const [high, size, deep] = [5, 1.24, 0.75];
  const [across, up] = [Math.round((2 * W) / size), Math.round(high / size)];
  const [w, h] = [(2 * W) / across, high / up];
  const points: number[] = [];
  const triangles: number[] = [];
  const s = Math.SQRT1_2;
  const ways: Point[] = [
    [0, -s, s],
    [s, 0, s],
    [0, s, s],
    [-s, 0, s],
  ];
  for (let i = 0; i < across; i++) {
    for (let k = 0; k < up; k++) {
      const [x, y, z] = [-W + i * w, k * h, -D - deep];
      const tip: Point = [x + w / 2, y + h / 2, -D];
      const foot: Point[] = [
        [x, y, z],
        [x + w, y, z],
        [x + w, y + h, z],
        [x, y + h, z],
      ];
      for (const [e, way] of ways.entries()) {
        const first = points.length / 6;
        for (const p of [foot[e], foot[(e + 1) % 4], tip] as Point[]) points.push(...p, ...way);
        triangles.push(first, first + 1, first + 2);
      }
    }
  }
  return { points, triangles, material: { kind: "plain", colour: "#1c5a40" } };
}

/** What moves on the table: the marker with ON. */
export type Mover = "puck";
export function scenery(cloth: () => Cloth): Scenery<Mover> {
  const wide = 2.5;
  const rail = (from: Point, to: Point, along: "x" | "z"): Part<Mover> => ({
    ...{ from, to, round: 0.75, material: { ...WOOD, along } },
  });
  const line = (x: number): Part<Mover> => ({
    ...{ from: [x - 0.12, 3.36, -D], to: [x + 0.12, 3.5, D], round: 0.05, material: BRASS },
  });
  return {
    parts: [
      {
        ...{ from: [-W - 0.5, -2, -D - 1], to: [W + 0.5, 0, D + 0.5], round: 0 },
        material: { kind: "felt", colour: "#1f6b4a", dark: "#154c34" },
      },
      rail([-W - wide, -3, -D - 0.75 - wide], [W + wide, 6, -D - 0.75], "x"),
      // In front it is broad: that is what your buttons lie on.
      rail([-W - wide, -3, D], [W + wide, 1.8, D + 26], "x"),
      rail([-W - wide, -3, -D - 0.75 - wide], [-W, 3.4, D + 1], "z"),
      rail([W, -3, -D - 0.75 - wide], [W + wide, 3.4, D + 1], "z"),
      line(-W - 1.25),
      line(W + 1.25),
      {
        ...{ from: [-1.2, 0, -1.2], to: [1.2, 0.5, 1.2], round: 0.24, moves: "puck" },
        material: { kind: "plain", colour: CREAM },
      },
    ],
    forms: [pyramids()],
    signs: {
      cloth: {
        ...{ at: [0, 0.02, -2], width: 2 * W, height: 2 * -GONE.z0 + 12, faces: "up" },
        ...{ sharp: 40, paint: clothPaint(cloth) },
      },
      puck: {
        ...{ at: [0, 0.53, 0], width: 2.2, height: 2.2, faces: "up", sharp: 60, moves: "puck" },
        paint: (ctx) => {
          ctx.font = `900 1.1px "Fraunces", Georgia, serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = "#2b211a";
          ctx.fillText("ON", 0, 0.06);
        },
      },
    },
    movers: ["puck"],
    show: WHOLE.show,
    reach: { from: [-W - 8, -3, -D - 9], to: [W + 8, 14, D + 12] },
  };
}

/** A flat chip in the colour of who it belongs to, with light blocks in its edge. */
export function chipShape() {
  const { radius, thick } = CHIP;
  const [top, inner] = [thick, radius * 0.62];
  const clay: Skin = { kind: "dyed", colour: "#ffffff" };
  const light: Skin = { kind: "plain", colour: "#fff6e2" };
  const shape = createShape()
    .ring(
      [
        [0.001, top],
        [inner, top],
      ],
      light,
      { parts: 28 },
    )
    .ring(
      [
        [inner, top],
        [inner + 0.09, top],
      ],
      { kind: "dyed", colour: "#8a8a8a" },
      { parts: 28 },
    );
  const outside = [
    [inner + 0.09, top],
    [radius - 0.04, top],
    [radius, top - 0.04],
    [radius, 0],
  ] as const;
  for (let k = 0; k < 12; k++) {
    const wide = k % 2 === 0 ? -0.06 : 0.06;
    shape.ring(outside, k % 2 === 0 ? light : clay, {
      parts: 4,
      span: [(k / 12) * Math.PI * 2 - wide, ((k + 1) / 12) * Math.PI * 2 + wide],
    });
  }
  return shape.done();
}
