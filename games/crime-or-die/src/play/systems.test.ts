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
  SYSTEM_CLASSES,
  type System,
  TICKS,
} from "./systems";
import type { Town } from "./town";

/** A town that does nothing, and says what is called on it and where in it something is. */
function paper() {
  const [calls, reads]: [string[], string[]] = [[], []];
  const ways = new WeakMap<object, string>();
  const at = (way: string): object => {
    const own = way.replace(/^systems\./, "");
    const one = new Proxy(() => {}, {
      get(_, name) {
        if (way !== "") return at(`${way}.${String(name)}`);
        reads.push(String(name));
        return at(String(name));
      },
      apply(_, __, given: unknown[]) {
        const all = given.map((v) => (v === STEP ? "STEP" : String(v))).join(", ");
        calls.push(all === "" ? own : `${own}(${all})`);
      },
    });
    ways.set(one, own);
    return one;
  };
  return { town: at("") as Town, calls, reads, nameOf: (o: object) => ways.get(o) };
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

/**
 * Nothing adds itself to a list, and the compiler does not miss a line. So a feature could have a `step` that nobody ever calls, and stand
 * still in the game without a word. Whether its line stands at the right place this does not see: that is the test above, where whoever
 * moves a feature writes its name down.
 */
test("every system has one line for each thing that it does", () => {
  const steers = names(STEERS);
  // One thing more in `System`, and this does not compile until it is here too.
  const lines: Record<keyof System, readonly string[]> = {
    ...{ begin: called(BEGINS), step: called([...BEFORE, ...AFTER]), tick: called(TICKS) },
    ...{ has: steers.map((name) => `${name}.has`), wishOf: steers.map((name) => `${name}.wishOf`) },
  };
  for (const [name, Kind] of Object.entries(SYSTEM_CLASSES)) {
    const own: System = new Kind(paper().town);
    for (const hook of Object.keys(lines) as (keyof System)[]) {
      const its = lines[hook].filter((line) => line.split("(")[0] === `${name}.${hook}`);
      expect(its.length, `lines for ${name}.${hook}`).toBe(own[hook] ? 1 : 0);
    }
  }
  // `STAYS` follows from who steers. This one is written by hand, and says something about them too.
  expect(steers).toEqual(expect.arrayContaining(names(SAILORS)));
});

/**
 * A field of `Town` is made at its own place between the others, and a system after all of them. Nobody can see that, and not which of two
 * systems is first either, as long as each of them only keeps the town.
 */
test("a system reads nothing of the town when it is made", () => {
  for (const [name, Kind] of Object.entries(SYSTEM_CLASSES)) {
    const { town, reads } = paper();
    expect(new Kind(town)).toBeInstanceOf(Kind);
    expect(reads, `what ${name} reads of the town`).toEqual([]);
  }
});

test("the police steer first and the ships last, and only out of a ship people get by themselves", () => {
  expect(names(STEERS)).toEqual(["police", "drivers", "jobs", "races", "ships"]);
  expect(names(STAYS)).toEqual(["police", "drivers", "jobs", "races"]);
  expect(names(SAILORS)).toEqual(["police", "races"]);
});
