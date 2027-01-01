/** Who did best and worst on a day, and what everybody is remembered by when it is all over. */
import { describe, expect, test } from "vitest";
import type { Row } from "../../play/run";
import { noTally } from "../../room/run";
import { type Award, best, highlights, worst } from "./rules";

const row = (id: string, more: Partial<Row>): Row => {
  return { id, name: id.toUpperCase(), ...noTally(), ...more };
};
const says = (all: readonly Award[]) => all.map((a) => `${a.title}: ${a.who} ${a.value}`);

describe("the prizes of a day", () => {
  test("nobody gets one for nothing, and without anybody there is none", () => {
    expect([...best([row("ann", {})]), ...worst([row("ann", {})])]).toEqual([]);
    expect([best([]), worst([])]).toEqual([[], []]);
    const rows = [row("ann", { lost: 640, crashes: 1 }), row("bo", { haul: 2900 })];
    expect(best(rows)).toEqual([{ title: "Biggest haul", who: "BO", id: "bo", value: "$2,900" }]);
    expect(says(worst(rows))).toEqual(["Most money lost: ANN $640", "Worst driver: ANN 1 crash"]);
  });

  test("each says how much it was, in this order", () => {
    const proud = { haul: 2900, earned: 12_000, combo: 175, jump: 23, hits: 2 };
    const ashamed = { lost: 1250, crashes: 12, downs: 2, arrests: 3 };
    const rows = [row("ann", { ...proud, ...ashamed })];
    expect(says(best(rows))).toEqual([
      "Biggest haul: ANN $2,900",
      "Earned most: ANN $12,000",
      "Best combo: ANN ×1.75",
      "Longest jump: ANN 2.3 s",
      "Ran most errands: ANN 2 jobs",
    ]);
    expect(says(worst(rows))).toEqual([
      "Most money lost: ANN $1,250",
      "Worst driver: ANN 12 crashes",
      "On the ground: ANN 2 times",
      "Friend of the police: ANN 3 arrests",
    ]);
    const once = [row("ann", { hits: 1, crashes: 1, downs: 1, arrests: 1 })];
    const values = [...best(once), ...worst(once)].map((a) => a.value);
    expect(values).toEqual(["1 job", "1 crash", "1 time", "1 arrest"]);
  });

  test("goes to who has the most of it, and to the first one when two have as much", () => {
    const rows = [
      row("ann", { earned: 10, downs: 4 }),
      row("bo", { earned: 30, downs: 4 }),
      row("cy", { earned: 20, downs: 1 }),
    ];
    expect([...best(rows), ...worst(rows)].map((a) => a.id)).toEqual(["bo", "ann"]);
    // The report shows the same rows in their own order.
    expect(rows.map((r) => r.id)).toEqual(["ann", "bo", "cy"]);
  });
});

describe("the highlight of everybody at the end", () => {
  test("is what they did most, compared with all of them", () => {
    const rows = [
      row("ann", { earned: 9000, haul: 2000, crashes: 2 }),
      row("bo", { earned: 1000, haul: 1900, crashes: 12 }),
      row("cy", {}),
    ];
    // Who did nothing at all is remembered by what they earned.
    expect(says(highlights(rows))).toEqual([
      "Earned most: ANN $9,000",
      "Worst driver: BO 12 crashes",
      "Earned most: CY $0",
    ]);
    expect(highlights(rows).map((a) => a.id)).toEqual(["ann", "bo", "cy"]);
  });

  test("a single job that nobody else did says more than the most money", () => {
    const rows = [row("ann", { earned: 6000, hits: 1 }), row("bo", { earned: 4000 })];
    expect(says(highlights(rows))).toEqual([
      "Ran most errands: ANN 1 job",
      "Earned most: BO $4,000",
    ]);
  });

  test("who did all of everything alone has the first of them", () => {
    const all = { haul: 500, earned: 900, combo: 150, jump: 9, hits: 1, lost: 5, arrests: 2 };
    expect(says(highlights([row("ann", all)]))).toEqual(["Biggest haul: ANN $500"]);
    expect(highlights([])).toEqual([]);
  });
});
