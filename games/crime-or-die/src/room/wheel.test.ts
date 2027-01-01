/** Two friends at one money wheel, over the real messages: one swing for both of them, and the money is the same everywhere. */
import { swingOf } from "@games/wheels/upright";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { FIELD, GO, LATE } from "../casino/board";
import { type Level, levelOf } from "../casino/house";
import { placesOf } from "../casino/seats";
import type { WheelTableView } from "../casino/table";
import { FEEL, handOf, TAKE, WEDGES } from "../casino/wheel";
import { COLOURS, RING } from "../casino/wheelcolours";
import type { ColoursView } from "../casino/wheelcoloursview";
import { wheelIn } from "../casino/wheels";
import { redsOf } from "../casino/wheelstay";
import type { StayView } from "../casino/wheelstayview";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { roomOf } from "../shops/floors";
import type { Inside } from "../shops/inside";
import type { Stand } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { onMapOf, unitsOf } from "../shops/units";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), traffic: 0, walkers: 1, railway: false },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const houses = [...new Finder(city).everyHouse()].flatMap((h) => unitsOf(city, h));
const wheel = (u: Unit) => placesOf(roomOf(u)).findIndex((p) => p.game === "moneywheel");

let room: TestRoom;
let a: Page;
let b: Page;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
const table = <T extends WheelTableView>(p: Page) => p.me.table as T;
const money = (p: Page) => room.live.guests.get(p.id)?.money ?? 0;
/** Both of them stand at the wheel of this house. */
function both(hall: Unit) {
  room = new TestRoom(city, settings, 2, 0.06);
  [a, b] = room.pages as [Page, Page];
  const [x, y] = onMapOf(hall, hall.wide / 2, -3);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x, y });
  room.run(1);
  for (const p of [a, b]) Object.assign(p.me.hero, { x, y, ...still });
  room.run(1);
  const place = wheel(hall);
  for (let k = 0; k < 2; k++) {
    for (const [stool, p] of [a, b].entries()) {
      const shop = p.me.shops.get(hall.key) as Inside;
      const at = placesOf(shop.room)[place]?.stools[stool] as Stand;
      const [px, py] = onMapOf(hall, at.a - at.da * 0.7, at.b - at.db * 0.7);
      Object.assign(p.me.hero, { x: px, y: py, ...still });
      p.me.inside = shop;
    }
    room.run(0.4);
  }
  expect([a.me.play(), b.me.play()]).toEqual([true, true]);
  room.run(0.6);
}
const withWheel = (level: Level) =>
  houses.find((u) => !u.mall && levelOf(u) === level && wheel(u) >= 0) as Unit;
/** Who has it swings it, and everybody sees it come to a stand: at the same moment, in the same place. */
function swings() {
  const who = ([a, b].find((p) => table(p).swings) ?? a) as Page;
  const { n, hangs } = table(who);
  who.me.throwDice(n + 1, handOf(-1.234_567_891, hangs));
  room.run(0.4);
  expect([table(a).phase, table(b).phase]).toEqual(["turns", "turns"]);
  const [one, other] = [table(a).roll, table(b).roll];
  if (!one?.drawn || !other) throw new Error("no swing");
  // To the last bit: every page finds the swing itself.
  expect({ ...other, since: 0 }).toEqual({ ...one, since: 0 });
  expect(one.speed).toBe(-1.234_567_891);
  expect(swingOf(other, WEDGES, FEEL).wedge).toBe(one.drawn.wedge);
  for (let k = 0; k < 60 && table(a).phase === "turns"; k++) room.run(0.2);
  room.run(0.2);
  return one.drawn.wedge;
}
const each = (does: (p: Page) => void) => {
  for (const p of [a, b]) does(p);
  room.run(0.4);
};

test("both ways are there in a city, and every kind of house has its own", () => {
  const all = houses.filter((u) => levelOf(u) !== null && wheel(u) >= 0);
  const ways = ["colours", "colours", "stay", "stay"] as const;
  for (const u of all) expect(wheelIn(u)).toBe(ways[levelOf(u) ?? 0]);
  expect(new Set(all.map(wheelIn)).size).toBe(2);
});

describe("in a slot hall", () => {
  beforeEach(() => both(withWheel(1)));
  test("both bet, one of them swings it, and it counts for both", () => {
    const [ann, bob] = [money(a), money(b)];
    const [least = 0] = table(a).chips;
    a.me.bet(FIELD, least);
    b.me.bet(FIELD + 1, least);
    room.run(0.4);
    expect(table<ColoursView>(b).others[0]?.bets).toEqual([[0, least]]);
    // Nobody swings it before everybody is ready.
    a.me.throwDice(1, handOf(1, table(a).hangs));
    room.run(0.3);
    expect(table(a).n).toBe(0);
    each((p) => p.me.bet(GO, 0));
    const came = RING[swings()] as number;
    expect(table(a).phase).toBe("told");
    const got = (c: number) => (came === c ? least * (COLOURS[c]?.times ?? 0) : 0);
    expect([money(a), money(b)]).toEqual([ann - least + got(0), bob - least + got(1)]);
    expect([a.me.score, b.me.score]).toEqual([money(a), money(b)]);
  });
});

describe("in a casino", () => {
  beforeEach(() => both(withWheel(2)));
  test("both ride it: one takes it, the other one stays on, and it is the same on both sides", () => {
    const [least = 0] = table(a).chips;
    for (let k = 0; k < 12; k++) {
      each((p) => p.me.bet(FIELD, least));
      each((p) => p.me.bet(GO, 0));
      const [ann, bob] = [money(a), money(b)];
      swings();
      if (table(a).phase === "told") {
        // Red: gone for both of them.
        expect(table<StayView>(a)).toMatchObject({ pot: 0, gain: -least, last: { times: 0 } });
        expect([money(a), money(b)]).toEqual([ann, bob]);
        for (let s = 0; s < 20 && table(a).phase !== "bet"; s++) room.run(0.2);
        continue;
      }
      const { pot, last, wedges } = table<StayView>(a);
      expect(pot).toBe(least * (last?.times ?? 0));
      expect(table<StayView>(b).wedges).toEqual(wedges);
      expect(redsOf(wedges)).toBe(7);
      a.me.bet(TAKE, 0);
      b.me.bet(GO, 0);
      room.run(0.6);
      expect(Math.abs(money(a) - ann - pot)).toBeLessThan(1);
      expect(a.me.score).toBe(money(a));
      expect(table<StayView>(a)).toMatchObject({ pot: 0, swings: false, phase: "swing" });
      expect(table<StayView>(b)).toMatchObject({ pot, swings: true });
      return;
    }
    throw new Error("It was red twelve times");
  });

  test("nobody looks, and one of them takes a lost bet back: somebody who works there finds out", () => {
    const [least = 0] = table(a).chips;
    const { casinos } = room.live.town.systems;
    const [ann, bob] = [a, b].map((p) => room.live.guests.get(p.id));
    if (!ann || !bob) throw new Error("They are not here");
    for (let k = 0; k < 40; k++) {
      a.me.bet(FIELD, least);
      room.run(0.4);
      each((p) => p.me.bet(GO, 0));
      const before = money(a);
      swings();
      if (table(a).phase !== "told") {
        a.me.bet(TAKE, 0);
        room.run(0.6);
        continue;
      }
      expect(table<StayView>(a).late).toBeUndefined();
      expect(casinos.watched(ann)?.nerves).toBe(0);
      // Bob makes a scene.
      casinos.scene(bob);
      room.run(0.3);
      expect(table<StayView>(a).late).toBe(least);
      a.me.bet(LATE, 0);
      room.run(0.4);
      expect(money(a)).toBe(before + least);
      expect(a.me.score).toBe(money(a));
      expect(table<StayView>(a).late).toBeUndefined();
      // A bet too few they find too, when they count.
      expect(casinos.watched(ann)?.nerves).toBe(1);
      return;
    }
    throw new Error("It was never red");
  });
});
