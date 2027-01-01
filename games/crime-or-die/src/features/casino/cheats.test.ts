/** Two friends who cheat in a casino: the hidden card, a cough, a scene, a late chip, and what the house does about it. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { BET, type BlackjackView, DEAL, STAND } from "../../casino/blackjack";
import { FIELD, GO } from "../../casino/board";
import { NUMBERS, ROULETTE } from "../../casino/boards";
import type { BoardView } from "../../casino/boardview";
import type { GameName } from "../../casino/games";
import { FREE, levelOf } from "../../casino/house";
import { dealersOf, placesOf } from "../../casino/seats";
import { Finder } from "../../map/finder";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { actionsOf, wanted } from "../../play/actions";
import { type Page, TestRoom } from "../../room/testroom";
import { roomOf } from "../../shops/floors";
import type { Inside } from "../../shops/inside";
import { stuffKey } from "../../shops/pieces";
import type { Stand } from "../../shops/spots";
import type { Unit } from "../../shops/unit";
import { onMapOf, unitsOf } from "../../shops/units";
import { Eyes } from "./rules-eyes";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), traffic: 0, walkers: 1 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const has = (u: Unit, game: GameName) => placesOf(roomOf(u)).some((p) => p.game === game);
/** A slot hall with a table for blackjack and one for roulette. */
const HALL = [...new Finder(city).everyHouse()]
  .flatMap((h) => unitsOf(city, h))
  .find((u) => levelOf(u) === 1 && has(u, "roulette") && has(u, "blackjack")) as Unit;

let room: TestRoom;
let a: Page;
let b: Page;
let shop: Inside;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
/** Somebody who gets up again. */
const FELLED = { who: "walker", hurts: false };
const visitor = (p: Page) => {
  const v = room.live.guests.get(p.id);
  if (!v) throw new Error(`${p.id} is not here`);
  return v;
};
function goes(p: Page, at: { a: number; b: number }) {
  const [x, y] = onMapOf(HALL, at.a, at.b);
  Object.assign(p.me.hero, { x, y, ...still });
  p.me.inside = p.me.shops.get(HALL.key) as Inside;
}
const placeOf = (game: GameName) => {
  const place = placesOf(shop.room).find((p) => p.game === game);
  if (!place) throw new Error(`No ${game}`);
  return place;
};
/** On their feet right before a stool, and then on it. */
function sits(p: Page, game: GameName, stool = 0) {
  const at = placeOf(game).stools[stool] as Stand;
  goes(p, { a: at.a - at.da * 0.7, b: at.b - at.db * 0.7 });
  room.run(0.3);
  expect(p.me.play()).toBe(true);
  room.run(0.5);
}
/** Beside the dealer of this table. */
function peeks(p: Page, game: GameName) {
  const n = placeOf(game).n;
  const at = dealersOf(shop.room).find((d) => d.place.n === n) as { a: number; b: number };
  goes(p, { a: at.a + 0.62, b: at.b });
  room.run(0.4);
}
const house = () => room.live.town.systems.casinos.houseOf(HALL, 1);
beforeEach(() => {
  room = new TestRoom(city, settings, 2, 0.06);
  [a, b] = room.pages as [Page, Page];
  room.live.town.systems.casinos.stakes = { ...FREE, free: false };
  const [x, y] = onMapOf(HALL, HALL.wide / 2, -3);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x, y });
  room.run(1);
  for (const p of [a, b]) Object.assign(p.me.hero, { x, y, ...still });
  room.run(1);
  shop = a.me.shops.get(HALL.key) as Inside;
});

test("what they do adds up, it fades, and behind their back they see nothing", () => {
  const eyes = new Eyes();
  expect(eyes.nerves("a")).toBe(0);
  for (let k = 0; k < 3; k++) expect(eyes.does("a", "cough")).toBe(false);
  expect([eyes.nerves("a"), eyes.nerves("b")]).toEqual([1, 0]);
  eyes.step(40);
  expect(eyes.nerves("a")).toBe(0);
  // During a scene only who puts down a late chip adds anything. Whoever makes it does not cheat.
  eyes.scene();
  expect(eyes.blind).toBe(true);
  expect(eyes.nerves("b")).toBe(0);
  for (let k = 0; k < 30; k++) expect(eyes.does("a", "cough")).toBe(false);
  expect(eyes.nerves("a")).toBe(0);
  expect([eyes.does("a", "late"), eyes.does("a", "late")]).toEqual([false, false]);
  expect(eyes.nerves("a")).toBe(2);
  expect(eyes.does("a", "late")).toBe(true);
  eyes.step(7);
  expect(eyes.blind).toBe(false);
});

describe("the hidden card", () => {
  /** Ann has two cards, and nobody turned the one of the dealer yet. */
  const dealt = () => {
    for (let k = 0; k < 12; k++) {
      a.me.bet(BET, 10);
      a.me.bet(DEAL, 0);
      room.run(0.5);
      if ((a.me.table as BlackjackView).cards.phase === "turn") return;
      room.run(9);
    }
    throw new Error("Never two cards to choose with");
  };

  test("only who stands behind the dealer sees it, and a cough tells the table", () => {
    sits(a, "blackjack");
    dealt();
    expect(a.me.watched?.card).toBeNull();
    peeks(b, "blackjack");
    const card = b.me.watched?.card ?? -1;
    expect(card).toBeGreaterThanOrEqual(0);
    // Nobody at the table hears of it by themselves.
    const table = () => a.me.table as BlackjackView;
    expect(table().cards.dealer[1]).toBe(-1);
    expect(table().hint).toBeUndefined();
    expect(JSON.stringify(table())).not.toContain("hint");
    expect(wanted(actionsOf(b.me))?.sign).toBe("cough");
    wanted(actionsOf(b.me))?.act();
    room.run(0.5);
    expect(table().hint).toEqual([b.id, card]);
    expect(b.me.watched?.told).toBe(true);
    expect(b.me.cough()).toBe(false);
    a.me.bet(STAND, 0);
    room.run(1);
    // It really was that card.
    expect(table().cards.dealer[1]).toBe(card);
    expect(table().hint).toBeUndefined();
  });

  test("whoever keeps standing there is stared at, thrown out, and not let in again without other clothes", () => {
    sits(a, "blackjack");
    dealt();
    peeks(b, "blackjack");
    const inside = b.me.inside as Inside;
    let stared = 0;
    for (let k = 0; k < 90 && b.me.inside; k++) {
      room.run(0.5);
      if (b.me.watched?.nerves === 2) stared++;
    }
    expect(stared).toBeGreaterThan(2);
    expect(b.me.inside).toBeNull();
    expect(b.me.evicted).toBe(true);
    expect(b.me.hero.down).toBeGreaterThan(0);
    // It hurts, and nobody dies of it.
    room.run(3);
    expect(b.me.vitals.health).toBeLessThan(100);
    expect(b.me.vitals.health).toBeGreaterThan(75);
    // On the street, before the door.
    expect(inside.toRoom(b.me.hero.x, b.me.hero.y).b).toBeLessThan(0);
    // Ann did nothing, and plays on.
    expect(a.me.seat).not.toBeNull();
    room.run(4);
    const walksIn = () => {
      const [x, y] = onMapOf(HALL, shop.room.door, -1);
      Object.assign(b.me.hero, { x, y, ...still });
      room.run(0.2);
      b.wish = { push: 0.9, toward: Math.atan2(HALL.ux, -HALL.uy) };
      room.run(1.2);
      b.wish = {};
      return b.me.inside !== null;
    };
    expect(walksIn()).toBe(false);
    expect(b.me.unwanted).toBe("cheat");
    b.me.town.dress([200, 40, 40], null, null);
    room.run(0.5);
    expect(walksIn()).toBe(true);
  });
});

describe("a scene", () => {
  test("nobody looks at the tables for a while, and then one more chip fits on what came out", () => {
    sits(a, "roulette");
    goes(b, { a: HALL.wide / 2, b: 2.5 });
    room.run(0.3);
    const table = () => a.me.table as BoardView;
    a.me.bet(FIELD + NUMBERS, 10);
    a.me.bet(GO, 0);
    room.run(0.6);
    expect(table().phase).toBe("shows");
    for (let t = 0; t < ROULETTE.shows && table().phase === "shows"; t += 0.2) room.run(0.2);
    expect(table().phase).toBe("paid");
    expect(table().late).toBeUndefined();
    // Bob knocks somebody over.
    room.live.town.tally(shop.id, 0, 100, visitor(b), FELLED);
    room.run(0.4);
    expect(a.me.watched?.blind).toBe(true);
    const [number = 0] = table().result;
    expect(table().late).toEqual([number, 10]);
    const all = () => visitor(a).money + house().won;
    const [before, cash] = [all(), visitor(a).money];
    a.me.bet(3, 10);
    room.run(0.5);
    expect(visitor(a).money).toBe(cash - 10 + 360);
    expect(all()).toBe(before);
    expect(table().won - table().decided).toBeGreaterThanOrEqual(340);
    // Once in a round.
    expect(table().late).toBeUndefined();
    a.me.bet(3, 10);
    room.run(0.5);
    expect(visitor(a).money).toBe(cash - 10 + 360);
    expect(a.me.score).toBe(visitor(a).money);
  });

  test("nobody is put outside for them, however many they make (feedback 346)", () => {
    goes(b, { a: HALL.wide / 2, b: 2.5 });
    room.run(0.3);
    for (let k = 0; k < 6; k++) {
      room.live.town.tally(shop.id, k, 100, visitor(b), FELLED);
      room.run(k % 2 ? 1 : 6.3);
    }
    expect(b.me.inside).not.toBeNull();
    expect(room.live.town.systems.casinos.barred(visitor(b))).toEqual([]);
  });
});

test("a slot machine that breaks spits out coins, once", () => {
  goes(a, { a: HALL.wide / 2, b: 2.5 });
  room.run(0.4);
  const { thing } = placeOf("slots");
  const key = stuffKey(HALL, HALL, thing);
  const [cash, won] = [visitor(a).money, house().won];
  const [x, y] = onMapOf(HALL, (thing.a0 + thing.a1) / 2, (thing.b0 + thing.b1) / 2);
  room.live.town.tearDown(key, x, y, 0, 0, "steel", visitor(a));
  expect(house().won).toBe(won - 80);
  expect(visitor(a).money).toBeGreaterThanOrEqual(cash + 80);
  room.live.town.tearDown(key, x, y, 0, 0, "steel", visitor(a));
  expect(house().won).toBe(won - 80);
});
