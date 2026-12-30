/**
 * What they win at a machine or a table in a casino, and the chips at the race of tin crooks. Everything that moves in a game makes its
 * own sound, where it moves: see the folders with their names in `designer/`.
 */
import { type Big, bigOf, takingsOf } from "../casino/moments";
import type { TableView } from "../casino/table";
import type { SoundName } from "./bank";
import type { Hear, Speaker } from "./mixer";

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

export function heardOf(t: TableView): Heard {
  const own = takingsOf(t);
  // The race itself is heard in `designer/crooks/`. Here are only the chips, and what it brought.
  return t.game === "race"
    ? { ...own, chips: t.put, over: t.over && own.bet > 0 }
    : { ...own, chips: 0, over: false };
}

/** These have a desk of their own for all that is heard, also for what they win. */
const OWN: ReadonlySet<TableView["game"]> = new Set([
  ...(["pusher", "claw", "blackjack", "poker", "roulette", "slots", "craps", "dice"] as const),
  ...(["baccarat", "moneywheel"] as const),
]);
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
    const heard = heardOf(table);
    const { was } = this;
    const sits = was !== null && this.game === table.game;
    [this.was, this.game] = [heard, table.game];
    if (sits && !OWN.has(table.game)) this.changes(was, heard, now);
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
