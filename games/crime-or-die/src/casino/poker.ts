/**
 * Fast poker at a table of a casino: everybody chooses at the same moment, under a cup. The rules, and how cards, chips and cups
 * move, are those of the game on the site: `@games/cards/poker`. Here is what a casino adds: real money, guests who fill up the
 * table, the clock, and when somebody gets what they won. The house keeps nothing. Pure.
 */
import {
  ANTE,
  type PokerView as Cards,
  chipsOn,
  clearPoker,
  createPokerShow,
  dealPoker,
  finishPoker,
  getUp,
  guestPicks,
  openPoker,
  type PokerChoice,
  type PokerTable,
  pick,
  pokerSeat,
  pokerView,
  priceOf,
  showCards,
  sitDown,
} from "@games/cards/poker";
import type { Rng } from "../map/index";
import type { House, Level } from "./house";
import { habitsOf, nextGuest } from "./pokerguests";
import type { Game, Own, Paid, View } from "./table";

/**
 * What somebody can ask for. `IN`: deal me in, with the first step in the pot. With `STAY` and `TWICE` comes what that costs.
 * `SEEN`: on their page the chips they won have come to them. `SHOW`: after a hand everybody may see what they had.
 */
export const [IN, OUT, STAY, TWICE, SEEN, SHOW] = [0, 1, 2, 3, 4, 5] as const;
const CHOICES = new Map<number, PokerChoice>([
  [OUT, "out"],
  [STAY, "stay"],
  [TWICE, "double"],
]);
/** Seconds that the others wait for somebody. Alone nobody is in a hurry. */
export const WAITS = 20;
/** After so many times that the time was up for somebody, nobody waits for them any more. */
const PATIENCE = 2;
/** Seconds after which they get what they won, also when their page never said that it showed it: guests take a while to choose. */
const GRACE = 8;
/** So many play at least, with the guests of the house. */
const TABLE = 4;
const STOOLS = 7;

export interface PokerView extends View {
  game: "poker";
  round: number;
  /** All that this one may know. */
  cards: Cards;
  /** Whole seconds left. Null: nobody waits for somebody. */
  left: number | null;
  /** What a step costs now, or in the next hand. */
  first: number;
  chips: readonly number[];
  /** Which of them is yours. */
  seat: number;
  /** Who is of the house, and which one of `GUESTS` that is. */
  guests: [seat: number, who: number][];
  /** Those who are in the next hand, and paid for it. */
  ready: number[];
}

/** Somebody who plays, and is no guest. */
interface Player {
  /** What they paid to be in the next hand, and what they had on them then. Null: they did not say that they play. */
  next: { paid: number; had: number } | null;
  /** How often time was up for them, after each other. */
  missed: number;
}

export class Poker implements Game {
  private table: PokerTable = openPoker();
  private readonly players = new Map<number, Player>();
  private readonly guests = new Map<number, number>();
  /** How long the pages take to show all of it: the same as they do themselves. */
  private readonly show = createPokerShow(null);
  private clock = 0;
  private left: number | null = null;
  /** Won, but still on its way over the table. */
  private readonly due = new Map<number, Paid>();
  private readonly seen = new Set<number>();
  /** What the next step gives them. */
  private out: Paid[] = [];
  /** The last hand of which everybody has what they won. */
  private settled = 0;
  constructor(
    private readonly house: House,
    private readonly rng: Rng,
    private readonly level: Level = 0,
  ) {}
  private get first(): number {
    return this.house.chips[0] ?? 5;
  }
  /** No cards lie there that still count. */
  private get between(): boolean {
    return this.table.phase === "rest" || this.table.phase === "show";
  }

  sit(seat: number) {
    if (this.players.has(seat)) return;
    // A guest gets up for somebody who plays. What they put in stays there.
    if (this.guests.delete(seat)) getUp(this.table, seat);
    this.players.set(seat, { next: null, missed: 0 });
    sitDown(this.table, seat);
    if (this.table.phase === "rest") this.fills();
    this.goesOn(false);
  }

  ask(seat: number, what: number, much: number, cash: number): number {
    const own = this.players.get(seat);
    if (!own) return 0;
    if (what === SEEN) {
      if (this.due.has(seat)) this.seen.add(seat);
      return 0;
    }
    if (what === SHOW) {
      showCards(this.table, seat);
      return 0;
    }
    const costs = this.does(seat, own, what, much, cash);
    if (costs === null) return 0;
    own.missed = 0;
    this.goesOn(true);
    return costs;
  }
  /** Null: that is not possible now. */
  private does(seat: number, own: Player, what: number, much: number, cash: number): number | null {
    if (this.between) {
      const paid = Math.min(this.first * ANTE, cash);
      if (what === IN && !own.next && paid > 0 && much === paid) {
        own.next = { paid, had: cash };
        return paid;
      }
      if (what !== OUT || !own.next) return null;
      const back = own.next.paid;
      own.next = null;
      return -back;
    }
    const choice = CHOICES.get(what);
    if (!choice) return null;
    // What they saw when they tapped may be over by now, and then it costs something else.
    if (priceOf(this.table, seat, choice, cash) !== much) return null;
    return pick(this.table, seat, choice, cash);
  }

  /** Nobody waits for them any more, until they do something. */
  private away(seat: number): boolean {
    return (this.players.get(seat)?.missed ?? 0) >= PATIENCE;
  }
  /** Of whom the others want something now, and whether anybody waits for that. */
  private get open(): { who: number[]; waited: boolean } {
    const all = [...this.players.keys()];
    if (this.between) {
      const who = all.filter((s) => !this.players.get(s)?.next && !this.away(s));
      return { who, waited: all.some((s) => this.players.get(s)?.next) };
    }
    const who = all.filter((s) => {
      const own = pokerSeat(this.table, s);
      return own?.asked && own.choice === null;
    });
    return { who, waited: who.length < all.length };
  }
  /** After everything that somebody does. `again`: the others have a whole turn of the clock from now on. */
  private goesOn(again: boolean) {
    const { who, waited } = this.open;
    if (this.between && waited && who.length === 0) this.deals();
    this.thinks();
    this.settles();
    this.show.next(pokerView(this.table, null), this.clock);
    const now = this.open;
    if (!now.waited || now.who.length === 0) this.left = null;
    else if (this.left === null || again) this.left = WAITS;
  }
  /** Guests take the free stools, or get up again, until there are enough of them. */
  private fills(many = this.players.size) {
    const { guests, players, table, rng } = this;
    const need = Math.max(0, TABLE - many);
    for (const seat of [...guests.keys()].reverse()) {
      if (guests.size <= need) break;
      guests.delete(seat);
      getUp(table, seat);
    }
    for (let seat = 0; seat < STOOLS && guests.size < need; seat++) {
      if (players.has(seat) || guests.has(seat)) continue;
      guests.set(seat, nextGuest([...guests.values()], rng));
      sitDown(table, seat);
    }
  }
  private deals() {
    const { table, players, guests, house, rng, first } = this;
    // Whoever did not look yet has it now.
    this.pay();
    clearPoker(table);
    const plays = [...players].filter(([, p]) => p.next);
    this.fills(plays.length);
    const had = new Map(plays.map(([seat, { next }]) => [seat, next?.had ?? 0]));
    const paid = dealPoker(table, [...had.keys(), ...guests.keys()], first, rng, (seat) => {
      return had.get(seat) ?? Number.POSITIVE_INFINITY;
    });
    if (!paid) return;
    for (const { seat, much } of paid) if (guests.has(seat)) house.gives(much);
    for (const [, p] of plays) p.next = null;
  }
  /** The guests choose as soon as somebody asks them. They see what anybody on their stool would see. */
  private thinks() {
    const { table, guests, level, house, rng } = this;
    for (let more = true; more; ) {
      more = false;
      for (const [seat, guest] of guests) {
        const own = pokerSeat(table, seat);
        if (!own?.asked || own.choice !== null) continue;
        const choice = guestPicks(pokerView(table, seat), seat, habitsOf(guest, level), rng);
        house.gives(pick(table, seat, choice) ?? pick(table, seat, "stay") ?? 0);
        more = true;
      }
    }
  }
  /** A hand is over, so somebody has something coming. */
  private settles() {
    const { phase, hand, seats } = this.table;
    if (phase !== "show" || hand === this.settled) return;
    this.settled = hand;
    for (const own of seats) {
      const much = own.got + own.back;
      if (much === 0) continue;
      if (this.guests.has(own.seat)) this.house.gets(much);
      else this.due.set(own.seat, { seat: own.seat, much, bet: own.put + own.back });
    }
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
    const over = this.clock > this.show.until + GRACE;
    if (this.due.size > 0) this.pay(over ? undefined : [...this.seen]);
    return this.out.splice(0);
  }
  /** Time is up. Whoever says nothing is out, or looks on in the next hand. */
  private late() {
    this.left = null;
    for (const seat of this.open.who) {
      const own = this.players.get(seat);
      if (own) own.missed++;
    }
    if (this.between) this.deals();
    else finishPoker(this.table);
    this.goesOn(true);
  }

  /** A hand does not go on after a reload: then everybody has their own money back. What they won is theirs. */
  owed(seat: number): number {
    const own = pokerSeat(this.table, seat);
    const lies = own && !this.between ? own.put + (own.under?.much ?? 0) : 0;
    return lies + this.comes(seat);
  }
  /** What they paid for the next hand, what they won, and what the next step gives them. */
  private comes(seat: number): number {
    const paid = this.players.get(seat)?.next?.paid ?? 0;
    const won = [...this.due.values(), ...this.out].filter((p) => p.seat === seat);
    return won.reduce((sum, { much }) => sum + much, paid);
  }
  /** Whoever gets up in the middle of a hand is out, and what they put in stays in the pot. */
  leave(seat: number): number {
    const { players, table, house } = this;
    if (!players.has(seat)) return 0;
    const much = this.comes(seat);
    this.due.delete(seat);
    this.seen.delete(seat);
    this.out = this.out.filter((p) => p.seat !== seat);
    players.delete(seat);
    getUp(table, seat);
    if (players.size > 0) this.goesOn(false);
    else {
      // The guests go too, and what nobody won is for the house. The next one who comes finds an empty table.
      house.gets(chipsOn(table));
      this.guests.clear();
      this.table = { ...openPoker(), hand: table.hand };
      this.left = null;
    }
    return much;
  }
  /** Dollars in the middle and under the cups. */
  get pot(): number {
    return chipsOn(this.table);
  }

  view(seat: number): Own<PokerView> {
    const { table, left, players } = this;
    const ready = [...players].filter(([, p]) => p.next).map(([s]) => s);
    return {
      ...{ game: "poker", round: table.hand, cards: pokerView(table, seat), seat, ready },
      ...{ first: this.between ? this.first : table.unit, chips: this.house.chips },
      left: left === null ? null : Math.max(0, Math.ceil(left)),
      guests: [...this.guests],
    };
  }
}

/** What they pay to be in the next hand. With less than that it is all they have. */
export const entryOf = ({ first }: Pick<PokerView, "first">, cash: number): number =>
  Math.min(first * ANTE, cash);
