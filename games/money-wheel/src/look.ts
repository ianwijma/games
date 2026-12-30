/** The wheel as the site has its tables: wood, brass and leather, with green felt behind it, in the light of one lamp. */
import type { Colour, Part } from "@games/stage";
import { AROUND, DEEP, narrow, type UprightLook } from "@games/wheels/upright";
import { type Kind, PIECES, type Piece, paysAt } from "./build";
import { offBy, RINGS } from "./hand";
import { GOLD, WEDGES } from "./stay";
import { dollars } from "./words";

type Material = Part["material"];
const WOOD: Material = { kind: "wood", colour: "#94623a", dark: "#4e2f1a" };
const BRASS: Material = { kind: "metal", colour: "#f0c56a", dark: "#8a5f10" };
const FELT: Material = { kind: "felt", colour: "#1f6b4a", dark: "#17523a" };
const box = (from: Part["from"], to: Part["to"], material: Material, round = 0.8): Part => ({
  ...{ from, to, round, material },
});

export const LOOK: UprightLook = {
  room: "#1a1411",
  light: {
    from: [-0.45, 0.75, 1],
    ...{ sun: "#ffe9c8", strength: 0.8, sky: "#fff2dd", ground: "#5b4634", around: 0.38 },
    soft: 3,
  },
  view: { tilt: 3, wide: 0.24 },
  rim: { kind: "wood", colour: "#94623a", dark: "#4e2f1a" },
  hub: { kind: "wood", colour: "#6e4527", dark: "#3a2312" },
  metal: { kind: "metal", colour: "#f0c56a", dark: "#8a5f10" },
  leather: { colour: "#5a3018", edge: "#91572f" },
  glow: "#ffdf8a",
  parts: [
    box([-500, -500, -60], [500, 500, -48], FELT, 0),
    box([-7, -72, -12], [7, 64, -6], { ...WOOD, along: "y" }),
    box([-34, -78, -20], [34, -71, 12], WOOD),
    // What holds the leather.
    box([-6, 61.6, -12], [6, 67, 7.6], WOOD),
    box([-2.6, 58.6, 2.4], [2.6, 62.4, 7.4], BRASS, 0.4),
  ],
};
export const FONT = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';

/** Somebody who ended here, as a little disc on the wedge. */
export interface Disc {
  colour: Colour;
  ink: Colour;
  text: string;
}
/** What is painted on one wedge. */
export interface Wedge {
  text: string;
  small?: string;
  colour: Colour;
  ink: Colour;
  /** The words run from the outside to the middle, for long ones. */
  along?: boolean;
  discs?: readonly Disc[];
}

const CREAM = "#fff6e2" as const;
const RED: Wedge = { text: "✕", colour: "#a8261c", ink: "#ffe2da" };
/** From how much on, as part of what a round is worth, and how that looks. Darker is rarer, and gold is gold. */
const SHADES: readonly (readonly [from: number, Colour, Colour])[] = [
  [GOLD, "#e2b04c", "#2b1c05"],
  [360, "#6b2f4a", CREAM],
  [240, "#24405e", CREAM],
  [180, "#1f5f45", CREAM],
  [0, "#f1e4c8", "#2b211a"],
];
/** `worth`: how many times the smallest prizes are what they are on a simple wheel. */
export const stayFace = (wedges: readonly number[], worth: number): Wedge[] =>
  wedges.map((prize) => {
    if (prize === 0) return RED;
    const [, colour, ink] = SHADES.find(([from]) => prize / worth >= from) as (typeof SHADES)[0];
    return { text: dollars(prize), colour, ink };
  });

const PLAIN = ["#5b3a26", "#6a4530"] as const;
const GOLDEN = [
  ["#e2b04c", "#2b1c05"],
  ["#d5d9dd", "#1f2328"],
  ["#b98254", "#2b1808"],
] as const satisfies readonly (readonly [Colour, Colour])[];
export const handFace = (
  gold: number,
  times: number,
  discs: ReadonlyMap<number, readonly Disc[]>,
): Wedge[] =>
  Array.from({ length: WEDGES }, (_, k): Wedge => {
    const off = Math.abs(offBy(k, gold));
    const own = discs.get(k);
    const [colour, ink] = GOLDEN[off] ?? [PLAIN[k % 2] as Colour, CREAM];
    const worth = RINGS[off];
    const text = worth === undefined ? "" : dollars(worth * times);
    return { text, colour, ink, ...(own && { discs: own }) };
  });

const PIECE_LOOK: Record<Kind, readonly [Colour, Colour]> = {
  coin: ["#e2b04c", "#2b1c05"],
  toll: ["#24405e", CREAM],
  pig: ["#d99aa5", "#3d1420"],
  snow: ["#e4ecf2", "#1d2730"],
  double: ["#6b2f4a", CREAM],
  bell: ["#a8792f", "#fff3d8"],
  again: ["#1f6b4a", CREAM],
  mirror: ["#b9cfd6", "#17323b"],
  gate: ["#7c2a1d", "#ffe2da"],
  empty: ["#4a4038", CREAM],
  heir: ["#523a78", CREAM],
  oil: ["#2a2220", "#e2b04c"],
  gem: ["#2a8f94", "#f0fffe"],
  crown: ["#c4622d", "#fff3e4"],
};
export const buildFace = (wedges: readonly (Piece | null)[]): Wedge[] =>
  wedges.map((piece, k) => {
    if (!piece) return { text: "", colour: PLAIN[k % 2] as Colour, ink: CREAM };
    const [colour, ink] = PIECE_LOOK[piece.kind];
    return { text: signOf(wedges, k), small: PIECES[piece.kind].name, colour, ink };
  });
/** The short of what it does now. */
function signOf(wedges: readonly (Piece | null)[], place: number): string {
  const piece = wedges[place];
  switch (piece?.kind) {
    case undefined:
      return "";
    case "toll":
      return "+1";
    case "bell":
      return `+${wedges.filter((one) => one?.kind === "bell").length / 2}`;
    case "gate":
      return "+3";
    case "empty":
      return `+${wedges.filter((one) => one === null).length}`;
    case "double":
      return "×2";
    case "oil":
      return "← →";
    default:
      return `${paysAt([...wedges], place)}`;
  }
}

/** The colour of everybody, by their seat. Next to it there is always their name or a letter. */
const COLOURS: readonly Colour[] = [
  ...(["#e0ab45", "#3f8fd9", "#c94f9b", "#e2762f", "#3aa39a", "#8d6fe0", "#9db33c"] as const),
  ...(["#d9535f", "#5b7bb0", "#a9764a", "#58b368", "#b59be8", "#d8c25a", "#2f6f8f"] as const),
  ...(["#e59aa8", "#7a8a52", "#7fc4e8", "#a03f6d", "#c9cdd3", "#6a5acd"] as const),
];
export const colourOf = (seat: number): Colour => COLOURS[seat % COLOURS.length] as Colour;
/** Dark letters on a light colour. */
export const inkOn = (colour: Colour): Colour => {
  const n = Number.parseInt(colour.slice(1), 16);
  const bright = ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11;
  return bright > 150 ? "#2b1c05" : "#fffaf0";
};
const WORD_COLOURS: readonly (readonly [Colour, Colour])[] = [
  ["#a8261c", CREAM],
  ["#24405e", CREAM],
  ["#e2b04c", "#2b1c05"],
  ["#1f5f45", CREAM],
  ["#6b2f4a", CREAM],
  ["#f1e4c8", "#2b211a"],
];
export const wordsFace = (list: readonly string[], own: number): Wedge[] =>
  list.map((text, k) => {
    // The first and the last one are neighbours too.
    const last = k % own === own - 1 && own % WORD_COLOURS.length === 1;
    const [colour, ink] = WORD_COLOURS[
      last ? 3 : (k % own) % WORD_COLOURS.length
    ] as (typeof WORD_COLOURS)[0];
    return { text, along: true, colour, ink };
  });

/** Paints all of it as one long strip around the wheel, see `UprightFace`. */
export function paintFace(
  ctx: CanvasRenderingContext2D,
  wedges: readonly Wedge[],
  pegs: readonly number[],
): void {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const top = -DEEP / 2;
  for (const [k, wedge] of wedges.entries()) {
    const from = (pegs[k] ?? 0) * AROUND;
    const wide = (pegs[k + 1] ?? 1) * AROUND - from;
    const [x, middle] = [from - AROUND / 2, from - AROUND / 2 + wide / 2];
    ctx.fillStyle = wedge.colour;
    ctx.fillRect(x - 0.05, top, wide + 0.1, DEEP);
    // A line of brass between two of them.
    ctx.fillStyle = "#8a5f10";
    ctx.fillRect(x - 0.2, top, 0.4, DEEP);
    ctx.fillStyle = wedge.ink;
    /** One line across, as big as fits. Closer to the hub everything is pressed together, so it is painted wider. */
    const line = (text: string, deep: number, size: number, weight: number) => {
      const press = narrow(deep);
      ctx.save();
      ctx.translate(middle, top + deep);
      ctx.font = `${weight} ${size}px ${FONT}`;
      const fits = Math.min(1, (wide * press * 0.86) / Math.max(0.1, ctx.measureText(text).width));
      ctx.scale(fits / press, fits);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };
    if (wedge.along) paintAlong(ctx, wedge.text, middle, wide);
    else {
      line(wedge.text, 5.6, 5.6, 800);
      if (wedge.small) line(wedge.small, 11.6, 3.7, 700);
    }
    for (const [n, disc] of (wedge.discs ?? []).slice(0, 4).entries()) {
      const deep = 11.5 + n * 5.6;
      ctx.save();
      ctx.translate(middle, top + deep);
      ctx.scale(1 / narrow(deep), 1);
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = disc.colour;
      ctx.fill();
      ctx.lineWidth = 0.4;
      ctx.strokeStyle = "#fffaf0";
      ctx.stroke();
      ctx.fillStyle = disc.ink;
      ctx.font = `800 3.200px ${FONT}`;
      ctx.fillText(disc.text, 0, 0.1);
      ctx.restore();
    }
  }
}
/** Letter by letter, from the outside to the middle: each a bit more pressed together than the last one. */
function paintAlong(
  ctx: CanvasRenderingContext2D,
  text: string,
  middle: number,
  wide: number,
): void {
  const size = Math.min(6.4, wide * 0.52);
  ctx.font = `800 ${size}px ${FONT}`;
  const fits = Math.min(1, (DEEP - 5) / Math.max(0.1, ctx.measureText(text).width));
  let deep = 3;
  for (const letter of text) {
    const own = ctx.measureText(letter).width * fits;
    ctx.save();
    ctx.translate(middle, -DEEP / 2 + deep + own / 2);
    ctx.scale(1 / narrow(deep + own / 2), 1);
    ctx.rotate(Math.PI / 2);
    ctx.scale(fits, fits);
    ctx.fillText(letter, 0, 0);
    ctx.restore();
    deep += own;
  }
}
