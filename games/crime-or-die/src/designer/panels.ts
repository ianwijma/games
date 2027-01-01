/**
 * What every casino and arcade game is on the screen: the sister of the list in `casino/games.ts`. What a panel is, says `panel.ts`. When a game
 * is in the other list and not in here, the compiler says so, and also when it stands under the name of another one.
 *
 * **Only `casino.tsx` takes this:** every game comes along with it, with its machine or its table. Never the sound, and nothing that a panel
 * itself uses.
 *
 * The order of the lines in the list says nothing. **That of the imports does:** the style sheets of the games load in it, and so it decides which
 * rule wins. It is pinned under `sheets` in `structure.json`.
 */
import type { GameName, ViewOf } from "../casino/games";
import { BACCARAT } from "./baccarat/panel";
import { BLACKJACK } from "./blackjack/panel";
import { BONK } from "./bonk/panel";
import { BRAKES } from "./brakes/panel";
import { CANS } from "./cans/panel";
import { CLAW } from "./claw/panel";
import { RACE } from "./crooks/panel";
import { CRAPS } from "./dice/panel";
import { DICE } from "./dome/panel";
import type { Panel } from "./panel";
import { POKER } from "./poker/panel";
import { PUSHER } from "./pusher/panel";
import { ROULETTE } from "./roulette/panel";
import { SLOTS } from "./slots/panel";
import { MONEYWHEEL } from "./wheel/panel";

export const PANELS: { readonly [G in GameName]: Panel<ViewOf<G>> } = {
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
};
