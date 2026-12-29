/** The machine as boxes: the table of the site standing up, with glass around it. */
import type { Colour, Facts, Look, Material, Part, Point, Sign } from "@games/claw";
import { TOYS } from "./toys";

/** Its felt, wood and brass (`packages/react/src/table.css`). */
const WOOD: Material = { kind: "wood", colour: "#94623a", dark: "#5c391f" };
const UPRIGHT: Material = { ...WOOD, along: "y" };
const SIDE: Material = { kind: "wood", colour: "#7a4e2c", dark: "#442a17", along: "z" };
const BRASS: Material = { kind: "metal", colour: "#e9b550", dark: "#a87619" };
const STEEL: Material = { kind: "metal", colour: "#cfd4da", dark: "#5f6871" };
const FELT: Material = { kind: "felt", colour: "#1f6b4a", dark: "#154a34" };
const HOLE: Material = { kind: "plain", colour: "#120d0a" };
const GLASS: Material = { kind: "glass", colour: "#dff1ee" };
const [ON, OFF]: [Colour, Colour] = ["#ffd873", "#6b4a1c"];

const DISPLAY = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';

/** How thick the posts are, how high the header begins and ends, and how low the front board goes. */
const POST = 4;
const HEAD = { low: 66, high: 81 };
const FOOT = -24;

/** The lamps under the header, from left to right. */
export const BULBS = 13;

function cabinet(f: Facts): Part[] {
  const [w, d, { hole }] = [f.halfWidth, f.halfDepth, f];
  const [out, front] = [w + POST, d + POST];
  const flat = { round: 0 };
  return [
    // The floor around the hole, and the wall behind the toys.
    { from: [-w, -3, -d], to: [w, 0, hole.z], ...flat, material: FELT },
    { from: [hole.x, -3, hole.z], to: [w, 0, d], ...flat, material: FELT },
    { from: [-out, FOOT, -d - 3], to: [out, HEAD.high - 2, -d], ...flat, material: FELT },
    // Down in the hole it is dark.
    { from: [-w - 1, FOOT + 1, hole.z - 1], to: [hole.x, -0.1, hole.z], ...flat, material: HOLE },
    { from: [hole.x, FOOT + 1, hole.z], to: [hole.x + 1, -0.1, d], ...flat, material: HOLE },
    { from: [-w - 1, FOOT + 1, hole.z], to: [-w, -0.1, d], ...flat, material: HOLE },
    // A brass edge around it, and the glass that keeps the toys out.
    {
      from: [hole.x - 0.5, -0.5, hole.z],
      to: [hole.x + 0.1, 0.35, d],
      round: 0.2,
      material: BRASS,
    },
    {
      from: [-w, -0.5, hole.z - 0.1],
      to: [hole.x, 0.35, hole.z + 0.5],
      round: 0.2,
      material: BRASS,
    },
    { from: [hole.x, 0, hole.z], to: [hole.x + hole.thick, hole.rim, d], ...flat, material: GLASS },
    {
      from: [-w, 0, hole.z - hole.thick],
      to: [hole.x, hole.rim, hole.z],
      ...flat,
      material: GLASS,
    },
    {
      from: [hole.x - 0.1, hole.rim - 0.5, hole.z - hole.thick],
      to: [hole.x + hole.thick + 0.1, hole.rim + 0.3, d],
      round: 0.35,
      material: BRASS,
    },
    {
      from: [-w, hole.rim - 0.5, hole.z - hole.thick - 0.1],
      to: [hole.x + 0.2, hole.rim + 0.3, hole.z + 0.1],
      round: 0.35,
      material: BRASS,
    },
    ...[-1, 1].flatMap((s): Part[] => {
      const x = (a: number, b: number): [number, number] => (s < 0 ? [-b, -a] : [a, b]);
      const [a, b] = x(w, out);
      const [p, q] = x(w, w + 0.5);
      const [r, t] = x(w - 1.4, w - 0.2);
      return [
        // The posts, the side below the glass, the glass, and the rail that the bar runs on.
        { from: [a, FOOT, d - 0.5], to: [b, HEAD.low + 2, front], round: 0.9, material: UPRIGHT },
        { from: [a, FOOT, -front], to: [b, HEAD.high - 2, -d + 1], round: 0.9, material: UPRIGHT },
        { from: [a, FOOT, -d], to: [b, 0.8, d], round: 0.6, material: SIDE },
        { from: [p, 0, -d + 1], to: [q, HEAD.low, d - 0.5], ...flat, material: GLASS },
        {
          from: [r, f.rail + 0.6, -d + 0.2],
          to: [t, f.rail + 1.8, d - 0.2],
          round: 0.3,
          material: STEEL,
        },
      ];
    }),
    // The front: the board, its brass edge, the glass, and the header.
    { from: [-out, FOOT, d], to: [out, -0.4, front + 0.6], round: 0.9, material: WOOD },
    { from: [-out - 0.4, -0.6, d], to: [out + 0.4, 1.3, front + 1], round: 0.6, material: BRASS },
    { from: [-w, 1, d + 0.6], to: [w, HEAD.low, d + 1], ...flat, material: GLASS },
    { from: [-out, HEAD.low, d], to: [out, HEAD.high, front + 0.6], round: 1, material: WOOD },
    {
      from: [-out - 0.4, HEAD.low - 0.4, d + 0.4],
      to: [out + 0.4, HEAD.low + 3.4, front + 0.9],
      round: 0.6,
      material: BRASS,
    },
    {
      from: [-22, HEAD.low + 4.6, front],
      to: [22, HEAD.high - 1, front + 1.2],
      round: 0.5,
      material: BRASS,
    },
    ...Array.from({ length: BULBS }, (_, i): Part => {
      const x = (i / (BULBS - 1) - 0.5) * (out * 2 - 5);
      const [y, z, r] = [HEAD.low + 1.5, front + 1, 1.05];
      return {
        from: [x - r, y - r, z - r],
        to: [x + r, y + r, z + r],
        round: r,
        material: { kind: "lamp", colour: ON, dark: OFF, lamp: i },
      };
    }),
    // The bar goes to and fro, and the cart on it from left to right.
    {
      from: [-w + 0.4, f.rail + 1.6, -0.75],
      to: [w - 0.4, f.rail + 3.1, 0.75],
      round: 0.35,
      material: STEEL,
      moves: "rail",
    },
    {
      from: [-2.8, f.rail - 0.6, -2.4],
      to: [2.8, f.rail + 4, 2.4],
      round: 0.6,
      material: BRASS,
      moves: "cart",
    },
  ];
}

const signs = (f: Facts): Record<string, Sign> => ({
  name: {
    at: [0, (HEAD.low + 4.6 + HEAD.high - 1) / 2, f.halfDepth + POST + 1.25],
    width: 42,
    height: 9,
    faces: "front",
    sharp: 16,
    paint: (ctx) => {
      ctx.fillStyle = "#3a2a10";
      ctx.font = `800 6.1px ${DISPLAY}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText("Claw machine", 0, 1.9);
    },
  },
});

/** The light: nearly straight from above, so the shadow of the claw shows where it comes down. */
const LIGHT: Look["light"] = {
  from: [-0.07, 1, 0.13],
  sun: "#fff3df",
  strength: 0.72,
  sky: "#fff4e4",
  ground: "#75655a",
  around: 0.5,
  soft: 4,
};

export function siteLook(): Look {
  return {
    parts: cabinet,
    signs,
    toys: TOYS.map((toy) => toy.look),
    claw: { hub: "#e9b550", fingers: "#d3d8de", tube: "#aab2ba" },
    room: "#1a1411",
    light: LIGHT,
    view: {
      tilt: [17, 23],
      wide: 0.27,
      show: (f): Point[] => {
        const [x, z] = [f.halfWidth + POST + 0.5, f.halfDepth + POST];
        return [
          [-x, HEAD.high + 0.5, z],
          [x, HEAD.high + 0.5, z],
          [-x, -3.5, z],
          [x, -3.5, z],
        ];
      },
    },
  };
}
