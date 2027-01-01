/**
 * For tests: what somebody on the street does, step by step, as one short code that can be pinned. Every field that says where they are and
 * what they are up to is in it, so whatever changes there gives another code.
 */
import { createHash } from "node:crypto";
import type { Flow } from "./flow";
import type { Walker } from "./walker";

/** Rounded to a thousandth of a millimetre, so the last digit of a sine is no difference. What never ends stays apart from nothing. */
export const codeOf = (v: unknown): string =>
  createHash("sha256")
    .update(
      JSON.stringify(v, (_, o) => {
        if (typeof o !== "number") return o;
        return Number.isFinite(o) ? Math.round(o * 1e6) / 1e6 + 0 : `${o}`;
      }),
    )
    .digest("hex")
    .slice(0, 12);

/** Somebody at one moment. Not in it: whose block it is, and what follows from their looks. */
export const stateOf = (w: Walker) => [
  ...[w.id, w.state, w.x, w.y, w.z, w.low, w.dx, w.dy, w.vx, w.vy, w.vz, w.v, w.left, w.s, w.way],
  ...[w.steps, w.round, w.paid, w.dazed, w.rage, w.swings, w.rests, w.swungAt, w.hurt, w.since],
  ...[w.soft, w.phoning, w.duty, w.hangs, w.lane, w.spot, w.leader?.id ?? null, w.foe !== null],
  ...[w.crossing !== null, w.zebra !== null, w.errand !== null, w.home && { ...w.home }],
];

/** Lets the people do so many steps, and gives where everybody was after each. `each`: what happens right before one. */
export function filmOf(flow: Flow, steps: number, each: (step: number) => void = () => {}) {
  const film: unknown[] = [];
  for (let k = 0; k < steps; k++) {
    each(k);
    flow.now += 0.1;
    flow.people.step();
    film.push(flow.people.walkers.map(stateOf));
  }
  return film;
}
