/** The poker table of the site: blue felt, so you see at once that it is not the one of blackjack. */
import { CUP, feltRing, type PokerPlaces, siteTable, type TableScenery } from "@games/cards/poker";
import type { Point, Sign } from "@games/stage";

const FELT = { colour: "#2a6386", dark: "#163a54" } as const;
/** From the names of the others to the cards in your hand. */
const [FAR, NEAR] = [-28.9, 27] as const;

/** Where the cups go. */
function signs(places: PokerPlaces, seats: readonly number[]): Record<string, Sign> {
  return Object.fromEntries(
    seats.map((seat): [string, Sign] => {
      const { x, z, size = 1 } = places.bet(seat);
      const r = CUP.radius * size;
      const wide = r * 2 + 1.4;
      return [
        `bet${seat}`,
        {
          ...{ at: [x, 0.02, z], width: wide, height: wide, faces: "up", sharp: 34 },
          paint: feltRing(r),
        },
      ];
    }),
  );
}

export function scenery(places: PokerPlaces, seats: readonly number[]): TableScenery {
  const show: Point[] = [
    [-16.9, 0, NEAR],
    [16.9, 0, NEAR],
    [-16, 0, FAR],
    [16, 0, FAR],
  ];
  return {
    ...siteTable(FELT, { back: FAR - 3.4, front: NEAR + 2.4 }),
    signs: signs(places, seats),
    show,
    // The hands of the others and the five cards, when everybody holds their breath.
    close: [
      [-14, 0, 9],
      [14, 0, 9],
      [-13, 0, -27],
      [13, 0, -27],
    ],
  };
}
