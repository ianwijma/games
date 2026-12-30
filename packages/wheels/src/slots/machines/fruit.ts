/**
 * Fruit, bells and stars: the machine of the game on the site, and of a back room in Crime or Die. What it looks like is
 * in `fruit-kind.ts`.
 */
import type { Machine } from "../card/machine";

export const [CHERRY, LEMON, PLUM, BELL, STAR, JOKER] = [0, 1, 2, 3, 4, 5] as const;
const [C, L, P, B, S, J] = [CHERRY, LEMON, PLUM, BELL, STAR, JOKER];

export const fruit: Machine = {
  signs: [
    { id: "cherry", name: "cherry" },
    { id: "lemon", name: "lemon" },
    { id: "plum", name: "plum" },
    { id: "bell", name: "bell" },
    { id: "star", name: "star" },
    { id: "joker", name: "joker" },
  ],
  joker: J,
  // The same signs on every drum, in another order: 5 cherries, 4 lemons, 3 plums, 2 bells, a star, a joker.
  strips: [
    [C, L, P, C, B, L, C, P, S, C, L, J, P, C, B, L],
    [L, C, B, P, C, L, S, C, P, L, C, B, C, J, L, P],
    [C, P, L, C, J, B, C, L, P, C, S, L, C, B, P, L],
    [P, C, L, B, C, S, L, C, P, J, C, L, B, C, P, L],
    [B, C, P, L, C, L, J, C, P, L, C, S, P, C, B, L],
  ],
  tasks: [
    {
      level: "easy",
      id: "pairs",
      says: "Two pairs",
      shows: [C, C, L, L],
      need: { groups: [2, 2] },
    },
    { level: "easy", id: "star1", says: "A star", shows: [S], need: { some: 1, of: S } },
    { level: "easy", id: "lemon3", says: "3 lemons", shows: [L, L, L], need: { some: 3, of: L } },
    { level: "easy", id: "bell2", says: "2 bells", shows: [B, B], need: { some: 2, of: B } },
    {
      ...{ level: "easy", id: "full", says: "Three and two" },
      ...{ shows: [L, L, L, P, P], need: { groups: [3, 2] } },
    },
    // Signs that have no task of their own with so many of them, or two tasks would look the same.
    { level: "easy", id: "four", says: "4 the same", shows: [S, S, S, S], need: { same: 4 } },
    {
      ...{ level: "middle", id: "cherry4", says: "4 cherries" },
      ...{ shows: [C, C, C, C], need: { some: 4, of: C } },
    },
    { level: "middle", id: "plum3", says: "3 plums", shows: [P, P, P], need: { some: 3, of: P } },
    {
      ...{ level: "middle", id: "middle", says: "Plum in the middle" },
      ...{ shows: [null, null, P, null, null], need: { at: [null, null, P, null, null] } },
    },
    {
      ...{ level: "middle", id: "mirror", says: "Mirror" },
      ...{ shows: [L, C, B, C, L], need: { mirror: true } },
    },
    { level: "middle", id: "star2", says: "2 stars", shows: [S, S], need: { some: 2, of: S } },
    {
      ...{ level: "middle", id: "lemon4", says: "4 lemons" },
      ...{ shows: [L, L, L, L], need: { some: 4, of: L } },
    },
    { level: "hard", id: "bell3", says: "3 bells", shows: [B, B, B], need: { some: 3, of: B } },
    {
      ...{ level: "hard", id: "each", says: "One of each" },
      ...{ shows: [C, L, P, B, S], need: { each: true } },
    },
    {
      ...{ level: "hard", id: "rare", says: "No cherry, no lemon" },
      ...{ shows: [P, B, P, S, B], need: { without: [C, L] } },
    },
    { level: "hard", id: "plum4", says: "4 plums", shows: [P, P, P, P], need: { some: 4, of: P } },
    { level: "hard", id: "five", says: "5 the same", shows: [B, B, B, B, B], need: { same: 5 } },
    {
      ...{ level: "hard", id: "cherry5", says: "5 cherries" },
      ...{ shows: [C, C, C, C, C], need: { some: 5, of: C } },
    },
    {
      ...{ level: "gold", id: "ends", says: "Bells at both ends" },
      ...{ shows: [B, null, null, null, B], need: { at: [B, null, null, null, B] } },
    },
    { level: "gold", id: "joker2", says: "2 jokers", shows: [J, J], need: { some: 2, of: J } },
    { level: "gold", id: "star3", says: "3 stars", shows: [S, S, S], need: { some: 3, of: S } },
    {
      ...{ level: "gold", id: "turns", says: "Zigzag" },
      ...{ shows: [C, L, C, L, C], need: { at: [C, L, C, L, C] } },
    },
    { level: "gold", id: "bell4", says: "4 bells", shows: [B, B, B, B], need: { some: 4, of: B } },
    {
      ...{ level: "gold", id: "plum5", says: "5 plums" },
      ...{ shows: [P, P, P, P, P], need: { some: 5, of: P } },
    },
  ],
  pays: { easy: 5, middle: 10, hard: 20, gold: 50 },
  ...{ line: 25, full: 100 },
  jackpot: {
    ...{ says: "5 stars", shows: [S, S, S, S, S], need: { some: 5, of: S } },
    ...{ starts: 250, grows: 5 },
  },
};
