/**
 * The wheel of this game on a page. How it moves, ticks and waits before it tells something is `createWheelPlay` of
 * `@games/wheels/upright`. Here is what is on it in each of the ways to play, and what a view says of the wheel of this page.
 */
import { copyOf } from "@games/react";
import {
  createWheelPlay,
  type WheelHud,
  type WheelPlay,
  type WheelState,
} from "@games/wheels/upright";
import { goesPast, type Piece } from "./build";
import type { Action, View } from "./game";
import { wordsOn } from "./game";
import { LAST } from "./hand";
import {
  buildFace,
  colourOf,
  type Disc,
  handFace,
  inkOn,
  LOOK,
  paintFace,
  stayFace,
  type Wedge,
  wordsFace,
} from "./look";
import { shareOf, timesIn } from "./stay";

/** What there is to see now, for everything around the picture. In "Your wheel" `past` is what went past brought so far. */
export type Hud = WheelHud<View>;
export interface Play extends WheelPlay<View> {
  picture(): HTMLCanvasElement | null;
}

export function createPlay(
  holder: HTMLElement,
  options: {
    seat: number;
    calm: boolean;
    /** Nobody else is there: a lesson. Then it only has a clock of its own. */
    alone: boolean;
    names(): readonly string[];
    serverNow(): number;
    send(action: Action): Promise<unknown>;
  },
): Play {
  const { seat, calm, alone } = options;
  /** What goes past, counted while it turns, on a copy of the wheel. */
  let counted: (Piece | null)[] = [];

  function read(view: View): WheelState {
    const { owns, hand, stay, phase } = view;
    const own = owns?.[seat];
    const roll = owns ? own?.roll : hand ? hand.rolls[seat] : view.roll;
    return {
      hangs: own?.hangs ?? view.hangs,
      roll: roll ?? null,
      // The room is further than this swing.
      over: owns ? (own?.brought ?? null) !== null : phase !== "turns",
      round: hand !== null,
      // What it stopped on is seen first, and only then it turns red.
      shows: stay?.said?.what === "prize" && phase === "choose",
      // In "Your wheel" it stays lit until something new is on it.
      dark: owns
        ? !!own?.brought && own.offers === null
        : phase === "swing" && stay?.said?.what !== "again",
    };
  }
  function facesOf(view: View): readonly Wedge[] {
    const { config, chairs, stay, hand, owns, round } = view;
    if (stay) return stayFace(stay.wedges, timesIn(round, config.rounds) * shareOf(chairs.length));
    if (owns) return buildFace(owns[Math.max(0, seat)]?.build.wedges ?? []);
    if (!hand) return wordsFace(wordsOn(config.words), config.words.length);
    const discs = new Map<number, Disc[]>();
    // You first, so you can always see where you are.
    const order = [...hand.ends.keys()].sort((a, b) => Number(b === seat) - Number(a === seat));
    for (const s of view.phase === "rest" || view.phase === "over" ? order : []) {
      const end = hand.ends[s];
      if (end === null || end === undefined) continue;
      const colour = colourOf(s);
      const text = (options.names()[s] ?? "?").slice(0, 1).toUpperCase();
      discs.set(end, [...(discs.get(end) ?? []), { colour, ink: inkOn(colour), text }]);
    }
    return handFace(hand.gold, round >= config.throws ? LAST : 1, discs);
  }

  const play = createWheelPlay<View, Wedge>(holder, {
    ...{ seat, calm, alone, look: LOOK, read, faces: facesOf, paint: paintFace },
    now: options.serverNow,
    swings: (speed, from, view) => options.send({ type: "swing", step: view.step, speed, from }),
    passing: {
      starts(view) {
        counted = (view.owns?.[seat]?.build.wedges ?? []).map((piece) => piece && { ...piece });
      },
      brings: (wedge) => (counted.length === 0 ? 0 : goesPast(counted, wedge)),
    },
  });
  return Object.assign(play, { picture: () => (play.redraw() ? copyOf(play.canvas) : null) });
}
