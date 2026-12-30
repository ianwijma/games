/** The table of this game: green felt in wood and brass, with the words of a real one printed on it. Only what is true. */
import { DISPLAY, type Spot, siteTable, type TableScenery } from "@games/cards/baccarat";
import type { Colour, Paint, Point, Sign } from "@games/stage";
import type { Mode } from "./config";
import { BANK_AT, BOX, boxAt, CELL, cellAt, SIGHT } from "./lay";
import { ALL, LINE } from "./nines";
import { dollars } from "./words";

const FELT = { colour: "#1f7a50", dark: "#12482f" } as const;
const PRINT = "rgb(255 250 240 / 0.6)";
/** The rule under it is small, so it is whiter than the big words. */
const RULE = "rgb(255 250 240 / 0.72)";

/** The colour of everybody, by their seat. Next to it there is always their name or a letter. */
const COLOURS: readonly Colour[] = [
  ...(["#e0ab45", "#3f8fd9", "#c94f9b", "#e2762f", "#3aa39a", "#8d6fe0"] as const),
  ...(["#9db33c", "#d9535f", "#5b7bb0", "#a9764a", "#58b368", "#b59be8"] as const),
  ...(["#d8c25a", "#2f6f8f", "#e59aa8", "#7a8a52", "#7fc4e8", "#a03f6d"] as const),
  ...(["#c9cdd3", "#6a5acd"] as const),
];
export const colourOf = (seat: number): Colour => COLOURS[seat % COLOURS.length] as Colour;
/** Dark letters on a light colour. */
export const inkOn = (colour: Colour): Colour => {
  const n = Number.parseInt(colour.slice(1), 16);
  const bright = ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11;
  return bright > 150 ? "#2b1c05" : "#fffaf0";
};

const flat = ({ x, z }: Spot, width: number, height: number, paint: Paint): Sign => ({
  ...{ at: [x, 0.02, z], width, height, faces: "up", sharp: 30, paint },
});
/** Words on the cloth, in letters so high. `apart`: how far they stand from each other. */
const words =
  (text: string, high: number, colour: string, apart = 0): Paint =>
  (ctx) => {
    ctx.fillStyle = colour;
    ctx.font = `800 ${high}px ${DISPLAY}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (apart === 0) return ctx.fillText(text, 0, 0);
    const wide = [...text].map((c) => ctx.measureText(c).width + apart);
    let x = -(wide.reduce((a, b) => a + b, 0) - apart) / 2;
    ctx.textAlign = "left";
    for (const [k, c] of [...text].entries()) {
      ctx.fillText(c, x, 0);
      x += wide[k] ?? 0;
    }
  };
/** A box with a double line, as on every table with money on it. */
const box =
  (wide: number, deep: number, own: Paint): Paint =>
  (ctx) => {
    ctx.strokeStyle = PRINT;
    for (const [inset, line] of [
      [0.12, 0.16],
      [0.5, 0.07],
    ] as const) {
      ctx.lineWidth = line;
      ctx.beginPath();
      ctx.roundRect(
        ...([-wide / 2 + inset, -deep / 2 + inset, wide - inset * 2, deep - inset * 2] as const),
        1.1 - inset,
      );
      ctx.stroke();
    }
    own(ctx);
  };
const lowName =
  (text: string): Paint =>
  (ctx) => {
    ctx.translate(0, BOX.deep / 2 - 1.75);
    words(text, 1.75, PRINT, 0.22)(ctx);
  };

/** Two boxes for money, and the rule under the cards. */
const twoBoxes = (left: string, right: string, line: string): Record<string, Sign> => ({
  left: flat(boxAt(0), BOX.wide, BOX.deep, box(BOX.wide, BOX.deep, lowName(left))),
  right: flat(boxAt(1), BOX.wide, BOX.deep, box(BOX.wide, BOX.deep, lowName(right))),
  line: flat({ x: 0, z: 23.4 }, 27, 2.4, words(line, 1.25, RULE)),
});
const SIGNS: Readonly<Record<Mode, Record<string, Sign>>> = {
  squeeze: twoBoxes("PLAYER", "BANK", "Both pay 1 to 1. Five or less: one more card"),
  bank: twoBoxes("AGAINST", "BANK", "There is no house here. Closest to 9 wins"),
  nines: {
    ...Object.fromEntries(
      Array.from({ length: 9 }, (_, cell) => [
        `cell${cell}`,
        flat(cellAt(cell), CELL.wide * 2, CELL.deep * 2, (ctx) => {
          ctx.strokeStyle = PRINT;
          ctx.lineWidth = 0.12;
          ctx.beginPath();
          ctx.roundRect(
            -CELL.wide + 0.1,
            -CELL.deep + 0.1,
            CELL.wide * 2 - 0.2,
            CELL.deep * 2 - 0.2,
            0.5,
          );
          ctx.stroke();
        }),
      ]),
    ),
    bank: flat({ x: BANK_AT.x, z: 1.2 }, 6.4, 18.6, (ctx) => {
      ctx.strokeStyle = PRINT;
      ctx.lineWidth = 0.12;
      ctx.beginPath();
      ctx.roundRect(-3.1, -9.2, 6.2, 18.4, 0.7);
      ctx.stroke();
      ctx.translate(0, 7.9);
      words("BANK", 1.35, PRINT, 0.18)(ctx);
    }),
    line: flat(
      { x: 0, z: 33.4 },
      ...([27, 2.4] as const),
      words(`A line above the bank wins ${dollars(LINE)}. All six: ${dollars(ALL)}`, 1.2, RULE),
    ),
  },
};

export function sceneryOf(mode: Mode): TableScenery {
  const { x, back, front } = SIGHT[mode];
  const show: Point[] = [
    [-x, 0, back],
    [x, 0, back],
    [-x, 0, front],
    [x, 0, front],
  ];
  return {
    ...siteTable(FELT, { back: back - 5, front: front + 1.6 }),
    ...{ signs: SIGNS[mode], show, close: show },
  };
}
