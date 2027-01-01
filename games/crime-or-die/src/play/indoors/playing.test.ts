/**
 * Somebody on a stool of a casino, who plays alone: which stool they get, what they have on a table when they get up in one way or another,
 * and how they are thrown out. On paper, but the house, the shop around them and what the town does with it are those of the game: there is
 * only no city, and nobody walks.
 */
import { describe, expect, test, vi } from "vitest";
import { BET, DEAL, SEEN } from "../../casino/blackjack";
import { FIELD, LATE } from "../../casino/board";
import { NUMBERS } from "../../casino/boards";
import { dealersOf, placesOf } from "../../casino/seats";
import { BUY } from "../../casino/slots";
import { STEP } from "../../drive/car";
import { Inside } from "../../shops/inside";
import type { ThingName } from "../../shops/kind";
import type { Rect, Stand } from "../../shops/spots";
import type { Guest } from "../guest";
import { Indoors } from "../indoors";
import { type HouseName, type How, PaperHouse, THROW } from "../testcasino";
import { Town } from "../town";
import { Playing } from "./playing";

const { sitDown, standUp, bets, throwsDice, tableOf, watched, cough, barred } = Town.prototype;
/** To the millimetre: what is behind that is another number on another machine. */
const mm = (all: readonly number[]) => all.map((n) => Math.round(n * 1000) / 1000 || 0);

interface More extends How {
  walls?: readonly Rect[];
  /** Where a customer stands. */
  customer?: Stand;
}
/** Somebody with $1000 who just came in, far from everything. */
function start(
  house: HouseName = "casino",
  things: readonly ThingName[] = ["roulette", "blackjack"],
  { walls = [], customer, ...how }: More = {},
) {
  const hall = new PaperHouse(house, things, how);
  // At a slant on the map, or nobody sees that two ways are mixed up.
  Object.assign(hall.unit, { x: 300, y: 500, ux: 0.6, uy: -0.8 });
  const { room, unit, taken, casinos } = hall;
  Object.assign(room, {
    ...{ kind: unit.kind, wide: 400, deep: 60, door: 7, half: 1, inner: 5, split: 60 },
    ...{ walls, counters: [], tills: [], spots: customer ? [customer] : [{ a: 1, b: 50 }] },
  });
  if (room.halls) {
    const exits = [{ a: 7, b: 0, da: 0, db: -1, half: 1 }];
    const stalls = room.halls.stalls.map((s) => ({ ...s, room: {} }));
    Object.assign(room.halls, { stalls, exits, lifts: [], posts: [] });
  }
  const inside = new Inside(unit, room, taken);
  const shows: unknown[][] = [];
  const flash = (...what: unknown[]) => void shows.push(what);
  const town = Object.assign(hall.town, {
    ...{ casinos, systems: { casinos }, flash },
    ...{ sitDown, standUp, bets, throwsDice, tableOf, watched, cough, barred },
  }) as unknown as Town;

  // What a player can do in a shop is that of the game. Here they only have what this looks at.
  const me: Indoors & { score: number } = Object.create(Indoors.prototype);
  const hero = { x: 0, y: 0, h: 0, v: 0, dx: 1, dy: 0, down: 0 };
  const flown: number[][] = [];
  const earns: number[] = [];
  Object.assign(me, {
    ...{ town, hero, inside, friends: [], score: 1000 },
    ...{ plays: new Playing(me), care: { inBed: null }, lifts: { hoist: null, lifting: null } },
    flies: (vx: number, vy: number) => void flown.push([vx, vy]),
    send(to: object) {
      // As `send` in `doors.ts`: whoever is sent somewhere is not in a shop.
      me.inside = null;
      Object.assign(hero, to);
    },
  });
  const self = {
    ...{ id: undefined, hero },
    get shop() {
      return me.inside?.id ?? 0;
    },
    get cash() {
      return me.cash;
    },
    spends: (much: number) => me.spends(much),
    earned(much: number) {
      earns.push(much);
      me.score += much;
    },
    takes: () => false,
  } as unknown as Guest;
  Object.defineProperty(me, "self", { value: self });
  (hall.guests as unknown[]).push(self);

  const goes = (a: number, b: number) => {
    [hero.x, hero.y] = inside.toMap(a, b);
  };
  const stoolOf = (k = 0, stool = 0) => placesOf(room)[k]?.stools[stool] as Stand;
  /** They sit down there. */
  const sits = (k = 0, stool = 0) => {
    const at = stoolOf(k, stool);
    goes(at.a, at.b);
    expect(me.play()).toBe(true);
  };
  const steps = (seconds: number) => {
    for (let t = 0; t < seconds - 1e-9; t += STEP) {
      hall.step();
      me.keepsOut();
      if (me.seat) me.playing();
    }
  };
  goes(5, 50);
  return { hall, me, hero, town, inside, self, flown, earns, shows, goes, stoolOf, sits, steps };
}
type Own = ReturnType<typeof start>;

describe("what somebody has on a table", () => {
  /** $25 lies on a number, and the ball does not roll yet. */
  const plays = (own: Own = start()) => {
    own.sits();
    expect(own.me.bet(FIELD, 25)).toBe(true);
    expect(own.me.score).toBe(975);
    return own;
  };
  const back = ({ me, earns }: Own) => [me.score, earns];

  test("is theirs when they get up, once, however often they do", () => {
    const own = plays();
    expect(own.me.getUpFromTable()).toBe(true);
    expect(back(own)).toEqual([1000, [25]]);
    expect(own.me.getUpFromTable()).toBe(false);
    own.me.leaveTable();
    own.town.standUp(own.self);
    own.steps(1);
    expect(back(own)).toEqual([1000, [25]]);
    expect(own.hall.casinos.view(own.self)).toBeNull();
  });
  test("is theirs when they are knocked over or leave the room, once", () => {
    const own = plays();
    own.me.leaveTable();
    own.me.leaveTable();
    expect(back(own)).toEqual([1000, [25]]);
    expect(own.me.seat).toBeNull();
  });
  test("is theirs when what they sit at breaks, as when the building burns down around them", () => {
    const own = plays();
    own.steps(1);
    expect(back(own)).toEqual([975, []]);
    const [place] = placesOf(own.hall.room);
    if (place) own.hall.taken.add(own.hall.keyOf(place));
    own.steps(STEP);
    expect(own.me.seat).toBeNull();
    expect(back(own)).toEqual([1000, [25]]);
    own.steps(1);
    expect(back(own)).toEqual([1000, [25]]);
  });
  test("comes along when they sit down somewhere else before the town heard that they got up", () => {
    const own = plays();
    own.me.seat = null;
    own.sits(1);
    expect(back(own)).toEqual([1000, [25]]);
    own.me.leaveTable();
    expect(back(own)).toEqual([1000, [25]]);
  });
  test("is for the house when they are thrown out, and they get none of it on their way", () => {
    const own = plays();
    const { me, hall, hero, inside, flown, town } = own;
    // They have had enough of them.
    type Rules = Record<"looksAt" | "throwOut", (who: Guest, ...all: object[]) => void>;
    const rules = hall.casinos as unknown as Rules;
    const looks = vi.spyOn(rules, "looksAt").mockImplementationOnce((who) => {
      looks.mockRestore();
      rules.throwOut(who, hall.unit, hall.shop);
    });
    const { won } = hall.casinos.houseOf(hall.shop, 2);
    town.now = 500;
    own.steps(STEP);
    expect(back(own)).toEqual([975, []]);
    expect(hall.casinos.houseOf(hall.shop, 2).won).toBe(won + 25);
    expect([me.seat, me.inside]).toEqual([null, null]);
    expect(me.evicted).toBe(true);
    // Before the door, with their back to it.
    expect(mm(Object.values(inside.toRoom(hero.x, hero.y)))).toEqual([7, -1.2]);
    expect(mm([hero.dx, hero.dy])).toEqual([-0.8, -0.6]);
    expect(flown.map(mm)).toEqual([[-6, -4.5]]);
    own.steps(3);
    me.leaveTable();
    expect(back(own)).toEqual([975, []]);
    expect(flown).toHaveLength(1);
  });
  test("a card for a slot machine stays in there, and is neither paid back nor bought again", () => {
    const own = start("backroom", ["bandit"]);
    own.sits();
    own.me.bet(BUY, 50);
    expect(back(own)).toEqual([950, []]);
    own.me.getUpFromTable();
    expect(back(own)).toEqual([950, []]);
    own.sits();
    expect(own.me.table).toMatchObject({ game: "slots", bought: { price: 50 }, sum: 0 });
    expect(back(own)).toEqual([950, []]);
  });
});

describe("a bet", () => {
  test("goes to the town as they say it, up to all that they have", () => {
    const { me, sits } = start();
    expect(me.bet(FIELD, 5)).toBe(false);
    me.throwDice(1, THROW);
    sits();
    me.score = 25;
    expect(me.bet(FIELD, 26)).toBe(false);
    expect(me.bet(FIELD + NUMBERS, 25)).toBe(true);
    expect([me.score, me.table]).toMatchObject([0, { game: "roulette", mine: [[NUMBERS, 25]] }]);
  });
  test("is not there without a table, and neither are the dice of somebody who stands", () => {
    const { me, hall, sits, town } = start("casino", ["craps"]);
    const throws = vi.spyOn(hall.casinos, "throws");
    me.throwDice(1, THROW);
    expect(throws).not.toHaveBeenCalled();
    expect(me.table).toBeNull();
    sits();
    me.throwDice(4, THROW);
    expect(throws.mock.calls).toEqual([[me.self, 4, THROW]]);
    expect(me.table).toEqual(town.tableOf(me.self));
    expect(me.table).not.toBeNull();
  });
  test("a late one does nothing while nothing came out yet", () => {
    const { me, sits } = start();
    sits();
    expect(me.bet(LATE, 25)).toBe(true);
    expect(me.score).toBe(1000);
  });
});

describe("a stool", () => {
  test("is there from so close, and not one step further", () => {
    const { me, goes, stoolOf } = start();
    const { a, b } = stoolOf();
    const from = (far: number) => {
      goes(a, b - far);
      const game = me.gameHere();
      return game && [game.place.n, game.stool];
    };
    expect([from(0), from(1.24), from(1.26)]).toEqual([[0, 0], [0, 0], null]);
  });
  test("is the closest one that is free", () => {
    const { me, goes, stoolOf, inside } = start("casino", ["bandit", "bandit"], { apart: 1.5 });
    const [one, two] = [stoolOf(0), stoolOf(1)];
    const at = (part: number) => {
      goes(one.a + (two.a - one.a) * part, one.b);
      return me.gameHere()?.place.n;
    };
    expect([at(0.45), at(0.55)]).toEqual([0, 1]);
    const [x, y] = inside.toMap(two.a, two.b);
    me.friends = [{ shop: inside.id, x: x + 0.49, y }] as never;
    expect(at(0.55)).toBe(0);
    me.friends = [{ shop: inside.id, x, y: y + 0.51 }] as never;
    expect(at(0.55)).toBe(1);
    me.friends = [{ shop: inside.id + 1, x, y }] as never;
    expect(at(0.55)).toBe(1);
  });
  test("is not there in a shop that has machines only to look at, nor beside the casino of a mall", () => {
    const shop = start();
    const { a, b } = shop.stoolOf();
    shop.goes(a, b);
    Object.assign(shop.hall.unit, { kind: { ...shop.hall.unit.kind, id: "guns" } });
    expect(shop.me.gameHere()).toBeNull();
    expect(shop.me.play()).toBe(false);
    const mall = start("grand", ["bandit"], { mall: true });
    const at = mall.stoolOf();
    mall.goes(at.a, at.b);
    expect(mall.me.gameHere()).not.toBeNull();
    // The casino is further on, and here it is the hall itself.
    Object.assign(mall.hall.room.halls?.stalls[0]?.rect ?? {}, { a0: 300 });
    Object.assign(mall.hall.unit, { kind: { ...mall.hall.unit.kind, id: "guns" } });
    expect(mall.me.gameHere()).toBeNull();
  });
  test("is only for who stands there with nothing else to do, and not at what is broken", () => {
    const own = start();
    const { me, hero, inside, goes, stoolOf, hall } = own;
    const { a, b } = stoolOf();
    goes(a, b);
    const isThere = () => me.gameHere() !== null;
    const busy: Record<string, [of: object, on: object, off: object]> = {
      "on the floor": [hero, { down: 0.5 }, { down: 0 }],
      "in bed": [me, { inBed: {} }, { inBed: null }],
      "in the lift": [me, { hoist: {} }, { hoist: null }],
      "on an escalator": [me, { lifting: {} }, { lifting: null }],
      "on that stool": [me, { seat: {} }, { seat: null }],
      "on the street": [me, { inside: null }, { inside }],
    };
    for (const [how, [of, on, off]] of Object.entries(busy)) {
      Object.assign(of, on);
      expect(isThere(), how).toBe(false);
      expect(me.play(), how).toBe(false);
      Object.assign(of, off);
      expect(isThere(), `no more ${how}`).toBe(true);
    }
    hall.taken.add(hall.keyOf(hall.placeOf("roulette")));
    expect(isThere()).toBe(false);
  });
  test("nobody asks the town about a table while they sit at none", () => {
    const { me, town } = start();
    const [stands, asks] = [vi.spyOn(town, "standUp"), vi.spyOn(town, "tableOf")];
    asks.mockReturnValue({} as never);
    me.leaveTable();
    me.playing();
    expect(me.table).toBeNull();
    // On a page each of these would be one more report.
    expect([stands.mock.calls, asks.mock.calls]).toEqual([[], []]);
  });
  test("is in the shop where they sat down, wherever they think that they are", () => {
    const { me, inside, sits } = start();
    sits();
    me.inside = null;
    me.playing();
    expect(me.inside).toBe(inside);
  });
  test("is theirs at once: they sit on it, look at the game, and who stood there makes room", () => {
    const { stools } = placesOf(new PaperHouse("casino", ["roulette"]).room)[0] as {
      stools: Stand[];
    };
    const own = start("casino", ["roulette"], { customer: stools[1] as Stand });
    const { me, hero, inside, stoolOf, goes, hall } = own;
    const at = stoolOf(0, 1);
    const close = () => inside.people.filter((p) => Math.hypot(p.a - at.a, p.b - at.b) < 0.5);
    expect(close().length).toBeGreaterThan(0);
    goes(at.a, at.b - 0.3);
    hero.v = 2;
    expect(me.play()).toBe(true);
    expect(close()).toEqual([]);
    expect(mm([hero.x, hero.y])).toEqual(mm(inside.toMap(at.a, at.b)));
    expect(mm([hero.dx, hero.dy])).toEqual(mm(inside.wayOnMap(at.da, at.db)));
    expect(hero.v).toBe(0);
    expect(me.seat).toMatchObject({ shop: inside, place: { n: 0 }, stool: 1, t: STEP, idle: 0 });
    expect(hall.casinos.taken(hall.unit, 0, 1)).toBe(true);
  });
  test("keeps them until the town said nothing for three seconds", () => {
    const { me, town, sits } = start();
    const says = vi.spyOn(town, "tableOf").mockReturnValue(null);
    sits();
    // On a page nobody said anything yet at the first step.
    expect(me.seat).toMatchObject({ t: STEP, idle: STEP });
    const waits = (many: number) => {
      for (let k = 0; k < many; k++) me.playing();
      return me.seat !== null;
    };
    const most = Math.floor(3 / STEP + 1e-6);
    expect(waits(most - 2)).toBe(true);
    says.mockRestore();
    expect(waits(1)).toBe(true);
    expect(me.seat?.idle).toBe(0);
    vi.spyOn(town, "tableOf").mockReturnValue(null);
    expect([waits(most - 1), waits(3)]).toEqual([true, false]);
  });
  test("they get up beside it, and not in the wall behind them", () => {
    const beside = ({ me, hero, inside, sits }: Own) => {
      sits();
      me.getUpFromTable();
      return mm(Object.values(inside.toRoom(hero.x, hero.y)));
    };
    const own = start("casino", ["roulette"]);
    const { a, b, da, db } = own.stoolOf();
    expect([da, Math.abs(db)]).toEqual([0, 1]);
    expect(beside(own)).toEqual(mm([a, b - db * 0.62]));
    // A wall, half a metre behind the stool: they stay on this side of it, as far away as they are wide.
    const [near, far] = [b - db * 0.5, b - db * 0.9];
    const wall = { a0: a - 2, a1: a + 2, b0: Math.min(near, far), b1: Math.max(near, far) };
    const narrow = start("casino", ["roulette"], { walls: [wall] });
    expect(beside(narrow)).toEqual(mm([a, near + db * 0.3]));
  });
});

describe("a friend", () => {
  test("who plays gets their stool for themselves, and nobody else does", () => {
    const { stools } = placesOf(new PaperHouse("casino", ["roulette"]).room)[0] as {
      stools: Stand[];
    };
    const own = start("casino", ["roulette"], { customer: stools[2] as Stand });
    const { me, inside, stoolOf } = own;
    const at = stoolOf(0, 2);
    const clears = vi.spyOn(inside, "clear");
    const makes = (state: string, aside = 0, shop = inside.id) => {
      const [x, y] = inside.toMap(at.a, at.b + aside);
      me.friends = [{ state, shop, x, y }] as never;
      clears.mockClear();
      me.makesRoom();
      return clears.mock.calls.map(([stool]) => stool === at);
    };
    expect([makes("plays"), makes("bets", 0.39), makes("plays", -0.39)]).toEqual([
      ...[[true], [true], [true]],
    ]);
    expect([makes("walk"), makes("plays", 0.41), makes("bets", 0, inside.id + 1)]).toEqual([
      ...[[], [], []],
    ]);
    me.inside = null;
    expect(makes("plays")).toEqual([]);
  });
});

/** What a page replaces, and a town without a room does itself. */
describe("in a town of their own", () => {
  /** Bo has two cards at the first table for blackjack, and nobody turned the one of the dealer yet. */
  function dealt() {
    const own = start("slothall", ["blackjack"]);
    const { hall } = own;
    Object.assign(hall.town, { wins: () => {} });
    const bo = hall.comes("bo");
    hall.sits(bo, hall.placeOf("blackjack"));
    const cards = () => hall.view<"blackjack">(bo).cards;
    for (let k = 0; k < 40 && cards().phase !== "turn"; k++) {
      hall.asks(bo, SEEN);
      hall.run(1);
      hall.asks(bo, BET, 10);
      hall.asks(bo, DEAL);
      hall.step();
    }
    expect(cards().phase).toBe("turn");
    const [dealer] = dealersOf(hall.room);
    if (!dealer) throw new Error("There is no dealer");
    own.goes(dealer.a, dealer.b);
    own.steps(STEP);
    return { ...own, bo };
  }

  test("they see the card from behind the dealer, and tell it once to who sits there", () => {
    const { me, hall, bo, shows } = dealt();
    const card = me.watched?.card ?? -1;
    expect(card).toBeGreaterThanOrEqual(0);
    expect(hall.view<"blackjack">(bo).hint).toBeUndefined();
    expect(me.cough()).toBe(true);
    expect(hall.view<"blackjack">(bo).hint).toMatchObject({ 1: card });
    expect(me.watched?.told).toBe(true);
    expect(me.cough()).toBe(false);
    expect(shows).toHaveLength(1);
  });
  test("in other clothes neither the police nor the house know them any more", () => {
    const { hall, self, town } = dealt();
    const forgets = vi.spyOn(hall.casinos, "forgets");
    const police = { forgetsLooks: vi.fn() };
    const { dress, unknown } = Town.prototype;
    const own = Object.assign(town, { police, dress, unknown });
    own.dress([1, 2, 3], null, null);
    expect(forgets.mock.calls).toEqual([[self]]);
    expect(police.forgetsLooks.mock.calls).toEqual([[self]]);
    // Nobody is there yet.
    town.guests.length = 0;
    own.dress(null, null, null);
    expect(forgets).toHaveBeenCalledTimes(1);
  });
  test("what they win flies up where they sit", () => {
    const { self } = start();
    const show = vi.fn();
    const at = { x: 3, y: 4 } as Parameters<Town["wins"]>[2];
    Town.prototype.wins.call({ show } as unknown as Town, self, 30, at);
    expect(show.mock.calls).toEqual([[{ kind: "money", x: 3, y: 4, h: 0, size: 30 }]]);
  });
});

describe("who works there", () => {
  test("stares at whoever they mind, and not when they look at something else", () => {
    const { me, inside, town, goes } = start();
    const stares = vi.spyOn(inside, "stares").mockImplementation(() => {});
    goes(12, 34);
    const look = (own: object | null) => {
      vi.spyOn(town, "watched").mockReturnValue(own as never);
      stares.mockClear();
      me.keepsOut();
      return stares.mock.calls.map(([nerves, { a, b }]) => [nerves, ...mm([a, b])]);
    };
    expect(look({ nerves: 2, blind: false })).toEqual([[2, 12, 34]]);
    expect(look({ nerves: 1, blind: true })).toEqual([[0, 12, 34]]);
    expect(look(null)).toEqual([[0, 12, 34]]);
    me.inside = null;
    expect(look({ nerves: 2, blind: false })).toEqual([]);
  });
  test("throws nobody out of another house, and says why for six seconds", () => {
    const { me, inside, town } = start();
    const shut = vi.spyOn(town, "barred").mockReturnValue([inside.id + 1]);
    town.now = 100;
    me.keepsOut();
    expect([me.inside, me.evicted]).toEqual([inside, false]);
    shut.mockReturnValue([3, inside.id]);
    me.keepsOut();
    expect([me.inside, me.evicted]).toEqual([null, true]);
    town.now = 105.9;
    expect(me.evicted).toBe(true);
    town.now = 106;
    expect(me.evicted).toBe(false);
  });
  test("hides a card that somebody behind them can tell, out loud and once", () => {
    const { me, town, hero, shows } = start();
    const coughs = vi.spyOn(town, "cough").mockImplementation(() => {});
    const sees = (own: object | null) => {
      vi.spyOn(town, "watched").mockReturnValue(own as never);
      return me.cough();
    };
    expect([sees(null), sees({ card: null, told: false })]).toEqual([false, false]);
    expect([sees({ card: -1, told: false }), sees({ card: 0, told: true })]).toEqual([
      ...[false, false],
    ]);
    expect([coughs.mock.calls, shows]).toEqual([[], []]);
    expect(sees({ card: 0, told: false })).toBe(true);
    expect([coughs.mock.calls, shows]).toEqual([[[me.self]], [["shout", hero.x, hero.y]]]);
    me.inside = null;
    expect(sees({ card: 0, told: false })).toBe(false);
  });
});
