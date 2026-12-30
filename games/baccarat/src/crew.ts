/** The computer players: who they are, which side they like, and how much they dare. What is said of them is true. Pure. */
import type { Random } from "@games/game";

export interface Guest {
  name: string;
  habit: string;
  /** The side that they bet on: Player (0), Bank (1), who won last, who did not, or any. */
  likes: 0 | 1 | "last" | "other" | "any";
  /** From 0 (careful) to 1 (wild). */
  dares: number;
  /** How often they lay a card in a place that is not the best. 0.1 is sharp, 0.5 is dreaming. */
  slips: number;
}

export const CREW: readonly Guest[] = [
  { name: "Vera", habit: "Always the Player", likes: 0, dares: 0.35, slips: 0.12 },
  { name: "Hugo", habit: "Always the Bank", likes: 1, dares: 0.5, slips: 0.25 },
  { name: "Mei", habit: "Goes with who won last", likes: "last", dares: 0.6, slips: 0.1 },
  { name: "Anton", habit: "Never with who won last", likes: "other", dares: 0.45, slips: 0.3 },
  { name: "Rosa", habit: "Dares everything", likes: "any", dares: 0.95, slips: 0.4 },
  { name: "Bas", habit: "Takes the money and runs", likes: "any", dares: 0.08, slips: 0.18 },
  { name: "Iris", habit: "Counts on her fingers, and well", likes: 0, dares: 0.3, slips: 0.05 },
  { name: "Joop", habit: "Believes in dragons", likes: "last", dares: 0.8, slips: 0.35 },
  { name: "Lin", habit: "Waits for the turn", likes: "other", dares: 0.55, slips: 0.2 },
  { name: "Fien", habit: "The Bank, but only a little", likes: 1, dares: 0.12, slips: 0.22 },
  { name: "Marco", habit: "Loud, and rarely right", likes: "any", dares: 0.85, slips: 0.5 },
  { name: "Greet", habit: "Lays cards like bricks", likes: 1, dares: 0.25, slips: 0.08 },
  { name: "Omar", habit: "Player, whatever happens", likes: 0, dares: 0.65, slips: 0.28 },
  { name: "Nel", habit: "Goes home early", likes: "last", dares: 0.05, slips: 0.3 },
  { name: "Tijs", habit: "Once more. Always once more", likes: 1, dares: 1, slips: 0.33 },
  { name: "Aya", habit: "Sees it before you do", likes: "any", dares: 0.4, slips: 0.06 },
  { name: "Wout", habit: "Against the wind", likes: "other", dares: 0.7, slips: 0.26 },
  { name: "Lies", habit: "Careful, and she smiles", likes: 0, dares: 0.18, slips: 0.14 },
  { name: "Sil", habit: "Dreams a bit", likes: "any", dares: 0.5, slips: 0.6 },
];

/** Which side they bet on. `last`: who won the round before, or null. */
export function guestSide({ likes }: Guest, last: 0 | 1 | null, random: Random): 0 | 1 {
  const any = random.int(2) as 0 | 1;
  if (likes === 0 || likes === 1) return likes;
  if (likes === "any" || last === null) return any;
  return likes === "last" ? last : ((1 - last) as 0 | 1);
}
/** What they put down, in whole chips of `unit`. */
export function guestBet({ dares }: Guest, money: number, unit: number, random: Random): number {
  const most = Math.floor(money / unit);
  const wants = Math.round(most * dares * (0.15 + random.next() * 0.35));
  return Math.min(most, Math.max(1, wants)) * unit;
}
/** Halfway, with this chance to win: take the money, put more on it, or nothing. */
export function guestHalfway(
  { dares }: Guest,
  win: number,
  random: Random,
): "take" | "more" | null {
  if (win > 0.62 && random.next() < dares * 0.35) return "more";
  if (win < 0.4 && random.next() < (1 - dares) * 0.3) return "take";
  return null;
}
/** What they put in the bank when it is theirs. */
export function guestStake({ dares }: Guest, money: number, unit: number, random: Random): number {
  const most = Math.min(10, Math.floor(money / unit));
  return Math.max(1, Math.min(most, 1 + random.int(1 + Math.round(dares * 5)))) * unit;
}
/** What they bet against a bank of this much. All of it is a banco. */
export function guestDares(
  { dares }: Guest,
  { pot, money, unit }: { pot: number; money: number; unit: number },
  random: Random,
): number {
  // The higher it is, the fewer of them dare all of it.
  const high = pot / unit;
  if (money >= pot && random.next() < (dares * 0.45) / Math.sqrt(high)) return pot;
  if (random.next() < 0.1) return 0;
  const chips = Math.max(1, Math.round(high * (0.15 + dares * 0.4 * random.next())));
  return Math.min(Math.floor(money / unit), chips) * unit;
}
/** Their bank won so often, and there is this much in it: once more? */
export const guestGoesOn = ({ dares }: Guest, wins: number, random: Random): boolean =>
  random.next() < dares ** (wins * 0.7);
