/**
 * What stands on the blackjack table of a casino: cloth, wood and brass, the rack of the dealer, the shoe, and the rings for the
 * chips. How all of it looks is in `designer/cardlook.ts`.
 */
import { CHIP, lie, type Places, type Shown, type TableScenery } from "@games/cards";
import type { Material, Part, Point, Sign } from "@games/stage";
import { BRASS, DARK, ring, STRAIGHT, WOOD } from "../cardlook";

export { casinoLook, chipText, clayOf, STRAIGHT, valuesOf } from "../cardlook";

const FELT: Material = { kind: "felt", colour: "#1f7a5c", dark: "#124534" };

const HALF = 27;
const [BACK, FRONT] = [-31, 28] as const;
const RACK = { z: -25.4, size: 0.86, apart: 3.7 } as const;
const column = (k: number, of: number) => (k - (of - 1) / 2) * RACK.apart;
/** How many chips stand in a column. A casino never runs out. */
const FULL = [8, 11, 14, 12, 9, 6] as const;
/** The chips in front of the dealer. */
export function rackOf(chips: readonly number[]): Shown[] {
  return FULL.flatMap((many, k) =>
    Array.from({ length: many }, (_, n): Shown => {
      const spot = {
        x: column(k, FULL.length) + Math.sin(k * 5 + n * 2.3) * 0.05,
        ...{ z: RACK.z, y: 0.35 + n * CHIP.thick * RACK.size, size: RACK.size },
      };
      const pose = { ...lie(spot), turn: Math.sin(k * 7 + n * 3.1) * STRAIGHT };
      return { id: `rack${k}.${n}`, kind: "chip", face: chips[k % chips.length] ?? 1, pose };
    }),
  );
}

function parts(): Part[] {
  const wide = column(FULL.length - 1, FULL.length) + 2.3;
  const rail = (x: number): Part => ({
    from: [x - 1.7, -2, BACK - 1],
    to: [x + 1.7, 2.4, FRONT + 1],
    ...{ round: 1.2, material: { ...WOOD, along: "z" } },
  });
  return [
    { from: [-HALF, -3, BACK], to: [HALF, 0, FRONT], round: 0, material: FELT },
    { from: [-HALF, -2, BACK - 3], to: [HALF, 2.6, BACK + 0.6], round: 1.2, material: WOOD },
    { from: [-HALF, -2, FRONT - 0.6], to: [HALF, 2.6, FRONT + 9], round: 1.2, material: WOOD },
    ...[rail(-HALF), rail(HALF)],
    { from: [-HALF, 0, FRONT - 1.2], to: [HALF, 0.2, FRONT - 0.7], round: 0.05, material: BRASS },
    // The rack of the dealer.
    { from: [-wide, 0, RACK.z - 2.3], to: [wide, 0.35, RACK.z + 2.3], round: 0, material: DARK },
    ...[-2.4, 2.4].map(
      (z): Part => ({
        from: [-wide - 0.3, 0, RACK.z + z - 0.25],
        to: [wide + 0.3, 1, RACK.z + z + 0.25],
        ...{ round: 0.1, material: BRASS },
      }),
    ),
    // The shoe that the cards come out of, and the box where they go.
    { from: [12.4, 0, -28.5], to: [20.4, 4, -21.2], round: 0.3, material: DARK },
    { from: [12.2, 0, -21.6], to: [20.6, 1.4, -20.9], round: 0.1, material: BRASS },
    { from: [-19.6, 0, -28.4], to: [-12.6, 0.5, -19.2], round: 0.1, material: DARK },
  ];
}

function signs(places: Places, seats: readonly number[]): Record<string, Sign> {
  return Object.fromEntries(
    seats.map((seat): [string, Sign] => {
      const { x, z, size = 1 } = places.bet(seat, 0, 1);
      const wide = 2.7 * size * 2 + 1.4;
      const at = [x, 0.03, z] as const;
      return [
        `bet${seat}`,
        { at, width: wide, height: wide, faces: "up", paint: ring(2.7 * size) },
      ];
    }),
  );
}

/** What stands on the table for these seats, and what of it has to be in the picture. */
export function casinoScenery(
  places: Places,
  _own: number | null,
  seats: readonly number[],
): TableScenery {
  const show: Point[] = [
    [-15.5, 0, 25],
    [15.5, 0, 25],
    // Up to the highest chip in the rack.
    [-15.5, 5, -27.4],
    [15.5, 5, -27.4],
  ];
  const { z } = places.dealer(0, 2);
  return {
    ...{ parts: parts(), signs: signs(places, seats), show },
    close: [
      [-11, 0, z + 14],
      [11, 0, z + 14],
      [-10, 0, z - 9],
      [10, 0, z - 9],
    ],
    reach: { from: [-HALF - 3, -3, BACK - 4], to: [HALF + 3, 14, FRONT + 8] },
  };
}
