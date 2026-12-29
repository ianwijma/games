/**
 * What a page shows of a poker table: it compares what it saw last with what it sees now, and plans
 * which card, chip and cup moves when. It draws nothing and has no clock of its own.
 *
 * **Nothing here may tell what is still a secret.** A cup goes down the same way whatever is under it,
 * and how long something takes only depends on what everybody can see. So two friends beside each other
 * see and hear the same at the same moment, also on the phone of who has the aces.
 */
import { CARD, shiftCard, slideCard, sweepCard, turnCard } from "../motion/card";
import { CHIP, chipsFor, pushChip, tossChip, VALUES } from "../motion/chip";
import {
  clamp,
  lie,
  type Move,
  mix,
  PI,
  type Pose,
  quirk,
  type Spot,
  smooth,
  still,
  tremble,
} from "../motion/move";
import { ROLL } from "../motion/shape";
import { begun, createThings, endOf, type HeardAt, type Piece, type Thing } from "../motion/things";
import { coverCup, liftCup } from "./cup";
import { type PokerPlaces, pokerPlaces } from "./places";
import { handWorth } from "./ranks";
import { alive, type PokerSeatView, type PokerView, pokerSeat } from "./table";

/** All times in one place, in seconds: this is what makes it feel quick or slow. */
export const POKER_PACE = {
  /** A card or a chip through the air: as long to everybody, so all phones go together. */
  fly: 0.31,
  /** Between two cards of the deal. */
  deal: 0.1,
  /** From the last cup until all of them go up. */
  breath: 0.42,
  /** How long everybody looks at what was under the cups before the chips go to the middle. */
  look: 0.95,
  /** Between two cards for everybody, and before the last one. */
  board: 0.2,
  wait: 0.35,
  /** Turning over a card when nothing hangs on it, and the last one on the table. */
  turn: 0.4,
  last: 0.95,
  /** From this tension on a card at the end is turned over slowly, and how long that takes. */
  calm: 0.5,
  tense: [0.8, 2.2],
  /** How long you see who won before the chips go there. */
  admire: 0.8,
  /** Between two cards that are taken away. */
  sweep: 0.03,
} as const;

type Kind = "card" | "chip" | "cup";
type Any = Thing<Kind>;
export type PokerPiece = Piece<Kind>;
/**
 * What somebody did, as far as you have seen it. "": nothing. `chose`: their cup stands there, and
 * nobody knows over what. `all`: they put in all they have.
 */
export type Did = "" | "thinks" | "chose" | "out" | "stay" | "double" | "all" | "won" | "lost";
export interface SeatSaid {
  did: Did;
  /** What can be read of their cards by now. */
  cards: number[];
  /** What came to them at the end. */
  got: number;
  /** What you have seen them put in, in this hand. */
  put: number;
}
export interface TableSaid {
  /** What lies in the middle. */
  pot: number;
  board: number[];
  /** It is over, and everybody has seen who won. */
  told: boolean;
}

export interface PokerShow {
  /** Everything lies there at once, without moving: after a reload, or for who wants no movement. */
  rest(view: PokerView, now: number): void;
  /** Plans the way from what was there to this view. Says when all of it is done. */
  next(view: PokerView, now: number): number;
  /** `peek`: how far a finger has lifted your own cards, from 0 to 1. */
  at(now: number, peek?: number): PokerPiece[];
  /** You lifted your own cards all the way: they lie open for you from now on. */
  look(now: number): void;
  /** Your own cards wait there until you lift them. */
  waits(now: number): boolean;
  heard(from: number, to: number): HeardAt[];
  seat(seat: number, now: number): SeatSaid;
  table(now: number): TableSaid;
  /** How much everybody holds their breath, from 0 to 1. */
  hush(now: number): number;
  /** From this moment on you can choose: all that you need to know for it lies there. */
  readonly ready: number;
  /** When the last thing that was planned is done. */
  readonly until: number;
}

/** How high a pile gets, how many piles there are, and how many chips a stack under a cup has. */
const [PILE, PILES, UNDER] = [12, 5, 8] as const;
/** So many cards of the deck you see. */
const DECK = 7;
/** A finger lifts your cards so far. Then they go over by themselves. */
const LIFTS = 0.7;
const NOTHING: SeatSaid = { did: "", cards: [], got: 0, put: 0 };

/**
 * Somebody turned over their first card, and now comes the second. 0: we know already whether they
 * beat the best one so far. 1: it is as good as a coin. It only looks at what lies open.
 */
export function pokerTension(
  shown: readonly number[],
  board: readonly number[],
  first: number,
  best: number,
): number {
  const known = new Set([...shown, ...board, first]);
  let [wins, all] = [0, 0];
  for (let c = 0; c < 52; c++) {
    if (known.has(c)) continue;
    all++;
    if (handWorth([...board, first, c]).score >= best) wins++;
  }
  const part = wins / all;
  return 2 * Math.sqrt(part * (1 - part));
}
/** All hands lie open, and one more card comes: how likely is it that somebody else is ahead then? */
export function boardTension(
  hands: readonly (readonly number[])[],
  board: readonly number[],
): number {
  const known = new Set([...hands.flat(), ...board]);
  const ahead = (cards: readonly number[]) => {
    const scores = hands.map((own) => handWorth([...own, ...cards]).score);
    const best = Math.max(...scores);
    return scores.map((s) => (s === best ? 1 : 0)).join("");
  };
  const now = ahead(board);
  let [other, all] = [0, 0];
  for (let c = 0; c < 52; c++) {
    if (known.has(c)) continue;
    all++;
    if (ahead([...board, c]) !== now) other++;
  }
  const part = other / all;
  return 2 * Math.sqrt(part * (1 - part));
}
const turnTime = (tense: number): number => {
  const { calm, turn, tense: slow } = POKER_PACE;
  return tense < calm ? turn : mix(slow[0], slow[1], (tense - calm) / (1 - calm));
};

/**
 * A card that is turned over comes to you while it does. One that you only lift stays where it is: so
 * it goes back as far. In centimetres, for a card of size 1.
 */
const comes = (peel: number): number => peel * (CARD.long + PI * ROLL * (1 - peel ** 6));
/** You lift the edge near you: the corner that says which one it is comes up. */
const lifted = (at: Spot, peek: number): Pose => {
  const peel = clamp(peek) * LIFTS;
  return { ...lie(at), z: at.z - comes(peel) * (at.size ?? 1), peel };
};
/** And then it goes over by itself. */
function dropCard(at: Spot, seconds = 0.2): Move {
  const ends: Spot = { ...at, turn: (at.turn ?? 0) + PI, faceDown: false };
  const start = lifted(at, 1);
  return {
    ...{ lasts: seconds + 0.2, there: seconds, ends },
    hits: [{ what: "land", after: seconds, loud: 0.5 }],
    at(s) {
      if (s >= seconds) return { ...lie(ends), bend: tremble(s - seconds, 0.05, 0.11) * 0.14 };
      const t = clamp(s / seconds) ** 1.4;
      return { ...start, z: mix(start.z, at.z, t), peel: mix(LIFTS, 0.9999, t) };
    },
  };
}

/**
 * `lift`: your own cards stay face down until you lift them. `values`: which chips there are at this
 * table, the biggest first. `turns`: how far a chip may lie turned, in radians. `low`: see `pokerPlaces`.
 */
export function createPokerShow(
  own: number | null,
  { lift = false, values = VALUES, turns = PI, low = false } = {},
): PokerShow {
  const things = createThings<Kind>();
  let places: PokerPlaces = pokerPlaces(own, [], low);
  let last: PokerView | null = null;
  let [ready, until, count] = [0, 0, 0];

  /** What lies where: the cards of everybody, those for all, and the chips. */
  let hands = new Map<number, Any[]>();
  let cups = new Map<number, Any>();
  /** The cups that stand over something. */
  let down = new Set<number>();
  /** The stacks in front of somebody. */
  let bets = new Map<number, Any[][]>();
  let [board, pot]: [Any[], Any[]] = [[], []];
  let piles: { face: number; many: number }[] = [];
  /** What everybody put in, as far as this page has planned it. */
  let puts = new Map<number, number>();
  /** Who lies there open for everybody. */
  let shown = new Set<number>();

  let words = new Map<number, (SeatSaid & { at: number })[]>();
  let tables: (TableSaid & { at: number })[] = [];
  let slow: { at: number; until: number; much: number }[] = [];

  const busy = (time: number) => {
    until = Math.max(until, time);
    return time;
  };
  const move = (thing: Any, at: number, how: Move) => {
    thing.track.push({ at, move: how });
    return busy(at + how.there);
  };
  const say = (seat: number, at: number, what: Partial<SeatSaid>) => {
    const all = words.get(seat) ?? [];
    words.set(seat, all);
    all.push({ ...(all.at(-1) ?? NOTHING), ...what, at });
  };
  const tell = (at: number, what: Partial<TableSaid>) => {
    const before = tables.at(-1) ?? { pot: 0, board: [], told: false };
    tables.push({ ...before, ...what, at });
  };
  /** Nobody lays two things down exactly alike. */
  const loose = (spot: Spot, much = 1): Spot => {
    count++;
    return {
      ...spot,
      x: spot.x + quirk(count) * 0.08 * much,
      z: spot.z + quirk(count, 1) * 0.1 * much,
      turn: (spot.turn ?? 0) + quirk(count, 2) * 0.024 * much,
    };
  };
  const chipAt = (base: Spot, level: number): Spot => ({
    ...loose(base, 0.7),
    y: level * CHIP.thick * (base.size ?? 1),
    turn: quirk(count, 3) * turns,
  });

  // --- Chips ---

  /** What was under a cup: it is there from the moment that the cup goes up, and not before. */
  function layBet(seat: number, much: number, at: number) {
    const all = bets.get(seat) ?? [];
    bets.set(seat, all);
    const stack = all.length;
    const base = places.stack(seat, Math.min(stack, 1));
    all.push(
      chipsFor(much, UNDER, values).map((value, level) =>
        things.add("chip", value, at, still(chipAt(base, level))),
      ),
    );
  }
  /** On the pile with the same ones, or on a new one. Null: there is no room to show it. */
  function inPot(face: number): Spot | null {
    let k = piles.findIndex((p) => p.face === face && p.many < PILE);
    if (k < 0) {
      if (piles.length === PILES) return null;
      k = piles.length;
      piles.push({ face, many: 0 });
    }
    const pile = piles[k] as { many: number };
    return chipAt(places.pot(k), pile.many++);
  }
  function betsToPot(at: number) {
    for (const stack of [...bets.values()].flat()) {
      for (const [level, chip] of stack.entries()) {
        const to = inPot(chip.face);
        const time = move(chip, at, pushChip(endOf(chip), to ?? places.pot(0), level, 0.42));
        if (to) pot.push(chip);
        else chip.gone = time;
      }
    }
    bets.clear();
  }
  /** The pot goes to who won it, and everybody gets about their part of the chips. */
  function potTo(winners: readonly PokerSeatView[], at: number) {
    const all = winners.reduce((sum, s) => sum + s.got, 0);
    /** Whose turn it is, and what those before them got. */
    let [at_, before] = [0, 0];
    for (const [k, chip] of pot.entries()) {
      const part = ((k + 0.5) / pot.length) * all;
      while (at_ < winners.length - 1 && part > before + (winners[at_] as PokerSeatView).got) {
        before += (winners[at_] as PokerSeatView).got;
        at_++;
      }
      const to = places.purse((winners[at_] as PokerSeatView).seat);
      const how = pushChip(endOf(chip), { ...endOf(chip), ...to }, k % PILE, 0.5);
      move(chip, at, how);
      chip.gone = at + how.lasts;
    }
    [pot, piles] = [[], []];
  }

  // --- Cards ---

  function sweep(all: readonly Any[], at: number) {
    for (const [k, card] of all.entries()) {
      const start = at + k * POKER_PACE.sweep;
      const how = sweepCard(endOf(card), { ...places.muck, y: 0.3 + k * 0.02 });
      move(card, start, how);
      card.gone = start + how.lasts;
    }
  }
  /** Over from the edge near you. It was laid down half turned round, so it ends straight. */
  const turnOver = (card: Any, face: number, at: number, seconds: number, tense = 0) => {
    card.face = face;
    return move(card, at, turnCard(endOf(card), seconds, tense));
  };
  /** Out of the deck. `hidden`: it stays face down. */
  function deal(face: number, to: Spot, at: number, hidden: boolean): Any {
    const from = {
      ...places.deck,
      ...{ y: DECK * 0.07, turn: (places.deck.turn ?? 0) + (hidden ? PI : 0) },
    };
    const spot = hidden ? { ...to, turn: (to.turn ?? 0) - PI, faceDown: true } : to;
    const how = slideCard({ from, to: loose(spot), seconds: POKER_PACE.fly });
    const card = things.add("card", face, at, how);
    busy(at + how.there);
    return card;
  }

  /** A step from everybody, and two cards for each. Yours turn over for you when all lie there. */
  function opening(view: PokerView, now: number) {
    const playing = view.seats.filter((s) => s.plays);
    let [time, sum] = [now, 0];
    for (const [k, { seat, put, all }] of playing.entries()) {
      // Somebody with less than that put in all they had.
      const ante = Math.min(view.unit, put);
      sum += ante;
      for (const value of chipsFor(ante, 3, values)) {
        const to = inPot(value);
        if (!to) continue;
        const at = now + k * 0.05;
        const from = { ...places.purse(seat), y: 0 };
        const onChip = (to.y ?? 0) > 0;
        const how = tossChip({ from, to, row: k, onChip, seconds: POKER_PACE.fly });
        pot.push(things.add("chip", value, at, how));
        time = busy(at + how.there);
      }
      puts.set(seat, ante);
      say(seat, now, { ...NOTHING, did: all && put === ante ? "all" : "", put: ante });
    }
    // What was left of the last hand lies there too.
    tell(time, { pot: (tables.at(-1)?.pot ?? 0) + sum });
    time += 0.1;
    for (const k of [0, 1]) {
      for (const { seat, cards } of playing) {
        const all = hands.get(seat) ?? [];
        hands.set(seat, all);
        all.push(deal(cards[k] as number, places.card(seat, k), time, true));
        time += POKER_PACE.deal;
      }
    }
    ready = until;
    const mine = own === null ? null : pokerSeat(view, own);
    if (!mine?.plays || lift) return;
    for (const [k, card] of (hands.get(mine.seat) ?? []).entries()) {
      ready = turnOver(card, mine.cards[k] as number, until + 0.04 - k * 0.3, POKER_PACE.turn);
    }
    say(mine.seat, ready, { cards: [...mine.cards] });
  }

  const cover = (seat: number, at: number) => {
    const cup = cups.get(seat);
    if (!cup || down.has(seat)) return;
    down.add(seat);
    const time = move(cup, at, coverCup(endOf(cup), places.bet(seat)));
    say(seat, time, { did: "chose" });
  };

  /** All cups go up at the same moment, and everybody sees what was under them. */
  function cupsUp(asked: readonly PokerSeatView[], start: number) {
    const at = start + POKER_PACE.breath;
    for (const { seat, put, out, all, doubled } of asked) {
      const cup = cups.get(seat);
      if (cup) move(cup, at, liftCup(endOf(cup), places.cup(seat)));
      down.delete(seat);
      const much = put - (puts.get(seat) ?? 0);
      puts.set(seat, put);
      // Two stacks for who doubled, and one for who stayed. Who follows gets the second one.
      const half = doubled ? Math.ceil(much / 2) : much;
      for (const part of [half, much - half]) if (part > 0) layBet(seat, part, at);
      const did = out ? "out" : all ? "all" : doubled ? "double" : "stay";
      say(seat, at + 0.16, { did, put });
      if (!out) continue;
      const cards = hands.get(seat) ?? [];
      if (seat !== own) {
        sweep(cards, at + 0.4);
        hands.delete(seat);
        continue;
      }
      // Yours stay with you, a bit back: so you can see what would have come of it.
      for (const card of cards) {
        const from = endOf(card);
        move(card, at + 0.4, shiftCard(from, { ...from, z: from.z + 0.9 }, 0.3));
      }
    }
    return at;
  }

  /** More cards for everybody. The last one of the five always takes its time. */
  function deals(cards: readonly number[], start: number) {
    let time = start;
    for (let k = board.length; k < cards.length; k++) {
      const face = cards[k] as number;
      const slowly = k === 4;
      const card = deal(face, places.board(k), time, slowly);
      board.push(card);
      let there = time + (card.track[0]?.move.there ?? 0);
      if (slowly) {
        there = turnOver(card, face, there + POKER_PACE.wait * 0.5, POKER_PACE.last, 0.6);
      }
      tell(there, { board: cards.slice(0, k + 1) });
      time += k === 3 ? POKER_PACE.board + POKER_PACE.wait : POKER_PACE.board;
    }
  }

  /**
   * The rest of the table, when all hands lie open already: one card after the other, and slowly when
   * somebody else can get ahead. There are no secrets any more, so waiting may say something.
   */
  function runs(view: PokerView, start: number): number {
    const open = alive(view).map((s) => s.cards);
    let time = start;
    for (let k = board.length; k < view.board.length; k++) {
      const face = view.board[k] as number;
      // The first three come together, so nobody reads much into them.
      const tense = k < 3 ? 0 : boardTension(open, view.board.slice(0, k));
      const card = deal(face, places.board(k), time, k >= 3);
      board.push(card);
      let there = time + POKER_PACE.fly;
      if (k >= 3) {
        const at = there + POKER_PACE.wait * 0.5;
        const seconds = turnTime(tense);
        const slowly = tense >= POKER_PACE.calm;
        if (slowly) slow.push({ at, until: at + seconds, much: tense });
        there = turnOver(card, face, at, seconds, slowly ? tense : 0);
      }
      tell(there, { board: view.board.slice(0, k + 1) });
      time = k < 2 ? time + POKER_PACE.board : busy(there + POKER_PACE.wait);
    }
    return time;
  }

  /** Who doubled last shows first, and then round the table. `lies`: the cards on the table by then. */
  function shows(view: PokerView, lies_: readonly number[], start: number): number {
    const all = alive(view);
    const order = [...all.filter((s) => s.doubled), ...all.filter((s) => !s.doubled)];
    let [time, best] = [start, -1];
    const open: number[] = [];
    for (const [k, { seat, cards }] of order.entries()) {
      const [first, second] = cards as [number, number];
      // With more cards to come nothing is decided yet.
      const last_ = lies_.length === 5 && !shown.has(seat);
      const tense = k === 0 || !last_ ? 0 : pokerTension(open, lies_, first, best);
      const slowly = tense >= POKER_PACE.calm;
      for (const [n, card] of (hands.get(seat) ?? []).entries()) {
        const seconds = n === 0 ? POKER_PACE.turn : turnTime(tense);
        if (n === 1 && slowly) slow.push({ at: time, until: time + seconds, much: tense });
        const lies = endOf(card);
        // Yours lie open for you already: they go a bit forward, and take as long.
        if (!lies.faceDown) {
          move(card, time, shiftCard(lies, { ...lies, z: lies.z - 0.4 }, Math.min(seconds, 0.4)));
        } else turnOver(card, cards[n] as number, time, seconds, n === 1 && slowly ? tense : 0);
        time = busy(time + seconds);
        if (seat !== own || lift) say(seat, time, { cards: cards.slice(0, n + 1) });
      }
      shown.add(seat);
      open.push(first, second);
      best = Math.max(best, handWorth([...cards, ...lies_]).score);
      time = busy(time + POKER_PACE.wait * 0.6);
    }
    return time;
  }

  /** The end of a hand: who has it, with which five cards, and then the chips go there. */
  function payout(view: PokerView, start: number) {
    const still = alive(view);
    let time = start;
    if (still.length > 1) {
      time = shows(view, view.board.slice(0, view.ran ?? 5), start + POKER_PACE.wait);
      time = runs(view, time);
    }
    const winners = still.filter((s) => s.got > 0);
    for (const s of view.seats) {
      if (!s.plays || s.out) continue;
      say(s.seat, time, { did: s.got > 0 ? "won" : "lost", got: s.got });
    }
    tell(time, { told: true });
    if (still.length > 1) {
      // The five of the best hand come up a little. Who only won a part of the pot has another one.
      const worth = (s: PokerSeatView) => handWorth([...s.cards, ...view.board]);
      const top = Math.max(...still.map((s) => worth(s).score));
      const best = still.filter((s) => worth(s).score === top);
      const five = new Set(best.flatMap((s) => worth(s).best));
      const cards = [...board, ...best.flatMap((s) => hands.get(s.seat) ?? [])];
      for (const card of cards) {
        if (!five.has(card.face)) continue;
        const from = endOf(card);
        const far = from.size ?? 1;
        const to = { ...from, z: from.z - 0.9 * far, y: (from.y ?? 0) + 0.7 * far };
        move(card, time, shiftCard(from, to, 0.24));
      }
    }
    if (winners.length === 0) return;
    const at = busy(time + POKER_PACE.admire);
    potTo(winners, at);
    tell(at, { pot: 0 });
    busy(at + 0.5);
  }

  /** Somebody shows what they had, because they want to. */
  function reveals(view: PokerView, now: number) {
    for (const { seat, open, cards } of view.seats) {
      if (!open || shown.has(seat)) continue;
      shown.add(seat);
      if (seat === own) continue;
      const at = Math.max(now, until);
      const lie_ = hands.get(seat);
      if (lie_) {
        for (const [k, card] of lie_.entries()) {
          turnOver(card, cards[k] as number, at + k * 0.12, POKER_PACE.turn);
        }
      } else {
        // They were out, so their cards come back.
        const from = { ...places.muck, y: 0.4 };
        const all = cards.map((face, k) => {
          const to = loose(places.card(seat, k));
          const how = slideCard({ from, to, seconds: POKER_PACE.fly });
          busy(at + k * 0.12 + how.there);
          return things.add("card", face, at + k * 0.12, how);
        });
        hands.set(seat, all);
      }
      say(seat, until, { cards: [...cards] });
    }
  }

  /** The table is empty again. What nobody won stays in the middle. */
  function clear(now: number, left: number) {
    const at = Math.max(now, until);
    sweep([...hands.values()].flat().concat(board), at);
    if (left === 0) {
      for (const chip of pot) chip.gone = at;
      [pot, piles] = [[], []];
    }
    for (const seat of words.keys()) say(seat, at, { ...NOTHING });
    tell(at, { pot: left, board: [], told: false });
    [hands, board, shown, puts] = [new Map(), [], new Set(), new Map()];
  }

  /** The deck and the cups are always there. */
  function furniture(view: PokerView, now: number) {
    for (let k = 0; k < DECK; k++) {
      const spot = { ...loose(places.deck, 0.4), y: k * 0.07 };
      things.add("card", -1, now, still(spot));
    }
    for (const { seat } of view.seats) {
      cups.set(seat, things.add("cup", 0, now, still(places.cup(seat))));
    }
  }

  function wipe() {
    things.clear();
    [hands, cups, bets, puts, words] = [new Map(), new Map(), new Map(), new Map(), new Map()];
    [down, shown] = [new Set(), new Set()];
    [board, pot, piles, tables, slow] = [[], [], [], [], []];
    last = null;
  }

  const sameSeats = (a: PokerView, b: PokerView) =>
    a.seats.length === b.seats.length && a.seats.every((s, k) => s.seat === b.seats[k]?.seat);

  const show: PokerShow = {
    rest(view, now) {
      wipe();
      const long = now - 1000;
      [ready, until] = [long, long];
      // The same plan, but long ago: so what lies there is exactly what would have come of it.
      show.next(view, long);
      things.settle(now - 500);
      for (const all of [...words.values(), tables]) {
        for (const w of all) w.at = Math.min(w.at, now - 500);
      }
      slow = [];
      [ready, until] = [now, now];
    },
    next(view, now) {
      // Somebody came or went, and everybody moves up a chair.
      if (last && !sameSeats(last, view)) {
        show.rest(view, now);
        return until;
      }
      things.forget(now);
      for (const [seat, all] of words) words.set(seat, all.slice(Math.max(0, begun(all, now))));
      tables = tables.slice(Math.max(0, begun(tables, now)));
      slow = slow.filter((h) => h.until > now - 1);
      const before = last;
      last = structuredClone(view);
      if (!before) {
        places = pokerPlaces(
          own,
          view.seats.map((s) => s.seat),
          low,
        );
        furniture(view, now);
        // Chips that nobody won before we came.
        const lay = view.phase === "rest" ? view.pot : 0;
        for (const value of chipsFor(lay, 10, values)) {
          const to = inPot(value);
          if (to) pot.push(things.add("chip", value, now, still(to)));
        }
        tell(now, { pot: lay });
      }
      const fresh = view.phase !== "rest" && before?.hand !== view.hand;
      const lies = hands.size > 0 || board.length > 0;
      if (lies && (fresh || view.phase === "rest")) clear(now, before?.left ?? 0);
      if (view.phase === "rest") return until;
      if (fresh || (before?.phase === "rest" && !lies)) opening(view, Math.max(now, until));
      // In a hand that teaches how it goes all cards lie open from the beginning.
      if (view.phase !== "show") {
        reveals(view, now);
        if (fresh) ready = until;
      }

      const same = !fresh && before?.phase === view.phase && before.step === view.step;
      /** Whose cup went up since the last time that we looked. */
      const asked = same
        ? []
        : view.seats.filter((s) => {
            const was = fresh ? null : pokerSeat(before as PokerView, s.seat);
            // Less than before: a part of it came back, because nobody could answer it.
            const put = s.put > (puts.get(s.seat) ?? 0);
            return s.plays && (was?.asked || put || (s.out && !was?.out));
          });
      /** What comes now. The rest waits until all cards are open. */
      const comes_ = view.ran === null ? view.board : view.board.slice(0, view.ran);
      if (asked.length > 0) {
        for (const { seat } of asked) cover(seat, Math.max(now, ready));
        const at = cupsUp(asked, Math.max(now, until));
        const time = busy(at + POKER_PACE.look);
        ready = time;
        if (view.phase !== "follow") {
          betsToPot(time);
          tell(time + 0.42, { pot: view.pot });
          deals(comes_, busy(time + 0.42));
          ready = until;
        }
      } else if (comes_.length > board.length) deals(comes_, Math.max(now, until));
      if (view.phase === "show") {
        if (before?.phase !== "show" || fresh) payout(view, Math.max(now, until));
        reveals(view, now);
        return until;
      }
      if (!same) for (const s of view.seats) if (s.asked) say(s.seat, ready, { did: "thinks" });
      for (const s of view.seats) if (s.chose) cover(s.seat, Math.max(now, ready));
      return until;
    },
    at(now, peek = 0) {
      const all = things.at(now);
      if (peek <= 0 || !show.waits(now)) return all;
      const mine = new Map((hands.get(own as number) ?? []).map((t) => [t.id, t]));
      return all.map((piece) => {
        const card = mine.get(piece.id);
        return card ? { ...piece, pose: lifted(endOf(card), peek) } : piece;
      });
    },
    look(now) {
      if (own === null || !show.waits(now)) return;
      for (const card of hands.get(own) ?? [])
        card.track.push({ at: now, move: dropCard(endOf(card)) });
      say(own, now + 0.2, { cards: [...(pokerSeat(last as PokerView, own)?.cards ?? [])] });
    },
    waits(now) {
      const all = own === null ? [] : (hands.get(own) ?? []);
      return (
        all.length === 2 &&
        all.every((card) => {
          const step = card.track.at(-1);
          return endOf(card).faceDown === true && step && step.at + step.move.lasts <= now;
        })
      );
    },
    heard: things.heard,
    seat(seat, now) {
      const all = words.get(seat) ?? [];
      const { did, cards, got, put } = all[begun(all, now)] ?? NOTHING;
      return { did, cards, got, put };
    },
    table(now) {
      const {
        pot: much,
        board: cards,
        told,
      } = tables[begun(tables, now)] ?? {
        ...{ pot: 0, board: [], told: false },
      };
      return { pot: much, board: cards, told };
    },
    hush(now) {
      const each = slow.map(({ at, until: end, much }) =>
        now < at ? 0 : much * smooth((now - at) / 0.5) * (1 - smooth((now - end) / 0.35)),
      );
      return Math.max(0, ...each);
    },
    get ready() {
      return ready;
    },
    get until() {
      return until;
    },
  };
  return show;
}
