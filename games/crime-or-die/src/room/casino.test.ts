/** Two friends in a casino: who sits where, whose money it is, and what is left after a reload (feedback 215). */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { type BoardView, FIELD, GO } from "../casino/board";
import { BOARDS, NUMBERS } from "../casino/boards";
import { HIDDEN } from "../casino/cards";
import { FREE, levelOf } from "../casino/house";
import { IN, type PokerView, STAY } from "../casino/poker";
import { type Place, placesOf } from "../casino/seats";
import { PULL, type SlotsView, TURNS } from "../casino/slots";
import { type City, defaults, Finder, makeCity } from "../map/index";
import { actionsOf, wanted } from "../play/actions";
import { roomOf } from "../shops/floors";
import type { Inside } from "../shops/inside";
import type { Stand } from "../shops/layout";
import { onMapOf, type Unit, unitsOf } from "../shops/units";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), traffic: 0, walkers: 1 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
/** A slot hall, with rows of machines and a table for roulette. */
const HALL = [...new Finder(city).everyHouse()]
  .flatMap((h) => unitsOf(city, h))
  .find(
    (u) => levelOf(u) === 1 && placesOf(roomOf(u)).some((p) => p.thing.thing === "roulette"),
  ) as Unit;

let room: TestRoom;
let a: Page;
let b: Page;
let shop: Inside;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
/** Right before this stool of this machine, on their feet. */
function stands(p: Page, place: number, stool = 0) {
  const at = placesOf(shop.room)[place]?.stools[stool] as Stand;
  const own = p.me.shops.get(HALL.key) as Inside;
  const [x, y] = onMapOf(HALL, at.a - at.da * 0.7, at.b - at.db * 0.7);
  Object.assign(p.me.hero, { x, y, ...still });
  p.me.inside = own;
}
const visitor = (p: Page) => {
  const v = room.live.guests.get(p.id);
  if (!v) throw new Error(`${p.id} is not here`);
  return v;
};
const slots = (p: Page) => p.me.table as SlotsView;
const house = () => room.live.town.casinos.houseOf(HALL, 1);
beforeEach(() => {
  room = new TestRoom(city, settings, 2, 0.06);
  [a, b] = room.pages as [Page, Page];
  const [x, y] = onMapOf(HALL, HALL.wide / 2, -3);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x, y });
  room.run(1);
  for (const p of [a, b]) Object.assign(p.me.hero, { x, y, ...still });
  room.run(1);
  shop = a.me.shops.get(HALL.key) as Inside;
  stands(a, 0);
  stands(b, 3);
  room.run(0.4);
});

describe("sitting down", () => {
  test("a tap does it, a friend sees it, and nobody else gets that stool", () => {
    expect(wanted(actionsOf(a.me))?.label).toBe("Play: slot machine");
    wanted(actionsOf(a.me))?.act();
    room.run(0.5);
    expect(slots(a)).toMatchObject({ game: "slots", round: 0, sum: 0, purse: 1000 });
    expect(b.others[0]?.state).toBe("plays");
    // The friend comes to the same machine.
    stands(b, 0);
    room.run(0.3);
    const other = b.me.gameHere();
    expect(other?.place.n === a.me.seat?.place.n && other?.stool === a.me.seat?.stool).toBe(false);
    // Also when their page did not know yet.
    const { place, stool } = a.me.seat as NonNullable<typeof a.me.seat>;
    expect(room.live.town.casinos.sit(visitor(b), HALL, place.n, stool)).toBe(false);
  });

  test("walking gets them up, and so does somebody who knocks them down", () => {
    a.me.play();
    room.run(1.2);
    expect(a.me.seat).not.toBeNull();
    a.wish = { push: 1, toward: 0 };
    room.run(0.2);
    a.wish = {};
    expect(a.me.seat).toBeNull();
    room.run(0.4);
    expect(room.live.town.casinos.has(visitor(a))).toBe(false);
    expect(a.me.inside).not.toBeNull();
    b.me.play();
    room.run(1);
    b.me.hero.down = 1;
    room.run(0.4);
    expect(b.me.seat).toBeNull();
    expect(room.live.town.casinos.has(visitor(b))).toBe(false);
  });
});

describe("playing", () => {
  test("the owner's device draws, and every dollar is somewhere", () => {
    a.me.play();
    room.run(0.6);
    const all = visitor(a).money + house().purse;
    for (let k = 1; k <= 12; k++) {
      const before = a.me.score;
      expect(a.me.bet(PULL, 5)).toBe(true);
      // At once on their own page.
      expect(a.me.score).toBe(before - 5);
      room.run(0.4);
      const { round, won } = slots(a);
      expect(round).toBe(k);
      expect(a.me.score).toBe(before - 5);
      room.run(TURNS + 0.4);
      expect(a.me.score).toBe(before - 5 + won);
      expect(visitor(a).money).toBe(a.me.score);
      expect(visitor(a).money + house().purse).toBe(all);
    }
    expect(slots(a).sum).toBe(a.me.score - 250);
  });

  test("a page that asks for too much gets nothing", () => {
    a.me.play();
    room.run(0.6);
    visitor(a).money = 3;
    a.me.town.bets(a.me, PULL, 20);
    room.run(0.5);
    expect(slots(a).round).toBe(0);
    // And hears what they really have.
    expect(a.me.score).toBe(3);
  });

  test("whoever gets up or leaves in the middle of a pull keeps what they won", () => {
    a.me.play();
    room.run(0.6);
    const own = visitor(a);
    // Until a pull that wins something.
    for (let k = 0; k < 60; k++) {
      a.me.bet(PULL, 1);
      room.run(0.4);
      if (slots(a).won > 0) break;
      room.run(TURNS);
    }
    const { won } = slots(a);
    expect(won).toBeGreaterThan(0);
    const before = own.money;
    // A save counts it already.
    expect(room.live.save().kept[a.id]?.money).toBe(before + won);
    a.me.getUpFromTable();
    room.run(0.4);
    expect(own.money).toBe(before + won);
    expect(a.me.score).toBe(before + won);
  });

  test("after a reload of the owner the purse is as empty as it was, and nobody sits there", () => {
    b.me.play();
    room.run(0.6);
    expect(room.live.town.casinos.has(visitor(b))).toBe(true);
    house().gives(600);
    const kept = room.save();
    expect(kept.purses).toEqual([[HALL.key, 400]]);
    room.reload(kept);
    room.run(2);
    expect(house().purse).toBeGreaterThanOrEqual(400);
    expect(house().purse).toBeLessThan(420);
    room.run(3);
    // Their page still thought that they sat there.
    expect(b.me.seat).toBeNull();
    expect(room.live.town.casinos.has(visitor(b))).toBe(false);
  });
});

describe("one table for two", () => {
  /** At a table where everybody bets on the same ball. */
  const both = () => {
    // With a quota, so the purse does not fill up again by itself.
    room.live.town.casinos.stakes = { ...FREE, free: false };
    const place = placesOf(shop.room).findIndex((p) => p.thing.thing === "roulette");
    stands(a, place, 0);
    stands(b, place, 2);
    room.run(0.3);
    expect([a.me.play(), b.me.play()]).toEqual([true, true]);
    room.run(0.6);
  };
  const board = (p: Page) => p.me.table as BoardView;

  test("one ball for both of them, and each sees the chips of the other", () => {
    both();
    expect(a.me.seat?.place.n).toBe(b.me.seat?.place.n);
    a.me.bet(FIELD + NUMBERS, 50);
    b.me.bet(FIELD + NUMBERS + 1, 25);
    b.me.bet(FIELD + 7, 10);
    room.run(0.4);
    expect(board(a).mates).toEqual([[b.me.seat?.stool, b.id]]);
    expect(board(a).others[0]?.bets).toEqual([
      [NUMBERS + 1, 25],
      [7, 10],
    ]);
    // Not before the last bet.
    expect([board(a).result, board(b).result]).toEqual([[], []]);
    const all = visitor(a).money + visitor(b).money + house().purse + 85;
    a.me.bet(GO, 0);
    b.me.bet(GO, 0);
    room.run(0.6);
    expect(board(a).phase).toBe("shows");
    expect(board(a).result).toEqual(board(b).result);
    // Too late.
    const before = a.me.score;
    a.me.bet(FIELD + 3, 10);
    room.run(0.6);
    expect(a.me.score).toBe(before);
    room.run(BOARDS.roulette.shows + 1);
    expect(board(a).phase).toBe("paid");
    expect(visitor(a).money + visitor(b).money + house().purse).toBe(all);
    expect(a.me.score).toBe(visitor(a).money);
  });

  test("somebody whose line drops keeps what lies there, and it still counts", () => {
    both();
    a.me.bet(FIELD + NUMBERS, 50);
    b.me.bet(FIELD + NUMBERS + 1, 50);
    b.me.bet(GO, 0);
    room.run(0.5);
    room.lose(b, 1.5, () => a.me.bet(GO, 0));
    room.run(1);
    expect(board(a).round).toBe(1);
    expect(board(b).round).toBe(1);
    expect(board(b).mine).toEqual([[NUMBERS + 1, 50]]);
  });
});

test("fast poker: a friend's cards are never on your page before the end, and no dollar is lost", () => {
  const { casinos } = room.live.town;
  casinos.stakes = { ...FREE, free: false };
  const unit = [...new Finder(city).everyHouse()]
    .flatMap((h) => unitsOf(city, h))
    .find((u) => levelOf(u) === 0 && placesOf(roomOf(u)).some((p) => p.game === "poker")) as Unit;
  const place = placesOf(roomOf(unit)).find((p) => p.game === "poker") as Place;
  const sits = (p: Page, stool: number) => {
    const at = place.stools[stool] as Stand;
    const [x, y] = onMapOf(unit, at.a, at.b);
    Object.assign(visitor(p).hero, { x, y });
    visitor(p).money = 500;
    expect(casinos.sit(visitor(p), unit, place.n, stool)).toBe(true);
  };
  sits(a, 0);
  sits(b, 1);
  const table = (p: Page) => casinos.view(visitor(p)) as PokerView;
  const all = () => visitor(a).money + visitor(b).money + casinos.houseOf(unit, 0).purse;
  const begin = all();
  let hands = 0;
  for (let k = 0; k < 4000 && hands < 6; k++) {
    for (const p of [a, b]) {
      const v = table(p);
      casinos.ask(visitor(p), v.phase === "wait" ? IN : STAY, 0);
      for (const s of v.seats) {
        if (s.seat !== v.seat && v.phase !== "show") {
          expect(s.cards.every((c) => c === HIDDEN)).toBe(true);
        }
      }
    }
    const { round } = table(a);
    casinos.step();
    if (table(a).round > round) hands++;
    // In between it lies on the table.
    if (["wait", "show"].includes(table(a).phase)) expect(all()).toBe(begin);
    else expect(all()).toBeLessThanOrEqual(begin);
  }
  expect(hands).toBe(6);
  expect(table(a).seats.filter((s) => s.guest)).toHaveLength(2);
});

test("with heat 2 a slot hall keeps its door shut, and a back room does not", () => {
  const [x, y] = onMapOf(HALL, shop.room.door, -1);
  const walks = (heat: number) => {
    visitor(a).law.heat = heat;
    Object.assign(a.me.hero, { x, y, ...still });
    a.me.inside = null;
    room.run(0.3);
    a.wish = { push: 0.9, toward: Math.atan2(HALL.ux, -HALL.uy) };
    room.run(1.2);
    a.wish = {};
    return a.me.inside !== null;
  };
  expect(walks(2)).toBe(false);
  expect(a.me.unwanted).toBe("heat");
  expect(walks(1)).toBe(true);
});
