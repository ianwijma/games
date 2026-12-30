/**
 * A race as a few numbers: the track, the luck of every tick, and what people did. Every page makes the same race of it, so
 * only this has to be sent. As long as the luck of a tick is not there, nobody can know what happens in it. Pure.
 */
import { type Course, everybody } from "./course";
import { type KeyRace, startKeys, tickKeys } from "./keys";
import { luck } from "./luck";
import { type Race, startRace, throwBanana, tickOn, windUp } from "./race";

/** What somebody can do to a crook. `turn` only in a race with keys, and the other two only in one without. */
export const DEEDS = ["banana", "wind", "turn"] as const;
/**
 * `at`: before the step from this tick to the next one. `much`: how many turns of the key, or for a banana and an extra
 * turn who did it.
 */
export type Deed = readonly [at: number, lane: number, does: 0 | 1 | 2, much: number];

export interface Script {
  course: Course;
  /** One whole number for every tick that is drawn. */
  luck: readonly number[];
  deeds: readonly Deed[];
  /** A race with keys: which springs, and how far people wound them before the start. */
  keys?: { seed: number; wound: readonly (number | null)[] };
}
export type Played = Race & Partial<Pick<KeyRace, "springs">>;

/** The race as far as it is drawn, or until `ticks`: then what people did at that tick is not in it yet. */
export function replay(script: Script, ticks = script.luck.length): Played {
  const { course, luck: draws, deeds, keys } = script;
  const race: Played = keys ? startKeys(course, keys.seed, keys.wound) : startRace(course);
  for (let k = 0; k < Math.min(ticks, draws.length); k++) {
    const now = deeds.filter(([at]) => at === k);
    const roll = luck(draws[k] as number);
    if (keys) {
      const turns = everybody.map((who) =>
        now.reduce((sum, [, lane, does, much]) => sum + (lane === who && does === 2 ? much : 0), 0),
      );
      tickKeys(race as KeyRace, roll, turns);
    } else {
      for (const deed of now) doTrick(race, deed);
      tickOn(race, roll);
    }
  }
  return race;
}
/** Does it now. False: it makes no sense any more, such as a banana for somebody who is home. */
export const doTrick = (race: Race, [, lane, does]: Deed): boolean =>
  does === 0 ? throwBanana(race, lane) : does === 1 ? windUp(race, lane) : false;
/**
 * The race as it stands at this tick, for who may only know what is on the screen. The ticks after it are there already, because
 * the picture needs them.
 */
export const asSeen = (race: Race, tick: number): Race => ({
  ...race,
  ticks: race.ticks.slice(0, tick + 1),
  first: race.first && race.first.at <= tick ? race.first : null,
});
/** The same race with this trick in it, to see what it would change. The race itself stays as it is. Null: it makes no sense. */
export function tried(race: Race, trick: Deed): Race | null {
  const last = race.ticks.length - 1;
  const copy: Race = {
    ...race,
    plans: [...race.plans],
    ticks: race.ticks.map((tick, k) => (k === last ? [...tick] : tick)),
    happened: [],
    thrown: race.thrown.map((own) => [...own]),
  };
  return doTrick(copy, trick) ? copy : null;
}
