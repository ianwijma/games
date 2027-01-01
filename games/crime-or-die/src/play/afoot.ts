/** What an officer on foot and a soldier have in common: which way something is, and whether they can do anything now. No screen. */
import type { Walker } from "../traffic/walker";
import type { Spot } from "./premises";

export const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
/** The way from one spot to another, one metre long. */
export const towards = (from: Spot, to: Spot): [number, number] => {
  const far = between(from, to) || 1;
  return [(to.x - from.x) / far, (to.y - from.y) / far];
};

/** What they do when they are at work, and when they only walk their beat. */
const ABLE: ReadonlySet<Walker["state"]> = new Set([
  ...(["work", "fight"] as const),
  ...(["walk", "back", "stand", "wait", "cross"] as const),
]);
export const isAble = (w: Walker) => ABLE.has(w.state) && !w.dazed;
