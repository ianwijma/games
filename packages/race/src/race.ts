/**
 * A race, one tick after the other. Whoever runs it may ask for the next tick only when it is time for it: then nobody
 * can know the end, because it is not there yet. Pure.
 */
import { type Course, copAt, everybody, GRAB, type Trap } from "./course";
import { foresee, partOfSlot, slotOf } from "./foresee";
import { atStart, type Gear, type Plan, planOf, type Runner, stepOf } from "./steps";

/** Something that happened, at a moment of the race: in ticks, so 3.5 is halfway the fourth one. */
export interface Happening {
  at: number;
  /** `over`: they came past a thing well. `breaks`: their spring let go, in a race with keys. */
  what: "falls" | "over" | "up" | "caught" | "home" | "fast" | "wound" | "banana" | "breaks";
  who: number;
  on?: Trap["what"];
}

export interface Race {
  course: Course;
  plans: Plan[];
  /** How it stood after every tick. The first one is the start. */
  ticks: Runner[][];
  happened: Happening[];
  /** Who is first at the car, and at which moment in ticks. Null as long as they run. -1: the cop got them all. */
  first: { who: number; at: number } | null;
  /** What was thrown on every lane, besides what lies on the course. */
  thrown: Trap[][];
}

export const startRace = (course: Course): Race => ({
  course,
  plans: everybody.map((who) => planOf(course, who)),
  ticks: [everybody.map(atStart)],
  happened: [],
  first: null,
  thrown: everybody.map(() => []),
});
export const standing = (race: Race): Runner[] => race.ticks[race.ticks.length - 1] as Runner[];

/** One tick further. It goes on after somebody is home, so the others can run on. */
export function tickOn(race: Race, roll: () => number): void {
  const before = standing(race);
  const tick = race.ticks.length - 1;
  const cop = copAt(race.course, tick + 1) + GRAB;
  const homes: { who: number; slot: number }[] = [];
  const after = before.map((runner, who) => {
    const plan = race.plans[who] as Plan;
    const { fell, over, ...next } = stepOf(plan, runner, roll);
    if (runner.caught || runner.cell >= plan.length) return runner;
    const far = next.cell - runner.cell;
    if (fell) race.happened.push({ at: tick + 1, what: "falls", who, on: fell });
    if (over) race.happened.push({ at: tick + 1, what: "over", who, on: over });
    if (runner.down > 0 && next.down === 0) race.happened.push({ at: tick + 1, what: "up", who });
    if (next.gear === 2 && runner.gear !== 2)
      race.happened.push({ at: tick + 1, what: "fast", who });
    if (next.cell >= plan.length) {
      homes.push({ who, slot: slotOf(tick, plan.length - runner.cell, far) });
      return next;
    }
    if (next.cell < cop) {
      race.happened.push({ at: tick + 1, what: "caught", who });
      return { ...next, caught: true };
    }
    return next;
  });
  race.ticks.push(after);
  for (const { who, slot } of homes) {
    race.happened.push({ at: tick + partOfSlot(slot), what: "home", who });
  }
  if (race.first) return;
  if (homes.length > 0) {
    const best = Math.min(...homes.map((home) => home.slot));
    const together = homes.filter((home) => home.slot === best);
    // As close as can be: then luck decides.
    const { who } = together[Math.floor(roll() * together.length)] as { who: number };
    race.first = { who, at: tick + partOfSlot(best) };
  } else if (after.every((runner) => runner.caught)) race.first = { who: -1, at: tick + 1 };
}

/** The chance of each of them to be first, from how it stands now. */
export const chancesNow = (race: Race): number[] =>
  race.first
    ? everybody.map((who) => (who === race.first?.who ? 1 : 0))
    : foresee(race.course, race.plans, standing(race), race.ticks.length - 1);

/** So far in front of somebody a banana lands, in cells. */
const THROW = 9;
/** Somebody throws a banana in front of this one. False: it makes no sense any more. */
export function throwBanana(race: Race, who: number): boolean {
  const runner = standing(race)[who] as Runner;
  const cell = runner.cell + THROW;
  if (race.first || runner.caught || cell >= race.course.length) return false;
  const own = race.thrown[who] as Trap[];
  if (own.some((trap) => trap.cell > runner.cell)) return false;
  own.push({ cell, what: "banana" });
  race.plans[who] = planOf(race.course, who, own);
  race.happened.push({ at: race.ticks.length - 1, what: "banana", who });
  return true;
}
/** Somebody gives the key in the back of this one an extra turn. Whoever lies there is up at once. */
export function windUp(race: Race, who: number): boolean {
  const all = standing(race);
  const runner = all[who] as Runner;
  if (race.first || runner.caught || runner.gear === 3) return false;
  all[who] = { ...runner, down: 0, gear: 3 as Gear };
  race.happened.push({ at: race.ticks.length - 1, what: "wound", who });
  return true;
}
