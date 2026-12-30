/**
 * What a dice table of a casino looks like, at night and in big pixels: green cloth and dice of red glass, or in a back room
 * purple cloth and dice of bone. What it has in common with the card tables is in `designer/cardlook.ts`.
 */
import type { Colour, Form, Material, Paint, Part, Point, Scenery, StageLook } from "@games/stage";
import type { DiceLook } from "@games/tumble";
import { BOXES, FIRST, growsBy, ONCE, paysOf, SEVEN } from "@games/tumble/craps";
import type { Box, Mover, TableLook } from "@games/tumble/table";
import type { Shot } from "@games/wheels";
import { LOW, type Way } from "../../casino/dice";
import { BRASS, casinoLook, WOOD } from "../cardlook";
import { FIELDS_OF, GONE, HALF, LADDER, ON, STEPS, unitOf } from "./cloth";

const [W, D] = [LOW.wide, LOW.deep];
const [CREAM, GOLD, RED, INK] = ["#fff6e2", "#ffd34d", "#ff9c8b", "#17101f"] as const;
const FIGURES = 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
/** A bit finer than a card table: there is much more to read on it. */
const FINER = 0.75;

const FELT: Readonly<Record<Way, Material>> = {
  number: { kind: "felt", colour: "#1f6b4a", dark: "#114230" },
  jump: { kind: "felt", colour: "#51307a", dark: "#331c50" },
};
const DICE: Readonly<Record<Way, DiceLook>> = {
  number: { colour: "#c4161f", spots: "#ffffff", clear: 0.2, round: 0.12, shine: 0.06 },
  jump: { colour: "#fbf4e4", spots: INK, clear: 0, round: 0.28, shine: 0.1 },
};

/** Everything that can be different on the cloth. */
export interface Cloth {
  /** `number`: what they throw for, or null. And what the smallest chip is. */
  point: number | null;
  chip: number;
  /** What was thrown, when it lies there. */
  sum: number | null;
  /** `jump`: they can still bet. */
  bets: boolean;
}
export const BLANK: Cloth = { point: null, chip: 5, sum: null, bets: false };

// --- The camera ---

const corners = (x: number, high: number, z0: number, z1: number): Point[] =>
  [-1, 1].flatMap((side) => [0, high].flatMap((y) => [z0, z1].map((z): Point => [side * x, y, z])));
/** The whole table, nearly from above: so every field is as big as it can be, also while the dice fly. */
export const WHOLE: Shot = {
  ...{ tilt: 77, at: [0, 0, 0] },
  show: corners(W + 0.2, 0, -D - 0.6, D - 2.2),
};
/** The middle of these places, but never so close to an edge that half of what you see is wood. And how far they are from there. */
function round(all: readonly number[], least: number, most: number, around: number) {
  const [from, to] = [Math.min(...all), Math.max(...all)];
  const at = Math.min(most, Math.max(-most, (from + to) / 2));
  return { at, half: Math.max(least, at - from + around, to - at + around) };
}
/** Close to dice that lie, or are going to lie, here. */
export function closeTo(places: readonly Point[]): Shot {
  const x = round(
    places.map((p) => p[0]),
    ...([5, 9, 2.4] as const),
  );
  const z = round(
    places.map((p) => p[2]),
    ...([3.4, 5.5, 2.4] as const),
  );
  return {
    ...{ tilt: 66, at: [x.at, 0, z.at] },
    show: corners(x.half, 2, -z.half, z.half),
  };
}

// --- What is printed ---

const middle = ({ x0, x1, z0, z1 }: Box) => [(x0 + x1) / 2, (z0 + z1) / 2] as const;
interface Pen {
  ctx: CanvasRenderingContext2D;
  frame(box: Box, colour?: Colour, inside?: string): void;
  /** `z`: its middle. `wide`: it never gets wider than that. */
  write(text: string, x: number, z: number, high: number, wide: number, colour?: Colour): void;
}
function penOf(ctx: CanvasRenderingContext2D): Pen {
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  return {
    ctx,
    frame({ x0, x1, z0, z1 }, colour = CREAM, inside) {
      if (inside) {
        ctx.fillStyle = inside;
        ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
      }
      ctx.lineWidth = 0.22;
      ctx.strokeStyle = colour;
      ctx.strokeRect(x0, z0, x1 - x0, z1 - z0);
    },
    write(text, x, z, high, wide, colour = CREAM) {
      ctx.save();
      // Figures are seven tenths of a letter high.
      ctx.translate(x, z + high * 0.36);
      // Small letters cannot be measured well, so they are written ten times as big.
      ctx.font = `900 ${high * 10}px ${FIGURES}`;
      ctx.scale(Math.min(0.1, wide / ctx.measureText(text).width), 0.1);
      ctx.fillStyle = colour;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    },
  };
}
/** "6:5", as short as the end of a row at roulette. */
export function paysShort(field: number, point: number): string {
  const pays = paysOf(field, point);
  const under = [1, 2, 5, 6, 3].find((n) => Math.abs(pays * n - Math.round(pays * n)) < 1e-6) ?? 1;
  return `${Math.round(pays * under)}:${under}`;
}
function numberCloth({ frame, write }: Pen, { point, chip, sum }: Cloth) {
  const boxes = FIELDS_OF.number;
  const lit = "rgb(255 211 77 / 0.34)";
  for (const [k, n] of BOXES.entries()) {
    const own = boxes[3 + k] as Box;
    const [x] = middle(own);
    frame(own, CREAM, n === sum && point !== null ? lit : undefined);
    // The marker stands in its box, and nobody can bet there.
    if (n === point) write(`${n}`, x, own.z0 + 4.35, 2.7, 4.4, GOLD);
    else {
      write(`${n}`, x, own.z0 + 2.15, 2.75, 4.6, GOLD);
      write(paysShort(3 + k, point ?? n), x, own.z1 - 1.25, 1.6, 4.6);
    }
  }
  for (const [field, name, colour] of [
    [FIRST, point === null ? "NUMBER" : `${point}`, CREAM],
    [SEVEN, "7", RED],
  ] as const) {
    const own = boxes[field] as Box;
    const wins = point !== null && sum !== null && sum === (field === FIRST ? point : 7);
    frame(own, CREAM, wins ? lit : undefined);
    const [x, wide] = [(own.x0 + own.x1) / 2 - 1.7, own.x1 - own.x0 - 4.6];
    write(`${name} FIRST`, x, own.z0 + (point === null ? 2.6 : 1.95), 2.3, wide, colour);
    if (point === null) continue;
    const unit = unitOf(field, point, chip);
    write(`$${unit} WINS $${Math.round(unit * paysOf(field, point))}`, x, own.z1 - 1.25, 1.5, wide);
  }
  const once = boxes[ONCE] as Box;
  frame(once);
  const wide = once.x1 - once.x0 - 5;
  write("NEXT THROW 3 · 4 · 9 · 10 · 11", -1.7, once.z0 + 1.45, 1.75, wide, GOLD);
  write("PAYS 1:1, AND 3:1 ON 2 OR 12", -1.7, once.z1 - 1.25, 1.5, wide);
}
function jumpCloth({ frame, write }: Pen, { sum, bets }: Cloth) {
  for (const [k, [low, high]] of STEPS.entries()) {
    const own = LADDER[k] as Box;
    const [x] = middle(own);
    const hit = sum === low || sum === high;
    frame(own, CREAM, hit ? "rgb(255 211 77 / 0.5)" : undefined);
    write(`${low} · ${high}`, x, own.z0 + 1.6, 2.1, 5.4, GOLD);
    write(`+${Math.round((growsBy(low) - 1) * 100)}%`, x, own.z1 - 1.4, 1.9, 5.4);
  }
  frame(GONE, RED, sum === 7 ? "rgb(200 50 43 / 0.85)" : undefined);
  write("7 TAKES IT ALL", 0, middle(GONE)[1], 2, WIDE_TEXT, sum === 7 ? CREAM : RED);
  frame(ON);
  write(bets ? "TAP TO BET" : "STILL ON", 0, ON.z0 + 1.7, 1.9, WIDE_TEXT);
}
const WIDE_TEXT = HALF * 2 - 4;
/** The sign lies a bit further away than the middle of the table: this is where its own middle is. */
const SIGN_Z = -2.6;
const clothPaint =
  (way: Way, now: () => Cloth): Paint =>
  (ctx) => {
    ctx.translate(0, -SIGN_Z);
    (way === "number" ? numberCloth : jumpCloth)(penOf(ctx), now());
  };

// --- The table ---

/** Rows of rubber pyramids, so nobody can throw a number on purpose. */
function pyramids(colour: Colour): Form {
  const [high, size, deep] = [5, 1.7, 0.75];
  const [across, up] = [Math.round((2 * W) / size), Math.round(high / size)];
  const [w, h] = [(2 * W) / across, high / up];
  const points: number[] = [];
  const triangles: number[] = [];
  const s = Math.SQRT1_2;
  const ways: Point[] = [
    [0, -s, s],
    [s, 0, s],
    [0, s, s],
    [-s, 0, s],
  ];
  for (let k = 0; k < across * up; k++) {
    const [x, y, z] = [-W + (k % across) * w, Math.floor(k / across) * h, -D - deep];
    const tip: Point = [x + w / 2, y + h / 2, -D];
    const foot: Point[] = [
      [x, y, z],
      [x + w, y, z],
      [x + w, y + h, z],
      [x, y + h, z],
    ];
    for (const [e, way] of ways.entries()) {
      const first = points.length / 6;
      for (const p of [foot[e], foot[(e + 1) % 4], tip] as Point[]) points.push(...p, ...way);
      triangles.push(first, first + 1, first + 2);
    }
  }
  return { points, triangles, material: { kind: "plain", colour } };
}
/** How far the table goes on for who looks at it on a wide screen, or on a high one. */
const [BESIDE, BEFORE] = [22, 26] as const;
function scenery(way: Way, cloth: () => Cloth): Scenery<Mover> {
  const rail = (from: Point, to: Point, along: "x" | "z"): Part<Mover> => ({
    ...{ from, to, round: 0.75, material: { ...WOOD, along } },
  });
  const line = (x: number): Part<Mover> => ({
    ...{ from: [x - 0.18, 3.3, -D], to: [x + 0.18, 3.5, D], round: 0.05, material: BRASS },
  });
  const back = -D - 0.75;
  return {
    parts: [
      { from: [-W - 0.5, -2, back], to: [W + 0.5, 0, D + 0.5], round: 0, material: FELT[way] },
      rail([-W - BESIDE, -3, back - 12], [W + BESIDE, 5.6, back], "x"),
      rail([-W - BESIDE, -3, D], [W + BESIDE, 1.8, D + BEFORE], "x"),
      rail([-W - BESIDE, -3, back - 1], [-W, 3.4, D + 1], "z"),
      rail([W, -3, back - 1], [W + BESIDE, 3.4, D + 1], "z"),
      line(-W - 1.2),
      line(W + 1.2),
      {
        ...{ from: [-1.25, 0, -1.25], to: [1.25, 0.5, 1.25], round: 0.24, moves: "puck" },
        material: { kind: "plain", colour: CREAM },
      },
    ],
    forms: [pyramids(way === "number" ? "#1c5a40" : "#442766")],
    signs: {
      cloth: {
        ...{ at: [0, 0.02, SIGN_Z], width: HALF * 2 + 1, height: 18, faces: "up", sharp: 22 },
        paint: clothPaint(way, cloth),
      },
      puck: {
        ...{ at: [0, 0.53, 0], width: 2.4, height: 2.4, faces: "up", sharp: 40, moves: "puck" },
        paint: (ctx) => penOf(ctx).write("ON", 0, 0, 1.45, 2.1, INK),
      },
    },
    movers: ["puck"],
    show: WHOLE.show,
    reach: { from: [-W - 10, -3, -D - 10], to: [W + 10, 14, D + 10] },
  };
}

export function diceLook(
  way: Way,
  chips: readonly number[],
  pixel: number,
  cloth: () => Cloth,
): TableLook {
  const { room, light, pixels } = casinoLook(chips, pixel * FINER);
  const stage: StageLook = {
    ...{ room, light, ...(pixels && { pixels }), view: { tilt: WHOLE.tilt, wide: 0.24 } },
  };
  return { stage, dice: DICE[way], scenery: scenery(way, cloth), gloss: 0.1 };
}
