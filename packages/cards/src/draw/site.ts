/**
 * The card table of the site: felt in a rail of wood, with a line of brass, in the light of one lamp. A
 * game takes it as it is, with its own colour of felt, and puts on it what it needs.
 */
import type { Colour, Material, Paint, Part, Point } from "@games/stage";
import { plainChip, plainFace } from "./faces";
import type { TableLook } from "./look";

const [INK, PAPER, CREAM] = ["#2b211a", "#f7f0e1", "#fffaf0"] as const;
export const DISPLAY =
  '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';

/** What a chip of this value looks like: its clay, and the blocks in it. As in the coin pusher. */
export const CLAY: Readonly<Record<number, readonly [Colour, Colour]>> = {
  1: ["#3f8fd9", CREAM],
  5: ["#e2574c", CREAM],
  25: ["#9a68d1", CREAM],
  100: ["#2a2220", "#e0ab45"],
  500: ["#e0ab45", CREAM],
};

const WOOD: Material = { kind: "wood", colour: "#94623a", dark: "#5a371e" };
export const BRASS: Material = { kind: "metal", colour: "#f0c56a", dark: "#8a5f10" };

/** Half as wide as the table is, with its rail. On a phone that stands up you do not see the sides. */
const HALF = 27;

/**
 * From the far side to yours. In front the rail is broad: that is what your buttons lie on. `deep` is how far
 * it goes on there: as far as the highest bar with buttons that the game has.
 */
export function siteTable(
  felt: { colour: Colour; dark: Colour },
  { back, front, deep = 30 }: { back: number; front: number; deep?: number },
): { parts: Part[]; reach: { from: Point; to: Point } } {
  const rail = 1.7;
  const side = (x: number): Part => ({
    from: [x - rail, -2, back - 1],
    to: [x + rail, 2.4, front + 1],
    ...{ round: 1.6, material: { ...WOOD, along: "z" } },
  });
  return {
    parts: [
      {
        from: [-HALF, -3, back],
        to: [HALF, 0, front],
        ...{ round: 0, material: { kind: "felt", ...felt } },
      },
      { from: [-HALF, -2, back - 3], to: [HALF, 2.6, back + 0.6], round: 1.6, material: WOOD },
      {
        from: [-HALF - rail, -2, front - 0.6],
        to: [HALF + rail, 2.6, front + deep],
        ...{ round: 1.6, material: WOOD },
      },
      side(-HALF),
      side(HALF),
      { from: [-HALF, 0, back + 0.7], to: [HALF, 0.12, back + 1], round: 0.05, material: BRASS },
      { from: [-HALF, 0, front - 1], to: [HALF, 0.12, front - 0.7], round: 0.05, material: BRASS },
    ],
    reach: { from: [-HALF - 3, -3, back - 4], to: [HALF + 3, 14, front + 8] },
  };
}

/** A double line on the felt, where chips go. */
export const feltRing =
  (r: number): Paint =>
  (ctx) => {
    ctx.strokeStyle = "rgb(255 250 240 / 0.42)";
    ctx.lineWidth = 0.14;
    for (const each of [r, r + 0.42]) {
      ctx.beginPath();
      ctx.arc(0, 0, each, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 0.07;
    }
  };

export function siteLook(cardBack: Paint): TableLook {
  const style = { black: "#241d19", red: "#c8322b", font: DISPLAY } as const;
  return {
    face: (card) => plainFace(card, style),
    back: cardBack,
    paper: CREAM,
    chips: Object.fromEntries(
      Object.entries(CLAY).map(([value, clay]) => [
        value,
        plainChip(Number(value), clay, { paper: PAPER, ink: INK, font: DISPLAY }),
      ]),
    ),
    room: "#1a1411",
    light: {
      from: [-0.3, 1, -0.34],
      ...{ sun: "#fff4e2", strength: 0.8, sky: "#fff1dc", ground: "#6b5a48", around: 0.42 },
    },
    view: { tilt: [56, 70], wide: 0.24 },
  };
}
