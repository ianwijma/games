/**
 * What a baccarat table of a casino looks like, at night and in big pixels. In a real casino it is blue cloth with golden lines,
 * and where nobody asks it is an old red one. What it has in common with the card tables is in `designer/cardlook.ts`.
 */
import type { TableScenery } from "@games/cards";
import type { Colour, Material, Paint, Part, Point, Sign } from "@games/stage";
import type { Side, Way } from "../../casino/baccaratview";
import { BRASS, GOLD, WOOD } from "../cardlook";
import { BOX, boxAt, SIGHT } from "./lay";

const FELT: Readonly<Record<Way, Material>> = {
  squeeze: { kind: "felt", colour: "#27467f", dark: "#182c55" },
  bank: { kind: "felt", colour: "#7c3240", dark: "#4d1c28" },
};
const PRINT: Readonly<Record<Way, Colour>> = { squeeze: GOLD, bank: "#f3ddb8" };
export const NAMES: Readonly<Record<Way, readonly [string, string]>> = {
  squeeze: ["Player", "Bank"],
  bank: ["Against", "Bank"],
};
/** Big and wide, because everything is painted in big pixels. */
const LETTERS = 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

const HALF = SIGHT.x + 1.6;
const [BACK, FRONT] = [SIGHT.back - 1.6, SIGHT.front + 0.6] as const;

const write = (ctx: CanvasRenderingContext2D, text: string, y: number, high: number) => {
  ctx.save();
  // Letters of one pixel high cannot be measured, so they are written a hundred times as big.
  ctx.translate(0, y);
  ctx.scale(0.01, 0.01);
  ctx.font = `900 ${high * 100}px ${LETTERS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 0, 0);
  ctx.restore();
};
/** A box for money. Its name is at the far side, because in front it says how much lies there. */
const box =
  (way: Way, side: Side): Paint =>
  (ctx) => {
    const { wide, deep } = BOX;
    ctx.strokeStyle = PRINT[way];
    ctx.fillStyle = PRINT[way];
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 0.34;
    ctx.strokeRect(-wide / 2 + 0.3, -deep / 2 + 0.3, wide - 0.6, deep - 0.6);
    write(ctx, NAMES[way][side].toUpperCase(), -deep / 2 + 1.7, 1.9);
  };
/** In the middle, where the big card comes: what it is all about. */
const nine =
  (way: Way): Paint =>
  (ctx) => {
    ctx.strokeStyle = PRINT[way];
    ctx.fillStyle = PRINT[way];
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.stroke();
    write(ctx, "9", 0.3, 7.4);
  };
const flat = (x: number, z: number, wide: number, high: number, paint: Paint): Sign => ({
  ...{ at: [x, 0.02, z], width: wide, height: high, faces: "up", paint },
});

function parts(way: Way): Part[] {
  const rail = (x: number): Part => ({
    ...{ from: [x - 1.6, -2, BACK - 1], to: [x + 1.6, 2, FRONT + 1], round: 1 },
    material: { ...WOOD, along: "z" },
  });
  return [
    { from: [-HALF, -3, BACK], to: [HALF, 0, FRONT], round: 0, material: FELT[way] },
    { from: [-HALF, -2, BACK - 3], to: [HALF, 2.2, BACK + 0.4], round: 1, material: WOOD },
    { from: [-HALF, -2, FRONT - 0.4], to: [HALF, 2.2, FRONT + 8], round: 1, material: WOOD },
    ...[rail(-HALF - 0.6), rail(HALF + 0.6)],
    { from: [-HALF, 0, FRONT - 0.9], to: [HALF, 0.2, FRONT - 0.4], round: 0.05, material: BRASS },
  ];
}

export function sceneryOf(way: Way): TableScenery {
  const { x, back, front } = SIGHT;
  const show: Point[] = [
    [-x, 0, back],
    [x, 0, back],
    [-x, 0, front],
    [x, 0, front],
  ];
  return {
    parts: parts(way),
    signs: {
      left: flat(boxAt(0).x, boxAt(0).z, BOX.wide, BOX.deep, box(way, 0)),
      right: flat(boxAt(1).x, boxAt(1).z, BOX.wide, BOX.deep, box(way, 1)),
      nine: flat(0, 1.4, 11, 11, nine(way)),
    },
    ...{ show, close: show },
    reach: { from: [-HALF - 3, -3, BACK - 4], to: [HALF + 3, 14, FRONT + 8] },
  };
}
