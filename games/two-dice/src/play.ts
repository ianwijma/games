/** The table of an evening on one page: the shared one of `@games/tumble/table`, with the cloth, the chips and the tunes of this game. */
import { TUNES } from "@games/cards";
import { copyOf } from "@games/react";
import type { Engine } from "@games/tumble";
import {
  createDicePlay,
  type Hud as HudOf,
  type Play as PlayOf,
  type PlayOptions,
} from "@games/tumble/table";
import { betChips, onChips } from "./chips";
import { BETS, puckAt } from "./cloth";
import type { View } from "./game";
import { closeTo, colourOf, DICE, LOOK, PRINT, scenery, WHOLE } from "./look";
import { smallest } from "./odds";
import type { Cloth } from "./print";

export type { Sent } from "@games/tumble/table";
/** What the screen around the table may know by now. */
export type Hud = HudOf<View>;
export interface Play extends Omit<PlayOf<View>, "redraw"> {
  /** For somebody who tells us what is wrong. */
  picture(): HTMLCanvasElement | null;
}

/** So high is the big number with its words, in CSS pixels. */
const NUMBER = 122;

export function createPlay(
  canvas: HTMLCanvasElement,
  engine: Engine,
  { own, calm }: { own: number; calm: boolean },
): Play {
  const options: PlayOptions<View, Cloth> = {
    ...{ own, calm, fields: BETS, below: NUMBER, dye: colourOf },
    look: (cloth) => ({ stage: LOOK, dice: DICE, scenery: scenery(cloth) }),
    blank: {
      ...{ mode: "number", point: null, chip: 10, sum: null },
      ...{ lit: [], kept: [], turns: 0 },
    },
    clothOf: (view) => ({
      ...{ mode: view.config.mode, point: view.point, chip: smallest(view.config.each) },
      sum: view.phase === "throw" || !view.roll ? null : view.roll.eyes[0] + view.roll.eyes[1],
      ...{ lit: view.lit, kept: view.kept, turns: view.turns },
    }),
    chipsOf({ config, bets, on, pots }) {
      if (config.mode === "number") return betChips(bets, own);
      return config.mode === "jump" ? onChips(on, pots, own) : [];
    },
    // What is gone after a 7 is lost, but for who was on the 7: that comes home.
    lost(view, id) {
      const [seat = 0] = id.split(".").map(Number);
      return (view.losses[seat] ?? 0) > 0 && (view.gains[seat] ?? 0) === 0;
    },
    puckAt: ({ point }) => (point === null ? null : puckAt(point)),
    shakes: ({ chairs, thrower }) => chairs[thrower]?.guest !== null,
    shots: { whole: WHOLE, print: PRINT, close: closeTo },
    tune(view, before) {
      if (view.phase !== "told" || before.phase === "told") return null;
      const [won, lost] = [view.gains[own] ?? 0, view.losses[own] ?? 0];
      if (view.config.mode === "board" && view.kept.length === 6) return TUNES.natural;
      if (won <= lost) return null;
      return won >= view.config.each ? TUNES.natural : TUNES.won;
    },
    knocks: (view, before) =>
      view.shouts.filter((s, k) => s !== null && before.shouts[k] === null).length,
  };
  const play = createDicePlay(canvas, engine, options);
  // The same thing with one more on it: what it has can change, so it may not be copied.
  return Object.assign(play, { picture: () => (play.redraw() ? copyOf(canvas) : null) });
}
