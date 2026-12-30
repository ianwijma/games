/**
 * The table as it stands in a casino: half a circle, an arm rest of leather, brass cups in the wood, and cloth with
 * the rules printed on it in arcs. The words on it are the rules of the dealer who sits there now, so they are true.
 * What real tables look like: `docs/blackjack/tables.md`.
 */
import {
  APART,
  about,
  BRASS,
  CHIP,
  chairOf,
  cloth,
  drawSuit,
  edgeOf,
  FAR,
  onRound,
  type Places,
  type Profile,
  ROUND,
  type Rules,
  type Shown,
  SUITS,
  sweep,
  type TableScenery,
} from "@games/cards";
import type { Colour, Form, Material, Paint, Part, Point, Sign } from "@games/stage";

const { PI, cos, max, min, round, sin } = Math;

/** What is printed on the cloth. It changes with the dealer. */
export interface Print {
  rules: Rules;
  /** The least and the most on one hand. */
  least: number;
  most: number;
}

const FELT: Material = { kind: "felt", colour: "#1f7a50", dark: "#12482f" };
const WOOD: Material = { kind: "wood", colour: "#94623a", dark: "#5a371e" };
const LEATHER: Material = { kind: "leather", colour: "#5b3424", dark: "#2e1810" };
const DARK: Material = { kind: "plain", colour: "#241a15" };
const [GOLD, CREAM] = ["#f2cd6b", "#fff6df"] as const;
const LETTERS = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';

/** So far the wood goes out from the cloth, and the arm rest after that. */
const [WIDE, REST] = [8.6, 8.4] as const;
/** From the inside over the top to the outside. */
const RINGS: Profile = [
  [0, 0],
  [0.12, 0.36],
  [WIDE + 0.4, 0.36],
];
const LINE: Profile = [
  [-0.3, 0],
  [-0.22, 0.2],
  [0.12, 0.42],
  [0.3, 0.34],
];
const PADDED: Profile = [
  ...Array.from({ length: 11 }, (_, k): readonly [number, number] => {
    const a = PI * (1 - k / 10);
    return [WIDE + REST / 2 + (REST / 2) * cos(a), 0.2 + 2.9 * sin(a)];
  }),
  [WIDE + REST, -5],
];
/** A cup is a rim with something dark in it: from above you cannot see that it is not deep. */
const CUP: Profile = [
  [2.7, 0.4],
  [2.95, 0.8],
  [3.3, 0.98],
  [3.65, 0.8],
  [3.8, 0.36],
];
const HOLE: Profile = [
  [0, 0.4],
  [2.8, 0.4],
];
const DEEP: Material = { kind: "plain", colour: "#33200f" };

function forms(): Form[] {
  const line = edgeOf(ROUND);
  const cups = [-1.5, -0.5, 0.5, 1.5].map((k) => onRound(ROUND.half + WIDE / 2, k * APART));
  return [
    cloth(line, ROUND.back, FELT),
    sweep(line, RINGS, WOOD),
    sweep(line, LINE, BRASS, true),
    sweep(line, PADDED, LEATHER, true),
    ...cups.flatMap(({ x, z }) => [
      sweep(about(x, z), HOLE, DEEP),
      sweep(about(x, z), CUP, BRASS, true),
    ]),
  ];
}

// ---- in front of the dealer

/** The rows of chips in the tray: what they are worth. They lie on their side, as in every casino. */
const ROWS = [1, 5, 25, 100, 500, 100, 25, 5] as const;
/** On a phone there is less room between the shoe and the played cards. */
const FEW = [1, 5, 25, 100, 500] as const;
const rowsOf = (tall: boolean): readonly number[] => (tall ? FEW : ROWS);
const TRAY = { apart: 3.9, from: -30.4, to: -21.8, size: 0.88 } as const;
const rowAt = (k: number, many: number) => (k - (many - 1) / 2) * TRAY.apart;
const FULL = Math.floor((TRAY.to - TRAY.from - 0.5) / (CHIP.thick * TRAY.size));

/** The chips that a dealer has left, from 0 to 1. The last one goes when nothing is left. */
export const officialBank =
  (tall: boolean) =>
  (part: number): Shown[] => {
    const rows = rowsOf(tall);
    return rows.flatMap((value, k) => {
      // Not every row is as full as the one beside it.
      const full = FULL * (1 - 0.22 * Math.abs(sin(k * 2.4)));
      const left = part <= 0 ? 0 : max(k === 1 ? 1 : 0, round(full * min(1, part)));
      return Array.from({ length: left }, (_, n): Shown => {
        const pose = {
          ...{ x: rowAt(k, rows.length), y: CHIP.radius * TRAY.size - 0.75 },
          ...{ z: TRAY.from + 0.35 + n * CHIP.thick * TRAY.size, size: TRAY.size },
          ...{ turn: sin(k * 7 + n * 3.1) * 3, lean: PI / 2, leans: PI / 2 },
          ...{ roll: 0, bend: 0, peel: 0 },
        };
        return { id: `bank${k}.${n}`, kind: "chip", face: value, pose };
      });
    });
  };

/** What stands in front of the dealer, and the straight side of the table. `shoe`: where the cards come from. */
function parts(places: Places, tall: boolean): Part[] {
  const rows = rowsOf(tall);
  const right = rowAt(rows.length - 1, rows.length) + 2.2;
  const left = -right;
  const { back, half } = ROUND;
  const out = half + WIDE + REST;
  const [shoe, tray] = [places.shoe.x + 3.9, places.tray.x - 3.1];
  const wall = (x: number): Part => ({
    from: [x - 0.14, 0, TRAY.from],
    to: [x + 0.14, 0.75, TRAY.to],
    ...{ round: 0.1, material: DARK },
  });
  return [
    // The dealer's side: wood with an edge of brass, and the ends of the arm rest.
    { from: [-out, -3, back - 5], to: [out, 0.36, back], round: 0.3, material: WOOD },
    { from: [-half, 0, back - 0.1], to: [half, 0.4, back + 0.2], round: 0.1, material: BRASS },
    ...[-1, 1].map((side): Part => {
      const x = side * (half + WIDE + REST / 2);
      return {
        from: [x - REST / 2, -3, back - 4.2],
        to: [x + REST / 2, 3.1, back + 2.2],
        ...{ round: 2.1, material: LEATHER },
      };
    }),
    // The tray with their chips, let into the table.
    { from: [left, -1, TRAY.from], to: [right, 0.06, TRAY.to], round: 0.02, material: DARK },
    ...rows.slice(1).map((_, k) => wall(rowAt(k, rows.length) + TRAY.apart / 2)),
    ...[TRAY.from - 0.3, TRAY.to + 0.3].map(
      (z): Part => ({
        from: [left - 0.6, 0, z - 0.3],
        to: [right + 0.6, 1.1, z + 0.3],
        ...{ round: 0.25, material: BRASS },
      }),
    ),
    ...[left - 0.3, right + 0.3].map(
      (x): Part => ({
        from: [x - 0.3, 0, TRAY.from - 0.3],
        to: [x + 0.3, 1.1, TRAY.to + 0.3],
        ...{ round: 0.25, material: BRASS },
      }),
    ),
    // The shoe that the cards come out of.
    {
      from: [shoe - 4, 0, places.shoe.z - 6],
      to: [shoe + 4, 4.2, places.shoe.z + 1.6],
      ...{ round: 0.6, material: DARK },
    },
    {
      from: [shoe - 4.2, 0, places.shoe.z + 1.3],
      to: [shoe + 4.2, 1.4, places.shoe.z + 1.9],
      ...{ round: 0.2, material: BRASS },
    },
    // The box for played cards.
    {
      from: [tray - 3.6, 0, places.tray.z - 5.4],
      to: [tray + 3.6, 0.5, places.tray.z + 3.8],
      ...{ round: 0.2, material: { kind: "plain", colour: "#7c1f1d" } },
    },
    // The sign with the limits, for a table that you see all of.
    ...(tall
      ? []
      : ([
          { from: [-39.5, 0, -25.6], to: [-29.5, 0.5, -23.2], round: 0.2, material: BRASS },
          { from: [-39.3, 0.4, -24.7], to: [-29.7, 6.4, -24.3], round: 0.15, material: DARK },
        ] satisfies Part[])),
  ];
}

// ---- on the cloth

/** The circles on which everything is printed. On a phone they are those of a bigger table, seen from close by. */
interface Arcs {
  middle: number;
  /** How far from there the words are, and how big. */
  head: readonly [far: number, size: number];
  rule: readonly [far: number, size: number];
  band: readonly [from: number, to: number, size: number, way: number];
}
const TABLE: Arcs = {
  middle: ROUND.middle,
  head: [16.6, 3],
  rule: [20.4, 1.55],
  band: [22.6, 26.2, 2, 1.12],
};
const PHONE: Arcs = {
  middle: -38,
  head: [30.6, 2.5],
  rule: [33.6, 1.3],
  band: [35.2, 38, 1.24, 0.46],
};

/** Words along an arc: their feet are turned to the players. */
function along(
  ctx: CanvasRenderingContext2D,
  text: string,
  { middle, far, size, colour }: { middle: number; far: number; size: number; colour: Colour },
) {
  ctx.fillStyle = colour;
  ctx.font = `800 ${size}px ${LETTERS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const all = [...text];
  const wide = all.map((c) => ctx.measureText(c).width + size * 0.08);
  let x = -wide.reduce((a, b) => a + b, 0) / 2;
  for (const [i, c] of all.entries()) {
    const own = wide[i] as number;
    const a = (x + own / 2) / far;
    ctx.save();
    ctx.translate(sin(a) * far, middle + cos(a) * far);
    ctx.rotate(-a);
    ctx.fillText(c, 0, size * 0.35);
    ctx.restore();
    x += own;
  }
}

const NUMBERS = ["NO", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN"];
/** The three lines of the cloth. On a real table the band is about insurance, which we do not have. */
export function linesOf({
  natural,
  stands,
  draws,
  many,
}: Pick<Rules, "natural" | "stands" | "draws" | "many">) {
  return {
    head: `BLACKJACK PAYS ${natural === 1.5 ? "3 TO 2" : `${natural} TO 1`}`,
    rule: `DEALER MUST DRAW TO ${stands - 1} AND STAND ON ALL ${stands}'S`,
    band: [
      many > 0 ? `${NUMBERS[many] ?? many} CARDS WIN` : "",
      draws ? "A DRAW RETURNS YOUR BET" : "DEALER WINS A DRAW",
    ]
      .filter(Boolean)
      .join("  •  "),
  };
}

function printOf(
  places: Places,
  print: () => Print,
  own: number | null,
  seats: readonly number[],
  tall: boolean,
): Paint {
  return (ctx) => {
    const { middle, head, rule, band } = tall ? PHONE : TABLE;
    const lines = linesOf(print().rules);
    ctx.lineJoin = "round";
    // On a phone the cards of your friends lie here: words that you can only read half of say nothing.
    const crowded = tall && seats.length > 1;
    const up = crowded ? 1.3 : 0;
    const size = head[1] - up / 4;
    along(ctx, lines.head, { middle: middle - up, far: head[0], size, colour: GOLD });
    if (!crowded) {
      along(ctx, lines.rule, { middle, far: rule[0], size: rule[1], colour: CREAM });
      // The band, with round ends.
      const [from, to, size, way] = band;
      const [far, half] = [(from + to) / 2, (to - from) / 2];
      const [x, z] = [far * sin(way), middle + far * cos(way)];
      ctx.beginPath();
      ctx.arc(0, middle, to, PI / 2 + way, PI / 2 - way, true);
      ctx.arc(x, z, half, PI / 2 - way, -PI / 2 - way, true);
      ctx.arc(0, middle, from, PI / 2 - way, PI / 2 + way);
      ctx.arc(-x, z, half, -PI / 2 + way, PI / 2 + way, true);
      ctx.closePath();
      ctx.fillStyle = "rgb(9 48 31 / 0.55)";
      ctx.fill();
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 0.22;
      ctx.stroke();
      along(ctx, lines.band, { middle, far, size, colour: GOLD });
    }

    // A place for every bet, also where nobody sits.
    const box = (x: number, z: number, way: number, wide: number, long: number, taken: boolean) => {
      ctx.save();
      ctx.translate(x, z);
      ctx.rotate(-way);
      ctx.beginPath();
      ctx.roundRect(-wide / 2, -long / 2, wide, long, wide * 0.12);
      ctx.fillStyle = "rgb(9 48 31 / 0.35)";
      if (taken) ctx.fill();
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = wide * 0.028;
      ctx.stroke();
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = GOLD;
      drawSuit(ctx, SUITS[0] ?? "spades", 0, 0, wide * 0.42);
      ctx.restore();
    };
    if (tall) {
      for (const seat of seats) {
        const { x, z, size: big = 1 } = places.bet(seat, 0, 1);
        const mine = seat === own;
        box(x, z, 0, mine ? 9 : 7.6 * big, mine ? 6.6 : 7.6 * big, true);
      }
      return;
    }
    const taken = new Set(seats.map((seat) => chairOf(own, seats, seat)));
    for (const chair of [-2, -1, 0, 1, 2]) {
      const { x, z } = onRound(FAR.bet, chair * APART);
      box(x, z, chair * APART, 7.4, 8.4, taken.has(chair));
    }
  };
}

/** The sign of the table: what you may put down. */
const limits =
  (print: () => Print): Paint =>
  (ctx) => {
    const { least, most } = print();
    ctx.fillStyle = "#f7f0e1";
    ctx.fillRect(-4.6, -2.8, 9.2, 5.6);
    ctx.fillStyle = "#7c1f1d";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 1.9px ${LETTERS}`;
    ctx.fillText(`MIN ${least}`, 0, -1.2);
    ctx.fillText(`MAX ${most}`, 0, 1.3);
  };

/** The names of what changes with the dealer. */
export const PRINTED = ["print", "limits"] as const;

/** What stands on the table for these seats. `tall`: a screen that stands up sees the middle of the table. */
export const officialScenery =
  (tall: boolean, print: () => Print) =>
  (places: Places, own: number | null, seats: readonly number[]): TableScenery => {
    const { z } = places.dealer(0, 2);
    const at: Point = [0, 0.02, tall ? -2 : 1];
    const paint = printOf(places, print, own, seats, tall);
    const all: Record<string, Sign> = {
      print: {
        ...{ at, width: tall ? 44 : 100, height: tall ? 60 : 56, faces: "up" },
        sharp: tall ? 32 : 24,
        paint: (ctx) => {
          // From here on everything is where it is on the table.
          ctx.translate(-at[0], -at[2]);
          paint(ctx);
        },
      },
    };
    if (!tall) {
      all.limits = {
        ...{ at: [-34.5, 3.4, -24.25], width: 9.2, height: 5.6, faces: "front" },
        ...{ sharp: 40, paint: limits(print) },
      };
    }
    const show: Point[] = tall
      ? [
          [-16.9, 0, 27.4],
          [16.9, 0, 27.4],
          [-15.6, 3, -30.6],
          [15.6, 3, -30.6],
        ]
      : [
          [-62, 0, -20],
          [62, 0, -20],
          [-36, 0, 26],
          [36, 0, 26],
          [-36, 3, -32],
          [36, 3, -32],
        ];
    const out = ROUND.half + WIDE + REST;
    return {
      ...{ parts: parts(places, tall), forms: forms(), signs: all, show },
      reach: { from: [-out - 1, -5, ROUND.back - 6], to: [out + 1, 14, ROUND.middle + out + 1] },
      close: tall
        ? [
            [-11, 0, z + 14],
            [11, 0, z + 14],
            [-10, 0, z - 9],
            [10, 0, z - 9],
          ]
        : [
            [-26, 0, z + 8],
            [26, 0, z + 8],
            [-22, 0, z + 27],
            [22, 0, z + 27],
            [-22, 0, z - 9],
            [22, 0, z - 9],
          ],
    };
  };
