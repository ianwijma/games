/**
 * What the card tables of a casino have in common: at night and in big pixels, with the chips of this house, and cards of which
 * you can read the corner from far away. What stands on each of them is in `blackjack/look.ts` and `poker/look.ts`.
 */
import { drawSuit, RANKS, rankOf, SUITS, suitOf, type TableLook } from "@games/cards";
import type { Colour, Material, Paint } from "@games/stage";

const [INK, PAPER, NIGHT] = ["#17101f", "#fbf4e4", "#120c1e"] as const;
export const GOLD = "#ffc76a";
/** Big and wide, because everything is painted in big pixels. */
const LETTERS = 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';

export const WOOD: Material = { kind: "wood", colour: "#7d4a2c", dark: "#4a2a1c" };
export const BRASS: Material = { kind: "metal", colour: GOLD, dark: "#8a5a1c" };
export const DARK: Material = { kind: "plain", colour: "#2b2140" };

/** The four chips of a house, from the lowest one: their clay, and the blocks in it. */
const CLAY: readonly (readonly [Colour, Colour])[] = [
  ["#2f86d0", "#d9ecff"],
  ["#3f9a52", "#dcf5dd"],
  ["#e2403c", "#ffe3dc"],
  ["#5a3fa0", "#ffc22e"],
];
export const clayOf = (n: number): Colour => (CLAY[n] ?? (CLAY[0] as (typeof CLAY)[0]))[0];
/** For what does not fit in those, such as the half on top of a bet. Every table has them. */
const SMALL = [25, 10, 5, 1] as const;
const GREY = ["#8f87a8", "#ece6f7"] as const;
/** Every chip that can lie there, the biggest first. */
export function valuesOf(chips: readonly number[]): number[] {
  const least = Math.min(...chips);
  return [...chips].reverse().concat(SMALL.filter((v) => v < least));
}

/** Chips lie at most so far turned here, in radians, or you have to read them upside down. */
export const STRAIGHT = 0.16;
/** What is written on a chip: thousands with a K, or it gets too small to read. */
export const chipText = (value: number): string =>
  value >= 1000 && value % 1000 === 0 ? `${value / 1000}K` : `${value}`;
/** How big those figures are, by how many there are: as wide as the chip can have. */
const FIGURES = [1.5, 1.5, 1.34, 1.02, 0.8] as const;
/** A chip of which big pixels leave something: its colour, and what it is worth from rim to rim. */
const chip =
  (value: number, [clay, blocks]: readonly [Colour, Colour]): Paint =>
  (ctx) => {
    const disc = (r: number, colour: Colour) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    };
    // A little over the edge, so the rim never mixes with nothing.
    disc(1.5, clay);
    ctx.fillStyle = blocks;
    // Above and below, where no figure lies over them.
    for (const a of [0.29, 0.5, 0.71, 1.29, 1.5, 1.71]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 1.5, a * Math.PI - 0.17, a * Math.PI + 0.17);
      ctx.fill();
    }
    disc(0.76, clay);
    const text = chipText(value);
    ctx.save();
    // Letters of one pixel high cannot be measured, so they are written a hundred times as big.
    ctx.scale(0.01, 0.01);
    ctx.font = `900 ${(FIGURES[text.length] ?? 0.7) * 100}px ${LETTERS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.lineJoin = "round";
    const box = ctx.measureText(text);
    const y = (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 26;
    ctx.strokeText(text, 0, y);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, 0, y);
    ctx.restore();
  };

/** A ring on the cloth, `r` centimetres wide. */
export const ring =
  (r: number): Paint =>
  (ctx) => {
    ctx.strokeStyle = "rgb(255 224 138 / 0.75)";
    ctx.lineWidth = 0.42;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  };

/** A card with big signs in its corner: in a hand that is all you see of it. */
const face =
  (card: number): Paint =>
  (ctx) => {
    const [rank, suit] = [RANKS[rankOf(card)] ?? "A", SUITS[suitOf(card)] ?? "spades"];
    ctx.strokeStyle = "#c9bb98";
    ctx.lineWidth = 2.4;
    ctx.strokeRect(-30.3, -42.8, 60.6, 85.6);
    ctx.fillStyle = suit === "hearts" || suit === "diamonds" ? "#d2322d" : INK;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    for (const turn of [0, Math.PI]) {
      ctx.save();
      ctx.rotate(turn);
      // Two figures are as wide as one is, or they go over the edge.
      ctx.font = `900 ${rank.length > 1 ? 23 : 30}px ${LETTERS}`;
      ctx.fillText(rank, rank.length > 1 ? -16 : -18, -18);
      ctx.restore();
    }
    drawSuit(ctx, suit, 5, 2, 38);
  };
const back: Paint = (ctx) => {
  ctx.fillStyle = "#4a2f86";
  ctx.fillRect(-28.5, -41, 57, 82);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.strokeRect(-23, -35.5, 46, 71);
  ctx.fillStyle = GOLD;
  ctx.font = `900 40px ${LETTERS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("$", 0, 2);
};

/** How big a pixel is with the usual graphics, in those of the page. */
const PIXEL = 2;

/** `pixel`: how big a pixel is, in times the usual size: see `draw/detail.ts`. */
export function casinoLook(chips: readonly number[], pixel = 1): TableLook {
  return {
    ...{ face, back, paper: PAPER, dots: 160 },
    chips: Object.fromEntries(
      valuesOf(chips).map((value) => {
        return [value, chip(value, CLAY[chips.indexOf(value)] ?? GREY)];
      }),
    ),
    cup: { colour: GOLD, dark: "#8a5a1c" },
    room: NIGHT,
    light: {
      from: [-0.3, 1, -0.3],
      ...{ sun: "#ffe9c8", strength: 0.86, sky: "#c9b8ff", ground: "#4a3668", around: 0.46 },
    },
    // On a panel that is wider than it is high it looks more from the front, or the table gets small.
    view: { tilt: [47, 68], wide: 0.24 },
    pixels: { size: PIXEL * pixel, steps: 24, line: INK },
  };
}
