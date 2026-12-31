/** What a page shows of a baccarat table. */
import type { Edges, Halfway, May } from "@games/cards/baccarat";
import type { View } from "./gameview";

export type Way = "squeeze" | "bank";
export type Side = 0 | 1;

/** A card on the table. `HIDDEN` for who may not know it. */
export interface Dealt {
  id: number;
  card: number;
}
export type Hands = [Dealt[], Dealt[]];
/** `turner`: whose hand it is in. Null: nobody bends it, and it opens by itself. */
export interface Bend {
  id: number;
  turner: number | null;
  edges: Edges;
}
/** What everybody may know of the card that is bent now. */
export interface Peek {
  id: number;
  may: May;
  /** -1: nobody saw that yet. */
  suit: number;
}
/** 2: nobody. */
export type Won = Side | 2;
export interface Bet extends Halfway {
  side: Side;
  /** What they took for it halfway. */
  took: number | null;
}
export type Phase = "bet" | "dare" | "look" | "choose" | "bend" | "show" | "told" | "hold";
export interface BaccaratView extends View {
  game: "baccarat";
  way: Way;
  round: number;
  /** Another number at everything that changes. */
  step: number;
  /**
   * - bet: chips go down. dare (`bank`): friends bet against it. look: both see their own two cards. choose: one more card?
   * - bend: a card is bent open. show: it lies there, or all of them turn over. hold (`bank`): go on, or take it? told: it is over.
   */
  phase: Phase;
  /** Seconds left, and how many there were. Null: nobody is in a hurry. */
  left: number | null;
  of: number;
  chips: readonly number[];
  /** The most that somebody can bet. */
  most: number;
  seat: number;
  hands: Hands;
  bend: Bend | null;
  peek: Peek | null;
  mine: Bet | null;
  others: { seat: number; bet: Bet | null; ready: boolean; got: number; put: number }[];
  ready: boolean;
  /** The same bet as the last time, as far as it fits, or 0 dollars. */
  again: { side: Side; much: number };
  won: Won | null;
  put: number;
  got: number;
  /** Who won, the newest first. */
  before: Won[];
  // --- bank ---
  holder: number;
  /** Who plays against it. Null: somebody of the house. */
  leader: number | null;
  /** What lies in the bank, what the holder put in, how often it won, and how much of it the house bets against. */
  pot: number;
  began: number;
  wins: number;
  house: number;
  /** Who has seen their own two cards, and who chooses now. */
  looked: [boolean, boolean];
  asks: Side | null;
  /** There is not more in the safe, so they cannot go on. */
  full: boolean;
  /** Nobody looks: a chip still fits here, of so much at most. */
  late?: [side: Side, most: number];
}
