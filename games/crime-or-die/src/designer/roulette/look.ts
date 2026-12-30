/**
 * What the roulette table of a casino looks like: green cloth, wood and brass, at night and in big pixels. You see it from its long
 * side, where the stools are, and the wheel is on the left. Where everything lies is in `@games/wheels/table`, and what it has in
 * common with the card tables in `designer/cardlook.ts`.
 */
import type { Material, Paint, Part, Point, Scenery } from "@games/stage";
import { BLACK, FIELDS, OUT, RED, type Shot, signOf, type WheelLook } from "@games/wheels";
import { LOW_CLOTH as CLOTH } from "@games/wheels/table";
import { BRASS, casinoLook, GOLD, WOOD } from "../cardlook";

const CREAM = "#fff6e2";
/** Not those of the cards: their zero has a line through it, and in big pixels that is an 8. */
const FIGURES = 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const SIGNS = { red: "#c5322b", black: "#1b1724", green: "#1f8a55" } as const;
const FELT: Material = { kind: "felt", colour: "#1f6b4a", dark: "#114230" };
/** A bit finer than a card table: there is much more to read on it. */
const FINER = 0.75;

export function rouletteLook(chips: readonly number[], pixel: number): WheelLook {
  const { room, light, pixels } = casinoLook(chips, pixel * FINER);
  return {
    ...{ room, light, ...(pixels && { pixels }), view: { tilt: 60, wide: 0.24 } },
    bowl: { kind: "wood", colour: "#8a5230", dark: "#4a2a1c" },
    metal: { kind: "metal", colour: GOLD, dark: "#8a5a1c" },
    cone: { kind: "wood", colour: "#7d4a2c", dark: "#3f2417" },
    ...{ ball: "#ffffff", signs: SIGNS, ink: "#ffffff", font: FIGURES, glow: "#ffcf66" },
  };
}

/** Straight down on the cloth, so every number is as big as the next. */
export const CLOTH_SHOT: Shot = {
  ...{ tilt: 84, at: [0, 0, 0] },
  show: [-1, 1].flatMap((x) =>
    [-1, 1].flatMap((z) => [0, 1].map((): Point => [x * (CLOTH.x + 0.6), 0, z * (CLOTH.z + 0.6)])),
  ),
};
/** The whole wheel. As many points as the other one, so the camera can go from one to the other. */
export const WHEEL_SHOT: Shot = {
  ...{ tilt: 62, at: CLOTH.wheel },
  show: Array.from({ length: 8 }, (_, k): Point => {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    return [OUT * 1.02 * Math.cos(a), 8, OUT * 1.02 * Math.sin(a)];
  }),
};

/** What is printed stands at the far end of every field, and chips lie below it. */
const cloth: Paint = (ctx) => {
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  /** `wide`: it never gets wider than that. */
  const write = (text: string, x: number, z: number, high: number, wide: number) => {
    ctx.save();
    ctx.translate(x, z);
    // Small letters cannot be measured well, so they are written ten times as big.
    ctx.font = `900 ${high * 10}px ${FIGURES}`;
    ctx.scale(Math.min(0.1, wide / ctx.measureText(text).width), 0.1);
    ctx.fillStyle = CREAM;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  for (const [field, { x0, x1, z0, z1 }] of CLOTH.boxes.entries()) {
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const { label } = FIELDS[field] as (typeof FIELDS)[number];
    if (field <= 36) {
      ctx.fillStyle = SIGNS[signOf(field)];
      ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
      write(label, x, field === 0 ? 2 : z0 + 5.2, 5.6, 5.9);
    } else if (field === RED || field === BLACK) {
      // As on every table: no word, but the colour itself.
      ctx.fillStyle = SIGNS[field === RED ? "red" : "black"];
      ctx.beginPath();
      for (const [px, pz] of [
        [x0 + 0.9, z],
        [x, z0 + 0.7],
        [x1 - 0.9, z],
        [x, z1 - 0.7],
      ] as const) {
        ctx.lineTo(px, pz);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = CREAM;
      ctx.lineWidth = 0.35;
      ctx.stroke();
    } else if (z1 - z0 > x1 - x0) {
      // The end of a row of twelve numbers. "2 to 1" in short, or it is too small to read.
      write("2:1", x, z0 + 4.8, 4.2, 5.8);
    } else {
      // A bit to the left, away from your chips.
      const word = label.replace("-", "–");
      write(word, x - (x1 - x0 > 20 ? 0 : 1.6), z0 + 4, 4.2, x1 - x0 - 5.2);
    }
    ctx.strokeStyle = "rgb(255 246 226 / 0.85)";
    ctx.lineWidth = 0.42;
    ctx.strokeRect(x0, z0, x1 - x0, z1 - z0);
  }
};

/** How far the table goes: past the wheel on the left, and past the cloth on the right. */
const [LEFT, RIGHT, DEEP] = [CLOTH.wheel[0] - OUT - 22, CLOTH.x + 22, OUT + 12] as const;
function parts(): Part[] {
  const along = (z: number): Part => ({
    from: [LEFT - 4, -2, z - 4],
    to: [RIGHT + 4, 3.4, z + 4],
    ...{ round: 2, material: WOOD },
  });
  const across = (x: number): Part => ({
    from: [x - 4, -2, -DEEP],
    to: [x + 4, 3.4, DEEP],
    ...{ round: 2, material: { ...WOOD, along: "z" } },
  });
  const line = (z: number): Part => ({
    from: [LEFT + 4, 0, z - 0.4],
    to: [RIGHT - 4, 0.2, z + 0.4],
    ...{ round: 0.1, material: BRASS },
  });
  return [
    { from: [LEFT, -3, -DEEP], to: [RIGHT, 0, DEEP], round: 0, material: FELT },
    ...[along(-DEEP - 4), along(DEEP + 4), across(LEFT), across(RIGHT)],
    ...[line(-DEEP + 5), line(DEEP - 5)],
  ];
}
export const rouletteScenery: Scenery = {
  parts: parts(),
  signs: {
    cloth: {
      ...{ at: [0, 0.03, 0], width: CLOTH.x * 2 + 1, height: CLOTH.z * 2 + 1 },
      ...{ faces: "up", sharp: 20, paint: cloth },
    },
  },
  show: CLOTH_SHOT.show,
  reach: { from: [LEFT - 8, -3, -DEEP - 8], to: [RIGHT + 8, 14, DEEP + 8] },
};
