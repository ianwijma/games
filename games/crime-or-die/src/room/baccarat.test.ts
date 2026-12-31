/** Two friends at one baccarat table, over the real messages: that both see the same card bend, and that the money is the same everywhere. */
import { HIDDEN } from "@games/cards";
import { LONGSIDE, SHORT } from "@games/cards/baccarat";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { AGAINST, BANK, bendAt, CARD, LOOKED, TAKE, takeAt } from "../casino/baccarat";
import type { BaccaratView } from "../casino/baccaratview";
import { FIELD, GO } from "../casino/board";
import { type Level, levelOf } from "../casino/house";
import { placesOf } from "../casino/seats";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { baccaratIn } from "../play/casinos";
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
const cards = (u: Unit) => placesOf(roomOf(u)).findIndex((p) => p.game === "baccarat");

let room: TestRoom;
let a: Page;
let b: Page;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
const table = (p: Page) => p.me.table as BaccaratView;
const money = (p: Page) => room.live.guests.get(p.id)?.money ?? 0;
/** Both of them sit down at the baccarat table in this house. */
function both(hall: Unit) {
  room = new TestRoom(city, settings, 2, 0.06);
  [a, b] = room.pages as [Page, Page];
  const [x, y] = onMapOf(hall, hall.wide / 2, -3);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x, y });
  room.run(1);
  for (const p of [a, b]) Object.assign(p.me.hero, { x, y, ...still });
  room.run(1);
  const place = cards(hall);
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
const withCards = (level: Level) =>
  houses.find((u) => !u.mall && levelOf(u) === level && cards(u) >= 0) as Unit;
const goes = (test: () => boolean, most = 60) => {
  for (let t = 0; t < most * 5 && !test(); t++) room.run(0.2);
  expect(test()).toBe(true);
};
/** Whoever has the card in their hand looks at both edges, and opens it. */
function bends(each: () => void = () => {}) {
  const p = [a, b].find((one) => table(one).bend?.turner === table(one).seat);
  const { bend } = table(a);
  if (!p || !bend) return room.run(0.2);
  for (const edge of [SHORT, LONGSIDE, 0] as const) {
    p.me.bet(bendAt(bend.id, edge), 0);
    room.run(0.3);
    each();
  }
}

test("both ways are there in a city: where nobody asks you are the bank yourself", () => {
  const all = houses.filter((u) => levelOf(u) !== null && cards(u) >= 0);
  for (const u of all) expect(baccaratIn(u)).toBe((levelOf(u) ?? 0) >= 2 ? "squeeze" : "bank");
  expect(new Set(all.map(baccaratIn)).size).toBe(2);
});

describe("in a casino", () => {
  beforeEach(() => both(withCards(2)));
  test("both see the same edges, nobody a card too early, and one of them wins what the other loses", () => {
    const began = money(a);
    const [least = 0] = table(a).chips;
    a.me.bet(FIELD, least);
    b.me.bet(FIELD + 1, least);
    room.run(0.4);
    expect(table(b).others[0]?.bet).toMatchObject({ side: AGAINST, much: least });
    expect([money(a), money(b)]).toEqual([began - least, began - least]);
    for (const p of [a, b]) p.me.bet(GO, 0);
    room.run(0.4);
    expect(table(a)).toMatchObject({ way: "squeeze", phase: "bend" });
    let seen = 0;
    for (let k = 0; k < 300 && table(a).phase === "bend"; k++) {
      bends(() => {
        const [va, vb] = [table(a), table(b)];
        expect(va.peek).toEqual(vb.peek);
        expect(va.hands).toEqual(vb.hands);
        const card = va.hands.flat().find(({ id }) => id === va.bend?.id);
        if (va.phase === "bend") expect(card?.card).toBe(HIDDEN);
        if (va.bend && va.bend.edges > 0) seen++;
      });
    }
    expect(seen).toBeGreaterThan(2);
    // The last card lies open, and nobody has a dollar of it yet.
    expect(table(a)).toMatchObject({ phase: "show", won: null });
    expect([money(a), money(b)]).toEqual([began - least, began - least]);
    goes(() => table(a).phase === "told");
    const { won } = table(a);
    const back = (side: number) => (won === 2 ? least : won === side ? least * 2 : 0);
    expect([money(a), money(b)]).toEqual([
      began - least + back(AGAINST),
      began - least + back(BANK),
    ]);
    expect([a.me.score, b.me.score]).toEqual([money(a), money(b)]);
  });

  test("who takes the price halfway has it at once, and the other one goes on", () => {
    const began = money(a);
    const [least = 0] = table(a).chips;
    for (const p of [a, b]) p.me.bet(FIELD, least);
    room.run(0.4);
    for (const p of [a, b]) p.me.bet(GO, 0);
    goes(() => (table(a).bend?.turner ?? null) !== null);
    a.me.bet(takeAt(table(a).step), 0);
    room.run(0.5);
    const { took } = table(a).mine ?? {};
    expect(took).toBeGreaterThan(0);
    expect(money(a)).toBe(began - least + (took ?? 0));
    expect(a.me.score).toBe(money(a));
    expect(table(b).others[0]?.bet?.took).toBe(took);
    expect(table(b).mine?.took).toBeNull();
  });
});

describe("in a back room", () => {
  beforeEach(() => both(withCards(0)));
  test("one is the bank, the other bets against it, and only they see their own two cards", () => {
    const began = money(a) + money(b);
    const [least = 0] = table(a).chips;
    const [bank, other] = table(a).holder === table(a).seat ? [a, b] : [b, a];
    bank.me.bet(FIELD, least);
    room.run(0.4);
    bank.me.bet(GO, 0);
    room.run(0.4);
    expect(table(other)).toMatchObject({ way: "bank", phase: "dare", pot: least, most: least });
    other.me.bet(FIELD, least);
    room.run(0.4);
    other.me.bet(GO, 0);
    room.run(0.4);
    expect(table(bank)).toMatchObject({ phase: "look", house: 0, leader: table(other).seat });
    const open = (p: Page, side: 0 | 1) =>
      table(p).hands[side].filter(({ card }) => card !== HIDDEN).length;
    expect([open(bank, BANK), open(bank, AGAINST)]).toEqual([2, 0]);
    expect([open(other, BANK), open(other, AGAINST)]).toEqual([0, 2]);
    for (const p of [bank, other]) p.me.bet(LOOKED, 0);
    room.run(0.4);
    for (let k = 0; k < 200 && !["hold", "told"].includes(table(a).phase); k++) {
      if (table(a).phase === "choose") for (const p of [a, b]) p.me.bet(CARD, 0);
      bends();
    }
    const { won } = table(a);
    if (table(bank).phase === "hold") {
      expect(table(bank).pot).toBe(won === 2 ? least : least * 2);
      bank.me.bet(TAKE, 0);
    }
    goes(() => table(a).phase === "bet" && table(b).phase === "bet");
    // It is between the two of them: the house has nothing to do with it.
    expect(money(a) + money(b)).toBe(began);
    const gain = won === 2 ? 0 : won === BANK ? least : -least;
    expect(money(bank) - began / 2).toBe(gain);
    expect([a.me.score, b.me.score]).toEqual([money(a), money(b)]);
    // And now the other one is the bank.
    expect(table(a).holder).toBe(table(other).seat);
  });
});
