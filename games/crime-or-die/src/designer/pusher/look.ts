/** What is painted on the coin pusher: coins, chips, cards, the things on them, and every sign. See `street.ts` for its boxes. */
import type { Facts, FlatLook, Look, Paint, Sign } from "@games/chip-pusher";
import { RANKS, rankOf, suitOf } from "../../casino/cards";
import type { PrizeId } from "../../casino/prizes";
import { LIT, VALUES } from "../../casino/pusher";
import type { Machine } from "../../casino/pusherview";
import { BOXES, whatOf, windowsOf } from "./push";
import { outline, sky, street } from "./street";

const [INK, PAPER, GOLD, NIGHT] = ["#17101f", "#f7f0e1", "#ffc76a", "#221a31"] as const;
/** Big and wide, because everything is painted in big pixels. */
const LETTERS = 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';

type Ctx = CanvasRenderingContext2D;
const write = (ctx: Ctx, text: string, x: number, y: number, size: number, colour: string) => {
  ctx.fillStyle = colour;
  ctx.font = `900 ${size}px ${LETTERS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
};
const disc = (ctx: Ctx, r: number, colour: string) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
};

/** A gold coin with a crown on it. */
const coin: Paint = (ctx) => {
  // A little over the edge, so the rim never mixes with nothing.
  disc(ctx, 1.4, "#e09a2a");
  disc(ctx, 0.86, "#ffcf4a");
  ctx.fillStyle = "#b9761c";
  ctx.beginPath();
  ctx.moveTo(-0.5, 0.36);
  for (const [x, y] of [
    [-0.56, -0.3],
    [-0.24, 0],
    [0, -0.46],
    [0.24, 0],
    [0.56, -0.3],
    [0.5, 0.36],
  ] as const) {
    ctx.lineTo(x, y);
  }
  ctx.fill();
};

/** The clay of a chip, the blocks in it, and its middle. The colour says what it is worth: a number is too small for this. */
export const CLAY = [
  ["#2f86d0", "#d9ecff", "#1f5f9c"],
  ["#3f9a52", "#dcf5dd", "#2a6e3a"],
  ["#e2403c", "#ffe3dc", "#a32a2c"],
  ["#30264a", "#c9b8ff", "#17101f"],
  ["#ffc22e", "#fff6d8", "#b9761c"],
] as const;
const chip =
  (value: number): Paint =>
  (ctx) => {
    const [clay, blocks, middle] = CLAY[value] ?? CLAY[0];
    disc(ctx, 1.4, clay);
    ctx.fillStyle = blocks;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 1.4, a - 0.26, a + 0.26);
      ctx.fill();
    }
    disc(ctx, 0.72, clay);
    disc(ctx, 0.46, middle);
  };

/** In the order of `SUITS`, as shapes in a box of 2 by 2: letters would come out as emoji on some phones. */
const SUITS = [
  "M0-1C.4-.5.95-.2.95.3A.5.5 0 0 1 .15.6L.4 1H-.4L-.15.6A.5.5 0 0 1-.95.3C-.95-.2-.4-.5 0-1z",
  "M0 .95C-.8.3-1-.05-1-.4A.52.52 0 0 1 0-.55 .52.52 0 0 1 1-.4C1-.05.8.3 0 .95z",
  "M0-1a.45.45 0 0 1 .4.68.46.46 0 1 1-.25.85L.4 1H-.4L-.15.53a.46.46 0 1 1-.25-.85A.45.45 0 0 1 0-1z",
  "M0-1 .75 0 0 1-.75 0z",
] as const;
const suit = (ctx: Ctx, n: number, x: number, y: number, size: number) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 2, size / 2);
  ctx.fill(new Path2D(SUITS[n]));
  ctx.restore();
};
/** A playing card with big signs: that is all that is left of it in pixels. */
const playingCard =
  (card: number): Paint =>
  (ctx) => {
    const [rank, own] = [RANKS[rankOf(card)] ?? "A", suitOf(card)];
    const red = own === 1 || own === 3;
    const colour = red ? "#d23a34" : INK;
    ctx.strokeStyle = "#b9a98a";
    ctx.lineWidth = 2;
    ctx.strokeRect(-30.5, -43, 61, 86);
    for (const turn of [0, Math.PI]) {
      ctx.save();
      ctx.rotate(turn);
      write(ctx, rank, rank.length > 1 ? -17 : -20, -29, 25, colour);
      ctx.restore();
    }
    ctx.fillStyle = colour;
    suit(ctx, own, 0, 0, 34);
  };
const cardBack: Paint = (ctx) => {
  ctx.fillStyle = "#4a2f86";
  ctx.fillRect(-28, -41, 56, 82);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.strokeRect(-23, -36, 46, 72);
  write(ctx, "$", 0, 2, 40, GOLD);
};

/** Behind the picture of a thing: its own colour, so you know from far away what lies there. */
const BEHIND: Partial<Record<PrizeId, string>> = {
  duck: "#3f94cf",
  tooth: "#5a3a94",
  watch: "#2fb8a8",
  bottles: "#8a3f3c",
  grenades: "#e2484c",
  bullets: "#c0392f",
  pistol: "#e8a13c",
  teddy: "#ff8ec4",
};
/** The pictures of what falls out, 48 by 48, by their place in `PRIZES`. They come a moment later than the machine. */
export type Pictures = ReadonlyMap<number, { id: PrizeId; image: CanvasImageSource }>;
const thing =
  (of: () => Pictures, wide: number, high: number) =>
  (what: number): Paint =>
  (ctx) => {
    const own = of().get(what);
    ctx.fillStyle = (own && BEHIND[own.id]) ?? "#5a3a94";
    ctx.fillRect(-wide / 2 + 3, -high / 2 + 3, wide - 6, high - 6);
    const size = Math.min(wide, high) - 8;
    if (own) ctx.drawImage(own.image, -size / 2, -size / 2, size, size);
  };

/** The sides of a box: its colour, and a stripe. */
const side =
  (colour: string, stripe: string): Paint =>
  (ctx) => {
    ctx.fillStyle = colour;
    ctx.fillRect(-60, -30, 120, 60);
    ctx.fillStyle = stripe;
    ctx.fillRect(-60, -5, 120, 10);
  };
const SIDES = {
  bullets: ["#4d7a43", "#ffcf4a"],
  pistol: ["#59607c", "#e8a13c"],
  teddy: ["#d95f9c", "#ffe1ef"],
} as const;

const painted = (ctx: Ctx, colour: string, x: number, y: number, w: number, h: number) => {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w, h);
};
/** Lit and dark windows, always the same for the same house. */
const lights = (ctx: Ctx, w: number, h: number, step: number, seed: number) => {
  for (let i = 0; (i + 1) * step <= w; i++) {
    for (let j = 0; (j + 1) * step * 1.25 <= h; j++) {
      const on = (i * 7 + j * 13 + seed * 5 + ((i * j) % 4)) % 5;
      const colour = on === 0 ? "#ffcf78" : on === 1 ? "#d98a4a" : "#1c1533";
      painted(
        ctx,
        colour,
        -w / 2 + i * step + step * 0.25,
        -h / 2 + j * step * 1.25 + step * 0.25,
        step * 0.5,
        step * 0.72,
      );
    }
  }
};

export interface Shows {
  machine: Machine;
  /** Dollars in the jackpot of a casino. */
  pot: () => number;
  pictures: () => Pictures;
  /** What comes when all lamps are on, as places in `PRIZES`. None for a card. */
  big: readonly number[];
  /** There is little room above each other. */
  short: () => boolean;
}

function signs(f: Facts, { machine, pot, pictures, big }: Shows): Record<string, Sign> {
  const pins = f.pins as NonNullable<Facts["pins"]>;
  const { low, back, moon } = sky(f);
  const turn = { at: [0, pins.y, pins.z] as const, back: pins.lean };
  const high = pins.start + 1.2;
  const { deep } = f.tray ?? { deep: 12 };
  return {
    // The stripes of the plough.
    plough: {
      at: [0, f.shelfTop / 2 + 0.02, 0.03],
      width: f.halfWidth * 2,
      height: f.shelfTop - 0.1,
      faces: "front",
      moves: "shelf",
      paint: (ctx) => {
        painted(ctx, "#f0b13c", -15, -1.3, 30, 2.6);
        ctx.fillStyle = INK;
        for (let k = -9; k < 9; k++) {
          ctx.beginPath();
          ctx.moveTo(k * 2, 1.3);
          ctx.lineTo(k * 2 + 1, 1.3);
          ctx.lineTo(k * 2 + 2.6, -1.3);
          ctx.lineTo(k * 2 + 1.6, -1.3);
          ctx.fill();
        }
      },
    },
    facade: {
      at: [0, pins.y + 2 + high / 2, pins.z + 0.03],
      width: f.halfWidth * 2,
      height: high,
      faces: "front",
      turn,
      paint: (ctx) => lights(ctx, f.halfWidth * 2, high, 1.9, 3),
    },
    windows: {
      at: [0, pins.y + 0.55, pins.z + 0.07],
      width: f.halfWidth * 2,
      height: 1.4,
      faces: "front",
      turn,
      paint: (ctx) => {
        for (const { from, to } of windowsOf(f)) {
          write(ctx, `+${LIT}`, (from + to) / 2, 0.05, 1.3, "#1a1430");
        }
      },
    },
    gate: {
      at: [0, -5.4, f.front + deep + 3.05],
      width: 24,
      height: 3.4,
      faces: "front",
      paint: (ctx) => write(ctx, "GETAWAY", 0, 0, 3, "#ffe08a"),
    },
    // In the moon: what all those lamps are for.
    prize: {
      at: [0, moon.y + 2.6, back - 0.5],
      width: 17,
      height: 5.4,
      faces: "front",
      paint: (ctx) => {
        painted(ctx, "#8b84c4", -8.5, -2.7, 17, 5.4);
        painted(ctx, NIGHT, -8, -2.2, 16, 4.4);
        if (machine === "chips") {
          write(ctx, `$${pot().toLocaleString("en")}`, 0, 0.15, 4.4, "#ffe08a");
          return;
        }
        // Without words: they would be nothing but dots.
        for (const [n, what] of big.entries()) {
          const own = pictures().get(what);
          if (!own) continue;
          const wide = 16 / big.length;
          const x = -8 + (n + 0.5) * wide;
          painted(ctx, BEHIND[own.id] ?? NIGHT, x - wide / 2, -2.2, wide, 4.4);
          ctx.drawImage(own.image, x - 2.1, -2.1, 4.2, 4.2);
        }
      },
    },
    stars: {
      at: [0, low + 6, back - 0.96],
      width: f.halfWidth * 2 + 6,
      height: 10,
      faces: "front",
      paint: (ctx) => {
        for (const [x, y] of [
          [-15.6, -4],
          [-13.4, -2.2],
          [-16.4, 1.4],
          [14.6, -3.4],
          [16.2, -0.6],
          [12.8, -4.4],
          [-7, 2.4],
          [8.4, 2.8],
        ] as const) {
          painted(ctx, "#f3ecf7", x, y, 0.36, 0.36);
        }
      },
    },
    ...Object.fromEntries(
      ([-1, 1] as const).map((s): [string, Sign] => [
        `house${s}`,
        {
          at: [s * (f.halfWidth + 2.1), 3.6, f.wallEnd + 0.03],
          width: 3.8,
          height: 6,
          faces: "front",
          paint: (ctx) => lights(ctx, 3.8, 6, 1.26, s + 4),
        },
      ]),
    ),
  };
}

export function streetLook(shows: Shows): Look {
  const { machine, pictures, short } = shows;
  const things: FlatLook = {
    face: (tag) => thing(pictures, 63, 88)(whatOf(tag)),
    back: cardBack,
    edge: PAPER,
  };
  return {
    parts: street,
    signs: (f) => signs(f, shows),
    chips: machine === "coins" ? [coin] : VALUES.map((_, value) => chip(value)),
    card:
      machine === "coins"
        ? things
        : { face: (tag) => playingCard(whatOf(tag)), back: cardBack, edge: PAPER },
    prizes:
      machine === "coins"
        ? BOXES.map(({ id, width, long }): FlatLook => {
            const [colour, stripe] = SIDES[id];
            const [paint, plain] = [thing(pictures, width * 10, long * 10), side(colour, stripe)];
            return {
              face: (tag) => paint(whatOf(tag)),
              ...{ back: plain, edge: colour, sides: { long: plain, short: plain } },
            };
          })
        : [],
    // Whoever stands on the roof has it in their hands: there is no pile.
    pile: () => null,
    room: "#120c1e",
    light: {
      from: [-0.3, 1, 0.5],
      sun: "#ffe2c0",
      strength: 0.82,
      sky: "#c9b8ff",
      ground: "#5a3f78",
      around: 0.5,
    },
    view: { tilt: [44, 60], wide: 0.26, show: (f) => outline(f, short()) },
    // With fewer steps there is a checker over everything that has one colour.
    pixels: { size: 2, steps: 22, line: INK },
  };
}
