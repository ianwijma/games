/** What a machine or a table in a casino sounds like for who sits at it: reels, a ball, cards, chips, and what they win. */
import { prizeOf } from "../casino/prizes";
import { TURNS } from "../casino/slots";
import type { TableView } from "../casino/table";
import type { SoundName } from "./bank";
import type { Hear, Speaker } from "./mixer";

/** What of it can be heard. All of these only go up within one round. */
interface Heard {
  round: number;
  cards: number;
  /** Dollars on the table. */
  chips: number;
  /** It is decided: the ball or the dice roll now. */
  rolls: boolean;
  /** Dollars that came back for them. */
  won: number;
  /** And what those cost, to know whether that is much. */
  bet: number;
}
const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);

export function heardOf(t: TableView): Heard {
  const none = { round: t.round, cards: 0, chips: 0, rolls: false, won: 0, bet: 0 };
  if (t.game === "slots") return { ...none, won: t.won, bet: t.bet };
  if (t.game === "blackjack") {
    const own = t.hands.find((h) => h.seat === t.seat);
    return {
      ...none,
      cards: t.dealer.length + sum(t.hands.map((h) => h.cards.length)),
      chips: sum(t.hands.map((h) => h.bet)),
      ...{ won: own?.got ?? 0, bet: own?.bet ?? 0 },
    };
  }
  if (t.game === "poker") {
    const own = t.seats.find((s) => s.seat === t.seat);
    return {
      ...none,
      cards: t.board.length + (t.phase === "wait" ? 0 : 2),
      chips: t.pot,
      ...{ won: own?.got ?? 0, bet: own?.put ?? 0 },
    };
  }
  if (t.game === "claw") {
    // What came out is worth something, also when they keep it.
    const won = t.got === null ? 0 : prizeOf(t.got).pays;
    return { ...none, chips: t.price, rolls: t.phase === "lift", won, bet: t.price };
  }
  if (t.game === "cabinet") {
    const thing = t.got === null ? 0 : prizeOf(t.got).pays;
    return { ...none, chips: t.price, won: t.paid + thing, bet: t.price };
  }
  if (t.game === "pusher") {
    const thing = t.got === null ? 0 : prizeOf(t.got).pays;
    return { ...none, chips: t.price, won: t.won + thing, bet: t.price };
  }
  const chips = sum([...t.mine, ...t.others.flatMap((o) => o.bets)].map(([, much]) => much));
  const rolls = t.phase !== "bet";
  return { ...none, chips, rolls, won: t.phase === "paid" ? t.won : 0, bet: t.decided };
}

/** Seconds between two cards, and between two ticks of a reel or a ball. */
const [DEALS, TICKS] = [0.13, 0.085];
/** The most cards at once that are heard one by one. */
const MOST_CARDS = 6;
/** From how many times what they put in it is a real win. */
const REAL = 3;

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
    if (sits) this.changes(was, heard, table.game, now);
    for (let k = this.due.length - 1; k >= 0; k--) {
      const next = this.due[k];
      if (!next || next.at > now) continue;
      this.due.splice(k, 1);
      this.out.play(next.name, next.how);
    }
  }
  private changes(was: Heard, now: Heard, game: TableView["game"], at: number) {
    const say = (name: SoundName, after = 0, how: Hear = {}) =>
      this.due.push({ at: at + after, name, how });
    const fresh = now.round !== was.round;
    if (game === "pusher") {
      // Coins fall at any moment, also between two of theirs.
      if (fresh) say("chip");
      const more = now.won - was.won;
      if (more > 0) say(more >= now.bet * REAL ? "win" : "coin");
      return;
    }
    if (game === "slots") {
      if (!fresh) return;
      say("chip");
      // The reels stop one after the other, so there is less and less to hear.
      const ticks = Math.round(TURNS / TICKS) - 3;
      for (let k = 0; k < ticks; k++) {
        const left = 1 - k / ticks;
        say("reel", 0.08 + k * TICKS, { loud: 0.45 + left * 0.55, rate: 0.9 + (k % 3) * 0.1 });
      }
      if (now.won > 0) say(now.won >= now.bet * REAL ? "win" : "coin", TURNS + 0.05);
      return;
    }
    const cards = Math.min(MOST_CARDS, now.cards - (fresh ? 0 : was.cards));
    for (let k = 0; k < cards; k++) say("card", k * DEALS, { rate: 0.94 + (k % 3) * 0.06 });
    if (now.chips > (fresh ? 0 : was.chips)) say("chip");
    if (now.rolls && !was.rolls) {
      for (let k = 0, t = 0; k < 18; k++, t += TICKS * (0.8 + k * 0.09)) {
        say("reel", t, { loud: 1 - k * 0.04, rate: 1.25 - k * 0.02 });
      }
    }
    if (now.won > 0 && was.won === 0) say(now.won >= now.bet * REAL ? "win" : "buy");
  }
}
