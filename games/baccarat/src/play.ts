/** An evening on one page: the shared table (`createBendPlay`), with what lies there in this game, its look and its tunes. */
import {
  type BendHud,
  type BendPlay,
  createBendPlay,
  LINES,
  siteLook,
  TUNES,
  type Tune,
} from "@games/cards/baccarat";
import type { Paint } from "@games/stage";
import type { Action, View } from "./game";
import { cardAt, layOf, SIGHT } from "./lay";
import { sceneryOf } from "./look";

export type Hud = BendHud<View>;
export type Play = BendPlay<View>;
export interface PlayOptions {
  /** Your seat, or -1: you only watch. */
  own: number;
  /** Paints in millimetres, 63 by 88. */
  cardBack: Paint;
  /** Nothing moves: for who does not want that. */
  calm: boolean;
  /** False: the table did not take it. */
  does(action: Action): Promise<boolean>;
}
/** Pixels beside the card in your hand: on a narrow screen a thumb needs some table there. */
const BESIDE = 28;

/** The end of a round, and what comes before it. */
function tuneOf(own: number, view: View, before: View): Tune | null {
  const { phase, gains, nines, bank, squeeze } = view;
  if (phase === "dare" && before.phase !== "dare" && bank.wins > 0) return TUNES.draw;
  if (before.phase === "dare" && phase === "look" && bank.banco !== null) return TUNES.together;
  const ends = phase === "told" || phase === "hold";
  if (!ends || before.phase === phase) return null;
  const great = nines.wins[own] === LINES.length || (phase === "told" && bank.wins > 1);
  if ((gains[own] ?? 0) > 0) return great ? TUNES.natural : TUNES.won;
  return squeeze.road.at(-1) === 2 || bank.end === "tie" ? TUNES.draw : null;
}

export function createPlay(
  canvas: { table: HTMLCanvasElement; hand: HTMLCanvasElement },
  { own, calm, cardBack, does, view }: PlayOptions & { view: View },
): Play {
  const { mode } = view.config;
  /** The newest view. */
  let step = view.step;
  const play = createBendPlay<View>(canvas, {
    ...{ view, calm, look: siteLook(cardBack), scenery: sceneryOf(mode), back: cardBack },
    hand: { ...SIGHT[mode].hand, beside: BESIDE },
    lay: (now, looked) => layOf(now, own, looked),
    waits: ({ phase }) => phase === "lay",
    keyOf: (now) => now.step,
    asks: {
      edge: (id, edge) => void does({ type: "bend", id: cardAt(id), edge }),
      open: (id) => does({ type: "open", id: cardAt(id) }),
      looked: () => void does({ type: "looked", step }),
    },
    tune: (now, before) => tuneOf(own, now, before),
  });
  const { see } = play;
  return Object.assign(play, {
    see(now: View, rest?: boolean) {
      step = now.step;
      see(now, rest);
    },
  });
}
