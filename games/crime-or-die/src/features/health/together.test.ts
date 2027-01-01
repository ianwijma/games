/**
 * Going down with others in the city, through the real wire: two who are down, two who help, two in the beds of one hospital, and somebody
 * who leaves the game in the middle of it. What each of them has after it: their health, their cash, their bag and their bill.
 * One at a time and on paper: `play/goingdown.test.ts`, `play/helping.test.ts` and `play/indoors/care.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { withQuays } from "../../map/quays";
import { defaults } from "../../map/settings";
import { FULL, HELP_TIME, HELP_WINDOW, HELPED, HOSPITAL, PATCH_PRICE } from "../../people/health";
import { PLAIN, testSpot } from "../../play/testspot";
import { TestRoom } from "../../room/testroom";
import { levelsOf, roomOf } from "../../shops/floors";
import { onMapOf } from "../../shops/units";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), ...PLAIN },
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city = withQuays(makeCity(settings));
const HERE = testSpot(city);

function must<T>(what: string, one: T | null | undefined): T {
  if (one === null || one === undefined) throw new Error(`There is no ${what}`);
  return one;
}

/** So many players in a row on the street, each ten metres from the next, with another amount of cash on each. */
function open(players: number) {
  const room = new TestRoom(city, settings, players);
  const { live, pages } = room;
  for (const v of live.guests.values()) Object.assign(v.hero, { x: HERE.x, y: HERE.y });
  room.run(1);
  const me = (n: number) => must(`page ${n}`, pages[n]).me;
  const inTown = (n: number) => must(`p${n}`, live.guests.get(`p${n}`));
  const put = (n: number, x: number, y = 0) => {
    const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, v: 0 };
    Object.assign(me(n).hero, { x: HERE.x + x, y: HERE.y + y, ...still });
  };
  for (let n = 0; n < players; n++) {
    put(n, n * 10);
    inTown(n).money = 100 * (n + 1);
  }
  room.run(0.5);
  /** They hold the button to help, for so many seconds. */
  const helps = (who: readonly number[], seconds: number) => {
    for (const n of who) must("page", pages[n]).wish = { help: true };
    room.run(seconds);
    for (const n of who) must("page", pages[n]).wish = {};
  };
  const leaves = (n: number, inRound = false) => room.leaves(n, inRound);
  const comesBack = (n: number) => {
    room.comesBack(n);
    room.run(0.8);
  };
  const bags = () => live.town.systems.finds.bags.map((b) => b.much).sort((a, b) => a - b);
  const how = (n: number) => me(n).vitals.condition;
  return { room, live, pages, me, inTown, put, helps, leaves, comesBack, bags, how };
}

test("of two who are down the closest is helped up, and the other still waits", () => {
  const { room, me, inTown, put, helps, how } = open(3);
  put(0, 0);
  // The closest is not the first one in the list.
  put(1, 1.5);
  put(2, -0.8);
  for (const n of [1, 2]) me(n).hurt(200);
  room.run(0.5);
  expect(me(0).friends.map((f) => [f.id, f.state])).toEqual([
    ["p1", "down"],
    ["p2", "down"],
  ]);
  expect(me(0).patient()?.id).toBe("p2");
  helps([0], HELP_TIME + 0.4);
  expect([how(1), how(2)]).toEqual(["down", "up"]);
  expect([inTown(1).helped, inTown(2).helped]).toEqual([0, 1]);
  expect(me(2).vitals.health).toBeCloseTo(HELPED, 0);
  room.run(0.4);
  expect(me(0).patient()?.id).toBe("p1");
  // And who was helped up can help the next one, who waited all that time.
  put(2, 1);
  put(0, 20);
  helps([2], HELP_TIME + 0.6);
  expect([how(1), inTown(1).helped, inTown(2).helped]).toEqual(["up", 1, 1]);
  expect([0, 1, 2].map((n) => inTown(n).money)).toEqual([100, 200, 300]);
});

test("whoever helps leaves the game: the next one begins again", () => {
  const { room, me, inTown, put, helps, leaves, how } = open(3);
  me(1).hurt(200);
  put(0, 10.8);
  put(2, 9.2);
  room.run(0.5);
  helps([0], HELP_TIME * 0.7);
  expect(me(0).tending?.id).toBe("p1");
  leaves(0);
  helps([2], HELP_TIME * 0.7);
  expect([how(1), inTown(1).helped, me(1).friends.length]).toEqual(["down", 0, 1]);
  // They let go in between, so that counts for nothing either.
  room.run(0.2);
  helps([2], HELP_TIME * 0.7);
  expect(how(1)).toBe("down");
  helps([2], HELP_TIME * 0.3 + 0.5);
  expect([how(1), inTown(1).helped]).toEqual(["up", 1]);
});

test("the last friend leaves: then nobody waits any more, for one bag and one bill", () => {
  const { room, live, me, inTown, leaves, bags, how } = open(3);
  me(1).hurt(200, "fall");
  room.run(3);
  leaves(0);
  room.run(1);
  expect([how(1), bags()]).toEqual(["down", []]);
  const ends = vi.spyOn(me(1).town, "ends");
  leaves(2);
  room.run(0.6);
  expect([how(1), bags(), inTown(1).money, me(1).score]).toEqual(["gone", [200], 0, 0]);
  expect(me(1).lost).toBe(200);
  room.run(HOSPITAL + 0.5);
  expect([how(1), me(1).woke, me(1).gown]).toEqual(["up", 1, "gown"]);
  expect(ends.mock.calls).toEqual([["fall"]]);
  expect(inTown(1).stats).toMatchObject({ lives: 1, past: [{ how: "fall" }] });
  expect(live.town.systems.finds.bags).toHaveLength(1);
});

/** With days the cash of who leaves is gone, and nobody finds it in a bag. Who roams free takes it along. */
const ROUNDS = [
  { round: "without days", inRound: false },
  { round: "in a round with days", inRound: true },
];
test.each(ROUNDS)(
  "$round, who is down leaves while a friend helps them: they come back as they were",
  ({ inRound }) => {
    const { room, me, inTown, put, helps, leaves, comesBack, bags, how } = open(3);
    const cash = inRound ? 0 : 200;
    me(1).hurt(200);
    put(0, 10.8);
    room.run(0.5);
    helps([0], HELP_TIME * 0.7);
    leaves(1, inRound);
    helps([0], 0.6);
    expect([me(0).patient(), me(0).tending, bags()]).toEqual([null, null, []]);
    comesBack(1);
    expect([how(1), inTown(1).money, inTown(1).helped]).toEqual(["down", cash, 0]);
    expect(inTown(1).stats.lives).toBe(0);
    // The help of before does not count any more.
    helps([0], HELP_TIME * 0.7);
    expect(how(1)).toBe("down");
    helps([0], HELP_TIME * 0.3 + 0.5);
    expect([how(1), inTown(1).money, me(1).score, bags()]).toEqual(["up", cash, cash, []]);
    expect(inTown(0).money).toBe(100);
  },
);

test("two who help at the very same moment: both count, and who lay there gets up once", () => {
  const { room, me, inTown, put, helps, how } = open(3);
  me(0).hurt(200);
  put(1, 0.8);
  put(2, -0.8);
  room.run(0.5);
  const ups = vi.spyOn(me(0), "getUp");
  // Both are as far from the owner's device, so both reports are in one tick, before the town hears that they are up.
  helps([1, 2], HELP_TIME + 0.6);
  expect([how(0), inTown(0).helped, ups.mock.calls.length]).toEqual(["up", 2, 1]);
  expect(me(0).vitals.health).toBeCloseTo(HELPED, 0);
  // Nothing of it is left for the next time.
  me(0).hurt(200);
  room.run(1);
  expect([how(0), ups.mock.calls.length]).toEqual(["down", 1]);
});

test("a page that reloads does not get up by the help of before, and does by the next", () => {
  const { room, me, inTown, put, helps, comesBack, how } = open(3);
  me(1).hurt(200);
  put(0, 10.8);
  room.run(0.5);
  helps([0], HELP_TIME + 0.5);
  expect([how(1), inTown(1).helped]).toEqual(["up", 1]);
  me(1).hurt(200);
  room.run(0.5);
  // The town never saw them leave, so it goes on counting.
  comesBack(1);
  expect([how(1), inTown(1).helped]).toEqual(["down", 1]);
  helps([0], HELP_TIME + 0.5);
  expect([how(1), inTown(1).helped]).toEqual(["up", 2]);
});

test("who gave up leaves before they wake up: one bag, and no second one when they are back", () => {
  const { room, me, inTown, leaves, comesBack, bags, how } = open(2);
  me(1).hurt(200, "fall");
  room.run(0.5);
  me(1).giveUp();
  room.run(1);
  expect([bags(), inTown(1).stats.lives]).toEqual([[200], 1]);
  leaves(1);
  room.run(1);
  comesBack(1);
  // They lie there again and wait for help, without cash. The town only keeps how healthy they were, and not that they were on their way.
  expect([how(1), inTown(1).money, me(1).score]).toEqual(["down", 0, 0]);
  me(1).giveUp();
  room.run(HOSPITAL + 0.5);
  expect([how(1), bags(), inTown(1).money, me(1).lost]).toEqual(["up", [200], 0, 0]);
  // So that life counts twice: an old mistake (#673), and this holds it as it is.
  expect(inTown(1).stats.lives).toBe(2);
});

test("two who give up at once: each a bag, a bill and a bed of their own", () => {
  const { room, me, inTown, bags, how } = open(3);
  me(1).hurt(200, "fall");
  me(2).hurt(200, "wire");
  room.run(0.5);
  for (const n of [1, 2]) expect(me(n).giveUp()).toBe(true);
  room.run(0.5);
  expect(bags()).toEqual([200, 300]);
  expect([1, 2].map((n) => me(n).bill?.how)).toEqual(["fall", "wire"]);
  expect([1, 2].map((n) => me(n).lost)).toEqual([200, 300]);
  room.run(HOSPITAL + 0.5);
  expect([how(0), how(1), how(2)]).toEqual(["up", "up", "up"]);
  const beds = [1, 2].map((n) => must("bed", me(n).inBed));
  expect(beds[0]?.shop.id).toBe(beds[1]?.shop.id);
  expect([1, 2].map((n) => inTown(n).stats.lives)).toEqual([1, 1]);
  expect([me(0).bill, inTown(0).stats.lives, inTown(0).money]).toEqual([null, 0, 100]);
  // One of them goes outside. The other stays in bed.
  expect(me(1).discharge()).toBe(true);
  room.run(0.3);
  expect([me(1).inside, me(1).gown, me(2).gown]).toEqual([null, null, "gown"]);
  expect(me(2).inBed).toBe(beds[1]);
});

test("who woke up in a gown leaves in that bed: it is free again, and that life is not counted twice", () => {
  const { room, me, inTown, leaves, comesBack, bags, how } = open(2);
  me(1).hurt(200, "fall");
  room.run(0.5);
  me(1).giveUp();
  room.run(HOSPITAL + 0.6);
  const { shop, bed } = must("bed", me(1).inBed);
  expect(me(1).gown).toBe("gown");
  const house = must(
    "hospital",
    me(0).hospitals.find((u) => u.house === shop.unit.house),
  );
  /** All beds that the owner can wake up in now: another one each time, by the clock. */
  const beds = () => {
    const all = new Set<string>();
    for (let k = 0; k < 60; k++) {
      room.run(0.04);
      expect(me(0).wakeIn(house)).toBe(true);
      const own = must("bed", me(0).inBed).bed;
      all.add(`${own.a} ${own.b}`);
    }
    return all;
  };
  const theirs = `${bed.a} ${bed.b}`;
  const taken = beds();
  expect([taken.has(theirs), me(1).inBed?.bed]).toEqual([false, bed]);
  leaves(1);
  room.run(0.4);
  const free = beds();
  expect([free.has(theirs), free.size]).toEqual([true, taken.size + 1]);
  comesBack(1);
  // Healthy, in their own clothes, and without cash: that lies where they fell.
  expect([how(1), me(1).vitals.health, me(1).inBed, me(1).gown]).toEqual(["up", FULL, null, null]);
  expect([inTown(1).money, inTown(1).stats.lives, bags()]).toEqual([0, 1, [200]]);
});

test.each(ROUNDS)(
  "$round, who is patched up leaves: it is paid once, and their bed is free for a friend",
  ({ inRound }) => {
    const { room, me, inTown, leaves, comesBack } = open(2);
    const house = must("hospital", me(0).hospitals[0]?.mall);
    const ward = must(
      "ward",
      levelsOf(house).find((u) => roomOf(u).halls?.care?.beds.some((b) => b.mends)),
    );
    const at = must(
      "bed",
      roomOf(ward).halls?.care?.beds.find((b) => b.mends),
    );
    const [x, y] = onMapOf(ward, at.outs[0].a, at.outs[0].b);
    /** Beside that bed, as far from being whole. */
    const comes = (n: number) => {
      me(n).goesInto(ward);
      Object.assign(me(n).hero, { x, y, v: 0 });
      me(n).vitals.health = 20;
      room.run(0.3);
      expect(me(n).buy(0)).toBe(true);
      room.run(0.5);
      return must("bed", me(n).inBed).bed;
    };
    inTown(1).money = 500;
    inTown(0).money = 500;
    room.run(0.3);
    const theirs = comes(1);
    const others = comes(0);
    expect(others).not.toEqual(theirs);
    me(0).getOutOfBed();
    room.run(1.5);
    const left = me(1).vitals.health;
    expect(left).toBeGreaterThan(30);
    expect(left).toBeLessThan(FULL);
    expect(inTown(1).money).toBe(500 - PATCH_PRICE);
    leaves(1, inRound);
    room.run(0.5);
    expect(comes(0)).toEqual(theirs);
    expect(inTown(0).money).toBe(500 - 2 * PATCH_PRICE);
    comesBack(1);
    expect(inTown(1).money).toBe(inRound ? 0 : 500 - PATCH_PRICE);
    expect([me(1).inBed, me(1).gown]).toEqual([null, null]);
    expect(me(1).vitals.health).toBeCloseTo(left, -1);
    expect(me(1).vitals.health).toBeLessThan(FULL);
  },
);

test("a new day makes everybody healthy, on both sides: who is down, who is hurt and who left", () => {
  const { room, me, inTown, leaves, comesBack, bags, how } = open(4);
  me(0).hurt(40);
  me(1).hurt(200);
  me(2).hurt(200);
  me(3).hurt(60);
  room.run(0.5);
  leaves(2);
  room.run(0.3);
  room.dawn();
  room.run(0.8);
  for (const n of [0, 1, 3]) {
    expect([how(n), me(n).vitals.health, inTown(n).health], `p${n}`).toEqual(["up", FULL, FULL]);
    expect([me(n).score, inTown(n).money, me(n).inBed], `p${n}`).toEqual([0, 0, null]);
  }
  comesBack(2);
  expect([how(2), me(2).vitals.health, inTown(2).health]).toEqual(["up", FULL, FULL]);
  // Nobody gave up, so nobody has a bag or a bill.
  expect([bags(), [0, 1, 2, 3].map((n) => inTown(n).stats.lives)]).toEqual([[], [0, 0, 0, 0]]);
  expect([0, 1, 2, 3].map((n) => me(n).woke)).toEqual([0, 0, 0, 0]);
});

test("nobody comes for the second one, who went down later: each has a clock of their own", () => {
  const { room, me, bags, how } = open(3);
  me(1).hurt(200);
  room.run(5);
  me(2).hurt(200);
  room.run(HELP_WINDOW - 4.5);
  expect([how(1), how(2), bags()]).toEqual(["gone", "down", [200]]);
  room.run(5);
  expect([how(2), bags()]).toEqual(["gone", [200, 300]]);
});
