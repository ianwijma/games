/**
 * The table of the site as a blackjack table. The felt, the wood, the chips and the light are those of all
 * card games on the site (`draw/site.ts` in `@games/cards`). Here is what a dealer has on it.
 */
import {
  BRASS,
  CHIP,
  feltRing,
  lie,
  type Places,
  type Shown,
  siteTable,
  type TableScenery,
} from "@games/cards";
import type { Material, Paint, Part, Point, Sign } from "@games/stage";

export { CLAY, siteLook } from "@games/cards";

const PLAIN = '"Nunito", ui-rounded, "SF Pro Rounded", system-ui, "Segoe UI", sans-serif';
const FELT = { colour: "#25785a", dark: "#154a34" } as const;
const DARK: Material = { kind: "plain", colour: "#241a15" };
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

/** What stands in front of the dealer. */
function dealerParts(): Part[] {
  const [left, right] = [column(0) - 2.3, column(COLUMNS.length - 1) + 2.3];
  return [
    // The tray with their chips.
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
      paint: feltRing(r),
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
  const { parts, reach } = siteTable(FELT, { back: BACK, front: FRONT, deep: 15 });
  return {
    parts: [...parts, ...dealerParts()],
    signs: signs(places, own, seats),
    ...{ show, reach },
    close: [
      [-11, 0, z + 14],
      [11, 0, z + 14],
      [-10, 0, z - 9],
      [10, 0, z - 9],
    ],
  };
}
