/** Bags with cash (rows 342 and 343): who drops them, who picks them up, and what everybody sees of them. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { actionsOf, wanted } from "../../play/actions";
import { Guide } from "../../play/guide";
import { movingOf, spotOf } from "../../play/places";
import { testSpot } from "../../play/testspot";
import { noOwn, noShared } from "../../play/upgrades";
import { type Page, TestRoom } from "../../room/testroom";
import { MOST_DROPPED } from "./rules";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const inTown = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v;
};
/** On the road, so many metres to the east, looking that way. */
function put(n: number, x: number, y = 0) {
  const still = { y: HERE.y + y, h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0, dx: 1, dy: 0 };
  Object.assign(at(n).hero, { x: HERE.x + x, ...still });
}
const labels = (n: number) => actionsOf(at(n)).map((a) => a.label);
const tap = (n: number) => wanted(actionsOf(at(n)));
beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  room.live.guests.forEach((v) => {
    Object.assign(v.hero, { x: HERE.x, y: HERE.y });
  });
  room.run(1);
  put(0, 0);
  put(1, -8);
  room.run(0.5);
});

test("with too much in it everybody sees it on your back, but not in a car (row 84)", () => {
  const seen = () => (pages[1] as Page).others[0]?.flashy;
  Object.assign(inTown(0), { money: 2400 });
  room.run(0.5);
  // Who roams free has no bank to bring it to, and then nobody minds.
  expect([seen(), at(0).loaded, at(0).flashy]).toEqual([false, null, false]);
  room.live.town.shared = noShared();
  for (const p of pages) p.mirror.shared = noShared();
  room.run(0.5);
  expect([seen(), at(0).loaded, at(0).flashy]).toEqual([true, true, true]);
  // A bigger bag closes again.
  Object.assign(inTown(0), { ups: { ...noOwn(), bag: 1 } });
  room.run(0.5);
  expect([seen(), at(0).loaded]).toEqual([false, false]);
  Object.assign(inTown(0), { money: 5000 });
  room.run(0.5);
  expect([seen(), at(0).loaded]).toEqual([true, true]);
  const car = room.live.town.free(vehicleOf("merrow"), [9, 9, 9], 0.5, HERE.x + 3, HERE.y, 0);
  room.run(0.6);
  put(0, 1.2);
  room.run(0.3);
  expect(at(0).getIn()).toBe(true);
  room.run(0.8);
  expect(inTown(0).hero.car).toBe(car);
  expect([seen(), at(0).loaded, at(0).flashy]).toEqual([false, true, false]);
});

describe("your own bag", () => {
  test("you put it down, everybody sees it, and it stays until somebody chooses to take it", () => {
    const [mine, theirs] = [inTown(0).money, inTown(1).money];
    expect(mine).toBeGreaterThan(0);
    expect(labels(0)).toContain("Drop your bag");
    expect(at(0).putDown()).toBe(true);
    expect(at(0).score).toBe(0);
    room.run(0.4);
    expect(inTown(0).money).toBe(0);
    expect(at(0).score).toBe(0);
    expect(labels(0)).not.toContain("Drop your bag");
    for (const p of pages) expect(p.mirror.systems.finds.marks).toHaveLength(1);
    // Walking over it changes nothing.
    put(1, 0.6);
    room.run(1);
    expect(inTown(1).money).toBe(theirs);
    expect(tap(1)?.label).toBe("Pick up the bag");
    tap(1)?.act();
    // Here it is gone at once, and it does not come back while the news is on its way.
    for (let k = 0; k < 10; k++) {
      expect(at(1).bagHere()).toBeNull();
      room.run(0.05);
    }
    expect(inTown(1).money).toBe(theirs + mine);
    expect(at(1).score).toBe(theirs + mine);
    expect(at(1).found?.what).toBe("cash");
    for (const p of pages) expect(p.mirror.systems.finds.marks).toHaveLength(0);
    // It was earned before, and dropping it by choice is not losing it.
    expect(inTown(1).tally.earned).toBe(0);
    expect(inTown(0).tally.lost).toBe(0);
  });

  test("two want it at the same moment: one has it", () => {
    const [mine, theirs] = [inTown(0).money, inTown(1).money];
    at(0).putDown();
    room.run(0.4);
    put(1, 1);
    room.run(0.3);
    expect(at(0).pickUp()).toBe(true);
    expect(at(1).pickUp()).toBe(true);
    room.run(0.5);
    const got = [0, 1].filter((n) => at(n).found?.what === "cash");
    expect(got).toHaveLength(1);
    expect(inTown(0).money).toBe(got[0] === 0 ? mine : 0);
    expect(inTown(1).money).toBe(got[0] === 1 ? theirs + mine : theirs);
    expect(room.live.town.systems.finds.marks).toHaveLength(0);
  });

  test("it is hot for a friend as long as the police are after whoever dropped it, and free after that", () => {
    room.live.police = "normal";
    for (const p of pages) p.mirror.systems.desk.strength = "normal";
    room.run(0.1);
    const { police } = room.live.town;
    const heat = () => [0, 1].map((n) => police.fileOf(inTown(n)).heat);
    const passed = () => {
      at(0).putDown();
      room.run(0.4);
      put(1, 1);
      room.run(0.3);
      expect(at(1).pickUp()).toBe(true);
      room.run(0.4);
    };
    police.accuse(inTown(0), 2);
    passed();
    expect(heat()).toEqual([2, 1]);
    for (const n of [0, 1]) police.forgives(inTown(n));
    Object.assign(inTown(0), { money: 500 });
    police.accuse(inTown(0), 2);
    put(1, -8);
    room.run(0.4);
    at(0).putDown();
    room.run(0.4);
    // They lose the police, or wake up in a hospital: nobody remembers the bag.
    police.forgives(inTown(0));
    put(1, 1);
    room.run(0.3);
    expect(at(1).pickUp()).toBe(true);
    room.run(0.4);
    expect(heat()).toEqual([0, 0]);
  });

  test("far away it is still on the map, to the metre, and it is there after a save", () => {
    at(0).putDown();
    room.run(0.4);
    const [bag] = room.live.town.systems.finds.bags;
    put(1, -8, 900);
    room.run(0.5);
    const [seen] = (pages[1] as Page).mirror.systems.finds.marks;
    expect(Math.abs((seen?.x ?? 0) - (bag?.x ?? 0))).toBeLessThan(1.5);
    expect(Math.abs((seen?.y ?? 0) - (bag?.y ?? 0))).toBeLessThan(1.5);
    const { cash } = room.save();
    expect(cash).toMatchObject([{ much: bag?.much }]);
    const late = new TestRoom(city, settings, 1);
    late.live.load(room.save());
    expect(late.live.town.systems.finds.bags).toMatchObject([{ much: bag?.much }]);
  });

  test("yours are at the top of the list of places, the closest first, and still yours after a save (feedback 277)", () => {
    const { live } = room;
    for (const [n, x, money] of [
      [0, 30, 1250],
      [0, 5, 300],
      [1, 12, 90],
    ] as const) {
      Object.assign(inTown(n), { money });
      put(n, x);
      room.run(0.4);
      at(n).putDown();
      room.run(0.4);
    }
    put(0, 0);
    room.run(0.4);
    const list = (n: number) =>
      movingOf(at(n)).map((g) => [g.name, ...g.places.map((p) => p.name)]);
    expect(list(0)).toEqual([
      ["Your bags", "Bag with $300", "Bag with $1,250"],
      ["Friends", "p1"],
      ["Bags of the others", "Bag with $90"],
    ]);
    expect(list(1)[0]).toEqual(["Your bags", "Bag with $90"]);
    expect(list(1)[2]).toHaveLength(3);
    // After a load the town knows nobody any more, but the bag still says whose it is.
    const [mine] = live.town.systems.finds.bags;
    const late = new TestRoom(city, settings, 2);
    late.live.load(room.save());
    late.run(1);
    const isMine = late.pages.map(
      (p) => p.mirror.systems.finds.marks.find((b) => b.much === mine?.much)?.mine,
    );
    expect(isMine).toEqual([true, false]);
  });

  test("Navigate leads to one, and says so when somebody else has it", () => {
    at(0).putDown();
    room.run(0.4);
    put(0, 0, -300);
    room.run(0.5);
    const guide = new Guide(at(0));
    const [first] = movingOf(at(0))[0]?.places ?? [];
    const spot = first && spotOf(at(0), first.id);
    if (!spot) throw new Error("No bag in the list");
    guide.go({ name: first.name, ...spot });
    guide.look(1);
    expect(guide.goal?.bag).toBe(room.live.town.systems.finds.bags[0]?.id);
    expect(guide.metres).toBeGreaterThan(200);
    put(1, 0.6);
    room.run(0.4);
    expect(at(1).pickUp()).toBe(true);
    room.run(0.5);
    guide.look(2);
    expect(guide.goal).toBeNull();
    expect(guide.news).toEqual({ name: first.name, why: "taken" });
  });

  test("out of a car it falls beside it, on the other side of the door", () => {
    const { x, y } = at(0).hero;
    const car = room.live.town.free(vehicleOf("merrow"), [200, 60, 50], 0.4, x + 2.2, y, 0);
    car.driven = false;
    room.run(0.5);
    expect(at(0).use()).toBe(true);
    room.run(0.5);
    expect(at(0).hero.car).not.toBeNull();
    expect(tap(0)?.label).toBe("Get out");
    expect(at(0).putDown()).toBe(true);
    room.run(0.4);
    const [bag] = room.live.town.systems.finds.bags;
    const off = Math.abs((bag?.y ?? 0) - car.y);
    expect(off).toBeGreaterThan(car.wide / 2);
    expect(off).toBeLessThan(car.wide / 2 + 1);
    // From behind the wheel nobody can reach it.
    expect(labels(0)).not.toContain("Pick up the bag");
    // At speed a short tap throws nobody out of their car. They have to choose that.
    Object.assign(at(0).hero.car ?? {}, { vx: 12 });
    expect(labels(0)).toContain("Jump out");
    expect(tap(0)?.sign).toBe("belt");
    tap(0)?.act();
    expect(tap(0)).toBeNull();
  });

  test("a bag lies closer to your heart than a car: first the one, then the other", () => {
    const { x, y } = at(0).hero;
    const car = room.live.town.free(vehicleOf("merrow"), [200, 60, 50], 0.4, x + 2.4, y + 1.6, 0);
    car.driven = false;
    room.live.town.systems.finds.drop("cash", { x: x + 0.5, y, h: 0 }, { much: 60 });
    room.run(0.5);
    expect(tap(0)?.place).toBe("pick up");
    // With keys E does the same.
    at(0).use();
    expect(at(0).hero.car).toBeNull();
    expect(tap(0)?.label).toBe("Steal Merrow");
    at(0).use();
    expect(at(0).hero.car).not.toBeNull();
  });

  test("with too many of them the one with the least in it goes", () => {
    const { finds } = room.live.town.systems;
    for (let k = 0; k <= MOST_DROPPED; k++) {
      const much = k === 7 ? 1 : 100 + k;
      finds.drop("cash", { x: HERE.x + 40, y: HERE.y + k, h: 0 }, { much });
    }
    expect(finds.bags).toHaveLength(MOST_DROPPED);
    expect(finds.bags.some((b) => b.much === 1)).toBe(false);
    room.run(0.4);
    for (const p of pages) expect(p.mirror.systems.finds.marks).toHaveLength(MOST_DROPPED);
  });
});

describe("who leaves the game", () => {
  /** They are gone, and the town hears nothing of them any more. */
  const leaves = (n: number) => {
    room.away.add(`p${n}`);
    room.live.leave(`p${n}`);
  };

  test("takes their cash along, and comes back with it: no bag lies there", () => {
    const { live } = room;
    Object.assign(inTown(0), { money: 500 });
    leaves(0);
    room.run(0.3);
    expect(live.town.systems.finds.bags).toEqual([]);
    live.join("p0");
    expect([inTown(0).money, live.town.systems.finds.bags.length]).toEqual([500, 0]);
  });

  test("leaves the bag that they put down: a friend can have it, and it is still theirs when they are back", () => {
    const { live } = room;
    const [mine, theirs] = [inTown(0).money, inTown(1).money];
    at(0).putDown();
    room.run(0.4);
    leaves(0);
    room.run(0.3);
    expect(live.town.systems.finds.bags.map((b) => b.much)).toEqual([mine]);
    const isMine = (n: number) => live.town.systems.finds.bagsFor(inTown(n)).map((b) => b.mine);
    live.join("p0");
    expect([isMine(0), isMine(1)]).toEqual([[true], [false]]);
    leaves(0);
    put(1, 0.6);
    room.run(0.3);
    expect(at(1).pickUp()).toBe(true);
    room.run(0.4);
    expect(inTown(1).money).toBe(theirs + mine);
    live.join("p0");
    expect([inTown(0).money, live.town.systems.finds.bags.length]).toEqual([0, 0]);
  });
});

test("a save has the bags of everybody, each with what is in it and whose it is", () => {
  Object.assign(inTown(0), { money: 300 });
  Object.assign(inTown(1), { money: 70 });
  room.run(0.4);
  for (const n of [0, 1]) at(n).putDown();
  room.run(0.4);
  const late = new TestRoom(city, settings, 2);
  late.live.load(room.save());
  expect(late.live.town.systems.finds.bags.map((b) => [b.much, b.whose])).toEqual([
    [300, "p0"],
    [70, "p1"],
  ]);
});

describe("the bag of a friend", () => {
  test("only when they are down you can take their cash, and it falls between you", () => {
    const [mine, theirs] = [inTown(0).money, inTown(1).money];
    put(1, 1);
    room.run(0.4);
    expect(at(0).purse()).toBeNull();
    expect(at(0).rob()).toBe(false);
    at(1).hurt(200);
    room.run(0.6);
    const take = actionsOf(at(0)).find((a) => a.place === "friend");
    expect(take?.label).toBe("Take p1's cash");
    // A tap never does that.
    expect(tap(0)?.place).not.toBe("friend");
    take?.act();
    room.run(0.5);
    expect(inTown(1).money).toBe(0);
    expect(at(1).score).toBe(0);
    expect(inTown(0).money).toBe(mine);
    expect(at(0).purse()).toBeNull();
    expect(tap(0)?.label).toBe("Pick up the bag");
    tap(0)?.act();
    room.run(0.4);
    expect(inTown(0).money).toBe(mine + theirs);
    expect(inTown(1).tally.lost).toBe(theirs);
  });

  test("the town does not believe who asks for it from far away, or from somebody on their feet", () => {
    const { money } = inTown(1);
    const { mirror } = pages[0] as Page;
    put(1, 1);
    room.run(0.4);
    mirror.systems.finds.rob("p1");
    room.run(0.4);
    expect(inTown(1).money).toBe(money);
    put(1, -30);
    room.run(0.4);
    at(1).hurt(200);
    room.run(0.6);
    mirror.systems.finds.rob("p1");
    room.run(0.4);
    expect(inTown(1).money).toBe(money);
    // Nor a bag that lies somewhere else.
    at(1).giveUp();
    room.run(0.5);
    const [bag] = room.live.town.systems.finds.bags;
    if (!bag) throw new Error("no bag");
    mirror.systems.finds.picksUp(at(0), bag);
    room.run(0.4);
    expect(room.live.town.systems.finds.marks).toHaveLength(1);
  });
});
