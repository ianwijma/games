/** The three jobs that everybody has for themselves (row 50): which ones, when they are done, and what a save keeps. */
import { describe, expect, test } from "vitest";
import { Rng } from "../../map/num";
import { aimed, aimOf, MOST_AIMS } from "../../play/aimed";
import {
  A_DAY,
  DOCKS,
  DROPS,
  type Facts,
  goalOf,
  isDone,
  LIGHTS,
  lookAt,
  newsOf,
  PAYS,
  PICKS,
  paysOf,
  picksOf,
  ROUTES,
  readHits,
  saysOf,
  TEXTS,
  timeFor,
} from "./rules";
import { type Hit, KINDS } from "./types";

const dice = (seed: number) => {
  const rng = new Rng(seed, 1);
  return () => rng.next();
};
const BASE = { text: 0, pays: 600, state: "open", until: 0 } as const;
const PARCEL: Hit = { ...BASE, kind: "parcel", x: 0, y: 0, to: [900, 0], seconds: 100 };
const BOAT: Hit = { ...BASE, kind: "boat", x: 0, y: 0, to: [900, 0] };
const WRECK: Hit = { ...BASE, kind: "wreck", x: 50, y: 0, name: "skarn", key: aimOf(2) };
const STORE: Hit = { ...BASE, kind: "store", x: 50, y: 0, name: "Bean There", key: "0:1:0" };
const ESCAPE: Hit = { ...BASE, kind: "escape", x: 0, y: 0 };
const SUPPLY: Hit = { ...BASE, kind: "supply", x: 0, y: 0, to: [900, 0], name: "High Court" };
const facts = (more: Partial<Facts> = {}): Facts => ({
  ...{ x: 400, y: 0, v: 0, high: false, boat: false, heat: 0, out: false, fate: "there" },
  ...more,
});

describe("which ones somebody gets", () => {
  test("three different kinds, and only what they can do", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 80; seed++) {
      const all = picksOf(() => true, dice(seed));
      expect(all.length).toBe(A_DAY);
      expect(new Set(all).size).toBe(A_DAY);
      for (const kind of all) seen.add(kind);
      // Without a gun nobody has to hold up a shop, and without police there is nobody to lose.
      const none = ["store", "escape", "supply"];
      const some = picksOf((k) => !none.includes(k), dice(seed));
      expect([...some].sort()).toEqual(["boat", "parcel", "wreck"]);
    }
    expect(seen.size).toBe(KINDS.length);
    // In a village without a pier there is always another parcel.
    expect(picksOf((k) => k === "parcel" || k === "wreck", dice(1)).length).toBe(A_DAY);
  });

  test("they pay $500 to $1,000, and more for a longer way", () => {
    for (const kind of KINDS) {
      const [least, most] = [paysOf(kind, -1), paysOf(kind, 9)];
      expect([least, most]).toEqual(PAYS[kind]);
      expect(least).toBeGreaterThanOrEqual(500);
      expect(most).toBeLessThanOrEqual(1000);
      expect(paysOf(kind, 0.37) % 10).toBe(0);
    }
    expect(timeFor(600)).toBeGreaterThan(60);
    expect(timeFor(2000)).toBeGreaterThan(timeFor(600));
  });

  test("all of its numbers", () => {
    expect(PAYS).toEqual({
      ...{ wreck: [500, 650], parcel: [500, 750], boat: [650, 900], store: [500, 600] },
      ...{ escape: [1000, 1000], supply: [700, 950] },
    });
    expect(ROUTES).toEqual({ parcel: [500, 1500], boat: [500, 2800], supply: [700, 2200] });
    expect([PICKS, DROPS, DOCKS, MOST_AIMS, A_DAY]).toEqual([3.5, 7, 16, 24, 3]);
    // In fives of a second: thirty of them to find a car, and then eleven metres in each.
    expect([0, 550, 577, 578, 1650].map(timeFor)).toEqual([30, 80, 80, 85, 180]);
    expect(paysOf("parcel", 0.5)).toBe(630);
  });
});

describe("a parcel", () => {
  test("you have to stop for it, and from then on the clock runs", () => {
    expect(lookAt(PARCEL, 10, facts())).toEqual([PARCEL, null]);
    expect(lookAt(PARCEL, 10, facts({ x: 2, v: 14 }))[1]).toBeNull();
    // From a bridge above it nobody can reach it.
    expect(lookAt(PARCEL, 10, facts({ x: 2, high: true }))[1]).toBeNull();
    const [on, what] = lookAt(PARCEL, 10, facts({ x: 2 }));
    expect(what).toBe("on");
    expect(on).toMatchObject({ state: "on", until: 110 });
    expect(goalOf(PARCEL)).toMatchObject({ x: 0, y: 0 });
    expect(goalOf(on)).toMatchObject({ x: 900, y: 0 });
    // Driving past the door is enough to throw it there.
    const [done, now] = lookAt(on, 90, facts({ x: 896, v: 25 }));
    expect(now).toBe("done");
    expect(done).toMatchObject({ state: "done", until: 90 });
    expect(goalOf(done)).toBeNull();
    expect(lookAt(done, 91, facts({ x: 896 }))).toEqual([done, null]);
  });

  test("too late, or on the ground: it lies where it was, and they can try again", () => {
    const [on] = lookAt(PARCEL, 10, facts({ x: 2 }));
    expect(lookAt(on, 110, facts())[1]).toBeNull();
    expect(lookAt(on, 110.2, facts())).toEqual([PARCEL, "late"]);
    expect(lookAt(on, 50, facts({ out: true }))).toEqual([PARCEL, "lost"]);
  });

  test("close enough is exactly so many metres, in every direction", () => {
    // Not at the corner of the map: there nobody sees which way is which.
    const there: Hit = { ...PARCEL, x: 100, y: 200, to: [900, -300] };
    const picks = (x: number, y: number, v = 0) => lookAt(there, 10, facts({ x, y, v }))[1];
    expect([picks(103.5, 200), picks(103.6, 200), picks(100, 196.5)]).toEqual(["on", null, "on"]);
    expect([picks(100, 200, 3), picks(100, 200, 3.1)]).toEqual(["on", null]);
    const [on] = lookAt(there, 10, facts({ x: 100, y: 200 }));
    const drops = (x: number, y: number) => lookAt(on, 20, facts({ x, y }))[1];
    expect([drops(906.9, -300), drops(907, -300), drops(900, -306.9)]).toEqual([
      ...["done", null, "done"],
    ]);
    const [sails] = lookAt({ ...BOAT, to: [900, -300] }, 10, facts({ x: 0 }));
    const docks = (x: number) => lookAt(sails, 20, facts({ x, y: -300, boat: true }))[1];
    expect([docks(915.9), docks(916)]).toEqual(["done", null]);
    // Whoever lies there picks nothing up.
    expect(lookAt(there, 10, facts({ x: 100, y: 200, out: true }))[1]).toBeNull();
  });
});

test("over water there is no clock, but it has to come by boat", () => {
  const [on, what] = lookAt(BOAT, 10, facts({ x: 1 }));
  expect([what, on.until]).toEqual(["on", 10]);
  expect(lookAt(on, 99_999, facts({ x: 700, boat: true }))[1]).toBeNull();
  expect(lookAt(on, 500, facts({ x: 899 }))[1]).toBeNull();
  expect(lookAt(on, 500, facts({ x: 888, boat: true, v: 9 }))[1]).toBe("done");
});

test("a car or a shop is done when it was you, and there is another one when it was not", () => {
  for (const hit of [WRECK, STORE]) {
    expect(lookAt(hit, 5, facts())).toEqual([hit, null]);
    expect(lookAt(hit, 5, facts({ fate: "mine" }))).toEqual([
      { ...hit, state: "done", until: 5 },
      "done",
    ]);
    expect(lookAt(hit, 5, facts({ fate: "gone" }))).toEqual([hit, "gone"]);
  }
});

test("an escape begins at four lights, and ends when nobody is after you any more", () => {
  expect(LIGHTS).toBe(4);
  expect(lookAt(ESCAPE, 5, facts({ heat: 3 }))[1]).toBeNull();
  const [on, what] = lookAt(ESCAPE, 5, facts({ heat: 4 }));
  expect(what).toBe("on");
  // Nobody begins one who lies on the ground.
  expect(lookAt(ESCAPE, 5, facts({ heat: 4, out: true }))[1]).toBeNull();
  // Half way there does not count, and one light is still one.
  expect(lookAt(on, 60, facts({ heat: 2 }))[1]).toBeNull();
  expect(lookAt(on, 60, facts({ heat: 1 }))[1]).toBeNull();
  expect(lookAt(on, 60, facts({ heat: 0 }))[1]).toBe("done");
  // In the hospital nobody is after you either.
  expect(lookAt(on, 60, facts({ heat: 0, out: true }))).toEqual([ESCAPE, "lost"]);
});

describe("what a coffee shop sells", () => {
  test("goes there without a clock, and only without any police (L1)", () => {
    // Nobody hands it to somebody they are after.
    expect(lookAt(SUPPLY, 10, facts({ x: 1, heat: 1 }))).toEqual([SUPPLY, null]);
    const [on, what] = lookAt(SUPPLY, 10, facts({ x: 1 }));
    expect(what).toBe("on");
    expect(goalOf(on)).toMatchObject({ x: 900, name: "High Court" });
    expect(lookAt(on, 99_999, facts())[1]).toBeNull();
    expect(lookAt(on, 500, facts({ x: 898 }))[1]).toBe("done");
    // With the first light it is gone, and it lies where it was.
    expect(lookAt(on, 500, facts({ heat: 1 }))).toEqual([SUPPLY, "heat"]);
    expect(lookAt(on, 500, facts({ x: 898, heat: 1 }))[1]).toBe("heat");
    expect(newsOf(SUPPLY, "heat")?.title).toBe("You threw the coffee away");
    // For any other job that makes no difference.
    const [parcel] = lookAt(PARCEL, 10, facts({ x: 1 }));
    expect(lookAt(parcel, 20, facts({ heat: 3 }))[1]).toBeNull();
  });
});

test("the cars have a badge that nothing else has", () => {
  expect([0, 7, MOST_AIMS - 1].map((n) => aimed(aimOf(n)))).toEqual([0, 7, MOST_AIMS - 1]);
  for (const from of ["", "own:1", "wanted:1", "hit:", "hit:999", "xhit:1"]) {
    expect(aimed(from), from).toBe(-1);
  }
});

test("every job has words of its own, also for what becomes of it", () => {
  for (const hit of [PARCEL, BOAT, WRECK, STORE, ESCAPE, SUPPLY]) {
    const said = Array.from({ length: TEXTS[hit.kind] }, (_, text) => saysOf({ ...hit, text }));
    expect(new Set(said.map((s) => s.about)).size).toBe(TEXTS[hit.kind]);
    for (const { title, about } of said) {
      expect(title.length).toBeGreaterThan(5);
      expect(title.length, title).toBeLessThan(48);
      expect(about.length, about).toBeLessThan(80);
    }
    expect(newsOf(hit, "done")?.title).toBe("Job done: $600");
    expect(newsOf(hit, "on")).toBeNull();
  }
  expect(saysOf(WRECK).title).toContain("Skarn");
  expect(newsOf(PARCEL, "late")?.title).toBe("Too late for the cake");
});

test("what each is called, where it is, and what they hear of it", () => {
  const all = [PARCEL, BOAT, WRECK, STORE, ESCAPE, SUPPLY];
  expect(all.map((hit) => saysOf(hit).title)).toEqual([
    ...["A wedding cake, in time", "A goldfish, by boat", "Wreck Parker Badly's Skarn"],
    ...["Hold up Bean There", "Lose four police lights", "Forty kilos of “coffee” for High Court"],
  ]);
  expect(all.map(goalOf)).toEqual([
    { x: 0, y: 0, name: "Pick up the cake" },
    { x: 0, y: 0, name: "Pick up the goldfish" },
    { x: 50, y: 0, name: "The Skarn" },
    { x: 50, y: 0, name: "Bean There" },
    null,
    { x: 0, y: 0, name: "Pick up the coffee" },
  ]);
  // On the way. A boat goes over the water, so nobody has to follow a street.
  const on = { state: "on" } as const;
  expect([PARCEL, BOAT, SUPPLY].map((hit) => goalOf({ ...hit, ...on }))).toEqual([
    { x: 900, y: 0, name: "Drop it here" },
    { x: 900, y: 0, name: "Drop it here", sea: true },
    { x: 900, y: 0, name: "High Court" },
  ]);
  expect(goalOf({ ...WRECK, ...on })).toEqual({ x: 50, y: 0, name: "The Skarn" });

  const again = "It is back where it was. You can try again";
  const another = "There is another job on your list";
  expect(newsOf({ ...WRECK, pays: 1600 }, "done")).toEqual({
    ...{ title: "Job done: $1,600", about: "Wreck Parker Badly's Skarn" },
  });
  expect(newsOf(PARCEL, "late")).toEqual({ title: "Too late for the cake", about: again });
  expect(newsOf(BOAT, "lost")).toEqual({ title: "You lost the goldfish", about: again });
  expect(newsOf(ESCAPE, "lost")).toEqual({
    ...{ title: "They were faster", about: "Four lights again, and then away" },
  });
  expect(newsOf(STORE, "gone")).toEqual({ title: "Bean There is closed", about: another });
  expect(newsOf(WRECK, "gone")).toEqual({ title: "Somebody else got that car", about: another });
});

describe("a save", () => {
  const list = { nr: 3, hits: [PARCEL, { ...WRECK, colour: [1, 2, 3] as const }, STORE] };
  const copy = (v: unknown) => JSON.parse(JSON.stringify(v));

  test("keeps them, and what somebody was in the middle of begins again", () => {
    const [on] = lookAt(PARCEL, 10, facts({ x: 2 }));
    const [done] = lookAt(STORE, 20, facts({ fate: "mine" }));
    const read = readHits(copy({ ...list, hits: [on, list.hits[1], done] }));
    expect(read).toEqual({ nr: 3, hits: [PARCEL, list.hits[1], done] });
    expect(isDone(read)).toBe(false);
  });

  test("a car that this version does not know: then there is another list", () => {
    const old = { ...WRECK, name: "horse and cart" };
    expect(readHits(copy({ ...list, hits: [old] }))).toEqual({ nr: 0, hits: [] });
  });

  test("takes what just fits, and refuses what just does not", () => {
    const one = (more: object) => () => readHits({ nr: 1, hits: [{ ...WRECK, ...more }] });
    const many = (n: number) => () => readHits({ nr: 0, hits: Array(n).fill(PARCEL) });
    for (const fits of [
      many(12),
      one({ key: "x".repeat(90) }),
      one({ x: 999_999_999, y: -999_999_999, pays: 0, text: 0 }),
      // What has no clock has none, whatever it says.
      one({ seconds: "all day" }),
    ]) {
      expect(fits).not.toThrow();
    }
    expect(readHits({ nr: 1, hits: [{ ...WRECK, seconds: "all day" }] }).hits[0]).toEqual(WRECK);
    for (const bad of [
      many(13),
      () => readHits({ nr: 1.5, hits: [] }),
      () => readHits({ nr: 1, hits: { length: 0 } }),
      one({ key: "x".repeat(91) }),
      one({ key: 7 }),
      ...["x", "y", "pays", "until", "text"].map((field) => one({ [field]: null })),
      one({ x: 1e9 }),
      one({ y: -1e9 }),
      one({ text: 0.5 }),
      one({ text: -1 }),
      one({ to: [null, 1] }),
      one({ to: [1, null] }),
      ...[0, 1, 2].map((n) => one({ colour: [1, 2, 3].map((v, k) => (k === n ? null : v)) })),
    ]) {
      expect(bad).toThrow();
    }
  });

  test("nothing else gets in", () => {
    for (const bad of [
      null,
      { nr: -1, hits: [] },
      { nr: 1, hits: "all" },
      { nr: 1, hits: [{ ...PARCEL, kind: "nap" }] },
      { nr: 1, hits: [{ ...PARCEL, x: "here" }] },
      { nr: 1, hits: [{ ...PARCEL, to: [1, null] }] },
      { nr: 1, hits: [{ ...PARCEL, pays: -5 }] },
      { nr: 1, hits: [{ ...STORE, name: "x".repeat(200) }] },
      { nr: 1, hits: Array(40).fill(PARCEL) },
    ]) {
      expect(() => readHits(bad), JSON.stringify(bad)?.slice(0, 60)).toThrow();
    }
  });
});
