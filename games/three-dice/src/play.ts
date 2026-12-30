/** The dome of an evening on one page: the shared one of `@games/tumble/dome`, with the look and the tunes of this game. */
import { TUNES, type Tune } from "@games/cards";
import { copyOf } from "@games/react";
import type { Engine } from "@games/tumble";
import {
  createDomePlay,
  type DomeHands,
  type DomeHud,
  type DomePlay,
  domeRing,
} from "@games/tumble/dome";
import type { View } from "./game";
import { CLOSE, DOME_LOOK, FRONT, LOOK, SCENERY, WHOLE } from "./look";

export { domeRing };
/** What the screen around the table may know by now. */
export type Hud = DomeHud<View>;
export type Hands = DomeHands;
export interface Play extends Omit<DomePlay<View>, "redraw"> {
  /** For somebody who tells us what is wrong. */
  picture(): HTMLCanvasElement | null;
}

/** So high are the big number and its words, in CSS pixels. */
const NUMBER = 66;
const LOST: Tune = [
  [311, 0],
  [233, 0.16],
];

/** What it did for you, once all three are open. */
function tuneOf(view: View, was: View, own: number): Tune | null {
  if (view.phase !== "told" || was.phase === "told") return null;
  const { config, gains, verdict, still, opened, out, row, judge, said } = view;
  if (opened.length + (out === null ? 0 : 1) < 3) return null;
  const got = gains[own] ?? 0;
  if (config.mode === "open") {
    if (got > config.each) return got >= config.each * 3 ? TUNES.natural : TUNES.won;
    return got === 0 ? LOST : null;
  }
  if (config.mode === "liar") {
    if (verdict?.loser === own) return LOST;
    return judge === own || said?.seat === own ? TUNES.natural : null;
  }
  if (row.length < 2) return null;
  if (got > 0) return TUNES.won;
  return was.still[own] && !still[own] ? LOST : null;
}

export function createPlay(
  canvas: HTMLCanvasElement,
  engine: Engine,
  { own, calm }: { own: number; calm: boolean },
): Play {
  const play = createDomePlay<View>(canvas, engine, {
    ...{ own, calm, below: NUMBER },
    kind: (view) => view?.config.dome ?? "glass",
    look: { stage: LOOK, dome: DOME_LOOK, scenery: SCENERY },
    shots: { whole: WHOLE, close: CLOSE, front: FRONT },
    tune: (view, was) => tuneOf(view, was, own),
    knocks: (view, was) => view.shouts.filter((on, s) => on && !was.shouts[s] && s !== own).length,
  });
  // The same thing with one more on it: what it has can change, so it may not be copied.
  return Object.assign(play, { picture: () => (play.redraw() ? copyOf(canvas) : null) });
}
