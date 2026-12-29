/**
 * The rules of the coin pusher. Pure: the table (`@games/chip-pusher`) says what fell, and this says
 * what that is worth. No money, ever: chips are only chips.
 *
 * Chips go round. The chip you win is the chip you drop again, in the order you won them, and what
 * falls at the side waits in the jackpot. So the table never fills up with ones.
 */

export const id = "coin-pusher";

/** What the chips are worth. The tag of a chip on the table is its number in this list. */
export const VALUES = [1, 5, 25, 100, 500] as const;

/** What lies on a new table, and how often. As on the design. */
const TABLE_BAG = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 4];
/** What you start with. */
const RACK_BAG = [0, 0, 0, 1, 1, 2];
export const RACK_SIZE = 40;
/** Chips you get when you have none left: ones, at once. */
export const FREE = 20;
/** The jackpot never starts empty. */
const POT: readonly number[] = [2];

export const CARDS = 52;
/** Lamps in the half moon. With all of them on a card comes, always. */
export const METER = 25;
/** On the way to a card new chips come, every time that so many lamps are on. Those lamps are blue. */
export const GIFTS: readonly number[] = [5, 9, 13, 17, 21];
/** So many chips. */
export const BONUS = 5;
/** A chip through the lit lane counts for this many. */
export const LANE = 3;
/** So many times you can stop the shelf. Every blue lamp and every card gives one back. */
export const STOPS = 3;

/** How generous the machine is. `setup.ts` has the levels. */
export interface Rules {
  /**
   * What counts for the lamps: a chip you win, or every chip you drop. Real machines mostly count what
   * goes in, and do not show it.
   */
  counts: "wins" | "drops";
  /**
   * Chips for one lamp. This decides how often a card falls: in a long game as many fall as come, because
   * a card needs hundreds of chips to get over the front.
   */
  each: number;
  /** Cards on a new table. */
  start: number;
  /** Do the blue lamps give chips? */
  gifts: boolean;
}
/** Chips for all lamps together. */
export const fullAt = ({ each }: Pick<Rules, "each">) => METER * each;

export interface Game {
  /** Your chips, by their tags. The first one is dropped next. */
  rack: number[];
  /** The chips in the jackpot. */
  pot: number[];
  /** Cards that still come, the first one next. A new deck comes when it is empty. */
  deck: number[];
  /** Chips that counted for the lamps since the last card came. */
  lit: number;
  /** Blue lamps since then. */
  gifts: number;
  /** How often you can still stop the shelf. */
  stops: number;
  /** Cards you pushed over the front, and the most your chips were ever worth. */
  cards: number;
  best: number;
}

/** A number from 0 up to (not including) `n`. */
export type Dice = (n: number) => number;

export const worth = (tags: readonly number[]) =>
  tags.reduce((sum, tag) => sum + (VALUES[tag] ?? 0), 0);

const pick = (bag: readonly number[], count: number, dice: Dice) =>
  Array.from({ length: count }, () => bag[dice(bag.length)] as number);

function shuffled(dice: Dice): number[] {
  const deck = Array.from({ length: CARDS }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const k = dice(i + 1);
    [deck[i], deck[k]] = [deck[k] as number, deck[i] as number];
  }
  return deck;
}

function nextCard(game: Game, dice: Dice): number {
  if (game.deck.length === 0) game.deck = shuffled(dice);
  return game.deck.shift() as number;
}

/** Tags for the chips on a new table: more than there are. */
const TABLE_TAGS = 800;

/** A new game, and what lies on its table. */
export function newGame(dice: Dice, { start }: Pick<Rules, "start">) {
  const rack = pick(RACK_BAG, RACK_SIZE, dice);
  const game: Game = {
    rack,
    pot: [...POT],
    deck: shuffled(dice),
    lit: 0,
    gifts: 0,
    stops: STOPS,
    cards: 0,
    best: worth(rack),
  };
  const cards = Array.from({ length: start }, () => nextCard(game, dice));
  return { game, table: { chips: pick(TABLE_BAG, TABLE_TAGS, dice), cards } };
}

/** Takes your next chip for the slot. Null when you have none. */
export function drop(game: Game, rules: Rules): number | null {
  const chip = game.rack.shift();
  if (chip === undefined) return null;
  if (rules.counts === "drops") light(game, 1, rules);
  return chip;
}

/** So many chips count for the lamps. */
export function light(game: Game, chips: number, rules: Rules) {
  game.lit = Math.min(fullAt(rules), game.lit + chips);
}

/** All lamps are on: now a card has to come. */
export const isFull = (game: Game, rules: Pick<Rules, "each">) => game.lit >= fullAt(rules);

const oneStopBack = (game: Game) => {
  game.stops = Math.min(STOPS, game.stops + 1);
};

/** The card that all those lamps were for. They go out, and it starts again. */
export function takeCard(game: Game, dice: Dice): number {
  game.lit = 0;
  game.gifts = 0;
  oneStopBack(game);
  return nextCard(game, dice);
}

/** The next blue lamp is on: what comes for it. Null when it is not. */
export function takeGift(game: Game, dice: Dice, { each, gifts }: Rules): number[] | null {
  const next = GIFTS[game.gifts];
  if (next === undefined || game.lit < next * each) return null;
  game.gifts++;
  oneStopBack(game);
  return gifts ? pick(RACK_BAG, BONUS, dice) : [];
}

/** Takes one of your stops. False when you have none. */
export function takeStop(game: Game): boolean {
  if (game.stops === 0) return false;
  game.stops--;
  return true;
}

/** What a player sees of something that fell. */
export type News =
  | { what: "won"; value: number }
  | { what: "lost"; value: number }
  /** A card over the front: the jackpot is yours. */
  | { what: "jackpot"; value: number }
  | { what: "card lost" };

/** Something left the table: over the front it is yours, at the side it goes to the jackpot. */
export function fell(
  game: Game,
  piece: { front: boolean; card: boolean; tag: number },
  rules: Rules,
): News {
  if (piece.card) {
    if (!piece.front) return { what: "card lost" };
    const value = worth(game.pot);
    game.rack.push(...game.pot);
    game.pot = [...POT];
    game.cards++;
    game.best = Math.max(game.best, worth(game.rack));
    return { what: "jackpot", value };
  }
  const value = VALUES[piece.tag] ?? 0;
  if (!piece.front) {
    game.pot.push(piece.tag);
    return { what: "lost", value };
  }
  game.rack.push(piece.tag);
  game.best = Math.max(game.best, worth(game.rack));
  if (rules.counts === "wins") light(game, 1, rules);
  return { what: "won", value };
}

/** Out of chips: new ones, and the jackpot starts over. False when you still have some. */
export function refill(game: Game): boolean {
  if (game.rack.length > 0) return false;
  game.rack = Array.from({ length: FREE }, () => 0);
  game.pot = [...POT];
  return true;
}

const SUITS = ["spades", "hearts", "diamonds", "clubs"] as const;
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;
export type Suit = (typeof SUITS)[number];

/** The card with this tag. */
export function cardOf(tag: number): { rank: (typeof RANKS)[number]; suit: Suit } {
  return {
    rank: RANKS[tag % 13] as (typeof RANKS)[number],
    suit: SUITS[Math.floor(tag / 13) % 4] as Suit,
  };
}
