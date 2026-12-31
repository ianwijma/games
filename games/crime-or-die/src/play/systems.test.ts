/**
 * The order of a step, line by line. Two lines that change places are another game, and a scene only sees that when both of them do
 * something in it. A feature that moves to `town.systems` keeps its name here, so then nothing changes in this file.
 */
import { expect, test } from "vitest";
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
    const one = new Proxy(() => {}, {
      get: (_, name) => at(way === "" ? String(name) : `${way}.${String(name)}`),
      apply: () => void calls.push(way.replace(/^systems\./, "")),
    });
    ways.set(one, way.replace(/^systems\./, ""));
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
    ...["trade", "supplies.step", "shells.step", "goesAdrift", "spills.step", "fall"],
    ...["spread.step", "blows.step", "paysOut", "drivers.step", "casinos.step", "callers.step"],
    ...["holdups.step", "burglaries.step", "jobs.step", "races.step"],
  ]);
  expect(called(AFTER)).toEqual(["ships.step", "spikes", "police.fly"]);
});

test("the police steer first and the ships last, and only out of a ship people get by themselves", () => {
  expect(names(STEERS)).toEqual(["police", "drivers", "jobs", "races", "ships"]);
  expect(names(STAYS)).toEqual(["police", "drivers", "jobs", "races"]);
  expect(names(SAILORS)).toEqual(["police", "races"]);
});
