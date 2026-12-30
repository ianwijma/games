/**
 * The table of the site: the show of `@games/wheels/table`, with the look of the site, the chips of `money.ts` and the names on
 * the numbers.
 */
import { copyOf } from "@games/react";
import type { Plate } from "@games/wheels";
import {
  chipShape,
  createRoulettePlay,
  HIGH_CLOTH,
  markerShape,
  type RouletteHud,
  type RoulettePlay,
} from "@games/wheels/table";
import type { View } from "./game";
import { colourOf, inkOn, LOOK, scenery, TABLE_SHOT, wheelShot, worthColour } from "./look";
import { pileOf } from "./money";

export type Hud = RouletteHud<View>;
export interface Play extends RoulettePlay<View> {
  /** For somebody who tells us what is wrong. */
  picture(): HTMLCanvasElement | null;
}

/** `least`: the smallest chip at this table, now. */
export function createPlay(
  canvas: HTMLCanvasElement,
  options: {
    own: number;
    names: readonly string[];
    calm: boolean;
    least(): number;
    serverNow(): number;
  },
): Play {
  const { own, names, calm, least, serverNow } = options;
  const play = createRoulettePlay<View>(canvas, {
    ...{ own, calm, now: serverNow, plan: HIGH_CLOTH, look: LOOK, scenery },
    shots: {
      cloth: TABLE_SHOT,
      wheel: ({ width, height }) => wheelShot(width < height ? 64 : 56),
    },
    shapes: { chip: chipShape(), marker: markerShape(LOOK.metal) },
    dye: (seat, worth) => (seat === own ? worthColour(worth) : colourOf(seat)),
    pile: (much, mine, taps) => pileOf(much, least(), mine ? taps : null),
    plates: ({ owners }) =>
      owners.map((seat): Plate | null => {
        if (seat === null) return null;
        const colour = colourOf(seat);
        return { colour, ink: inkOn(colour), text: names[seat] ?? "?" };
      }),
    gained: ({ gains }) => gains[own] ?? 0,
  });
  return Object.assign(play, {
    // What a graphics card drew is gone after the picture: so it draws it again, and this copies it at once.
    picture: () => (play.again() ? copyOf(canvas) : null),
  });
}
