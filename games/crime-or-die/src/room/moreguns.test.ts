/** The revolver, the assault rifle and the sniper rifle (feedback 229, 233 and 241), and bullets that two weapons share. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS, armOf, mostFor, NONE, numberOfArm } from "../people/arms";
import { FOLK, lookOf } from "../people/folk";
import type { Kind } from "../people/look";
import { GROUPS } from "../play/groups";
import { CLOSE } from "../play/nearby/close";
import { trace } from "../play/shots";
import { testSpot } from "../play/testspot";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
const [PISTOL, REVOLVER, RIFLE, SNIPER] = [
  ...[numberOfArm("pistol"), numberOfArm("revolver"), numberOfArm("rifle"), numberOfArm("sniper")],
] as [number, number, number, number];
const boxOf = (number: number) => armOf(number).gun?.box ?? 0;
const slice = (id: string) => GROUPS.findIndex((g) => g.id === id);
let room: TestRoom;
let page: Page;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0, dx: 1, dy: 0 };
beforeEach(() => {
  room = new TestRoom(city, settings, 1);
  page = room.pages[0] as Page;
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x: HERE.x, y: HERE.y });
  room.run(1);
  Object.assign(page.me.hero, { ...still, x: HERE.x, y: HERE.y });
  room.run(0.5);
});
const shoot = (seconds: number, aim: number) => {
  page.wish = { fire: true, aim, exact: true };
  room.run(seconds);
  page.wish = {};
};
/** Somebody who stands there and waits. */
function bystander(dir: number, far: number) {
  const kind = FOLK.find((k) => k.name === "walker") as Kind;
  const at = { x: HERE.x + Math.cos(dir) * far, y: HERE.y + Math.sin(dir) * far };
  const w = room.live.flow.people.join(at.x, at.y, lookOf(kind, 7919), 77);
  if (!w) throw new Error("No room for anybody here");
  Object.assign(w, { state: "stand", left: 60, ...at });
  room.run(0.4);
  return w;
}
const from = (dir: number) => ({ x: page.me.hero.x, y: page.me.hero.y, h: 0, dir });

describe("a pistol and a revolver", () => {
  test("have one pocket of bullets, whichever of them shoots", () => {
    const { fight } = page.me;
    page.me.finds("pistol");
    page.me.finds("revolver");
    const both = boxOf(PISTOL) + boxOf(REVOLVER);
    expect([fight.gear[PISTOL], fight.gear[REVOLVER]]).toEqual([both, both]);
    fight.take(REVOLVER);
    room.run(0.4);
    shoot(0.1, 0);
    room.run(0.3);
    expect([fight.gear[PISTOL], fight.gear[REVOLVER]]).toEqual([both - 1, both - 1]);
    // And one box is one box.
    fight.refill();
    expect(fight.gear[PISTOL]).toBe(both - 1 + boxOf(PISTOL));
  });

  test("a new one is theirs, also when no bullet fits any more", () => {
    const { fight, town } = page.me;
    const most = mostFor(PISTOL, town.carry);
    fight.wear(ARMS.map((a, n) => (n === PISTOL ? most : a.gun ? NONE : 0)));
    expect(fight.give("pistol")).toBe(false);
    expect(fight.give("revolver")).toBe(true);
    expect([fight.gear[PISTOL], fight.gear[REVOLVER]]).toEqual([most, most]);
  });

  test("one bullet of a revolver is enough for somebody on the street", () => {
    page.me.finds("revolver");
    page.me.fight.take(REVOLVER);
    const w = bystander(0, 9);
    shoot(0.1, 0);
    room.run(0.3);
    expect(["fly", "lie"]).toContain(w.state);
  });
});

test("a saved game from before there were more weapons still fits", () => {
  const { fight } = page.me;
  fight.wear([0, 0, 24]);
  expect(fight.gear).toHaveLength(ARMS.length);
  expect(fight.has(PISTOL)).toBe(true);
  expect(fight.has(SNIPER)).toBe(false);
});

test("a key takes what they used last of a group, and once more is the next one", () => {
  const { fight } = page.me;
  for (const id of ["rocket", "flamer", "launcher"] as const) page.me.finds(id);
  fight.take(numberOfArm("flamer"));
  expect(fight.swap(slice("hands"))).toBe(true);
  expect(fight.arm.id).toBe("fists");
  expect(fight.swap(slice("hands"))).toBe(true);
  expect(fight.arm.id).toBe("bat");
  expect(fight.swap(slice("heavy"))).toBe(true);
  expect(fight.arm.id).toBe("flamer");
  // From the last one it goes round to the first.
  expect(fight.swap(slice("heavy"))).toBe(true);
  expect(fight.arm.id).toBe("rocket");
  expect(fight.swap(slice("sniper"))).toBe(false);
  expect(fight.arm.id).toBe("rocket");
});

test("an assault rifle shoots eight times a second, further than an SMG", () => {
  page.me.finds("rifle");
  page.me.fight.take(RIFLE);
  room.run(0.4);
  const before = page.me.fight.left ?? 0;
  shoot(1, 0);
  const shots = before - (page.me.fight.left ?? 0);
  expect(shots).toBeGreaterThanOrEqual(8);
  expect(shots).toBeLessThanOrEqual(10);
  expect(armOf(RIFLE).reach).toBeGreaterThan(armOf(numberOfArm("smg")).reach);
});

describe("a sniper rifle", () => {
  const { reach } = armOf(SNIPER);
  test("hits somebody further away than anything else can", () => {
    page.me.finds("sniper");
    page.me.fight.take(SNIPER);
    const free = Array.from({ length: 72 }, (_, k) => (k * Math.PI) / 36).find(
      (dir) => trace(page.me, from(dir), reach, []).far === reach,
    );
    if (free === undefined) throw new Error("Something stands on every side");
    const w = bystander(free, 50);
    shoot(0.1, Math.atan2(w.y - page.me.hero.y, w.x - page.me.hero.x));
    room.run(0.3);
    expect(["fly", "lie"]).toContain(w.state);
    // The next one takes a while.
    const { left } = page.me.fight;
    shoot(1, free);
    expect(page.me.fight.left).toBe(left);
  });

  test("does not shoot through a building, however far away that is", () => {
    const { me } = page;
    const { stands } = me.town;
    const { x, y } = me.hero;
    const all = [...me.flow.finder.housesIn(x - reach, y - reach, x + reach, y + reach)]
      .flatMap((h) => stands.wallsOf(h))
      .filter((w) => !w.low && !w.bar && w.h === undefined && w.long > 6 && w.wide > 6)
      .map((w) => ({ dir: Math.atan2(w.y - y, w.x - x), far: Math.hypot(w.x - x, w.y - y) }))
      .filter(({ far }) => far > CLOSE + 12 && far < reach);
    expect(all.length).toBeGreaterThan(0);
    for (const { dir, far } of all) {
      expect(trace(me, from(dir), reach, []).far).toBeLessThan(far);
    }
  });
});
