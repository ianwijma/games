/**
 * The order of a step, line by line. Two lines that change places are another game, and a scene only sees that when both of them do
 * something in it. A feature that moves to `town.systems` keeps its name here, so then nothing changes in this file. Where the town walks
 * each list: `townstep.test.ts`.
 */
import { expect, test } from "vitest";
import { STEP } from "../drive/car";
import {
  AFTER,
  BEFORE,
  BEGINS,
  SAILORS,
  STAYS,
  STEERS,
  type Step,
  type System,
  TICKS,
} from "./systems";
import type { Town } from "./town";

/** A town that does nothing, and says what is called on it and where in it something is. */
function paper() {
  const calls: string[] = [];
  const ways = new WeakMap<object, string>();
  const at = (way: string): object => {
    const own = way.replace(/^systems\./, "");
    const one = new Proxy(() => {}, {
      get: (_, name) => at(way === "" ? String(name) : `${way}.${String(name)}`),
      apply(_, __, given: unknown[]) {
        const all = given.map((v) => (v === STEP ? "STEP" : String(v))).join(", ");
        calls.push(all === "" ? own : `${own}(${all})`);
      },
    });
    ways.set(one, own);
    return one;
  };
  return { town: at("") as Town, calls, nameOf: (o: object) => ways.get(o) };
}
/** What each line calls. One that forgets the `()` calls nothing. */
function called(list: readonly Step[]): string[] {
  return list.map((go) => {
    const { town, calls } = paper();
    go(town);
    return calls.join(" and ") || "nothing";
  });
}
const names = (list: readonly ((town: Town) => System)[]) => {
  const { town, nameOf } = paper();
  return list.map((who) => nameOf(who(town)));
};

test("a step goes in the order of the game", () => {
  expect(called(BEGINS)).toEqual(["spills.begin", "ships.begin"]);
  expect(called(TICKS)).toEqual(["police.tick", "passengers.tick", "crews.tick"]);
  expect(called(BEFORE)).toEqual([
    ...["trade", "supplies.step", "shells.step(true)", "goesAdrift", "spills.step", "fall"],
    ...["spread.step(STEP)", "blows.step", "paysOut", "drivers.step(STEP)", "casinos.step"],
    ...["callers.step", "holdups.step(STEP)", "burglaries.step(STEP)", "jobs.step", "races.step"],
  ]);
  expect(called(AFTER)).toEqual(["ships.step(STEP)", "spikes", "police.fly(STEP)"]);
});

test("the police steer first and the ships last, and only out of a ship people get by themselves", () => {
  expect(names(STEERS)).toEqual(["police", "drivers", "jobs", "races", "ships"]);
  expect(names(STAYS)).toEqual(["police", "drivers", "jobs", "races"]);
  expect(names(SAILORS)).toEqual(["police", "races"]);
});
