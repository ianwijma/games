/**
 * What hurts a player, how they go down and give up, and where they wake up. Each thing stands right where it just counts, and where it
 * just does not. Helping a friend and the bed: `player-helping.test.ts` and `player-bed.test.ts`. How it plays from begin to end:
 * `visit.test.ts`, `prison.test.ts`, `together.test.ts` and `room/lives.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { makeCity } from "../../map/generate";
import { withQuays } from "../../map/quays";
import { defaults } from "../../map/settings";
import { BURNS, type Friend, FULL, HELP_WINDOW, HELPED, HOSPITAL } from "../../people/health";
import { feltOf } from "../../play/drink";
import { POOL_HURTS } from "../../play/flying";
import { APART } from "../../play/height";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { when } from "../../play/testwhen";
import { World } from "../../play/world";
import type { Unit } from "../../shops/unit";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const city = withQuays(makeCity({ ...defaults(), ...PLAIN, "prison-island": true }));
const HERE = testSpot(city);

const start = () => {
  const own = policeTown(city, HERE);
  own.police.strength = "off";
  own.run(STEP);
  const { me, hero } = own;
  const bo: Friend = {
    ...{ id: "bo", name: "Bo", x: hero.x + 9, y: hero.y, h: hero.h, shop: 0, state: "walk" },
  };
  /** Somebody else is in the city, so they wait for help. */
  const waits = () => {
    me.friends = [bo];
  };
  const ends = vi.spyOn(me.town, "ends").mockImplementation(() => {});
  const bag = vi.spyOn(me.town.systems.finds, "leaveBag").mockImplementation(() => {});
  const step = () => own.run(STEP / 2);
  return { ...own, waits, ends, bag, step };
};
type Own = ReturnType<typeof start>;

describe("something hurts them", () => {
  test("less after a drink, and the last bit has a name", () => {
    const { me, waits, ends } = start();
    waits();
    me.hurt(10, "fall");
    expect([me.vitals.health, me.how]).toEqual([90, "other"]);
    vi.spyOn(me, "drinks", "get").mockReturnValue(2);
    me.hurt(10);
    expect(me.vitals.health).toBeCloseTo(90 - 10 * feltOf(2), 9);
    expect(me.vitals.condition).toBe("up");
    me.hurt(500, "fall");
    expect([me.vitals.condition, me.how]).toEqual(["down", "fall"]);
    me.vitals.rise();
    me.hurt(500);
    expect([me.vitals.condition, me.how]).toEqual(["down", "other"]);
    // Alone they are gone at once, and the bill already says why.
    me.friends = [];
    me.vitals.rise();
    me.hurt(500, "wire");
    expect(ends.mock.calls).toEqual([["wire"]]);
  });

  test("going down goes by the name on the player, when it is already said why, and only for the last bit", () => {
    const { me } = start();
    const lies = vi.spyOn(me, "collapse").mockImplementation(() => {
      expect(me.how).toBe("blast");
    });
    me.hurt(99, "car");
    expect([lies.mock.calls.length, me.how]).toEqual([0, "other"]);
    me.hurt(1, "blast");
    expect(lies).toHaveBeenCalledTimes(1);
  });

  test("what throws them is why it hurts for a moment", () => {
    const { me, town } = start();
    me.throws("car");
    expect(me.thrown).toEqual({ how: "car", until: town.now + 3 });
  });
});

describe("at zero they lie down", () => {
  test("whatever they were busy with", () => {
    const { me, hero, waits } = start();
    waits();
    const stop = vi.spyOn(me.machines, "stop");
    Object.assign(me.climbs, { climbing: {}, above: 2 });
    Object.assign(me, { tending: { id: "bo", t: 1 }, inBed: {} });
    Object.assign(hero, { v: 5, down: 0 });
    me.collapse();
    expect(stop).toHaveBeenCalledTimes(1);
    expect([me.climbs.climbing, me.climbs.above, me.tending, me.inBed]).toEqual([
      ...[null, 0, null, null],
    ]);
    expect(hero).toMatchObject({ v: 0, down: 1 });
    expect(me.vitals).toMatchObject({ health: 0, condition: "down", left: HELP_WINDOW });
    // Who was thrown far already lies longer.
    hero.down = 3;
    me.collapse();
    expect(hero.down).toBe(3);
  });

  test("beside their car, or where it stands when there is no room", () => {
    const { me, hero, waits, seat } = start();
    waits();
    const car = seat();
    me.collapse();
    expect(hero.car).toBeNull();
    const far = Math.hypot(hero.x - car.x, hero.y - car.y);
    expect(far).toBeGreaterThan(1);
    expect(far).toBeLessThan(3);
    // Nobody gets out here, and a friend had the wheel.
    vi.spyOn(me, "getOut").mockReturnValue(false);
    Object.assign(hero, { rides: car, x: 1, y: 2, h: 9 });
    car.h = 4;
    me.collapse();
    expect(hero).toMatchObject({ car: null, rides: null, x: car.x, y: car.y, h: 4 });
  });

  test("and wait for help, where somebody can come", () => {
    const { me, hero, waits } = start();
    const falls = () => {
      me.vitals.rise();
      me.collapse();
      return me.vitals.condition;
    };
    expect(falls()).toBe("gone");
    waits();
    expect(falls()).toBe("down");
    const aboard = vi.spyOn(me, "aboard", "get").mockReturnValue(true);
    expect(falls()).toBe("gone");
    aboard.mockRestore();
    const rails = (onRails: boolean) => when(me, { travels: { onRails } }, falls);
    expect([rails(true), rails(false)]).toEqual(["gone", "down"]);
    // In the water, but not when they are in a shop or a station over it.
    const ground = vi.spyOn(me, "ground");
    ground.mockReturnValue({ grip: 1, drag: 1, water: true } as never);
    expect(falls()).toBe("gone");
    const away = vi.spyOn(me, "away", "get").mockReturnValue(true);
    expect(falls()).toBe("down");
    away.mockRestore();
    // Under a bridge it is the water below it.
    const asks = (h: number) => {
      hero.h = h;
      ground.mockClear();
      falls();
      return ground.mock.calls[0];
    };
    expect(asks(-APART)).toEqual([hero.x, hero.y, false, -APART]);
    expect(asks(-APART - 0.01)).toEqual([hero.x, hero.y, true, -APART - 0.01]);
  });

  test("it is about the water where they lie, and not where their boat was", () => {
    const { me, hero, waits, seat } = start();
    waits();
    seat("bobber");
    const [x, y] = [hero.x + 7, hero.y + 8];
    vi.spyOn(me, "getOut").mockImplementation(() => {
      Object.assign(hero, { car: null, x, y, h: 0 });
      return true;
    });
    const ground = vi.spyOn(me, "ground");
    me.collapse();
    expect(ground.mock.calls).toEqual([[x, y, false, 0]]);
  });
});

describe("giving up", () => {
  const down = () => {
    const own = start();
    own.waits();
    own.me.collapse();
    return own;
  };

  test("only who is down, and all their cash stays there", () => {
    const { me, hero, ends, bag } = down();
    me.score = 300;
    me.bill = {} as never;
    me.how = "wire";
    me.vitals.rise();
    expect([me.giveUp(), me.score, ends.mock.calls.length]).toEqual([false, 300, 0]);
    me.vitals.drop();
    expect(me.giveUp()).toBe(true);
    expect(me.vitals).toMatchObject({ condition: "gone", left: HOSPITAL });
    expect(bag.mock.calls).toEqual([[me, 300, hero.x, hero.y, true]]);
    expect([me.lost, me.score, me.bill]).toEqual([300, 0, null]);
    expect(ends.mock.calls).toEqual([["wire"]]);
    // They are gone already.
    expect(me.giveUp()).toBe(false);
    // On the device of who runs the town the new bill is there at once, and it stays.
    const bill = {} as never;
    ends.mockImplementation(() => {
      me.bill = bill;
    });
    me.vitals.drop();
    me.giveUp();
    expect(me.bill).toBe(bill);
  });

  test("without cash there is no bag, and one dollar is cash", () => {
    const { me, bag } = down();
    const falls = (score: number) => {
      bag.mockClear();
      me.vitals.drop();
      me.score = score;
      me.giveUp();
      // Only what they had on them this time, and nothing of the life before.
      return [bag.mock.calls.length, me.lost];
    };
    expect([300, 0, 1].map(falls)).toEqual([
      [1, 300],
      [0, 0],
      [1, 1],
    ]);
  });

  test("who is gone already is not caught as well", () => {
    const { me, ends } = down();
    me.how = "wire";
    me.score = 300;
    me.giveUp();
    me.jailed();
    expect(ends.mock.calls).toEqual([["wire"]]);
    expect([me.lost, me.arrested]).toEqual([300, false]);
  });

  test("in the back of a patrol car it goes faster, once", () => {
    const { me, town, waits } = start();
    waits();
    // The town looks at them when it hears of it.
    const yields = vi.spyOn(town.systems.desk, "yields").mockImplementation(() => {
      expect(me.givesIn).toBe(true);
    });
    me.law.cuffs = true;
    expect([me.giveUp(), me.givesIn, me.vitals.condition]).toEqual([true, true, "up"]);
    expect(yields).toHaveBeenCalledTimes(1);
    expect(me.giveUp()).toBe(false);
    me.vitals.drop();
    expect([me.giveUp(), me.vitals.condition]).toEqual([true, "gone"]);
    expect(yields).toHaveBeenCalledTimes(1);
  });

  test("with a lot of heat they get the prison, when there is one that did not burn down", () => {
    const { me, town } = down();
    const heat = vi.spyOn(me, "heat", "get");
    const gets = (much: number) => {
      heat.mockReturnValue(much);
      me.vitals.drop();
      me.giveUp();
      return me.sentenced;
    };
    expect([gets(4), gets(5), gets(6)]).toEqual([false, true, true]);
    const cells = me.cells;
    expect(cells?.mall?.civic?.site.id).toBe("prison");
    const burnt = vi.spyOn(town.stands, "isScorched").mockImplementation((h) => h !== cells?.house);
    expect([me.cells, gets(5)]).toEqual([cells, true]);
    burnt.mockImplementation((h) => h === cells?.house);
    expect([me.cells, gets(5)]).toEqual([undefined, false]);
  });
});

describe("somebody helps them up, or they come back", () => {
  test("on their feet, and the fire on them is out", () => {
    const { me, hero, town } = start();
    const { fires } = me.mess;
    const lies = { down: 2, vx: 3, vy: 4 };
    const somebody = { x: 1, y: 2 };
    Object.assign(hero, lies);
    for (const who of [hero, somebody]) fires.set(who, town.now + 100);
    me.getUp();
    expect(hero).toMatchObject(lies);
    expect(fires.has(hero)).toBe(true);
    me.vitals.drop();
    me.getUp();
    expect(me.vitals).toMatchObject({ condition: "up", health: HELPED });
    expect(hero).toMatchObject({ down: 0, vx: 0, vy: 0 });
    expect([hero, somebody].map((who) => fires.has(who))).toEqual([false, true]);
    // The news can come too late: then they are on their way to the hospital.
    me.vitals.leave();
    hero.down = 2;
    me.getUp();
    expect([me.vitals.condition, hero.down]).toEqual(["gone", 2]);
  });

  test("they are how they were, and who was down still is", () => {
    const { me, hero } = start();
    const wears = vi.spyOn(me.fight, "wear").mockImplementation(() => {});
    const gear = {} as never;
    hero.down = 0;
    me.comeBack(1, 30, gear);
    expect(me.vitals).toMatchObject({ health: 1, armour: 30, condition: "up" });
    expect(hero.down).toBe(0);
    me.comeBack(0, 20, gear);
    expect(me.vitals).toMatchObject({ health: 0, armour: 20, condition: "down" });
    expect(hero.down).toBe(1);
    expect(wears.mock.calls).toEqual([[gear], [gear]]);
  });
});

describe("in every step", () => {
  /** What hurts them in one step, and for how long they burn after that. */
  const feels = ({ me, step }: Own) => {
    const hurt = vi.spyOn(me, "hurt").mockImplementation(() => {});
    const ignite = vi.spyOn(me.mess, "ignite").mockImplementation(() => {});
    return () => {
      hurt.mockClear();
      ignite.mockClear();
      step();
      const by = hurt.mock.calls.filter(([, how]) => how === "fire").map(([much]) => much / STEP);
      const lit = ignite.mock.calls.filter(([who]) => who === me.hero).map(([, much]) => much);
      return [by.map((much) => Math.round(much * 1e6) / 1e6), lit];
    };
  };

  test("they burn, but not in the water", () => {
    const own = start();
    const { me, hero } = own;
    const now = feels(own);
    expect(now()).toEqual([[], []]);
    const burns = vi.spyOn(me.mess, "burns").mockReturnValue(true);
    expect(now()).toEqual([[BURNS], []]);
    expect(burns).toHaveBeenCalledWith(hero);
    hero.swims = true;
    expect(now()).toEqual([[], []]);
  });

  test("they walk through burning petrol, and that of a friend does nothing", () => {
    const own = start();
    const { me, hero, town, seat } = own;
    const now = feels(own);
    const holds = vi.spyOn(town.systems.shells, "holds").mockReturnValue(true);
    const pool = [[POOL_HURTS], [2.5]];
    const asked = () => holds.mock.calls.at(-1);
    town.friendlyFire = false;
    const { x, y, h } = hero;
    expect(now()).toEqual(pool);
    expect(asked()).toEqual([x, y, h, 0, me]);
    town.friendlyFire = true;
    expect(now()).toEqual(pool);
    expect(asked()?.[4]).toBeNull();
    const shop = vi.spyOn(me, "shop", "get").mockReturnValue(5);
    now();
    expect(asked()?.[3]).toBe(5);
    shop.mockRestore();
    // Oil that burns on the same spot hurts as well.
    const oil = vi.spyOn(town.systems.oil, "heat").mockReturnValue(7);
    expect(now()).toEqual([
      [POOL_HURTS, 7],
      [2.5, 2.5],
    ]);
    oil.mockReturnValue(0);
    // Not over it, not in a car, and not in a safehouse.
    const flying = (z: number) => {
      Object.assign(hero, { z, vz: 0 });
      return now();
    };
    expect([flying(0.49), flying(0.5)]).toEqual([pool, [[], []]]);
    Object.assign(hero, { z: 0, vz: 0, down: 0 });
    const safe = vi.spyOn(me, "safe", "get").mockReturnValue(true);
    expect(now()).toEqual([[], []]);
    safe.mockRestore();
    expect(now()).toEqual(pool);
    seat();
    expect(now()).toEqual([[], []]);
  });

  test("nobody on a train feels what burns on the rails", () => {
    const own = start();
    const { me, town } = own;
    const now = feels(own);
    vi.spyOn(town.systems.shells, "holds").mockReturnValue(true);
    vi.spyOn(me, "aboard", "get").mockReturnValue(true);
    expect(now()).toEqual([[], []]);
  });

  test("burning oil hurts everybody who is not high over it", () => {
    const own = start();
    const { me, hero, town, seat } = own;
    const now = feels(own);
    const heat = vi.spyOn(town.systems.oil, "heat").mockReturnValue(7);
    expect(now()).toEqual([[7], [2.5]]);
    expect(heat.mock.calls.at(-1)).toEqual([hero, false]);
    const flying = (z: number) => {
      Object.assign(hero, { z, vz: 0 });
      return now();
    };
    expect([flying(1), flying(1.01)]).toEqual([
      [[7], [2.5]],
      [[], []],
    ]);
    Object.assign(hero, { z: 0, vz: 0, down: 0 });
    // It does not set fire to who swims, nor to who sits in a boat.
    hero.swims = true;
    expect(now()).toEqual([[7], []]);
    hero.swims = false;
    const away = vi.spyOn(me, "away", "get").mockReturnValue(true);
    expect(now()).toEqual([[], []]);
    away.mockRestore();
    seat();
    expect(now()).toEqual([[7], []]);
    expect(heat.mock.calls.at(-1)).toEqual([hero, true]);
    heat.mockReturnValue(0.5);
    expect(now()).toEqual([[0.5], []]);
    heat.mockReturnValue(0);
    expect(now()).toEqual([[], []]);
  });

  test("who is down stays on the ground, and gives up when nobody is left to help", () => {
    const { me, hero, waits, step } = start();
    waits();
    me.vitals.drop();
    hero.down = 0;
    step();
    expect(hero.down).toBeGreaterThan(0.4);
    expect(hero.down).toBeLessThanOrEqual(0.5);
    hero.down = 2;
    step();
    expect(hero.down).toBeGreaterThan(1.9);
    // Their time is up.
    me.vitals.left = STEP / 2;
    step();
    expect(me.vitals.condition).toBe("gone");
    // Everybody left. Who just came in does not know yet who is here.
    const alone = (left: number, friends: readonly Friend[]) => {
      me.vitals.drop(left);
      me.friends = friends;
      step();
      return me.vitals.condition;
    };
    const { friends } = me;
    expect(alone(HELP_WINDOW - 2, [])).toBe("down");
    expect(alone(HELP_WINDOW - 2.01, friends)).toBe("down");
    expect(alone(HELP_WINDOW - 2.01, [])).toBe("gone");
  });

  test("who goes down by what burns them is down for all that comes after it in that same step", () => {
    /** One step with so little left, and something that burns. Then how they are, and how long still. */
    const burns = (lit: (own: Own) => void, friends: boolean) => {
      const own = start();
      const { me, hero, ends, step } = own;
      if (friends) own.waits();
      me.vitals.health = STEP / 100;
      hero.down = 0;
      lit(own);
      step();
      expect(hero.down, "and not half a second, as who lies there already").toBeGreaterThan(0.9);
      expect(me.how).toBe("fire");
      return [me.vitals.condition, me.vitals.left, ends.mock.calls.length];
    };
    const fires: ((own: Own) => void)[] = [
      ({ me }) => vi.spyOn(me.mess, "burns").mockReturnValue(true),
      ({ town }) => vi.spyOn(town.systems.shells, "holds").mockReturnValue(true),
      ({ town }) => vi.spyOn(town.systems.oil, "heat").mockReturnValue(7),
      // All three at once: only the first one is the last bit, so they go down once.
      (own) => fires.slice(0, 3).forEach((lit) => void lit(own)),
    ];
    for (const lit of fires) {
      expect(burns(lit, true)).toEqual(["down", HELP_WINDOW - STEP, 0]);
      expect(burns(lit, false)).toEqual(["gone", HOSPITAL - STEP, 1]);
    }
  });

  test("who lies there since a moment ago catches fire all the same, and who is up stays on their feet", () => {
    const { me, hero, town, waits, step } = start();
    waits();
    const lit = vi.spyOn(me.mess, "ignite").mockImplementation(() => {});
    hero.down = 0;
    step();
    expect([hero.down, lit.mock.calls.length]).toEqual([0, 0]);
    vi.spyOn(me.mess, "burns").mockReturnValue(true);
    vi.spyOn(town.systems.shells, "holds").mockReturnValue(true);
    vi.spyOn(town.systems.oil, "heat").mockReturnValue(7);
    step();
    expect([hero.down, me.vitals.condition, lit.mock.calls.length]).toEqual([0, "up", 2]);
    me.vitals.health = STEP / 100;
    lit.mockClear();
    step();
    expect([me.vitals.condition, lit.mock.calls.map(([who]) => who === hero)]).toEqual([
      "down",
      [true, true],
    ]);
  });

  test("first the fire on them, then petrol, then oil: each is asked after what the one before did", () => {
    const { me, town, step } = start();
    me.score = 0;
    const asked: [string, number][] = [];
    const left = () => Math.round((FULL - me.vitals.health) / STEP);
    vi.spyOn(me.mess, "burns").mockImplementation(() => asked.push(["on them", left()]) > 0);
    vi.spyOn(town.systems.shells, "holds").mockImplementation(
      () => asked.push(["petrol", left()]) > 0,
    );
    vi.spyOn(town.systems.oil, "heat").mockImplementation(() => {
      asked.push(["oil", left()]);
      return 7;
    });
    step();
    expect(asked.slice(0, 3)).toEqual([
      ["on them", 0],
      ["petrol", BURNS],
      ["oil", BURNS + POOL_HURTS],
    ]);
    expect(left()).toBe(BURNS + POOL_HURTS + 7);
  });

  test("what burns somebody else in the same town does nothing to them", () => {
    const { me, town, step } = start();
    const other = new World(
      me.flow,
      me.hero.x + 3,
      me.hero.y,
      () => null as never,
      undefined,
      null,
      town,
    );
    me.mess.ignite(other.hero, 5);
    const holds = vi
      .spyOn(town.systems.shells, "holds")
      .mockImplementation((x) => x === other.hero.x);
    step();
    expect([me.vitals.health, other.vitals.health]).toEqual([FULL, FULL]);
    other.waking.recover();
    expect(other.vitals.health).toBeCloseTo(FULL - (BURNS + POOL_HURTS) * STEP, 9);
    expect(me.vitals.health).toBe(FULL);
    holds.mockRestore();
  });

  test("alone in cuffs nobody gives in by themselves", () => {
    const { me, step } = start();
    expect([me.lost, me.woke]).toEqual([0, 0]);
    me.law.cuffs = true;
    step();
    expect(me.givesIn).toBe(false);
  });

  test("at the station nobody lies on the ground", () => {
    const { me, hero, step } = start();
    me.arrested = true;
    me.vitals.leave(true);
    hero.down = 0;
    step();
    expect(hero.down).toBe(0);
  });
});

describe("they wake up", () => {
  /**
   * Two islands with a hospital and a station each: those on the first are the closest. `ward`: which building they wake up in, and
   * otherwise where they stand.
   */
  const wakes = (own: Own, burnt: readonly string[] = [], lists = true, more: string[] = []) => {
    const { me, hero, flow, town, step } = own;
    const at = (kind: string, x: number, y = 0) => ({ kind, x: hero.x + x, y: hero.y + y });
    const spots = [at("hospital", 40), at("police", -60)];
    const others = [at("hospital", 50, -20), at("police", -50)];
    // The real ones come out of the city too.
    vi.spyOn(me, "prisons", "get").mockReturnValue(me.prisons);
    const islands = [others, spots].map((places, k) => ({ ...city.islands[k], places }));
    Object.assign(flow, { city: { ...city, islands } });
    const house = (name: string, island: number, x: number) =>
      ({ key: name, x, y: hero.y, house: { name, island } }) as unknown as Unit;
    const all = (what: string) => [
      ...[house(`${what} 0`, 0, 7), house(`${what} 1`, 1, 8)],
      // Further away on the same two islands.
      ...more.map((name, k) => house(`${what} ${name}`, k % 2, 9 + k)),
    ];
    vi.spyOn(me, "hospitals", "get").mockReturnValue(lists ? all("hospital") : []);
    vi.spyOn(me, "stations", "get").mockReturnValue(lists ? all("station") : []);
    vi.spyOn(town.stands, "isScorched").mockImplementation((h) =>
      burnt.includes((h as unknown as { name: string }).name),
    );
    vi.spyOn(town.ground, "pavement").mockImplementation((x, y) => ({ x, y, dx: 0, dy: 1 }));
    const into = vi.spyOn(me, "wakeIn").mockReturnValue(true);
    me.vitals.left = STEP / 2;
    step();
    Object.assign(flow, { city });
    return into.mock.calls[0]?.[0].key ?? Math.round(hero.x - HERE.x);
  };
  /** In an ambulance, or in the hands of the police. */
  const gone = (arrested = false) => {
    const own = start();
    own.hero.x = HERE.x;
    own.me.arrested = arrested;
    own.me.vitals.leave(arrested);
    return own;
  };

  test("in the hospital of the closest island that has one", () => {
    expect(wakes(gone())).toBe("hospital 1");
  });
  test("before its door, when that one is closed", () => {
    const own = gone();
    expect(wakes(own, ["hospital 1"])).toBe(40);
    // It counts there too.
    expect(own.me.woke).toBe(1);
    expect(wakes(gone(), [], false)).toBe(40);
  });
  test("in the second one on that island, when the first burnt down, and never on another", () => {
    const more = ["far 0", "far 1"];
    expect(wakes(gone(), [], true, more)).toBe("hospital 1");
    expect(wakes(gone(), ["hospital 1"], true, more)).toBe("hospital far 1");
    expect(wakes(gone(), ["hospital 0"], true, more)).toBe("hospital 1");
    expect(wakes(gone(), ["hospital 1", "hospital far 1"], true, more)).toBe(40);
    // The police take the second one of the island too, before they drive to another.
    expect(wakes(gone(true), ["station 0"], true, more)).toBe("station far 0");
  });
  test("in a cell of the closest station, or of any other that is open", () => {
    expect(wakes(gone(true))).toBe("station 0");
    expect(wakes(gone(true), ["station 0"])).toBe("station 1");
    expect(wakes(gone(true), ["station 0", "station 1"])).toBe(-50);
  });
  test("in the prison, when they had a lot of heat", () => {
    const own = gone();
    own.me.sentenced = true;
    expect(wakes(own)).toBe(own.me.cells?.key);
    expect(own.me.sentenced).toBe(false);
  });

  test("and all that was is over", () => {
    const own = gone(true);
    const { me, police } = own;
    me.helmet = true;
    const forgives = vi.spyOn(police, "forgives");
    const [woke] = [me.woke];
    wakes(own);
    expect([me.arrested, me.helmet, me.woke]).toEqual([false, false, woke + 1]);
    expect(forgives.mock.calls).toEqual([[me]]);
  });

  test("they stand there as good as new", () => {
    const { me, hero, town } = start();
    const lies = { down: 2, h: 3, z: 1, vz: 2, vx: 3, vy: 4, swims: true, flails: true };
    Object.assign(hero, { ...lies, rides: {} });
    const somebody = { x: 1, y: 2 };
    for (const who of [hero, somebody]) me.mess.fires.set(who, town.now + 100);
    const gotUp = vi.spyOn(me.mess, "gotUp");
    vi.spyOn(town.ground, "pavement").mockImplementation((x, y) => ({ x, y, dx: 0, dy: 1 }));
    me.style.sober = 50;
    me.vitals.hurt(60);
    me.vitals.armour = 35;
    me.arrive(HERE.x + 5, HERE.y + 6);
    expect(hero).toMatchObject({
      ...{ x: HERE.x + 5, y: HERE.y + 6, dx: 0, dy: 1, rides: null, down: 0, h: 0, z: 0 },
      ...{ vz: 0, vx: 0, vy: 0, swims: false, flails: false },
    });
    expect([hero, somebody].map((who) => me.mess.fires.has(who))).toEqual([false, true]);
    expect(gotUp.mock.calls).toEqual([[hero]]);
    // They come into the city with all they had.
    expect(me.vitals).toMatchObject({ health: FULL, armour: 35, condition: "up" });
    expect(me.style.sober).toBe(0);
  });

  test("another day begins in a city that is whole again", () => {
    const { me, hero, town } = start();
    vi.spyOn(town.ground, "pavement").mockImplementation((x, y) => ({ x, y, dx: 0, dy: 1 }));
    // What hangs there is let go of, and not only forgotten.
    const held = {} as never;
    const stop = vi.spyOn(me.machines, "stop").mockImplementation(() => {
      expect(me.machines.holds).toBe(held);
    });
    me.machines.holds = held;
    Object.assign(me.climbs, { climbing: {}, above: 2 });
    Object.assign(me, { tending: { id: "bo", t: 1 }, last: {}, shut: {}, score: 90 });
    me.style.sober = 50;
    me.shops.set("a", {} as never);
    me.vitals.armour = 20;
    // All that is over before they stand there: the shops are new, and they are sober.
    const before: number[][] = [];
    const arrive = vi.spyOn(me, "arrive").mockImplementation(() => {
      before.push([me.style.sober, me.shops.size]);
    });
    me.dawn(1, 2);
    expect([stop.mock.calls.length, me.machines.holds]).toEqual([1, null]);
    expect([me.climbs.climbing, me.climbs.above, me.tending, me.last]).toEqual([
      ...[null, 0, null, null],
    ]);
    expect([me.shut, me.shops.size, me.score]).toEqual([null, 0, 0]);
    expect([arrive.mock.calls, before]).toEqual([[[1, 2]], [[0, 0]]]);
    arrive.mockRestore();
    stop.mockRestore();
    me.dawn(HERE.x + 1, HERE.y);
    expect([hero.x, me.vitals.armour]).toEqual([HERE.x + 1, 20]);
  });
});
