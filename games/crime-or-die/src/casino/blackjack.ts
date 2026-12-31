/**
 * Blackjack against the house, for up to five at one table. The rules, and how the cards move, are those of the game on the site:
 * `@games/cards`. Here is what a casino adds: its money, the clock, and when somebody gets what they won. Pure.
 */
import {
  bet,
  type Choice,
  choose,
  clear,
  costOf,
  createShow,
  deal,
  finish,
  gotOf,
  handOf,
  isOver,
  leave,
  openTable,
  owed,
  putOf,
  RULES,
  type Rules,
  ready,
  type Seat,
  seatOf,
  secretOf,
  sit,
  type Table,
  type TableView,
  undo,
  viewOf,
} from "@games/cards";
import type { Rng } from "../map/num";
import type { Game, Paid } from "./game";
import type { Own, View } from "./gameview";
import type { House } from "./house";
import type { Maker } from "./maker";

/**
 * What somebody can ask for. With `BET` come more chips, and with `DOUBLE` and `SPLIT` as much as that costs. `SEEN`: on their
 * page the chips they won have come to them.
 */
export const [BET, UNDO, DEAL, HIT, STAND, DOUBLE, SPLIT, SEEN] = [0, 1, 2, 3, 4, 5, 6, 7] as const;
export const ASKS: Readonly<Record<Choice, number>> = {
  ...{ hit: HIT, stand: STAND, double: DOUBLE, split: SPLIT },
};
const CHOICES = new Map(Object.entries(ASKS).map(([choice, what]) => [what, choice as Choice]));

/**
 * Those of the game on the site, but with two decks: then the house keeps nothing (measured: 0.00%, and 0.12% with four). It is
 * shuffled a bit sooner, so five friends never run out of cards.
 */
export const TABLE: Rules = { ...RULES, decks: 2, least: 0.36 };
/** Seconds that the others wait for somebody. Alone nobody is in a hurry. */
export const WAITS = 20;
/** After so many times that the time was up for somebody, nobody waits for them any more. */
const PATIENCE = 2;
/** Seconds after which they get what they won, also when their page never said that it showed it. */
const GRACE = 4;

export interface BlackjackView extends View {
  game: "blackjack";
  round: number;
  /** All that anybody at the table may know. */
  cards: TableView;
  /** Whole seconds left. Null: nobody waits for somebody. */
  left: number | null;
  chips: readonly number[];
  /** The most on one hand, before doubling and splitting. */
  most: number;
  /** Which of them is yours. */
  seat: number;
}

export class Blackjack implements Game<BlackjackView> {
  private readonly table: Table;
  /** How long the pages take to show all of it: the same as they do themselves. */
  private readonly show = createShow(null);
  private clock = 0;
  private left: number | null = null;
  /** How often time was up for somebody, after each other. */
  private readonly missed = new Map<number, number>();
  /** Won, but still on its way over the table. */
  private readonly due = new Map<number, Paid>();
  private readonly seen = new Set<number>();
  constructor(
    private readonly house: House,
    private readonly rng: Rng,
  ) {
    this.table = openTable(TABLE, rng);
  }

  sit(seat: number) {
    sit(this.table, seat);
    this.missed.delete(seat);
    this.goesOn(false);
  }

  ask(seat: number, what: number, much: number, cash: number): number {
    const own = seatOf(this.table, seat);
    if (!own) return 0;
    if (what === SEEN) {
      if (this.due.has(seat)) this.seen.add(seat);
      return 0;
    }
    const costs = this.does(own, what, much, cash);
    if (costs === null) return 0;
    this.missed.delete(seat);
    this.goesOn(CHOICES.has(what));
    return costs;
  }
  /** Null: that is not possible now. */
  private does(own: Seat, what: number, much: number, cash: number): number | null {
    const { table, house, rng } = this;
    const { seat } = own;
    if (what === BET) {
      // The first chip takes the cards of the last round away.
      const lies = table.phase === "bet" ? own.bet : 0;
      const fits = much >= (house.chips[0] ?? 1) && much <= cash && lies + much <= house.most;
      if (table.phase === "turn" || own.ready || !fits) return null;
      clear(table);
      return bet(table, seat, much) ? much : null;
    }
    if (what === UNDO) return table.phase === "bet" && own.bet > 0 ? -undo(table, seat) : null;
    if (what === DEAL) return own.bet > 0 && ready(table, seat) ? 0 : null;
    const choice = CHOICES.get(what);
    const cost = choice ? costOf(table, TABLE, seat, choice) : null;
    // What they saw when they tapped may be over by now.
    if (!choice || cost === null || much !== cost || cost > cash) return null;
    choose(table, TABLE, seat, choice, rng);
    house.gets(cost);
    return cost;
  }

  /** Nobody waits for them any more, until they do something. */
  private away(seat: number): boolean {
    return (this.missed.get(seat) ?? 0) >= PATIENCE;
  }
  /** Who the others wait for now: everybody who is in this, and those of them who are done. */
  private get all(): { all: Seat[]; done: Seat[] } {
    const { phase, seats } = this.table;
    if (phase === "paid") return { all: [], done: [] };
    const bets = phase === "bet";
    const all = seats.filter((s) => (bets ? s.bet > 0 || !this.away(s.seat) : s.hands.length > 0));
    return { all, done: all.filter((s) => (bets ? s.ready : handOf(s) === null)) };
  }
  /** After everything that somebody does. `again`: the others have a whole turn of the clock from now on. */
  private goesOn(again: boolean) {
    const { table } = this;
    const { all, done } = this.all;
    if (table.phase === "bet" && all.length > 0 && done.length === all.length) this.deals();
    if (isOver(table)) finish(table, TABLE, this.rng);
    this.settles();
    this.show.next(viewOf(table, TABLE), this.clock);
    const now = this.all;
    const waits = now.done.length > 0 && now.done.length < now.all.length;
    if (!waits) this.left = null;
    else if (this.left === null || again) this.left = WAITS;
  }
  private deals() {
    const { table, house } = this;
    if (!deal(table, TABLE, this.rng)) return;
    for (const own of table.seats) if (own.hands.length > 0) house.gets(own.last);
  }
  /** The dealer has played, so everybody has something coming. */
  private settles() {
    const { phase, seats, round } = this.table;
    if (phase !== "paid" || round === this.settled) return;
    this.settled = round;
    // Whoever did not look yet has it now.
    this.pay();
    for (const own of seats) {
      const much = this.house.gives(gotOf(own));
      if (much > 0) this.due.set(own.seat, { seat: own.seat, much, bet: putOf(own) });
    }
  }
  /** The last round of which the money is given out. */
  private settled = 0;
  /** What the next step gives out. */
  private out: Paid[] = [];
  /** What they won: still on its way over the table, or given out with the next step. */
  private won(seat: number): number {
    const all = [...this.due.values(), ...this.out].filter((p) => p.seat === seat);
    return all.reduce((sum, { much }) => sum + much, 0);
  }
  private pay(who: Iterable<number> = [...this.due.keys()]) {
    for (const seat of who) {
      const paid = this.due.get(seat);
      if (paid) this.out.push(paid);
      this.due.delete(seat);
      this.seen.delete(seat);
    }
  }

  step(dt: number): Paid[] {
    this.clock += dt;
    if (this.left !== null) {
      this.left -= dt;
      if (this.left <= 0) this.late();
    }
    const over = this.table.phase !== "paid" || this.clock > this.show.until + GRACE;
    if (this.due.size > 0) this.pay(over ? undefined : [...this.seen]);
    return this.out.splice(0);
  }
  /** Time is up. Chips that lie there play, and whoever says nothing stands. */
  private late() {
    const { table } = this;
    this.left = null;
    const { all, done } = this.all;
    for (const { seat, bet: lies } of all.filter((s) => !done.includes(s))) {
      if (table.phase === "turn" || lies === 0) {
        this.missed.set(seat, (this.missed.get(seat) ?? 0) + 1);
      }
    }
    if (table.phase === "bet") this.deals();
    else finish(table, TABLE, this.rng);
    this.goesOn(true);
  }

  /** Before the cards all of it, and then half: whoever leaves in the middle of a hand gives it up. What they won is theirs. */
  owed(seat: number): number {
    return owed(this.table, seat) + this.won(seat);
  }
  leave(seat: number): number {
    const { table, house } = this;
    const won = this.won(seat);
    this.due.delete(seat);
    this.seen.delete(seat);
    this.out = this.out.filter((p) => p.seat !== seat);
    const bets = table.phase === "bet";
    const much = leave(table, seat);
    this.goesOn(false);
    // The next one who comes finds an empty table.
    if (table.seats.length === 0) clear(table);
    // On the table it was not for the house yet.
    return won + (bets ? much : house.gives(much));
  }

  view(seat: number): Own<BlackjackView> {
    const { table, house, left } = this;
    return {
      ...{ game: "blackjack", round: table.round, cards: viewOf(table, TABLE), seat },
      ...{ left: left === null ? null : Math.max(0, Math.ceil(left)) },
      ...{ chips: house.chips, most: house.most },
    };
  }
  /** The hidden card, for whoever stands where they should not. Null: there is none now. */
  get secret(): number | null {
    return secretOf(this.table, TABLE);
  }
}
export const makesBlackjack: Maker<BlackjackView> = ({ house, rng }) => new Blackjack(house, rng);
