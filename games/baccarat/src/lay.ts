/**
 * What there is to see on this page: what lies where on the table, and which card is in a hand. Out of a view and nothing
 * else, so it can never show more than what this page was told. Pure. In centimetres: x to the right, z to you.
 */
import {
  type CardLies,
  type Edges,
  HIDDEN,
  HIGHER,
  kindOf,
  type May,
  type PileLies,
  type Scene,
  type Spot,
  suitOf,
} from "@games/cards/baccarat";
import { AGAINST, OWN, playerOf } from "./bank";
import type { Mode } from "./config";
import type { Dealt, Side, View } from "./state";

/** The card that is in a hand now. */
export interface InHand {
  id: string;
  /** Where it lies on the table before that. */
  at: Spot;
  may: May;
  suit: number;
  /** Null: this page does not know it. */
  card: number | null;
  /** Bent by you, and so far that it opens. */
  yours: boolean;
  opens: boolean;
  /** This page knows all that it may see, so it does not have to ask when you look at an edge. */
  known: boolean;
  /** What everybody has seen of it. */
  edges: Edges;
}
export interface Lay {
  scene: Scene;
  hand: InHand | null;
}

// ---------------------------------------------------------------- the places

/** The two hands lie beside each other, as at a real table: Player on the left, and the bank on the right. */
export const handAt = (side: Side, k: number): Spot => ({
  ...{ x: (side === 0 ? -10.1 : 3.9) + k * 3.1, z: -0.6, y: k * HIGHER },
});
export const nameAt = (side: Side): Spot => ({ x: side === 0 ? -8.55 : 5.45, z: -6.9 });
export const totalAt = (side: Side): Spot => ({ x: side === 0 ? -8.55 : 5.45, z: 5.1 });
/** The two boxes on the cloth where money goes. */
export const BOX = { wide: 12.6, deep: 12.4, z: 14.6 } as const;
export const boxAt = (side: Side): Spot => ({ x: side === 0 ? -6.7 : 6.7, z: BOX.z });
/** Your chips in a box, and those of everybody else together. */
export const mineAt = (side: Side): Spot => ({ x: boxAt(side).x + 2.6, z: BOX.z + 1.4 });
export const restAt = (side: Side): Spot => ({ x: boxAt(side).x - 3.4, z: BOX.z - 1.6, size: 0.8 });

const SMALL = 0.78;
/** The square of nine, and the bank beside it, one card over the other. */
export const cellAt = (cell: number): Spot => ({
  ...{ x: ((cell % 3) - 1) * 5.6 + 2.5, z: (Math.floor(cell / 3) - 1) * 7.6, size: SMALL },
});
/** Half of a place in the square. */
export const CELL = { wide: 2.62, deep: 3.6 } as const;
export const bankAt = (k: number): Spot => ({
  x: -10.4,
  z: -3.8 + k * 4.4,
  y: k * HIGHER,
  size: SMALL,
});
export const BANK_AT: Spot = { x: -10.4, z: -9.7 };
/** The number of a line stands beside its row, or under its column. */
export const lineAt = (line: number): Spot =>
  line < 3 ? { x: 12.7, z: cellAt(line * 3).z } : { x: cellAt(line - 3).x, z: 13.1 };
/** A new card waits here before you take it. */
const DECK: Spot = { x: 12.4, z: 22, size: SMALL };

/** What the camera has to see, and where the card in your hand lies. `long`: how long it is there. */
export const SIGHT: Readonly<
  Record<Mode, { x: number; back: number; front: number; hand: { z: number; long: number } }>
> = {
  nines: { x: 14.2, back: -11.4, front: 35, hand: { z: 25, long: 18.4 } },
  bank: { x: 14, back: -8.6, front: 27, hand: { z: 16.4, long: 19 } },
  squeeze: { x: 14, back: -8.6, front: 27, hand: { z: 16.4, long: 19 } },
};

const YOU: Spot = { x: 0, z: 38 };
const FRIENDS: Spot = { x: 0, z: -30 };

// ---------------------------------------------------------------- what lies there

const idOf = ({ id }: Dealt) => `c${id}`;
/** Its card, unless nobody told us. */
const faceOf = ({ card }: Dealt): number => card;

/** The card that everybody sees being bent. */
function shared(view: View, own: number, card: Dealt | undefined, at: Spot): InHand | null {
  const { bend, peek } = view;
  if (!bend || !peek || !card || bend.turner === null) return null;
  return {
    ...{ id: idOf(card), at, may: peek.may, suit: peek.suit, card: null, known: false },
    ...{ yours: bend.turner === own, opens: true, edges: bend.edges },
  };
}

function layNines(view: View, own: number): Lay {
  const { nines, phase, config, peek } = view;
  const seat = Math.max(0, own);
  const cards: CardLies[] = nines.bank.map((card, k) => ({
    ...{ id: idOf(card), card: faceOf(card), at: bankAt(k), tense: 0.3 },
  }));
  for (const [cell, card] of (nines.squares[seat] ?? []).entries()) {
    if (card) cards.push({ id: idOf(card), card: faceOf(card), at: cellAt(cell) });
  }
  let hand: InHand | null = null;
  if (phase === "lay" && nines.card && peek) {
    const whole = config.look === "whole";
    const { card } = nines;
    cards.push({ id: idOf(card), card: HIDDEN, at: DECK });
    hand = {
      ...{ id: idOf(card), at: DECK, may: peek.may, suit: peek.suit, known: true, edges: 0 },
      ...{ card: whole ? card.card : null, yours: own >= 0, opens: whole },
    };
  }
  if (phase === "bend") {
    hand = shared(view, own, nines.bank[nines.opened], bankAt(nines.opened));
  }
  return { scene: { cards, piles: [] }, hand };
}

/** A pile for you, and one for all the others together. */
function piles(bets: readonly (readonly [side: Side, much: number])[], own: number): PileLies[] {
  const out: PileLies[] = [];
  for (const side of [0, 1] as const) {
    const of = (mine: boolean) =>
      bets.reduce(
        (sum, [on, much], s) => sum + (on === side && (s === own) === mine ? much : 0),
        0,
      );
    if (of(true) > 0) out.push({ id: `mine${side}`, much: of(true), at: mineAt(side), from: YOU });
    if (of(false) > 0) {
      out.push({ id: `rest${side}`, much: of(false), at: restAt(side), from: FRIENDS });
    }
  }
  return out;
}

function laySqueeze(view: View, own: number): Lay {
  const { squeeze, bend, phase } = view;
  const { hands, bets, road } = squeeze;
  const cards = hands.flatMap((hand, side) =>
    hand.map(
      (card, k): CardLies => ({
        ...{ id: idOf(card), card: faceOf(card), at: handAt(side as Side, k), tense: 0.25 },
      }),
    ),
  );
  let hand: InHand | null = null;
  for (const side of [0, 1] as const) {
    const k = hands[side].findIndex(({ id }) => id === bend?.id);
    if (k >= 0) hand = shared(view, own, hands[side][k], handAt(side, k));
  }
  const won = road.at(-1);
  const goes: Record<string, Spot> = {};
  for (const side of [0, 1] as const) {
    // A draw gives all of it back, and who took their money has it already.
    const wins = won === side || won === 2 || (bets[own]?.took ?? null) !== null;
    if (wins) goes[`mine${side}`] = YOU;
    if (won === side || won === 2) goes[`rest${side}`] = FRIENDS;
  }
  const money =
    phase === "told"
      ? []
      : bets.map((bet): readonly [Side, number] =>
          bet && bet.took === null ? [bet.side, bet.much + (bet.more?.much ?? 0)] : [0, 0],
        );
  return { scene: { cards, piles: piles(money, own), goes }, hand };
}

/** `looked`: your own cards that you have bent open. Nobody else sees when. */
function layBank(view: View, own: number, looked: ReadonlySet<number>): Lay {
  const { bank, phase, bend } = view;
  const { hands, holder, pot, bets, end } = bank;
  let hand: InHand | null = null;
  const shows = phase === "show";
  const cards = hands.flatMap((cards, side) => {
    const mine = playerOf(bank, side as Side) === own && own >= 0;
    const looks = phase === "look" && mine && !bank.looked[side as Side];
    return cards.map((card, k): CardLies => {
      const at = handAt(side as Side, k);
      const closed = looks && !looked.has(card.id);
      if (closed && !hand && card.card !== HIDDEN) {
        hand = {
          ...{ id: idOf(card), at, may: [kindOf(card.card)], suit: suitOf(card.card) },
          ...{ card: card.card, yours: true, opens: true, known: true, edges: 0 },
        };
      }
      return {
        ...{ id: idOf(card), card: closed ? HIDDEN : faceOf(card), at },
        // At the end they open one by one: first those against the bank.
        ...(shows ? { waits: [0.1, 1.15][side], tense: k === 1 ? 0.5 : 0.1 } : { tense: 0.25 }),
        ...(shows && k === 1 ? { waits: [0.6, 1.7][side] } : {}),
      };
    });
  });
  for (const side of [AGAINST, OWN] as const) {
    const k = hands[side].findIndex(({ id }) => id === bend?.id);
    if (k >= 0) hand = shared(view, own, hands[side][k], handAt(side, k));
  }
  const inPlay = phase === "look" || phase === "choose" || phase === "bend" || phase === "show";
  const all = piles(inPlay ? bets.map((bet) => [AGAINST, bet] as const) : [], own);
  if (pot > 0 && phase !== "told") {
    const mine = holder === own;
    all.push({
      ...{ id: "pot", much: pot, at: mine ? mineAt(OWN) : { ...restAt(OWN), size: 1 } },
      from: mine ? YOU : FRIENDS,
    });
  }
  const lost = end === "bank" ? mineAt(OWN) : undefined;
  const goes: Record<string, Spot> = {
    mine0: lost ?? YOU,
    rest0: lost ?? FRIENDS,
    pot: end === "side" ? ((bets[own] ?? 0) > 0 ? YOU : FRIENDS) : holder === own ? YOU : FRIENDS,
  };
  return { scene: { cards, piles: all, goes }, hand };
}

export function layOf(view: View, own: number, looked: ReadonlySet<number>): Lay {
  if (view.config.mode === "nines") return layNines(view, own);
  return view.config.mode === "bank" ? layBank(view, own, looked) : laySqueeze(view, own);
}
