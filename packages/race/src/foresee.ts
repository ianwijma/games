/**
 * The exact chance of every crook to be first, from how it stands now. It follows all ways a race can go on, with the
 * same chances that `steps.ts` draws from. So a price made from it is fair at every moment, and nobody can know
 * more than what it says. Pure.
 */
import { type Course, copAt, GRAB, STEP } from "./course";
import { LONGEST, type Plan, partOf, type Runner, SCARED } from "./steps";

/** Two steps end at the line at the same moment only when the same part of them was left: these are all such parts. */
const PARTS_OF_A_STEP = [
  ...new Set(
    Array.from({ length: LONGEST }, (_, step) =>
      Array.from({ length: step + 1 }, (_, left) => (left + 1) / (step + 1)),
    ).flat(),
  ),
].sort((a, b) => a - b);
const SLOTS = PARTS_OF_A_STEP.length;
/** `SLOT[step][left]`: which of them it is. */
const SLOT = Array.from({ length: LONGEST + 1 }, (_, step) =>
  Array.from({ length: step + 1 }, (_, left) => PARTS_OF_A_STEP.indexOf(left / step)),
);
/** When somebody comes over the line, as one whole number: the tick, and which part of that step it took. */
export const slotOf = (tick: number, left: number, step: number): number =>
  tick * SLOTS + (SLOT[step]?.[left] ?? 0);
export const partOfSlot = (slot: number): number => PARTS_OF_A_STEP[slot % SLOTS] ?? 1;

/** Nobody takes longer than so many times the normal time: whoever is not there by then counts as never. */
const MOST = 2.2;
const GEARS = 4;
/** Less than this is nothing: it is far under what a price is rounded to. */
const NOTHING = 1e-9;

/** The chance that this one comes in at every slot, counted from `tick`. What is missing never comes in. */
function arrivals(plan: Plan, course: Course, runner: Runner, tick: number, ticks: number) {
  const out = new Float64Array(ticks * SLOTS);
  if (runner.caught || runner.cell >= plan.length) return out;
  const { length, traps, next, steps } = plan;
  const longest = Math.max(runner.down, ...traps.map((trap) => trap.most)) + 1;
  let now = new Float64Array(GEARS * length);
  let then = new Float64Array(GEARS * length);
  /** Who lies there: for every trap, and how long still. The last row is for where they lie now. */
  let lying = new Float64Array((traps.length + 1) * longest);
  let lyingThen = new Float64Array((traps.length + 1) * longest);
  const spots = [...traps.map((trap) => trap.cell), runner.cell];
  /** For every cell the first trap after it. */
  const ahead = new Int16Array(length);
  for (let cell = 0, k = 0; cell < length; cell++) {
    while (k < traps.length && (traps[k]?.cell as number) <= cell) k++;
    ahead[cell] = k;
  }
  if (runner.down > 0) lying[traps.length * longest + runner.down] = 1;
  else now[runner.gear * length + runner.cell] = 1;
  let [low, high] = [runner.cell, runner.cell];
  for (let t = 0; t < ticks; t++) {
    for (let gear = 0; gear < GEARS; gear++) {
      const [a, b] = [gear * length + low, gear * length + Math.min(length, high + LONGEST + 1)];
      then.fill(0, a, b);
    }
    lyingThen.fill(0);
    let any = 0;
    let top = low;
    for (let gear = 0; gear < GEARS; gear++) {
      const row = gear * length;
      for (let cell = low; cell <= high; cell++) {
        const chance = now[row + cell] as number;
        if (chance < NOTHING) continue;
        const part = partOf(cell, length);
        const [t0, t1, t2, t3] = next[gear]?.[part] ?? [0, 1, 0, 0];
        const own = steps[gear]?.[part] ?? [];
        const k = ahead[cell] as number;
        const trap = traps[k];
        for (let s = 0; s < own.length; s++) {
          const [far, often] = own[s] as readonly [number, number];
          let p = chance * often;
          if (p === 0) continue;
          const to = cell + far;
          if (trap && trap.cell <= to) {
            const { least, most } = trap;
            const each = (p * trap.chance) / (most - least + 1);
            for (let long = least; long <= most; long++) {
              lyingThen[k * longest + long] = (lyingThen[k * longest + long] as number) + each;
            }
            p *= 1 - trap.chance;
          }
          if (to >= length) {
            const slot = slotOf(t, length - cell, far);
            out[slot] = (out[slot] as number) + p;
            continue;
          }
          if (to > top) top = to;
          if (t0 > 0) then[to] = (then[to] as number) + p * t0;
          if (t1 > 0) then[length + to] = (then[length + to] as number) + p * t1;
          if (t2 > 0) then[2 * length + to] = (then[2 * length + to] as number) + p * t2;
          if (t3 > 0) then[3 * length + to] = (then[3 * length + to] as number) + p * t3;
        }
      }
    }
    for (let k = 0; k < spots.length; k++) {
      const spot = spots[k] as number;
      for (let long = 1; long < longest; long++) {
        const p = lying[k * longest + long] as number;
        if (p === 0) continue;
        if (long > 1) {
          lyingThen[k * longest + long - 1] = (lyingThen[k * longest + long - 1] as number) + p;
        } else {
          then[SCARED * length + spot] = (then[SCARED * length + spot] as number) + p;
          if (spot > top) top = spot;
        }
      }
    }
    // The cop has everybody who is not far enough now.
    const cop = copAt(course, tick + t + 1) + GRAB;
    const gone = Math.max(0, Math.ceil(cop));
    for (let gear = 0; gear < GEARS && gone > low; gear++) {
      then.fill(0, gear * length + low, gear * length + Math.min(gone, length));
    }
    for (let k = 0; k < spots.length; k++) {
      if ((spots[k] as number) < cop) lyingThen.fill(0, k * longest, (k + 1) * longest);
      else {
        for (let long = 0; long < longest; long++) any += lyingThen[k * longest + long] as number;
      }
    }
    // Whoever still lies there gets up later, so nothing before that place may be skipped.
    let left = any > 0 ? Math.min(low, runner.cell) : low;
    if (any === 0) {
      while (
        left <= top &&
        left < length &&
        (then[left] as number) +
          (then[length + left] as number) +
          (then[2 * length + left] as number) +
          (then[3 * length + left] as number) <
          NOTHING
      ) {
        left++;
      }
    }
    // What is left behind has to be empty when these lists change places.
    for (let gear = 0; gear < GEARS; gear++) {
      now.fill(0, gear * length + low, gear * length + Math.min(length, high + LONGEST + 1));
    }
    low = Math.max(gone, left);
    high = Math.min(length - 1, top);
    [now, then] = [then, now];
    [lying, lyingThen] = [lyingThen, lying];
    if (any === 0 && low > high) break;
  }
  return out;
}

/**
 * What was worked out last for a runner who stands there. A trick changes only one of them, so for the price of it the other five
 * are known already.
 */
const known = new WeakMap<Runner, { plan: Plan; tick: number; out: Float64Array }>();
function arrivalsOf(plan: Plan, course: Course, runner: Runner, tick: number, ticks: number) {
  const old = known.get(runner);
  if (old && old.plan === plan && old.tick === tick) return old.out;
  const out = arrivals(plan, course, runner, tick, ticks);
  known.set(runner, { plan, tick, out });
  return out;
}

/** Three moments in a slot are enough to know exactly what happens when some of them share it. */
const LOOKS = [
  [0.5 - Math.sqrt(0.15), 5 / 18],
  [0.5, 8 / 18],
  [0.5 + Math.sqrt(0.15), 5 / 18],
] as const;

/**
 * The chance of each of them to be first. Exactly at the same moment: then luck decides, and all of them have the same
 * chance. What is missing from 1 is the chance that the cop gets everybody.
 */
export function foresee(
  course: Course,
  plans: readonly Plan[],
  runners: readonly Runner[],
  tick: number,
): number[] {
  const there = runners.findIndex((runner, who) => runner.cell >= (plans[who]?.length ?? 0));
  if (there >= 0) return runners.map((_, who) => (who === there ? 1 : 0));
  const ticks = Math.max(12, Math.ceil((course.length / STEP) * MOST) - tick);
  const all = plans.map((plan, who) =>
    arrivalsOf(plan, course, runners[who] as Runner, tick, ticks),
  );
  const left = all.map(() => 1);
  const chance = all.map(() => 0);
  for (let slot = 0; slot < ticks * SLOTS; slot++) {
    let any = 0;
    for (const own of all) any += own[slot] as number;
    if (any === 0) continue;
    for (const [part, weight] of LOOKS) {
      for (let who = 0; who < all.length; who++) {
        let p = all[who]?.[slot] as number;
        if (p === 0) continue;
        for (let other = 0; other < all.length; other++) {
          if (other !== who) p *= (left[other] as number) - part * (all[other]?.[slot] as number);
        }
        chance[who] = (chance[who] as number) + p * weight;
      }
    }
    for (let who = 0; who < all.length; who++) {
      left[who] = (left[who] as number) - (all[who]?.[slot] as number);
    }
    // Somebody is home for sure: whatever comes after it is too late.
    if (left.some((l) => l < NOTHING)) break;
  }
  return chance;
}
