/**
 * The six tin crooks: who they are, and how each of them runs. What they do is in the chances, so somebody who knows
 * them knows something real. Pure.
 */

/** What lies on the track. Every crook is good at one of them and bad at another. */
export type Thing = "rope" | "puddle" | "marbles";
export const THINGS: readonly Thing[] = ["rope", "puddle", "marbles"];

export interface Crook {
  name: string;
  /** What they are known for, in a few words. */
  habit: string;
  /** How fast they are at every part of the way, beside the others: at the start, halfway and at the end. */
  pace: readonly [start: number, middle: number, end: number];
  /** How often they fall over each thing, from 0 to 1. */
  falls: Record<Thing, number>;
  /** How long they lie there, in ticks: at least, and at most. */
  lies: readonly [least: number, most: number];
  /** The chance in every tick that their spring gets a fast or a slow moment. */
  moods: { fast: number; slow: number };
}

export const CROOKS: readonly Crook[] = [
  {
    name: "Lefty",
    habit: "Off like a shot, tired at the end",
    pace: [1.12, 1, 0.91],
    falls: { rope: 0.1, puddle: 0.16, marbles: 0.26 },
    lies: [4, 7],
    moods: { fast: 0.03, slow: 0.05 },
  },
  {
    name: "Auntie",
    habit: "As steady as a clock",
    pace: [1, 1, 1],
    falls: { rope: 0.13, puddle: 0.08, marbles: 0.13 },
    lies: [5, 8],
    moods: { fast: 0.012, slow: 0.012 },
  },
  {
    name: "The Twin",
    habit: "Falls a lot, and is up in no time",
    pace: [1.02, 1.02, 1.02],
    falls: { rope: 0.32, puddle: 0.24, marbles: 0.3 },
    lies: [2, 4],
    moods: { fast: 0.04, slow: 0.04 },
  },
  {
    name: "Quiet Carl",
    habit: "Saves it for the end",
    pace: [0.9, 0.98, 1.14],
    falls: { rope: 0.24, puddle: 0.12, marbles: 0.1 },
    lies: [5, 8],
    moods: { fast: 0.03, slow: 0.03 },
  },
  {
    name: "Grandpa",
    habit: "Slow, until he takes his pill",
    pace: [0.93, 0.93, 0.93],
    falls: { rope: 0.05, puddle: 0.12, marbles: 0.16 },
    lies: [7, 10],
    moods: { fast: 0.05, slow: 0.02 },
  },
  {
    name: "Two Socks",
    habit: "Quick feet, slips on anything wet",
    pace: [1.05, 1.05, 1.03],
    falls: { rope: 0.07, puddle: 0.42, marbles: 0.18 },
    lies: [4, 7],
    moods: { fast: 0.05, slow: 0.05 },
  },
];
export const MANY = CROOKS.length;
