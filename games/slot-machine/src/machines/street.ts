/**
 * Another machine, to show that a machine can be anything: things of Crime or Die on bigger drums. Only a preview of a
 * pull request has a page for it (`apps/web/app/slot-machine/street`), never a release.
 */
import type { Machine } from "@games/wheels/slots";

export const [DONUT, CUFFS, SIREN, CROWBAR, CAR, SAFE, MASK] = [0, 1, 2, 3, 4, 5, 6] as const;
const [D, H, S, B, C, V, M] = [DONUT, CUFFS, SIREN, CROWBAR, CAR, SAFE, MASK];

export const street: Machine = {
  signs: [
    { id: "donut", name: "donut" },
    { id: "cuffs", name: "handcuffs" },
    { id: "siren", name: "siren" },
    { id: "crowbar", name: "crowbar" },
    { id: "car", name: "getaway car" },
    { id: "safe", name: "safe" },
    { id: "mask", name: "mask" },
  ],
  // Behind a mask can be anybody.
  joker: M,
  // 5 donuts, 4 handcuffs, 3 sirens, 2 crowbars, 2 cars, a safe and a mask.
  strips: [
    [D, H, S, D, B, H, C, D, S, V, D, H, M, S, D, C, H, B],
    [H, D, C, S, D, H, B, D, M, H, S, D, C, V, D, H, S, B],
    [D, S, H, D, C, V, D, B, H, S, D, H, C, D, M, S, H, B],
    [S, D, H, M, D, C, H, D, S, B, D, H, V, C, D, S, H, B],
    [H, C, D, S, H, D, B, V, D, H, S, D, C, H, D, M, S, B],
  ],
  tasks: [
    {
      level: "easy",
      id: "pairs",
      says: "Two pairs",
      shows: [D, D, H, H],
      need: { groups: [2, 2] },
    },
    { level: "easy", id: "cuffs2", says: "2 handcuffs", shows: [H, H], need: { some: 2, of: H } },
    { level: "easy", id: "siren2", says: "2 sirens", shows: [S, S], need: { some: 2, of: S } },
    { level: "easy", id: "donut3", says: "3 donuts", shows: [D, D, D], need: { some: 3, of: D } },
    { level: "easy", id: "safe1", says: "A safe", shows: [V], need: { some: 1, of: V } },
    // No siren and no handcuffs.
    {
      ...{ level: "easy", id: "quiet", says: "No police" },
      ...{ shows: [D, B, C, B, D], need: { without: [S, H] } },
    },
    {
      level: "middle",
      id: "car2",
      says: "2 getaway cars",
      shows: [C, C],
      need: { some: 2, of: C },
    },
    {
      ...{ level: "middle", id: "full", says: "Three and two" },
      ...{ shows: [H, H, H, D, D], need: { groups: [3, 2] } },
    },
    { level: "middle", id: "four", says: "4 the same", shows: [C, C, C, C], need: { same: 4 } },
    {
      ...{ level: "middle", id: "donut4", says: "4 donuts" },
      ...{ shows: [D, D, D, D], need: { some: 4, of: D } },
    },
    { level: "middle", id: "siren3", says: "3 sirens", shows: [S, S, S], need: { some: 3, of: S } },
    {
      ...{ level: "middle", id: "each", says: "All different" },
      ...{ shows: [D, H, S, B, C], need: { each: true } },
    },
    { level: "middle", id: "safe2", says: "2 safes", shows: [V, V], need: { some: 2, of: V } },
    {
      ...{ level: "hard", id: "mirror", says: "Mirror" },
      ...{ shows: [H, D, S, D, H], need: { mirror: true } },
    },
    {
      ...{ level: "hard", id: "tools", says: "3 crowbars" },
      ...{ shows: [B, B, B], need: { some: 3, of: B } },
    },
    {
      level: "hard",
      id: "car3",
      says: "3 getaway cars",
      shows: [C, C, C],
      need: { some: 3, of: C },
    },
    {
      ...{ level: "hard", id: "cuffs4", says: "4 handcuffs" },
      ...{ shows: [H, H, H, H], need: { some: 4, of: H } },
    },
    // The police is behind you, and you are nearly away.
    {
      ...{ level: "gold", id: "chase", says: "Chase" },
      ...{ shows: [S, null, null, null, C], need: { at: [S, null, null, null, C] } },
    },
    { level: "gold", id: "five", says: "5 the same", shows: [B, B, B, B, B], need: { same: 5 } },
    // A crowbar, the safe, and the car.
    {
      ...{ level: "gold", id: "break", says: "Break-in" },
      ...{ shows: [null, B, V, C, null], need: { at: [null, B, V, C, null] } },
    },
    { level: "gold", id: "mask2", says: "2 masks", shows: [M, M], need: { some: 2, of: M } },
    {
      level: "gold",
      id: "car4",
      says: "4 getaway cars",
      shows: [C, C, C, C, V],
      need: { some: 4, of: C },
    },
  ],
  pays: { easy: 5, middle: 10, hard: 20, gold: 50 },
  ...{ line: 25, full: 100 },
  jackpot: {
    ...{ says: "5 safes", shows: [V, V, V, V, V], need: { some: 5, of: V } },
    ...{ starts: 400, grows: 3 },
  },
};
