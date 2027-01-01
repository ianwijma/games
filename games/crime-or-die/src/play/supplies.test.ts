/**
 * What lies on the street and the bags with cash, on paper: a town with nothing in it but players and a pavement, so somebody can stand
 * exactly where it just counts. What is paid goes through the real `earn`. What the dice choose is in `weapons.test.ts`, and two players
 * with a bag in a real city are in `room/bags.test.ts`.
 */
import { describe, expect, test } from "vitest";
import type { Find } from "../shops/finds";
import type { Drop } from "./drop";
import type { Guest, Hero } from "./guest";
import { MOST_DROPPED, Supplies } from "./supplies";
import type { Town } from "./town";
import { earn, leaveBag } from "./town/guests";

type Spot = { x: number; y: number };
/** No street anywhere: the pavement is where the dice said, and then nothing lies there. */
const NOWHERE = (x: number, y: number) => ({ x, y });
/** A metre further is a pavement, so in half of the parts of the city something lies. */
const ASIDE = (x: number, y: number) => ({ x: x + 1, y });

function paper(pavement: (x: number, y: number) => Spot = NOWHERE, root = "a city") {
  /** What everybody was told, in that order. */
  const told: unknown[][] = [];
  const heat = new Map<Guest, number>();
  const guests: Guest[] = [];
  const town = {
    ...{ now: 100, guests, flow: { city: { root } }, ground: { pavement } },
    earn: (who: Guest, much: number, x: number, y: number, found?: boolean) =>
      earn(town, who, much, x, y, found),
    show: ({ size, x, y }: { size: number } & Spot) => told.push(["shown", size, x, y]),
    police: {
      fileOf: (who: Guest) => ({ heat: heat.get(who) ?? 0 }),
      handed: (who: Guest) => told.push(["handed", who.id]),
    },
  } as unknown as Town;
  const supplies = new Supplies(town);
  Object.assign(town, { supplies });
  /** They put down so much there, or lose it. */
  const leaves = (who: Guest, much: number, x = who.hero.x, y = who.hero.y) =>
    leaveBag(town, who, much, x, y);
  /** Somebody comes in there. `uses`: what they have a use for. */
  const comes = (id: string | undefined, x: number, y = 0, uses = (_: Find) => true) => {
    const hero = { x, y, h: 0, z: 0, down: 0, car: null, rides: null } as unknown as Hero;
    const guest = {
      ...{ hero, away: false, shop: 0, ...(id !== undefined && { id }) },
      takes({ what }: Drop) {
        if (!uses(what)) return false;
        told.push(["has", id, what]);
        return true;
      },
      earned: (much: number, found?: boolean) => told.push(["earned", id, much, found]),
    } as unknown as Guest;
    guests.push(guest);
    return guest;
  };
  const inner = supplies as unknown as {
    made: number;
    partOf(i: number, j: number): Omit<Drop, "id"> | null;
  };
  const ids = () => supplies.all.map((d) => d.id);
  /** What everybody was told since the last time. */
  const news = () => told.splice(0);
  const cash = (x: number, much: number, more: Partial<Drop> = {}, y = 0, h = 0) => {
    supplies.drop("cash", { x, y, h }, { much, ...more });
    return supplies.all.at(-1)?.id ?? 0;
  };
  return { town, supplies, comes, heat, inner, ids, news, cash, leaves };
}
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
