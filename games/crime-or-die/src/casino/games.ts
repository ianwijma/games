/**
 * Every game in a casino or an arcade, in one list: a line for each, and its definition in `games/<game>.ts`. What such a definition says is in
 * `gamedef.ts`. The names, and what a page can show, follow from this list. Pure.
 *
 * **It is light on purpose.** The sound and the screen ask it in every picture, by `moments.ts`. A definition with the class in it that plays the
 * game would save a line in a second list, and bring every engine along: 14 of our packages in the place of 2, for 23 files of the sound and
 * the screen. The compiler says when a game is in this list and not in the other one.
 *
 * The order says nothing: nobody stores it or sends it. A page hears of a game by its name, and of a table by its place in the room.
 */
import type { GameDef } from "./gamedef";
import { BACCARAT } from "./games/baccarat";
import { BLACKJACK } from "./games/blackjack";
import { BONK } from "./games/bonk";
import { BRAKES } from "./games/brakes";
import { CANS } from "./games/cans";
import { CLAW } from "./games/claw";
import { CRAPS } from "./games/craps";
import { DICE } from "./games/dice";
import { MONEYWHEEL } from "./games/moneywheel";
import { POKER } from "./games/poker";
import { PUSHER } from "./games/pusher";
import { RACE } from "./games/race";
import { ROULETTE } from "./games/roulette";
import { SLOTS } from "./games/slots";

export const GAMES = {
  slots: SLOTS,
  blackjack: BLACKJACK,
  roulette: ROULETTE,
  baccarat: BACCARAT,
  moneywheel: MONEYWHEEL,
  dice: DICE,
  craps: CRAPS,
  race: RACE,
  poker: POKER,
  claw: CLAW,
  pusher: PUSHER,
  brakes: BRAKES,
  bonk: BONK,
  cans: CANS,
} satisfies Readonly<Record<string, GameDef<never>>>;
export type GameName = keyof typeof GAMES;
/** What a page shows of this game. For a sister of this list: `{ [G in GameName]: Panel<ViewOf<G>> }`. */
export type ViewOf<G extends GameName> = (typeof GAMES)[G] extends GameDef<infer V> ? V : never;
