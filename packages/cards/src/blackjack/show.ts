/**
 * What a page shows of a table: it compares what it saw last with what it sees now, and plans which
 * card and which chip moves when. It draws nothing and has no clock of its own: ask it for any moment.
 *
 * The rules know the end of a round at once. Here it takes the time that it deserves.
 */
import { HIDDEN } from "../cards";
import { shiftCard, slideCard, sweepCard, turnCard } from "../motion/card";
import { CHIP, chipsFor, pushChip, tossChip, VALUES } from "../motion/chip";
import { clamp, type Move, mix, PI, quirk, type Spot, smooth } from "../motion/move";
import { begun, createThings, endOf, type HeardAt, type Piece, type Thing } from "../motion/things";
import { isBust } from "./count";
import { tensionOf } from "./odds";
import { type Layout, type Places, placesFor } from "./places";
import { type Hand, type Outcome, RULES, type Rules, type TableView } from "./table";

/** All times in one place, in seconds: this is what makes it feel quick or slow. */
export const PACE = {
  /** Between two cards that leave the shoe. */
  deal: 0.21,
  /** Before the dealer begins, and between two cards that change nothing. */
  breath: 0.34,
  /** From this tension on a card is turned over slowly. */
  calm: 0.45,
  /** How long it then takes, from a bit tense to all or nothing. */
  tense: [0.85, 2.1],
  /** Turning a card over when nothing hangs on it. */
  turn: 0.42,
  /** Before the chips of who lost go away. */
  lost: 0.32,
  /** Between two chips of a win: it begins slowly and gets quicker. */
  chips: [0.12, 0.045],
  /** How long a win lies there before you take it. */
  admire: 0.5,
  /** Between two cards that are taken away. */
  sweep: 0.028,
} as const;

/** How long the dealer takes to turn over a card, for this tension. */
export const turnTime = (tense: number): number =>
  tense < PACE.calm
    ? PACE.turn
    : mix(PACE.tense[0], PACE.tense[1], (tense - PACE.calm) / (1 - PACE.calm));

/** A card or a chip at one moment. Its face is `HIDDEN` as long as nobody may know. */
export type Shown = Piece<"card" | "chip">;
export type Heard = HeardAt;
/** What somebody can read of a hand at one moment: only what lies there face up. */
export interface Said {
  cards: number[];
  outcome: Outcome | null;
}

/** A card that is turned over slowly, because something hangs on it. */
export interface Hush {
  at: number;
  until: number;
  /** From 0 to 1. */
  much: number;
}

interface Words extends Said {
  at: number;
}
/** With a lot of money not every chip is drawn. So what it is worth is a number of its own. */
interface Stack {
  /** The lowest one first. */
  chips: Thing[];
  worth: number;
}

/** The part of the rules that you can see at the table. */
export type Shows = Pick<Rules, "open" | "stands" | "draws">;
/** A stack never gets higher than this. */
const HIGHEST = 14;
export const DEALER = "dealer";
export const handId = (seat: number, hand: number): string => `${seat}.${hand}`;

export interface Show {
  /** Everything lies there at once, without moving: after a reload, or for who does not want movement. */
  rest(view: TableView, now: number, rules?: Shows): void;
  /** Plans the way from what was there to this view. Says when all of it is done. */
  next(view: TableView, now: number, rules?: Shows): number;
  at(now: number): Shown[];
  /** Everything that is heard after `from`, up to and with `to`. */
  heard(from: number, to: number): Heard[];
  /** What can be read of the dealer (`DEALER`) or of a hand (`handId`). */
  said(who: string, now: number): Said;
  /** How much everybody holds their breath, from 0 to 1. For a camera that comes closer. */
  hush(now: number): number;
  /** The card that is turned over slowly at this moment: so somebody can do that with a finger. */
  turning(now: number): Hush | null;
  /** When the last thing that was planned is done. */
  readonly until: number;
}

/**
 * `values`: which chips there are at this table, the biggest first. `turns`: how far a chip may lie turned, in
 * radians. Usually any way round. Where its figure has to be read it lies nearly straight. `layout`: which table it is.
 */
export function createShow(
  own: number | null,
  values = VALUES,
  turns = PI,
  layout: Layout = placesFor,
): Show {
  const things = createThings<Shown["kind"]>();
  /**
   * The cards that lie there, of the dealer and of every hand. One that is taken away is not in here any more, also
   * while it is on its way: in that moment the same table can come again, and it may not be swept twice.
   */
  const cards = new Map<string, Thing[]>();
  /** What lies in front of somebody. The same: chips that go are not in here. */
  const stacks = new Map<string, Stack>();
  let words = new Map<string, Words[]>();
  let hushes: Hush[] = [];
  /** The hands of this round of which the chips went already, or are on their way. */
  const settled = new Set<string>();
  let last: TableView | null = null;
  let places: Places = layout(own, []);
  let [shoe, until] = [0, 0];
  let count = 0;

  const busy = (time: number) => {
    until = Math.max(until, time);
    return time;
  };
  const say = (who: string, at: number, all: readonly number[], outcome: Outcome | null) => {
    const known = words.get(who) ?? [];
    words.set(who, known);
    known.push({ at, cards: all.filter((c) => c >= 0), outcome });
  };
  const move = (thing: Thing, at: number, own: Move) => {
    thing.track.push({ at, move: own });
    return busy(at + own.there);
  };
  /** It goes there, and then it is gone. */
  const leaves = (thing: Thing, at: number, own: Move) => {
    move(thing, at, own);
    thing.gone = at + own.lasts;
  };
  /** Nobody lays two cards down exactly alike. */
  const loose = (spot: Spot, much = 1): Spot => {
    count++;
    return {
      ...spot,
      x: spot.x + quirk(count) * 0.09 * much,
      z: spot.z + quirk(count, 1) * 0.12 * much,
      turn: (spot.turn ?? 0) + quirk(count, 2) * 0.026 * much,
    };
  };

  const cardsOf = (who: string): Thing[] => cards.get(who) ?? [];
  /**
   * Out of the shoe, one after the other: there is only one hand that deals. Says when it falls on the
   * cloth, because that is when you can read it.
   */
  const deal = (who: string, face: number, to: Spot, at: number): number => {
    const start = Math.max(at, shoe);
    shoe = start + PACE.deal;
    // Nobody sees which end of a back comes first. So take the one that has to turn the least.
    const from = { ...places.shoe, turn: (places.shoe.turn ?? 0) + (to.faceDown ? PI : 0) };
    const own = slideCard({ from, to: loose(to) });
    cards.set(who, [...cardsOf(who), things.add("card", face, start, own)]);
    busy(start + own.there);
    return start + (own.hits.find((h) => h.what === "land")?.after ?? own.there);
  };
  /** Cards that lie there make room for another one. */
  const room = (who: string, spot: (k: number, n: number) => Spot, n: number, at: number) => {
    for (const [k, card] of cardsOf(who).entries()) {
      const to = spot(k, n);
      const { x, z, turn, faceDown } = endOf(card);
      if (Math.max(Math.abs(x - to.x), Math.abs(z - to.z)) < 0.3) continue;
      move(card, at, shiftCard(endOf(card), { ...to, turn, faceDown }));
    }
  };

  const stackOf = (key: string): Stack => {
    const known = stacks.get(key);
    if (known) return known;
    const fresh: Stack = { chips: [], worth: 0 };
    stacks.set(key, fresh);
    return fresh;
  };
  const onStack = (base: Spot, level: number): Spot => ({
    ...loose(base, 0.7),
    y: level * CHIP.thick * (base.size ?? 1),
    turn: quirk(count, 3) * turns,
  });
  /** Chips on a bet, one by one. `from`: the purse of who bets, or the bank for a win. */
  const pay = (key: string, base: Spot, from: Spot, much: number, at: number, quick = false) => {
    const stack = stackOf(key);
    stack.worth += much;
    let time = at;
    const fresh = chipsFor(much, Math.max(1, HIGHEST - stack.chips.length), values);
    for (const [row, value] of fresh.entries()) {
      const level = stack.chips.length;
      const to = onStack(base, level);
      const own = tossChip({ from: loose(from, 4), to, row, onChip: level > 0 });
      stack.chips.push(things.add("chip", value, time, own));
      busy(time + own.there);
      const part = clamp(row / 8);
      time += quick ? PACE.chips[1] : mix(PACE.chips[0], PACE.chips[1], part);
    }
  };
  /** A whole stack goes over the cloth, and is gone there. */
  const take = (key: string, to: Spot, at: number) => {
    for (const [level, chip] of (stacks.get(key)?.chips ?? []).entries()) {
      const from = endOf(chip);
      leaves(chip, at, pushChip(from, { ...from, x: to.x, z: to.z, size: to.size }, level));
    }
    stacks.delete(key);
  };

  /** Chips that went on a bet before the cards came, or were taken back. */
  function bets(view: TableView, now: number) {
    for (const { seat, bet, hands } of view.seats) {
      if (hands.length > 0) continue;
      const key = handId(seat, 0);
      const lies = stackOf(key).worth;
      const base = places.bet(seat, 0, 1);
      if (bet > lies) pay(key, base, places.purse(seat), bet - lies, now);
      else if (bet < lies) {
        take(key, places.purse(seat), now);
        if (bet > 0) pay(key, base, places.purse(seat), bet, now + 0.3);
      }
    }
  }

  /** The first two cards for everybody, round the table. */
  function opening(view: TableView, now: number, { open }: Shows) {
    const all = view.seats.filter((s) => s.hands.length > 0);
    for (const k of [0, 1]) {
      for (const { seat, hands } of all) {
        // Somebody who split already: their second card came later.
        const own = hands.length > 1 ? hands.map((h) => h.cards[0] ?? HIDDEN) : hands[0]?.cards;
        const who = handId(seat, 0);
        const there = deal(who, own?.[k] ?? HIDDEN, places.card(seat, 0, 1, k, 2), now);
        say(who, there, (own ?? []).slice(0, k + 1), null);
      }
      // The second one is face down. It lies half turned round, so it is right when it is turned over.
      const spot = places.dealer(k, 2);
      const hidden = k === 1 && !open;
      const to = hidden ? { ...spot, turn: -PI, faceDown: true } : spot;
      const there = deal(DEALER, view.dealer[k] ?? HIDDEN, to, now);
      say(DEALER, there, view.dealer.slice(0, hidden ? 1 : k + 1), null);
    }
  }

  /** One hand becomes two. */
  function splits(seat: number, hands: readonly Hand[], now: number) {
    const [one, two] = [handId(seat, 0), handId(seat, 1)];
    const [first, second] = cardsOf(one);
    if (hands.length < 2 || cards.has(two) || !first || !second) return;
    cards.set(one, [first]);
    cards.set(two, [second]);
    for (const [hand, card] of [first, second].entries()) {
      const to = places.card(seat, hand, 2, 0, 2);
      move(card, now, shiftCard(endOf(card), { ...to, turn: endOf(card).turn }, 0.3));
      say(handId(seat, hand), now, (hands[hand]?.cards ?? []).slice(0, 1), null);
    }
    const base = places.bet(seat, 0, 2);
    for (const [level, chip] of stackOf(one).chips.entries()) {
      const to = { ...endOf(chip), x: base.x, z: base.z, size: base.size };
      move(chip, now, pushChip(endOf(chip), to, level, 0.3));
    }
    pay(two, places.bet(seat, 1, 2), places.purse(seat), hands[1]?.bet ?? 0, now + 0.1);
  }

  /** Cards that somebody took, and what they put in for them. */
  function draws(view: TableView, now: number) {
    for (const { seat, hands } of view.seats) {
      splits(seat, hands, now);
      for (const [n, hand] of hands.entries()) {
        const who = handId(seat, n);
        // Over 21 before: those chips are gone, and nothing more comes.
        if (settled.has(who)) continue;
        const lies = stackOf(who).worth;
        if (hand.bet > lies) {
          const base = places.bet(seat, n, hands.length);
          pay(who, base, places.purse(seat), hand.bet - lies, now);
        }
        for (let k = cardsOf(who).length; k < hand.cards.length; k++) {
          const spot = (at: number, of: number) => places.card(seat, n, hands.length, at, of);
          const many = Math.max(2, hand.cards.length);
          const start = Math.max(now, shoe);
          room(who, spot, many, start + 0.12);
          // The one card of a double lies across, as at every real table.
          const across = hand.doubled && k === hand.cards.length - 1 ? PI / 2 : 0;
          const at = spot(k, many);
          const to = { ...at, turn: (at.turn ?? 0) + across };
          const there = deal(who, hand.cards[k] ?? HIDDEN, to, start);
          const own = hand.cards.slice(0, k + 1);
          const bust = isBust(own);
          say(who, there, own, bust ? "lost" : null);
          if (!bust) continue;
          // The chips do not wait for the dealer.
          settled.add(who);
          take(who, places.bank, there + PACE.lost);
        }
      }
    }
  }

  /** The dealer turns the hidden card over and draws. Slowly when something hangs on it. */
  function dealer(view: TableView, now: number, rules: Shows) {
    const hands = view.seats.flatMap((s) => s.hands).map((h) => ({ ...h, outcome: early(h) }));
    let time = Math.max(now, until) + PACE.breath;
    // What lies open already is not turned over.
    for (let k = rules.open ? 2 : 1; k < view.dealer.length; k++) {
      const face = view.dealer[k] as number;
      const seen = view.dealer.slice(0, k);
      const tense = Math.max(0, ...hands.map((h) => tensionOf(h, seen, rules)));
      const slow = tense >= PACE.calm;
      const down = k === 1 || slow;
      if (k > 1) {
        room(DEALER, places.dealer, view.dealer.length, time);
        const spot = places.dealer(k, view.dealer.length);
        const to = down ? { ...spot, turn: -PI, faceDown: true } : spot;
        time = deal(DEALER, face, to, time) + (slow ? 0.12 : 0);
      }
      const card = cardsOf(DEALER)[k];
      if (card && down) {
        card.face = face;
        const seconds = turnTime(tense);
        if (slow) hushes.push({ at: time, until: time + seconds, much: tense });
        time = move(card, time, turnCard(endOf(card), seconds, slow ? tense : 0));
      }
      say(DEALER, time, view.dealer.slice(0, k + 1), null);
      time = busy(time + PACE.breath * (slow ? 1 : 0.6));
    }
  }

  /** Who lost, then who won: so the good news comes last. */
  function payout(view: TableView, now: number) {
    const time = Math.max(now, until);
    const all = view.seats.flatMap(({ seat, hands }) =>
      hands.map((hand, n) => ({ seat, n, hand, who: handId(seat, n), of: hands.length })),
    );
    for (const { who, hand } of all) {
      if (settled.has(who)) continue;
      settled.add(who);
      say(who, time, hand.cards, hand.outcome);
      if (hand.outcome === "lost") take(who, places.bank, time + PACE.lost);
    }
    const start = time + (all.some(({ hand }) => hand.outcome === "lost") ? PACE.lost * 1.6 : 0.1);
    for (const { seat, n, who, hand, of } of all) {
      if (hand.got <= hand.bet) continue;
      // Beside their own chips, so everybody sees that it is as much again.
      const base = places.bet(seat, n, of);
      const beside = { ...base, x: base.x + CHIP.radius * 2.15 * (base.size ?? 1) };
      pay(`${who}+`, beside, places.bank, hand.got - hand.bet, start);
    }
    const home = Math.max(until, start) + PACE.admire;
    for (const { seat, who, hand } of all) {
      if (hand.got <= 0) continue;
      take(who, places.purse(seat), home);
      take(`${who}+`, places.purse(seat), home);
    }
  }

  /** The table is empty again. */
  function sweep(now: number) {
    const time = Math.max(now, until);
    const lie = new Set([...cards.values()].flat());
    // From the right to the left. Of two above each other the one that was dealt first.
    const all = things.all().filter((thing) => lie.has(thing));
    all.sort((a, b) => endOf(b).x - endOf(a).x);
    for (const [k, card] of all.entries()) {
      const to = { ...places.tray, y: 0.6 + k * 0.02 };
      leaves(card, time + k * PACE.sweep, sweepCard(endOf(card), to));
    }
    cards.clear();
    for (const key of [...stacks.keys()]) take(key, places.purse(Number.parseInt(key, 10)), time);
    for (const who of words.keys()) say(who, time, [], null);
    settled.clear();
  }

  const forget = (now: number) => {
    things.forget(now);
    hushes = hushes.filter((h) => h.until > now - 1);
    for (const [who, all] of words) {
      const first = begun(all, now);
      if (first > 0) words.set(who, all.slice(first));
    }
  };

  const show: Show = {
    rest(view, now, rules = RULES) {
      things.clear();
      cards.clear();
      stacks.clear();
      words = new Map();
      settled.clear();
      last = null;
      [shoe, until] = [now - 1000, now - 1000];
      // The same plan, but long ago: so what lies there is exactly what would have come of it.
      show.next(view, now - 1000, rules);
      things.settle(now - 500);
      for (const all of words.values()) for (const w of all) w.at = Math.min(w.at, now - 500);
      hushes = [];
      [shoe, until] = [now, now];
    },
    next(view, now, rules = RULES) {
      forget(now);
      const seats = view.seats.map((s) => s.seat);
      places = layout(own, seats);
      shoe = Math.max(shoe, now);
      const before = last;
      const other = before !== null && before.round !== view.round;
      // The cards of a round that is over go first, also when we missed how it ended.
      const over = view.phase === "bet" || other;
      if (over && cards.size > 0) sweep(now);
      const start = Math.max(now, over ? until : now);
      if (view.phase === "bet") bets(view, now);
      else {
        const dealt = cards.has(DEALER);
        if (!dealt) {
          for (const { seat, hands } of view.seats) {
            const key = handId(seat, 0);
            // The bets of this round, for who comes in when the cards lie there already.
            const first = hands[0];
            if (!first || stackOf(key).chips.length > 0) continue;
            const much = first.doubled ? first.bet / 2 : first.bet;
            pay(key, places.bet(seat, 0, 1), places.purse(seat), much, start, true);
          }
          opening(view, start, rules);
        }
        draws(view, dealt ? now : until);
        if (view.phase === "paid" && (other || before?.phase !== "paid")) {
          dealer(view, now, rules);
          payout(view, now);
        }
      }
      last = structuredClone(view);
      return until;
    },
    at: things.at,
    heard: things.heard,
    said(who, now) {
      const all = words.get(who) ?? [];
      const { cards = [], outcome = null } = all[begun(all, now)] ?? {};
      return { cards, outcome };
    },
    hush(now) {
      const own = hushes.map(({ at, until: end, much }) =>
        now < at ? 0 : much * smooth((now - at) / 0.5) * (1 - smooth((now - end) / 0.35)),
      );
      return Math.max(0, ...own);
    },
    turning: (now) => hushes.find(({ at, until: end }) => at <= now && now < end) ?? null,
    get until() {
      return until;
    },
  };
  return show;
}

/** What was sure of a hand before the dealer played. */
const early = ({ cards, outcome }: Hand): Outcome | null =>
  isBust(cards) ? "lost" : outcome === "natural" || outcome === "many" ? outcome : null;
