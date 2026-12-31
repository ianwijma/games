/**
 * What a page can show of a game in a casino or an arcade: one of all of them. It follows from the list in `games.ts`. What the games
 * themselves have in common is in `game.ts`.
 */
import type { GameName, ViewOf } from "./games";

/** Three dice under a dome: every kind of house has its own way to play. */
export type DomeTableView = ViewOf<"dice">;
/** And so has the money wheel. */
export type WheelTableView = ViewOf<"moneywheel">;
export type TableView = { [G in GameName]: ViewOf<G> }[GameName];
