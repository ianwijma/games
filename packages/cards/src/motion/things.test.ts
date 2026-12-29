/** What lies on a table, and which way it goes when. */
import { expect, test } from "vitest";
import { type Move, type Spot, still } from "./move";
import { begun, createThings, endOf } from "./things";

/** Straight from here to there, in this many seconds, with a tap at the end. */
const goes = (from: Spot, to: Spot, lasts = 1): Move => ({
  ...{ lasts, there: lasts, ends: to },
  at(s) {
    const part = Math.min(1, Math.max(0, s / lasts));
    const pose = still(from).at(0);
    return { ...pose, x: from.x + (to.x - from.x) * part, z: from.z + (to.z - from.z) * part };
  },
  hits: [{ what: "land", after: lasts, loud: 1 }],
});
const [A, B, C]: Spot[] = [
  { x: 0, z: 0 },
  { x: 10, z: 0 },
  { x: 10, z: 20 },
] as [Spot, Spot, Spot];

test("it is there from its first move on, and goes from move to move", () => {
  const things = createThings<"card" | "chip">();
  const card = things.add("card", 7, 5, goes(A as Spot, B as Spot));
  card.track.push({ at: 8, move: goes(B as Spot, C as Spot, 2) });
  expect(things.at(4.9)).toEqual([]);
  const where = (now: number) => {
    const [piece] = things.at(now);
    return [piece?.pose.x, piece?.pose.z];
  };
  expect(where(5.5)).toEqual([5, 0]);
  // Between two moves it lies where the first one ends.
  expect(where(7.5)).toEqual([10, 0]);
  expect(where(9)).toEqual([10, 10]);
  expect(where(99)).toEqual([10, 20]);
  expect(endOf(card)).toEqual(C);
  expect(things.at(9)[0]).toMatchObject({ kind: "card", face: 7, id: card.id });
});

test("everything has a name of its own, also after others went", () => {
  const things = createThings();
  const names = [1, 2, 3].map(() => things.add("chip", 5, 0, still(A as Spot)).id);
  things.clear();
  names.push(things.add("chip", 5, 0, still(A as Spot)).id);
  expect(new Set(names).size).toBe(4);
});

test("every sound is heard once, however the time is cut, and where it was", () => {
  const things = createThings();
  things.add("card", 1, 0, goes(A as Spot, B as Spot));
  things.add("card", 2, 0.5, goes(A as Spot, A as Spot));
  const heard = [];
  for (let k = 0; k < 40; k++) heard.push(...things.heard(k * 0.1, (k + 1) * 0.1));
  expect(heard.map((h) => [h.what, h.x])).toEqual([
    ["land", 10],
    ["land", 0],
  ]);
});

test("what is gone is not seen any more, and forgotten a while later", () => {
  const things = createThings();
  const card = things.add("card", 1, 0, still(A as Spot));
  card.gone = 3;
  expect(things.at(2.9)).toHaveLength(1);
  expect(things.at(3)).toHaveLength(0);
  things.forget(3.5);
  expect(things.all()).toHaveLength(1);
  things.forget(4.5);
  expect(things.all()).toHaveLength(0);
});

test("settled: all of it lies where it was going, without a sound, and what leaves has left", () => {
  const things = createThings();
  const stays = things.add("card", 1, 0, goes(A as Spot, B as Spot));
  stays.track.push({ at: 5, move: goes(B as Spot, C as Spot) });
  things.add("card", 2, 0, still(A as Spot)).gone = 9;
  things.settle(1);
  expect(things.at(1).map((p) => [p.face, p.pose.x, p.pose.z])).toEqual([[1, 10, 20]]);
  expect(things.heard(0, 100)).toEqual([]);
});

test("the last one that has begun", () => {
  const all = [{ at: 1 }, { at: 2 }, { at: 2 }, { at: 5 }];
  expect([0, 1, 2, 4.9, 5, 9].map((now) => begun(all, now))).toEqual([-1, 0, 2, 2, 3, 3]);
});
