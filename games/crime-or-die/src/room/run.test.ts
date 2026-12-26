/** The rules of the days and the quota, without a city. */
import { describe, expect, test } from "vitest";
import {
  bank,
  best,
  canForce,
  clockFor,
  highlights,
  LENGTHS,
  type Member,
  newRun,
  noTally,
  PATIENCE,
  quotaOf,
  type Row,
  type Run,
  readRun,
  reseat,
  say,
  step,
  worst,
} from "./run";

const NORMAL = { difficulty: "normal", growth: "step", minutes: 15 } as const;
/** Seconds of a day of that. */
const DAY = 15 * 60;
const member = (id: string, more: Partial<Member> = {}): Member => {
  const own = { here: true, arrived: true, has: { money: 0, tally: noTally() } };
  return { id, name: id.toUpperCase(), ...own, ...more };
};
/** A run on its first day, that began at 100 seconds. */
function open(team: Member[]): Run {
  const run = newRun(NORMAL, 100, team.length);
  expect(step(run, 100, team)).toBe("changed");
  expect(run.phase).toBe("day");
  return run;
}
/** Somebody brings so much to the bank. */
const brings = (run: Run, m: Member, much: number) => {
  m.has.money += much;
  return bank(run, m);
};

describe("the quota", () => {
  test("is what the design says, for every number of players", () => {
    const four = (crew: number) => [1, 2, 5, 10].map((day) => quotaOf(day, crew, NORMAL));
    expect(four(1)).toEqual([5000, 6000, 9000, 14_000]);
    expect(four(4)).toEqual([8750, 10_500, 15_750, 24_500]);
    expect(four(8)).toEqual([13_750, 16_500, 24_750, 38_500]);
    const stack = { difficulty: "normal", growth: "stack" } as const;
    expect([1, 2, 5, 10].map((d) => quotaOf(d, 1, stack))).toEqual([5000, 6000, 10_368, 25_799]);
  });

  test("grows by the difficulty alone", () => {
    const second = (difficulty: "easy" | "hard") => quotaOf(2, 1, { ...NORMAL, difficulty });
    expect([second("easy"), second("hard")]).toEqual([5500, 6500]);
  });
});

describe("a day", () => {
  test("begins when everybody's device is in the city, or after a minute without them", () => {
    const [ann, bo] = [member("ann"), member("bo", { arrived: false })];
    const run = newRun(NORMAL, 100, 2);
    expect(step(run, 130, [ann, bo])).toBe("none");
    expect(run.phase).toBe("wait");
    bo.arrived = true;
    expect(step(run, 131, [ann, bo])).toBe("changed");
    expect(run).toMatchObject({ phase: "day", day: 1, quota: 6250, since: 131, until: 131 + DAY });
    const slow = newRun(NORMAL, 100, 2);
    bo.arrived = false;
    step(slow, 161, [ann, bo]);
    expect(slow.phase).toBe("day");
  });

  test("lasts as long as the owner picked, today and tomorrow, and on the clock always as many hours", () => {
    for (const minutes of LENGTHS) {
      const ann = member("ann");
      const run = newRun({ ...NORMAL, minutes }, 100, 1);
      step(run, 100, [ann]);
      expect(run.until).toBe(100 + minutes * 60);
      brings(run, ann, 6000);
      step(run, run.until, [ann]);
      expect(run.report?.line).toHaveLength(minutes * 2 + 1);
      expect(readRun(JSON.parse(JSON.stringify(run)))).toEqual(run);
      say(run, "ann", true);
      expect(step(run, 5000, [ann])).toBe("dawn");
      expect(run.until).toBe(5000 + minutes * 60);
      // From 8:00 to 23:00, on a clock that goes round in so many minutes.
      expect((minutes / clockFor(minutes)) * 24).toBeCloseTo(15);
    }
  });

  test("only what is in the bank counts, and what somebody still has on them is lost", () => {
    const [ann, bo] = [member("ann"), member("bo")];
    const run = open([ann, bo]);
    expect(brings(run, ann, 4000)).toBe(4000);
    expect(brings(run, ann, 2300)).toBe(2300);
    bo.has.money = 900;
    expect(step(run, 100 + DAY, [ann, bo])).toBe("changed");
    expect(run).toMatchObject({ phase: "night", banked: 6300, total: 6300, wallet: 6300 });
    expect(bo.has.money).toBe(0);
    const rows = run.report?.rows ?? [];
    expect(rows[0]).toMatchObject({ name: "ANN", banked: 6300, haul: 4000, lost: 0 });
    expect(rows[1]).toMatchObject({ name: "BO", banked: 0, lost: 900 });
  });

  test("without the quota it is all over, and nobody can go on", () => {
    const ann = member("ann");
    const run = open([ann]);
    brings(run, ann, 4999);
    step(run, 100 + DAY, [ann]);
    expect(run.phase).toBe("over");
    expect(say(run, "ann", true)).toBe(false);
    expect(brings(run, ann, 5000)).toBe(0);
    expect(step(run, 5000 + DAY, [ann], true)).toBe("none");
    expect(run).toMatchObject({ phase: "over", day: 1 });
  });

  test("ends early when everybody who is there wants that, but only with the quota", () => {
    const [ann, bo] = [member("ann"), member("bo")];
    const run = open([ann, bo]);
    expect(say(run, "ann", true)).toBe(false);
    brings(run, ann, 6250);
    expect(say(run, "ann", true)).toBe(true);
    expect(step(run, 200, [ann, bo])).toBe("none");
    expect(run.phase).toBe("day");
    // Whose connection is gone does not count.
    bo.here = false;
    step(run, 201, [ann, bo]);
    expect(run.phase).toBe("night");
  });

  test("somebody can take their word back, and it goes when they leave", () => {
    const [ann, bo] = [member("ann"), member("bo")];
    const run = open([ann, bo]);
    brings(run, ann, 7000);
    say(run, "ann", true);
    say(run, "ann", false);
    say(run, "bo", true);
    expect(run.yes).toEqual(["bo"]);
    bo.here = false;
    expect(step(run, 200, [ann, bo])).toBe("changed");
    expect(run.yes).toEqual([]);
    expect(run.phase).toBe("day");
  });

  test("keeps what was in the bank at every half minute", () => {
    const ann = member("ann");
    const run = open([ann]);
    step(run, 131, [ann]);
    brings(run, ann, 5000);
    step(run, 195, [ann]);
    expect(run.line).toEqual([0, 5000, 5000]);
    step(run, 100 + DAY + 3, [ann]);
    expect(run.report?.line).toHaveLength(DAY / 30 + 1);
  });
});

describe("a night", () => {
  const night = () => {
    const [ann, bo] = [member("ann"), member("bo")];
    const run = open([ann, bo]);
    brings(run, ann, 9000);
    step(run, 100 + DAY, [ann, bo]);
    return { run, ann, bo, from: 100 + DAY };
  };

  test("ends when everybody is ready, and the next quota is for who is there then", () => {
    const { run, ann, bo, from } = night();
    say(run, "ann", true);
    expect(step(run, from + 5, [ann, bo])).toBe("none");
    say(run, "bo", true);
    const cy = member("cy", { here: false });
    expect(step(run, from + 6, [ann, bo, cy])).toBe("dawn");
    expect(run).toMatchObject({ phase: "day", day: 2, crew: 3, banked: 0, total: 9000 });
    expect(run.quota).toBe(9000);
    expect(ann.has.tally).toEqual(noTally());
    expect(run.report).toBeNull();
  });

  test("the owner can go on without who is not ready, but not in the first minute", () => {
    const { run, ann, bo, from } = night();
    expect(canForce(run, from + PATIENCE - 1)).toBe(false);
    expect(step(run, from + PATIENCE - 1, [ann, bo], true)).toBe("none");
    expect(step(run, from + PATIENCE, [ann, bo], true)).toBe("dawn");
  });
});

describe("what they did", () => {
  const row = (id: string, more: Partial<Row>): Row => {
    return { id, name: id, ...noTally(), ...more };
  };

  test("adds up over the days, but for the best haul", () => {
    const ann = member("ann");
    const run = open([ann]);
    for (const [much, day] of [
      [7000, 1],
      [6500, 2],
    ] as const) {
      expect(run.day).toBe(day);
      ann.has.tally.crashes = 3;
      brings(run, ann, much);
      say(run, "ann", true);
      step(run, 200 * day, [ann]);
      say(run, "ann", true);
      step(run, 200 * day + 5, [ann]);
    }
    expect(run.sums).toEqual([row("ann", { name: "ANN", banked: 13_500, haul: 7000, crashes: 6 })]);
  });

  test("nobody gets a prize for nothing", () => {
    expect([...best([row("ann", {})]), ...worst([row("ann", {})])]).toEqual([]);
    const rows = [row("ann", { lost: 640, crashes: 1 }), row("bo", { haul: 2900 })];
    expect(best(rows)).toEqual([{ title: "Biggest haul", who: "bo", id: "bo", value: "$2,900" }]);
    expect(worst(rows).map((a) => a.value)).toEqual(["$640", "1 crash"]);
  });

  test("everybody has a highlight at the end, about what they did most", () => {
    const rows = [
      row("ann", { earned: 9000, haul: 2000, crashes: 2 }),
      row("bo", { earned: 1000, haul: 1900, crashes: 12 }),
      row("cy", {}),
    ];
    const all = highlights(rows);
    expect(all.map((a) => [a.id, a.title])).toEqual([
      ["ann", "Earned most"],
      ["bo", "Worst driver"],
      ["cy", "Earned most"],
    ]);
    expect(all[2]?.value).toBe("$0");
  });

  test("follows them to another seat", () => {
    const ann = member("ann");
    const run = open([ann]);
    brings(run, ann, 5000);
    step(run, 100 + DAY, [ann]);
    say(run, "ann", true);
    const moved = reseat(run, new Map([["ann", "p3"]]));
    expect([moved.sums[0]?.id, moved.report?.rows[0]?.id, moved.yes]).toEqual(["p3", "p3", []]);
  });
});

describe("a save", () => {
  const saved = () => {
    const ann = member("ann");
    const run = open([ann]);
    brings(run, ann, 6000);
    step(run, 100 + DAY, [ann]);
    return JSON.parse(JSON.stringify(run));
  };

  test("holds the whole run", () => {
    expect(readRun(saved())).toEqual(saved());
  });

  test("of before there was a choice has days of 15 minutes", () => {
    const old = saved();
    delete old.rules.minutes;
    expect(readRun(old)).toEqual(saved());
  });

  test("is refused when anything in it is odd", () => {
    for (const odd of [
      { day: 0 },
      { day: 1.5 },
      { phase: "noon" },
      { banked: -5 },
      { quota: "5000" },
      { until: null },
      { crew: 0 },
      { rules: { difficulty: "never", growth: "step" } },
      { rules: { ...NORMAL, minutes: 7 } },
      { line: Array(100).fill(0) },
      { report: { day: 1 } },
    ]) {
      expect(() => readRun({ ...saved(), ...odd }), JSON.stringify(odd)).toThrow();
    }
  });
});
