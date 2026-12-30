/**
 * The rules of the coin pusher. Pure: the table (`@games/chip-pusher`) says what fell, and this says
 * what that is worth. No money, ever: chips are only chips.
 *
 * Chips go round. The chip you win is the chip you drop again, in the order you won them, and what
 * falls at the side waits in the jackpot. So the table never fills up with ones. The jackpot comes back as a
 * tower that you have to push over.
 */

import type { Run } from "./quota";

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

/** The tag of the gold token. It is a chip that is worth nothing, and it is never one of yours. */
export const TOKEN = VALUES.length;

export const CARDS = 52;
/** The tag of a gift card: over the front it spins the wheel (`wheel.ts`). About one card in so many is one. */
export const GIFT_CARD = CARDS;
export const GIFT_CARD_EVERY = 6;
/** Steps (60 a second) that the side flaps stay closed. */
export const FLAPS = 20 * 60;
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
/**
 * A tower comes up after so many cards over the edge, or so many chips in one push of the shelf. It is made
 * of the jackpot, and has at least and at most so many chips: a higher one does not stand.
 */
export const TOWER = { cards: 3, push: 40, least: 60, most: 210 } as const;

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
  /** Is the jackpot a tower? Without towers every card over the edge gives it to you at once. */
  towers: boolean;
  /** Is there a gold token? Needs towers. */
  token: boolean;
  /** Are some of the cards gift cards, for the wheel? */
  wheel: boolean;
  /** Can the wheel and a present close the side flaps, and give your stops back? */
  flaps: boolean;
  stops: boolean;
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
  /** Cards that count for the next tower. */
  toTower: number;
  /** The cards you won since the last full house. */
  hand: number[];
  /** Gold tokens on the table, or on their way to it. */
  tokens: number;
  /** Towers that you won and that still have to come. */
  owed: Owed[];
  /** What the wheel stops at, for every gift card you won: the first one turns now. */
  spins: number[];
  /** Steps that the side flaps still stay closed. */
  flaps: number;
  /** The rounds with a quota (`quota.ts`). Null in the endless game. */
  run: Run | null;
}

/** A number from 0 up to (not including) `n`. */
export type Dice = (n: number) => number;

export const worth = (tags: readonly number[]) =>
  tags.reduce((sum, tag) => sum + (VALUES[tag] ?? 0), 0);

const pick = (bag: readonly number[], count: number, dice: Dice) =>
  Array.from({ length: count }, () => bag[dice(bag.length)] as number);

/** Chips as those that you begin with. */
export const newChips = (count: number, dice: Dice) => pick(RACK_BAG, count, dice);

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

/**
 * How a new table begins: a tower comes up at once, only one more card is needed for it, or there is nothing
 * yet.
 */
export type Begin = "tower" | "near" | "empty";

/** A new game, and what lies on its table. */
export function newGame(
  dice: Dice,
  { start, token, wheel }: Pick<Rules, "start" | "token" | "wheel">,
  begin: Begin = "empty",
) {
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
    toTower: begin === "near" ? TOWER.cards - 1 : 0,
    hand: [],
    tokens: token ? 1 : 0,
    owed: [],
    spins: [],
    flaps: 0,
    run: null,
  };
  // The first one is a gift card, or nobody would see the wheel for a long while. There is room for three.
  const own = wheel ? Math.min(start, 2) : start;
  const cards = Array.from({ length: own }, () => nextCard(game, dice));
  if (wheel) cards.unshift(GIFT_CARD);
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
export function takeCard(game: Game, dice: Dice, { wheel }: Pick<Rules, "wheel">): number {
  game.lit = 0;
  game.gifts = 0;
  oneStopBack(game);
  return wheel && dice(GIFT_CARD_EVERY) === 0 ? GIFT_CARD : nextCard(game, dice);
}

/** Is there no gold token any more? Then a new one comes, together with a card. */
export function takeToken(game: Game, { token }: Pick<Rules, "token">): boolean {
  if (!token || game.tokens > 0) return false;
  game.tokens++;
  return true;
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

/** Who gave you a tower that has to come at once: the gold token, or the wheel. */
export type Owed = "token" | "wheel";
/** Why a tower comes. */
export type Why = "cards" | "push" | "house" | Owed;

/** Three of one rank and two of another: among these cards, however many there are. */
export function isFullHouse(cards: readonly number[]): boolean {
  const ranks = new Map<number, number>();
  for (const tag of cards) ranks.set(tag % RANKS.length, (ranks.get(tag % RANKS.length) ?? 0) + 1);
  const counts = [...ranks.values()];
  return counts.some((n) => n >= 3) && counts.filter((n) => n >= 2).length >= 2;
}

/** Is it time for a tower? `pushed`: chips that went over the front in the last push. */
export function towerDue(game: Game, pushed: number, rules: Rules): Why | null {
  if (!rules.towers) return null;
  if (isFullHouse(game.hand)) return "house";
  if (game.toTower >= TOWER.cards) return "cards";
  if (game.owed[0]) return game.owed[0];
  return pushed >= TOWER.push ? "push" : null;
}

/**
 * The chips for that tower, out of the jackpot: what was lost at the sides comes back. When that is not enough
 * for a tower there are new ones as well, and a full house always gets the highest one.
 */
export function takeTower(game: Game, why: Why | "begin", dice: Dice): number[] {
  const chips = game.pot.splice(0, TOWER.most);
  const least = why === "house" ? TOWER.most : TOWER.least;
  chips.push(...pick(RACK_BAG, Math.max(0, least - chips.length), dice));
  if (game.pot.length === 0) game.pot.push(...POT);
  if (why === "house") game.hand = [];
  if (why === "cards") game.toTower -= TOWER.cards;
  if (why === game.owed[0]) game.owed.shift();
  return chips;
}

/** What can be in the present on a tower. One of these is only there to be funny. */
export const PRESENTS = [
  { name: "20 chips", often: 4 },
  { name: "A chip of 500", often: 2 },
  { name: "All your stops back", often: 2 },
  { name: "A rubber duck", often: 2 },
  { name: "An old sock", often: 1 },
  // Only on a machine that has them.
  { name: "The side flaps", often: 2 },
] as const;
export type PresentName = (typeof PRESENTS)[number]["name"];

/** What is in it. `rain`: chips that fall on the table. The rest you have already. */
export function openPresent(
  game: Game,
  dice: Dice,
  { flaps }: Pick<Rules, "flaps">,
): { name: PresentName; rain: number[] } {
  const bag = PRESENTS.flatMap(({ name, often }) =>
    name === "The side flaps" && !flaps ? [] : Array<PresentName>(often).fill(name),
  );
  const name = bag[dice(bag.length)] as PresentName;
  if (name === "20 chips") return { name, rain: pick(RACK_BAG, 20, dice) };
  if (name === "The side flaps") game.flaps = FLAPS;
  if (name === "A chip of 500") game.rack.unshift(VALUES.length - 1);
  if (name === "All your stops back") game.stops = STOPS;
  // Whoever finds nothing but a duck gets a little for it. A sock is worth one.
  if (name === "A rubber duck") game.rack.push(...pick(RACK_BAG, BONUS, dice));
  if (name === "An old sock") game.rack.push(0);
  game.best = Math.max(game.best, worth(game.rack));
  return { name, rain: [] };
}

/** What a player sees of something that fell. */
export type News =
  | { what: "won"; value: number }
  | { what: "lost"; value: number }
  /** A card over the front, without towers: the jackpot is yours. */
  | { what: "jackpot"; value: number }
  /** A card over the front, on the way to a tower: so many are still needed. */
  | { what: "card"; left: number }
  | { what: "card lost" }
  /** A gift card over the front: now the wheel has to turn. */
  | { what: "gift" }
  /** The gold token: over the front a tower comes for it. */
  | { what: "token" }
  | { what: "token lost" };

/** Something left the table: over the front it is yours, at the side it goes to the jackpot. */
export function fell(
  game: Game,
  piece: { front: boolean; card: boolean; tag: number },
  rules: Rules,
): News {
  if (piece.card) {
    if (!piece.front) return { what: "card lost" };
    if (piece.tag === GIFT_CARD) {
      game.cards++;
      return { what: "gift" };
    }
    if (rules.towers) {
      game.cards++;
      game.hand.push(piece.tag);
      game.toTower++;
      return { what: "card", left: Math.max(0, TOWER.cards - game.toTower) };
    }
    const value = worth(game.pot);
    game.rack.push(...game.pot);
    game.pot = [...POT];
    game.cards++;
    game.best = Math.max(game.best, worth(game.rack));
    return { what: "jackpot", value };
  }
  if (piece.tag === TOKEN) {
    game.tokens = Math.max(0, game.tokens - 1);
    if (!piece.front) return { what: "token lost" };
    game.owed.push("token");
    return { what: "token" };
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
export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;
export type Suit = (typeof SUITS)[number];

/** The card with this tag. */
export function cardOf(tag: number): { rank: (typeof RANKS)[number]; suit: Suit } {
  return {
    rank: RANKS[tag % 13] as (typeof RANKS)[number],
    suit: SUITS[Math.floor(tag / 13) % 4] as Suit,
  };
}
