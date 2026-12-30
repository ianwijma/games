/**
 * An evening among the rich: the machine of a grand casino in Crime or Die. Its drums are the biggest, so its jackpot is
 * the rarest. What it looks like is in `grand-kind.ts`.
 */
import type { Machine } from "../card/machine";

export const [GLASS, ACE, CIGAR, PEARLS, CROWN, DIAMOND, MASK] = [0, 1, 2, 3, 4, 5, 6] as const;
const [G, A, C, P, K, D, M] = [GLASS, ACE, CIGAR, PEARLS, CROWN, DIAMOND, MASK];

export const grand: Machine = {
  signs: [
    { id: "glass", name: "glass of champagne" },
    { id: "ace", name: "ace" },
    { id: "cigar", name: "cigar" },
    { id: "pearls", name: "string of pearls" },
    { id: "crown", name: "crown" },
    { id: "diamond", name: "diamond" },
    { id: "mask", name: "mask" },
  ],
  joker: M,
  // 5 glasses, 5 aces, 3 cigars, 3 times pearls, 2 crowns, a diamond and a mask.
  strips: [
    [G, A, C, G, P, A, K, G, A, C, D, G, P, A, M, G, C, A, K, P],
    [A, G, P, A, C, G, K, A, G, M, C, A, P, G, K, A, D, C, G, P],
    [G, C, A, G, K, P, A, G, D, A, C, P, G, A, K, G, C, A, M, P],
    [P, G, A, K, C, G, A, P, G, C, A, M, G, K, A, C, P, G, A, D],
    [A, P, G, C, A, D, G, K, P, A, G, C, A, G, P, M, A, C, G, K],
  ],
  tasks: [
    {
      ...{ level: "easy", id: "pairs", says: "Two pairs" },
      ...{ shows: [G, G, A, A], need: { groups: [2, 2] } },
    },
    // No glass and no cigar.
    {
      ...{ level: "easy", id: "healthy", says: "Good manners" },
      ...{ shows: [A, P, K, P, A], need: { without: [G, C] } },
    },
    { level: "easy", id: "ace3", says: "3 aces", shows: [A, A, A], need: { some: 3, of: A } },
    { level: "easy", id: "cigar2", says: "2 cigars", shows: [C, C], need: { some: 2, of: C } },
    { level: "easy", id: "diamond1", says: "A diamond", shows: [D], need: { some: 1, of: D } },
    { level: "easy", id: "pearls2", says: "2 pearls", shows: [P, P], need: { some: 2, of: P } },
    {
      ...{ level: "middle", id: "full", says: "Three and two" },
      ...{ shows: [A, A, A, G, G], need: { groups: [3, 2] } },
    },
    { level: "middle", id: "four", says: "4 the same", shows: [P, P, P, P], need: { same: 4 } },
    { level: "middle", id: "crown2", says: "2 crowns", shows: [K, K], need: { some: 2, of: K } },
    { level: "middle", id: "cigar3", says: "3 cigars", shows: [C, C, C], need: { some: 3, of: C } },
    {
      ...{ level: "middle", id: "each", says: "All different" },
      ...{ shows: [G, A, C, P, K], need: { each: true } },
    },
    {
      ...{ level: "hard", id: "mirror", says: "Mirror" },
      ...{ shows: [A, G, C, G, A], need: { mirror: true } },
    },
    { level: "hard", id: "crown3", says: "3 crowns", shows: [K, K, K], need: { some: 3, of: K } },
    {
      ...{ level: "hard", id: "glass4", says: "4 glasses" },
      ...{ shows: [G, G, G, G], need: { some: 4, of: G } },
    },
    { level: "hard", id: "diamond2", says: "2 diamonds", shows: [D, D], need: { some: 2, of: D } },
    {
      ...{ level: "hard", id: "toast", says: "A toast" },
      ...{ shows: [G, null, G, null, G], need: { at: [G, null, G, null, G] } },
    },
    {
      ...{ level: "gold", id: "couple", says: "King and queen" },
      ...{ shows: [K, null, null, null, K], need: { at: [K, null, null, null, K] } },
    },
    {
      ...{ level: "gold", id: "ace5", says: "5 aces" },
      ...{ shows: [A, A, A, A, A], need: { some: 5, of: A } },
    },
    { level: "gold", id: "five", says: "5 the same", shows: [C, C, C, C, C], need: { same: 5 } },
    // A crown between two diamonds.
    {
      ...{ level: "gold", id: "jewels", says: "Crown jewels" },
      ...{ shows: [null, D, K, D, null], need: { at: [null, D, K, D, null] } },
    },
    { level: "gold", id: "mask2", says: "2 masks", shows: [M, M], need: { some: 2, of: M } },
    {
      ...{ level: "gold", id: "crown4", says: "4 crowns" },
      ...{ shows: [K, K, K, K, D], need: { some: 4, of: K } },
    },
  ],
  pays: { easy: 5, middle: 10, hard: 20, gold: 50 },
  ...{ line: 25, full: 100 },
  jackpot: {
    ...{ says: "5 diamonds", shows: [D, D, D, D, D], need: { some: 5, of: D } },
    ...{ starts: 600, grows: 8 },
  },
};
