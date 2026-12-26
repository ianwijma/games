/** Hints for who is new: when they come, how long they stay, and that they come only once. */
import { describe, expect, test } from "vitest";
import type { Sign } from "./actions";
import { Coach, HINT_IDS, type HintId, type Moment } from "./hints";

const calm: Moment = {
  ...{ day: 1, walked: 100, played: 30, drives: false, sits: false, stolen: 0 },
  ...{ armed: false, earned: false, heat: 0, can: new Set<Sign>() },
};
const can = (...signs: Sign[]) => new Set(signs);

/** What somebody is told from second to second. `at`: what happens then. */
function told(coach: Coach, seconds: number, at: (t: number) => Partial<Moment>, from = 0) {
  const out: (HintId | null)[] = [];
  for (let t = 0; t < seconds; t += 0.25) {
    out.push(coach.look({ ...calm, played: 30 + t, ...at(t) }, from + t));
  }
  return out;
}
const kinds = (all: (HintId | null)[]) => [...new Set(all.filter((h) => h !== null))];

describe("hints", () => {
  test("somebody who just came in hears how to walk, until they did", () => {
    const coach = new Coach(new Set());
    const all = told(coach, 12, (t) => ({ played: t, walked: Math.max(0, t - 3) * 3 }));
    expect(all[2]).toBeNull();
    expect(kinds(all)).toEqual(["walk"]);
    // Three metres a second from the third second on: nine metres is at six.
    expect(all.filter((h) => h === "walk").length / 4).toBeCloseTo(4.75, 0);
  });
  test("each of them once, also for who comes back another time", () => {
    const seen = new Set<HintId>();
    const coach = new Coach(seen);
    const near = () => ({ can: can("car") });
    expect(kinds(told(coach, 12, near))).toEqual(["steal"]);
    expect(kinds(told(coach, 30, near, 12))).toEqual([]);
    expect(kinds(told(new Coach(new Set(seen)), 30, near))).toEqual([]);
  });
  test("one at a time, what matters most first, with a rest in between", () => {
    const coach = new Coach(new Set());
    const all = told(coach, 60, () => ({ heat: 1, earned: true, armed: true, can: can("bank") }));
    expect(kinds(all)).toEqual(["heat", "bank", "arms", "cash", "phone"]);
    const [heat, bank] = [all.lastIndexOf("heat"), all.indexOf("bank")];
    expect((bank - heat) / 4).toBeGreaterThan(4);
  });
  test("something else speaks: it waits, and comes again when there was no time to read it", () => {
    const seen = new Set<HintId>();
    const coach = new Coach(seen);
    const near = { ...calm, can: can("car") };
    expect(coach.look(near, 0, true)).toBeNull();
    expect(coach.look(near, 1)).toBe("steal");
    expect(coach.look(near, 2, true)).toBeNull();
    expect(seen.size).toBe(0);
    expect(coach.look(near, 4)).toBe("steal");
    expect(coach.look(near, 8)).toBe("steal");
    expect(coach.look(near, 9, true)).toBeNull();
    expect([...seen]).toEqual(["steal"]);
  });
  test("from the second day on nothing at all, and who roams free has no days", () => {
    const on = (day: number | null) =>
      kinds(told(new Coach(new Set()), 20, () => ({ day, can: can("car") })));
    expect(on(2)).toEqual([]);
    expect(on(null)).toEqual(["steal"]);
  });
  test("a car that is their own is not for the chop shop", () => {
    const drives = (stolen: (t: number) => number) => {
      const coach = new Coach(new Set<HintId>(["drive"]));
      return kinds(told(coach, 30, (t) => ({ drives: true, sits: true, stolen: stolen(t) })));
    };
    expect(drives((t) => t)).toEqual(["sell"]);
    expect(drives(() => 0)).toEqual([]);
  });
  test("every hint can come up", () => {
    const seen = new Set<HintId>();
    const coach = new Coach(seen);
    const all = can("bank", "car", "talk");
    const foot = { heat: 1, earned: true, armed: true, can: all, walked: 0 };
    const wheel = { drives: true, sits: true, stolen: 20, heat: 0 };
    told(coach, 400, (t) => (t % 60 < 40 ? foot : wheel));
    expect([...seen].sort()).toEqual([...HINT_IDS].sort());
  });
});
