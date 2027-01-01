/** Straight onto a container ship, to try it: which ones there are, and how they wait for the real one. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Friend } from "../../people/health";
import type { Loose } from "../../play/loose";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { LADDER, SHIP, type Vessel } from "../../play/vessel";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

const start = () => {
  const own = policeTown(city, HERE);
  own.police.strength = "off";
  own.run(STEP);
  const { me, hero } = own;
  Object.assign(hero, { x: 100, y: 200, h: 3, z: 2, v: 1 });
  /** Where they are now. */
  const at = () => [hero.x, hero.y, hero.h, hero.z];
  return { ...own, me, hero, at };
};
let own: ReturnType<typeof start>;
beforeEach(() => {
  own = start();
});

describe("container ships", () => {
  const ship = (id: number, x: number, more = {}, name: string = SHIP.name) =>
    ({ car: { id, x, y: 200, damage: 0, vehicle: vehicleOf(name), ...more } }) as unknown as Vessel;
  const friend = (id: string, x: number, h: number): Friend => ({
    ...{ id, name: id, x, y: 200, h, shop: 0, state: "walk" },
  });

  test("those on their round, the real ones, and those that a friend is on", () => {
    const { me, town, flow } = own;
    const rounds = vi
      .spyOn(flow.rounds, "ships")
      .mockReturnValue([{ id: "x", x: 700, y: 200 } as never]);
    const real = [ship(4, 300), ship(5, 320, { damage: 100 }), ship(6, 340, {}, "bobber")];
    vi.spyOn(town.systems.ships, "all", "get").mockReturnValue(real);
    const wet = vi.spyOn(town.ground, "wet").mockReturnValue(true);
    const known = () => me.cargoShips.map(({ id }) => id);
    expect(me.cargoShips).toEqual([
      { id: "c4", x: 300, y: 200, far: 200 },
      { id: "rx", x: 700, y: 200, far: 600 },
    ]);
    expect(rounds).toHaveBeenLastCalledWith(flow.time);
    me.friends = [friend("bo", 150, SHIP.deck + 1.45)];
    expect(me.cargoShips[0]).toEqual({ id: "fbo", x: 150, y: 200, far: 50 });
    me.friends = [friend("bo", 150, SHIP.deck + 1.55)];
    expect(known()).toEqual(["c4", "rx"]);
    me.friends = [friend("bo", 150, SHIP.deck - 1.55)];
    expect(known()).toEqual(["c4", "rx"]);
    // The one that they are on is there already.
    me.friends = [friend("bo", 300 - SHIP.long + 1, SHIP.deck)];
    expect(known()).toEqual(["c4", "rx"]);
    me.friends = [friend("bo", 300 - SHIP.long - 1, SHIP.deck), friend("al", 190, SHIP.deck)];
    expect(known()).toEqual(["fbo", "c4", "rx"]);
    // On a roof that is as high.
    wet.mockReturnValue(false);
    expect(known()).toEqual(["c4", "rx"]);
    expect(wet).toHaveBeenLastCalledWith(190, 200);
  });

  /** They ask for a ship that a friend is on, far away at sea. Nothing of it is there yet. */
  const goes = () => {
    const { me, hero, town, flow, run } = own;
    vi.spyOn(town.systems.ships.crews, "tick").mockImplementation(() => {});
    const [round, other] = flow.rounds.ships(flow.time);
    if (!round || !other) throw new Error("No two ships in this city");
    const { x, y } = round;
    vi.spyOn(flow.rounds, "ships").mockReturnValue([]);
    me.friends = [{ ...friend("bo", x, SHIP.deck), y }];
    expect(me.visitShip("fal")).toBe(false);
    expect([hero.x, hero.y]).toEqual([100, 200]);
    expect(me.visitShip("fbo")).toBe(true);
    expect([hero.x, hero.y, hero.h, hero.z]).toEqual([x, y, 0, 0]);
    me.friends = [];
    /** The town makes a real one of it, so many metres off. */
    const comes = (off = 0, name: string = SHIP.name, at = { x, y }) => {
      const car = town.free(vehicleOf(name), [9, 9, 9], 0.4, at.x + off, at.y, 0);
      car.driven = false;
      return car;
    };
    const isUp = () => hero.h > SHIP.deck - 0.5;
    return { me, hero, town, run, comes, isUp, other };
  };

  test("they swim there until it is, and then they stand at the top of its ladder", () => {
    const { hero, town, run, comes, isUp } = goes();
    run(2);
    expect(isUp()).toBe(false);
    comes();
    Object.assign(hero, { down: 0.4, vz: 1 });
    run(STEP);
    const [vessel] = town.systems.ships.all;
    const [x, y] = vessel?.toMap(LADDER.a, SHIP.wide / 2 - 1.6) ?? [];
    expect(hero.x).toBeCloseTo(x ?? 0, 1);
    expect(hero.y).toBeCloseTo(y ?? 0, 1);
    expect(hero).toMatchObject({ h: SHIP.deck, v: 0, z: 0, vz: 0, swims: false, down: 0 });
    // They stay up there, and only once.
    run(1);
    expect(isUp()).toBe(true);
    Object.assign(hero, { x: HERE.x, y: HERE.y, h: 0 });
    run(0.2);
    expect(isUp()).toBe(false);
  });
  test("up there they do not swim, and whoever sits in something is not touched at all", () => {
    for (const sits of [false, true]) {
      own = start();
      const { me, hero, town } = own;
      vi.spyOn(town.systems.ships, "all", "get").mockReturnValue([
        Object.assign(ship(4, 300), { toMap: () => [310, 205] }),
      ]);
      expect(me.visitShip("c4")).toBe(true);
      Object.assign(hero, { swims: true, car: sits ? ({} as Loose) : null });
      me.deck.getsAboard();
      const up = { x: 310, y: 205, h: SHIP.deck, swims: false };
      expect(hero).toMatchObject(sits ? { x: 300, y: 200, h: 0, swims: true } : up);
    }
  });
  test("from the one to the other: the first does not take them along any more", () => {
    const { me, hero, town, run, comes, isUp, other } = goes();
    const first = comes();
    run(0.5);
    expect(isUp()).toBe(true);
    const second = comes(0, SHIP.name, other);
    // It sails away while they leave it.
    first.vx = 30;
    run(STEP);
    expect(me.visitShip(`c${second.id}`)).toBe(true);
    first.vx = 30;
    run(STEP);
    expect(isUp()).toBe(true);
    const vessel = town.systems.ships.all.find((v) => v.car === second);
    const [lx = 0, ly = 0] = vessel?.toMap(LADDER.a, SHIP.wide / 2 - 1.6) ?? [];
    expect(Math.hypot(hero.x - lx, hero.y - ly)).toBeLessThan(0.05);
  });
  test("not when it takes too long", () => {
    const early = goes();
    early.run(5.8);
    early.comes();
    early.run(STEP * 2);
    expect(early.isUp()).toBe(true);
    own = start();
    const late = goes();
    late.run(6.3);
    late.comes();
    late.run(STEP * 2);
    expect(late.isUp()).toBe(false);
  });
  test("nor on one that is another ship, or when they sit in something by then", () => {
    const far = goes();
    far.comes(SHIP.long + 3);
    far.run(STEP * 2);
    expect(far.isUp()).toBe(false);
    own = start();
    const small = goes();
    // Somebody can stand on this one too, and it is no container ship.
    const yacht = small.comes(0, "dead-weight");
    const decks = vi.spyOn(small.town.systems.ships, "all", "get");
    small.run(0.3);
    expect(decks.mock.results.some(({ value }) => value[0]?.car === yacht)).toBe(true);
    // The top of its ladder would be fifty metres from here.
    expect(Math.hypot(small.hero.x - yacht.x, small.hero.y - yacht.y)).toBeLessThan(35);
    // Right when it comes, and before that.
    own = start();
    const busy = goes();
    busy.hero.car = busy.comes(40, "bobber");
    busy.comes();
    busy.run(STEP);
    expect(busy.hero.h).toBeLessThan(1);
    own = start();
    const { hero, town, run, comes } = goes();
    const boat = town.free(vehicleOf("bobber"), [9, 9, 9], 0.4, hero.x + 40, hero.y, 0);
    boat.driven = false;
    hero.car = boat;
    run(STEP * 2);
    hero.car = null;
    Object.assign(hero, { x: boat.x, y: boat.y, swims: true });
    comes();
    run(STEP * 2);
    expect(hero.h).toBeLessThan(1);
  });
});
