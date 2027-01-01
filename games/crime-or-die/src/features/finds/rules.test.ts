/**
 * What lies on the street and the bags with cash, on paper: a town with nothing in it but players and a pavement, so somebody can stand
 * exactly where it just counts. What is paid goes through the real `earn`. What the city itself puts down: `rules-city.test.ts`. What the
 * dice choose is in `play/weapons.test.ts`, and two players with a bag in a real city are in `bags.test.ts`.
 */
import { describe, expect, test } from "vitest";
import type { Guest } from "../../play/guest";
import { MOST_DROPPED } from "./rules";
import { paper } from "./testfinds";

/** As they are for a moment, and then as they were. */
function once<T extends object>(of: T, so: Partial<Record<keyof T, unknown>>, asks: () => unknown) {
  const was = { ...of };
  Object.assign(of, so);
  const said = asks();
  Object.assign(of, was);
  return said;
}

describe("what somebody drops", () => {
  test("lies there as they say, and is nothing special when they say no more", () => {
    const { supplies, comes } = paper();
    const ann = comes("ann", 0);
    supplies.drop("pistol", { x: 1, y: 2, h: 3 });
    supplies.drop("cash", { x: 4, y: 5, h: 6 }, { much: 70, shop: 8, of: ann, whose: "ann" });
    const plain = { much: 0, from: "", shop: 0 };
    expect(supplies.all).toEqual([
      { id: 1, what: "pistol", x: 1, y: 2, h: 3, ...plain },
      { id: 2, what: "cash", x: 4, y: 5, h: 6, from: "", much: 70, shop: 8, of: ann, whose: "ann" },
    ]);
  });

  test("gets the next number that nothing else has, and after two bytes it begins again at 1", () => {
    const { supplies, inner, cash, ids } = paper();
    expect([cash(0, 1), cash(0, 2), cash(0, 3)]).toEqual([1, 2, 3]);
    // The number of something that is gone does not come back at once.
    supplies.all.pop();
    expect(cash(0, 4)).toBe(4);
    inner.made = 65_533;
    expect([cash(0, 5), cash(0, 6)]).toEqual([65_534, 65_535]);
    // 1 and 2 still lie there.
    expect([cash(0, 7), cash(0, 8)]).toEqual([3, 5]);
    expect(ids()).toEqual([1, 2, 4, 65_534, 65_535, 3, 5]);
  });

  test("with one too many the one with the least in it goes, and of two the first. What the city put there does not count", () => {
    const { supplies, cash, ids } = paper();
    const own = {
      id: 900,
      what: "health",
      x: 0,
      y: 0,
      h: 0,
      much: 0,
      from: "1,1",
      shop: 0,
    } as const;
    supplies.all.push({ ...own }, { ...own, id: 901 });
    for (let k = 1; k <= MOST_DROPPED; k++) cash(0, k === 7 || k === 9 ? 5 : 100);
    expect(supplies.all).toHaveLength(MOST_DROPPED + 2);
    cash(0, 100);
    expect(supplies.all).toHaveLength(MOST_DROPPED + 2);
    expect([7, 9, 900, 901].map((id) => ids().includes(id))).toEqual([false, true, true, true]);
    cash(0, 100);
    expect([9, 900, 901].map((id) => ids().includes(id))).toEqual([false, true, true]);
    // The new one has the least.
    const before = ids();
    cash(0, 1);
    expect(ids()).toEqual(before);
    expect(MOST_DROPPED).toBe(40);
  });

  test("a gun counts for those forty too, and has nothing in it: so it goes, and every bag stays", () => {
    const { supplies, cash } = paper();
    for (let k = 1; k <= MOST_DROPPED; k++) cash(0, k);
    const bags = [...supplies.all];
    supplies.drop("pistol", { x: 0, y: 0, h: 0 });
    expect(supplies.all).toEqual(bags);
  });
});

describe("what somebody leaves behind", () => {
  test("two who fall in the same step each leave their own, and each can only be had once", () => {
    const { supplies, comes, leaves, news } = paper();
    const [ann, bob, cas] = [comes("ann", 0), comes("bob", 0), comes("cas", 0)];
    leaves(ann, 40.5);
    leaves(bob, 60);
    expect(supplies.bags.map((d) => [d.id, d.much, d.of === ann, d.of === bob, d.whose])).toEqual([
      [1, 40.5, true, false, "ann"],
      [2, 60, false, true, "bob"],
    ]);
    expect([2, 1, 2, 1].map((id) => supplies.grab(cas, id))).toEqual([true, true, false, false]);
    const paid = news().filter(([what]) => what === "earned");
    expect(paid).toEqual([
      ["earned", "cas", 60, true],
      ["earned", "cas", 40.5, true],
    ]);
  });

  test("in a shop it lies in there, on a deck it lies up there, and of a platform it ends up on the street", () => {
    const { supplies, comes, leaves } = paper((x, y) => ({ x: x + 5, y: y + 6 }));
    const ann = comes("ann", 1, 2);
    const lies = (so: Partial<Guest>, h = 0) => {
      supplies.all.length = 0;
      once(ann, so, () => once(ann.hero, { h }, () => leaves(ann, 10, 3, 4)));
      const [d] = supplies.all;
      return d && [d.x, d.y, d.h, d.shop];
    };
    expect(lies({})).toEqual([3, 4, 0, 0]);
    expect(lies({}, 3.66)).toEqual([3, 4, 3.66, 0]);
    expect(lies({ away: true, shop: 7 }, 4)).toEqual([3, 4, 4, 7]);
    expect(lies({ away: true }, -9)).toEqual([8, 10, 0, 0]);
  });

  test("without any cash there is no bag", () => {
    const { supplies, comes, leaves } = paper();
    const ann = comes("ann", 0);
    for (const much of [0, -3]) leaves(ann, much);
    expect(supplies.all).toEqual([]);
    leaves(ann, 0.5);
    expect(supplies.bags).toHaveLength(1);
  });
});

describe("the bags that somebody knows of", () => {
  test("are only those with cash, and theirs are the ones that they left, also after a save", () => {
    const { supplies, comes, cash } = paper();
    const [ann, bob] = [comes("ann", 0), comes("bob", 0)];
    supplies.drop("crate", { x: 0, y: 0, h: 0 }, { much: 90 });
    cash(1, 10, { of: ann, whose: "ann" }, 2);
    cash(3, 20, { whose: "bob" }, 4);
    cash(5, 30, {}, 6);
    expect(supplies.bags.map((d) => d.much)).toEqual([10, 20, 30]);
    const marks = (mine: boolean[]) => [
      { id: 2, x: 1, y: 2, much: 10, mine: mine[0] },
      { id: 3, x: 3, y: 4, much: 20, mine: mine[1] },
      { id: 4, x: 5, y: 6, much: 30, mine: mine[2] },
    ];
    expect(supplies.bagsFor(ann)).toEqual(marks([true, false, false]));
    expect(supplies.bagsFor(bob)).toEqual(marks([false, true, false]));
    expect(supplies.bagsFor(undefined)).toEqual(marks([false, false, false]));
  });

  test("who left the game and is back is somebody new, and knows their bag by its name", () => {
    const { supplies, comes, cash } = paper();
    const old = paper().comes("ann", 0);
    const [ann, bob] = [comes("ann", 0), comes("bob", 0)];
    cash(0, 10, { of: old, whose: "ann" });
    const isMine = (who: Guest) => supplies.bagsFor(who).map((b) => b.mine);
    expect([isMine(ann), isMine(bob)]).toEqual([[true], [false]]);
  });

  test("who plays alone has no name, and a bag of nobody is not theirs for that", () => {
    const { supplies, comes, cash } = paper();
    const me = comes(undefined, 0);
    cash(0, 10, { of: me });
    cash(0, 20);
    expect(supplies.bagsFor(me).map((b) => b.mine)).toEqual([true, false]);
  });
});

describe("walking over something", () => {
  test("whoever is first in the town has it, when they can use it, and only once", () => {
    const { supplies, comes, news, ids } = paper();
    const first = comes("ann", 0, 0, (what) => what !== "bullets");
    comes("bob", 0.5);
    supplies.drop("health", { x: 0.2, y: 0, h: 0 });
    supplies.drop("bullets", { x: 0.2, y: 0, h: 0 });
    supplies.drop("armour", { x: 9, y: 0, h: 0 });
    supplies.step();
    expect(news()).toEqual([
      ["has", "ann", "health"],
      ["has", "bob", "bullets"],
    ]);
    expect(ids()).toEqual([3]);
    supplies.step();
    expect(news()).toEqual([]);
    first.hero.x = 9;
    supplies.step();
    expect([news(), ids()]).toEqual([[["has", "ann", "armour"]], []]);
  });

  test("the first in the town has it, also when somebody else is closer", () => {
    const { supplies, comes, news } = paper();
    comes("ann", 0);
    comes("bob", 0.5);
    supplies.drop("health", { x: 0.4, y: 0, h: 0 });
    supplies.step();
    expect(news()).toEqual([["has", "ann", "health"]]);
  });

  test("things go in the order in which they came to lie there, whoever gets them", () => {
    const { supplies, comes, news } = paper();
    comes("ann", 0);
    comes("bob", 50);
    supplies.drop("health", { x: 50, y: 0, h: 0 });
    supplies.drop("armour", { x: 0, y: 0, h: 0 });
    supplies.step();
    expect(news()).toEqual([
      ["has", "bob", "health"],
      ["has", "ann", "armour"],
    ]);
  });

  test("what has money in it is paid to whoever has it, and a bag with cash stays", () => {
    const { supplies, comes, news, cash, ids } = paper();
    comes("ann", 50);
    comes("bob", 0);
    cash(0, 500);
    supplies.drop("crate", { x: 0.5, y: 0.25, h: 0 }, { much: 70 });
    supplies.drop("crate", { x: 0, y: 0, h: 0 }, { much: 1 });
    supplies.drop("crate", { x: 0, y: 0, h: 0 });
    supplies.step();
    expect(news()).toEqual([
      ...[
        ["has", "bob", "crate"],
        ["earned", "bob", 70, false],
        ["shown", 70, 0.5, 0.25],
      ],
      ...[
        ["has", "bob", "crate"],
        ["earned", "bob", 1, false],
        ["shown", 1, 0, 0],
      ],
      ["has", "bob", "crate"],
    ]);
    expect(ids()).toEqual([1]);
  });

  /** Everything that keeps somebody from what lies within reach, and what just does not. */
  const reach = (own: ReturnType<typeof paper>, who: Guest, far: number, has: () => unknown) => {
    const { hero } = who;
    const at = { x: hero.x, y: hero.y };
    for (const so of [{ car: {} }, { rides: {} }, { down: 0.01 }, { z: 0.51 }, { h: 1 }, { h: -1 }])
      expect(once(hero, so, has), JSON.stringify(so)).toBe(false);
    for (const so of [{ z: 0.5 }, { h: 0.99 }, { h: -0.99 }])
      expect(once(hero, so, has), JSON.stringify(so)).toBe(true);
    // The same deep down, where both are below the street.
    for (const d of own.supplies.all) d.h = -9;
    expect([once(hero, { h: -9 }, has), once(hero, { h: 9 }, has)]).toEqual([true, false]);
    for (const d of own.supplies.all) d.h = 0;
    for (const so of [{ shop: 4 }, { away: true }]) expect(once(who, so, has)).toBe(false);
    // Three, four and five, so both ways count.
    const off = (much: number) => ({ x: at.x + much * 0.6, y: at.y + much * 0.8 });
    expect([once(hero, off(far - 0.001), has), once(hero, off(far + 0.001), has)]).toEqual([
      ...[true, false],
    ]);
    // In a shop they are away from the street, and there it is fine.
    for (const d of own.supplies.all) d.shop = 4;
    expect(once(who, { shop: 4, away: true }, has)).toBe(true);
    expect([once(who, { shop: 5 }, has), has()]).toEqual([false, false]);
    for (const d of own.supplies.all) d.shop = 0;
  };

  test("only on foot, in the same place and close enough: 1.3 metres", () => {
    const own = paper();
    const ann = own.comes("ann", 10, 20);
    own.supplies.drop("health", { x: 10, y: 20, h: 0 });
    const [lies] = own.supplies.all;
    reach(own, ann, 1.3, () => {
      own.supplies.step();
      const has = own.news().length > 0;
      if (has && lies) own.supplies.all.push(lies);
      return has;
    });
  });

  test("a bag they can bend down for from 1.8 metres, and it is the closest one", () => {
    const own = paper();
    const { supplies, comes, cash } = own;
    const [ann, bob] = [comes("ann", 10, 20), comes("bob", 30)];
    supplies.drop("health", { x: 10, y: 20, h: 0 });
    expect(supplies.bagBy(ann)).toBeNull();
    const id = cash(10, 5, {}, 20);
    reach(own, ann, 1.8, () => supplies.bagBy(ann)?.id === id);
    supplies.all.length = 0;
    const [far, close, third] = [cash(31.5, 1), cash(29, 2), cash(30, 3, {}, 1.2)];
    expect(supplies.bagBy(ann)).toBeNull();
    expect(supplies.bagBy(bob)?.id).toBe(close);
    bob.hero.x = 31;
    expect(supplies.bagBy(bob)?.id).toBe(far);
    Object.assign(bob.hero, { x: 30, y: 1 });
    expect(supplies.bagBy(bob)?.id).toBe(third);
    // Just as far away: then the one that lies there longest.
    Object.assign(bob.hero, { x: 30.25, y: 0 });
    supplies.all.pop();
    expect(supplies.bagBy(bob)?.id).toBe(far);
  });
});

describe("picking up a bag", () => {
  test("what is in it goes to one of them, once", () => {
    const { supplies, comes, news, cash, ids } = paper();
    const [ann, bob] = [comes("ann", 0), comes("bob", 1)];
    const [one, two] = [cash(0.5, 100, {}, 0.25), cash(0, 30)];
    expect(supplies.grab(bob, one)).toBe(true);
    expect(supplies.grab(ann, one)).toBe(false);
    expect(supplies.grab(bob, one)).toBe(false);
    expect(news()).toEqual([
      ...[
        ["has", "bob", "cash"],
        ["earned", "bob", 100, true],
        ["shown", 100, 0.5, 0.25],
      ],
    ]);
    expect(ids()).toEqual([two]);
    expect(supplies.grab(ann, two)).toBe(true);
    expect(news()).toEqual([
      ...[
        ["has", "ann", "cash"],
        ["earned", "ann", 30, true],
        ["shown", 30, 0, 0],
      ],
    ]);
  });

  test("the town is behind on where they are, so from 4.3 metres it believes them. And nothing else goes by its number", () => {
    const { supplies, comes, news, cash, ids } = paper();
    const ann = comes("ann", 0);
    supplies.drop("health", { x: 0, y: 0, h: 0 });
    const [far, near] = [cash(4.301, 1), cash(4.299, 2)];
    expect([1, far, 77].map((id) => supplies.grab(ann, id))).toEqual([false, false, false]);
    expect(once(ann.hero, { down: 1 }, () => supplies.grab(ann, near))).toBe(false);
    expect([news(), ids()]).toEqual([[], [1, far, near]]);
    expect(supplies.grab(ann, near)).toBe(true);
  });

  test("who has no use for it leaves it there", () => {
    const { supplies, comes, news, cash, ids } = paper();
    const ann = comes("ann", 0, 0, () => false);
    const id = cash(0, 1);
    expect([supplies.grab(ann, id), news(), ids()]).toEqual([false, [], [id]]);
  });

  test("the police come for them too, as long as they are after whoever left it there", () => {
    const { supplies, comes, news, cash, heat, town } = paper();
    const [ann, bob, cas] = [comes("ann", 0), comes("bob", 0), comes("cas", 0)];
    const takes = (who: Guest, of: Guest | null | undefined) => {
      expect(supplies.grab(who, cash(0, 5, { ...(of !== undefined && { of }) }))).toBe(true);
      return news().map(([what, id]) => `${what} ${id}`);
    };
    const quiet = (who: string) => [`has ${who}`, `earned ${who}`, "shown 5"];
    heat.set(ann, 1);
    expect(takes(bob, ann)).toEqual(["has bob", "handed bob", "earned bob", "shown 5"]);
    // Their own bag, one of somebody they leave alone, and one of nobody.
    expect(takes(ann, ann)).toEqual(quiet("ann"));
    expect(takes(ann, cas)).toEqual(quiet("ann"));
    expect([takes(bob, null), takes(bob, undefined)]).toEqual([quiet("bob"), quiet("bob")]);
    // They lost the police. Or they left, with the police still after them.
    heat.set(ann, 0);
    expect(takes(bob, ann)).toEqual(quiet("bob"));
    heat.set(ann, 3);
    expect(takes(cas, ann)).toEqual(["has cas", "handed cas", "earned cas", "shown 5"]);
    (town.guests as Guest[]).splice(0, 1);
    expect(takes(bob, ann)).toEqual(quiet("bob"));
  });
});
