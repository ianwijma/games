/** The machine as boxes, part by part. What is not in the setup is not in the list. */
import type { Colour, Facts, Material, Part, Point, Turn } from "@games/chip-pusher";
import { METER } from "./game";
import { lanesOf, type Setup } from "./setup";

/** The table of the site, standing up: its felt, wood and brass (`packages/react/src/table.css`). */
const RAIL: Material = { kind: "wood", colour: "#94623a", dark: "#5c391f" };
const DARK: Material = { kind: "wood", colour: "#7a4e2c", dark: "#442a17", along: "z" };
const BRASS: Material = { kind: "metal", colour: "#e9b550", dark: "#a87619" };
const FELT: Material = { kind: "felt", colour: "#1f6b4a", dark: "#154a34" };
const HOLE: Material = { kind: "plain", colour: "#1a1411" };
const [ON, OFF]: [Colour, Colour] = ["#ffc93c", "#47300f"];

/** How far the cabinet goes on beside the table, and the gap in it. */
const RIM = 3.6;
const GAP = 2.6;

/** The numbers of the lamps: those of the meter, one for every lane, and one for every dispenser. */
export const LAMP = { meter: 0, lane: METER, dispenser: { left: METER + 16, right: METER + 17 } };

/** Where the plate with the jackpot hangs: its middle, and the top of the machine. */
export function heights(f: Facts) {
  if (!f.pins) return { plate: 19.8, line: 15.75, top: 25, back: f.back };
  // Above the board with the pins, and that leans back.
  const { y, z, lean } = f.pins;
  const long = f.pins.start + 2.4;
  const [top, back] = [y + long * Math.cos(lean), z - long * Math.sin(lean)];
  return { plate: top + 6.2, line: top + 1.65, top: top + 10.2, back };
}

export function cabinet(f: Facts, setup: Setup): Part[] {
  return [
    ...table(f),
    ...sides(f),
    ...(f.pins ? pinBoard(f, f.pins, setup) : straightBack(f)),
    ...header(f),
    ...tray(f),
    ...f.dispensers.flatMap((at) => dispenser(f, at)),
    ...(setup.lamps ? meter(f) : []),
  ];
}

function table(f: Facts): Part[] {
  const w = f.halfWidth;
  const floor = f.tray?.floor ?? -9;
  return [
    { from: [-w, -2.2, f.back - 2], to: [w, 0, f.front], round: 0.12, material: FELT },
    // The brass edge you win over, and the dark under it.
    {
      from: [-w, -1.7, f.front - 0.3],
      to: [w, -0.1, f.front + 0.22],
      round: 0.12,
      material: BRASS,
    },
    { from: [-w, floor, f.front - 1.2], to: [w, -1.5, f.front - 0.05], material: HOLE },
    // The shelf has a wooden front, as the rail around the table on the site.
    {
      from: [0.02 - w, 0.02, f.back - f.front],
      to: [w - 0.02, f.shelfTop, -0.45],
      round: 0.08,
      material: FELT,
      moves: "shelf",
    },
    {
      from: [0.02 - w, 0.02, -0.6],
      to: [w - 0.02, f.shelfTop + 0.01, 0],
      round: 0.18,
      material: RAIL,
      moves: "shelf",
    },
    // The brass strip that holds the chips while the shelf goes back.
    {
      from: [-w, f.shelfTop + 0.06, f.back - 1.2],
      to: [w, 4, f.back - 0.02],
      round: 0.2,
      material: BRASS,
    },
  ];
}

/** Without pins: a wall behind the shelf, and the slot on a rail in front of it. */
function straightBack(f: Facts): Part[] {
  const [w, out] = [f.halfWidth, f.halfWidth + RIM];
  const { y, z } = f.slot;
  const top = heights(f).top;
  return [
    {
      from: [-out, f.tray?.floor ?? -9, f.back - 4],
      to: [out, top, f.back - 0.9],
      round: 1.3,
      material: RAIL,
    },
    {
      from: [1.9 - out, 4.4, f.back - 1.2],
      to: [out - 1.9, top - 1.9, f.back - 0.7],
      round: 0.24,
      material: FELT,
    },
    {
      from: [2 - w, y + 1.4, z - 2.7],
      to: [w - 2, y + 2.2, z - 1.9],
      round: 0.38,
      material: BRASS,
    },
    {
      from: [-1.75, y + 0.1, z - 2.9],
      to: [1.75, y + 3.5, z + 1],
      round: 0.5,
      material: RAIL,
      moves: "slot",
    },
  ];
}

/** The board with the pins, and the slot on a rail at its top. */
function pinBoard(f: Facts, pins: NonNullable<Facts["pins"]>, setup: Setup): Part[] {
  const [w, out] = [f.halfWidth, f.halfWidth + RIM];
  const { y, z, start, radius } = pins;
  // All of it stands upright here, and leans back around the lower edge.
  const turn: Turn = { at: [0, y, z], back: pins.lean };
  const top = y + start + 2.8;
  const parts: Part[] = [
    { from: [-w, y - 0.7, z - 1.2], to: [w, top, z], round: 0.12, material: FELT, turn },
    // The rail that the slot runs on, and the slot: a chip comes out under it.
    {
      from: [-w, y + start + 1.15, z + 0.35],
      to: [w, y + start + 1.75, z + 0.95],
      round: 0.3,
      material: BRASS,
      turn,
    },
    {
      from: [-1.75, y + start + 0.35, z + 0.24],
      to: [1.75, y + start + 2.5, z + 1.7],
      round: 0.5,
      material: RAIL,
      moves: "slot",
      turn,
    },
    // Under the board: its lip, and the dark behind it.
    {
      from: [-out, y - 2.2, f.back - 3],
      to: [out, y - 0.35, z - 0.25],
      round: 0.3,
      material: RAIL,
    },
    {
      from: [-out, f.tray?.floor ?? -9, f.back - 4],
      to: [out, y - 1.5, f.back - 0.9],
      material: DARK,
    },
  ];
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-out, -w] : [w, out];
    parts.push({
      from: [a, y - 1.1, z - 1.6],
      to: [b, top + 0.4, z + 1.1],
      round: 0.7,
      material: { ...RAIL, along: "y" },
      turn,
    });
  }
  for (const { x, up } of pins.at) {
    // Those in the side rails are half as thick to see.
    parts.push({
      from: [x - radius, y + up - radius, z - 0.2],
      to: [x + radius, y + up + radius, z + 0.8],
      round: radius,
      material: BRASS,
      turn,
    });
  }
  if (setup.lane && setup.lamps) {
    for (const [i, { from, to }] of lanesOf(f).entries()) {
      parts.push({
        from: [from + 0.55, y + 0.1, z - 0.2],
        to: [to - 0.55, y + 1.25, z + 0.03],
        round: 0.03,
        material: { kind: "lamp", colour: ON, dark: "#123f2c", lamp: LAMP.lane + i },
        turn,
      });
    }
  }
  return parts;
}

/** The plate with the jackpot, and the wall it hangs on. */
function header(f: Facts): Part[] {
  const out = f.halfWidth + RIM;
  const { plate, top, back } = heights(f);
  const hang: Part = {
    from: [-7.4, plate - 2.7, back - 0.9],
    to: [7.4, plate + 2.7, back - 0.2],
    round: 0.34,
    material: BRASS,
  };
  if (!f.pins) return [hang];
  return [
    hang,
    { from: [-out, plate - 7, back - 4], to: [out, top, back - 0.9], round: 1.3, material: RAIL },
    {
      from: [1.9 - out, plate - 6, back - 1.2],
      to: [out - 1.9, top - 1.4, back - 0.7],
      round: 0.24,
      material: FELT,
    },
  ];
}

/** The side walls, and the gaps in front of them where chips are lost. */
function sides(f: Facts): Part[] {
  const [w, out] = [f.halfWidth, f.halfWidth + RIM];
  const { floor, deep } = f.tray ?? { floor: -9, deep: 12 };
  const board = f.front + deep;
  return [-1, 1].flatMap((s) => {
    const side = (a: number, b: number): [number, number] => (s < 0 ? [-b, -a] : [a, b]);
    const [inner, outer] = side(w, out);
    const [gapIn, gapOut] = side(w + GAP, out);
    const [holeIn, holeOut] = side(w, w + GAP);
    return [
      {
        from: [inner, floor, f.back - 2],
        to: [outer, 6.5, f.wallEnd],
        round: 1.2,
        material: DARK,
      },
      // Beyond the gap the side goes on, lower. What falls in between is lost.
      {
        from: [gapIn, floor - 2, f.wallEnd - 1],
        to: [gapOut, 1.4, board + 1],
        round: 0.45,
        material: DARK,
      },
      {
        from: [holeIn, floor - 1, f.wallEnd - 1],
        to: [holeOut, floor + 0.6, board],
        material: HOLE,
      },
    ] satisfies Part[];
  });
}

/** Where you see what you won, and the board in front of it. */
function tray(f: Facts): Part[] {
  const [w, out] = [f.halfWidth, f.halfWidth + RIM];
  const { floor, deep, wall } = f.tray ?? { floor: -9, deep: 12, wall: 0.6 };
  const board = f.front + deep;
  return [
    { from: [-w, floor - 2, f.front - 1], to: [w, floor, board + 1], material: FELT },
    {
      from: [-out, floor - 9, board - 0.1],
      to: [out, -3.4, board + 3],
      round: 0.9,
      material: RAIL,
    },
    ...[-1, 1].map((s): Part => {
      const [a, b] = s < 0 ? [-w - wall, -w] : [w, w + wall];
      return { from: [a, floor, f.front - 0.1], to: [b, -2.4, board], round: 0.2, material: DARK };
    }),
  ];
}

/** How thick the pile in a dispenser is, with what holds it. */
const THICK = 1.45;

/**
 * A stand on the side wall that holds a pile upright. All of it is beside the table, so it hides no chips.
 * The pile itself comes from the drawer.
 */
function dispenser(f: Facts, { side, foot, slope }: Facts["dispensers"][number]): Part[] {
  const s = side === "right" ? 1 : -1;
  const [x, y, z] = foot;
  const { width, long } = f.card;
  const half = long / 2 + 0.12;
  const turn: Turn = { at: foot, left: s * slope };
  /** All of it lies flat here. `out`: from its foot to its top. `up`: to the side that looks at the table. */
  const box = (
    out: readonly [number, number],
    up: readonly [number, number],
    deep: readonly [number, number],
    round: number,
    material: Material,
  ): Part => {
    const [a, b] = [x + s * out[0], x + s * out[1]];
    return {
      from: [Math.min(a, b), y + up[0], z + deep[0]],
      to: [Math.max(a, b), y + up[1], z + deep[1]],
      round,
      material,
      turn,
    };
  };
  const post = [s * (f.halfWidth + 0.7), s * (f.halfWidth + RIM - 0.7)] as const;
  return [
    // The post it stands on.
    {
      from: [Math.min(...post), 5.5, z - 2.6],
      to: [Math.max(...post), y - 0.5, z + 2.6],
      round: 0.3,
      material: DARK,
    },
    // The board behind it, the edge it stands on, and a side at both ends.
    box([-0.4, width + 0.4], [-THICK - 0.4, -THICK], [-half - 0.4, half + 0.4], 0.18, {
      ...RAIL,
      along: "z",
    }),
    box([-0.4, -0.04], [-THICK - 0.4, 0.22], [-half - 0.4, half + 0.4], 0.14, BRASS),
    box([-0.4, 0.4], [0.06, 0.22], [-half - 0.4, half + 0.4], 0.08, BRASS),
    ...[-half - 0.4, half + 0.02].map((at) =>
      box([-0.4, width * 0.8], [-THICK - 0.4, 0.22], [at, at + 0.38], 0.16, RAIL),
    ),
    // It lights up on the side that looks at you when something comes.
    box([0.3, width * 0.74], [-THICK + 0.1, -0.12], [half + 0.2, half + 0.75], 0.27, {
      kind: "lamp",
      colour: ON,
      dark: OFF,
      lamp: LAMP.dispenser[side],
    }),
  ];
}

/**
 * Two rows of lamps that say how far the next card is, one down each side. They go on from the top, left
 * and right in turn, and end at the dispensers: that is where the card comes from.
 */
function meter(f: Facts): Part[] {
  const [each, r] = [METER / 2, 0.5];
  // On the rails beside the pins, or on the wall when there are none.
  const [x, low, high, z] = f.pins
    ? [f.halfWidth + RIM / 2, f.pins.y + 2.2, f.pins.y + f.pins.start + 1.7, f.pins.z + 1.1]
    : [f.halfWidth - 0.1, 8.6, heights(f).top - 3.2, f.back - 0.7];
  const turn: Turn | null = f.pins && { at: [0, f.pins.y, f.pins.z], back: f.pins.lean };
  const at = (row: number) => high - ((high - low) * row) / (each - 1);
  const parts: Part[] = [-1, 1].map((s) => ({
    from: [s * x - 0.85, low - 0.9, z - 0.3],
    to: [s * x + 0.85, high + 0.9, z + 0.12],
    round: 0.2,
    material: BRASS,
    ...(turn && { turn }),
  }));
  for (let i = 0; i < METER; i++) {
    const [cx, cy] = [i % 2 === 0 ? -x : x, at(i >> 1)];
    parts.push({
      from: [cx - r, cy - r, z - r + 0.2],
      to: [cx + r, cy + r, z + r + 0.2],
      round: r,
      material: { kind: "lamp", colour: ON, dark: OFF, lamp: LAMP.meter + i },
      ...(turn && { turn }),
    });
  }
  return parts;
}

/** What has to be in the picture: the plate at the top, both sides, and the board in front. */
export function outline(f: Facts): Point[] {
  const out = f.halfWidth + RIM;
  const board = f.front + (f.tray?.deep ?? 0);
  const { top, back } = heights(f);
  const points: Point[] = [
    [-out, top + 0.4, back - 1],
    [out, top + 0.4, back - 1],
    [-out - 0.1, 6.5, f.wallEnd],
    [out + 0.1, 6.5, f.wallEnd],
    [0, -3.4, board + 3],
  ];
  for (const { foot, slope } of f.dispensers) {
    // The outer corner at the top of the board behind the pile.
    const [x, y, z] = foot;
    const [long, thick] = [f.card.width + 0.4, THICK + 0.4];
    const out = long * Math.cos(slope) + thick * Math.sin(slope);
    points.push([x + Math.sign(x) * out, y + long * Math.sin(slope), z + 5]);
  }
  return points;
}
