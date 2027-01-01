/**
 * Who walks between the street and the shops, on paper: who goes in and when, who comes out again and where, who runs out when something
 * happens in there, and who of them calls the police. Everybody stands right before or right behind the point where it begins to count. In
 * a real street, with the pages of two players: `room/panic.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { hash, unit } from "../../map/num";
import { FOLK } from "../../people/folk";
import type { Guest } from "../../play/guest";
import { Inside } from "../../shops/inside";
import { lookAt } from "../../shops/visits";
import {
  dueIn,
  idOf,
  NOW,
  OTHER,
  OUT,
  paperStreet,
  passer,
  player,
  shop,
  visit,
  visitOf,
  visits,
  when,
} from "./testcallers";

const SHOP = shop(1);
const ID = idOf(SHOP);
type Street = ReturnType<typeof paperStreet>;

/** The numbers in it to a millionth: the corners of a shop at a slant are no round numbers. */
const short = (v: unknown): unknown => {
  if (typeof v === "number") return Math.round(v * 1e6) / 1e6;
  return Array.isArray(v) ? v.map(short) : v;
};

describe("somebody goes out of a door, as a page saw it", () => {
  const V = visit(SHOP);
  const open = (...given: Parameters<typeof paperStreet>) => {
    const street = paperStreet(...given);
    street.town.flow.time = V.since + 1;
    return street;
  };

  test("and walks on from right before that door, in the clothes they had in there", () => {
    const { leaves, said } = open();
    leaves(SHOP, {});
    leaves(SHOP, { trip: V.trip + 1, door: 1 });
    expect(short(said.joined)).toEqual([
      short([...OUT[0], lookAt(SHOP.seed, 0, V.trip), undefined, 40]),
      short([...OUT[1], lookAt(SHOP.seed, 0, V.trip + 1), undefined, 40]),
    ]);
    expect(said.burst).toEqual([]);
  });

  test("once, however many pages saw it", () => {
    const { leaves, said, town } = open();
    for (const by of [player(1, 2), player(3, 4)]) leaves(SHOP, {}, by);
    town.now += 300;
    leaves(SHOP, {});
    expect(said.joined).toHaveLength(1);
  });

  test("and that is forgotten after 400 seconds", () => {
    for (const [later, many] of [
      [399, 1],
      [401, 2],
    ] as const) {
      const { leaves, said, town, callers, says } = open();
      says.near = [];
      leaves(SHOP, {});
      town.now = NOW + later;
      callers.step();
      leaves(SHOP, {});
      expect(said.joined).toHaveLength(many);
    }
  });

  test("when that page is one visit before or behind, and not two", () => {
    const { leaves, said } = open();
    for (const off of [-2, 2, -1, 1]) leaves(SHOP, { trip: V.trip + off });
    expect(said.joined.map(([, , look]) => look)).toEqual([
      lookAt(SHOP.seed, 0, V.trip - 1),
      lookAt(SHOP.seed, 0, V.trip + 1),
    ]);
  });

  test("dressed as they were when they came in from the street", () => {
    const { leaves, said, callers } = open();
    callers.met(ID, { slot: 0, trip: V.trip, look: OTHER });
    leaves(SHOP, {});
    // That was somebody else.
    leaves(SHOP, { trip: V.trip + 1 });
    expect(said.joined[0]?.[2]).toBe(OTHER);
    expect(said.joined[1]?.[2]).toEqual(lookAt(SHOP.seed, 0, V.trip + 1));
  });

  test("also who works there, and whoever goes round in there as they are this time", () => {
    const crew = vi.fn((turn: number) => lookAt(8, 8, turn));
    const { leaves, said } = open([SHOP], { posts: 1, crew });
    // Whoever has no place has no visit either, so any number will do.
    leaves(SHOP, { who: -1, trip: 55 });
    leaves(SHOP, { who: -2, trip: 66 });
    const { people } = new Inside(
      SHOP,
      { ...roomWith(), halls: { stalls: [], exits: [], lifts: [], posts: [STAND] } } as never,
      new Set(),
    );
    expect(said.joined.map(([, , look]) => look)).toEqual([people[0]?.look, lookAt(8, 8, 66)]);
    expect(crew).toHaveBeenLastCalledWith(66);
  });

  test("and not by a door that is not there, as somebody that is not there, or high up in a building", () => {
    const { leaves, said } = open();
    for (const more of [{ door: 2 }, { who: 1 }, { who: -2 }]) leaves(SHOP, more);
    const up = open([SHOP], { isUp: true });
    up.leaves(SHOP, {});
    expect([said.joined, up.said.joined]).toEqual([[], []]);
    // Nothing of that counts as if they went out.
    leaves(SHOP, {});
    expect(said.joined).toHaveLength(1);
  });

  test("into a street where nobody walks nobody comes, and not later either", () => {
    const { leaves, said, town } = open();
    town.flow.walkers = 0;
    leaves(SHOP, {});
    leaves(SHOP, { trip: V.trip + 1, haste: "runs" });
    town.flow.walkers = 1;
    leaves(SHOP, {});
    expect([said.joined, said.burst]).toEqual([[], []]);
    leaves(SHOP, { trip: V.trip - 1 });
    expect(said.joined).toHaveLength(1);
  });

  test("a shop is furnished once, and of 41 the one of longest ago goes", () => {
    const { callers, said, guests } = open();
    const all = Array.from({ length: 41 }, (_, n) => shop(n + 100));
    const asks = (n: number) => {
      said.furnished.length = 0;
      const nobody = { who: 9, trip: 1, door: 0, haste: "walks" } as const;
      callers.leaves(guests[0] as Guest, all[n] as (typeof all)[number], nobody);
      return said.furnished.length;
    };
    for (let n = 0; n < 40; n++) expect(asks(n)).toBe(1);
    expect([asks(0), asks(39), asks(40)]).toEqual([0, 0, 1]);
    expect([asks(1), asks(40), asks(0)]).toEqual([0, 0, 1]);
  });
});

const STAND = { a: 5, b: 5, da: 0, db: 1 };
/** An empty room for who works there. */
const roomWith = () => ({
  ...{ kind: SHOP.kind, wide: 12, deep: 12, door: 5, half: 1, split: 12, inner: 5 },
  ...{ walls: [], counters: [], tills: [], things: [], spots: [STAND] },
});

describe("they run out of a shop", () => {
  const BIG = shop(3, 27);
  const BIG_ID = idOf(BIG);
  const here = (time: number, many: number, sits = false) =>
    Array.from({ length: many }, (_, slot) => visitOf(BIG, slot, time, sits)).filter((v) => v.here)
      .length;
  /** So many leave, one after the other, each from a place of their own. */
  const run = (street: Street, many: number, from = 0, haste: "runs" | "calls" = "runs") => {
    for (let slot = from; slot < from + many; slot++) {
      const { trip } = visitOf(BIG, slot, street.town.flow.time);
      street.leaves(BIG, { who: slot, trip, haste });
    }
  };
  /** At a moment when so many of those 27 are in there. */
  const open = (many = 10) => {
    // Who works there is no customer, and does not count.
    const street = paperStreet([BIG], { posts: 2 });
    street.town.flow.time = when((t) => here(t, 27) === many);
    return street;
  };
  /** The way somebody goes by themselves: half of them turn round. */
  const ownWay = (look: { dice: number }, turn: 1 | -1) => {
    const a = look.dice * 6.28;
    return short([Math.cos(a) * turn, Math.sin(a) * turn]);
  };

  test("each of them another way, for as long as they are afraid", () => {
    const street = open();
    Object.assign(street.guests[0] as Guest, { shop: BIG_ID });
    run(street, 3);
    const { burst, joined, told } = street.said;
    expect(joined).toEqual([]);
    expect(told).toEqual([]);
    burst.forEach(([x, y, look, dx, dy, long], slot) => {
      const { trip } = visitOf(BIG, slot, street.town.flow.time);
      expect([x, y].map(short)).toEqual([...OUT[0]]);
      expect(look).toEqual(lookAt(BIG.seed, slot, trip));
      expect(short([dx, dy])).toEqual(ownWay(look, slot % 2 === 0 ? -1 : 1));
      expect(long).toBeCloseTo(1.5 + look.dice * 4, 9);
    });
    expect(burst).toHaveLength(3);
  });

  test("away from whoever did it, when that one stands within 70 metres on the street", () => {
    const [x, y] = OUT[0];
    for (const [far, isAway] of [
      [0.99, true],
      [1.01, false],
    ] as const) {
      const street = open();
      // 70 metres, in two directions.
      const [dx, dy] = [42 * far, -56 * far];
      Object.assign(street.guests[0]?.hero ?? {}, { x: x + dx, y: y + dy });
      run(street, 1);
      const [, , look, ...way] = street.said.burst[0] ?? [];
      const own = look && ownWay(look, -1);
      expect(short(way.slice(0, 2))).toEqual(isAway ? short([-dx, -dy]) : own);
    }
  });

  test("and one of them calls the police, who gets their breath back first", () => {
    const street = open();
    run(street, 1);
    run(street, 2, 1, "calls");
    const { burst, told } = street.said;
    expect(burst.map(([, , , , , long]) => long === 0.6)).toEqual([false, true, false]);
    expect(told).toEqual([[street.guests[0], { number: 2 }, ...OUT[0]].map(near)]);
    expect(told[0]?.[0]).toBe(street.guests[0]);
  });

  test("another one does when the first one cannot, or nobody listens", () => {
    const street = open();
    street.says.bursts = false;
    run(street, 1, 0, "calls");
    expect(street.said.told).toEqual([]);
    Object.assign(street.says, { bursts: true, told: false });
    run(street, 1, 1, "calls");
    street.says.told = true;
    run(street, 2, 2, "calls");
    expect(street.said.told.map(([, w]) => w)).toEqual([{ number: 2 }, { number: 3 }]);
    expect(street.said.burst.map((b) => b[5] === 0.6)).toEqual([true, true, true, false]);
  });

  test("until 90 seconds after the first one. Then it is about something else", () => {
    for (const [later, isNew] of [
      [90, false],
      [90.1, true],
    ] as const) {
      const street = open();
      run(street, 1, 0, "calls");
      street.town.now = NOW + later;
      run(street, 1, 1, "calls");
      expect(street.said.told).toHaveLength(isNew ? 2 : 1);
      // The first one goes the one way, and the second one the other.
      const [, , look, dx, dy] = street.said.burst[1] ?? [];
      Object.assign(street.guests[0] as Guest, { shop: BIG_ID });
      if (!look) throw new Error("Nobody runs");
      const [x, y] = OUT[0];
      const { hero } = street.guests[0] as Guest;
      // They stand in the door themselves, so away from them is no way at all.
      expect([dx, dy]).toEqual([x - hero.x, y - hero.y].map((n) => expect.closeTo(n, 9)));
    }
  });

  test("the second time they begin with the same way again", () => {
    for (const [later, turn] of [
      [90, 1],
      [90.1, -1],
    ] as const) {
      const street = open();
      Object.assign(street.guests[0] as Guest, { shop: BIG_ID });
      run(street, 1);
      street.town.now = NOW + later;
      run(street, 1, 1);
      const [, , look, dx, dy] = street.said.burst[1] ?? [];
      expect(short([dx, dy])).toEqual(look && ownWay(look, turn));
    }
  });

  test("no more than 60 of them, and it is told once that it is empty", () => {
    const street = open();
    const { time } = street.town.flow;
    for (const off of [-1, 0, 1]) {
      for (let slot = 0; slot < 27; slot++) {
        const { trip } = visitOf(BIG, slot, time);
        street.leaves(BIG, { who: slot, trip: trip + off, haste: "runs" });
      }
    }
    expect(street.said.burst).toHaveLength(60);
    expect(street.said.dry).toHaveLength(1);
  });

  /** After how many of them nobody is in there any more. */
  const driesAfter = (street: Street) => {
    for (let many = 1; many <= 12; many++) {
      run(street, 1, many - 1);
      if (street.said.dry.length > 0) return many;
    }
    return null;
  };

  test("once four of ten did, or two of a few, nobody is in there any more", () => {
    expect(driesAfter(open(10))).toBe(4);
    expect(driesAfter(open(11))).toBe(5);
    expect(driesAfter(open(3))).toBe(2);
    const street = open(10);
    Object.assign(street.guests[0]?.hero ?? {}, { x: 7, y: 8 });
    run(street, 3);
    const place = placeOf(BIG_ID);
    street.callers.opens(place.own);
    expect(place.empties).not.toHaveBeenCalled();
    run(street, 2, 3);
    expect(street.said.dry).toEqual([[BIG_ID, 7, 8]]);
    street.callers.opens(place.own);
    expect(place.empties).toHaveBeenCalledTimes(1);
  });

  test("and who sits at a table is there as long as they sit", () => {
    const SEATS = shop(4, 0);
    const many = (time: number, sits: boolean) =>
      Array.from({ length: 20 }, (_, slot) => visitOf(SEATS, slot, time, sits)).filter(
        (v) => v.here,
      ).length;
    const street = paperStreet([SEATS], { seats: 20 });
    street.town.flow.time = when((t) => many(t, true) === 10 && many(t, false) < 6);
    for (let slot = 0; slot < 4; slot++) {
      expect(street.said.dry).toEqual([]);
      const { trip } = visitOf(SEATS, slot, street.town.flow.time, true);
      street.leaves(SEATS, { who: slot, trip, haste: "runs" });
    }
    expect(street.said.dry).toHaveLength(1);
  });
});
/** A number that is right to a millionth. Anything else has to be the same. */
const near = (v: unknown) => (typeof v === "number" ? expect.closeTo(v, 6) : v);
/** A shop that somebody is about to see. */
function placeOf(id: number) {
  const empties = vi.fn();
  const comings = { callers: new Map(), empties };
  return { own: { id, comings } as unknown as Inside, comings, empties };
}

describe("who did it", () => {
  const V = visit(SHOP);
  const [x, y] = OUT[0];
  const [ann, bob, cas] = [player(1, 1), player(2, 2), player(3, 3)];
  /** Whom the police hear of when somebody runs out after these shots. It happens on the page of Cas. */
  const blamed = (shoot: (street: Street) => void) => {
    const street = paperStreet();
    street.town.flow.time = V.since + 1;
    shoot(street);
    street.leaves(SHOP, { haste: "calls" }, cas);
    const who = street.said.told[0]?.[0];
    return ["ann", "bob", "cas"][[ann, bob, cas].indexOf(who as Guest)];
  };

  test("is the last one who shot in there, or else the one on whose page they ran", () => {
    expect(blamed(() => {})).toBe("cas");
    expect(blamed(({ callers }) => callers.loud(ann, ID, 900, 900))).toBe("ann");
    // In the shop beside it, right behind the wall.
    expect(blamed(({ callers }) => callers.loud(ann, ID + 1, x, y))).toBe("cas");
    const both = ({ callers }: Street) => {
      callers.loud(ann, ID, 900, 900);
      callers.loud(bob, ID, 900, 900);
    };
    expect(blamed(both)).toBe("bob");
    const again = (street: Street) => {
      both(street);
      street.callers.loud(ann, ID, 900, 900);
    };
    expect(blamed(again)).toBe("ann");
  });

  test("or on the street, within 70 metres of that door", () => {
    const shot = (far: number) => (street: Street) =>
      street.callers.loud(ann, 0, x + 42 * far, y - 56 * far);
    expect(blamed(shot(0.99))).toBe("ann");
    expect(blamed(shot(1.01))).toBe("cas");
  });

  test("for 25 seconds, and only where they shot last", () => {
    const later = (seconds: number) => (street: Street) => {
      street.callers.loud(ann, ID, x, y);
      street.town.now += seconds;
    };
    expect(blamed(later(25))).toBe("ann");
    expect(blamed(later(25.1))).toBe("cas");
    // A shot somewhere else, of somebody else, changes nothing. One of their own does.
    const elsewhere = (who: Guest) => (street: Street) => {
      later(1)(street);
      street.callers.loud(who, 0, 900, 900);
    };
    expect(blamed(elsewhere(bob))).toBe("ann");
    expect(blamed(elsewhere(ann))).toBe("cas");
    // And one of long ago is forgotten at the next one.
    const next = (street: Street) => {
      later(26)(street);
      street.callers.loud(bob, ID, x, y);
    };
    expect(blamed(next)).toBe("bob");
  });
});

describe("what every page remembers of a shop", () => {
  test("who came in from the street, before and while somebody sees it", () => {
    const { callers } = paperStreet();
    const [first, second] = [0, 1].map((slot) => ({ slot, trip: 5, look: OTHER }));
    if (!first || !second) throw new Error("missing");
    callers.met(ID, first);
    const { own, comings, empties } = placeOf(ID);
    callers.opens(own);
    expect([...comings.callers]).toEqual([[0, first]]);
    callers.met(ID, second);
    callers.met(ID + 1, { ...first, trip: 6 });
    expect([...comings.callers.values()]).toEqual([first, second]);
    // Also of a shop where nobody came in yet.
    const other = placeOf(ID + 2);
    callers.opens(other.own);
    callers.met(ID + 2, second);
    expect([...other.comings.callers.values()]).toEqual([second]);
    expect(empties).not.toHaveBeenCalled();
  });

  /** Whether that shop is empty for who comes in now. */
  const isEmpty = ({ callers }: Street, id = ID) => {
    const { own, empties } = placeOf(id);
    callers.opens(own);
    return empties.mock.calls.length === 1;
  };

  test("that everybody ran out of it, for 90 seconds, and not on a clock of before that", () => {
    const street = paperStreet();
    street.callers.fled(ID);
    expect([isEmpty(street), isEmpty(street, ID + 1)]).toEqual([true, false]);
    for (const [later, is] of [
      [89.9, true],
      [90, false],
      [-0.1, false],
    ] as const) {
      street.town.now = NOW + later;
      expect(isEmpty(street), `after ${later}`).toBe(is);
    }
  });

  test("and lets go of that when it is over and another one is empty", () => {
    const street = paperStreet();
    street.callers.fled(ID);
    street.town.now = NOW + 50;
    street.callers.fled(ID + 1);
    expect(isEmpty(street)).toBe(true);
    street.town.now = NOW + 91;
    street.callers.fled(ID + 2);
    // The clock goes back, to see what it still knows.
    street.town.now = NOW + 60;
    expect([isEmpty(street), isEmpty(street, ID + 1)]).toEqual([false, true]);
  });

  test("until the next day", () => {
    const street = paperStreet();
    street.callers.fled(ID);
    street.callers.met(ID, { slot: 0, trip: 5, look: OTHER });
    street.callers.forgets();
    const { own, comings, empties } = placeOf(ID);
    street.callers.opens(own);
    expect(comings.callers.size).toBe(0);
    expect(empties).not.toHaveBeenCalled();
  });
});

describe("a look round", () => {
  test("is one every 0.6 seconds, at the shops within 34 metres of one player after the other", () => {
    const { callers, town, said, guests } = paperStreet();
    guests.push(player(5, 6), player(7, 8));
    callers.step();
    for (const later of [0.59, 0.61, 1.2, 1.22, 1.83]) {
      town.now = NOW + later;
      callers.step();
    }
    expect(said.looked).toEqual([
      [...OUT[0], 34],
      [5, 6, 34],
      [7, 8, 34],
      [...OUT[0], 34],
    ]);
  });

  test("is not round somebody in a station or high up, and not where nobody plays or walks", () => {
    const looked = (who: Guest[], walkers = 1) => {
      const { callers, said, guests, town } = paperStreet();
      guests.splice(0, 1, ...who);
      town.flow.walkers = walkers;
      callers.step();
      return said.looked.length;
    };
    expect(looked([player(1, 2, { shop: 5 })])).toBe(0);
    expect(looked([player(1, 2, { shop: ID })])).toBe(1);
    expect([3, -3, 3.1, -3.1].map((h) => looked([player(1, 2, { h })]))).toEqual([1, 1, 0, 0]);
    expect(looked([])).toBe(0);
    expect(looked([player(1, 2)], 0)).toBe(0);
  });

  test("furnishes one shop at a time, and no safehouse", () => {
    const den = Object.assign(shop(5), { mall: { den: {} } });
    const mall = Object.assign(shop(6), { mall: {} });
    const { looks, said } = paperStreet([den, SHOP, mall]);
    const all = [1, 2, 3].map(() => {
      looks();
      return [...said.furnished];
    });
    expect(all).toEqual([["0:1"], ["0:1", "0:6"], ["0:1", "0:6"]]);
  });
});

describe("somebody goes in", () => {
  const V = visit(SHOP);
  /** In so many seconds somebody is due in there, and this one walks by. */
  const open = (wait: number, by = [passer(wait)], v = V) => {
    const street = paperStreet([SHOP], { posts: 1 });
    street.at(v.since - wait);
    street.walkers.push(...by);
    return street;
  };
  const isSent = (wait: number, by?: Parameters<typeof open>[1], v = V) => {
    const street = open(wait, by, v);
    street.looks();
    return street.said.sent.length === 1;
  };
  /** At which of both doors they have to be, and whether they come from far at all: their own throw. */
  const doorOf = (trip: number) => Math.floor(lookAt(SHOP.seed, 0, trip).dice * 97) % 2;
  const throwOf = (trip: number, slot = 0, { seed } = SHOP) => unit(hash(seed, 75, slot, trip));
  const comesFar = visit(SHOP, (v) => v.comes && throwOf(v.trip) < 0.6);

  test("who walks by turns to the door, from 9 to 2 seconds before they are due", () => {
    expect([8.99, 2.01].map((wait) => isSent(wait))).toEqual([true, true]);
    expect([9.01, 1.99].map((wait) => isSent(wait))).toEqual([false, false]);
    // This time nobody comes.
    expect(isSent(5, undefined, { ...visit(SHOP, (v) => !v.comes) })).toBe(false);
  });

  test("and once they are in there everybody knows, in the clothes of that one", () => {
    const { looks, said, callers, walkers, town } = open(5);
    const place = placeOf(ID);
    callers.opens(place.own);
    // Who is welcomed is known already, or they would look like somebody else in there.
    const known: number[] = [];
    const { welcomes } = town;
    town.welcomes = (...all) => {
      known.push(place.comings.callers.size);
      welcomes(...all);
    };
    looks();
    const [sent] = said.sent;
    const door = doorOf(V.trip);
    expect(sent?.w).toBe(walkers[0]);
    expect(short(sent?.at)).toEqual([...(OUT[door] ?? [])]);
    expect([said.welcomed, place.comings.callers.size]).toEqual([[], 0]);
    sent?.arrives();
    const caller = { slot: 0, trip: V.trip, look: walkers[0]?.look };
    expect(said.welcomed).toEqual([[ID, caller, door]]);
    expect(said.welcomed[0]?.[1].look).toBe(walkers[0]?.look);
    expect([...place.comings.callers]).toEqual([[0, caller]]);
    expect(known).toEqual([1]);
    expect(said.came).toEqual([]);
  });

  test("one for each visit, and as long as nobody fits it looks again", () => {
    const { looks, said, walkers } = open(5, []);
    looks(2);
    expect(said.sent).toEqual([]);
    walkers.push(passer(5), passer(5));
    looks(3);
    expect(said.sent.map(({ w }) => w)).toEqual([walkers[0]]);
  });

  test("by the door that goes with who they are", () => {
    const all = visits(SHOP, 14);
    const doors = all.map((v) => {
      const street = open(5, [passer(5)], v);
      street.looks();
      return short(street.said.sent[0]?.at);
    });
    expect(doors).toEqual(all.map(({ trip }) => [...(OUT[doorOf(trip)] ?? [])]));
    expect(new Set(all.map(({ trip }) => doorOf(trip))).size).toBe(2);
  });

  test("or comes from where nobody sees them, from 50 to 15 seconds before", () => {
    const asked = (wait: number, v = comesFar) => {
      const street = open(wait, [passer(wait)], v);
      street.says.comes = passer(0);
      street.looks();
      // Who walks by has no part in that.
      const isSame = street.said.sent[0]?.w === street.says.comes;
      expect(street.said.sent.length === 1 && isSame).toBe(street.said.came.length === 1);
      return street.said.came;
    };
    const look = lookAt(SHOP.seed, 0, comesFar.trip);
    const [x, y] = OUT[doorOf(comesFar.trip)] ?? [];
    expect(asked(30)).toEqual([[x, y, look, 30].map(near)]);
    expect([49.9, 15.1].map((wait) => asked(wait).length)).toEqual([1, 1]);
    expect([50.1, 14.9].map((wait) => asked(wait).length)).toEqual([0, 0]);
  });

  test("but not each of them: a third only comes when somebody walks by", () => {
    const all = visits(SHOP, 30);
    const came = all.map((v) => {
      const street = open(30, [], v);
      street.says.comes = passer(0);
      street.looks();
      return street.said.sent.length === 1;
    });
    expect(came).toEqual(all.map(({ trip }) => throwOf(trip) <= 0.65));
    expect(all.some(({ trip }) => throwOf(trip) > 0.65 && throwOf(trip) < 0.84)).toBe(true);
    const shy = visit(SHOP, (v) => v.comes && throwOf(v.trip) > 0.9);
    expect(isSent(5, undefined, shy)).toBe(true);
  });

  test("and where nobody can come from far somebody is asked again", () => {
    const street = open(30, [], comesFar);
    street.looks(2);
    expect([street.said.came.length, street.said.sent.length]).toEqual([2, 0]);
  });

  test("only over open ground from the pavement, and that is asked once for each door", () => {
    const street = open(5);
    const [x, y] = OUT[doorOf(V.trip)] ?? [];
    street.says.isClear = () => false;
    street.looks(4);
    expect(street.said.sent).toEqual([]);
    expect(street.said.asked).toEqual([[x, y].map(near)]);
    expect(street.said.clear).toEqual([
      [
        { x: 1, y: 2 },
        { x: near(x), y: near(y) },
      ],
    ]);
    const none = open(5);
    none.says.pavement = null;
    none.looks(2);
    expect([none.said.sent, none.said.clear]).toEqual([[], []]);
    const open_ = open(5, []);
    open_.looks(4);
    expect(open_.said.clear).toHaveLength(1);
  });

  test("and of 400 doors it knows that", () => {
    const street = paperStreet();
    street.says.isClear = () => false;
    const asks = (n: number) => {
      const u = shop(1000 + n);
      street.says.near = [u];
      street.at(visit(u).since - 5);
      street.looks();
      return street.said.clear.length;
    };
    for (let n = 0; n < 401; n++) expect(asks(n)).toBe(1);
    expect(asks(0)).toBe(0);
    // One more, and it begins again.
    expect([asks(401), asks(1)]).toEqual([1, 1]);
  });

  test("not into a shop where everybody ran out of, or that has no door on the street", () => {
    const street = open(5);
    street.callers.fled(ID);
    street.looks();
    expect(street.said.sent).toEqual([]);
    const up = paperStreet([SHOP], { isUp: true });
    up.at(V.since - 5);
    up.walkers.push(passer(5));
    up.looks(2);
    expect(up.said.sent).toEqual([]);
    street.town.now += 90;
    street.looks();
    expect(street.said.sent).toHaveLength(1);
  });

  describe("of all who walk by", () => {
    test("the one who is there closest to that moment, and no more than 4 seconds off", () => {
      const picks = (...takes: (number | null)[]) => {
        const street = open(
          5,
          takes.map((t) => passer(t)),
        );
        street.looks();
        return street.walkers.indexOf(street.said.sent[0]?.w as never);
      };
      expect(picks(7, 4, 6.5)).toBe(1);
      expect(picks(4, 7, 3.5)).toBe(0);
      expect([picks(8.9), picks(1.1)]).toEqual([0, 0]);
      expect([picks(9.1), picks(0.9)]).toEqual([-1, -1]);
      // From there they would have to cross a road.
      expect(picks(null, 8)).toBe(1);
      expect(picks(null)).toBe(-1);
      expect(isSent(3, [passer(null)])).toBe(false);
    });

    test("only who is within 25 metres", () => {
      const [x, y] = OUT[doorOf(V.trip)] ?? [0, 0];
      const isIn = (dx: number, dy: number) => isSent(5, [passer(5, { x: x + dx, y: y + dy })]);
      expect([isIn(24.9, 24.9), isIn(-24.9, -24.9)]).toEqual([true, true]);
      expect([isIn(25.1, 0), isIn(-25.1, 0), isIn(0, 25.1), isIn(0, -25.1)]).toEqual([
        ...[false, false, false, false],
      ]);
    });

    test("nobody who has something else to do", () => {
      const isFree = (more: object) => isSent(5, [passer(5, more)]);
      expect(isFree({})).toBe(true);
      for (const more of [
        ...[{ state: "stand" }, { leader: {} }, { errand: {} }, { home: {} }, { foe: {} }],
        ...[{ hurt: true }, { duty: true }, { hangs: true }, { phoning: true }],
      ]) {
        expect(isFree(more), JSON.stringify(more)).toBe(false);
      }
    });

    test("nobody who runs, walks in a group, or has something with them that does not fit in", () => {
      const names = ["walker", "office", "phone", "jogger"];
      const isIn = (name: string) => {
        const kind = FOLK.find((k) => k.name === name);
        if (!kind) throw new Error(`There is no ${name}`);
        return isSent(5, [passer(5, { kind, look: { ...OTHER, kind, item: kind.item } })]);
      };
      expect(names.map(isIn)).toEqual([true, true, true, false]);
      const as = (more: object, item: string) => {
        const kind = { ...OTHER.kind, name: "somebody", ...more };
        return isSent(5, [passer(5, { kind, look: { ...OTHER, kind, item } })]);
      };
      const fits = ["none", "bags", "cup", "phone", "backpack", "case"];
      expect(fits.map((item) => as({}, item))).toEqual(fits.map(() => true));
      expect(["pram", "dog", "plank"].map((item) => as({}, item))).toEqual([false, false, false]);
      expect([as({ group: 2 }, "none"), as({ runs: true }, "none")]).toEqual([false, false]);
      // Whoever comes into shops by their kind may have anything in their hands.
      expect(as({ name: OTHER.kind.name }, "plank")).toBe(true);
    });
  });

  describe("with more places in there", () => {
    const TWO = shop(7, 2);
    const both = (isFine: (first: number | null, second: number | null) => boolean) =>
      when((t) => isFine(dueIn(TWO, 0, t), dueIn(TWO, 1, t)));
    const is = (v: number | null, from: number, to: number) => v !== null && v > from && v < to;
    const start = (time: number, ...by: ReturnType<typeof passer>[]) => {
      const street = paperStreet([TWO]);
      street.at(time);
      street.walkers.push(...by);
      return street;
    };
    const slots = ({ said }: Street) => {
      for (const { arrives } of said.sent) arrives();
      return said.welcomed.splice(0).map(([, { slot }]) => slot);
    };

    test("goes one at a time", () => {
      const street = start(
        both((a, b) => is(a, 3, 8) && is(b, 3, 8)),
        ...[passer(5), passer(5)],
      );
      street.looks();
      expect(slots(street)).toEqual([0]);
      street.looks();
      expect(slots(street)).toEqual([0, 1]);
      // Each of them goes in once.
      expect(street.said.sent.map(({ w }) => w)).toEqual(street.walkers);
      expect(street.said.sent[1]?.w).toBe(street.walkers[1]);
    });

    test("and looks at the next one when it is nothing with the first", () => {
      const first = (street: Street) => {
        street.looks();
        return slots(street);
      };
      // Nobody is due there, or whoever walks by is too late for it.
      expect(
        first(
          start(
            both((a, b) => a === null && is(b, 3, 8)),
            passer(5),
          ),
        ),
      ).toEqual([1]);
      expect(
        first(
          start(
            both((a, b) => is(a, 2.1, 3) && is(b, 8, 8.9)),
            passer(11),
          ),
        ),
      ).toEqual([1]);
      // Their own throw says no, or something stands before that door.
      const own = (t: number, slot: number) =>
        throwOf(visitOf(TWO, slot, t + (dueIn(TWO, slot, t) ?? 0) + 1).trip, slot, TWO);
      const isFar = (t: number) => [0, 1].every((slot) => is(dueIn(TWO, slot, t), 20, 45));
      const far = start(when((t) => isFar(t) && own(t, 0) > 0.66 && own(t, 1) < 0.64));
      far.says.comes = passer(0);
      expect(first(far)).toEqual([1]);
      const door = (t: number, slot: number) => {
        const { trip } = visitOf(TWO, slot, t + (dueIn(TWO, slot, t) ?? 0) + 1);
        return Math.floor(lookAt(TWO.seed, slot, trip).dice * 97) % 2;
      };
      const isSoon = (t: number) => [0, 1].every((slot) => is(dueIn(TWO, slot, t), 3, 8));
      const shut = start(
        when((t) => isSoon(t) && door(t, 0) === 0 && door(t, 1) === 1),
        passer(5),
      );
      shut.says.isClear = ({ x }) => x > 103;
      expect(first(shut)).toEqual([1]);
    });
  });

  test("and at a table they are due when somebody there gets up", () => {
    const SEAT = shop(8, 0);
    const time = when((t) => {
      const [sits, walks] = [dueIn(SEAT, 0, t, true), dueIn(SEAT, 0, t)];
      return sits !== null && sits > 4 && sits < 6 && (walks === null || walks > 60);
    });
    const street = paperStreet([SEAT], { seats: 1 });
    street.at(time);
    street.walkers.push(passer(5));
    street.looks();
    expect(street.said.sent).toHaveLength(1);
  });
});

describe("somebody comes out of a shop that nobody looks into", () => {
  const V = visit(SHOP);
  const open = (over: number, v = V) => {
    const street = paperStreet();
    street.at(v.until + over);
    return street;
  };
  const isOut = (over: number, v = V) => {
    const street = open(over, v);
    street.looks();
    return street.said.joined.length === 1;
  };

  test("from 4 to 14 seconds after their visit, once, as who they were in there", () => {
    expect([4.01, 13.99].map((over) => isOut(over))).toEqual([true, true]);
    expect([3.99, 14.01].map((over) => isOut(over))).toEqual([false, false]);
    expect(
      isOut(
        9,
        visit(SHOP, (v) => !v.comes),
      ),
    ).toBe(false);
    const street = open(9);
    street.looks(3);
    expect(short(street.said.joined)).toEqual([
      short([...OUT[0], lookAt(SHOP.seed, 0, V.trip), undefined, 40]),
    ]);
  });

  test("one at a time, and each by a door of their own", () => {
    const TWO = shop(7, 2);
    const over = (t: number, slot: number) => {
      const v = visitOf(TWO, slot, t);
      return v.comes ? t - v.until : -1;
    };
    const isOver = (t: number, slot: number) => over(t, slot) > 5 && over(t, slot) < 13;
    const street = paperStreet([TWO]);
    street.at(when((t) => isOver(t, 0) && isOver(t, 1)));
    const many = [1, 2, 3].map(() => {
      street.looks();
      return street.said.joined.length;
    });
    expect(many).toEqual([1, 2, 2]);
    expect(short(street.said.joined.map(([x, y]) => [x, y]))).toEqual(OUT.map((o) => [...o]));
    // Is there nobody at the first place, then it is the turn of the second one.
    const other = paperStreet([TWO]);
    other.at(when((t) => !isOver(t, 0) && isOver(t, 1)));
    other.looks();
    expect(other.said.joined).toHaveLength(1);
  });

  test("also from a table, when they are done there", () => {
    const SEAT = shop(8, 0);
    const time = when((t) => {
      const [sits, walks] = [visitOf(SEAT, 0, t, true), visitOf(SEAT, 0, t)];
      return sits.comes && Math.abs(t - sits.until - 9) < 1 && Math.abs(t - walks.until - 9) > 9;
    });
    const street = paperStreet([SEAT], { seats: 1 });
    street.at(time);
    street.looks();
    expect(street.said.joined).toHaveLength(1);
  });

  test("not while somebody who plays is in there, or a page tells who leaves", () => {
    const NEXT = shop(1);
    Object.assign(NEXT, { key: "0:99" });
    /** Two shops with the same clock: what holds for the one says nothing of the other. */
    const start = () => {
      const street = paperStreet([SHOP, NEXT]);
      street.at(V.until + 9);
      return street;
    };
    // Whichever of them it is.
    for (const n of [0, 1]) {
      const plays = start();
      plays.guests.push(player(5, 6));
      Object.assign(plays.guests[n] as Guest, { shop: ID });
      plays.looks(4);
      expect(plays.said.joined, `player ${n}`).toHaveLength(1);
    }
    const all = start();
    all.looks(3);
    expect(all.said.joined).toHaveLength(2);

    const told = start();
    told.leaves(SHOP, { who: 5 });
    const since = told.town.now;
    told.looks(3);
    expect(told.said.joined).toHaveLength(1);
    for (const [later, many] of [
      [89, 1],
      [90, 2],
    ] as const) {
      told.town.now = since + later;
      told.callers.step();
      expect(told.said.joined, `after ${later}`).toHaveLength(many);
    }
  });
});
