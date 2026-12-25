/** Two friends in a casino: who sits where, whose money it is, and what is left after a reload (feedback 215). */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { levelOf } from "../casino/house";
import { placesOf } from "../casino/seats";
import { PULL, type SlotsView, TURNS } from "../casino/slots";
import { type City, defaults, Finder, makeCity } from "../map/index";
import { actionsOf, wanted } from "../play/actions";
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
/** A slot hall, with a row of machines. */
const HALL = [...new Finder(city).everyHouse()]
  .flatMap((h) => unitsOf(city, h))
  .find((u) => levelOf(u) === 1) as Unit;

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
  expect(a.me.unwanted).toBe(true);
  expect(walks(1)).toBe(true);
});
