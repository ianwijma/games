/**
 * What every casino and arcade game is played at, as it stands in a room: the sister of the list in `casino/games.ts`. You look straight down, so
 * each has to be known by its top: ice with a puck, a claw over toys, a wheel that turns. They only play for themselves: how it looks when you sit
 * down at one is in `designer/`. Sizes are in `THING_SIZE`, the ideas in research 39.
 *
 * **A new game** has its things in `games/<game>.ts` and a line here, and the compiler names one that has none. What a drawing gets, says `thing.ts`.
 * Such a file takes from `gameparts.ts`, and never from the file of another game.
 *
 * - **A stool stands exactly where the rules say,** in `casino/games/<game>.ts`. `gamethings.test.ts` holds that both agree.
 * - All of these move, so their room is drawn again in every picture: see `MOVES` in `shopthings.ts`.
 * - What nobody can play at is in `arcadethings.ts`, `hallthings.ts` and `clubthings.ts`.
 */
import type { GameName } from "../casino/games";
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
import type { Things } from "./thing";

/** The order says nothing: everybody only looks something up in here by its name. */
export const GAME_THINGS = {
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
} satisfies Readonly<Record<GameName, Things>>;

/** One type with all that is in each of these. */
type All<T> = (T extends unknown ? (one: T) => void : never) extends (all: infer A) => void
  ? A
  : never;
/** The things of all games together. The compiler knows each by its name, so it still says when one of `shops/kind.ts` is drawn by nobody. */
export const PLAYED_AT = Object.assign({}, ...Object.values(GAME_THINGS)) as All<
  (typeof GAME_THINGS)[GameName]
>;
