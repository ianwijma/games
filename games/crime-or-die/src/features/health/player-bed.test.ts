/**
 * The bed of a hospital and of a cell, on paper: who gets which one, what it does to them and where they come out. The city, its buildings,
 * their rooms and beds are those of the game, and so are the names of `Indoors`. Made up is only the town: what time it is, and who is there.
 * Nearly everything has a second one: a friend, a desk, a bed, a building.
 */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { Finder } from "../../map/finder";
import { makeCity } from "../../map/generate";
import { withQuays } from "../../map/quays";
import { defaults } from "../../map/settings";
import { type Friend, FULL, Health, PATCH_TIME } from "../../people/health";
import type { Hero } from "../../play/guest";
import { Indoors } from "../../play/indoors";
import { PLAIN } from "../../play/testspot";
import { civicDoor, civicsOf } from "../../shops/civic";
import { levelsOf, roomOf } from "../../shops/floors";
import type { Inside } from "../../shops/inside";
import type { Room } from "../../shops/room";
import type { Bed } from "../../shops/roomparts";
import type { Point } from "../../shops/spots";
import type { Unit } from "../../shops/unit";
import { unitsOf } from "../../shops/units";
import { Care } from "./player";

vi.setConfig({ testTimeout: 60_000 });
const city = withQuays(makeCity({ ...defaults(), ...PLAIN, "prison-island": true }));

function must<T>(what: string, one: T | null | undefined): T {
  if (one === null || one === undefined) throw new Error(`There is no ${what}`);
  return one;
}
const siteOf = (u: Unit) => must("site", u.mall?.civic?.site);
const all = civicsOf(city);
const [HOSPITAL, STATION] = (["hospital", "police"] as const).map((what) =>
  must(
    what,
    all.find((u) => siteOf(u).what === what),
  ),
) as [Unit, Unit];
const PRISON = must(
  "prison",
  all.find((u) => siteOf(u).id === "prison"),
);
const GATE = must(
  "gate",
  all.find((u) => siteOf(u).id === "prison-gate"),
);
/** The same building once more, somewhere else: with a key, a house and a number of its own. */
function second(unit: Unit): Unit {
  const mall = must("floors", unit.mall);
  const house = { ...mall.house, index: mall.house.index + 5000, x: mall.house.x + 300 };
  const civic = { site: { ...siteOf(unit), x: siteOf(unit).x + 300 } };
  return must("second one", levelsOf({ ...mall, house, civic })[0]);
}
const OTHER = second(HOSPITAL);

const rooms = new Map<string, Room>();
/** As in the game: the room of a shop is worked out once, and is the same for everybody. */
const roomIn = (unit: Unit) => {
  const room = rooms.get(unit.key) ?? roomOf(unit);
  rooms.set(unit.key, room);
  return { room };
};
const bedsIn = (unit: Unit): readonly Bed[] => roomIn(unit).room.halls?.care?.beds ?? [];
/** The floor of it with beds like that. */
const floorWith = (unit: Unit, what: "wakes" | "mends"): Unit =>
  must(
    `floor that ${what}`,
    levelsOf(must("floors", unit.mall)).find((u) => bedsIn(u).some((b) => b[what])),
  );

/** The town, with what the beds ask of it. More players can be in the same one. */
const townOf = () => ({
  ...{ now: 100, flow: { city }, opens: () => {} },
  stands: { roomIn, taken: new Set<string>() },
});
/** Somebody who plays, in nothing yet. */
function player(town = townOf()) {
  const hero = { x: 0, y: 0, dx: 1, dy: 0, v: 0, h: 0, car: null } as Hero;
  const me = Object.create(Indoors.prototype) as Indoors;
  Object.assign(me, { hero, town, vitals: new Health(), shops: new Map(), friends: [] });
  Object.assign(me, { inside: null, travels: { now: {} }, rooms: { reopens: () => {} } });
  const care = new Care(me);
  Object.assign(me, { care });
  /** On that spot of this floor. */
  const goes = (unit: Unit, { a, b }: Point): Inside => {
    const shop = me.shops.get(unit.key) ?? me.furnish(unit);
    me.inside = shop;
    [hero.x, hero.y] = shop.toMap(a, b);
    return shop;
  };
  return { me, hero, care, town, goes };
}
/** A friend on that spot in there. */
const lies = (shop: Inside, { a, b }: Point, id = "bo"): Friend => {
  const [x, y] = shop.toMap(a, b);
  return { id, name: id, x, y, h: 0, shop: shop.id, state: "bed" };
};
const apart = (p: Point, q: Point) => Math.hypot(p.a - q.a, p.b - q.b);

describe("who can be patched up", () => {
  const WARD = floorWith(HOSPITAL, "mends");
  const { beds, desks } = must("care", roomIn(WARD).room.halls?.care);
  /** Far from everything that helps. */
  const FAR = { a: -40, b: -40 };

  test("there are more desks and more beds than one", () => {
    expect(desks.length).toBeGreaterThan(1);
    expect(beds.filter((b) => b.mends).length).toBeGreaterThan(2);
  });

  test("at every desk, on every side of it, and not a step further", () => {
    const { me, care, goes } = player();
    me.vitals.health = 20;
    const at = (p: Point) => care.canBePatched(goes(WARD, p));
    expect(at(FAR)).toBe(false);
    // Only desks: a bed close by would answer for them.
    const shop = goes(WARD, FAR);
    const halls = must("halls", shop.room.halls);
    const bare = { ...shop.room, halls: { ...halls, care: { beds: [], desks } } };
    Object.defineProperty(shop, "room", { value: bare });
    for (const [k, r] of desks.entries()) {
      const [a, b] = [(r.a0 + r.a1) / 2, (r.b0 + r.b1) / 2];
      const others = desks.filter((d) => d !== r);
      const isAlone = (p: Point) =>
        others.every((d) => {
          const [ca, cb] = [
            Math.max(d.a0, Math.min(d.a1, p.a)),
            Math.max(d.b0, Math.min(d.b1, p.b)),
          ];
          return Math.hypot(p.a - ca, p.b - cb) > 1.2;
        });
      expect(at({ a, b }), `desk ${k}`).toBe(true);
      for (const far of [1.09, 1.11]) {
        const sides = [
          ...[
            { a: r.a0 - far, b },
            { a: r.a1 + far, b },
            { a, b: r.b0 - far },
            { a, b: r.b1 + far },
          ],
          { a: r.a1 + far * 0.6, b: r.b0 - far * 0.8 },
        ].filter(isAlone);
        expect(sides.length, `desk ${k}`).toBeGreaterThan(0);
        for (const p of sides) expect(at(p), `desk ${k}, ${far} from it`).toBe(far < 1.1);
      }
    }
  });

  test("beside every bed for it, and not beside one where they only wake up", () => {
    const { me, care, goes } = player();
    me.vitals.health = 20;
    const shop = goes(WARD, FAR);
    const halls = must("halls", shop.room.halls);
    for (const [k, bed] of beds.entries()) {
      // With only this one and one that is no help in front of it in the list.
      const useless = { ...bed, a: bed.a + 30, mends: false };
      const own = { beds: [useless, bed], desks: [] };
      Object.defineProperty(shop, "room", {
        value: { ...shop.room, halls: { ...halls, care: own } },
        configurable: true,
      });
      const at = (far: number) => care.canBePatched(goes(WARD, { a: bed.a, b: bed.b + far }));
      expect([at(0), at(1.59), at(1.61)], `bed ${k}`).toEqual([bed.mends, bed.mends, false]);
    }
  });

  test("not for a scratch, and not where nobody does that", () => {
    const { me, care, goes } = player();
    const bed = must(
      "bed",
      beds.find((b) => b.mends),
    );
    const at = (health: number) => {
      me.vitals.health = health;
      return care.canBePatched(goes(WARD, bed));
    };
    expect([at(20), at(FULL - 1), at(FULL - 0.99), at(FULL)]).toEqual([true, true, false, false]);
    me.vitals.health = 20;
    const cell = floorWith(STATION, "wakes");
    expect(care.canBePatched(goes(cell, must("bunk", bedsIn(cell)[0])))).toBe(false);
  });
});

describe("into a bed", () => {
  const WARD = floorWith(HOSPITAL, "mends");
  const mending = bedsIn(WARD).filter((b) => b.mends);
  const closest = (to: Point, but: readonly Bed[] = []) =>
    must(
      "bed",
      mending.filter((b) => !but.includes(b)).sort((p, q) => apart(p, to) - apart(q, to))[0],
    );

  test("the closest one without a friend in it, whoever of them comes first", () => {
    const at = must("bed", mending.at(-1));
    const next = closest(at, [at]);
    const third = closest(at, [at, next]);
    for (const taken of [[], [at], [next], [at, next], [next, at]]) {
      const { me, care, goes } = player();
      const shop = goes(WARD, at);
      me.vitals.health = 35;
      me.friends = taken.map((b, k) => lies(shop, b, `f${k}`));
      expect(care.lieDown(shop, true)).toBe(true);
      const free = !taken.includes(at) ? at : !taken.includes(next) ? next : third;
      expect(me.inBed?.bed, `${taken.length} of them taken`).toBe(free);
      // One step of it is over already, and they keep their own clothes on.
      expect(me.inBed).toMatchObject({ shop, t: STEP, mends: 35 });
      expect(me.gown).toBeNull();
    }
  });

  test("a friend takes one when they lie in it, and not beside it or in another building", () => {
    const at = must("bed", mending[0]);
    const gets = (friend: (shop: Inside) => Friend) => {
      const { me, care, goes } = player();
      const shop = goes(WARD, at);
      // Somebody who is nowhere near comes first.
      me.friends = [lies(shop, { a: -40, b: -40 }, "al"), friend(shop)];
      expect(care.lieDown(shop, true)).toBe(true);
      return me.inBed?.bed === at;
    };
    expect(gets((s) => lies(s, { a: at.a + 0.99, b: at.b }))).toBe(false);
    expect(gets((s) => lies(s, { a: at.a, b: at.b - 0.99 }))).toBe(false);
    expect(gets((s) => lies(s, { a: at.a + 1.01, b: at.b }))).toBe(true);
    expect(gets((s) => ({ ...lies(s, at), shop: s.id + 1 }))).toBe(true);
  });

  test("the closest in both directions of the room, also when they do not stand in a row", () => {
    const { me, care, goes } = player();
    const shop = goes(WARD, { a: 10, b: 8 });
    const halls = must("halls", shop.room.halls);
    const at = (a: number, b: number): Bed => ({ ...(mending[0] as Bed), a: 10 + a, b: 8 + b });
    const beds = [at(0, 4), at(3, 0), at(0, -2), at(-5, 1)];
    const value = { ...shop.room, halls: { ...halls, care: { beds, desks: [] } } };
    Object.defineProperty(shop, "room", { value });
    const order = [2, 1, 0, 3];
    for (const [n, k] of order.entries()) {
      goes(WARD, { a: 10, b: 8 });
      me.friends = order.slice(0, n).map((o) => lies(shop, beds[o] as Bed, `f${o}`));
      expect(care.lieDown(shop, true)).toBe(true);
      expect(me.inBed?.bed, `with ${n} taken`).toBe(beds[k]);
    }
  });

  test("with all of them taken nothing changes", () => {
    const { me, hero, care, goes } = player();
    const shop = goes(WARD, must("bed", mending[0]));
    me.friends = mending.map((b, k) => lies(shop, b, `f${k}`));
    me.vitals.health = 35;
    const was = { ...hero };
    expect(care.lieDown(shop, true)).toBe(false);
    expect([me.inBed, me.gown, me.inside, me.vitals.health]).toEqual([null, null, shop, 35]);
    expect(hero).toEqual(was);
  });

  test("two who are brought in at the same moment do not wake up in one bed", () => {
    const town = townOf();
    for (const now of [3, 100, 250.5, 777]) {
      town.now = now;
      const [one, two] = [player(town), player(town)];
      expect(one.me.wakeIn(HOSPITAL)).toBe(true);
      const first = must("bed", one.me.inBed);
      // Alone they would get the same one: the clock decides, and not who it is.
      expect(two.me.wakeIn(HOSPITAL)).toBe(true);
      expect(two.me.inBed?.bed).toBe(first.bed);
      two.me.friends = [lies(first.shop, { a: -40, b: -40 }, "al"), lies(first.shop, first.bed)];
      expect(two.me.wakeIn(HOSPITAL)).toBe(true);
      expect(two.me.inBed?.bed, `at ${now}`).not.toBe(first.bed);
      // Whoever left the game is no friend in the list any more, so their bed is free again.
      two.me.friends = two.me.friends.slice(0, 1);
      expect(two.me.wakeIn(HOSPITAL)).toBe(true);
      expect(two.me.inBed?.bed).toBe(first.bed);
      // And what the second one did is nothing of the first.
      expect(one.me.inBed).toBe(first);
      expect(first.t).toBe(STEP);
    }
  });

  test("the clock says which, from the first that is free to the last, and never one only for being patched up", () => {
    const { me, town } = player();
    const shop = me.furnish(floorWith(HOSPITAL, "wakes"));
    shop.people.length = 0;
    const beds = bedsIn(shop.unit);
    expect(beds.some((b) => !b.wakes)).toBe(true);
    const waking = beds.filter((b) => b.wakes);
    const gets = (now: number) => {
      town.now = now;
      expect(me.wakeIn(HOSPITAL)).toBe(true);
      return waking.indexOf(must("bed", me.inBed).bed);
    };
    // Its sine is as low as it can be, in the middle, and as high as it can be.
    const at = (turn: number) => ((turn + 20) * 2 * Math.PI) / 37.1;
    expect([at(0.75), at(0.25)].map(gets)).toEqual([0, waking.length - 1]);
    const came = Array.from({ length: 30 }, (_, k) => gets(k * 1.3));
    expect(came).toEqual(
      came.map((_, k) => {
        const roll = Math.sin(k * 1.3 * 37.1) * 0.5 + 0.5;
        return Math.floor(roll * waking.length * 0.999);
      }),
    );
    expect(new Set(came).size).toBe(waking.length);
  });

  test("somebody who lies there all day keeps their bed from who is brought in, and not from who pays", () => {
    const { me, care, goes } = player();
    const shop = me.furnish(floorWith(HOSPITAL, "wakes"));
    const waking = bedsIn(shop.unit).filter((b) => b.wakes);
    const last = must("bed", waking.at(-1));
    const takes = (far: number) => {
      const own = [
        waking.slice(0, -1).map(({ a, b }) => ({ a, b })),
        { a: last.a, b: last.b + far },
      ];
      shop.people.length = 0;
      shop.people.push(...(own.flat() as never[]));
      return me.wakeIn(HOSPITAL);
    };
    expect([takes(0.99), takes(1.01), takes(1.29)]).toEqual([false, true, true]);
    expect(me.inBed?.bed).toBe(last);
    me.getOutOfBed();
    const bed = mending[0] as Bed;
    const ward = goes(WARD, bed);
    ward.people.length = 0;
    ward.people.push({ a: bed.a, b: bed.b } as never);
    me.vitals.health = 20;
    expect(care.lieDown(ward, true)).toBe(true);
    expect(me.inBed?.bed).toBe(bed);
  });

  test("whichever floor they are brought to, and in a building without beds not at all", () => {
    const { me } = player();
    const isWard = (u: Unit) => bedsIn(u).some((b) => b.wakes);
    const floors = must(
      "building with another floor too",
      [HOSPITAL, STATION, PRISON]
        .map((u) => levelsOf(must("floors", u.mall)))
        .find((list) => list.some(isWard) && !list.every(isWard)),
    );
    const other = must(
      "floor without beds",
      floors.find((u) => !isWard(u)),
    );
    expect(me.wakeIn(other)).toBe(true);
    expect(me.inside?.unit.key).toBe(floors.find(isWard)?.key);
    me.inBed = null;
    me.inside = null;
    const shop = must(
      "shop",
      [...new Finder(city).everyHouse()].flatMap((h) => unitsOf(city, h)).find((u) => !u.mall),
    );
    expect(me.wakeIn(shop)).toBe(false);
    expect([me.inBed, me.inside]).toEqual([null, null]);
  });

  test("a room without a single bed takes nobody, and patches up nobody", () => {
    const { me, care, goes } = player();
    const ward = floorWith(STATION, "wakes");
    const shop = goes(ward, { a: 2, b: 2 });
    const halls = must("halls", shop.room.halls);
    const gives = (own: unknown) =>
      Object.defineProperty(shop, "room", {
        value: { ...shop.room, halls: { ...halls, care: own } },
        configurable: true,
      });
    me.vitals.health = 20;
    gives(undefined);
    expect([care.canBePatched(shop), care.lieDown(shop, false)]).toEqual([false, false]);
    gives({ beds: [], desks: [] });
    expect([care.canBePatched(shop), care.lieDown(shop, false)]).toEqual([false, false]);
    expect([me.gown, me.inBed]).toEqual([null, null]);
    // A full cell: beside the first bed, on its first side.
    const bunk = must("bunk", bedsIn(ward)[0]);
    const outs = [
      { a: bunk.a + 1, b: bunk.b + 2 },
      { a: bunk.a - 1, b: bunk.b - 2 },
    ];
    const one = { ...bunk, outs };
    gives({ beds: [{ ...one, wakes: false, outs: [{ a: 9, b: 9 }] }, one], desks: [] });
    me.friends = [lies(shop, bunk)];
    expect(care.lieDown(shop, false)).toBe(true);
    expect([me.hero.x, me.hero.y]).toEqual(shop.toMap(bunk.a + 1, bunk.b + 2));
  });

  test("each building has beds of its own, also when its twin is full", () => {
    const { me } = player();
    expect(OTHER.key).not.toBe(HOSPITAL.key);
    const full = me.furnish(floorWith(HOSPITAL, "wakes"));
    me.friends = bedsIn(full.unit).map((b, k) => lies(full, b, `f${k}`));
    expect(me.wakeIn(HOSPITAL)).toBe(false);
    expect([me.inBed, me.gown, me.inside]).toEqual([null, null, null]);
    expect(me.wakeIn(OTHER)).toBe(true);
    expect(me.inside?.unit.key).toBe(floorWith(OTHER, "wakes").key);
    expect(me.gown).toBe("gown");
  });

  test("the floor that is furnished already is used again, with who is in it", () => {
    const { me } = player();
    const ward = floorWith(HOSPITAL, "wakes");
    const ready = me.furnish(ward);
    me.furnish(floorWith(STATION, "wakes"));
    const makes = vi.spyOn(me, "furnish");
    expect(me.wakeIn(HOSPITAL)).toBe(true);
    expect(me.inBed?.shop).toBe(ready);
    expect(makes).not.toHaveBeenCalled();
    me.shops.clear();
    expect(me.wakeIn(HOSPITAL)).toBe(true);
    expect(makes.mock.calls.map(([u]) => u.key)).toEqual([ward.key]);
    expect(me.inBed?.shop).toBe(me.shops.get(ward.key));
  });

  test.each([
    ["a station", STATION],
    ["the prison", PRISON],
  ])("in a full cell of %s they stand, in the suit, and lie down when one is free", (_, unit) => {
    const { me, hero } = player();
    const shop = me.furnish(floorWith(unit, "wakes"));
    const bunks = bedsIn(shop.unit).filter((b) => b.wakes);
    expect(bunks.length).toBeGreaterThan(1);
    me.friends = bunks.map((b, k) => lies(shop, b, `f${k}`));
    expect(me.wakeIn(unit)).toBe(true);
    expect([me.inBed, me.gown, me.inside]).toEqual([null, "suit", shop]);
    const [bunk] = bunks as [Bed];
    expect([hero.x, hero.y]).toEqual(shop.toMap(bunk.outs[0].a, bunk.outs[0].b));
    // The second one in the list leaves.
    me.friends = me.friends.filter((_f, k) => k !== 1);
    shop.people.length = 0;
    expect(me.wakeIn(unit)).toBe(true);
    expect(me.inBed?.bed).toBe(bunks[1]);
    expect(me.gown).toBe("suit");
  });
});

describe("lying there", () => {
  const WARD = floorWith(HOSPITAL, "mends");
  const mending = bedsIn(WARD).filter((b) => b.mends) as [Bed, Bed];

  test("two in two beds get better each by their own clock, and are whole after ten seconds", () => {
    const town = townOf();
    const [one, two] = [player(town), player(town)];
    [one, two].forEach(({ me, care, goes }, k) => {
      me.vitals.health = [20, 60][k] as number;
      me.vitals.armour = 15;
      expect(care.lieDown(goes(WARD, mending[k] as Bed), true)).toBe(true);
    });
    const rests = (who: typeof one, steps: number) => {
      // They push all the time: that gets nobody up who is patched up.
      for (let k = 0; k < steps; k++) who.me.rest([1, 0, 1]);
    };
    const half = Math.round(PATCH_TIME / 2 / STEP);
    rests(one, half - 1);
    expect(one.me.vitals.health).toBeCloseTo(60, 6);
    expect(two.me.vitals.health).toBeCloseTo(60 + 40 * (STEP / PATCH_TIME), 6);
    rests(two, half - 1);
    expect(two.me.vitals.health).toBeCloseTo(80, 6);
    rests(one, half - 2);
    expect(one.me.inBed).not.toBeNull();
    expect(one.me.vitals.health).toBeLessThan(FULL);
    rests(one, 3);
    expect(one.me.inBed).toBeNull();
    expect(one.me.vitals).toMatchObject({ health: FULL, armour: 15 });
    expect(two.me.inBed?.bed).toBe(mending[1]);
    expect(two.me.vitals.health).toBeCloseTo(80, 6);
  });

  test("they stay where the bed is, whatever pushes them, and in no other shop", () => {
    const { me, hero, care, goes } = player();
    me.vitals.health = 20;
    const shop = goes(WARD, mending[1]);
    expect(care.lieDown(shop, true)).toBe(true);
    Object.assign(hero, { x: 1, y: 2, dx: 0, dy: 1, v: 4 });
    me.inside = null;
    me.rest([0, 0, 0]);
    expect([hero.x, hero.y]).toEqual(shop.toMap(mending[1].a, mending[1].b));
    expect([hero.dx, hero.dy]).toEqual(shop.wayOnMap(mending[1].da, mending[1].db));
    expect([hero.v, me.inside]).toEqual([0, shop]);
  });

  test("who is in no bed is not touched", () => {
    const { me, hero } = player();
    Object.assign(hero, { x: 1, y: 2, v: 4 });
    me.rest([1, 0, 1]);
    expect(hero).toMatchObject({ x: 1, y: 2, v: 4 });
    expect([me.inside, me.inBed, me.getOutOfBed()]).toEqual([null, null, false]);
  });

  test("who woke up gets up after 0.8 seconds, as good as they were", () => {
    const { me } = player();
    me.vitals.health = 70;
    expect(me.wakeIn(HOSPITAL)).toBe(true);
    const on = must("bed", me.inBed);
    expect(on.mends).toBeNull();
    on.t = 0.8 - 2 * STEP;
    me.rest([1, 0, 1]);
    expect(me.inBed).toBe(on);
    me.rest([1, 0, 0.3]);
    me.rest([1, 0, 0.3]);
    expect(me.inBed).toBe(on);
    me.rest([1, 0, 0.31]);
    expect(me.inBed).toBeNull();
    expect(me.vitals.health).toBe(70);
  });

  test("they get up on the side they push to, and without a push on the first", () => {
    const { me, hero, care, goes } = player();
    const bed = must(
      "bed with two sides",
      mending.find((b) => b.outs.length > 1),
    );
    const sides = (shop: Inside) => bed.outs.map(({ a, b }) => shop.toMap(a, b));
    const gets = (dx: number, dy: number) => {
      me.vitals.health = 20;
      const shop = goes(WARD, bed);
      expect(care.lieDown(shop, true)).toBe(true);
      const [x, y] = [hero.x, hero.y];
      // The button on the screen says no way at all.
      expect(dx === 0 && dy === 0 ? me.getOutOfBed() : me.getOutOfBed(dx, dy)).toBe(true);
      const over = ([px, py]: readonly [number, number]) => (px - x) * dx + (py - y) * dy;
      const at = sides(shop).findIndex(([px, py]) => px === hero.x && py === hero.y);
      expect(over([hero.x, hero.y])).toBe(Math.max(...sides(shop).map(over)));
      return at;
    };
    expect(gets(0, 0)).toBe(0);
    const shop = goes(WARD, bed);
    const [x, y] = shop.toMap(bed.a, bed.b);
    for (const [k, [px, py]] of sides(shop).entries()) {
      const far = Math.hypot(px - x, py - y);
      expect(gets((px - x) / far, (py - y) / far), `side ${k}`).toBe(k);
    }
  });
});

describe("outside at once", () => {
  const frontOf = (unit: Unit) => {
    const [x, y] = civicDoor(unit);
    return { x, y, dx: unit.uy, dy: -unit.ux };
  };

  test.each([
    ["a hospital", HOSPITAL],
    ["the other hospital", OTHER],
    ["a station", STATION],
  ])("is before the front door of %s", (_, unit) => {
    const { me, hero } = player();
    expect(me.wakeIn(unit)).toBe(true);
    expect(me.discharge()).toBe(true);
    expect(hero).toMatchObject(frontOf(unit));
    expect([me.inside, me.inBed, me.gown]).toEqual([null, null, null]);
    expect(me.travels?.now).toBeNull();
    // Once: outside they wear their own clothes.
    expect(me.discharge()).toBe(false);
    expect(hero).toMatchObject(frontOf(unit));
  });

  test("out of the prison it is the lodge in its wall, wherever that is in the list", () => {
    for (const list of [[PRISON, GATE], [GATE, PRISON], [PRISON]]) {
      const { me, hero } = player();
      vi.spyOn(me, "prisons", "get").mockReturnValue(list);
      expect(me.wakeIn(PRISON)).toBe(true);
      expect(me.discharge()).toBe(true);
      expect(hero).toMatchObject(frontOf(list.includes(GATE) ? GATE : PRISON));
      expect(me.gown).toBeNull();
    }
    // Who comes out of a station on that island has nothing to do with it.
    const { me, hero } = player();
    vi.spyOn(me, "prisons", "get").mockReturnValue([GATE, PRISON]);
    expect(me.wakeIn(STATION)).toBe(true);
    expect(me.discharge()).toBe(true);
    expect(hero).toMatchObject(frontOf(STATION));
  });

  test("is only for who wears the gown in there, and the friend beside them stays", () => {
    const town = townOf();
    const [one, two] = [player(town), player(town)];
    expect(one.me.wakeIn(HOSPITAL)).toBe(true);
    const first = must("bed", one.me.inBed);
    two.goes(first.shop.unit, first.bed);
    expect(two.me.discharge()).toBe(false);
    expect(two.me.inside).not.toBeNull();
    two.me.friends = [lies(first.shop, first.bed)];
    expect(two.me.wakeIn(HOSPITAL)).toBe(true);
    expect(two.me.discharge()).toBe(true);
    expect([one.me.inBed, one.me.gown, one.me.inside]).toEqual([first, "gown", first.shop]);
    // In a gown, and in no building any more.
    one.me.inside = null;
    expect(one.me.discharge()).toBe(false);
    expect(one.me.gown).toBe("gown");
  });
});
