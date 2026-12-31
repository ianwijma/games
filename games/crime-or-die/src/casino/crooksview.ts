/** What a page shows of a race of tin crooks. */
import type { Deed } from "@games/race";
import type { View } from "./gameview";

export type Way = "jump" | "tricks";

/** What somebody has on a race. */
export interface Ticket {
  /** Whose lane. Null: they took their money. */
  who: number | null;
  /** What it brings when that one is first. Or what they took. */
  pays: number;
  /** How often they changed it. */
  jumps: number;
}
export interface CrooksView extends View {
  game: "race";
  way: Way;
  round: number;
  phase: "bet" | "race" | "paid";
  /** Seconds left to bet, and how many there were. Null: nobody is in a hurry. */
  left: number | null;
  of: number;
  chips: readonly number[];
  /** The most on one crook, and the most that a ticket can pay. */
  most: number;
  pays: number;
  /** From these four a page makes the same race: the track, the luck of every tick, what was done, and seconds since the gate. */
  course: number;
  luck: string;
  deeds: readonly Deed[];
  since: number | null;
  who: number | null;
  /** Dollars that they have in it. */
  put: number;
  ready: boolean;
  ticket: Ticket | null;
  tricks: number;
  /** The same bet as the last time, or null. */
  again: { who: number; much: number } | null;
  won: number;
  over: boolean;
  /** `who`: null when nobody may know it. */
  others: { seat: number; who: number | null; ready: boolean; jumps: number; took: boolean }[];
  /**
   * What all tickets together pay, by crook. In a race with tricks the price follows from it: whoever makes a friend richer pays
   * for that too.
   */
  all: readonly number[];
  /** Who won the last races, the newest first. */
  before: readonly number[];
}
