/** What gets better for good: how much, what it costs, and that a save with nonsense in it does not open. */
import { describe, expect, test } from "vitest";
import { Health } from "../people/health";
import { OWN, SHARED } from "../shops/upids";
import {
  aidOf,
  holdsOf,
  noOwn,
  noShared,
  packOwn,
  priceOf,
  raised,
  readSteps,
  STEPS,
  showsFrom,
  UPS,
  unpackOwn,
  upgradesFor,
} from "./upgrades";

describe("upgrades", () => {
  test("have three steps, and every next one costs more", () => {
    for (const id of UPS) {
      const prices = [0, 1, 2].map((step) => priceOf(id, step) ?? 0);
      expect(prices, id).toEqual([...prices].sort((a, b) => a - b));
      expect(new Set(prices).size, id).toBe(STEPS);
      expect(priceOf(id, STEPS), id).toBeNull();
    }
  });

  test("are for sale one step at a time, and those of the team only when there is one", () => {
    const alone = upgradesFor(noOwn(), null);
    // Without days nobody minds how much is in your bag.
    expect(alone.map((g) => g.up?.id)).toEqual(OWN.filter((id) => id !== "bag"));
    const all = upgradesFor({ ...noOwn(), body: 1, vest: 3 }, { ...noShared(), cars: 2 });
    expect(all.map((g) => g.up?.id)).toEqual([...OWN, ...SHARED]);
    expect(all[0]).toMatchObject({ price: 5000, up: { step: 2, says: "You can take 50% more" } });
    expect(all[1]).toMatchObject({ theirs: true, up: { step: 3 } });
    expect(all[2]?.up?.says).toBe("Helps a friend up in 2 seconds");
    expect(all[3]?.up?.says).toBe("Hides cash under $5,000");
    expect(all[4]?.up?.says).toBe("Team: +30% for cars you sell");
  });

  test("cost nothing once there is no next step, and only those say that they have it", () => {
    const own = { body: 0, vest: 3, aid: 2, bag: 1 };
    const goods = upgradesFor(own, { cars: 3, jobs: 0, damage: 2 });
    expect(goods.map((g) => [g.up?.id, g.up?.step, g.price, g.theirs])).toEqual([
      ["body", 1, 1000, undefined],
      ["vest", 3, 0, true],
      ["aid", 3, 20_000, undefined],
      ["bag", 2, 5000, undefined],
      ["cars", 3, 0, true],
      ["jobs", 1, 1500, undefined],
      ["damage", 3, 10_000, undefined],
    ]);
  });

  test("make somebody take more, and their vest too", () => {
    /** What they have left of their health and their vest after so much. */
    const has = (much: number, body: number, vest: number, armour = 0) => {
      const h = new Health();
      Object.assign(h, { tough: holdsOf(body), thick: holdsOf(vest), armour });
      h.hurt(much);
      return [Math.round(h.health), Math.round(h.armour)];
    };
    expect(has(60, 0, 0)).toEqual([40, 0]);
    expect(has(60, 1, 0)).toEqual([52, 0]);
    expect(has(60, 3, 0)).toEqual([70, 0]);
    // The vest goes first, and what it cannot catch any more is for them.
    expect(has(60, 0, 0, 100)).toEqual([100, 40]);
    expect(has(60, 0, 3, 100)).toEqual([100, 70]);
    expect(has(250, 0, 3, 100)).toEqual([50, 0]);
    expect(has(250, 3, 3, 100)).toEqual([75, 0]);
    // A better vest does nothing for who has none.
    expect(has(60, 0, 3)).toEqual([40, 0]);
  });

  test("help faster and pay more, and nothing changes for who bought nothing", () => {
    expect([0, 1, 2, 3].map(aidOf)).toEqual([3, 2, 1.3, 0.7]);
    expect([0, 1, 2, 3].map(showsFrom)).toEqual([2000, 5000, 15_000, 40_000]);
    expect([0, 1, 2, 3].map((n) => raised(1000, n))).toEqual([1000, 1100, 1200, 1300]);
  });

  test("fit in one byte", () => {
    const full = { body: 3, vest: 3, aid: 3, bag: 3 };
    for (const own of [noOwn(), { ...noOwn(), body: 3, aid: 2 }, { ...noOwn(), bag: 3 }, full]) {
      expect(packOwn(own)).toBeLessThan(256);
      expect(unpackOwn(packOwn(own))).toEqual(own);
    }
  });

  test("are nothing in an older save, and a save with nonsense does not open", () => {
    expect(readSteps(undefined, noOwn())).toEqual(noOwn());
    // One that knows less than this version.
    expect(readSteps({ body: 2 }, noOwn())).toEqual({ body: 2, vest: 0, aid: 0, bag: 0 });
    for (const bad of [{ body: 4 }, { vest: -1 }, { aid: 0.5 }, { body: "1" }, null, 3]) {
      expect(() => readSteps(bad, noOwn()), JSON.stringify(bad)).toThrow();
    }
  });

  test("a save opens as forgiving as it always did, and the next one begins with nothing again", () => {
    const none = noOwn();
    // From a version that knows more than this one.
    expect(readSteps({ body: 2, wings: 3 }, none)).toEqual({ body: 2, vest: 0, aid: 0, bag: 0 });
    expect(none, "right after one who had something").toEqual(noOwn());
    expect(readSteps({ body: null }, none)).toEqual(noOwn());
    expect(readSteps([], none)).toEqual(noOwn());
  });
});
