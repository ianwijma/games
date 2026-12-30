/**
 * The race in which everybody has a key. A crook runs as long as its spring is wound. A tight spring is a fast one, but too
 * tight and it lets go. While somebody turns the key, their crook stands still. Pure.
 */
import { type Course, copAt, everybody, GRAB } from "./course";
import { luck } from "./luck";
import { type Happening, type Race, standing, startRace } from "./race";
import type { Runner } from "./steps";

export interface Spring {
  turns: number;
  /** One turn more than this, and it lets go. Nobody is told the number: you hear it creak. */
  limit: number;
  /** Whether people wind it. If not, the machine does: again when so little is left, and until so much is in it. */
  people: boolean;
  again: number;
  until: number;
  winding: boolean;
  /** It stood still in the last tick. */
  stood: boolean;
}
export interface KeyRace extends Race {
  springs: Spring[];
}

/** Numbers that make it another game. `numbers/keys.ts` of the makers measured what they do. */
export const KEYS = {
  /** Turns that one tick of running costs. */
  costs: 0.46,
  /** How many turns the machine makes in a tick. */
  fast: 2,
  /** The least and the most that a spring can take. */
  limit: [13, 21],
  /** So many turns before the end it begins to creak. */
  creaks: 4,
  /** Ticks that a crook lies there when it broke. Before the start too: then it leaves late. */
  broken: 7,
  /** After standing still the first tick goes at this part of its speed. */
  slow: 0.2,
  /** They all have to stand still now and then, so the cop leaves so many ticks later. */
  later: 7,
  /** Somebody who runs on a key falls a bit less often. */
  falls: 0.7,
} as const;
/** No hand turns faster than this, in one tick. */
export const MOST_TURNS = 7;

const limitOf = (roll: () => number) =>
  KEYS.limit[0] + Math.floor(roll() * (KEYS.limit[1] - KEYS.limit[0] + 1));
/** How far it goes in a tick, in cells. */
export const speedOf = (turns: number): number =>
  turns <= 0 ? 0 : 5.5 * (0.52 + 0.48 * Math.min(1, turns / 16));
/** How close it is to letting go: 0 is not at all, and 1 is the last turn. */
export const strain = ({ turns, limit }: Pick<Spring, "turns" | "limit">): number =>
  Math.max(0, Math.min(1, (turns - (limit - KEYS.creaks)) / KEYS.creaks));

/** One turn more. True: it let go. */
export function turnKey(spring: Spring, roll: () => number): boolean {
  spring.turns = Math.floor(spring.turns) + 1;
  if (spring.turns <= spring.limit) return false;
  spring.turns = 0;
  spring.limit = limitOf(roll);
  return true;
}

/** The springs of a race, before anybody touched them. The same number gives the same springs. */
export function springsOf(seed: number): Spring[] {
  const roll = luck(seed);
  return everybody.map(() => {
    const limit = limitOf(roll);
    return {
      ...{ turns: Math.round(limit * (0.62 + roll() * 0.34)), limit, people: false },
      ...{ again: 2 + roll() * 4, until: limit * (0.6 + roll() * 0.36) },
      ...{ winding: false, stood: false },
    };
  });
}

/** `wound`: how many turns people gave each of them before the start. Null: nobody has this one, and the machine winds it. */
export function startKeys(
  course: Course,
  seed: number,
  wound: readonly (number | null)[],
): KeyRace {
  const race: KeyRace = { ...startRace(course), springs: springsOf(seed) };
  const roll = luck(seed ^ 0x5bd1e995);
  race.ticks[0] = standing(race).map((runner, who): Runner => {
    const [turns, spring] = [wound[who] ?? null, race.springs[who] as Spring];
    if (turns === null) return runner;
    Object.assign(spring, { people: true, turns: 0 });
    for (let k = 0; k < turns; k++) {
      if (turnKey(spring, roll)) return { ...runner, down: KEYS.broken };
    }
    return runner;
  });
  return race;
}

/** One tick further. `turns`: how many turns people give each of them in this tick. */
export function tickKeys(race: KeyRace, roll: () => number, turns: readonly number[]): void {
  const before = standing(race);
  const tick = race.ticks.length - 1;
  const cop = copAt(race.course, tick + 1 - KEYS.later) + GRAB;
  const homes: { who: number; at: number }[] = [];
  const say = (what: Happening["what"], who: number, at = tick + 1, on?: Happening["on"]) =>
    race.happened.push({ at, what, who, ...(on && { on }) });
  const after = before.map((runner, who): Runner => {
    // Always as many draws for each, whatever they do: then what one does never changes the luck of another.
    const [a, b, c] = [roll(), roll(), roll()];
    const again = luck(Math.floor(c * 2 ** 31));
    const spring = race.springs[who] as Spring;
    const { length, traps } = race.plans[who] as Race["plans"][number];
    if (runner.caught || runner.cell >= length) return runner;
    if (runner.down > 0) {
      const down = runner.down - 1;
      if (down === 0) say("up", who);
      return { ...runner, down };
    }
    if (!spring.people && spring.turns < spring.again) spring.winding = true;
    const winds = spring.people ? (turns[who] ?? 0) : spring.winding ? KEYS.fast : 0;
    for (let k = 0; k < winds; k++) {
      if (!turnKey(spring, again)) continue;
      spring.winding = false;
      say("breaks", who);
      return { ...runner, down: KEYS.broken };
    }
    if (winds > 0) {
      if (spring.turns >= spring.until) spring.winding = false;
      spring.stood = true;
      return { ...runner, gear: 0 };
    }
    // Getting going again takes a moment, so many small stops are no better than a few big ones.
    const speed = speedOf(spring.turns) * (spring.stood ? KEYS.slow : 1);
    spring.stood = false;
    spring.turns = Math.max(0, spring.turns - KEYS.costs);
    const far = Math.floor(speed + a);
    const to = runner.cell + far;
    const trap = traps.find((t) => t.cell > runner.cell && t.cell <= to);
    if (trap && b < trap.chance * KEYS.falls) {
      say("falls", who, tick + 1, trap.what);
      return { ...runner, cell: trap.cell, down: trap.least };
    }
    if (trap) say("over", who, tick + 1, trap.what);
    if (to >= length) {
      homes.push({ who, at: tick + (length - runner.cell) / Math.max(1, far) });
      return { ...runner, cell: to, gear: 2 };
    }
    if (to < cop) {
      say("caught", who);
      return { ...runner, cell: to, caught: true };
    }
    return { ...runner, cell: to, gear: speed > 4.7 ? 2 : speed < 3.1 ? 0 : 1 };
  });
  race.ticks.push(after);
  for (const { who, at } of homes) say("home", who, at);
  if (race.first) return;
  const best = Math.min(...homes.map((home) => home.at));
  const together = homes.filter((home) => home.at === best);
  const lucky = together[Math.floor(roll() * together.length)];
  if (lucky) race.first = lucky;
  else if (after.every((runner) => runner.caught)) race.first = { who: -1, at: tick + 1 };
}
