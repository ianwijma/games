/** For the tests of a hit list, `host*.test.ts`: dice that throw what the test says, a job made by hand, and where somebody stands. */
import { Rng } from "../../map/num";
import type { Hit, HitKind } from "./types";

export function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
/** Dice with a number, and how often they were thrown. */
export function diceOf(seed: number) {
  const rng = new Rng(seed, 1);
  const dice = Object.assign(
    () => {
      dice.times++;
      return rng.next();
    },
    { times: 0 },
  );
  return dice;
}
/** Dice that throw these one after the other, and then the last one again and again. */
export const throws = (...list: number[]) => {
  let n = 0;
  return () => must(list[Math.min(n++, list.length - 1)]);
};
export const hitOf = (kind: HitKind, more: Partial<Hit> = {}): Hit => ({
  ...{ kind, text: 0, pays: 600, x: 0, y: 0, state: "open", until: 0 },
  ...more,
});
