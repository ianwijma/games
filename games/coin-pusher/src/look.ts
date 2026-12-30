import type { Facts, Look, Paint, Sign } from "@games/chip-pusher";
import { cabinet, heights, outline, towerPlaces } from "./cabinet";
import { cardOf, GIFT_CARD, LANE, type Suit, TOWER, VALUES } from "./game";
import { slotsOf } from "./hand";
import { isOn, lanesOf, type Setup } from "./setup";

const INK = "#2b211a";
const PAPER = "#f7f0e1";
const CREAM = "#fffaf0";
const DISPLAY = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const PLAIN = '"Nunito", ui-rounded, "SF Pro Rounded", system-ui, "Segoe UI", sans-serif';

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

/** On every lane how many lamps it lights. On one that is dark you hardly see it. */
const laneSign = (f: Facts, { y, z, lean }: NonNullable<Facts["pins"]>): Sign => ({
  at: [0, y + 0.67, z + 0.05],
  width: f.halfWidth * 2,
  height: 1.1,
  faces: "front",
  turn: { at: [0, y, z], back: lean },
  paint: (ctx) => {
    ctx.fillStyle = "#0f2a1e";
    ctx.font = `900 1.05px ${PLAIN}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const { from, to } of lanesOf(f)) ctx.fillText(`+${LANE}`, (from + to) / 2, 0.04);
  },
});

/** The place where a tower comes up: a ring of brass, let into the cloth. */
const RING = 4.7;
const towerRing = ({ x, z }: NonNullable<Facts["lift"]>): Sign => ({
  at: [x, 0.02, z],
  width: RING * 2 + 0.2,
  height: RING * 2 + 0.2,
  faces: "up",
  sharp: 32,
  paint: (ctx) => {
    const wide = 0.32;
    ctx.beginPath();
    ctx.arc(0, 0, RING, 0, Math.PI * 2);
    ctx.arc(0, 0, RING - wide, 0, Math.PI * 2, true);
    ctx.fillStyle = "#d9a441";
    ctx.fill();
    ctx.lineWidth = 0.06;
    ctx.strokeStyle = "#7c5514";
    for (const r of [RING, RING - wide]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  },
});

/** Beside the three cards on the board in front. */
const towerWord = (f: Facts): Sign => {
  const { y, z, word } = towerPlaces(f);
  return {
    at: [word, y + 0.02, z],
    width: 6.4,
    height: 1.8,
    faces: "up",
    sharp: 40,
    paint: (ctx) => {
      ctx.fillStyle = "#f3dcae";
      label(ctx, "TOWER", 0.05, 1.25, 0.16);
    },
  };
};

/** The five places for the cards of a full house, with the words beside them. In centimetres. */
const PLACE = { wide: 2.15, high: 3, air: 0.35 };
const paintHand =
  (hand: () => readonly number[], lamps: boolean): Paint =>
  (ctx) => {
    const step = PLACE.wide + PLACE.air;
    ctx.fillStyle = "#a9d3bf";
    const words = (x: number, first: string, second: string) => {
      ctx.save();
      ctx.translate(x, 0);
      label(ctx, first, -0.7, 0.92, 0.1);
      label(ctx, second, 0.7, 0.92, 0.1);
      ctx.restore();
    };
    if (lamps) words(-11.4, "ALL LAMPS ON:", "A CARD DROPS");
    words(11.4, `${TOWER.cards} CARDS OFF:`, "A TOWER");
    for (const [i, slot] of slotsOf(hand()).entries()) {
      ctx.save();
      // A little more air between the three and the two.
      ctx.translate((i - 2) * step + (i < 3 ? -0.2 : 0.2), 0);
      ctx.beginPath();
      ctx.roundRect(-PLACE.wide / 2, -PLACE.high / 2, PLACE.wide, PLACE.high, 0.24);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if ("tag" in slot) {
        const { rank, suit } = cardOf(slot.tag);
        ctx.fillStyle = CREAM;
        ctx.fill();
        ctx.fillStyle = suit === "hearts" || suit === "diamonds" ? "#c8322b" : "#1c1715";
        ctx.font = `900 ${rank === "10" ? 1.4 : 1.65}px ${DISPLAY}`;
        ctx.fillText(rank, 0, -0.5);
        drawSuit(ctx, suit, 0, 0.8, 0.95);
      } else {
        ctx.fillStyle = "rgb(0 0 0 / 0.28)";
        ctx.fill();
        ctx.lineWidth = 0.1;
        ctx.strokeStyle = "#e0ab45";
        ctx.setLineDash([0.36, 0.24]);
        ctx.stroke();
        paintNeeds(ctx, slot.needs);
      }
      ctx.restore();
    }
  };

/** The ranks that would do here: one is large, up to four are small, and for more any pair is good. */
function paintNeeds(ctx: CanvasRenderingContext2D, needs: readonly string[]) {
  ctx.fillStyle = "#f3c768";
  if (needs.length === 0 || needs.length > 4) return;
  const wide = needs.length > 1 ? 0.48 : 0;
  const size = needs.length > 1 ? 1 : 1.55;
  ctx.font = `900 ${size}px ${DISPLAY}`;
  for (const [i, rank] of needs.entries()) {
    const row = needs.length > 2 ? Math.floor(i / 2) - 0.5 : 0;
    ctx.fillText(rank, (i % 2) * wide * 2 - wide, row * 1.25 + 0.06);
  }
}

/** What is printed on the machine: how much is in the jackpot, and the cards you won. */
export function signs(
  f: Facts,
  setup: Setup,
  jackpot: () => number,
  hand: () => readonly number[],
): Record<string, Sign> {
  const { plate, line, card, back } = heights(f, setup);
  // Everything on the plate goes with its size.
  const s = plate.height / 5.4;
  return {
    ...(f.pins && setup.lane && setup.lamps && { lanes: laneSign(f, f.pins) }),
    ...(f.lift && { ring: towerRing(f.lift), word: towerWord(f) }),
    ...(setup.lamps && {
      card: {
        at: [0, card.y, back - 0.42],
        width: card.width,
        height: card.height,
        faces: "front",
        sharp: 40,
        paint: paintSmallCard(card),
      } satisfies Sign,
    }),
    jackpot: {
      at: [0, plate.y, back - 0.17],
      width: plate.width - 0.6,
      height: plate.height - 0.2,
      faces: "front",
      paint: (ctx) => {
        ctx.fillStyle = "#3a2a10";
        label(ctx, "JACKPOT", -1.55 * s, 1.1 * s, 0.42 * s);
        ctx.font = `800 ${3.3 * s}px ui-monospace, "SF Mono", Menlo, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(jackpot().toLocaleString("en"), 0, 0.9 * s);
      },
    },
    // The same place: with the board for your cards, the words stand beside those.
    [isOn(setup, "hand") ? "hand" : "how"]: {
      at: [0, line, back - 0.67],
      width: isOn(setup, "hand") ? 33.4 : 28,
      height: 3.2,
      faces: "front",
      paint: isOn(setup, "hand") ? paintHand(hand, setup.lamps) : paintHow(setup),
    },
  };
}

const paintHow =
  (setup: Setup): Paint =>
  (ctx) => {
    ctx.fillStyle = "#a9d3bf";
    const win = setup.towers
      ? `${TOWER.cards} CARDS OVER THE EDGE: A TOWER`
      : "PUSH A CARD OVER THE EDGE TO WIN IT";
    if (!setup.lamps) return label(ctx, win, 0, 0.92, 0.12);
    label(ctx, "ALL LAMPS ON: A CARD DROPS", -0.75, 0.98, 0.12);
    label(ctx, setup.towers ? win : "PUSH IT OFF FOR THE JACKPOT", 0.75, 0.98, 0.12);
  };

/** The gold token: a star, and an edge like that of a coin. In a circle with radius 1. */
const paintToken: Paint = (ctx) => {
  const round = (r: number, colour: string) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
  };
  round(1.4, "#f0b429");
  round(0.84, "#a8730f");
  round(0.76, "#ffd75e");
  ctx.fillStyle = "#a8730f";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const [r, a] = [i % 2 ? 0.25 : 0.6, (i * Math.PI) / 5];
    ctx.lineTo(r * Math.sin(a), -r * Math.cos(a));
  }
  ctx.fill();
};

/** The eight parts of the wheel, in turns. As on the wheel itself (`coin-pusher.css`). */
export const WEDGES = ["#24507a", "#7b2d26"] as const;
/** A gift card: red paper, and the wheel it is for. In millimetres. */
const paintGiftCard: Paint = (ctx) => {
  ctx.fillStyle = "#c8322b";
  ctx.fillRect(-40, -50, 80, 100);
  ctx.strokeStyle = "#ffe2a6";
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-27, -39.5, 54, 79);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = WEDGES[i % 2] as string;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 22, (i * Math.PI) / 4, ((i + 1) * Math.PI) / 4);
    ctx.fill();
  }
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#ffd75e";
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#ffd75e";
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-4.5, s * 31);
    ctx.lineTo(4.5, s * 31);
    ctx.lineTo(0, s * 23);
    ctx.fill();
  }
};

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

/** A card so small that only its heart is left. */
const paintSmallCard =
  ({ width, height }: { width: number; height: number }): Paint =>
  (ctx) => {
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.roundRect(-width / 2, -height / 2, width, height, 0.26);
    ctx.fill();
    ctx.fillStyle = "#c8322b";
    drawSuit(ctx, "hearts", 0, 0, 1.6);
  };

/** The present on a tower: red paper, and a ribbon that goes all around it. In millimetres. */
const [PAPER_RED, RIBBON] = ["#c8322b", "#ffe2a6"] as const;
const presentSide: Paint = (ctx) => {
  ctx.fillStyle = PAPER_RED;
  ctx.fillRect(-60, -60, 120, 120);
  ctx.fillStyle = RIBBON;
  ctx.fillRect(-4, -60, 8, 120);
};
const presentTop: Paint = (ctx) => {
  presentSide(ctx);
  ctx.fillRect(-60, -4, 120, 8);
  // The bow.
  ctx.fillStyle = "#fff4d6";
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(x * 7, y * 7, 8, 4.2, x * y * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#e0ab45";
  ctx.beginPath();
  ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
  ctx.fill();
};

export function siteLook(options: {
  setup: Setup;
  jackpot: () => number;
  /** The cards you won since the last full house. */
  hand: () => readonly number[];
  cardBack: Paint;
}): Look {
  return {
    parts: (f) => cabinet(f, options.setup),
    signs: (f) => signs(f, options.setup, options.jackpot, options.hand),
    // By their tags, and the token comes after the values.
    chips: [...VALUES.map(paintChip), paintToken],
    card: {
      face: (tag) => (tag === GIFT_CARD ? paintGiftCard : paintCard(tag)),
      back: options.cardBack,
      edge: CREAM,
    },
    prizes: [
      {
        face: () => presentTop,
        back: presentSide,
        edge: PAPER_RED,
        sides: { long: presentSide, short: presentSide },
      },
    ],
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
    view: { tilt: [48, 62], wide: 0.24, show: (f) => outline(f, options.setup) },
  };
}
