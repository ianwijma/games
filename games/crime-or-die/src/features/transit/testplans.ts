/** For the tests of what the phone says on a trip, `rules-plan*.test.ts`: somebody on their way over the lines of `testtransit.ts`. */
import type { Ride } from "../../map/journey";
import type { Island, TransitStop } from "../../map/types";
import type { Goal } from "../../play/goal";
import { type Planning, paperFerry, planner, spotAt } from "./testtransit";

export const goalAt = (along: number, left: number, name = "Home"): Goal => {
  const [x, y] = spotAt(along, left);
  return { name, x, y };
};
export const rideOf = ({ plan }: Planning): Ride => {
  const ride = plan.journey?.legs.find((l) => l.kind === "ride");
  if (ride?.kind !== "ride") throw new Error("There is no ride in the plan");
  return ride;
};
export const doing = ({ plan }: Planning) => plan.step.do;

/** Places to go from and to, with the line that is the best way between them at some moment. */
export const TRIPS = {
  M1: [150, 20, 1290, 30],
  E1: [150, 420, 1110, 430],
  T1: [205, 805, 1190, 830],
  "Bus B1": [230, 1215, 1280, 1230],
  Train: [150, 1620, 5200, 1620],
  Ferry: [1560, 300, 3990, 300],
} as const;
type Spot2 = readonly [along: number, left: number];
/** Does what it says until it says that. */
export const until = (who: Planning, what: string, most = 900) => {
  for (let k = 0; k < most; k++) {
    if (doing(who) === what) return who;
    who.obeys();
  }
  throw new Error(`It never says ${what}, but ${doing(who)}`);
};
/** Lets the time pass in small steps, until it is so. */
export const waits = (who: Planning, is: () => boolean, most = 900) => {
  for (let k = 0; k < most * 4; k++) {
    if (is()) return;
    who.pass(0.25);
  }
  throw new Error("That never comes");
};

/** Lines on paper for one test file: call it once, at the top. */
export function onTheWay() {
  const paper = paperFerry();
  const { city, rides, line: ferry, other } = paper;
  const transitOf = (island: number) => (city.islands[island] as Island).transit;
  const stopAt = (island: number, stop: number) => transitOf(island).stops[stop] as TransitStop;
  /** Somebody on their way with that line, one second after they asked. `from` and `to`: not the whole way of `TRIPS`. */
  function goes(
    title: keyof typeof TRIPS,
    more: { back?: boolean; from?: Spot2; to?: Spot2 } = {},
  ): Planning {
    const [a, b, c, d] = TRIPS[title];
    const ends: readonly [Spot2, Spot2] = [more.from ?? [a, b], more.to ?? [c, d]];
    const [from, to] = more.back ? [ends[1], ends[0]] : ends;
    for (let now = 200.013; now < 1500; now += 5) {
      const who = planner(paper, now);
      who.puts(...spotAt(from[0], from[1]));
      who.plan.go(goalAt(to[0], to[1]));
      who.pass(1);
      const all = who.plan.journey?.legs.filter((l) => l.kind === "ride") ?? [];
      if (all.length === 1 && all[0]?.title === title) return who;
    }
    throw new Error(`Nobody takes ${title}`);
  }
  return { paper, rides, ferry, other, transitOf, stopAt, goes };
}
