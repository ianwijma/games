/**
 * The order of a step, line by line. Two lines that change places are another game, and a scene only sees that when both of them do
 * something in it. A feature that moves to `town.systems` keeps its name here, so then nothing changes in this file. Where the town walks
 * each list: `townstep.test.ts`.
 */
import { expect, test } from "vitest";
import {
  AFTER,
  BEFORE,
  BEGINS,
  DAYS,
  HEIRS,
  LENDS,
  SAILORS,
  STAYS,
  STEERS,
  SYSTEM_CLASSES,
  type System,
  TICKS,
} from "./systems";
import { called, paper } from "./testpaper";
import type { Town } from "./town";

const names = (list: readonly ((town: Town) => System)[]) => {
  const { town, nameOf } = paper();
  return list.map((who) => nameOf(who(town)));
};

test("a step goes in the order of the game", () => {
  // The boats tell the sea who sailed. The ships ask how long each of them burns, so that goes first in there: `rules.test.ts` of the ships.
  expect(called(BEGINS)).toEqual(["boats.begin", "ships.begin"]);
  // Of the ships it is the crew.
  expect(called(TICKS)).toEqual(["police.tick", "ferrycars.tick", "ships.tick"]);
  expect(called(BEFORE)).toEqual([
    ...["dealers.step", "finds.step", "shells.step", "rafts.step"],
    ...["oil.step(STEP)", "ships.spills.step", "oil.burns", "fall"],
    ...["fire.spread.step(STEP)", "blows.step", "paysOut", "drivers.step(STEP)", "casinos.step"],
    ...["callers.step", "holdups.step(STEP)", "burglaries.step(STEP)", "jobs.step", "races.step"],
  ]);
  expect(called(AFTER)).toEqual(["ships.step(STEP)", "desk.spikes", "police.fly(STEP)"]);
});
test("who gives something to the ground, the people and the brigades. What that is: `lends.test.ts`", () => {
  // The order makes no difference here. The army is no system, so nobody but this test asks for its line.
  expect(called(LENDS)).toEqual(["ships.lends", "rafts.lends", "fire.lends", "police.army.lends"]);
});
/** What each line of the day calls, and what each heir takes from a town of yesterday. Here that one is the same town. */
const days = () => called(DAYS.map((tell) => (town: Town) => tell(town, "the day" as never)));
const heirs = (isSame = true) =>
  called(HEIRS.map((inherit) => (town: Town) => inherit(town, town, isSame)));

test("the day is told in the order of the game, and what goes along into the next one", () => {
  expect(days()).toEqual([
    ...["jobs.today(the day)", "races.today(the day)", "casinos.today(the day)"],
  ]);
  expect(heirs()).toEqual(["races.inherits(races)", "dealers.inherits(dealers)"]);
  // In another city the buyers know nobody.
  expect(heirs(false)).toEqual(["races.inherits(races)", "nothing"]);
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
    ...{ today: days(), inherits: heirs(), lends: called(LENDS) },
  };
  for (const [name, Kind] of Object.entries(SYSTEM_CLASSES)) {
    const own: System & object = new Kind(paper().town);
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
