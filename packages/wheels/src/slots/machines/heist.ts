/** Everything for a night in the vault: the machine of a casino in Crime or Die. What it looks like is in `heist-kind.ts`. */
import type { Machine } from "../card/machine";

export const [BAG, DYNAMITE, KEY, DRILL, GOLD, VAULT, MASK] = [0, 1, 2, 3, 4, 5, 6] as const;
const [B, T, K, D, G, V, M] = [BAG, DYNAMITE, KEY, DRILL, GOLD, VAULT, MASK];

export const heist: Machine = {
  signs: [
    { id: "bag", name: "money bag" },
    { id: "dynamite", name: "stick of dynamite" },
    { id: "key", name: "key" },
    { id: "drill", name: "drill" },
    { id: "gold", name: "gold bar" },
    { id: "vault", name: "vault" },
    { id: "mask", name: "mask" },
  ],
  joker: M,
  // 4 bags, 3 times dynamite, 3 keys, 2 drills, 2 times gold, a vault and a mask.
  strips: [
    [B, T, K, B, D, G, T, B, V, K, D, B, M, T, G, K],
    [T, B, G, K, B, T, D, K, B, M, G, T, B, D, V, K],
    [K, B, T, D, B, K, G, B, T, V, D, K, B, G, T, M],
    [G, B, K, T, B, D, V, B, K, T, G, B, M, D, K, T],
    [B, K, D, B, T, G, K, B, T, M, K, B, G, D, T, V],
  ],
  tasks: [
    {
      ...{ level: "easy", id: "pairs", says: "Two pairs" },
      ...{ shows: [B, B, K, K], need: { groups: [2, 2] } },
    },
    { level: "easy", id: "bag3", says: "3 money bags", shows: [B, B, B], need: { some: 3, of: B } },
    { level: "easy", id: "gold2", says: "2 gold bars", shows: [G, G], need: { some: 2, of: G } },
    { level: "easy", id: "key2", says: "2 keys", shows: [K, K], need: { some: 2, of: K } },
    { level: "easy", id: "boom2", says: "2 dynamite", shows: [T, T], need: { some: 2, of: T } },
    { level: "easy", id: "vault1", says: "A vault", shows: [V], need: { some: 1, of: V } },
    // No dynamite and no drill.
    {
      ...{ level: "easy", id: "quiet", says: "Not a sound" },
      ...{ shows: [B, K, G, K, B], need: { without: [T, D] } },
    },
    {
      ...{ level: "middle", id: "full", says: "Three and two" },
      ...{ shows: [K, K, K, B, B], need: { groups: [3, 2] } },
    },
    { level: "middle", id: "four", says: "4 the same", shows: [D, D, D, D], need: { same: 4 } },
    { level: "middle", id: "key3", says: "3 keys", shows: [K, K, K], need: { some: 3, of: K } },
    {
      level: "middle",
      id: "boom3",
      says: "3 dynamite",
      shows: [T, T, T],
      need: { some: 3, of: T },
    },
    { level: "middle", id: "vault2", says: "2 vaults", shows: [V, V], need: { some: 2, of: V } },
    {
      ...{ level: "middle", id: "bag4", says: "4 money bags" },
      ...{ shows: [B, B, B, B], need: { some: 4, of: B } },
    },
    {
      ...{ level: "middle", id: "each", says: "All different" },
      ...{ shows: [B, T, K, D, G], need: { each: true } },
    },
    {
      ...{ level: "hard", id: "mirror", says: "Mirror" },
      ...{ shows: [K, B, T, B, K], need: { mirror: true } },
    },
    { level: "hard", id: "drill3", says: "3 drills", shows: [D, D, D], need: { some: 3, of: D } },
    { level: "hard", id: "gold3", says: "3 gold bars", shows: [G, G, G], need: { some: 3, of: G } },
    {
      ...{ level: "hard", id: "boom4", says: "4 dynamite" },
      ...{ shows: [T, T, T, T], need: { some: 4, of: T } },
    },
    // A key, the vault, and the gold.
    {
      ...{ level: "gold", id: "plan", says: "The plan" },
      ...{ shows: [K, null, V, null, G], need: { at: [K, null, V, null, G] } },
    },
    { level: "gold", id: "five", says: "5 the same", shows: [G, G, G, G, G], need: { same: 5 } },
    // It goes wrong: dynamite on both sides.
    {
      ...{ level: "gold", id: "blast", says: "Blast" },
      ...{ shows: [T, T, null, T, T], need: { at: [T, T, null, T, T] } },
    },
    { level: "gold", id: "mask2", says: "2 masks", shows: [M, M], need: { some: 2, of: M } },
    {
      ...{ level: "gold", id: "gold4", says: "4 gold bars" },
      ...{ shows: [G, G, G, G, V], need: { some: 4, of: G } },
    },
  ],
  pays: { easy: 5, middle: 10, hard: 20, gold: 50 },
  ...{ line: 25, full: 100 },
  jackpot: {
    ...{ says: "5 vaults", shows: [V, V, V, V, V], need: { some: 5, of: V } },
    ...{ starts: 250, grows: 5 },
  },
};
