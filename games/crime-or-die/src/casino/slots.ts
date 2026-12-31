/**
 * The slot machine: the game on the site (`@games/wheels/slots`), for real money. You buy a card with nine tasks and have
 * nine turns for it. Every task pays at once, and five of the rarest sign take the jackpot of this house. Every kind of house
 * has a machine of its own. Whoever plays well gets back what a card costs: see docs/crime-or-die/casino.md. Pure.
 */
import {
  type Game as Card,
  canHold,
  canNudge,
  canPull,
  fruit,
  grand,
  hasJackpot,
  heist,
  isOver,
  type Machine,
  newGame,
  nudge,
  PULLS,
  pull,
  ready,
  skip,
  street,
  TURNS,
  tick,
} from "@games/wheels/slots";
import type { Rng } from "../map/num";
import type { Game, Paid } from "./game";
import type { Own, View } from "./gameview";
import { type House, type Level, levelAt } from "./house";
import type { Maker } from "./maker";

/** Everything is counted in parts of what a card costs: so many of them. All prices are a whole number of dollars for each. */
export const PARTS = 50;
const PAYS = {
  ...{ pays: { easy: 1, middle: 2, hard: 4, gold: 10 }, line: 2, full: 8 },
} as const;
/** What a pull puts in the jackpot. What it begins with makes up for the rest: who plays well gets 100% back. */
const GROWS = 0.3;
const machine = (own: Machine, starts: number): Machine => ({
  ...own,
  ...PAYS,
  jackpot: own.jackpot && { ...own.jackpot, starts, grows: GROWS },
});
/** From a back room to a grand casino. */
export const MACHINES: readonly [Machine, Machine, Machine, Machine] = [
  machine(fruit, 64),
  machine(street, 80),
  machine(heist, 54),
  machine(grand, 115),
];

/** Seconds from the pull until the drums stand still. A bit less than on their page, so nothing they do comes too early. */
export const SPINS = 1.95;
/** From there until the jackpot is theirs, and until they can go on. */
const [BANGS, COUNTS] = [0.9, 6.7] as const;
/** So long a square takes that they ticked. */
const TICKS = 0.8;

/** What they ask for: a new card, for one of the prices. */
export const BUY = 0;
/** The next turn, without a task. */
export const SKIP = 1;
/** A square of the card, counted from here. */
export const TICK = 10;
/** A drum one place on or back: two for every drum. */
export const NUDGE = 20;
export const nudgeOf = (drum: number, way: 1 | -1) => NUDGE + drum * 2 + (way > 0 ? 1 : 0);
/** A pull. Which drums they hold is in it, a bit for each. */
export const PULL = 40;
export const pullOf = (held: readonly boolean[]) =>
  PULL + held.reduce((sum, on, i) => sum + (on ? 1 << i : 0), 0);

/** A card in a machine, for whoever bought it. */
export interface Bought {
  price: number;
  card: Card;
  /** Dollars that came out of it. */
  won: number;
}
export interface SlotsView extends View {
  game: "slots";
  level: Level;
  /** What a card costs, and what is in the jackpot of each price, in dollars. */
  prices: readonly number[];
  pots: readonly number[];
  /** Goes up with every pull, so a page knows that its drums have to turn. */
  round: number;
  /** Goes up with everything that pays, and what that was. */
  paid: number;
  won: number;
  /** The card they play, or the last one when it is over. Null: they never bought one here. */
  bought: Bought | null;
  /** How the drums stand for who never did. */
  at: readonly number[];
}

interface Seat {
  bought: Bought | null;
  at: number[];
  round: number;
  paid: number;
  won: number;
  /** Seconds until they can go on. */
  waits: number;
  /** The drums still turn, and the jackpot is not looked at. */
  turns: boolean;
  /** The jackpot that is on its way, and in how many seconds it is theirs. */
  due: { much: number; left: number } | null;
}

export class Slots implements Game<SlotsView> {
  /** Who stood up and sits down again has the same card. */
  private readonly cards = new Map<string, Seat>();
  private readonly seats = new Map<number, Seat>();
  private readonly out: Paid[] = [];
  private readonly rules: Machine;
  constructor(
    private readonly house: House,
    private readonly rng: Rng,
    private readonly level: Level,
  ) {
    this.rules = MACHINES[level];
  }
  private readonly dice = () => this.rng.next();

  /** The jackpot belongs to the house: all its machines fill the same one. One for every price, in parts of it. */
  private get pots(): number[] {
    const { house, rules } = this;
    if (house.pots.length === 0) {
      house.pots.push(...house.cards.map(() => rules.jackpot?.starts ?? 0));
    }
    return house.pots;
  }
  private potOf(price: number): number {
    const at = this.house.cards.indexOf(price);
    return Math.floor(((this.pots[at] ?? 0) * price) / PARTS);
  }

  sit(seat: number, who = "") {
    const key = `${seat} ${who}`;
    const own = this.cards.get(key) ?? this.fresh();
    this.cards.set(key, own);
    this.seats.set(seat, own);
  }
  private fresh(): Seat {
    const at = this.rules.strips.map((strip) => this.rng.int(strip.length));
    return {
      ...{ bought: null, at, round: 0, paid: 0, won: 0 },
      ...{ waits: 0, turns: false, due: null },
    };
  }
  private at(seat: number): Seat {
    if (!this.seats.has(seat)) this.sit(seat);
    return this.seats.get(seat) as Seat;
  }

  ask(seat: number, what: number, much: number, cash: number): number {
    const s = this.at(seat);
    if (s.waits > 0) return 0;
    if (what === BUY) return this.buys(s, much, cash);
    const { bought } = s;
    if (!bought || isOver(bought.card)) return 0;
    if (what === SKIP) bought.card = skip(bought.card);
    else if (what >= PULL) this.pulls(s, bought, what - PULL);
    else if (what >= NUDGE) this.nudges(s, bought, what - NUDGE);
    else if (what >= TICK) this.ticks(seat, s, bought, what - TICK);
    return 0;
  }
  private buys(s: Seat, price: number, cash: number): number {
    const { house, rules } = this;
    if (!house.cards.includes(price) || price > cash) return 0;
    if (s.bought && !isOver(s.bought.card)) return 0;
    house.gets(price);
    const none = rules.tasks.map(() => 0);
    s.bought = { price, won: 0, card: newGame(rules, none, this.dice, s.bought?.card.at ?? s.at) };
    return price;
  }
  private pulls(s: Seat, bought: Bought, bits: number) {
    const held = this.rules.strips.map((_, i) => (bits & (1 << i)) !== 0);
    // Before the first pull of a turn there is nothing to hold.
    const card = canHold(bought.card) ? { ...bought.card, held } : bought.card;
    if (!canPull(card)) return;
    bought.card = pull(this.rules, card, this.dice);
    const at = this.house.cards.indexOf(bought.price);
    this.pots[at] = (this.pots[at] ?? 0) + (this.rules.jackpot?.grows ?? 0);
    s.round++;
    [s.waits, s.turns] = [SPINS, true];
  }
  private nudges(s: Seat, bought: Bought, what: number) {
    const [drum, way] = [Math.floor(what / 2), what % 2 === 1 ? 1 : -1] as const;
    if (!canNudge(bought.card) || drum >= this.rules.strips.length) return;
    bought.card = nudge(this.rules, bought.card, drum, way);
    this.looks(s, bought);
  }
  private ticks(seat: number, s: Seat, bought: Bought, square: number) {
    const { rules, house } = this;
    if (!ready(rules, bought.card).includes(square)) return;
    const { coins } = bought.card;
    bought.card = tick(rules, bought.card, square);
    const much = house.gives(((bought.card.coins - coins) * bought.price) / PARTS);
    this.pays(seat, s, bought, much);
    s.waits = TICKS;
  }
  private pays(seat: number, s: Seat, bought: Bought, much: number) {
    bought.won += much;
    s.paid++;
    s.won = much;
    this.out.push({ seat, much, bet: bought.price });
  }
  /** Five of the rarest sign lie on the line: all that is in the pot is theirs, and a new one begins. */
  private looks(s: Seat, bought: Bought) {
    const { rules, house } = this;
    if (!hasJackpot(rules, bought.card)) return;
    const much = house.gives(this.potOf(bought.price));
    this.pots[house.cards.indexOf(bought.price)] = rules.jackpot?.starts ?? 0;
    const { jackpot, turn } = bought.card;
    bought.card = { ...bought.card, jackpot: jackpot + much, hit: turn };
    s.due = { much, left: BANGS };
    s.waits = COUNTS;
  }

  step(dt: number): Paid[] {
    for (const [seat, s] of this.seats) {
      s.waits = Math.max(0, s.waits - dt);
      if (!s.bought) continue;
      if (s.turns && s.waits === 0) {
        s.turns = false;
        this.looks(s, s.bought);
      }
      if (!s.due) continue;
      s.due.left -= dt;
      if (s.due.left > 0) continue;
      this.pays(seat, s, s.bought, s.due.much);
      s.due = null;
    }
    return this.out.splice(0);
  }
  /** What a save counts as theirs: the jackpot that is on its way, and what they paid for the turns that are left. */
  owed(seat: number): number {
    const { bought, due } = this.at(seat);
    if (!bought || isOver(bought.card)) return due?.much ?? 0;
    const left = TURNS + 1 - bought.card.turn;
    return (due?.much ?? 0) + Math.floor((bought.price * left) / TURNS);
  }
  /** The drums turn on without them, and the jackpot is theirs. The card stays in the machine. */
  leave(seat: number): number {
    const s = this.at(seat);
    this.seats.delete(seat);
    const { bought } = s;
    if (!bought) return 0;
    if (s.turns) this.looks(s, bought);
    const much = s.due?.much ?? 0;
    Object.assign(s, { waits: 0, turns: false, due: null });
    bought.won += much;
    return much;
  }

  view(seat: number): Own<SlotsView> {
    const { level, house } = this;
    const { bought, at, round, paid, won } = this.at(seat);
    const pots = house.cards.map((price) => this.potOf(price));
    return { game: "slots", level, prices: house.cards, pots, round, paid, won, bought, at };
  }
}

/** In an arcade it is the machine of a back room. */
export const makesSlots: Maker<SlotsView> = ({ house, rng, shop }) =>
  new Slots(house, rng, levelAt(shop) ?? 0);

/** Before the first pull of a turn. */
export const isFresh = ({ card }: Bought) => card.pulls === PULLS;
