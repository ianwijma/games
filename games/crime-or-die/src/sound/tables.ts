/**
 * What they win at a machine or a table in a casino, and the chips at the race of tin crooks. Everything that moves in a game makes its
 * own sound, where it moves: see the folders with their names in `designer/`.
 *
 * **A new game** gets a line in `TABLES`, and the compiler names one that has none. Never take the list of the screen in here, nor this one
 * there: each would bring all of the other along.
 */
import type { GameName, ViewOf } from "../casino/games";
import { type Big, bigOf, takingsOf } from "../casino/moments";
import type { TableView } from "../casino/table";
import type { SoundName } from "./bank";
import { RACE } from "./games/race";
import type { Hear, Speaker } from "./mixer";
import type { TableSound } from "./tablesound";

/**
 * Of every game what is heard here. `{}`: only what they win.
 *
 * **"own": nothing at all, so its panel has to do all of it,** also what they win: it has a desk of its own. A sound from here would tell how
 * it ends before the cards, the ball or the dice do.
 */
const TABLES: { readonly [G in GameName]: TableSound<ViewOf<G>> | "own" } = {
  slots: "own",
  blackjack: "own",
  roulette: "own",
  baccarat: "own",
  moneywheel: "own",
  dice: "own",
  craps: "own",
  race: RACE,
  poker: "own",
  claw: "own",
  pusher: "own",
  brakes: {},
  bonk: {},
  cans: {},
};
/** Each line of the list has the view of its own game: the compiler sees to that above. */
const soundOf = (t: TableView) => TABLES[t.game] as TableSound<TableView> | "own";

/** What of it can be heard. All of these only go up within one round. */
interface Heard {
  round: number;
  /** Dollars on the table. */
  chips: number;
  /** Dollars that came back for them, and what those cost. */
  won: number;
  bet: number;
  /** They had something on it, and it is over. */
  over: boolean;
}

function heardOf(t: TableView, { chips, over }: TableSound<TableView>): Heard {
  const own = takingsOf(t);
  return { ...own, chips: chips?.(t) ?? 0, over: over?.(t, own) ?? false };
}

/** What a win sounds like, by how big it is. Only their own bet back is a chip on the table. */
const WINS: Readonly<Record<Big, SoundName>> = { 0: "chip", 1: "pays", 2: "win", 3: "jackpot" };

export class Tables {
  private was: Heard | null = null;
  private game = "";
  private readonly due: { at: number; name: SoundName; how: Hear }[] = [];

  constructor(private readonly out: Speaker) {}

  /** `now`: seconds on any clock that goes on. Null: they do not sit at one. */
  listen(table: TableView | null, now: number) {
    if (!table) {
      this.was = null;
      this.due.length = 0;
      return;
    }
    const sound = soundOf(table);
    const heard = sound === "own" ? null : heardOf(table, sound);
    const { was } = this;
    const sits = was !== null && this.game === table.game;
    [this.was, this.game] = [heard, table.game];
    if (sits && heard) this.changes(was, heard, now);
    for (let k = this.due.length - 1; k >= 0; k--) {
      const next = this.due[k];
      if (!next || next.at > now) continue;
      this.due.splice(k, 1);
      this.out.play(next.name, next.how);
    }
  }
  private changes(was: Heard, now: Heard, at: number) {
    const say = (after: number, name: SoundName, how: Hear = {}) =>
      this.due.push({ at: at + after, name, how });
    const fresh = now.round !== was.round;
    if (now.chips > (fresh ? 0 : was.chips)) say(0, "chip");
    const paid = now.won > 0 && was.won === 0;
    if (paid) say(0, WINS[bigOf(now)]);
    else if (now.over && !was.over && now.won === 0) say(0.1, "rake");
  }
}
