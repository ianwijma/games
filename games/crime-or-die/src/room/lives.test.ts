/** What the owner's device counts of every life, the bill at the end of it, and what of that is in a save. */
import { beforeEach, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS, numberOfArm } from "../people/arms";
import { CREW, FOLK, lookOf } from "../people/folk";
import { HOSPITAL } from "../people/health";
import type { Kind } from "../people/look";
import { noStats } from "../play/lives";
import { testSpot } from "../play/testspot";
import { readWorld } from "./saved";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
let room: TestRoom;
let a: Page;
let b: Page;
const inTown = (p: Page) => {
  const v = room.live.guests.get(p.id);
  if (!v) throw new Error(`${p.id} is not here`);
  return v;
};
const put = (p: Page, x: number) =>
  Object.assign(p.me.hero, {
    ...{ x: HERE.x + x, y: HERE.y, h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0, dx: 1, dy: 0 },
  });
beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  [a, b] = room.pages as [Page, Page];
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x: HERE.x, y: HERE.y });
  room.run(1);
  put(a, 0);
  put(b, -9);
  room.run(0.5);
});
/** Somebody who stands there and waits, in front of the first one. */
function stands(kind: Kind) {
  const w = room.live.flow.people.join(HERE.x + 8, HERE.y, lookOf(kind, 7919), 77);
  if (!w) throw new Error("No room for anybody here");
  Object.assign(w, { state: "stand", left: 60, x: HERE.x + 8, y: HERE.y });
  room.run(0.4);
  return w;
}
const shoot = (p: Page, seconds: number) => {
  p.wish = { fire: true, aim: 0, exact: true };
  room.run(seconds);
  p.wish = {};
};

test("bullets, people and damage count for who did it, and a blow with fists is no bullet", () => {
  a.me.finds("revolver");
  room.run(0.3);
  a.me.fight.take(numberOfArm("revolver"));
  room.run(0.3);
  stands(FOLK.find((k) => k.name === "walker") as Kind);
  shoot(a, 0.1);
  room.run(0.8);
  stands(CREW.officer);
  shoot(a, 0.1);
  room.run(0.8);
  stands(CREW.agent);
  shoot(a, 0.1);
  room.run(0.8);
  const { now } = inTown(a).stats;
  expect(now).toMatchObject({ people: 3, police: 1, fbi: 1, bullets: 3 });
  expect(now.damage).toBeGreaterThan(0);
  expect(now.seconds).toBeGreaterThan(3);
  a.me.fight.take(0);
  room.run(0.3);
  shoot(a, 1);
  expect(inTown(a).stats.now.bullets).toBe(3);
  expect(inTown(b).stats.now).toMatchObject({ people: 0, bullets: 0, damage: 0 });
});

test("whoever goes to the hospital gets the bill of that life, and the next one begins with nothing", () => {
  Object.assign(inTown(a).stats.now, { people: 4, bullets: 30, damage: 900, heat: 2 });
  const before = inTown(a).stats.now.seconds;
  a.me.mugged(200, 1, 0, "police");
  room.run(1);
  expect(a.me.vitals.condition).toBe("down");
  // A friend could still help them, and then it goes on.
  expect(inTown(a).stats.lives).toBe(0);
  expect(a.me.bill).toBeNull();
  a.me.giveUp();
  room.run(0.5);
  expect(a.me.bill).toMatchObject({ how: "police", people: 4, bullets: 30, damage: 900, heat: 2 });
  expect(a.me.bill?.seconds).toBeGreaterThanOrEqual(Math.round(before));
  expect(b.me.bill).toBeNull();
  room.run(HOSPITAL);
  expect(a.me.vitals.condition).toBe("up");
  expect(inTown(a).stats).toMatchObject({ lives: 1, now: { people: 0, bullets: 0, damage: 0 } });
});

test("an arrest is the end of a life too, and what threw them counts for how they come down", () => {
  a.me.jailed();
  room.run(0.5);
  expect(a.me.bill?.how).toBe("arrest");
  b.me.throws("car");
  (b.me as unknown as { aches: (much: number) => void }).aches(500);
  b.me.giveUp();
  room.run(0.5);
  expect(b.me.bill?.how).toBe("car");
});

test("the app gets everything when somebody asks for it, and only then", () => {
  Object.assign(inTown(a).stats.now, { people: 2, damage: 100 });
  a.me.jailed();
  room.run(0.5);
  expect(a.mirror.stats).toBeNull();
  a.mirror.asksStats();
  room.run(0.4);
  expect(a.mirror.stats).toMatchObject({ lives: 1, all: { people: 2, damage: 100 } });
  expect(a.mirror.stats?.past).toHaveLength(1);
  expect(b.mirror.stats).toBeNull();
});

test("a save keeps it. One from before this begins with nothing, and one with nonsense is refused", () => {
  Object.assign(inTown(a).stats.now, { people: 2, damage: 100 });
  a.me.jailed();
  room.run(0.5);
  inTown(a).stats.now.people = 1;
  const saved = JSON.parse(JSON.stringify(room.save()));
  const world = saved.world ?? saved;
  const read = readWorld(world);
  expect(read.kept[a.id]?.stats).toMatchObject({
    lives: 1,
    all: { people: 2 },
    now: { people: 1 },
  });
  const kept = world.kept[a.id];
  const { stats } = kept;
  delete kept.stats;
  expect(readWorld(world).kept[a.id]?.stats).toEqual(noStats());
  for (const bad of [
    { ...stats, lives: -1 },
    { ...stats, past: [{ ...stats.past[0], how: "nonsense" }] },
    { ...stats, now: { ...stats.now, people: 0.5 } },
    { ...stats, past: Array.from({ length: 21 }, () => stats.past[0]) },
  ]) {
    kept.stats = bad;
    expect(() => readWorld(world)).toThrow();
  }
});

test("every gun that shoots bullets is counted by its shots", () => {
  // The minigun shoots faster than a page tells how it is.
  a.me.fight.give("minigun");
  a.me.fight.take(numberOfArm("minigun"));
  room.run(0.4);
  const before = a.me.fight.left ?? 0;
  shoot(a, 2);
  room.run(0.5);
  const shot = before - (a.me.fight.left ?? 0);
  expect(shot).toBeGreaterThan(10);
  expect(inTown(a).stats.now.bullets).toBe(shot);
  expect(ARMS[numberOfArm("minigun")]?.gun?.shot).toBe("bullets");
});
