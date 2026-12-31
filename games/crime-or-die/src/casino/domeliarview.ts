/** What a page shows of three dice where you may lie. */
import type { DomeBase } from "./domeview";

/** Somebody in the game: one who sits there, or which of the crooks it is. */
export interface Chair {
  seat: number;
  guest: number | null;
  hearts: number;
}
export interface LiarView extends DomeBase {
  way: "liar";
  /** What everybody puts in, or 0: whoever is first may say it. And what lies in the middle. */
  stake: number;
  pot: number;
  /** Who plays, also when it is just over. And who is in for the next one. */
  chairs: Chair[];
  ready: number[];
  /** They paid for this game. */
  plays: boolean;
  /** It has to be more than this. */
  bar: number;
  said: { seat: number; many: number } | null;
  verdict: { lie: boolean; loser: number } | null;
  /** It is over: who took it, or -1 for the crooks together. */
  winner: number | null;
}
