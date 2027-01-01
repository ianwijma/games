/**
 * What somebody has and what of it is in their hands: bullets for every gun, those that share a pocket, a box of them, and which weapon comes out
 * by itself and goes away again. On paper: `testfight.ts`. Each weapon one by one: `weapons.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { type ArmId, armOf, mostFor, NONE, numberOfArm } from "../../people/arms";
import { needsBullets } from "../fight";
import { ALL, only, paperFighter } from "../testfight";

const N = numberOfArm;
/** What they have of these. */
const has = ({ gear }: { gear: readonly number[] }, ...ids: ArmId[]) =>
  ids.map((id) => gear[N(id)]);

describe("bullets", () => {
  test("what somebody came in with: nothing they did not have, and never the cannon of a tank", () => {
    const { fight } = paperFighter();
    fight.wear(only({ smg: 30, cannon: 5 }));
    expect(has(fight, "fists", "bat", "smg", "cannon", "rifle")).toEqual([0, 0, 30, NONE, NONE]);
    expect([fight.has(N("smg")), fight.has(N("rifle")), fight.has(99)]).toEqual([
      true,
      false,
      false,
    ]);
    // A list out of an older version is shorter.
    fight.wear([0, 0]);
    expect(has(fight, "fists", "bat", "smg", "teddy")).toEqual([0, 0, NONE, NONE]);
  });

  test("what they held is gone when it is not theirs any more", () => {
    const { fight, holds } = paperFighter();
    holds("smg");
    fight.wear(only({ smg: 0 }));
    expect(fight.arm.id).toBe("smg");
    fight.wear(only({ rifle: 9 }));
    expect(fight.arm.id).toBe("fists");
  });

  test("two guns that use the same bullets have one pocket: the most of both, and only for those that are theirs", () => {
    const { fight } = paperFighter();
    fight.wear(only({ pistol: 10, revolver: 25, smg: 3 }));
    expect(has(fight, "pistol", "revolver", "smg")).toEqual([25, 25, 3]);
    fight.wear(only({ pistol: 10 }));
    expect(has(fight, "pistol", "revolver")).toEqual([10, NONE]);
  });

  test("how many are left in what they hold: of fists nothing, and not of the cannon", () => {
    const { fight, holds, sits } = paperFighter();
    expect([fight.left, fight.loads]).toEqual([null, null]);
    holds("smg", 7);
    expect([fight.left, fight.loads]).toEqual([7, null]);
    sits("tank", "car", { vehicle: { name: "army-tank" }, arm: 0 });
    fight.step({} as never);
    expect([fight.arm.id, fight.left]).toEqual(["cannon", null]);
    const loads = (rests: number) => {
      Object.assign(fight, { rests });
      return fight.loads;
    };
    expect([loads(0), loads(1.2), loads(2.4), loads(9)]).toEqual([1, 0.5, 0, 0]);
  });

  test("a gun they find comes with a box. When it is new and they had nothing that shoots, it goes in their hands", () => {
    const { fight } = paperFighter();
    expect([fight.give("smg"), fight.arm.id, fight.left]).toEqual([true, "smg", 90]);
    expect([fight.give("rifle"), fight.arm.id]).toEqual([true, "smg"]);
    fight.take(0);
    // Not new, so it stays in their pocket.
    expect([fight.give("smg"), fight.arm.id]).toEqual([true, "fists"]);
    expect(has(fight, "smg", "rifle")).toEqual([180, 60]);
  });

  test("no more than they can carry, and nothing when there is no room for one more", () => {
    const { fight, town } = paperFighter();
    fight.wear(only({ smg: 449, pistol: 240 }));
    expect([fight.give("smg"), ...has(fight, "smg")]).toEqual([true, 450]);
    expect([fight.give("smg"), ...has(fight, "smg")]).toEqual([false, 450]);
    // A gun that is new to them they get anyway, also with a full pocket.
    expect([fight.give("revolver"), ...has(fight, "pistol", "revolver")]).toEqual([true, 240, 240]);
    Object.assign(town, { carry: "high" });
    expect([fight.give("smg"), ...has(fight, "smg")]).toEqual([true, 540]);
    // What does not shoot is not given like that, also when they have none.
    expect(fight.give("bat")).toBe(false);
    fight.wear([0]);
    expect([fight.give("bat"), fight.has(1)]).toEqual([false, false]);
  });

  test("the bullets of the one they have are also for the one they get: on top of those", () => {
    const { fight } = paperFighter();
    fight.wear(only({ pistol: 30 }));
    expect([fight.give("revolver"), ...has(fight, "pistol", "revolver")]).toEqual([true, 78, 78]);
  });

  test("a box: for every gun of theirs, and once for two that share. Not for what has its own", () => {
    const { fight } = paperFighter();
    fight.wear(only({ pistol: 10, revolver: 10, smg: 5, rifle: 360, minigun: 7, rocket: 1 }));
    expect(fight.refill()).toBe(true);
    const all = ["pistol", "revolver", "smg", "rifle", "minigun", "rocket", "sniper"] as const;
    expect(has(fight, ...all)).toEqual([58, 58, 95, 360, 7, 1, NONE]);
    fight.wear(only({ rifle: 360, minigun: 7 }));
    expect(fight.refill()).toBe(false);
    fight.wear(only({}));
    expect(fight.refill()).toBe(false);
  });

  test("whether a box is of any use: to them, and to anybody with this", () => {
    const { fight } = paperFighter();
    const needs = (own: Parameters<typeof only>[0]) => {
      fight.wear(only(own));
      return fight.needs;
    };
    expect([needs({}), needs({ smg: 449 }), needs({ smg: 450 }), needs({ smg: 0 })]).toEqual([
      ...[false, true, false, true],
    ]);
    expect([needs({ minigun: 1 }), needs({ smg: 450, rifle: 1 })]).toEqual([false, true]);
    expect([needsBullets([], "normal"), needsBullets(only({ smg: 450 }), "high")]).toEqual([
      ...[false, true],
    ]);
  });

  test("with the cheat nothing runs out: all of theirs is full, and a shot costs nothing. Off again it does", () => {
    const { fight, step } = paperFighter();
    fight.wear(only({ smg: 5, rocket: 0 }));
    fight.never(false);
    expect(has(fight, "smg", "rocket")).toEqual([5, 0]);
    fight.never(true);
    expect(has(fight, "fists", "smg", "rocket", "rifle")).toEqual([
      ...[0, mostFor(N("smg"), "normal"), mostFor(N("rocket"), "normal"), NONE],
    ]);
    fight.take(N("smg"));
    Object.assign(fight, { rests: 0 });
    step({ fire: true });
    expect([fight.blows, fight.left]).toEqual([1, 450]);
    fight.never(false);
    Object.assign(fight, { rests: 0 });
    step({ fire: true });
    expect([fight.blows, fight.left]).toEqual([2, 449]);
  });

  test("fists cost nothing: they have them for good", () => {
    const { fight, step } = paperFighter();
    step({ fire: true });
    expect([fight.blows, fight.has(0), ...has(fight, "fists")]).toEqual([1, true, 0]);
  });

  test("one shot costs one, of both guns that share. And of somebody else nothing", () => {
    const { holds, step, fighter, fight } = paperFighter();
    const bob = fighter("bob", 50, 0);
    holds("revolver", 20, bob);
    holds("pistol");
    step({ fire: true });
    expect([has(fight, "pistol", "revolver"), has(bob.fight, "pistol", "revolver")]).toEqual([
      [19, 19],
      [20, 20],
    ]);
  });
});

describe("what is in their hands", () => {
  test("only what is theirs, and not what they hold already", () => {
    const { fight } = paperFighter();
    fight.wear(only({ smg: 5 }));
    expect([fight.take(N("rifle")), fight.take(0), fight.take(N("smg"))]).toEqual([
      false,
      false,
      true,
    ]);
    expect(fight.arm.id).toBe("smg");
  });

  test("whoever changes waits for a moment, and never less than they had to", () => {
    const { fight, holds } = paperFighter();
    const rests = () => (fight as unknown as { rests: number }).rests;
    holds("smg");
    fight.take(N("rifle"));
    expect(rests()).toBe(0.2);
    Object.assign(fight, { rests: 0.9 });
    fight.take(N("smg"));
    expect(rests()).toBe(0.9);
  });

  test("what they were doing is over: a blow, a throw that they hold back, and barrels that turn", () => {
    const { fight, holds } = paperFighter();
    holds("smg");
    const blow = { t: 0, dir: 0, side: 1, landed: false } as const;
    Object.assign(fight, { blow, winds: { dir: 1, far: 2 }, lets: true, spun: 0.4 });
    fight.take(N("rifle"));
    const { lets } = fight as unknown as { lets: boolean };
    expect([fight.blow, fight.winds, lets, fight.spun]).toEqual([null, null, false, 0]);
  });

  test("a slice of the wheel: what they used last of it, and once more is the next one", () => {
    const { fight } = paperFighter();
    fight.wear(ALL());
    const swap = (group: number) => [fight.swap(group), fight.arm.id];
    expect(swap(1)).toEqual([true, "pistol"]);
    expect(swap(1)).toEqual([true, "revolver"]);
    expect(swap(2)).toEqual([true, "smg"]);
    expect(swap(1)).toEqual([true, "revolver"]);
    expect(swap(2)).toEqual([true, "smg"]);
    // There is only one in there.
    expect(swap(2)).toEqual([false, "smg"]);
    fight.wear(only({ smg: 1 }));
    expect(swap(6)).toEqual([false, "smg"]);
  });

  test("in the gown they woke up in they have only their fists. Dressed again, they have back what they held", () => {
    const { me, fight, holds, step } = paperFighter();
    holds("smg");
    me.gown = "gown" as unknown as typeof me.gown;
    step();
    expect([fight.bare, fight.arm.id, fight.only, fight.take(N("rifle"))]).toEqual([
      ...[true, "fists", "fists", false],
    ]);
    step();
    me.gown = null;
    step();
    expect([fight.bare, fight.arm.id, fight.only]).toEqual([false, "smg", null]);
  });

  test("in a car a bat makes room for a gun: the one before it, when that has bullets. On foot the bat is back", () => {
    const { fight, sits, step, hero } = paperFighter();
    fight.wear(only({ rifle: 5, pistol: 5, smg: 0 }));
    for (const id of ["pistol", "bat"] as const) fight.take(N(id));
    sits("car");
    expect(fight.only).toBe("guns");
    step();
    expect(fight.arm.id).toBe("pistol");
    step();
    hero.car = null;
    step();
    expect(fight.arm.id).toBe("bat");
    // That was an empty one: then the first of the others that has some.
    for (const id of ["smg", "bat"] as const) fight.take(N(id));
    sits("car");
    step();
    expect(fight.arm.id).toBe("rifle");
  });

  test("out of a window only with what shoots, and that one stays in their hands when they get out", () => {
    const { fight, sits, step, hero } = paperFighter();
    fight.wear(only({ rifle: 5, smg: 5 }));
    fight.take(1);
    sits("car", "rides");
    step();
    expect([fight.arm.id, fight.take(0), fight.take(N("rifle"))]).toEqual(["smg", false, true]);
    hero.rides = null;
    step();
    expect(fight.arm.id).toBe("rifle");
  });

  test("whoever drives shoots only when they play alone. Whoever rides along always does", () => {
    const { fight, sits, friend, holds } = paperFighter();
    holds("smg");
    expect(fight.fromCar).toBe(false);
    sits("car");
    expect([fight.fromCar, fight.ready]).toEqual([true, true]);
    friend("bob", 50, 0);
    expect([fight.fromCar, fight.ready, fight.take(N("rifle"))]).toEqual([false, false, false]);
    sits("car", "rides");
    expect([fight.fromCar, fight.ready, fight.take(N("rifle"))]).toEqual([true, true, true]);
  });

  test("in a tank it is the cannon, whatever they held, and only for who drives it", () => {
    const { fight, sits, holds, hero, step, friend } = paperFighter();
    holds("rifle");
    friend("bob", 50, 0);
    const tank = sits("tank", "rides", { vehicle: { name: "army-tank" } });
    expect([fight.fromCar, fight.tank]).toEqual([false, null]);
    Object.assign(hero, { rides: null, car: tank });
    step();
    expect([fight.fromCar, fight.tank === tank, fight.arm.id, fight.only]).toEqual([
      ...[true, true, "cannon", "cannon"],
    ]);
    expect([fight.take(N("smg")), fight.take(0)]).toEqual([false, false]);
    step();
    hero.car = null;
    step();
    expect(fight.arm.id).toBe("rifle");
  });

  test("what they held before the gown, and is not theirs any more by then, does not come back", () => {
    const { me, fight, holds, step } = paperFighter();
    holds("smg");
    me.gown = "gown" as unknown as typeof me.gown;
    step();
    fight.wear(only({ rifle: 5 }));
    me.gown = null;
    step();
    expect([fight.arm.id, fight.armed]).toEqual(["fists", 0]);
  });

  test("once it is back in their hands nothing holds them up: a blow goes on to where it lands", () => {
    const { me, fight, holds, step, walker, heard } = paperFighter();
    holds("bat");
    me.gown = "gown" as unknown as typeof me.gown;
    step();
    me.gown = null;
    step();
    Object.assign(fight, { rests: 0 });
    walker("w", 1, 0);
    step({ fire: true });
    for (let k = 0; k < 14; k++) step();
    expect(heard("punch")).toHaveLength(1);
  });

  test("in a car nothing comes out when they may not shoot from it, or when all of it is empty. One bullet is enough", () => {
    const comes = (
      own: Parameters<typeof only>[0],
      more = (_: ReturnType<typeof paperFighter>) => {},
    ) => {
      const on = paperFighter();
      on.fight.wear(only(own));
      on.fight.take(1);
      on.sits("car");
      more(on);
      on.step();
      return on.fight.armed;
    };
    expect(comes({ pistol: 5 }, ({ friend }) => friend("bob", 50, 0))).toBe(1);
    expect([comes({ pistol: 0 }), comes({}), comes({ pistol: 1 })]).toEqual([1, 1, N("pistol")]);
  });

  test("a tap from before they got in a tank does not fire its cannon", () => {
    const { fight, holds, sits, step } = paperFighter();
    holds("smg");
    Object.assign(fight, { rests: 0.3 });
    step({ tap: true, aim: 0, exact: true });
    sits("tank", "car", { vehicle: { name: "army-tank" }, arm: 0 });
    Object.assign(fight, { rests: 0 });
    step();
    step();
    expect([fight.arm.id, fight.blows]).toEqual(["cannon", 0]);
  });

  test("out of a tank with fists, when what they held is not theirs any more", () => {
    const { fight, sits, holds, hero, step } = paperFighter();
    holds("rifle");
    sits("tank", "car", { vehicle: { name: "army-tank" } });
    step();
    fight.wear(only({ smg: 3 }));
    // Nobody carries that one, so it is gone at once. In the next step it is there again.
    expect(fight.arm.id).toBe("fists");
    step();
    hero.car = null;
    step();
    expect(armOf(fight.armed).id).toBe("fists");
  });
});

describe("whether they could hit something from here", () => {
  const ready = (change: (on: ReturnType<typeof paperFighter>) => void, id: ArmId = "smg") => {
    const on = paperFighter();
    on.holds(id);
    change(on);
    return on.fight.ready;
  };

  test("on their feet, with their hands free", () => {
    expect(ready(() => {})).toBe(true);
    expect(ready(({ hero }) => Object.assign(hero, { down: 0.1 }))).toBe(false);
    expect(ready(({ hero }) => Object.assign(hero, { z: 0.1 }))).toBe(false);
    expect(ready(({ hero }) => Object.assign(hero, { swims: true }))).toBe(false);
    expect(ready(({ me }) => Object.assign(me, { travels: { now: { kind: "ride" } } }))).toBe(
      false,
    );
    expect(ready(({ me }) => Object.assign(me.climbs, { climbPart: 0 }))).toBe(false);
    expect(ready(({ me }) => Object.assign(me.machines, { run: {} }))).toBe(false);
    expect(ready(({ me }) => Object.assign(me.helping, { tending: {} }))).toBe(false);
    expect(ready(({ me }) => Object.assign(me.hideout, { bin: {} }))).toBe(false);
    expect(ready(({ me }) => me.vitals.hurt(1000))).toBe(true);
    expect(ready(({ me }) => me.vitals.drop())).toBe(false);
  });

  test("in a shop and in a station, but not in a lift", () => {
    expect([ready((on) => on.shop()), ready((on) => on.station())]).toEqual([true, true]);
    const between = { up: 0, light: 1 };
    const lift = ({ me }: ReturnType<typeof paperFighter>) => Object.assign(me.lifts, { between });
    expect(ready((on) => [on.shop(), lift(on)])).toBe(false);
    // Only a shop has those.
    expect(ready(lift)).toBe(true);
  });

  test("out of a car with a gun, as long as that drives", () => {
    expect(ready(({ sits }) => sits("car"))).toBe(true);
    expect(ready(({ sits }) => sits("car"), "bat")).toBe(false);
    expect(ready(({ sits }) => sits("car", "car", { damage: 99 }))).toBe(true);
    expect(ready(({ sits }) => sits("car", "car", { damage: 100 }))).toBe(false);
    expect(ready(({ sits, me }) => [sits("car"), me.vitals.drop()])).toBe(false);
  });

  test("when they are not, all that they began is over", () => {
    const { fight, holds, step, hero } = paperFighter();
    holds("grenade");
    step({ fire: true, aim: 1 });
    expect([fight.winds !== null, fight.aims]).toEqual([true, 1]);
    const blow = { t: 0, dir: 0, side: 1, landed: false } as const;
    Object.assign(fight, { blow, lets: true, spun: 0.4 });
    hero.swims = true;
    step({ fire: true, aim: 1 });
    const { lets } = fight as unknown as { lets: boolean };
    expect([fight.winds, fight.aims, fight.blow, lets, fight.spun]).toEqual([
      ...[null, null, null, false, 0],
    ]);
  });
});
