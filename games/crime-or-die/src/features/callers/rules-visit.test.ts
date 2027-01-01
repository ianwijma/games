/** Who goes into a shop and when, and who comes out of one that nobody looks into. See `rules.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { hash, unit } from "../../map/num";
import { FOLK } from "../../people/folk";
import type { Guest } from "../../play/guest";
import type { Inside } from "../../shops/inside";
import { lookAt } from "../../shops/visits";
import {
  dueIn,
  idOf,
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
/** A number that is right to a millionth. Anything else has to be the same. */
const near = (v: unknown) => (typeof v === "number" ? expect.closeTo(v, 6) : v);
/** A shop that somebody is about to see. */
function placeOf(id: number) {
  const empties = vi.fn();
  const comings = { callers: new Map(), empties };
  return { own: { id, comings } as unknown as Inside, comings, empties };
}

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
