/** What a page can show of a game in a casino or an arcade: one of all of them. What the games themselves have in common is in `game.ts`. */
import type { BaccaratView } from "./baccaratview";
import type { BlackjackView } from "./blackjack";
import type { BoardView } from "./boardview";
import type { BonkView } from "./bonkview";
import type { BrakesView } from "./brakesview";
import type { CansView } from "./cansview";
import type { ClawView } from "./claw";
import type { CrooksView } from "./crooksview";
import type { DiceTableView } from "./dice";
import type { LiarView } from "./domeliarview";
import type { OpenView } from "./domeopenview";
import type { StreakView } from "./domestreakview";
import type { PokerView } from "./pokerview";
import type { PusherView } from "./pusherview";
import type { SlotsView } from "./slots";
import type { ColoursView } from "./wheelcoloursview";
import type { StayView } from "./wheelstayview";

/** Three dice under a dome: every kind of house has its own way to play. */
export type DomeTableView = LiarView | StreakView | OpenView;
/** And so has the money wheel. */
export type WheelTableView = ColoursView | StayView;
export type TableView =
  | (SlotsView | BlackjackView | BoardView | PokerView | CrooksView | DiceTableView)
  | (DomeTableView | BaccaratView | WheelTableView)
  | (ClawView | PusherView | CansView | BrakesView | BonkView);
