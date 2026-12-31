/**
 * What a round at any game in a casino or an arcade brought somebody, and how big a win that is. The picture and the sound both ask
 * here, so what somebody hears is what they see. Pure.
 */
import type { GameDef } from "./gamedef";
import { GAMES } from "./games";
import type { TableView } from "./table";
import type { Takings } from "./takings";

/** What a round at a game brought them: that game says it itself, in `games/`. */
export function takingsOf(t: TableView): Takings {
  // Each definition has the view of its own game. That is seen to in `games.test.ts`.
  const { takings } = GAMES[t.game] as GameDef<TableView>;
  return takings(t);
}

/** 0: nothing, or only their own bet back. 1: a win. 2: a real one. 3: everybody in the room looks up. */
export type Big = 0 | 1 | 2 | 3;
/** From how many times what they put in it is a real win, and one to talk about. */
const [REAL, HUGE] = [3, 10] as const;
export function bigOf({ won, bet }: Pick<Takings, "won" | "bet">): Big {
  if (won <= bet) return 0;
  if (won >= bet * HUGE) return 3;
  return won >= bet * REAL ? 2 : 1;
}
