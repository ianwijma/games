/** The three jobs that everybody has for themselves (row 50): which ones, when they are done, and what a save keeps. */
import { describe, expect, test } from "vitest";
import { Rng } from "../map/index";
import {
  A_DAY,
  aimed,
  aimOf,
  type Facts,
  goalOf,
  type Hit,
  isDone,
  KINDS,
  LIGHTS,
  lookAt,
  MOST_AIMS,
  newsOf,
  PAYS,
  paysOf,
  picksOf,
  readHits,
  saysOf,
  TEXTS,
  timeFor,
} from "./hitlist";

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
});

test("over water there is no clock, but it has to come by boat", () => {
  const [on, what] = lookAt(BOAT, 10, facts({ x: 1 }));
  expect(what).toBe("on");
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
  // Half way there does not count.
  expect(lookAt(on, 60, facts({ heat: 2 }))[1]).toBeNull();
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
