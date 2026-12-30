/** Paints the cloth for the three ways to play. What it says changes with the number, and with the lights on the board. */
import type { Paint } from "@games/stage";
import { BETS, type Box, GONE, LADDER, LIGHTS, ON, ringAt, STEPS } from "./cloth";
import type { Mode } from "./config";
import { BOARD_TURNS, BOXES, FIRST, growsBy, ONCE, SEVEN, unitOf } from "./odds";
import { winsText } from "./words";

/** All that can be different on the cloth. */
export interface Cloth {
  mode: Mode;
  /** number: what they throw for, or null. And what the smallest chip is. */
  point: number | null;
  chip: number;
  /** jump: the number that was thrown last, when it lies there. */
  sum: number | null;
  /** board: boxes that are lit and locked, and turns that are over. */
  lit: readonly number[];
  kept: readonly number[];
  turns: number;
}

const FONT = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const [CREAM, GOLD, RED] = ["#f6efdc", "#f3cf74", "#ff9c8b"] as const;
const WORDS: Readonly<Record<number, string>> = { 6: "SIX", 9: "NINE" };
const middle = ({ x0, x1, z0, z1 }: Box) => [(x0 + x1) / 2, (z0 + z1) / 2] as const;

/** The sign lies a bit further back than the middle of the table: this is where its own middle is. */
export const CLOTH_Z = -2;

export const clothPaint =
  (now: () => Cloth): Paint =>
  (ctx) => {
    ctx.translate(0, -CLOTH_Z);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    const pen = {
      frame({ x0, x1, z0, z1 }: Box, colour: string = CREAM, inside?: string) {
        ctx.beginPath();
        ctx.roundRect(x0, z0, x1 - x0, z1 - z0, 0.4);
        if (inside) {
          ctx.fillStyle = inside;
          ctx.fill();
        }
        ctx.lineWidth = 0.15;
        ctx.strokeStyle = colour;
        ctx.stroke();
      },
      text(
        words: string,
        x: number,
        z: number,
        size: number,
        colour: string = CREAM,
        weight = 800,
        most?: number,
      ) {
        ctx.font = `${weight} ${size}px ${FONT}`;
        ctx.fillStyle = colour;
        // A phone has letters of its own, and they can be wider.
        ctx.fillText(words, x, z, most);
      },
    };
    const cloth = now();
    ({ number: numberCloth, jump: jumpCloth, board: boardCloth })[cloth.mode](ctx, pen, cloth);
  };
type Ctx = CanvasRenderingContext2D;
interface Pen {
  frame(box: Box, colour?: string, inside?: string): void;
  /** `most`: never wider than this, in centimetres. */
  text(
    ...how: [
      words: string,
      x: number,
      z: number,
      size: number,
      colour?: string,
      weight?: number,
      most?: number,
    ]
  ): void;
}

function numberCloth(ctx: Ctx, { frame, text }: Pen, { point, chip }: Cloth): void {
  /** What a chip there wins, once there is a number. */
  const wins = (field: number) =>
    point === null ? "" : winsText(field, point, unitOf(field, point, chip));
  for (const [k, n] of BOXES.entries()) {
    const own = BETS[3 + k] as Box;
    const [x] = middle(own);
    frame(own, CREAM, n === point ? "rgb(243 207 116 / 0.2)" : undefined);
    const word = WORDS[n] ?? `${n}`;
    // The others lie at the back of the box, your chip at the front, and the number between them.
    const z = own.z0 + (n === point ? 4.5 : 2.6);
    text(word, x, z, word.length > 2 ? 1.12 : 2.1, GOLD, 800, 2.9);
  }
  // Under the row of chips of the others.
  const line = ({ z0 }: Box) => z0 + (point === null ? 2.5 : 2.35);
  const seven = BETS[SEVEN] as Box;
  frame(seven);
  text("THE 7 FIRST", -1.6, line(seven), 1.7, RED);
  text(wins(SEVEN), -1.6, seven.z1 - 0.68, 0.86, CREAM, 600);

  const once = BETS[ONCE] as Box;
  frame(once);
  const oz = once.z0 + 3.95;
  text("THIS THROW", -1.6, oz - 1.6, 1.3);
  text("3 · 4 · 9 · 10 · 11", -1.6, oz + 0.35, 1.45, GOLD, 800, 9);
  text("wins as much", -1.6, oz + 1.75, 0.86, CREAM, 600);
  ctx.lineWidth = 0.11;
  for (const [n, x] of [
    [2, -8.1],
    [12, 4.9],
  ] as const) {
    ctx.strokeStyle = GOLD;
    ctx.beginPath();
    ctx.arc(x, oz + 0.35, 1.45, 0, Math.PI * 2);
    ctx.stroke();
    text(`${n}`, x, oz + 0.05, 1.35, GOLD);
    text("3 to 1", x, oz + 1.02, 0.56, CREAM, 600);
  }

  const first = BETS[FIRST] as Box;
  frame(first);
  const word = point === null ? "THE NUMBER FIRST" : `THE ${point} FIRST`;
  text(word, -1.6, line(first), point === null ? 1.45 : 1.7);
  text(wins(FIRST), -1.6, first.z1 - 0.68, 0.86, CREAM, 600);
}

function jumpCloth(_: Ctx, { frame, text }: Pen, { sum }: Cloth): void {
  for (const [k, [low, high]] of STEPS.entries()) {
    const own = LADDER[k] as Box;
    const [x, z] = middle(own);
    const hit = sum === low || sum === high;
    frame(own, CREAM, hit ? "rgb(243 207 116 / 0.42)" : undefined);
    text(`${low}`, x - 0.95, z - 1.35, 1.7, GOLD);
    text(`${high}`, x + 0.95, z - 1.35, high > 9 ? 1.45 : 1.7, GOLD);
    text(`+${Math.round((growsBy(low) - 1) * 100)}%`, x, z + 1.1, 1.3);
  }
  frame(GONE, RED, sum === 7 ? "rgb(200 50 43 / 0.75)" : undefined);
  const [, z] = middle(GONE);
  text("7: ALL GONE", 0, z + 0.05, 1.7, sum === 7 ? CREAM : RED);
  frame(ON);
  text("STILL ON", 0, ON.z0 + 1.35, 1.35);
}

function boardCloth(ctx: Ctx, { frame, text }: Pen, { lit, kept, turns }: Cloth): void {
  for (const [k, n] of BOXES.entries()) {
    const own = LIGHTS[k] as Box;
    const [x, z] = middle(own);
    const [is, stays] = [lit.includes(n), kept.includes(n)];
    frame(own, CREAM, is ? "#e9b44c" : stays ? "#f6efdc" : "rgb(0 0 0 / 0.16)");
    const ink = is || stays ? "#2b1c05" : GOLD;
    const word = WORDS[n] ?? `${n}`;
    text(word, x, z - (is ? 0.7 : stays ? 1 : 0), word.length > 2 ? 2.2 : 3.6, ink);
    if (is) text("LIT", x, z + 2.3, 1.05, "#7a4a08");
    if (!stays) continue;
    // Locked: a little padlock, so it is not only another colour.
    ctx.strokeStyle = ctx.fillStyle = "#1d7a4b";
    ctx.lineWidth = 0.32;
    ctx.beginPath();
    ctx.moveTo(x - 0.52, z + 2.1);
    ctx.arc(x, z + 1.5, 0.52, Math.PI, 0);
    ctx.lineTo(x + 0.52, z + 2.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(x - 0.95, z + 2, 1.9, 1.45, 0.22);
    ctx.fill();
    // The hole for the key.
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.arc(x, z + 2.6, 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - 0.09, z + 2.65, 0.18, 0.45);
  }
  text("TURNS", 0, ringAt(0, BOARD_TURNS).z - 2.5, 1.05);
  for (let k = 0; k < BOARD_TURNS; k++) {
    const { x, z } = ringAt(k, BOARD_TURNS);
    ctx.beginPath();
    ctx.arc(x, z, 1.3, 0, Math.PI * 2);
    ctx.lineWidth = k === turns ? 0.24 : 0.14;
    ctx.strokeStyle = k === turns ? GOLD : CREAM;
    if (k < turns) {
      ctx.fillStyle = "rgb(0 0 0 / 0.32)";
      ctx.fill();
    }
    ctx.stroke();
    text(k < turns ? "×" : `${k + 1}`, x, z + 0.08, 1.35, k === turns ? GOLD : CREAM);
  }
}
