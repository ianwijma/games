/** The rules of the days and the quota, without a city. */
import { describe, expect, test } from "vitest";
import { LENGTHS, quotaOf } from "../play/quota";
import { noOwn } from "../play/upgrades";
import {
  bank,
  best,
  better,
  canForce,
  clockFor,
  elected,
  GOES,
  highlights,
  isWaiting,
  type Member,
  newRun,
  noTally,
  PATIENCE,
  pick,
  type Row,
  type Run,
  readRun,
  readTally,
  reseat,
  SETTLED,
  say,
  spend,
  step,
  VOTE,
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
  expect(step(run, 100, team)).toBe("dawn");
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
    expect(step(run, 131, [ann, bo])).toBe("dawn");
    expect(run).toMatchObject({ phase: "day", day: 1, quota: 6250, since: 131, until: 131 + DAY });
    const slow = newRun(NORMAL, 100, 2);
    bo.arrived = false;
    step(slow, 161, [ann, bo]);
    expect(slow.phase).toBe("day");
  });

  test("out of a safehouse its clock waits for the first one who goes out", () => {
    const [ann, bo] = [member("ann"), member("bo")];
    const run = newRun(NORMAL, 100, 2);
    const inside = { inside: true };
    expect(step(run, 100, [ann, bo], inside)).toBe("dawn");
    expect(run).toMatchObject({ phase: "day", day: 1, quota: 6250, until: 0 });
    expect(isWaiting(run)).toBe(true);
    // However long they shop, nothing of the day is gone.
    expect(step(run, 100 + DAY * 2, [ann, bo], inside)).toBe("none");
    expect(run).toMatchObject({ phase: "day", until: 0, line: [], heats: [] });
    expect(readRun(JSON.parse(JSON.stringify(run)))).toEqual(run);
    expect(say(run, "ann", true)).toBe(false);
    // Who comes in now still counts.
    const cy = member("cy");
    expect(step(run, 5000, [ann, bo, cy], inside)).toBe("changed");
    expect(run).toMatchObject({ crew: 3, quota: 7500, until: 0 });
    bo.out = true;
    expect(step(run, 5010, [ann, bo, cy], inside)).toBe("changed");
    expect(run).toMatchObject({ phase: "day", since: 5010, until: 5010 + DAY, quota: 7500 });
    // Back in does not stop it any more, and later nobody changes the quota.
    bo.out = false;
    expect(step(run, 5011, [ann, bo], inside)).toBe("none");
    expect(run).toMatchObject({ until: 5010 + DAY, crew: 3, quota: 7500 });
    for (const m of [ann, bo, cy]) brings(run, m, 3000);
    expect(step(run, 5010 + DAY, [ann, bo, cy], inside)).toBe("changed");
    expect(run.phase).toBe("night");
    expect(run.report?.line).toHaveLength(31);
  });

  test("whose connection is gone does not start it", () => {
    const [ann, bo] = [member("ann"), member("bo", { here: false, out: true })];
    const run = newRun(NORMAL, 100, 2);
    step(run, 100, [ann, bo], { inside: true });
    expect(step(run, 101, [ann, bo], { inside: true })).toBe("none");
    expect(isWaiting(run)).toBe(true);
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
      step(run, 5000 - GOES, [ann]);
      expect(step(run, 5000, [ann])).toBe("changed");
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
    expect(step(run, 5000 + DAY, [ann], { forced: true })).toBe("none");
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
    // For a moment they all have to stay there.
    expect(step(run, from + 6, [ann, bo, cy])).toBe("changed");
    expect(run).toMatchObject({ phase: "night", until: from + 6 + GOES });
    expect(step(run, from + 7, [ann, bo, cy])).toBe("none");
    expect(step(run, from + 6 + GOES, [ann, bo, cy])).toBe("changed");
    // It is the next day already, and they know what for.
    expect(run).toMatchObject({ phase: "wait", day: 2, crew: 3, quota: 9000, yes: [] });
    expect(step(run, from + 10, [ann, bo, cy])).toBe("dawn");
    expect(run).toMatchObject({ phase: "day", day: 2, crew: 3, banked: 0, total: 9000 });
    expect(run.quota).toBe(9000);
    expect(ann.has.tally).toEqual(noTally());
    // How yesterday went can be read all day.
    expect(run.report).toMatchObject({ day: 1, banked: 9000 });
  });

  test("whoever steps away in time stops it", () => {
    const { run, ann, bo, from } = night();
    for (const id of ["ann", "bo"]) say(run, id, true);
    step(run, from + 5, [ann, bo]);
    say(run, "bo", false);
    expect(step(run, from + 6, [ann, bo])).toBe("changed");
    expect(run).toMatchObject({ phase: "night", until: 0 });
    step(run, from + 30, [ann, bo]);
    say(run, "bo", true);
    step(run, from + 31, [ann, bo]);
    expect(run.until).toBe(from + 31 + GOES);
  });

  test("what somebody buys is paid by the team, and never more than there is", () => {
    const { run } = night();
    spend(run, 3500);
    expect(run).toMatchObject({ wallet: 5500, banked: 9000, total: 9000 });
    spend(run, 6500);
    expect(run.wallet).toBe(0);
  });

  test("a step of an upgrade is there once, also when two of them tap at the same time", () => {
    const { run } = night();
    const has = { money: 700, ups: noOwn() };
    expect(better(run, has, "cars", 1)).toBe(true);
    expect(better(run, has, "cars", 1)).toBe(false);
    expect(run).toMatchObject({ wallet: 7500, ups: { cars: 1, jobs: 0, damage: 0 } });
    expect(better(run, has, "body", 2)).toBe(false);
    expect(better(run, has, "body", 1)).toBe(true);
    expect(better(run, has, "body", 2)).toBe(true);
    expect(has).toEqual({ money: 700, ups: { ...noOwn(), body: 2 } });
    expect(run.wallet).toBe(1500);
    // The next one costs more than there is.
    expect(better(run, has, "cars", 2)).toBe(false);
    expect(run).toMatchObject({ wallet: 1500, total: 9000, ups: { cars: 1 } });
  });

  test("without a team they pay for themselves, and there is nothing to earn together", () => {
    const has = { money: 1200, ups: noOwn() };
    expect(better(null, has, "cars", 1)).toBe(false);
    expect(better(null, has, "aid", 1)).toBe(true);
    expect(better(null, has, "aid", 2)).toBe(false);
    expect(has).toEqual({ money: 200, ups: { ...noOwn(), aid: 1 } });
  });

  test("the owner can go on without who is not ready, but not in the first minute", () => {
    const { run, ann, bo, from } = night();
    expect(canForce(run, from + PATIENCE - 1)).toBe(false);
    expect(step(run, from + PATIENCE - 1, [ann, bo], { forced: true })).toBe("none");
    expect(step(run, from + PATIENCE, [ann, bo], { forced: true })).toBe("changed");
    expect(run).toMatchObject({ phase: "wait", day: 2 });
  });
});

describe("where a day begins", () => {
  /** Four safehouses, and Ann made the room. */
  const four = { homes: 4, owner: "ann" };

  test("the vote takes 15 seconds, and begins when everybody can see the city", () => {
    const [ann, bo] = [member("ann"), member("bo", { arrived: false })];
    const run = newRun(NORMAL, 100, 2);
    expect(step(run, 110, [ann, bo], four)).toBe("none");
    expect(run.until).toBe(0);
    // Who is there already can say so meanwhile.
    expect(pick(run, "ann", 2, 4)).toBe(true);
    bo.arrived = true;
    expect(step(run, 120, [ann, bo], four)).toBe("changed");
    expect(run.until).toBe(120 + VOTE);
    expect(step(run, 134, [ann, bo], four)).toBe("none");
    expect(step(run, 135, [ann, bo], four)).toBe("dawn");
    expect(run).toMatchObject({ phase: "day", place: 2, picks: {}, since: 135, until: 135 + DAY });
  });

  test("once everybody said so it goes on, and until then they can change their mind", () => {
    const [ann, bo] = [member("ann"), member("bo")];
    const run = newRun(NORMAL, 100, 2);
    step(run, 100, [ann, bo], four);
    pick(run, "ann", 1, 4);
    pick(run, "bo", 3, 4);
    expect(step(run, 104, [ann, bo], four)).toBe("changed");
    expect(run.until).toBe(104 + SETTLED);
    pick(run, "ann", 3, 4);
    expect(step(run, 105, [ann, bo], four)).toBe("none");
    expect(step(run, 104 + SETTLED, [ann, bo], four)).toBe("dawn");
    expect(run.place).toBe(3);
  });

  test("who plays alone has no clock", () => {
    const ann = member("ann");
    const run = newRun(NORMAL, 100, 1);
    expect(step(run, 100, [ann], four)).toBe("none");
    expect(step(run, 900, [ann], four)).toBe("none");
    pick(run, "ann", 1, 4);
    step(run, 901, [ann], four);
    expect(step(run, 901 + SETTLED, [ann], four)).toBe("dawn");
    expect(run).toMatchObject({ phase: "day", place: 1, until: 901 + SETTLED + DAY });
  });

  test("most votes win, the owner's counts when it is a tie, and without votes it is the one of yesterday", () => {
    const all = ["ann", "bo", "cy", "di"];
    const won = (picks: Record<string, number>, here = all, owner: string | null = "ann") =>
      elected({ picks, place: 2 }, here, owner);
    expect(won({ ann: 0, bo: 3, cy: 3, di: 1 })).toBe(3);
    expect(won({ ann: 1, bo: 0, cy: 0, di: 1 })).toBe(1);
    // The owner said something else, or nothing: then the first of those two.
    expect(won({ ann: 2, bo: 3, cy: 3, di: 1 })).toBe(3);
    expect(won({ bo: 3, cy: 1 })).toBe(1);
    expect(won({ ann: 3, bo: 1 }, all, null)).toBe(1);
    // Who is gone does not count.
    expect(won({ ann: 0, bo: 3, cy: 3 }, ["ann"])).toBe(0);
    expect(won({})).toBe(2);
  });

  test("only before a day, and only for a safehouse that is there", () => {
    const ann = member("ann");
    const run = newRun(NORMAL, 100, 1);
    for (const odd of [-1, 4, 1.5, Number.NaN]) expect(pick(run, "ann", odd, 4)).toBe(false);
    expect(run.picks).toEqual({});
    expect(pick(run, "ann", 3, 4)).toBe(true);
    step(run, 100, [ann], four);
    step(run, 100 + SETTLED, [ann], four);
    expect(run.phase).toBe("day");
    expect(pick(run, "ann", 1, 4)).toBe(false);
  });

  test("after a load they say it again, and the day still begins where it did", () => {
    const [ann, bo] = [member("ann"), member("bo")];
    const run = newRun(NORMAL, 100, 2);
    step(run, 100, [ann, bo], four);
    pick(run, "ann", 1, 4);
    const back = readRun(JSON.parse(JSON.stringify(run)));
    expect(back).toMatchObject({ phase: "wait", until: 0, picks: {} });
    pick(run, "bo", 1, 4);
    step(run, 101, [ann, bo], four);
    step(run, 101 + SETTLED, [ann, bo], four);
    expect(readRun(JSON.parse(JSON.stringify(run)))).toMatchObject({ phase: "day", place: 1 });
    // A save of before there was a choice.
    const { place: _, picks: __, ...old } = JSON.parse(JSON.stringify(run));
    expect(readRun(old)).toMatchObject({ phase: "day", place: 0, picks: {} });
  });
});

describe("what they did", () => {
  const row = (id: string, more: Partial<Row>): Row => {
    return { id, name: id, ...noTally(), ...more };
  };

  test("of jumps and combos only the best one counts, also over all days", () => {
    const ann = member("ann");
    const run = open([ann]);
    for (const [jump, combo, day] of [
      [23, 175, 1],
      [11, 300, 2],
    ] as const) {
      Object.assign(ann.has.tally, { jump, combo });
      brings(run, ann, 7000);
      say(run, "ann", true);
      step(run, 200 * day, [ann]);
      const prizes = best(run.report?.rows ?? []).map((a) => `${a.title} ${a.value}`);
      expect(prizes).toContain(`Longest jump ${(jump / 10).toFixed(1)} s`);
      expect(prizes).toContain(`Best combo ×${combo / 100}`);
      say(run, "ann", true);
      for (const later of [1, 1 + GOES, 2 + GOES]) step(run, 200 * day + later, [ann]);
    }
    expect(run.sums[0]).toMatchObject({ jump: 23, combo: 300 });
    // A save of before there were any.
    const { jump: _, combo: __, ...old } = noTally();
    expect(readTally(old)).toEqual(noTally());
  });

  test("the report knows the most heat of anybody in every half minute", () => {
    const [ann, bo] = [member("ann"), member("bo")];
    const run = open([ann, bo]);
    const at = (seconds: number, a: number, b: number) => {
      Object.assign(ann, { heat: a });
      Object.assign(bo, { heat: b });
      step(run, 100 + seconds, [ann, bo]);
    };
    at(5, 1, 0);
    at(20, 0, 3);
    at(28, 1, 0);
    // Nobody looks for a while: then nobody knows of anything.
    at(95, 0, 2);
    expect(run.heats).toEqual([3, 0, 0, 2]);
    // A reload in the middle of the day keeps it, and an older save has none.
    const copy = JSON.parse(JSON.stringify(run));
    expect(readRun(copy).heats).toEqual([3, 0, 0, 2]);
    const { heats: _, ...old } = copy;
    expect(readRun(old).heats).toEqual([]);
    expect(() => readRun({ ...copy, heats: [9] })).toThrow();
    brings(run, ann, 9000);
    at(DAY, 0, 0);
    expect(run.phase).toBe("night");
    // One for every half minute of the day, and no more than that.
    expect(run.report?.heats).toHaveLength(DAY / 30);
    expect(run.report?.heats.slice(0, 5)).toEqual([3, 0, 0, 2, 0]);
  });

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
      for (const later of [1, 1 + GOES, 2 + GOES]) step(run, 200 * day + later, [ann]);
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

  test("of before there were upgrades has none", () => {
    const old = saved();
    delete old.ups;
    expect(readRun(old)).toEqual(saved());
    const rich = { ...saved(), ups: { cars: 3, jobs: 1, damage: 0 } };
    expect(readRun(rich).ups).toEqual(rich.ups);
  });

  test("is refused when anything in it is odd", () => {
    for (const odd of [
      { ups: { cars: 4 } },
      { ups: "all" },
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
