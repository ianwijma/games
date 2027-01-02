/**
 * How the police look for somebody, one look at a time: who they see and lose, where they look then, when they give up and what they still
 * know after that, what heat 5 pays, and what whoever plays hears of it all. How it goes in a whole chase is in `rules.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Guest } from "../../play/guest";
import { ALL_OUT, FACE, FORCES, HIDES, LASTS, OUTSIDE, PAYS, UNSEEN } from "../../play/law";
import { TICK } from "../../play/patroltick";
import type { File } from "../../play/policefile";
import type { Premises } from "../../play/premises";
import { type Player, policeLooks } from "../../play/testlooks";
import { PLAIN, testSpot } from "../../play/testspot";
import { hallId } from "../../shops/company";
import { KNOWN } from "../../shops/lawconsts";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const start = policeLooks(city, HERE);
const WEST = { dx: -1 };
const HALL = hallId(0, 0);
const SHOP = 5_000_000;

/** Somebody at this heat, whom nobody saw for so many seconds, last of all right where they stand. */
function hunted(heat: number, hidden = 0, is: Partial<Player> = {}) {
  const own = start();
  const who = own.player(0, 0, is);
  own.police.accuse(who, heat);
  const file = own.police.fileOf(who);
  Object.assign(file, { seen: false, hidden });
  return { ...own, who, file };
}

describe("seen, and out of sight", () => {
  test("as soon as one of them sees somebody they know where that one is and how they go, and the circle is gone", () => {
    const { who, file, officer, look } = hunted(1, 5);
    Object.assign(file, { circle: { x: HERE.x, y: HERE.y, r: 50 }, looks: true });
    Object.assign(who.hero, { x: HERE.x + 3, dx: 0, dy: -1, v: 4, h: 0.2 });
    officer(20, 0, WEST);
    look();
    expect(file).toMatchObject({ seen: true, hidden: 0, circle: null, car: null, looks: true });
    expect(file.last).toEqual({ x: HERE.x + 3, y: HERE.y, h: 0.2, vx: 0, vy: -4 });
  });

  test("who looks the other way sees nobody, unless that one is right behind them", () => {
    const seen = (x: number) => {
      const { file, officer, look } = hunted(1);
      officer(x, 0, { dx: 1 });
      look();
      return file.seen;
    };
    expect([seen(9.9), seen(10.1)]).toEqual([true, false]);
  });

  test("in a car they remember the car and its speed, and only on foot how somebody looks", () => {
    const own = start();
    const car = own.car("merrow", 0, 0, 0, { vx: 7, vy: -2 });
    const who = own.player(0, 0, {}, { car, v: 3 });
    own.police.accuse(who, 1);
    const file = own.police.fileOf(who);
    expect([file.car === car, file.looks]).toEqual([true, false]);
    expect(file.last).toMatchObject({ vx: 7, vy: -2 });
    Object.assign(who.hero, { car: null, rides: car });
    own.officer(20, 0, WEST);
    own.look();
    expect([file.car === car, file.looks]).toEqual([true, false]);
    who.hero.rides = null;
    own.look();
    expect([file.car, file.looks]).toEqual([null, true]);
    // And that they know, also when they see them drive again.
    who.hero.car = car;
    own.look();
    expect([file.car === car, file.looks]).toEqual([true, true]);
  });

  test("they look for somebody after a second and a half, ahead of where that one went", () => {
    const circle = (heat: number, hidden: number) => {
      const { police, file, look } = hunted(heat, hidden);
      Object.assign(file, { last: { x: HERE.x + 2, y: HERE.y - 1, h: 0, vx: 9, vy: -6 } });
      look();
      expect(file.hidden).toBeCloseTo(hidden + TICK, 9);
      expect([file.seen, police.fileOf(file.who).heat]).toEqual([false, heat]);
      return file.circle;
    };
    expect(circle(1, UNSEEN - TICK * 1.5)).toBeNull();
    for (const [k, r] of FORCES.normal.circle.entries()) {
      expect(circle(k + 1, UNSEEN - TICK / 2)).toEqual({ x: HERE.x + 11, y: HERE.y - 7, r });
    }
  });

  /** Seconds until they give up. */
  const until = ({ file, look }: ReturnType<typeof hunted>) => {
    for (let n = 1; n < 2000; n++) {
      look();
      if (file.heat === 0) return n * TICK;
    }
    return Number.POSITIVE_INFINITY;
  };
  test("the circle stays where it is, and out of it they give up much sooner, but not at once (feedback 364)", () => {
    for (const [k, seconds] of OUTSIDE.entries()) {
      const own = hunted(k + 1, UNSEEN);
      const { who, file, look } = own;
      const r = FORCES.normal.circle[k] as number;
      look();
      const { circle } = file;
      Object.assign(file.last, { x: HERE.x + 50 });
      // Just inside of it, as long as anywhere.
      who.hero.x = HERE.x + r - 1;
      look(10);
      expect([file.heat, file.slips, file.circle === circle]).toEqual([k + 1, 0, true]);
      // And out of it: what was full of the bar already counts.
      who.hero.x = HERE.x + r + 1;
      const left = 1 - file.hidden / (HIDES[k] as number);
      expect(until(own), `heat ${k + 1}`).toBeCloseTo(seconds * left, 0);
      expect([file.heat, file.circle, file.slips]).toEqual([0, null, 0]);
    }
  });

  test("back in the circle the bar goes on as slowly as before, and being seen begins it again", () => {
    const own = hunted(2, UNSEEN);
    const { who, file, look, officer } = own;
    look();
    who.hero.x = HERE.x + 200;
    look(50);
    const { slips, hidden } = file;
    expect(slips).toBeGreaterThan(0.3);
    expect(who.law.hides).toBeCloseTo(hidden / 30 + slips, 9);
    who.hero.x = HERE.x;
    look(10);
    expect(file.slips).toBe(slips);
    expect(who.law.hides).toBeCloseTo(hidden / 30 + slips + 1 / 30, 9);
    officer(20, 0, WEST);
    look();
    expect(file).toMatchObject({ seen: true, hidden: 0, slips: 0, circle: null });
  });

  test("or whoever stays out of sight long enough, longer with more heat, and longest in a station", () => {
    const free = (heat: number, hidden: number, is: Partial<Player> = {}) => {
      const { file, look } = hunted(heat, hidden, is);
      look();
      return file.heat === 0;
    };
    for (const [k, seconds] of HIDES.entries()) {
      expect(free(k + 1, seconds - TICK * 1.5)).toBe(false);
      expect(free(k + 1, seconds - TICK / 2)).toBe(true);
    }
    const below = { shop: HALL, away: true };
    expect(free(1, 20 * 1.8 - TICK * 1.5, below)).toBe(false);
    expect(free(1, 20 * 1.8 - TICK / 2, below)).toBe(true);
    // In a shop, and in a train that left the station, as anywhere.
    expect(free(1, 20 - TICK / 2, { shop: SHOP, away: true })).toBe(true);
    expect(free(1, 20 - TICK / 2, { away: true })).toBe(true);
  });

  test("on a train, in a station and in a safehouse the circle does not count, in a shop it does", () => {
    const free = (is: Partial<Player>, den = false) => {
      const { police, file, who, look } = hunted(1, 3, is);
      Object.assign(police, { denIds: new Set(den ? [SHOP] : []) });
      file.shop = who.shop;
      look();
      who.hero.x += 5000;
      // Long enough for who is out of the circle, and not for who only hides.
      look(60);
      return file.heat === 0;
    };
    expect(free({})).toBe(true);
    expect(free({ away: true })).toBe(false);
    expect(free({ away: true, shop: HALL })).toBe(false);
    expect(free({ away: true, shop: SHOP })).toBe(true);
    expect(free({ away: true, shop: SHOP }, true)).toBe(false);
    // The hall of a station that somebody can look into from the street is not away.
    expect(free({ shop: HALL })).toBe(true);
  });

  test("who changed cars or clothes unseen is only known from close by", () => {
    const seen = (x: number, looks: boolean, circle = true) => {
      const { file, officer, look } = hunted(1, 5);
      Object.assign(file, { looks, circle: circle ? { x: HERE.x, y: HERE.y, r: 90 } : null });
      officer(x, 0, WEST);
      look();
      return file.seen;
    };
    expect([seen(9.9, false), seen(10.1, false), seen(10.1, true)]).toEqual([true, false, true]);
    // Somebody they lost only just now they still know.
    expect(seen(10.1, false, false)).toBe(true);
  });
});

describe("who nobody looks for", () => {
  test("who is on the way to the hospital is not wanted any more, and who did nothing has nothing to lose", () => {
    const { police, who, file, look } = hunted(1, 1);
    who.gone = true;
    look();
    expect([file.heat, file.looks, who.law.heat]).toEqual([0, false, 0]);
    file.looks = true;
    look();
    expect(file.looks).toBe(true);
    // Nobody finds them there either, whatever they know of them.
    police["faces"].set(who as Guest, 1e9);
    look();
    expect(file.heat).toBe(0);
  });

  test("whoever keeps no count of it can still play", () => {
    const own = start();
    const who = own.player(0, 0, { law: undefined });
    own.police.accuse(who, 1);
    own.look();
    expect(own.police.fileOf(who).heat).toBe(1);
  });

  test("of who sits in the back of their car nothing changes", () => {
    const { who, file, look } = hunted(2, 1);
    who.law.cuffs = true;
    look();
    expect([file.heat, file.hidden, file.seen]).toEqual([2, 1, false]);
  });
});

describe("in a big bin", () => {
  const climbsIn = (heat: number, seen: boolean) => {
    const own = start();
    const who = own.player();
    if (heat > 0) own.police.accuse(who, heat);
    const file = own.police.fileOf(who);
    Object.assign(file, { seen });
    who.binned = true;
    own.look();
    return { ...own, who, file };
  };
  test("whoever they see climb in is found there, and nobody else", () => {
    expect(climbsIn(1, true).file.bin).toBe("found");
    expect(climbsIn(1, false).file.bin).toBe("hides");
    expect(climbsIn(0, true).file.bin).toBe("hides");
  });
  test("that stays so until they climb out", () => {
    const { who, file, look } = climbsIn(1, false);
    file.seen = true;
    look();
    expect(file.bin).toBe("hides");
    who.binned = false;
    look();
    expect(file.bin).toBe("out");
    const found = climbsIn(1, true);
    found.look(3);
    expect([found.file.bin, found.file.seen]).toEqual(["found", false]);
  });
});

describe("who they still know", () => {
  /** What they know of somebody at heat 0 whom an officer has before their eyes. */
  const wanted = (x: number, knows: { car?: boolean; face?: boolean }, sits?: "car" | "rides") => {
    const own = start();
    const car = own.car("merrow", 0);
    const who = own.player(0, 0, {}, sits ? { [sits]: car } : {});
    if (knows.car) own.police["known"].set(car, 1e9);
    if (knows.face) own.police["faces"].set(who, 1e9);
    own.officer(x, 0, WEST);
    own.look();
    return own.police.fileOf(who).heat;
  };
  test("a face from twenty metres, and only on foot", () => {
    expect([wanted(FACE - 0.1, { face: true }), wanted(FACE + 0.1, { face: true })]).toEqual([
      1, 0,
    ]);
    for (const x of [0.5, FACE - 0.1]) expect(wanted(x, {})).toBe(0);
    for (const sits of ["car", "rides"] as const) expect(wanted(5, { face: true }, sits)).toBe(0);
  });
  test("a car from as far as they see, when they look at who drives it", () => {
    for (const sits of ["car", "rides"] as const) {
      const heat = sits === "car" ? 1 : 0;
      expect(wanted(31, { car: true }, sits)).toBe(heat);
      expect(wanted(33, { car: true }, sits)).toBe(0);
    }
    expect(wanted(5, {}, "car")).toBe(0);
  });
  test("both only until the three minutes are over", () => {
    for (const [late, heat] of [
      [0.15, 1],
      [0.05, 0],
    ] as const) {
      for (const sits of [false, true]) {
        const own = start();
        const car = own.car("merrow", 0);
        const who = own.player(0, 0, {}, sits ? { car } : {});
        const until = own.town.now + late;
        if (sits) own.police["known"].set(car, until);
        else own.police["faces"].set(who, until);
        own.look();
        own.officer(5, 0, WEST);
        own.look();
        expect(own.police.fileOf(who).heat).toBe(heat);
      }
    }
  });
  test("not who is in a shop, until they shoot out of it", () => {
    const own = start();
    const who = own.player(0, 0, { shop: SHOP, away: true });
    own.shop(SHOP);
    own.police["faces"].set(who, 1e9);
    own.officer(5, 0, WEST);
    own.look();
    expect(own.police.fileOf(who).heat).toBe(0);
    own.police.bares(who);
    own.look();
    expect(own.police.fileOf(who).heat).toBe(1);
  });
});

describe("into a shop", () => {
  /** Somebody goes in there now, and a floor that officers can go after them to. */
  const goesIn = (seen: boolean, hidden: number, is: Partial<Premises> = {}) => {
    const own = hunted(1, hidden);
    const floor = own.shop(SHOP, is);
    own.file.seen = seen;
    Object.assign(own.who, { shop: SHOP, away: true });
    own.look();
    return { ...own, floor };
  };
  test("they go after who they saw go in, or saw a moment before that", () => {
    const follows = (seen: boolean, hidden: number) => {
      const { file, floor } = goesIn(seen, hidden);
      expect([file.shop, file.went]).toEqual([SHOP, false]);
      return file.inside === floor;
    };
    expect(follows(true, 9)).toBe(true);
    expect(follows(false, UNSEEN - 0.01)).toBe(true);
    expect(follows(false, UNSEEN + 0.01)).toBe(false);
  });
  test("of a station they only know the way after a moment, and do not forget that they saw it", () => {
    const own = hunted(1);
    Object.assign(own.who, { shop: HALL, away: true });
    own.file.seen = true;
    const plan = { ready: false, exits: [] as number[], explore: vi.fn() };
    own.police["stops"].set(HALL, { id: HALL, plan, clear: () => true } as never);
    own.look();
    expect([own.file.went, own.file.inside]).toEqual([true, null]);
    Object.assign(plan, { ready: true });
    own.look();
    expect(own.file.inside).toBeNull();
    plan.exits.push(1);
    own.look();
    expect([own.file.went, own.file.inside?.id]).toEqual([false, HALL]);
  });
  test("who comes out again unseen is not in there any more as soon as somebody sees them", () => {
    const { file, who, floor, officer, look } = goesIn(true, 0);
    expect(file.inside === floor).toBe(true);
    Object.assign(who, { shop: 0, away: false });
    look();
    expect([file.shop, file.inside === floor]).toEqual([0, true]);
    officer(10, 0, WEST);
    look();
    expect(file.inside).toBeNull();
  });
  test("when they looked everywhere and went out, they do not go in again for who was there all the time", () => {
    const { file, look } = goesIn(true, 0);
    Object.assign(file, { inside: null, hidden: 0.5 });
    look();
    expect([file.seen, file.inside]).toEqual([false, null]);
  });
  test("seen in the hall of a station that nobody knows yet, they still know the shop before that", () => {
    const { police, file, who, floor, officer, look } = goesIn(true, 0);
    const plan = { ready: false, exits: [], explore: vi.fn() };
    police["stops"].set(HALL, { id: HALL, plan, clear: () => true } as never);
    Object.assign(who, { shop: HALL, away: false });
    officer(10, 0, WEST);
    look();
    expect([file.seen, file.inside === floor]).toEqual([true, true]);
  });
  test("an officer who is in there sees them there, and nobody in another shop or on the street does", () => {
    const sees = (where: number | null, is: Partial<Premises> = {}) => {
      const own = goesIn(false, 9, is);
      const other = own.shop(SHOP + 1);
      own.officer(8, 0, WEST, where === null ? null : where === SHOP ? own.floor : other);
      own.look();
      expect(own.file.inside === own.floor).toBe(own.file.seen);
      return own.file.seen;
    };
    expect([sees(SHOP), sees(SHOP + 1), sees(null)]).toEqual([true, false, false]);
    expect(sees(SHOP, { clear: () => false })).toBe(false);
  });
});

describe("heat 5 pays", () => {
  /** What they earned after so many looks. The second one is exactly the one that counts. */
  const earns = (heat: number, looks: number, is: Partial<Player> = {}, sees = true) => {
    const own = start();
    const earned = vi.spyOn(own.town, "earn").mockImplementation(() => {});
    const who = own.player(0, 0, is);
    own.police.accuse(who, heat);
    own.police.fileOf(who).lasts = LASTS - TICK * 1.5;
    if (sees) own.officer(20, 0, WEST);
    own.look(looks);
    expect(earned.mock.calls.every(([to]) => to === who)).toBe(true);
    return earned.mock.calls.map(([, ...much]) => much);
  };
  const paid = [PAYS, HERE.x, HERE.y];
  test("for every ten seconds that somebody sees them, and not below that", () => {
    expect(earns(ALL_OUT, 1)).toEqual([]);
    expect(earns(ALL_OUT, 2)).toEqual([paid]);
    expect(earns(ALL_OUT + 1, 2)).toEqual([paid]);
    expect(earns(ALL_OUT - 1, 2)).toEqual([]);
    expect(earns(ALL_OUT, 2, {}, false)).toEqual([]);
    expect(earns(ALL_OUT, 2 + LASTS / TICK)).toEqual([paid, paid]);
  });
  test("not who lies there and needs a friend", () => {
    expect(earns(ALL_OUT, 2, { helpless: true })).toEqual([]);
  });
});

describe("when it is over", () => {
  /** Everything that a file can say about a chase. */
  const FULL: Partial<File> = {
    ...{ heat: 2, more: 2, seen: true, hidden: 0, slips: 0.5, grip: 0.5 },
    circle: { x: 0, y: 0, r: 1 },
    ...{ crumbs: [{ x: 0, y: 0, n: 1 }], looks: true, inside: {} as Premises, went: true },
  };
  const EMPTY: Partial<File> = {
    ...{ heat: 0, more: 0, seen: false, hidden: 0, slips: 0, circle: null, grip: 0 },
    ...{ crumbs: [], car: null, looks: false, inside: null, went: false },
  };
  test("they forget where somebody went, and keep what the car and the face look like for three minutes", () => {
    const own = start();
    const car = own.car("merrow", 0);
    const who = own.player(0, 0, {}, { car });
    const file = own.police.fileOf(who);
    Object.assign(file, { ...FULL, car, seen: false, hidden: 1e3 });
    own.look();
    expect(file).toMatchObject(EMPTY);
    expect(who.law.known).toBeCloseTo(KNOWN, 6);
    expect(who.law.looks).toBeCloseTo(KNOWN, 6);
  });
  test("but only of what they saw", () => {
    const keeps = (is: Partial<File>) => {
      const own = start();
      const car = own.car("merrow", 0);
      const who = own.player(0, 0, {}, { car });
      const file = own.police.fileOf(who);
      Object.assign(file, { ...FULL, car, seen: false, hidden: 1e3, ...is });
      own.look();
      return [who.law.known > 0, who.law.looks > 0];
    };
    expect(keeps({ car: null })).toEqual([false, true]);
    expect(keeps({ looks: false })).toEqual([true, false]);
  });
  test("who was in the hospital or a cell is forgiven: no heat, no face, no hold-up, and out of every car of theirs", () => {
    const own = start();
    const [who, other] = [own.player(), own.player(5)];
    const units = [own.patrol(-30), own.patrol(-40)];
    for (const u of units) u.prisoners.push(other);
    units[1]?.prisoners.push(who);
    const busy = own.patrol(-50);
    busy.chase(own.police.fileOf(other));
    const file = own.police.fileOf(who);
    Object.assign(file, { ...FULL, seen: true, hidden: 9 });
    for (const one of [who, other]) {
      own.police["faces"].set(one, 1e9);
      own.police.heldUp(one, HERE.x, HERE.y);
    }
    own.police.forgives(who);
    expect(file).toMatchObject(EMPTY);
    // One that never had them goes on with what it was doing.
    expect(busy.file?.who === other).toBe(true);
    expect([...own.police["faces"].keys()].map((w) => w === other)).toEqual([true]);
    expect([...own.police["sought"].keys()].map((w) => w === other)).toEqual([true]);
    expect(units.map((u) => u.prisoners.map((w) => w === other))).toEqual([[true], [true]]);
  });
});

describe("what whoever plays hears of it", () => {
  test("nothing, when they did nothing", () => {
    const own = start();
    const who = own.player();
    own.look();
    expect(who.law).toEqual({
      ...{ heat: 0, seen: false, hides: 0, circle: null, grip: 0, caller: null },
      ...{ known: 0, looks: 0, cuffs: false },
    });
  });

  test("how much they are wanted and where, how far they are with hiding, and how firm somebody holds them", () => {
    const { who, file, look } = hunted(1, 5);
    file.grip = 0.3;
    look();
    expect(who.law).toMatchObject({ heat: 1, seen: false, cuffs: false, known: 0 });
    expect(who.law.circle === file.circle).toBe(true);
    expect(who.law.hides).toBeCloseTo((5 + TICK) / 20, 9);
    expect(who.law.grip).toBeCloseTo(0.3 - TICK / 0.7, 9);
    Object.assign(file, { hidden: 5 });
    who.shop = HALL;
    look();
    expect(who.law.hides).toBeCloseTo((5 + TICK) / 36, 9);
  });

  test("while somebody sees them they do not hide", () => {
    const { who, officer, look } = hunted(1, 5);
    officer(20, 0, WEST);
    look();
    expect(who.law).toMatchObject({ heat: 1, seen: true, hides: 0, circle: null });
  });

  test("in one car as much as whoever in there has the most, and beside it only their own", () => {
    const own = start();
    const car = own.car("merrow", 0);
    const driver = own.player(0, 0, {}, { car });
    const beside = own.player(0, 0, {}, { rides: car });
    const walks = own.player(5);
    own.police.accuse(beside, 2);
    own.police.fileOf(driver).grip = 0.9;
    own.look();
    expect([driver, beside, walks].map((g) => g.law.heat)).toEqual([2, 2, 0]);
    own.police.accuse(driver, 3);
    own.look();
    expect([driver, beside, walks].map((g) => g.law.heat)).toEqual([3, 3, 0]);
    own.police.accuse(own.player(8), 1);
    own.look();
    expect(walks.law.heat).toBe(0);
  });

  /** A driver who did nothing, and somebody beside them whom the police want. */
  function inOneCar() {
    const own = start();
    const car = own.car("merrow", 0);
    const driver = own.player(0, 0, {}, { car });
    const beside = own.player(0, 0, {}, { rides: car });
    own.police.accuse(beside, 1);
    return { ...own, car, driver, beside, file: own.police.fileOf(beside) };
  }
  test("in one car: the grip, the looks and who calls are only of who it is about", () => {
    const { police, driver, beside, file, someone, look } = inOneCar();
    Object.assign(file, { grip: 0.5, looks: true });
    police.ranOut(beside, someone(9, 0, { state: "stand" }, "driver"), HERE.x, HERE.y);
    look();
    const { caller, grip, looks, known } = beside.law;
    expect(caller).not.toBeNull();
    expect([grip > 0.3, looks > 0, known > 0]).toEqual([true, true, true]);
    expect(driver.law).toMatchObject({ heat: 1, grip: 0, looks: 0, caller: null, known });
  });
  test("who is told first hears too of an arrest in the same look", () => {
    const { car, driver, beside, file, officer, look } = inOneCar();
    officer(0, car.wide / 2 + 1, { dx: 0, dy: -1 });
    file.grip = 1;
    look();
    expect(beside.jailed).toHaveBeenCalledTimes(1);
    expect(driver.law.heat).toBe(0);
  });

  test("and nothing any more in the look in which the police go off", () => {
    const { police, who, file, look } = hunted(3, 5);
    Object.assign(file, { grip: 0.5, looks: true });
    look();
    expect(who.law.heat).toBe(3);
    Object.assign(who.law, { grip: 0.5, cuffs: true });
    police.strength = "off";
    look();
    expect(who.law).toEqual({
      ...{ heat: 0, seen: false, hides: 0, circle: null, grip: 0, caller: null },
      ...{ known: 0, looks: 0, cuffs: false },
    });
  });

  test("whether they know the car: fully while they are after it, and less and less when they lost it", () => {
    const own = start();
    const [car, other] = [own.car("merrow", 0), own.car("merrow", 20)];
    const who = own.player(0, 0, {}, { car });
    own.police.accuse(who, 1);
    own.look();
    expect(who.law.known).toBe(KNOWN);
    who.hero.car = other;
    own.look();
    expect(who.law.known).toBe(0);
    own.police["known"].set(other, own.town.now + 50);
    own.look();
    expect(who.law.known).toBeCloseTo(50 - TICK, 6);
    who.hero.car = null;
    own.look();
    expect(who.law.known).toBe(0);
  });

  test("whether they know their looks: fully while they are after who they saw on foot", () => {
    const own = start();
    const car = own.car("merrow", 0);
    const who = own.player(0, 0, {}, { car });
    own.police.accuse(who, 1);
    own.look();
    expect(who.law.looks).toBe(0);
    own.police["faces"].set(who, own.town.now + 50);
    own.look();
    expect(who.law.looks).toBeCloseTo(50 - TICK, 6);
    own.police.fileOf(who).looks = true;
    own.look();
    expect(who.law.looks).toBe(KNOWN);
    Object.assign(own.police.fileOf(who), { heat: 0 });
    own.look();
    expect(who.law.looks).toBeCloseTo(50 - TICK * 3, 6);
  });

  test("who calls because of them, and how long that still takes, as soon as that one is on the phone", () => {
    const own = start();
    const [who, other] = [own.player(), own.player(5)];
    const w = own.someone(9, 0, { state: "back" }, "driver");
    expect(own.police.ranOut(who, w, HERE.x, HERE.y)).toBe(true);
    w.state = "wait";
    own.look();
    expect(who.law.caller).toBeNull();
    w.state = "stand";
    own.look();
    expect(who.law.caller).toEqual({ x: w.x, y: w.y, left: 3 });
    own.look(2);
    expect(who.law.caller?.left).toBeCloseTo(3 - TICK * 2, 9);
    own.look(26);
    expect(who.law.caller?.left).toBeCloseTo(TICK * 2, 9);
    expect(other.law.caller).toBeNull();
  });

  test("whether they sit in the back of one of their cars", () => {
    const own = start();
    const [who, other] = [own.player(), own.player(5)];
    own.patrol(-30);
    own.patrol(-40).prisoners.push(who);
    own.look();
    expect([who.law.cuffs, other.law.cuffs]).toEqual([true, false]);
  });
});
