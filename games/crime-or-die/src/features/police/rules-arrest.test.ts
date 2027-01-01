/**
 * How an officer gets hold of somebody, and where that one goes then, one look at a time. And who takes a car of the police: when that counts,
 * and what whoever sat in it does. A whole arrest, with the ride to the station, is in `police.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { TANK } from "../../play/army";
import { badgeOf } from "../../play/garage";
import type { Hero } from "../../play/guest";
import { ARM, CREEPS, HOLD, RUNS, SLIPS, WAR, WINDOW, WORN } from "../../play/law";
import type { Patrol } from "../../play/patrol";
import { TICK } from "../../play/patroltick";
import { type Looks, type Player, policeLooks } from "../../play/testlooks";
import { PLAIN, testSpot } from "../../play/testspot";
import { hallId } from "../../shops/company";
import type { Walker } from "../../traffic/walker";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const start = policeLooks(city, HERE);
const WEST = { dx: -1 };
const HALL = hallId(0, 0);
const SHOP = 5_000_000;
/** How much they let go in one look. */
const LETS = TICK / 0.7;

/** Somebody they want, with a grip of a half on them. What it is a look later, compared with that. */
function held(
  puts: (own: Looks, who: Player) => void = ({ officer }) => void officer(1, 0, WEST),
  is: Partial<Player> = {},
  body: Partial<Hero> = {},
  heat = 1,
) {
  const own = start();
  const who = own.player(0, 0, is, body);
  own.police.accuse(who, heat);
  const file = own.police.fileOf(who);
  puts(own, who);
  file.grip = 0.5;
  own.look();
  return file.grip === 0 ? null : Math.round((file.grip - 0.5) * 1e6) / 1e6;
}
const about = (much: number) => Math.round(much * 1e6) / 1e6;
const by = (x: number, is: Partial<Walker> = {}, y = 0) =>
  ((own) => void own.officer(x, y, { ...WEST, ...is })) as (own: Looks) => void;

describe("a grip on who is on foot", () => {
  const stands = about(TICK / HOLD.stands);
  const off = about(-LETS);

  test("grows with an officer within reach, and goes when there is none", () => {
    expect([held(by(ARM - 0.01)), held(by(ARM + 0.01))]).toEqual([stands, off]);
    expect(held(by(0, {}, ARM - 0.01))).toBe(stands);
    // More of them are no faster, and whoever lies there or is no officer has nobody.
    expect(held((own) => [1, 0.5].forEach((x) => void own.officer(x)))).toBe(stands);
    expect(held(by(1, { state: "lie" }))).toBe(off);
    expect(held((own) => void own.someone(1))).toBe(off);
  });
  test("is faster on who lies on the ground, and slower on who runs", () => {
    expect(held(undefined, {}, { down: 0.1 })).toBe(about(TICK / HOLD.lies));
    // Also when they still slide along it.
    expect(held(undefined, {}, { down: 0.1, v: RUNS + 1 })).toBe(about(TICK / HOLD.lies));
    expect(held(undefined, {}, { v: RUNS })).toBe(stands);
    expect(held(undefined, {}, { v: RUNS + 0.01 })).toBe(about((TICK / HOLD.stands) * SLIPS));
  });
  test("comes over the edge of a bin from a bit further away", () => {
    const binned = { binned: true };
    expect(held(by(ARM + 0.69), binned)).toBe(stands);
    expect(held(by(ARM + 0.71), binned)).toBe(off);
  });
  test("is not there on who swims, or stands on another floor or a bridge", () => {
    expect(held(undefined, {}, { swims: true })).toBe(off);
    expect([held(by(1, { low: 1.49 })), held(by(1, { low: -1.49 }))]).toEqual([stands, stands]);
    expect([held(by(1, { low: 1.51 })), held(by(1, { low: -1.51 }))]).toEqual([off, off]);
    expect(held(by(1, { low: 6 }), {}, { h: 5 })).toBe(stands);
  });
  test("never goes below nothing", () => {
    const own = start();
    const who = own.player();
    own.police.accuse(who, 1);
    own.look(3);
    expect(own.police.fileOf(who).grip).toBe(0);
  });
  test("begins in the same look in which they find who held up a shop", () => {
    const own = start();
    const who = own.player();
    own.police.heldUp(who, HERE.x, HERE.y);
    own.town.now += 3.1;
    own.officer(1, 0, WEST);
    own.look();
    const { heat, grip } = own.police.fileOf(who);
    expect([heat, about(grip)]).toEqual([2, stands]);
  });
  test("only of who is in the same shop", () => {
    const away = { shop: SHOP, away: true };
    const inShop = (id: number) => (own: Looks) =>
      void own.officer(1, 0, WEST, id === 0 ? null : own.shop(id));
    expect(held((own) => [own.shop(SHOP), inShop(SHOP)(own)], away)).toBe(stands);
    expect(held((own) => [own.shop(SHOP), inShop(SHOP + 1)(own)], away)).toBe(off);
    expect(held((own) => [own.shop(SHOP), inShop(0)(own)], away)).toBe(off);
    expect(held(inShop(SHOP))).toBe(off);
  });
});

describe("a grip on who sits in a car", () => {
  const sits = about(TICK / HOLD.sits);
  const off = about(-TICK);
  /** An officer beside the door of it, so many metres from its side. */
  const beside = (far: number, name = "merrow", v = 0, seat: "car" | "rides" = "car") =>
    held((own, who) => {
      const car = own.car(name, 0, 0, 0, { vx: v });
      Object.assign(who.hero, { [seat]: car });
      own.officer(0, car.wide / 2 + far, { dx: 0, dy: -1 });
    });

  test("grows when it stands still, or only pushes, with an officer at its side", () => {
    expect([beside(WINDOW - 0.01), beside(WINDOW + 0.01)]).toEqual([sits, off]);
    expect(beside(1, "merrow", CREEPS - 0.01)).toBe(sits);
    expect(beside(1, "merrow", CREEPS + 0.01)).toBe(off);
    expect(beside(1, "merrow", 0, "rides")).toBe(sits);
  });
  test("but never on who is in a tank: the hatch does not open from the outside for them", () => {
    expect(beside(1, TANK)).toBe(off);
  });
});

describe("nobody holds on to", () => {
  test("who they do not want, or want for shooting", () => {
    expect(held(undefined, {}, {}, 2)).not.toBeNull();
    expect(held(undefined, {}, {}, WAR)).toBeNull();
    expect(held((own, who) => [by(1)(own), own.police.forgives(who)])).toBeNull();
  });
  test("who is on a train, in an ambulance, lies there without health, or sits in the back of a car of theirs", () => {
    expect(held(undefined, { away: true })).toBeNull();
    expect(held(undefined, { gone: true })).toBeNull();
    expect(held(undefined, { helpless: true })).toBeNull();
    const back = held((own, who) => {
      const unit = own.patrol(-30);
      unit.prisoners.push(who);
      own.look();
      expect(who.law.cuffs).toBe(true);
      own.police.fileOf(who).heat = 1;
      by(1)(own);
    });
    expect(back).toBeNull();
  });
  test("who is in a safehouse, where nobody can follow them", () => {
    expect(held(undefined, { away: true, shop: SHOP + 7 })).toBeNull();
  });
});

describe("when they have somebody", () => {
  /** Somebody who is caught in this look, beside a friend who plays too, and what became of them. */
  const caught = (
    puts: (own: Looks) => readonly Patrol[],
    is: Partial<Player> = {},
    { alone = false, heat = 1, body = {} as Partial<Hero> } = {},
  ) => {
    const own = start();
    const who = own.player(0, 0, is, body);
    if (!alone) own.player(300);
    own.police.accuse(who, heat);
    const units = puts(own);
    own.officer(1, 0, WEST, who.shop === 0 ? null : own.shop(who.shop));
    own.police.fileOf(who).grip = 1 - TICK / HOLD.stands - 1e-9;
    own.look();
    expect(who.jailed).not.toHaveBeenCalled();
    own.look();
    const at = units.findIndex((u) => u.prisoners.includes(who));
    const cell = vi.mocked(who.jailed as () => void).mock.calls.length;
    expect(vi.mocked(who.cuffed ?? vi.fn()).mock.calls.length).toBe(at < 0 ? 0 : 1);
    expect(own.police.fileOf(who)).toMatchObject({ heat: 0, grip: 0, looks: false });
    return at < 0 ? `cell ${cell}` : `car ${at}`;
  };

  test("with friends they go in the back of the closest car of theirs, no more than sixty metres away", () => {
    expect(caught((own) => [own.patrol(-40), own.patrol(20), own.patrol(-30)])).toBe("car 1");
    expect(caught((own) => [own.patrol(-59)])).toBe("car 0");
    expect(caught((own) => [own.patrol(-61)])).toBe("cell 1");
    expect(caught(() => [])).toBe("cell 1");
  });
  test("in one that is not wrecked too much, and with a seat free", () => {
    const hurt = (damage: number) => (own: Looks) => {
      const [near, far] = [own.patrol(-20), own.patrol(-40)];
      Object.assign(near.car as object, { damage });
      return [near, far];
    };
    expect([caught(hurt(WORN - 1)), caught(hurt(WORN))]).toEqual(["car 0", "car 1"]);
    const full = (many: number) => (own: Looks) => {
      const [near, far] = [own.patrol(-20), own.patrol(-40)];
      for (let k = 0; k < many; k++) near.prisoners.push(own.player(200 + k));
      return [near, far];
    };
    expect([caught(full(1)), caught(full(2))]).toEqual(["car 0", "car 1"]);
    // Nor in one that is still part of the traffic, or lost its car.
    const without = (own: Looks) => {
      const [near, far] = [own.patrol(-20), own.patrol(-40)];
      Object.assign(near, { body: near.car, car: null });
      return [near, far];
    };
    expect(caught(without)).toBe("car 1");
  });
  test("how far that car is counts from the car they sit in", () => {
    const own = start();
    const [who] = [own.player(), own.player(300)];
    const car = own.car("merrow", 50);
    who.hero.car = car;
    own.police.accuse(who, 1);
    const [far, near] = [own.patrol(-5), own.patrol(100)];
    own.officer(50, car.wide / 2 + 1, { dx: 0, dy: -1 });
    own.police.fileOf(who).grip = 1;
    own.look();
    expect([far, near].map((u) => u.prisoners.length)).toEqual([0, 1]);
  });
  test("alone, in a station, or when nobody can show that ride, they are in a cell at once", () => {
    const near = (own: Looks) => [own.patrol(-20)];
    expect(caught(near, {}, { alone: true })).toBe("cell 1");
    expect(caught(near, { cuffed: undefined })).toBe("cell 1");
    const below = (own: Looks) => {
      own.police["stops"].set(HALL, own.shop(HALL) as never);
      Object.assign(own.police["stops"].get(HALL) as object, {
        plan: { ready: true, exits: [1] },
      });
      return near(own);
    };
    expect(caught(below, { shop: HALL, away: true })).toBe("cell 1");
    expect(caught(near, { shop: SHOP, away: true })).toBe("car 0");
  });
});

describe("in the back of their car", () => {
  test("they go to the closest station of the whole city, and to no other place", () => {
    const own = start();
    const all = city.islands.flatMap(({ places }) => places);
    const stations = all.filter((p) => p.kind === "police");
    expect(stations.length).toBeGreaterThan(0);
    expect(all.length).toBeGreaterThan(stations.length);
    for (const at of [HERE, ...all]) {
      const far = (p: { x: number; y: number }) => Math.hypot(p.x - at.x, p.y - at.y);
      const near = own.police.stationNear(at);
      expect(near && far(near)).toBe(Math.min(...stations.map(far)));
    }
    const without = start();
    const none = city.islands.map((island) => ({ ...island, places: [] }));
    Object.assign(without.police, { town: { flow: { city: { ...city, islands: none } } } });
    expect(without.police.stationNear(HERE)).toBeNull();
  });
  test("they are at the station: nobody wants them any more, and they are in no car", () => {
    const own = start();
    const who = own.player();
    const unit = own.patrol(-20);
    unit.prisoners.push(who);
    own.police.fileOf(who).heat = 2;
    // All of that is so already when they hear that they are there.
    const then: unknown[] = [];
    who.jailed = vi.fn(() => void then.push(own.police.fileOf(who).heat, unit.prisoners.length));
    own.police.jails(who);
    expect(who.jailed).toHaveBeenCalledTimes(1);
    expect(then).toEqual([0, 0]);
    // Who cannot go to a cell is forgiven all the same.
    const other = own.player(5, 0, { jailed: undefined });
    own.police.accuse(other, 1);
    own.police.jails(other);
    expect(own.police.fileOf(other).heat).toBe(0);
  });
  test("somebody stopped it: they are free, wanted for it, and nobody sees them at first", () => {
    const own = start();
    const who = own.player();
    who.law.cuffs = true;
    own.police.frees(who);
    expect(who.freed).toHaveBeenCalledTimes(1);
    expect(own.police.fileOf(who)).toMatchObject({ heat: 1, seen: false });
  });
});

describe("driving off with a car of the police", () => {
  /** Somebody gets into that car. What it says, how much they are wanted, and who goes after them. */
  const takes = (
    what: (own: Looks) => NonNullable<Patrol["car"]>,
    is: Partial<Parameters<Looks["car"]>[4]> = {},
  ) => {
    const own = start();
    const who = own.player(2);
    const car = Object.assign(what(own), is);
    const said = own.police.stolen(car, who);
    const file = own.police.fileOf(who);
    return { ...own, who, car, said, file, heat: file.heat };
  };
  const empty = (own: Looks) => own.car("patrol", 0);

  test("with a unit in it: everybody gets out and goes after them, and the car is theirs no more", () => {
    const { said, heat, police, car, file } = takes((own) => {
      own.patrol(-90);
      return own.patrol(0).car as NonNullable<Patrol["car"]>;
    });
    expect([said, heat]).toEqual([true, 2]);
    const unit = police.units[1] as Patrol;
    expect([unit.car, unit.file === file, unit.onStreet.length]).toEqual([null, true, 2]);
    for (const w of unit.onStreet) expect(Math.hypot(w.x - car.x, w.y - car.y)).toBeLessThan(4);
    expect([car.aboard, car.driven]).toEqual([[], false]);
    expect(police.units[0]?.file).toBeNull();
    expect(police.units).toHaveLength(2);
  });
  test("with a crew that had nothing to do with anybody yet: they become a unit, and do the same", () => {
    const { said, heat, police, car, file, flow } = takes((own) => {
      const one = own.patrol(0);
      own.police.units.length = 0;
      return Object.assign(one.car as NonNullable<Patrol["car"]>, { by: null, driven: true });
    });
    expect([said, heat]).toEqual([true, 2]);
    const [unit, ...more] = police.units;
    expect([unit?.car, unit?.file === file, unit?.onStreet.length, more]).toEqual([
      ...[null, true, 2, []],
    ]);
    expect([car.aboard, car.driven]).toEqual([[], false]);
    expect(flow.people.walkers.filter((w) => w.duty)).toHaveLength(2);
  });
  test("such a unit comes last in the row: that is the order of their turns", () => {
    const { car, police } = takes((own) => {
      const one = own.patrol(0);
      own.police.units.length = 0;
      own.patrol(-90);
      return one.car as NonNullable<Patrol["car"]>;
    });
    expect(police.units).toHaveLength(2);
    const near = (u: Patrol) => u.onStreet.some((w) => Math.hypot(w.x - car.x, w.y - car.y) < 4);
    expect(police.units.map(near)).toEqual([false, true]);
  });
  test("parked and empty: nobody comes out of it, and it counts all the same", () => {
    const { said, heat, police, car } = takes(empty, { driven: true });
    expect([said, heat, police.units, car.driven]).toEqual([true, 2, [], false]);
  });
  test("with only one of them left in it, that one goes after them too", () => {
    const { police } = takes((own) => {
      const { car } = own.patrol(0);
      own.police.units.length = 0;
      car?.aboard.pop();
      return car as NonNullable<Patrol["car"]>;
    });
    expect(police.units.map((u) => u.onStreet.length)).toEqual([1]);
  });
  test("not when another player took it before. One that the police drove last does count", () => {
    const own = start();
    const other = own.player(9);
    const again = takes(empty, { by: other });
    expect([again.said, again.heat]).toEqual([false, 0]);
    const theirs = takes(empty, { by: { ...other, police: true } });
    expect([theirs.said, theirs.heat]).toEqual([true, 2]);
    // With a crew in it again it is theirs, whoever had it.
    const manned = takes((o) => {
      const car = o.patrol(0).car as NonNullable<Patrol["car"]>;
      return Object.assign(car, { by: other });
    });
    expect([manned.said, manned.heat]).toEqual([true, 2]);
  });
  test("nor another car, one out of the garage of a safehouse, or in a world without police", () => {
    expect(takes((own) => own.car("merrow", 0)).said).toBe(false);
    expect(takes(empty, { from: badgeOf(0) }).said).toBe(false);
    expect(takes(empty, { from: "somewhere" }).said).toBe(true);
    const own = start();
    own.police.strength = "off";
    const who = own.player();
    expect(own.police.stolen(own.car("patrol", 0), who)).toBe(false);
    expect(own.police.fileOf(who).heat).toBe(0);
  });
});
