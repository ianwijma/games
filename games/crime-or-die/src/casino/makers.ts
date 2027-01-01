/**
 * Who makes a table of every game: the sister of the list in `games.ts`, with all that is heavy. What a maker is, says `maker.ts`. Pure.
 *
 * **Only `features/casino/rules.ts` takes this:** every engine comes along with it. When a game is in the other list and not in here,
 * the compiler says so, and also when it stands under the name of another one.
 */
import { makesBaccarat } from "./baccarat";
import { makesBlackjack } from "./blackjack";
import { makesRoulette } from "./board";
import { makesBonk } from "./bonk";
import { makesBrakes } from "./brakes";
import { makesCans } from "./cans";
import { makesClaw } from "./claw";
import { makesRace } from "./crooks";
import { makesCraps } from "./dice";
import { makesDice } from "./domes";
import type { GameName, ViewOf } from "./games";
import type { Maker } from "./maker";
import { makesPoker } from "./poker";
import { makesPusher } from "./pusher";
import { makesSlots } from "./slots";
import { makesMoneywheel } from "./wheels";

export const MAKERS: { readonly [G in GameName]: Maker<ViewOf<G>> } = {
  slots: makesSlots,
  blackjack: makesBlackjack,
  roulette: makesRoulette,
  baccarat: makesBaccarat,
  moneywheel: makesMoneywheel,
  dice: makesDice,
  craps: makesCraps,
  race: makesRace,
  poker: makesPoker,
  claw: makesClaw,
  pusher: makesPusher,
  brakes: makesBrakes,
  bonk: makesBonk,
  cans: makesCans,
};
