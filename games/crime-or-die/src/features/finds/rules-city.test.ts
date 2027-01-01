/** What the city itself puts down on the street. See `rules.test.ts`. */
import { describe, expect, test } from "vitest";
import type { Drop } from "../../play/drop";
import type { Guest } from "../../play/guest";
import { paper, type Spot } from "./testfinds";

/** A metre further is a pavement, so in half of the parts of the city something lies. */
const ASIDE = (x: number, y: number) => ({ x: x + 1, y });

describe("what the city puts down", () => {
  /** All that belongs within so many metres of one of them, in the order in which it comes. */
  const around = ({ inner, town }: ReturnType<typeof paper>, far: number) => {
    const all = new Map<string, Omit<Drop, "id">>();
    const off = (d: Spot, { hero }: Guest) => Math.hypot(hero.x - d.x, hero.y - d.y);
    for (const { hero } of town.guests) {
      const [i, j] = [Math.round(hero.x / 80), Math.round(hero.y / 80)];
      for (let k = 0; k < 121; k++) {
        const own = inner.partOf(i + Math.floor(k / 11) - 5, j + (k % 11) - 5);
        if (own && town.guests.some((g) => off(own, g) < far)) all.set(own.from, own);
      }
    }
    return [...all.values()];
  };

  test("lies round each of them at the first step, in the same order every time", () => {
    const own = paper(ASIDE);
    own.comes("ann", 40, 60, () => false);
    own.comes("bob", 1000, -700, () => false);
    // Beside the first one: what lies round both of them comes once.
    own.comes("cas", 70, 90, () => false);
    own.supplies.step();
    const there = around(own, 120);
    expect(there.length).toBeGreaterThan(5);
    expect(own.supplies.all).toEqual(there.map((d, k) => ({ ...d, id: k + 1 })));
    expect(new Set(there.map((d) => Math.sign(d.y + 300))).size).toBe(2);
  });

  test("is the same in a city that is made again, and other things lie in another city. Also when both are there at once", () => {
    const towns = ["a city", "another one", "a city"].map((root) => paper(ASIDE, root));
    for (const { comes, town } of towns) {
      comes("ann", 40, 60, () => false);
      // Right after the clock began, too.
      town.now = 0.2;
    }
    // One after the other in every step, as in a room that begins again while the old one is still there.
    for (const { supplies } of towns) supplies.step();
    const [first, other, again] = towns.map(({ supplies }) => supplies.all);
    expect(first?.length).toBeGreaterThan(2);
    expect(again).toEqual(first);
    expect(other?.length).toBeGreaterThan(2);
    expect(other).not.toEqual(first);
  });

  test("is looked at again after half a second, and nothing comes twice", () => {
    const own = paper(ASIDE);
    const { supplies, town, comes, ids } = own;
    const ann = comes("ann", 40, 60, () => false);
    supplies.step();
    const before = [...supplies.all];
    // Everything is still within 220 metres, and there is more in front of them.
    ann.hero.x = 130;
    town.now += 0.5;
    supplies.step();
    expect(supplies.all).toEqual(before);
    town.now += 0.01;
    supplies.step();
    expect(supplies.all.slice(0, before.length)).toEqual(before);
    expect(supplies.all.length).toBeGreaterThan(before.length);
    expect(new Set(supplies.all.map((d) => d.from)).size).toBe(supplies.all.length);
    expect(new Set(ids()).size).toBe(supplies.all.length);
    // The next look is half a second after this one.
    ann.hero.x = 360;
    town.now += 0.4;
    const now = [...supplies.all];
    supplies.step();
    expect(supplies.all).toEqual(now);
  });

  /** Every part of the city has its thing at one spot. */
  const at = (x: number, y: number) => paper(() => ({ x, y }));
  test("comes from 120 metres, and stays until the closest of them is further than 220", () => {
    const own = at(0, 0);
    const { supplies, town, comes, cash } = own;
    const sees = () => {
      town.now += 1;
      supplies.step();
      return supplies.all.some((d) => d.from !== "");
    };
    const [ann, bob] = [comes("ann", 0, 120, () => false), comes("bob", 900, 0, () => false)];
    expect(sees()).toBe(false);
    ann.hero.y = 119.99;
    expect(sees()).toBe(true);
    Object.assign(ann.hero, { x: 132, y: 176 });
    expect(sees()).toBe(true);
    ann.hero.y = 176.1;
    bob.hero.x = 219;
    expect(sees()).toBe(true);
    bob.hero.x = 220.1;
    cash(0, 5);
    expect(sees()).toBe(false);
    // What somebody dropped stays, however far away they are.
    expect(supplies.all.map((d) => d.much)).toEqual([5]);
  });

  test("is gone for three minutes where somebody took it, and that goes along in a save", () => {
    const own = paper(ASIDE);
    const { supplies, town, comes } = own;
    const ann = comes("ann", 40, 60, () => false);
    supplies.step();
    const first = supplies.all[0] as Drop;
    const second = supplies.all[1] as Drop;
    expect(supplies.away()).toEqual([]);
    const takes = ann.takes;
    Object.assign(ann, { takes: () => true });
    // Something that somebody dropped is of no part of the city.
    supplies.drop("bullets", { x: 40, y: 60, h: 0 });
    supplies.step();
    expect(supplies.away()).toEqual([]);
    Object.assign(ann.hero, { x: first.x, y: first.y });
    supplies.step();
    expect(supplies.away()).toEqual([[first.from, 180]]);
    town.now += 10;
    Object.assign(ann.hero, { x: second.x, y: second.y });
    supplies.step();
    expect(supplies.away()).toEqual([
      [first.from, 170],
      [second.from, 180],
    ]);
    // In another town, over the same city and at the same moment, nobody took anything.
    const other = paper(ASIDE);
    other.comes("ann", 40, 60, () => false);
    other.supplies.step();
    expect(other.supplies.away()).toEqual([]);
    expect(other.supplies.all.slice(0, 2)).toEqual([first, second]);

    Object.assign(ann, { takes });
    Object.assign(ann.hero, { x: 40, y: 60 });
    const lies = (d: Drop) => supplies.all.some((o) => o.from === d.from);
    town.now += 169;
    supplies.step();
    expect([lies(first), lies(second)]).toEqual([false, false]);
    town.now += 1;
    supplies.step();
    expect([lies(first), lies(second), supplies.away()]).toEqual([
      true,
      false,
      [[second.from, 10]],
    ]);

    const late = paper(ASIDE);
    late.town.now = 7;
    late.comes("ann", 40, 60, () => false);
    late.supplies.keepAway([
      [first.from, 3],
      [second.from, 1],
    ]);
    expect(late.supplies.away()).toEqual([
      [first.from, 3],
      [second.from, 1],
    ]);
    const back = () => {
      late.supplies.step();
      return [first, second].map((d) => late.supplies.all.some((o) => o.from === d.from));
    };
    expect(back()).toEqual([false, false]);
    late.town.now = 8;
    expect(back()).toEqual([false, true]);
    late.town.now = 10;
    expect(back()).toEqual([true, true]);
  });

  test("who stands on a spot of it has it in the very first step", () => {
    const { supplies, comes, inner, news } = paper(ASIDE);
    const spot = [0, 1, 2, 3].map((i) => inner.partOf(i, 0)).find((d) => d !== null);
    if (!spot) throw new Error("Nothing lies there");
    comes("ann", spot.x, spot.y);
    supplies.step();
    expect(news()[0]).toEqual(["has", "ann", spot.what]);
    expect(supplies.away()).toEqual([[spot.from, 180]]);
  });

  test("what is taken a second time keeps its place in the save", () => {
    const { supplies, town, comes } = paper(ASIDE);
    const ann = comes("ann", 40, 60, () => false);
    supplies.step();
    const [first, second] = [...supplies.all] as [Drop, Drop];
    Object.assign(ann, { takes: () => true });
    for (const [d, after] of [
      [first, 0],
      [second, 10],
      [first, 171],
    ] as const) {
      town.now += after;
      Object.assign(ann.hero, { x: d.x, y: d.y });
      supplies.step();
    }
    expect(supplies.away()).toEqual([
      [first.from, 180],
      [second.from, 9],
    ]);
  });

  test("leaves room for something else where nothing of it ever lies", () => {
    const own = paper(ASIDE);
    const { supplies, inner } = own;
    let free = 0;
    for (let k = 0; k < 400; k++) {
      const [x, y] = [(k % 20) * 27.3 - 260, Math.floor(k / 20) * 27.3 - 260];
      const [i, j] = [Math.floor(x / 80), Math.floor(y / 80)];
      // Two parts to each side, and the rule looks at one: what lies further cannot be this close.
      const near = Array.from({ length: 25 }, (_, n) =>
        inner.partOf(i + (n % 5) - 2, j + Math.floor(n / 5) - 2),
      ).filter((d) => d && Math.hypot(d.x - x, d.y - y) < 30);
      expect(supplies.isFree(x, y, 30), `${x} ${y}`).toBe(near.length === 0);
      if (near.length === 0) free++;
    }
    expect(free).toBeGreaterThan(50);
    expect(free).toBeLessThan(350);
    const one = at(3, 4).supplies;
    expect([one.isFree(0, 0, 5), one.isFree(0, 0, 5.01)]).toEqual([true, false]);
  });
});
