/** Two friends in a casino: who sits where, whose money it is, and what is left after a reload (feedback 215). */
import { HIDDEN, priceOf } from "@games/cards/poker";
import { isOver, ready } from "@games/wheels/slots";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { FIELD, GO } from "../../casino/board";
import { NUMBERS, ROULETTE } from "../../casino/boards";
import type { BoardView } from "../../casino/boardview";
import { levelOf } from "../../casino/house";
import { entryOf, IN, SEEN, STAY } from "../../casino/poker";
import type { PokerView } from "../../casino/pokerview";
import { type Place, placesOf } from "../../casino/seats";
import {
  type Bought,
  BUY,
  MACHINES,
  PULL,
  SKIP,
  type SlotsView,
  SPINS,
  TICK,
} from "../../casino/slots";
import { Finder } from "../../map/finder";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { actionsOf, wanted } from "../../play/actions";
import { type Page, TestRoom } from "../../room/testroom";
import { roomOf } from "../../shops/floors";
import type { Inside } from "../../shops/inside";
import type { Stand } from "../../shops/spots";
import type { Unit } from "../../shops/unit";
import { onMapOf, unitsOf } from "../../shops/units";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), traffic: 0, walkers: 1, railway: false },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
/** A slot hall, with rows of machines and a table for roulette. */
const HALL = [...new Finder(city).everyHouse()]
  .flatMap((h) => unitsOf(city, h))
  .find(
    (u) => levelOf(u) === 1 && placesOf(roomOf(u)).some((p) => p.thing.thing === "roulette"),
  ) as Unit;
/** Two of its slot machines, not next to each other. */
const [FIRST = 0, , , OTHER = 0] = placesOf(roomOf(HALL)).flatMap((p, k) =>
  p.game === "slots" ? [k] : [],
);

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
const house = () => room.live.town.systems.casinos.houseOf(HALL, 1);
beforeEach(() => {
  room = new TestRoom(city, settings, 2, 0.06);
  [a, b] = room.pages as [Page, Page];
  const [x, y] = onMapOf(HALL, HALL.wide / 2, -3);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x, y });
  room.run(1);
  for (const p of [a, b]) Object.assign(p.me.hero, { x, y, ...still });
  room.run(1);
  shop = a.me.shops.get(HALL.key) as Inside;
  // The owner's device does not believe one jump from the street to a machine far from the door. The second time they are inside.
  for (let k = 0; k < 2; k++) {
    stands(a, FIRST);
    stands(b, OTHER);
    room.run(0.4);
  }
});

describe("sitting down", () => {
  test("a tap does it, a friend sees it, and nobody else gets that stool", () => {
    expect(wanted(actionsOf(a.me))?.label).toBe("Play: slot machine");
    wanted(actionsOf(a.me))?.act();
    room.run(0.5);
    expect(slots(a)).toMatchObject({ game: "slots", level: 1, round: 0, sum: 0, bought: null });
    expect(b.others[0]?.state).toBe("plays");
    // The friend comes to the same machine.
    stands(b, FIRST);
    room.run(0.3);
    const other = b.me.gameHere();
    expect(other?.place.n === a.me.seat?.place.n && other?.stool === a.me.seat?.stool).toBe(false);
    // Also when their page did not know yet.
    const { place, stool } = a.me.seat as NonNullable<typeof a.me.seat>;
    expect(room.live.town.systems.casinos.sit(visitor(b), HALL, place.n, stool)).toBe(false);
  });

  test("the walking keys leave them there, and E or somebody who knocks them down gets them up", () => {
    a.me.play();
    room.run(1.2);
    expect(a.me.seat).not.toBeNull();
    // Whoever steers in a game with them stays there, however long that takes (feedback 343).
    a.wish = { push: 1, toward: 0, run: true };
    room.run(2.5);
    a.wish = {};
    expect(a.me.seat).not.toBeNull();
    expect(room.live.town.systems.casinos.plays(visitor(a))).toBe(true);
    a.me.use();
    room.run(0.2);
    expect(a.me.seat).toBeNull();
    room.run(0.4);
    expect(room.live.town.systems.casinos.plays(visitor(a))).toBe(false);
    expect(a.me.inside).not.toBeNull();
    b.me.play();
    room.run(1);
    b.me.hero.down = 1;
    room.run(0.4);
    expect(b.me.seat).toBeNull();
    expect(room.live.town.systems.casinos.plays(visitor(b))).toBe(false);
  });
});

describe("playing", () => {
  test("the owner's device draws, and every dollar is somewhere", () => {
    a.me.play();
    room.run(0.6);
    const all = visitor(a).money + house().won;
    const before = a.me.score;
    expect(a.me.bet(BUY, 50)).toBe(true);
    // At once on their own page.
    expect(a.me.score).toBe(before - 50);
    room.run(0.4);
    let paid = 0;
    for (let k = 1; k <= 12; k++) {
      const { bought } = slots(a);
      if (!bought || isOver(bought.card)) break;
      a.me.bet(PULL, 0);
      room.run(0.4);
      expect(slots(a).round).toBe(k);
      // The page hears where the drums stop, and the money waits for a task.
      expect(a.me.score).toBe(before - 50 + paid);
      room.run(SPINS + 0.2);
      const card = (slots(a).bought as Bought).card;
      const [square] = ready(MACHINES[1], card);
      a.me.bet(square === undefined ? SKIP : TICK + square, 0);
      room.run(1.2);
      paid = (slots(a).bought as Bought).won;
      expect(a.me.score).toBe(before - 50 + paid);
      expect(visitor(a).money).toBe(a.me.score);
      expect(visitor(a).money + house().won).toBe(all);
    }
    expect(paid).toBeGreaterThan(0);
    expect(slots(a).sum).toBe(a.me.score - 250);
  });

  test("a page that asks for too much gets nothing", () => {
    a.me.play();
    room.run(0.6);
    visitor(a).money = 3;
    a.me.town.systems.casinos.ask(a.me, BUY, 50);
    room.run(0.5);
    expect(slots(a).bought).toBeNull();
    // And hears what they really have.
    expect(a.me.score).toBe(3);
  });

  test("whoever gets up in the middle of a card finds it again, and a save gives it back", () => {
    a.me.play();
    room.run(0.6);
    const own = visitor(a);
    a.me.bet(BUY, 50);
    room.run(0.4);
    a.me.bet(PULL, 0);
    room.run(SPINS + 0.6);
    const { bought } = slots(a);
    expect(bought?.card).toMatchObject({ turn: 1, pulls: 2 });
    const before = own.money;
    // Nine turns are left. After a reload the machines are new, so the money comes back.
    expect(room.live.save().kept[a.id]?.money).toBe(before + 50);
    a.me.getUpFromTable();
    room.run(0.4);
    expect(own.money).toBe(before);
    a.me.play();
    room.run(0.6);
    expect(slots(a).bought).toEqual(bought);
  });

  test("after a reload of the owner nobody sits there any more", () => {
    b.me.play();
    room.run(0.6);
    expect(room.live.town.systems.casinos.plays(visitor(b))).toBe(true);
    room.reload(room.save());
    room.run(5);
    // Their page still thought that they sat there.
    expect(b.me.seat).toBeNull();
    expect(room.live.town.systems.casinos.plays(visitor(b))).toBe(false);
  });
});

describe("one table for two", () => {
  /** At a table where everybody bets on the same ball. */
  const both = () => {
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
    const all = visitor(a).money + visitor(b).money + house().won + 85;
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
    // Until the ball lies still, and then the same for both of them.
    expect(board(a).roll).toMatchObject({
      thrown: board(b).roll?.thrown,
      seed: board(b).roll?.seed,
    });
    for (let t = 0; t < ROULETTE.shows && board(a).phase === "shows"; t += 0.2) room.run(0.2);
    room.run(0.4);
    expect([board(a).phase, board(b).phase]).toEqual(["paid", "paid"]);
    expect(visitor(a).money + visitor(b).money + house().won).toBe(all);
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
  const { casinos } = room.live.town.systems;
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
  const own = (p: Page) => visitor(p).money + casinos.owed(visitor(p));
  const all = () => own(a) + own(b) + casinos.houseOf(unit, 0).won;
  const begin = all();
  /** What their page asks for: to be in the next hand, what they won, or to stay. */
  const asks = (p: Page) => {
    const v = table(p);
    const { money } = visitor(p);
    if (["rest", "show"].includes(v.cards.phase)) {
      casinos.ask(visitor(p), SEEN, 0);
      casinos.ask(visitor(p), IN, entryOf(v, money));
    } else {
      const price = priceOf(v.cards, v.seat, "stay", money);
      if (price !== null) casinos.ask(visitor(p), STAY, price);
    }
  };
  let ended = 0;
  for (let k = 0; k < 4000 && ended < 6; k++) {
    for (const p of [a, b]) {
      asks(p);
      const { cards, seat } = table(p);
      for (const s of cards.seats) {
        if (s.seat === seat || cards.phase === "show") continue;
        expect(s.cards.every((c) => c === HIDDEN)).toBe(true);
        expect(s.under, "what is under the cup of a friend").toBeNull();
      }
    }
    casinos.step();
    const { cards, round } = table(a);
    if (cards.phase !== "show") continue;
    ended = round;
    // In the middle of a hand some of it lies on the table. What all of them left there stays for the next one.
    expect(all() + cards.left).toBe(begin);
  }
  expect(ended).toBe(6);
  expect(table(a).guests).toHaveLength(2);
});

test("a casino lets everybody in, however much the police want them (row 408)", () => {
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
  for (const heat of [0, 2, 5]) expect(walks(heat), `heat ${heat}`).toBe(true);
  expect(a.me.unwanted).toBeNull();
});
