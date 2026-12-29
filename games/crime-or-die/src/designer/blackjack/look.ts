/**
 * The blackjack table of a casino, as the game on the site has it, but at night and in big pixels: cloth, wood and brass, the
 * chips of this house, and cards of which you can read the corner from far away.
 */
import {
  CHIP,
  drawSuit,
  lie,
  type Places,
  RANKS,
  rankOf,
  type Shown,
  SUITS,
  suitOf,
  type TableLook,
  type TableScenery,
} from "@games/cards";
import type { Colour, Material, Paint, Part, Point, Sign } from "@games/stage";

const [INK, PAPER, GOLD, NIGHT] = ["#17101f", "#fbf4e4", "#ffc76a", "#120c1e"] as const;
/** Big and wide, because everything is painted in big pixels. */
const LETTERS = 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';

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

const FELT: Material = { kind: "felt", colour: "#1f7a5c", dark: "#124534" };
const WOOD: Material = { kind: "wood", colour: "#7d4a2c", dark: "#4a2a1c" };
const BRASS: Material = { kind: "metal", colour: GOLD, dark: "#8a5a1c" };
const DARK: Material = { kind: "plain", colour: "#2b2140" };

const HALF = 27;
const [BACK, FRONT] = [-31, 28] as const;
const RACK = { z: -25.4, size: 0.86, apart: 3.7 } as const;
const column = (k: number, of: number) => (k - (of - 1) / 2) * RACK.apart;
/** How many chips stand in a column. A casino never runs out. */
const FULL = [8, 11, 14, 12, 9, 6] as const;
/** The chips in front of the dealer. */
export function rackOf(chips: readonly number[]): Shown[] {
  return FULL.flatMap((many, k) =>
    Array.from({ length: many }, (_, n): Shown => {
      const spot = {
        x: column(k, FULL.length) + Math.sin(k * 5 + n * 2.3) * 0.05,
        ...{ z: RACK.z, y: 0.35 + n * CHIP.thick * RACK.size, size: RACK.size },
      };
      const pose = { ...lie(spot), turn: Math.sin(k * 7 + n * 3.1) * STRAIGHT };
      return { id: `rack${k}.${n}`, kind: "chip", face: chips[k % chips.length] ?? 1, pose };
    }),
  );
}

function parts(): Part[] {
  const wide = column(FULL.length - 1, FULL.length) + 2.3;
  const rail = (x: number): Part => ({
    from: [x - 1.7, -2, BACK - 1],
    to: [x + 1.7, 2.4, FRONT + 1],
    ...{ round: 1.2, material: { ...WOOD, along: "z" } },
  });
  return [
    { from: [-HALF, -3, BACK], to: [HALF, 0, FRONT], round: 0, material: FELT },
    { from: [-HALF, -2, BACK - 3], to: [HALF, 2.6, BACK + 0.6], round: 1.2, material: WOOD },
    { from: [-HALF, -2, FRONT - 0.6], to: [HALF, 2.6, FRONT + 9], round: 1.2, material: WOOD },
    ...[rail(-HALF), rail(HALF)],
    { from: [-HALF, 0, FRONT - 1.2], to: [HALF, 0.2, FRONT - 0.7], round: 0.05, material: BRASS },
    // The rack of the dealer.
    { from: [-wide, 0, RACK.z - 2.3], to: [wide, 0.35, RACK.z + 2.3], round: 0, material: DARK },
    ...[-2.4, 2.4].map(
      (z): Part => ({
        from: [-wide - 0.3, 0, RACK.z + z - 0.25],
        to: [wide + 0.3, 1, RACK.z + z + 0.25],
        ...{ round: 0.1, material: BRASS },
      }),
    ),
    // The shoe that the cards come out of, and the box where they go.
    { from: [12.4, 0, -28.5], to: [20.4, 4, -21.2], round: 0.3, material: DARK },
    { from: [12.2, 0, -21.6], to: [20.6, 1.4, -20.9], round: 0.1, material: BRASS },
    { from: [-19.6, 0, -28.4], to: [-12.6, 0.5, -19.2], round: 0.1, material: DARK },
  ];
}

/** A ring where the chips go. */
const ring =
  (r: number): Paint =>
  (ctx) => {
    ctx.strokeStyle = "rgb(255 224 138 / 0.75)";
    ctx.lineWidth = 0.42;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  };
function signs(places: Places, seats: readonly number[]): Record<string, Sign> {
  return Object.fromEntries(
    seats.map((seat): [string, Sign] => {
      const { x, z, size = 1 } = places.bet(seat, 0, 1);
      const wide = 2.7 * size * 2 + 1.4;
      const at = [x, 0.03, z] as const;
      return [
        `bet${seat}`,
        { at, width: wide, height: wide, faces: "up", paint: ring(2.7 * size) },
      ];
    }),
  );
}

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

/** What stands on the table for these seats, and what of it has to be in the picture. */
export function casinoScenery(
  places: Places,
  _own: number | null,
  seats: readonly number[],
): TableScenery {
  const show: Point[] = [
    [-15.5, 0, 25],
    [15.5, 0, 25],
    // Up to the highest chip in the rack.
    [-15.5, 5, -27.4],
    [15.5, 5, -27.4],
  ];
  const { z } = places.dealer(0, 2);
  return {
    ...{ parts: parts(), signs: signs(places, seats), show },
    close: [
      [-11, 0, z + 14],
      [11, 0, z + 14],
      [-10, 0, z - 9],
      [10, 0, z - 9],
    ],
    reach: { from: [-HALF - 3, -3, BACK - 4], to: [HALF + 3, 14, FRONT + 8] },
  };
}
