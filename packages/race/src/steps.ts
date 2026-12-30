/**
 * One step of a tin crook. Everything that can happen has a known chance, and nothing knows who will win: the race
 * is really run. `race.ts` draws the steps, and `foresee.ts` works with the same chances. Pure.
 */
import { type Course, STEP, type Trap } from "./course";
import { CROOKS, type Crook } from "./crooks";

/** How their spring goes now. `wound`: somebody gave the key an extra turn. */
export const GEARS = ["slow", "even", "fast", "wound"] as const;
export type Gear = 0 | 1 | 2 | 3;
/** The numbers that can be changed to make another kind of race. `numbers/tune.ts` measures what they do. */
export const FEEL = {
  /** How much faster than normal, for every gear. */
  gear: [0.72, 1, 1.32, 1.5],
  /** The chance that such a moment is over, in every tick. */
  over: [0.13, 0, 0.15, 0.12],
  /** From this part of the way on they see the car, and their springs get so many times as wild. */
  wild: { from: 0.68, times: 3 },
  /** A banana is bad for everybody. */
  banana: 0.62,
  /** Nothing makes somebody fall more often than this. */
  worst: 0.75,
  /** How long they lie there after something small and after something big, beside how long they mostly do. */
  lies: { small: 0.6, big: 1.15 },
};
/** Whoever gets up sees the cop behind them, and runs. */
export const SCARED: Gear = 2;
/** No step is longer than this, in cells. */
export const LONGEST = 9;

export interface Runner {
  cell: number;
  gear: Gear;
  /** For so many ticks they still lie there. 0: they run. */
  down: number;
  /** The cop has them. */
  caught: boolean;
}
export const atStart = (): Runner => ({ cell: 0, gear: 1, down: 0, caught: false });

export interface Danger {
  cell: number;
  what: Trap["what"];
  /** How often this one falls over it. */
  chance: number;
  /** How long they lie there then, in ticks. Every number from the least to the most comes as often. */
  least: number;
  most: number;
}
/** Everything about one crook on this track that the chances need, worked out once. */
export interface Plan {
  length: number;
  traps: readonly Danger[];
  /** `next[gear][part]`: the chances of the next gear. */
  next: readonly (readonly (readonly [number, number, number, number])[])[];
  /** `steps[gear][part]`: how far a step goes, as pairs of cells and a chance. */
  steps: readonly (readonly (readonly (readonly [cells: number, chance: number])[])[])[];
}
/** The way is cut in so many parts, and in each of them a crook has one pace. */
const PARTS = 12;
const parts = Array.from({ length: PARTS }, (_, k) => (k + 0.5) / PARTS);

const paceOf = ({ pace: [start, middle, end] }: Crook, part: number) =>
  part < 0.5 ? start + (middle - start) * part * 2 : middle + (end - middle) * (part * 2 - 1);

/** A step of `mean` cells: mostly that, and sometimes one more or less. */
function stepsOf(mean: number): (readonly [number, number])[] {
  const whole = Math.floor(mean);
  const rest = mean - whole;
  const wobble = [0.25, 0.5, 0.25];
  return [-1, 0, 1, 2].map((by) => {
    const chance = (wobble[by + 1] ?? 0) * (1 - rest) + (wobble[by] ?? 0) * rest;
    return [Math.max(0, Math.min(LONGEST, whole + by)), chance] as const;
  });
}

/** `extra`: what somebody threw on the lane of this one only. */
export function planOf(course: Course, who: number, extra: readonly Trap[] = []): Plan {
  const crook = CROOKS[who] as Crook;
  const { length, form } = course;
  const { lies, over, wild, worst } = FEEL;
  const traps = [...course.traps, ...extra]
    .sort((a, b) => a.cell - b.cell)
    .map(({ cell, what, size = 0.5 }): Danger => {
      const [least, most] = crook.lies.map((ticks) =>
        Math.max(2, Math.round(ticks * (lies.small + (lies.big - lies.small) * size))),
      ) as [number, number];
      const often = what === "banana" ? FEEL.banana : crook.falls[what] * (0.4 + 1.5 * size);
      return { cell, what, chance: Math.min(worst, often), least, most };
    });
  const next = [0, 1, 2, 3].map((gear) =>
    parts.map((part) => {
      const much = part > wild.from ? wild.times : 1;
      const [slow, fast] = [crook.moods.slow * much, crook.moods.fast * much];
      const end = over[gear] ?? 0;
      const row: [number, number, number, number] =
        gear === 1 ? [slow, 1 - slow - fast, fast, 0] : [0, end, 0, 0];
      if (gear !== 1) row[gear] = 1 - end;
      return row;
    }),
  );
  const steps = FEEL.gear.map((much) =>
    parts.map((part) => stepsOf(STEP * paceOf(crook, part) * (form[who] ?? 1) * much)),
  );
  return { length, traps, next, steps };
}
export const partOf = (cell: number, length: number): number =>
  Math.max(0, Math.min(PARTS - 1, Math.floor((cell / length) * PARTS)));

/** The first thing they come over on the way from one cell to another, if there is one. */
export const trapOn = (plan: Plan, from: number, to: number) =>
  plan.traps.find((trap) => trap.cell > from && trap.cell <= to);

/** What comes of one tick. `fell`: over this. `over`: they came past it well. */
export type Stepped = Runner & { fell?: Trap["what"]; over?: Trap["what"] };

/** Makes one step. `roll` is asked for luck, always three times, so another run asks the same. */
export function stepOf(plan: Plan, runner: Runner, roll: () => number): Stepped {
  const [a, b, c] = [roll(), roll(), roll()];
  if (runner.caught || runner.cell >= plan.length) return runner;
  if (runner.down > 0) return { ...runner, down: runner.down - 1, gear: SCARED };
  const pick = (chances: readonly number[], luck: number) => {
    let left = luck;
    for (const [k, chance] of chances.entries()) {
      left -= chance;
      if (left < 0) return k;
    }
    // Rounding left a crumb: then it is the last one that can happen at all.
    return chances.reduce((last, chance, k) => (chance > 0 ? k : last), 0);
  };
  const part = partOf(runner.cell, plan.length);
  const steps = plan.steps[runner.gear]?.[part] ?? [];
  const far =
    steps[
      pick(
        steps.map(([, chance]) => chance),
        a,
      )
    ]?.[0] ?? 0;
  const gear = pick(plan.next[runner.gear]?.[part] ?? [], b) as Gear;
  const to = runner.cell + far;
  const trap = trapOn(plan, runner.cell, to);
  if (trap && c < trap.chance) {
    const { least, most, chance, cell, what } = trap;
    const down = least + Math.floor((c / chance) * (most - least + 1));
    return { cell, gear: SCARED, down, caught: false, fell: what };
  }
  return { cell: to, gear, down: 0, caught: false, ...(trap && { over: trap.what }) };
}
