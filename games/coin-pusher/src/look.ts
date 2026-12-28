import type { Colour, Facts, Look, Material, Paint, Part, Point, Sign } from "@games/chip-pusher";
import { cardOf, type Suit, VALUES } from "./game";

/** The table of the site, standing up: its felt, wood and brass (`packages/react/src/table.css`). */
const FELT: Colour = "#1f6b4a";
const FELT_DARK: Colour = "#154a34";
const RAIL: Material = { kind: "wood", colour: "#94623a", dark: "#5c391f" };
const DARK: Material = { kind: "wood", colour: "#7a4e2c", dark: "#442a17", along: "z" };
const BRASS: Material = { kind: "metal", colour: "#e9b550", dark: "#a87619" };
const felt: Material = { kind: "felt", colour: FELT, dark: FELT_DARK };
const HOLE: Material = { kind: "plain", colour: "#1a1411" };
const INK = "#2b211a";
const PAPER = "#f7f0e1";
const CREAM = "#fffaf0";
const DISPLAY = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const PLAIN = '"Nunito", ui-rounded, "SF Pro Rounded", system-ui, "Segoe UI", sans-serif';

/** How far the cabinet goes on beside the table, and the gap in it. */
const RIM = 3.6;
const GAP = 2.6;
const TOP = 25;

function parts(f: Facts): Part[] {
  const [w, out] = [f.halfWidth, f.halfWidth + RIM];
  const tray = f.tray ?? { floor: -9, deep: 12, wall: 0.6 };
  const board = f.front + tray.deep;
  const all: Part[] = [
    { from: [-w, -2.2, f.back - 2], to: [w, 0, f.front], round: 0.12, material: felt },
    // The brass edge you win over, and the dark under it.
    {
      from: [-w, -1.7, f.front - 0.3],
      to: [w, -0.1, f.front + 0.22],
      round: 0.12,
      material: BRASS,
    },
    { from: [-w, tray.floor, f.front - 1.2], to: [w, -1.5, f.front - 0.05], material: HOLE },
    // The shelf has a wooden front, as the rail around the table on the site.
    {
      from: [0.02 - w, 0.02, f.back - f.front],
      to: [w - 0.02, f.shelfTop, -0.45],
      round: 0.08,
      material: felt,
      moves: "shelf",
    },
    {
      from: [0.02 - w, 0.02, -0.6],
      to: [w - 0.02, f.shelfTop + 0.01, 0],
      round: 0.18,
      material: RAIL,
      moves: "shelf",
    },
    // The back, with the brass strip that holds the chips while the shelf goes back.
    {
      from: [-out, tray.floor, f.back - 4],
      to: [out, TOP, f.back - 0.9],
      round: 1.3,
      material: RAIL,
    },
    {
      from: [1.9 - out, 4.4, f.back - 1.2],
      to: [out - 1.9, TOP - 1.9, f.back - 0.7],
      round: 0.24,
      material: felt,
    },
    {
      from: [-w, f.shelfTop + 0.06, f.back - 1.2],
      to: [w, 4, f.back - 0.02],
      round: 0.2,
      material: BRASS,
    },
    // The plate with the jackpot.
    {
      from: [-7.4, 17.1, f.back - 0.9],
      to: [7.4, 22.5, f.back - 0.2],
      round: 0.34,
      material: BRASS,
    },
    // The rail with the slot you aim.
    {
      from: [2 - w, 12.4, f.back + 0.3],
      to: [w - 2, 13.2, f.back + 1.1],
      round: 0.38,
      material: BRASS,
    },
    {
      from: [-1.75, 11.1, f.back + 0.1],
      to: [1.75, 14.5, f.back + 4],
      round: 0.5,
      material: { ...RAIL, along: "x" },
      moves: "slot",
    },
    // The tray, and the board in front of it.
    { from: [-w, tray.floor - 2, f.front - 1], to: [w, tray.floor, board + 1], material: felt },
    {
      from: [-out, tray.floor - 9, board - 0.1],
      to: [out, -3.4, board + 3],
      round: 0.9,
      material: RAIL,
    },
  ];
  for (const s of [-1, 1]) {
    const side = (a: number, b: number): [number, number] =>
      s < 0 ? [-Math.max(a, b), -Math.min(a, b)] : [Math.min(a, b), Math.max(a, b)];
    const [inner, outer] = side(w, out);
    const [gapIn, gapOut] = side(w + GAP, out);
    const [wallIn, wallOut] = side(w, w + tray.wall);
    const [holeIn, holeOut] = side(w, w + GAP);
    all.push(
      {
        from: [inner, tray.floor, f.back - 2],
        to: [outer, 6.5, f.wallEnd],
        round: 1.2,
        material: DARK,
      },
      // Beyond the gap the side goes on, lower. What falls in between is lost.
      {
        from: [gapIn, tray.floor - 2, f.wallEnd - 1],
        to: [gapOut, 1.4, board + 1],
        round: 0.45,
        material: DARK,
      },
      {
        from: [holeIn, tray.floor - 1, f.wallEnd - 1],
        to: [holeOut, tray.floor + 0.6, board],
        material: HOLE,
      },
      {
        from: [wallIn, tray.floor, f.front - 0.1],
        to: [wallOut, -2.4, board],
        round: 0.2,
        material: DARK,
      },
    );
  }
  return all;
}

const label = (
  ctx: CanvasRenderingContext2D,
  text: string,
  y: number,
  size: number,
  gap: number,
) => {
  ctx.font = `800 ${size}px ${PLAIN}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // Not `letterSpacing`: Safari does not have it on a canvas.
  const all = [...text];
  const wide = all.map((c) => ctx.measureText(c).width + gap);
  let x = -(wide.reduce((a, b) => a + b, 0) - gap) / 2;
  for (const [i, c] of all.entries()) {
    const own = wide[i] as number;
    ctx.fillText(c, x + (own - gap) / 2, y);
    x += own;
  }
};

/** What is printed on the machine. `jackpot` says how much is in it. */
export function signs(jackpot: () => number): (f: Facts) => Record<string, Sign> {
  return (f) => ({
    jackpot: {
      at: [0, 19.8, f.back - 0.17],
      width: 14,
      height: 5.2,
      faces: "front",
      paint: (ctx) => {
        ctx.fillStyle = "#3a2a10";
        label(ctx, "JACKPOT", -1.55, 1.1, 0.42);
        ctx.font = `800 3.3px ui-monospace, "SF Mono", Menlo, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(jackpot().toLocaleString("en"), 0, 0.9);
      },
    },
    how: {
      at: [0, 15.75, f.back - 0.67],
      width: 28,
      height: 2,
      faces: "front",
      paint: (ctx) => {
        ctx.fillStyle = "#a9d3bf";
        label(ctx, "PUSH A CARD OVER THE EDGE TO WIN IT", 0, 0.92, 0.12);
      },
    },
  });
}

/** What a chip of this value looks like: its clay, and the blocks in it. */
const CLAY: Record<(typeof VALUES)[number], [clay: string, blocks: string]> = {
  1: ["#3f8fd9", CREAM],
  5: ["#e2574c", CREAM],
  25: ["#9a68d1", CREAM],
  100: ["#2a2220", "#e0ab45"],
  500: ["#e0ab45", CREAM],
};

export function paintChip(value: (typeof VALUES)[number]): Paint {
  const [clay, blocks] = CLAY[value];
  return (ctx) => {
    const round = (r: number) => {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    };
    ctx.fillStyle = clay;
    // A little over the edge, so the rim never mixes with nothing.
    round(1.4);
    ctx.fillStyle = blocks;
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 1.4, a - 0.22, a + 0.22);
      ctx.fill();
    }
    round(0.67);
    ctx.fillStyle = PAPER;
    round(0.6);
    ctx.fillStyle = INK;
    const text = String(value);
    ctx.font = `900 ${[0.86, 0.7, 0.5][text.length - 1]}px ${DISPLAY}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    // The middle of the figures, not of the line they stand on.
    const box = ctx.measureText(text);
    ctx.fillText(text, 0, (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
  };
}

/** A suit as a shape: letters would come out as emoji on some phones. In a box of 2 by 2. */
function drawSuit(ctx: CanvasRenderingContext2D, suit: Suit, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 2, size / 2);
  ctx.beginPath();
  if (suit === "diamonds") {
    ctx.moveTo(0, -1);
    ctx.quadraticCurveTo(0.35, -0.42, 0.76, 0);
    ctx.quadraticCurveTo(0.35, 0.42, 0, 1);
    ctx.quadraticCurveTo(-0.35, 0.42, -0.76, 0);
    ctx.quadraticCurveTo(-0.35, -0.42, 0, -1);
  } else if (suit === "clubs") {
    for (const [cx, cy] of [
      [0, -0.52],
      [-0.48, 0.16],
      [0.48, 0.16],
    ] as const) {
      ctx.moveTo(cx + 0.44, cy);
      ctx.arc(cx, cy, 0.44, 0, Math.PI * 2);
    }
    ctx.rect(-0.16, -0.2, 0.32, 0.5);
  } else {
    // A heart, and upside down it is a spade.
    if (suit === "spades") ctx.scale(1, -1);
    const up = suit === "spades" ? -0.18 : 0;
    ctx.moveTo(0, 0.95 + up * 0.3);
    ctx.bezierCurveTo(-0.35, 0.45, -0.98, 0.12, -0.96, -0.42);
    ctx.bezierCurveTo(-0.94, -0.92, -0.28, -1.02, 0, -0.5);
    ctx.bezierCurveTo(0.28, -1.02, 0.94, -0.92, 0.96, -0.42);
    ctx.bezierCurveTo(0.98, 0.12, 0.35, 0.45, 0, 0.95 + up * 0.3);
    if (suit === "spades") ctx.scale(1, -1);
  }
  ctx.fill();
  if (suit === "spades" || suit === "clubs") {
    ctx.beginPath();
    ctx.moveTo(0, 0.2);
    ctx.quadraticCurveTo(-0.06, 0.8, -0.38, 0.98);
    ctx.lineTo(0.38, 0.98);
    ctx.quadraticCurveTo(0.06, 0.8, 0, 0.2);
    ctx.fill();
  }
  ctx.restore();
}

/** Where the figures of a number card stand: columns -1, 0, 1 and rows from -1 (top) to 1. */
const PIPS: Record<string, readonly (readonly [number, number])[]> = {
  "2": [
    [0, -1],
    [0, 1],
  ],
  "3": [
    [0, -1],
    [0, 0],
    [0, 1],
  ],
};
const corners = (rows: readonly number[]) =>
  rows.flatMap((y) => [[-1, y] as const, [1, y] as const]);
PIPS["4"] = corners([-1, 1]);
PIPS["5"] = [...corners([-1, 1]), [0, 0]];
PIPS["6"] = corners([-1, 0, 1]);
PIPS["7"] = [...corners([-1, 0, 1]), [0, -0.5]];
PIPS["8"] = [...corners([-1, 0, 1]), [0, -0.5], [0, 0.5]];
PIPS["9"] = [...corners([-1, -0.33, 0.33, 1]), [0, 0]];
PIPS["10"] = [...corners([-1, -0.33, 0.33, 1]), [0, -0.66], [0, 0.66]];

export function paintCard(tag: number): Paint {
  const { rank, suit } = cardOf(tag);
  return (ctx) => {
    ctx.fillStyle = suit === "hearts" || suit === "diamonds" ? "#c8322b" : "#1c1715";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const turn of [0, Math.PI]) {
      ctx.save();
      ctx.rotate(turn);
      ctx.font = `900 ${rank === "10" ? 12 : 14}px ${DISPLAY}`;
      ctx.fillText(rank, -24, -34.5);
      drawSuit(ctx, suit, -24, -22.5, 9);
      ctx.restore();
    }
    const pips = PIPS[rank];
    if (pips) {
      for (const [x, y] of pips) {
        ctx.save();
        ctx.translate(x * 11, y * 26);
        if (y > 0) ctx.rotate(Math.PI);
        drawSuit(ctx, suit, 0, 0, 15);
        ctx.restore();
      }
    } else if (rank === "A") {
      drawSuit(ctx, suit, 0, 0, 46);
    } else {
      ctx.font = `900 44px ${DISPLAY}`;
      ctx.fillText(rank, 0, -8);
      drawSuit(ctx, suit, 0, 24, 19);
    }
  };
}

/** What has to be in the picture: the plate at the top, both sides, and the board in front. */
function show(f: Facts): Point[] {
  const out = f.halfWidth + RIM;
  const board = f.front + (f.tray?.deep ?? 0);
  return [
    [-out, TOP + 0.4, f.back - 1],
    [out, TOP + 0.4, f.back - 1],
    [-out - 0.1, 6.5, f.wallEnd],
    [out + 0.1, 6.5, f.wallEnd],
    [0, -3.4, board + 3],
  ];
}

export function siteLook(options: { jackpot: () => number; cardBack: Paint }): Look {
  return {
    parts,
    signs: signs(options.jackpot),
    chips: VALUES.map(paintChip),
    card: paintCard,
    cardBack: options.cardBack,
    cardEdge: CREAM,
    room: "#1a1411",
    light: {
      from: [-0.28, 1, 0.42],
      sun: "#fff4e2",
      strength: 0.78,
      sky: "#fff1dc",
      ground: "#6b5a48",
      around: 0.42,
    },
    // Far away with a long lens: the back is not much wider than the table, so the table is large.
    view: { tilt: [48, 62], wide: 0.24, show },
  };
}
