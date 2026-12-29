/**
 * What stands on the poker table of a casino: blue cloth, so you see at once that it is not blackjack, wood and brass, and a ring
 * for every cup. How all of it looks is in `designer/cardlook.ts`.
 */
import { CUP, type PokerPlaces, type TableScenery } from "@games/cards/poker";
import type { Material, Part, Point, Sign } from "@games/stage";
import { BRASS, ring, WOOD } from "../cardlook";

const FELT: Material = { kind: "felt", colour: "#2a62a0", dark: "#173a66" };

/** How wide the table is, where it ends, and what of it has to be in the picture. For a low picture: see `pokerPlaces`. */
const [HIGH, LOW] = [
  { half: 22, back: -33, front: 29, far: [15, -29.5], near: [16.4, 26.4] },
  { half: 29, back: -31, front: 19.4, far: [23.5, -26.2], near: [21.5, 17] },
] as const;

function parts({ half, back, front }: typeof HIGH | typeof LOW): Part[] {
  const rail = (x: number): Part => ({
    from: [x - 1.7, -2, back - 1],
    to: [x + 1.7, 2.4, front + 1],
    ...{ round: 1.2, material: { ...WOOD, along: "z" } },
  });
  return [
    { from: [-half, -3, back], to: [half, 0, front], round: 0, material: FELT },
    { from: [-half, -2, back - 3], to: [half, 2.6, back + 0.6], round: 1.2, material: WOOD },
    { from: [-half, -2, front - 0.6], to: [half, 2.6, front + 9], round: 1.2, material: WOOD },
    ...[rail(-half), rail(half)],
    { from: [-half, 0, front - 1.2], to: [half, 0.2, front - 0.7], round: 0.05, material: BRASS },
  ];
}

function signs(places: PokerPlaces, seats: readonly number[]): Record<string, Sign> {
  return Object.fromEntries(
    seats.map((seat): [string, Sign] => {
      const { x, z, size = 1 } = places.bet(seat);
      const r = CUP.radius * size - 0.2;
      const wide = r * 2 + 1.4;
      return [
        `bet${seat}`,
        { at: [x, 0.03, z], width: wide, height: wide, faces: "up", paint: ring(r) },
      ];
    }),
  );
}

export const pokerScenery =
  (low: boolean) =>
  (places: PokerPlaces, seats: readonly number[]): TableScenery => {
    const table = low ? LOW : HIGH;
    const { half, back, front, far, near } = table;
    const show = [far, near].flatMap(([x, z]): Point[] => [
      [-x, 0, z],
      [x, 0, z],
    ]);
    const { z } = places.board(0);
    return {
      ...{ parts: parts(table), signs: signs(places, seats), show },
      // The hands of the others and the five cards, when everybody holds their breath.
      close: [
        [-far[0] + 2, 0, back + 5],
        [far[0] - 2, 0, back + 5],
        [-14, 0, z + 7],
        [14, 0, z + 7],
      ],
      reach: { from: [-half - 3, -3, back - 4], to: [half + 3, 14, front + 8] },
    };
  };
