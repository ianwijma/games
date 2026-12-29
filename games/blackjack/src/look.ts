/** The table of the site as a blackjack table: felt, wood and brass, in the light of one lamp. */
import {
  CHIP,
  lie,
  type Places,
  plainChip,
  plainFace,
  type Shown,
  type TableLook,
  type TableScenery,
} from "@games/cards";
import type { Colour, Material, Paint, Part, Point, Sign } from "@games/stage";

const [INK, PAPER, CREAM] = ["#2b211a", "#f7f0e1", "#fffaf0"] as const;
const DISPLAY = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const PLAIN = '"Nunito", ui-rounded, "SF Pro Rounded", system-ui, "Segoe UI", sans-serif';

/** What a chip of this value looks like: its clay, and the blocks in it. As in the coin pusher. */
export const CLAY: Readonly<Record<number, readonly [Colour, Colour]>> = {
  1: ["#3f8fd9", CREAM],
  5: ["#e2574c", CREAM],
  25: ["#9a68d1", CREAM],
  100: ["#2a2220", "#e0ab45"],
  500: ["#e0ab45", CREAM],
};

const FELT: Material = { kind: "felt", colour: "#25785a", dark: "#154a34" };
const WOOD: Material = { kind: "wood", colour: "#94623a", dark: "#5a371e" };
const BRASS: Material = { kind: "metal", colour: "#f0c56a", dark: "#8a5f10" };
const DARK: Material = { kind: "plain", colour: "#241a15" };

/** Half as wide as the table is, with its rail. On a phone that stands up you do not see the sides. */
const HALF = 27;
const [BACK, FRONT] = [-31, 28] as const;

/** The columns of chips in front of the dealer: what they are worth, and how many are in a full one. */
const COLUMNS = [
  [500, 6],
  [100, 9],
  [25, 13],
  [25, 12],
  [5, 14],
  [1, 11],
] as const;
const APART = 3.7;
const RACK = { z: -25.2, size: 0.86 } as const;
const column = (k: number) => (k - (COLUMNS.length - 1) / 2) * APART;

/** The chips that a dealer has left, from 0 to 1. The last one goes when nothing is left. */
export function bankPieces(part: number): Shown[] {
  return COLUMNS.flatMap(([value, many], k) => {
    const left = part <= 0 ? 0 : Math.max(k === 4 ? 1 : 0, Math.round(many * Math.min(1, part)));
    return Array.from({ length: left }, (_, n): Shown => {
      const spot = {
        x: column(k) + Math.sin(k * 5 + n * 2.3) * 0.05,
        ...{ z: RACK.z, y: 0.35 + n * CHIP.thick * RACK.size, size: RACK.size },
      };
      const pose = { ...lie(spot), turn: Math.sin(k * 7 + n * 3.1) * 3 };
      return { id: `bank${k}.${n}`, kind: "chip", face: value, pose };
    });
  });
}

function parts(): Part[] {
  const rail = 1.7;
  const side = (x: number): Part[] => [
    {
      from: [x - rail, -2, BACK - 1],
      to: [x + rail, 2.4, FRONT + 1],
      ...{ round: 1.6, material: { ...WOOD, along: "z" } },
    },
  ];
  const [left, right] = [column(0) - 2.3, column(COLUMNS.length - 1) + 2.3];
  return [
    { from: [-HALF, -3, BACK], to: [HALF, 0, FRONT], round: 0, material: FELT },
    { from: [-HALF, -2, BACK - 3], to: [HALF, 2.6, BACK + 0.6], round: 1.6, material: WOOD },
    // In front it is broad: that is what your buttons lie on.
    {
      from: [-HALF - rail, -2, FRONT - 0.6],
      to: [HALF + rail, 2.6, FRONT + 15],
      ...{ round: 1.6, material: WOOD },
    },
    ...side(-HALF),
    ...side(HALF),
    // A line of brass along the wood.
    { from: [-HALF, 0, BACK + 0.7], to: [HALF, 0.12, BACK + 1], round: 0.05, material: BRASS },
    { from: [-HALF, 0, FRONT - 1], to: [HALF, 0.12, FRONT - 0.7], round: 0.05, material: BRASS },
    // The tray with the chips of the dealer.
    {
      from: [left, 0, RACK.z - 2.3],
      to: [right, 0.35, RACK.z + 2.3],
      ...{ round: 0.1, material: DARK },
    },
    ...([-2.3, 2.3] as const).map(
      (z): Part => ({
        from: [left - 0.3, 0, RACK.z + z - 0.2],
        to: [right + 0.3, 1, RACK.z + z + 0.2],
        ...{ round: 0.2, material: BRASS },
      }),
    ),
    ...[left - 0.1, right + 0.1].map(
      (x): Part => ({
        from: [x - 0.2, 0, RACK.z - 2.3],
        to: [x + 0.2, 1, RACK.z + 2.3],
        ...{ round: 0.2, material: BRASS },
      }),
    ),
    // The shoe that the cards come out of, and the box where they go.
    {
      from: [12.4, 0, -28.5],
      to: [20.4, 4, -21.2],
      ...{ round: 0.5, material: DARK },
    },
    { from: [12.2, 0, -21.5], to: [20.6, 1.4, -20.9], round: 0.2, material: BRASS },
    { from: [-19.6, 0, -28.4], to: [-12.6, 0.5, -19.2], round: 0.2, material: DARK },
  ];
}

const ring =
  (r: number): Paint =>
  (ctx) => {
    ctx.strokeStyle = "rgb(255 250 240 / 0.42)";
    ctx.lineWidth = 0.14;
    for (const each of [r, r + 0.42]) {
      ctx.beginPath();
      ctx.arc(0, 0, each, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 0.07;
    }
  };

/** Words along a wide arc, as on every real table. */
const arc =
  (text: string, size: number, radius: number): Paint =>
  (ctx) => {
    ctx.fillStyle = "rgb(255 250 240 / 0.5)";
    ctx.font = `800 ${size}px ${PLAIN}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const all = [...text];
    const wide = all.map((c) => ctx.measureText(c).width + size * 0.14);
    let x = -wide.reduce((a, b) => a + b, 0) / 2;
    for (const [i, c] of all.entries()) {
      const own = wide[i] as number;
      const a = (x + own / 2) / radius;
      ctx.save();
      ctx.translate(Math.sin(a) * radius, radius - Math.cos(a) * radius);
      ctx.rotate(a);
      ctx.fillText(c, 0, 0);
      ctx.restore();
      x += own;
    }
  };

function signs(places: Places, own: number | null, seats: readonly number[]): Record<string, Sign> {
  const all: Record<string, Sign> = {};
  for (const seat of seats) {
    const { x, z, size = 1 } = places.bet(seat, 0, 1);
    const r = 2.6 * size;
    const wide = r * 2 + 1.4;
    all[`bet${seat}`] = {
      ...{ at: [x, 0.02, z], width: wide, height: wide, faces: "up", sharp: 34 },
      paint: ring(r),
    };
  }
  // With friends there is no room for it. Then it is only in the menu.
  if (seats.length < 2 || own === null) {
    all.pays = {
      ...{ at: [0, 0.02, -3.2], width: 32, height: 4, faces: "up" },
      paint: arc("AN ACE WITH A TEN PAYS 3 TO 2", 1.08, 60),
    };
  }
  return all;
}

export function siteLook(cardBack: Paint): TableLook {
  const style = { black: "#241d19", red: "#c8322b", font: DISPLAY } as const;
  return {
    face: (card) => plainFace(card, style),
    back: cardBack,
    paper: CREAM,
    chips: Object.fromEntries(
      Object.entries(CLAY).map(([value, clay]) => [
        value,
        plainChip(Number(value), clay, { paper: PAPER, ink: INK, font: DISPLAY }),
      ]),
    ),
    room: "#1a1411",
    light: {
      from: [-0.3, 1, -0.34],
      ...{ sun: "#fff4e2", strength: 0.8, sky: "#fff1dc", ground: "#6b5a48", around: 0.42 },
    },
    view: { tilt: [56, 70], wide: 0.24 },
  };
}

/** What stands on the table for these seats. `own`: yours, or null when you only look. */
export function scenery(
  places: Places,
  own: number | null,
  seats: readonly number[],
): TableScenery {
  const show: Point[] = [
    [-16.9, 0, 25.4],
    [16.9, 0, 25.4],
    [-15.6, 3, -27.6],
    [15.6, 3, -27.6],
  ];
  const { z } = places.dealer(0, 2);
  return {
    parts: parts(),
    signs: signs(places, own, seats),
    show,
    close: [
      [-11, 0, z + 14],
      [11, 0, z + 14],
      [-10, 0, z - 9],
      [10, 0, z - 9],
    ],
    reach: { from: [-HALF - 3, -3, BACK - 4], to: [HALF + 3, 14, FRONT + 8] },
  };
}
