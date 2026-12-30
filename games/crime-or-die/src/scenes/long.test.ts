/** The long scenes, in short: bots are the same twice, looking changes nothing, and every rule of `always.ts` sees its break. */
import { expect, test, vi } from "vitest";
import { ALL } from "./all";
import { type Break, guarded, issueOf, wrongIn, wrongInSave } from "./always";
import { BOTS, Bot, diceOf } from "./bots";
import * as door from "./door";
import { EMPTY, PLAIN, play, type Scene, Stage } from "./kit";
import { counter, LONGS, type Long, markOf, playLong } from "./long";
import type { Plain } from "./snap";

vi.setConfig({ testTimeout: 60_000 });

const WORLD = { ...PLAIN, ...EMPTY };
/** Two seconds with a bot. */
const shortly = (seed: number): Long => ({
  name: "bots/short",
  players: 1,
  warm: true,
  world: WORLD,
  *play(on, own) {
    const bot = new Bot(on, own, 0, seed);
    for (let s = 0; s < 2; s++) {
      on.run(1, () => bot.step());
      yield;
    }
  },
});

test("a bot does the same twice, and another seed does something else", async () => {
  // With a save that is tried halfway, and one at the end.
  const savedAgain = vi.fn(door.savedAgain);
  const one = await playLong(shortly(1), { saves: 2, through: { ...door, savedAgain } });
  expect(savedAgain).toHaveBeenCalledTimes(2);
  expect(one).toMatchObject({ breaks: [], scene: "bots/short" });
  expect(one.failed).toBeUndefined();
  expect(one.marks.map(([step]) => step)).toEqual([60, 120, 180, 180]);
  // Also when nobody looks at the rules, and no save is tried.
  expect(await playLong(shortly(1), { looks: false })).toEqual(one);
  const other = await playLong(shortly(2));
  expect(other.marks[0]).toEqual(one.marks[0]);
  expect(other.marks.at(-1)).not.toEqual(one.marks.at(-1));

  // One fingerprint in full: until there it is the same, and then it stops.
  const asked = await playLong(shortly(1), { asks: 1 });
  expect(asked.marks).toEqual(one.marks.slice(0, 2));
  expect(markOf(asked.print as Plain)).toBe(one.marks[1]?.[1]);
});

test("a base that lacks something says what", async () => {
  const { deepInWall: _, ...through } = door;
  expect(await playLong(shortly(1), { through })).toMatchObject({ lacks: "deepInWall" });
});

test("dice give numbers from 0 to 1, and all kinds of them", () => {
  const dice = diceOf(7);
  const all = Array.from({ length: 2000 }, dice);
  expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...all)).toBeLessThan(1);
  expect(new Set(all.map((v) => Math.floor(v * 10))).size).toBe(10);
});

test("the order of names says nothing in a mark, and that of a list does", () => {
  expect(markOf({ a: 1, b: { c: 2, d: 3 } })).toBe(markOf({ b: { d: 3, c: 2 }, a: 1 }));
  expect(markOf({ a: [1, 2] })).not.toBe(markOf({ a: [2, 1] }));
});

test("a scene plays the same while somebody looks at what is always so", () => {
  const drive: Scene = {
    ...{ name: "a/drive", players: 2, warm: true, world: PLAIN },
    play(on) {
      const { x, y } = on.spot;
      const car = on.car("merrow", x + 6, y);
      on.put(1, x + 6, y + car.wide / 2 + 0.6);
      on.run(0.5);
      on.does(1, `Steal ${car.vehicle.label}`);
      on.wish(1, { gas: 1 });
      on.run(1);
    },
  };
  const heard: Break[] = [];
  const looked = play(guarded(drive, (breaks) => heard.push(...breaks)));
  expect(looked.failed).toBeUndefined();
  expect(heard).toEqual([]);
  const usual = play(drive);
  expect(looked.prints.length).toBe(usual.prints.length);
  expect(looked.prints.every((p, k) => p === usual.prints[k])).toBe(true);
});

test("no pull request plays a long scene, and each has a name of its own", () => {
  const names = LONGS.map((s) => s.name);
  expect(new Set(names).size).toBe(names.length);
  expect(ALL.filter((s) => names.includes(s.name))).toEqual([]);
  expect(BOTS).toHaveLength(8);
});

test("every rule sees what it is about", () => {
  const on = new Stage({ name: "a/b", players: 2, warm: true, world: WORLD, play() {} }, door);
  const { x, y } = on.spot;
  const [one, two] = [on.car("merrow", x + 6, y), on.car("merrow", x + 14, y)];
  on.run(0.5);
  const wrong = (print: Plain = {}) =>
    wrongIn({ on, door, print }).map(({ rule, where }) => `${rule}: ${where}`);
  expect(wrong(JSON.parse(on.prints.at(-1) as string))).toEqual([]);
  expect(wrongInSave({ on, door })).toEqual([]);

  /** Something is like this for a moment. */
  const when = <T extends object>(o: T, is: Partial<T>, print?: Plain) => {
    const was = Object.fromEntries(Object.keys(is).map((k) => [k, o[k as keyof T]]));
    Object.assign(o, is);
    const found = wrong(print);
    Object.assign(o, was);
    return found;
  };
  const [me, guest] = [on.me(1), on.guest(1)];
  const money = "money is never below zero: p1";
  expect(when(guest, { money: -1 })).toEqual([money]);
  expect(when(me, { score: Number.NaN })).toEqual([money]);
  const health = "health and armour are from 0 to 100: p1";
  expect(when(guest, { health: 101 })).toEqual([health]);
  expect(when(me.vitals, { armour: -3 })).toEqual([health]);
  const heat = "heat is a whole number from 0 to 6: p1";
  expect(when(guest.law, { heat: 7 })).toEqual([heat]);
  expect(when(me.law, { heat: 1.5 })).toEqual([heat]);
  expect(when(one, { damage: 120 })).toEqual([`damage is from 0 to 100: car ${one.id}`]);
  expect(when(two, { id: one.id })).toContain(`nothing is there twice: car ${one.id}`);

  const seats = "everybody sits in one car, that is there: p1";
  expect(when(guest.hero, { car: one, rides: two })).toEqual([seats]);
  expect(when(guest.hero, { car: { ...one } })).toEqual([seats]);
  Object.assign(on.guest(0).hero, { car: one });
  expect(when(guest.hero, { car: one })).toEqual([seats]);
  Object.assign(on.guest(0).hero, { car: null });

  // In the middle of the closest house.
  const wall = me.near.walls.find((w) => Math.min(w.long, w.wide) > 4);
  if (!wall) throw new Error("No house close by");
  expect(when(me.hero, { x: wall.x, y: wall.y })).toEqual(["nobody in a wall: p1"]);
  // Up there nothing stops them.
  expect(when(me.hero, { x: wall.x, y: wall.y, z: 9 })).toEqual([]);

  const print = {
    town: { fires: [{ x: "#NaN", since: "#Infinity" }], cars: [{ v: "#Infinity" }] },
  };
  expect(wrong(print)).toEqual([
    "no broken numbers: town.fires.0.x",
    "no broken numbers: town.cars.0.v",
  ]);

  // A save that the game itself would refuse, and one that loses something.
  one.damage = 120;
  expect(wrongInSave({ on, door })[0]?.is).toMatch(/^is refused: bad damage/);
  one.damage = 0;
  const savedAgain: typeof door.savedAgain = (...given) => {
    const all = door.savedAgain(...given);
    return { ...all, back: { ...all.back, cars: [] } };
  };
  const lost = wrongInSave({ on, door: { ...door, savedAgain } });
  expect(lost.map((b) => b.where)).toEqual(["cars.0", "cars.1"]);
});

test("a break that is known has an issue, and one that only looks like it is new", () => {
  const known = [{ issue: 7, rule: "a", where: /^cars\.\d+$/, is: /^NaN$/ }];
  expect(issueOf({ rule: "a", where: "cars.3", is: "NaN" }, known)).toBe(7);
  for (const other of [{ rule: "b" }, { where: "cars.3.x" }, { is: "Infinity" }]) {
    expect(issueOf({ rule: "a", where: "cars.3", is: "NaN", ...other }, known)).toBeUndefined();
  }
  const count = counter();
  const own = { rule: "a", where: "cars.3", is: "1" };
  count.add([own], 60);
  count.add([own], 120);
  expect(count.all()).toEqual([{ ...own, second: 1, times: 2 }]);
});
