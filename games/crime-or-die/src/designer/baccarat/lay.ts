/**
 * What lies where on a baccarat table of a casino, and which card is in a hand. The two hands are on the left and on the right, each
 * with its money below it, and between them is room for the big card: so all of it fits in a panel that is wider than it is high.
 * Out of what a page knows and nothing else, so it can never show more than that. In centimetres: x to the right, z to you. Pure.
 */
import {
  type CardLies,
  HIDDEN,
  HIGHER,
  type InHand,
  kindOf,
  type Lay,
  type PileLies,
  type Spot,
  suitOf,
} from "@games/cards/baccarat";
import { AGAINST, BANK } from "../../casino/baccarat";
import type { BaccaratView, Bet, Dealt, Side } from "../../casino/baccaratview";

/** Half of what the camera has to see to the sides, and from where to where. */
export const SIGHT = { x: 20.7, back: -11, front: 13.2 } as const;
/** The big card. */
export const HAND = { z: 1, long: 22.5, beside: 4 } as const;

/** The middle of the left half and of the right half. */
const HALF = 13.8;
const middle = (side: Side) => (side === 0 ? -HALF : HALF);
export const handAt = (side: Side, k: number): Spot => ({
  ...{ x: middle(side) - 3.1 + k * 3.1, z: -4.4, y: k * HIGHER },
});
export const nameAt = (side: Side): Spot => ({ x: middle(side), z: -10.3 });
export const totalAt = (side: Side): Spot => ({ x: middle(side) - 1.55, z: 0.7 });
export const BOX = { wide: 13.2, deep: 9.4, z: 8 } as const;
export const boxAt = (side: Side): Spot => ({ x: middle(side), z: BOX.z });
/** Your chips in a box, and those of everybody else together. Between its name and how much it is. */
export const mineAt = (side: Side): Spot => ({ x: middle(side) + 2.4, z: 8.1, size: 1.1 });
export const restAt = (side: Side): Spot => ({ x: middle(side) - 3.4, z: 8.1, size: 0.85 });

const YOU: Spot = { x: 0, z: 34 };
const FRIENDS: Spot = { x: 0, z: -30 };

const idOf = ({ id }: Dealt) => `c${id}`;
/** Which card that is, for the owner's device. */
export const cardAt = (id: string): number => Number(id.slice(1));

/** The card that everybody sees being bent. */
function shared({ bend, peek, hands, seat }: BaccaratView): InHand | null {
  if (!bend || !peek || bend.turner === null) return null;
  for (const side of [AGAINST, BANK] as const) {
    const k = hands[side].findIndex(({ id }) => id === bend.id);
    const card = hands[side][k];
    if (!card) continue;
    return {
      ...{ id: idOf(card), at: handAt(side, k), may: peek.may, suit: peek.suit, card: null },
      ...{ known: false, yours: bend.turner === seat, opens: true, edges: bend.edges },
    };
  }
  return null;
}
const amount = (bet: Bet | null, side: Side): number =>
  bet?.side === side && bet.took === null ? bet.much + (bet.more?.much ?? 0) : 0;
/** Your money, and that of all the others together. */
export function pilesOf(view: BaccaratView): PileLies[] {
  const { way, phase, mine, others, pot, holder, seat, house } = view;
  const out: PileLies[] = [];
  const put = (id: string, much: number, at: Spot, from: Spot) => {
    if (much > 0) out.push({ id, much, at, from });
  };
  // What was won or lost is on its way.
  const over = phase === "told" || phase === "hold";
  if (!over) {
    for (const side of [AGAINST, BANK] as const) {
      put(`mine${side}`, amount(mine, side), mineAt(side), YOU);
      const rest = others.reduce((sum, { bet }) => sum + amount(bet, side), 0);
      const all = way === "bank" && side === AGAINST && phase !== "dare" ? rest + house : rest;
      if (way === "squeeze" || side === AGAINST) put(`rest${side}`, all, restAt(side), FRIENDS);
    }
  }
  const own = holder === seat;
  if (way === "bank")
    put("pot", pot, own ? mineAt(BANK) : { ...restAt(BANK), size: 1.1 }, own ? YOU : FRIENDS);
  return out;
}
/** Where chips go that do not lie there any more. The rest is for the house. */
function goesOf({ way, won, mine, holder, seat, pot, phase }: BaccaratView): Record<string, Spot> {
  if (way === "bank") {
    const lost = won === BANK ? mineAt(BANK) : undefined;
    const taken = phase === "told" && pot === 0 && won !== AGAINST;
    return {
      mine0: lost ?? YOU,
      rest0: lost ?? FRIENDS,
      ...((taken || (won === AGAINST && mine)) && {
        pot: holder === seat && taken ? YOU : FRIENDS,
      }),
    };
  }
  const goes: Record<string, Spot> = {};
  for (const side of [AGAINST, BANK] as const) {
    // A draw gives all of it back, and whoever took their money has it already.
    const wins = won === side || won === 2;
    if (wins || mine?.took != null) goes[`mine${side}`] = YOU;
    if (wins) goes[`rest${side}`] = FRIENDS;
  }
  return goes;
}

/** `looked`: your own cards that you have bent open in the dark. Nobody else sees when. */
export function layOf(view: BaccaratView, looked: ReadonlySet<string>): Lay {
  const { way, hands, phase, looked: seen, holder, leader, seat } = view;
  let own: InHand | null = null;
  const shows = way === "bank" && phase === "show";
  const cards = hands.flatMap((hand, s) => {
    const side = s as Side;
    const looks = phase === "look" && (side === BANK ? holder : leader) === seat && !seen[side];
    return hand.map((card, k): CardLies => {
      const at = handAt(side, k);
      const closed = looks && !looked.has(idOf(card));
      if (closed && !own && card.card !== HIDDEN) {
        own = {
          ...{ id: idOf(card), at, may: [kindOf(card.card)], suit: suitOf(card.card), edges: 0 },
          ...{ card: card.card, yours: true, opens: true, known: true },
        };
      }
      return {
        ...{ id: idOf(card), card: closed ? HIDDEN : card.card, at },
        // At the end they open one by one: first those against the bank.
        ...(shows
          ? { waits: (side === AGAINST ? 0.1 : 1.15) + k * 0.5, tense: k === 1 ? 0.5 : 0.1 }
          : { tense: 0.25 }),
      };
    });
  });
  return {
    scene: { cards, piles: pilesOf(view), goes: goesOf(view) },
    hand: own ?? (phase === "bend" ? shared(view) : null),
  };
}
