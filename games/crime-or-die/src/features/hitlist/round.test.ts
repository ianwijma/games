/**
 * Everybody's own list in a round (row 50): who gets a new one and when, how often it is looked at, and what comes of a job that is done,
 * gone or lost. What a look says, without a round: `play/hitlist.test.ts`. Where the jobs are: `aims.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { about, DULL, kindsOf, TestDay } from "../../room/testday";
import type { Aims } from "./host";
import type { Facts } from "./rules";
import type { Hit, HitList } from "./types";

const parcel = (n: number, more: Partial<Hit> = {}): Hit => ({
  ...{ kind: "parcel", text: n, pays: 700 + n, x: 10 * n, y: 5, to: [500, n], seconds: 90 },
  ...{ state: "open", until: 0 },
  ...more,
});
const car = (n: number, more: Partial<Hit> = {}): Hit => ({
  ...{ kind: "wreck", text: n, pays: 600 + n, x: 10 * n, y: 7, name: "pipkin", key: `hit:${n}` },
  ...{ state: "open", until: 0 },
  ...more,
});
/** Nobody is anywhere, and every car stands where it stood. */
const FAR: Facts = {
  ...{ x: 9000, y: 9000, v: 0, high: false, boat: false, heat: 0, out: false, fate: "there" },
};

/** A round in which a test says what is on a list, and how each job stands. */
function errands(mode: "roam" | "quota" = "roam", more = {}) {
  const day = new TestDay({ mode, ...more });
  const { aims } = day.live;
  const list = vi.fn<Aims["list"]>((v, nr) => ({ nr, hits: [parcel(v.id === "ann" ? 1 : 2)] }));
  const again = vi.fn<Aims["again"]>(() => null);
  const facts = vi.fn<Aims["facts"]>(() => FAR);
  const follow = vi.fn<Aims["follow"]>((hit) => hit);
  Object.assign(aims, { list, again, facts, follow });
  day.arrives();
  return { day, list, again, facts, follow };
}
/** Everybody has a list already, and it is looked at in the next tick. */
function listed(hits: Hit[], mode: "roam" | "quota" = "roam") {
  const own = errands(mode);
  const { day } = own;
  if (mode === "quota") day.begins();
  day.goes(2);
  day.head.hits = { ann: { nr: 1, hits }, bo: { nr: 1, hits: [DULL] } };
  day.ticks = 2;
  for (const spy of [own.list, own.again, own.facts, own.follow]) spy.mockClear();
  return own;
}

describe("a new list", () => {
  test("one player at a time gets theirs, in every third tick", () => {
    const { day, list } = errands("roam", { police: "high" });
    expect(about(day.goes(2), "hits")).toEqual([]);
    const [first] = about(day.goes(), "hits");
    expect(first).toEqual({ k: "hits", id: "ann", list: { nr: 1, hits: [parcel(1)] } });
    expect(day.head.hits).toEqual({ ann: first?.list });
    expect(about(day.goes(2), "hits")).toEqual([]);
    expect(about(day.goes(), "hits").map((e) => e.id)).toEqual(["bo"]);
    expect(about(day.goes(9), "hits")).toEqual([]);
    const [ann, bo] = [day.guest("ann"), day.guest("bo")];
    // Each begins where they are, and nobody is after what somebody else is after.
    expect(list.mock.calls.map((call) => call.slice(0, 5))).toEqual([
      [ann, 1, ann.hero, [], true],
      [bo, 1, bo.hero, [parcel(1)], true],
    ]);
  });

  test("the dice is one from 0 to 1, and there is a word about the police", () => {
    const { day, list } = errands("roam", { police: "off" });
    day.goes(3);
    const [, , , , police, dice] = list.mock.calls[0] ?? [];
    expect(police).toBe(false);
    day.throws = () => 250_000;
    day.sides.length = 0;
    expect([dice?.(), day.sides]).toEqual([0.25, [1_000_000]]);
  });

  test("nobody gets one before their page said where they are", () => {
    const { day, list } = errands();
    day.says.delete("ann");
    day.goes(9);
    expect(Object.keys(day.head.hits)).toEqual(["bo"]);
    expect(list).toHaveBeenCalledTimes(1);
    day.arrives();
    day.goes(3);
    expect(Object.keys(day.head.hits).sort()).toEqual(["ann", "bo"]);
  });

  test("with days it is that of the day, from where the day begins, and what is on an older list counts for nobody", () => {
    const { day, list } = errands("quota");
    // While they say where it begins there is none.
    day.says.delete("bo");
    day.goes(3);
    expect([day.run.phase, day.head.hits]).toEqual(["wait", {}]);
    day.begins();
    day.run.day = 4;
    day.head.hits = {
      ann: { nr: 3, hits: [parcel(7)] },
      gone: { nr: 3, hits: [parcel(8)] },
      left: { nr: 4, hits: [parcel(9)] },
    };
    day.ticks = 2;
    day.goes();
    expect(list.mock.calls.map((call) => call.slice(1, 4))).toEqual([
      [4, day.live.home, [parcel(9)]],
    ]);
    expect(day.head.hits.ann).toEqual({ nr: 4, hits: [parcel(1)] });
    // And that is their list for the whole day.
    day.head.hits.ann = { nr: 4, hits: [parcel(1, { state: "done", until: 1 })] };
    day.goes(3);
    day.waits(300);
    day.goes(3);
    expect(day.head.hits.ann?.nr).toBe(4);
  });

  test("at night nobody looks at them", () => {
    const { day, facts, list } = listed([parcel(1)], "quota");
    day.goes();
    expect(facts).toHaveBeenCalled();
    day.ends();
    facts.mockClear();
    day.live.robbed.push({ by: day.guest("ann"), key: "0:1", most: true });
    day.goes(6);
    expect([facts.mock.calls.length, list.mock.calls.length]).toEqual([0, 0]);
    expect(day.live.robbed).toEqual([]);
  });

  test("who roams free has another one a minute after the last job on it", () => {
    const { day, list } = errands();
    const { time } = day.live;
    const done = (until: number) => parcel(1, { state: "done", until });
    day.head.hits = {
      ann: { nr: 5, hits: [done(time - 30), done(time), done(time - 50)] },
      bo: { nr: 2, hits: [done(time - 500), parcel(3)] },
    };
    day.live.time = time + 59.8;
    day.goes(3);
    expect(list).not.toHaveBeenCalled();
    day.live.time = time + 60;
    day.goes(3);
    // What both of them had counts for who roams free, whatever day that was.
    expect(list.mock.calls.map(([v, nr, , known]) => [v.id, nr, known])).toEqual([
      ["ann", 6, [done(time - 500), parcel(3)]],
    ]);
  });

  test("a list that a save could not keep is a new one at once", () => {
    const { day, list } = errands("quota");
    day.begins();
    day.head.hits = { ann: { nr: 0, hits: [] } };
    day.ticks = 2;
    day.goes();
    expect(list.mock.calls.map(([v, nr]) => [v.id, nr])).toEqual([["ann", 1]]);
    // For who roams free also in the first minute of the city, when nothing can be a minute ago.
    const free = errands();
    free.day.live.time = 3;
    free.day.head.hits = { ann: { nr: 0, hits: [] }, bo: { nr: 1, hits: [DULL] } };
    free.day.goes(3);
    expect(free.list.mock.calls.map(([v, nr]) => [v.id, nr])).toEqual([["ann", 1]]);
  });

  test("a list with nothing on it was done when the clock of the city began", () => {
    const { day, list } = errands();
    day.head.hits = { ann: { nr: 1, hits: [] }, bo: { nr: 1, hits: [DULL] } };
    day.live.time = 59.7;
    day.goes(3);
    expect(list).not.toHaveBeenCalled();
    day.goes(9);
    expect(list.mock.calls.map(([v, nr]) => [v.id, nr])).toEqual([["ann", 2]]);
  });
});

describe("a look at what is on it", () => {
  test("in every third tick, and in every forty-fifth also at which shops burned", () => {
    const { day, facts } = listed([parcel(1)]);
    const looks: [number, boolean][] = [];
    facts.mockImplementation((_hit, v, whole) => {
      if (v.id === "ann") looks.push([day.ticks, whole]);
      return FAR;
    });
    day.goes(90);
    expect(looks.map(([tick]) => tick)).toEqual(Array.from({ length: 30 }, (_, k) => 3 + 3 * k));
    expect(looks.filter(([, whole]) => whole).map(([tick]) => tick)).toEqual([45, 90]);
  });

  test("says nothing when nothing changed", () => {
    const { day, facts, follow } = listed([parcel(1), parcel(2, { state: "done", until: 3 })]);
    const before = day.head.hits.ann;
    expect(about(day.goes(3), "hits", "hit")).toEqual([]);
    expect(day.head.hits.ann).toBe(before);
    // At what is done nobody looks again.
    const own = (calls: readonly unknown[][]) => calls.map(([hit]) => hit);
    expect(own(facts.mock.calls)).toEqual([parcel(1), DULL]);
    expect(own(follow.mock.calls)).toEqual([parcel(1), DULL]);
  });

  test("done: they are paid, everybody hears it, and it counts for the day", () => {
    const { day, facts } = listed([parcel(1), parcel(2, { state: "on", until: 1e6 })]);
    facts.mockImplementation((hit) => (hit.text === 2 ? { ...FAR, x: 500, y: 2 } : FAR));
    const [ann, bo] = [day.guest("ann"), day.guest("bo")];
    const show = vi.spyOn(day.live.town, "show");
    const before = ann.money;
    const events = day.goes();
    expect([ann.money - before, ann.tally.hits, ann.tally.earned]).toEqual([702, 1, 702]);
    expect([bo.money, bo.tally.hits]).toEqual([before, 0]);
    const { x, y } = ann.hero;
    expect(show.mock.calls).toEqual([[{ kind: "money", x, y, h: 0, size: 702 }]]);
    // First what became of it, as it was before that, and then the whole list.
    const was = parcel(2, { state: "on", until: 1e6 });
    const list: HitList = {
      nr: 1,
      hits: [parcel(1), parcel(2, { state: "done", until: day.live.time })],
    };
    expect(about(events, "hit", "hits")).toEqual([
      { k: "hit", to: "ann", hit: was, what: "done" },
      { k: "hits", id: "ann", list },
    ]);
    expect(day.head.hits.ann).toEqual(list);
  });

  test("begun: only the news, and nobody is paid", () => {
    const { day, facts } = listed([parcel(1)]);
    facts.mockImplementation((hit) => (hit.text === 1 ? { ...FAR, x: 10, y: 5 } : FAR));
    const before = day.guest("ann").money;
    const events = day.goes();
    expect(about(events, "hit").map((e) => [e.to, e.what])).toEqual([["ann", "on"]]);
    expect([day.guest("ann").money, day.guest("ann").tally.hits]).toEqual([before, 0]);
    expect(day.head.hits.ann?.hits[0]).toMatchObject({ state: "on", until: day.live.time + 90 });
  });

  test("gone: there is another one for it, that nobody else is after", () => {
    const { day, facts, again, follow } = listed([car(1), car(2)]);
    day.head.hits.bo = { nr: 1, hits: [parcel(4)] };
    facts.mockImplementation((hit) => (hit.key === "hit:1" ? { ...FAR, fate: "gone" } : FAR));
    again.mockReturnValue(car(3));
    follow.mockImplementation((hit) => (hit.key === "hit:3" ? { ...hit, x: 77 } : hit));
    const events = day.goes();
    const [hit, v, known, dice] = again.mock.calls[0] ?? [];
    expect([hit, v, known]).toEqual([car(1), day.guest("ann"), [parcel(4), car(1), car(2)]]);
    day.throws = () => 500_000;
    expect(dice?.()).toBe(0.5);
    expect(day.head.hits.ann?.hits).toEqual([car(3, { x: 77 }), car(2)]);
    expect(kindsOf(about(events, "hit", "hits"))).toEqual(["hit", "hits"]);
    expect(about(events, "hit")[0]).toMatchObject({ hit: car(1), what: "gone" });
  });

  test("gone, and there is no room for another one: it looks again in a moment, and says nothing", () => {
    const { day, facts, again } = listed([car(1)]);
    facts.mockReturnValue({ ...FAR, fate: "gone" });
    expect(about(day.goes(), "hit", "hits")).toEqual([]);
    expect(day.head.hits.ann?.hits).toEqual([car(1)]);
    day.goes(3);
    expect(again).toHaveBeenCalledTimes(2);
  });

  test("a car that somebody drove away is told without a word about the job", () => {
    const { day, follow } = listed([car(1)]);
    follow.mockImplementation((hit) => (hit.key ? { ...hit, x: 55 } : hit));
    const events = day.goes();
    expect(about(events, "hit", "hits")).toEqual([
      { k: "hits", id: "ann", list: { nr: 1, hits: [car(1, { x: 55 })] } },
    ]);
  });

  test("that they fell, and who held up what, is forgotten after a look and not before", () => {
    const { day, facts } = listed([parcel(1)]);
    day.ticks = 3;
    const ann = day.guest("ann");
    const robbed = { by: ann, key: "0:1", most: true };
    ann.fell = true;
    day.live.robbed.push(robbed);
    day.goes(2);
    expect([ann.fell, day.live.robbed]).toEqual([true, [robbed]]);
    const seen: unknown[] = [];
    facts.mockImplementation((_hit, v) => {
      if (v !== ann) return FAR;
      seen.push([ann.fell, day.live.robbed.length]);
      // Another one while it looks: that is for the next time.
      day.live.robbed.push({ ...robbed, key: "0:2" });
      return FAR;
    });
    day.goes();
    expect(seen).toEqual([[true, 1]]);
    expect([ann.fell, day.live.robbed.map((r) => r.key)]).toEqual([false, ["0:2"]]);
  });
});
