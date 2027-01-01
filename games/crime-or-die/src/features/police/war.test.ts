/** The police at heat 3: how you get there, shots, ramming, closed bridges, spikes, and trams that still take you. */
import { describe, expect, test, vi } from "vitest";
import { drive, HANDS_OFF, parked, STEP, speedOf } from "../../drive/car";
import { colourOf, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Guest } from "../../play/guest";
import { chanceOf, FORCES, noLaw, WAR } from "../../play/law";
import type { Loose } from "../../play/loose";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { GUN } from "../../shops/lawconsts";
import { aheadOf } from "../../traffic/ways";
import { crosses } from "./rules-spikes";
import type { Strip } from "./types";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const start = (at = HERE) => policeTown(city, at);

describe("how somebody gets heat 3", () => {
  test("by wrecking one of their cars, but only when they were wanted for something bad already", () => {
    const wreck = (before: number) => {
      const { me, police, town, run, patrol } = start();
      const { car } = patrol(-60, 0, Math.PI);
      if (before) police.accuse(me, before);
      town.dent(car as Loose, 100, 0, 0, me);
      run(0.2);
      return police.fileOf(me).heat;
    };
    expect(wreck(2)).toBe(WAR);
    // The first blow makes it 2, and that it is a wreck then makes it 3.
    expect(wreck(0)).toBe(WAR);
  });

  test("by putting an officer in the hospital at heat 2", () => {
    const heatOf = (heat: number, hurts: boolean) => {
      const { me, police, town, somebody } = start();
      const w = somebody(3);
      w.duty = true;
      police.accuse(me, heat);
      town.runDown(w, 5, 0, me, hurts);
      return police.fileOf(me).heat;
    };
    expect(heatOf(2, true)).toBe(WAR);
    expect(heatOf(2, false)).toBe(2);
    expect(heatOf(1, true)).toBe(2);
  });

  test("three more shots that they see make it 3, but stealing cars never does", () => {
    const again = (what: "shots" | "theft") => {
      const { me, police, run, patrol } = start();
      const { car } = patrol(-30);
      const still = { x: HERE.x - 30, y: HERE.y, dir: 0, vx: 0, vy: 0 };
      // They only look, or it would be an arrest before that.
      const quiet = police as unknown as Record<"holds" | "sends", () => void>;
      vi.spyOn(quiet, "holds").mockImplementation(() => {});
      vi.spyOn(quiet, "sends").mockImplementation(() => {});
      police.accuse(me, 2);
      for (let k = 0; k < 3; k++) {
        run(2.7, {}, () => Object.assign(car as Loose, still));
        police.crime(me, what, HERE.x, HERE.y);
      }
      return police.fileOf(me).heat;
    };
    expect(again("theft")).toBe(2);
    expect(again("shots")).toBe(WAR);
  });
});

describe("shots", () => {
  test("they hit less from far away and hardly ever who keeps moving", () => {
    const { aims } = FORCES.normal;
    const close = chanceOf(aims, GUN.near, 0, false);
    expect(close).toBeCloseTo(aims);
    expect(close).toBeLessThan(0.35);
    expect(chanceOf(aims, GUN.far, 0, false)).toBeLessThan(close * 0.5);
    expect(chanceOf(aims, 10, 7, false)).toBeLessThan(0.1);
    expect(chanceOf(aims, 10, 20, true)).toBeLessThan(0.1);
  });

  test("below heat 3 nobody shoots, and at heat 3 the first one goes past", () => {
    const shots = (heat: number) => {
      const { me, police, town, run, patrol } = start();
      const fired = vi.spyOn(town, "shootsAt");
      const hurt = vi.spyOn(me, "mugged");
      vi.spyOn(police, "dice").mockReturnValue(0.5);
      const unit = patrol(-13);
      police.accuse(me, heat);
      unit.leaveCar();
      run(4);
      return { fired: fired.mock.calls.map(([, , aims]) => aims), hurt: hurt.mock.calls.length };
    };
    expect(shots(2).fired).toEqual([]);
    const { fired } = shots(WAR);
    expect(fired.length).toBeGreaterThan(1);
    // Two officers, and each of them warns first.
    expect(fired.slice(0, 2)).toEqual([0, 0]);
    expect(fired.some((aims) => aims === FORCES.normal.aims)).toBe(true);
  });

  test("standing still among them for ten seconds is not the end of anybody", () => {
    const { me, police, town, run, patrol } = start();
    for (const x of [-13, -14, -15]) {
      const unit = patrol(x, x + 14);
      unit.leaveCar();
      unit.chase(police.fileOf(me));
    }
    const fired = vi.spyOn(town, "shootsAt");
    police.accuse(me, WAR);
    // Nobody gets close enough to hold on to them.
    run(10, {}, () => {
      for (const u of police.units) for (const w of u.onStreet) w.x = Math.min(w.x, HERE.x - 6);
    });
    // They do shoot, also when a few of them stand close together.
    expect(fired.mock.calls.length).toBeGreaterThan(10);
    expect(fired.mock.calls.length).toBeLessThan(70);
    expect(me.vitals.health).toBeGreaterThan(25);
    expect(me.vitals.condition).toBe("up");
  });

  test("they arrest nobody, whatever somebody does: they only shoot (feedback 197)", () => {
    const stays = (how: "stands" | "lies" | "sits") => {
      const own = start();
      const { me, police, town, run, patrol } = own;
      const car = how === "sits" ? own.seat() : null;
      const fired = vi.spyOn(town, "shootsAt");
      vi.spyOn(me, "hurt").mockImplementation(() => {});
      const unit = patrol(-9);
      police.accuse(me, WAR);
      unit.leaveCar();
      unit.chase(police.fileOf(me));
      let [grip, least] = [0, Number.POSITIVE_INFINITY];
      run(12, {}, () => {
        if (how === "lies") me.hero.down = 1;
        if (car) car.damage = 0;
        grip = Math.max(grip, me.law.grip);
        for (const w of unit.onStreet) {
          least = Math.min(least, Math.hypot(w.x - me.hero.x, w.y - me.hero.y));
        }
      });
      expect(me.arrested, how).toBe(false);
      expect(grip, how).toBe(0);
      expect(fired.mock.calls.length, how).toBeGreaterThan(8);
      // They keep a few steps away.
      expect(least, how).toBeGreaterThan(2.5);
    };
    stays("stands");
    stays("lies");
    stays("sits");
  });

  test("close by they also hit who sits in a car that stands still, but not in one that drives", () => {
    const own = start();
    const { me, town } = own;
    const car = own.seat();
    vi.spyOn(town as unknown as { dice: () => number }, "dice").mockReturnValue(0);
    const from = { x: HERE.x - 5, y: HERE.y, h: 0 };
    town.shootsAt(from, me, 1, "police");
    expect(me.vitals.health).toBe(100 - GUN.hurts);
    expect(me.hero.car).toBe(car);
    car.vx = 9;
    town.shootsAt(from, me, 1, "police");
    expect(me.vitals.health).toBe(100 - GUN.hurts);
    expect(car.damage).toBe(2 * GUN.car);
  });

  test("every one of them shoots, and the more there are the less each of them hits (feedback 255)", () => {
    const { me, police, town, run, patrol } = start();
    const all = [-5, -6, -7].map((x) => {
      const unit = patrol(x, x + 6);
      unit.leaveCar();
      unit.chase(police.fileOf(me));
      return unit;
    });
    const from = new Set<string>();
    const aims: number[] = [];
    vi.spyOn(town, "shootsAt").mockImplementation((at, _who, much) => {
      from.add(`${at.x.toFixed(1)},${at.y.toFixed(1)}`);
      aims.push(much);
    });
    police.accuse(me, WAR);
    const stay = all.flatMap((u) => u.onStreet).map((w) => ({ w, x: w.x, y: w.y }));
    run(5, {}, () => {
      for (const { w, x, y } of stay) Object.assign(w, { x, y });
    });
    expect(stay).toHaveLength(6);
    expect(from.size).toBe(6);
    const most = Math.max(...aims);
    expect(most).toBeLessThan(FORCES.normal.aims * 0.7);
    // All together that is still more than two of them, but not three times as much.
    expect(most * 6).toBeGreaterThan(FORCES.normal.aims * 2.2);
    expect(most * 6).toBeLessThan(FORCES.normal.aims * 4);
  });

  test("they shoot at whoever is closest, also when they came for somebody else", () => {
    const { me, police, town, run, patrol } = start();
    const { x, y } = me.hero;
    const other = {
      ...{ away: false, shop: 0, near: me.near, law: noLaw(), police: undefined },
      hero: { ...me.hero, x: x - 16, y },
      focus: () => ({ x: x - 16, y }),
      holds: () => false,
      ...{ struck() {}, blasted() {}, quake() {}, mugged() {}, glimpse() {}, bumped() {} },
      earned() {},
    } as unknown as Guest;
    town.guests.push(other);
    const unit = patrol(-13);
    unit.leaveCar();
    unit.chase(police.fileOf(me));
    const at = new Set<Guest>();
    vi.spyOn(town, "shootsAt").mockImplementation((_from, who) => at.add(who) && undefined);
    police.accuse(me, WAR);
    run(1.5);
    expect(at.has(other)).toBe(false);
    police.accuse(other, WAR);
    at.clear();
    run(2.5);
    expect(at.has(other)).toBe(true);
  });

  test("a hit costs the car, and not who sits in it", () => {
    const own = start();
    const { me, town } = own;
    const car = own.seat();
    vi.spyOn(town as unknown as { dice: () => number }, "dice").mockReturnValue(0);
    town.shootsAt({ x: HERE.x - 10, y: HERE.y, h: 0 }, me, 1, "police");
    expect(car.damage).toBe(GUN.car);
    expect(me.vitals.health).toBe(100);
    // Without a car it is them.
    Object.assign(me.hero, { car: null, x: HERE.x, y: HERE.y });
    Object.assign(car, { x: HERE.x + 50 });
    town.shootsAt({ x: HERE.x - 10, y: HERE.y, h: 0 }, me, 1, "police");
    expect(me.vitals.health).toBe(100 - GUN.hurts);
    // And a car that stands in between catches it.
    Object.assign(car, { x: HERE.x - 5, damage: 0 });
    town.shootsAt({ x: HERE.x - 10, y: HERE.y, h: 0 }, me, 1, "police");
    expect(me.vitals.health).toBe(100 - GUN.hurts);
  });

  test("who lies there without health is left alone", () => {
    const { me, police, town, run, patrol } = start();
    const far = { x: HERE.x + 200, y: HERE.y, h: 0 };
    me.friends = [{ id: "b", name: "Bo", ...far, shop: 0, state: "stand" }];
    const unit = patrol(-10);
    police.accuse(me, WAR);
    unit.leaveCar();
    me.hurt(100);
    const fired = vi.spyOn(town, "shootsAt");
    run(4);
    expect(me.vitals.condition).toBe("down");
    expect(fired).not.toHaveBeenCalled();
    expect(me.arrested).toBe(false);
  });
});

describe("at the wheel", () => {
  test("one car at a time drives into somebody, and then they wait for a moment", () => {
    const own = start();
    const { me, police, patrol } = own;
    own.seat();
    police.accuse(me, WAR);
    const file = police.fileOf(me);
    const [a, b] = [patrol(-8), patrol(-12)];
    for (const u of [a, b]) u.chase(file);
    expect(police.rams(file, a)).toBe(true);
    expect(police.rams(file, b)).toBe(false);
    police.rammed(file);
    expect(police.rams(file, a)).toBe(false);
    file.heat = 2;
    file.ram = 0;
    expect(police.rams(file, a)).toBe(false);
  });
});

describe("spikes", () => {
  const strip: Strip = { id: 1, x: 0, y: 0, dir: 0, long: 6, out: true };
  const size = { wide: 1.9, long: 4.6 };

  test("whoever comes over them has flat tyres, also at a hundred metres per second", () => {
    const over = (from: number, to: number, y = 0, o = strip) =>
      crosses(o, { x: from, y }, { x: to, y, ...size });
    expect(over(-3, 3)).toBe(true);
    expect(over(-12, 9)).toBe(true);
    expect(over(-9, -6)).toBe(false);
    // Past its end, but one wheel is enough.
    expect(over(-3, 3, 3.5)).toBe(true);
    expect(over(-3, 3, 5)).toBe(false);
    // Still rolled up.
    expect(over(-3, 3, 0, { ...strip, out: false })).toBe(false);
    // Somebody who was put down on the other side.
    expect(over(-300, 300)).toBe(false);
  });

  test("flat tyres make a car slow and slippery, and a garage makes it whole again", () => {
    const top = (flat: boolean) => {
      const car = parked(vehicleOf("merrow"), 0, 0, 0);
      car.flat = flat;
      for (let t = 0; t < 25; t += STEP) drive(car, { ...HANDS_OFF, gas: 1 }, 1);
      return speedOf(car);
    };
    expect(top(true)).toBeLessThan(top(false) * 0.55);
    expect(top(true)).toBeGreaterThan(8);

    const own = start();
    const car = own.seat();
    own.town.systems.desk.strips.push({ ...strip, x: HERE.x + 5, y: HERE.y });
    vi.spyOn(own.police.blocks, "tick").mockImplementation(() => {});
    own.run(3, { gas: 1 });
    expect(car.flat).toBe(true);
    own.town.mend(car);
    expect(car.flat).toBe(false);
  });

  test("they lie ahead of a car, on its own half of the road, and only when it comes close", () => {
    const own = start();
    const { me, police, town, run } = own;
    const car = own.seat();
    const file = police.fileOf(me);
    vi.spyOn(police as unknown as { sends: () => void }, "sends").mockImplementation(() => {});
    // On the road at speed, in sight of them.
    own.patrol(-20);
    police.accuse(me, WAR);
    file.strip = 0;
    run(0.4, {}, () => {
      Object.assign(car, { x: HERE.x, y: HERE.y, dir: 0, vx: 15, vy: 0 });
    });
    const [lies] = town.systems.desk.strips;
    if (!lies) throw new Error("no strip");
    expect(lies.out).toBe(false);
    const far = Math.hypot(lies.x - HERE.x, lies.y - HERE.y);
    expect(far).toBeGreaterThan(80);
    const road = aheadOf(own.flow, { ...HERE, dir: 0 }, 120 + 15 * 1.6);
    expect(lies.long).toBeCloseTo(road?.half ?? 0);
    // A bit before it.
    const at = { x: lies.x - Math.cos(lies.dir) * 40, y: lies.y - Math.sin(lies.dir) * 40 };
    run(0.3, {}, () => {
      Object.assign(car, { ...at, dir: lies.dir, vx: 0, vy: 0 });
    });
    expect(town.systems.desk.strips[0]?.out).toBe(true);
    // The one who laid it stands at the side of the road, and not in it.
    const [unit] = police.units.filter((u) => u.post);
    expect(unit?.onStreet).toHaveLength(1);
    expect(unit?.manned).toBe(true);
    // Without heat it is taken away again.
    police.forgives(me);
    run(0.3);
    expect(town.systems.desk.strips).toHaveLength(0);
    expect(police.units.every((u) => !u.post)).toBe(true);
  });
});

describe("a closed bridge", () => {
  /** On the way to a bridge, so many metres before the spot where they would stand. */
  const onTheWay = (metres: number) => {
    const [first] = policeTown(city).police.blocks.ends;
    if (!first) throw new Error("no bridge");
    const at = { x: first.x - first.dx * metres, y: first.y - first.dy * metres };
    return { mouth: first, own: start(at) };
  };

  test("the one ahead is closed for as long as somebody has heat 3, and one always stays open", () => {
    const { own } = onTheWay(180);
    const { me, police, town, run } = own;
    police.accuse(me, 2);
    run(0.3);
    expect(town.systems.desk.closed).toHaveLength(0);
    police.accuse(me, WAR);
    run(3);
    expect(town.systems.desk.closed).toHaveLength(FORCES.normal.closes);
    expect(police.blocks.ends.length).toBeGreaterThan(2);
    police.forgives(me);
    run(0.3);
    expect(town.systems.desk.closed).toHaveLength(0);
    expect(town.systems.desk.strips).toHaveLength(0);
  });

  test("cars stand across the whole road, with spikes in front and officers beside them", () => {
    const { own, mouth } = onTheWay(180);
    const { me, police, town, run } = own;
    police.accuse(me, WAR);
    run(3);
    const posts = police.units.filter((u) => u.post);
    expect(posts.length).toBeGreaterThanOrEqual(Math.floor((mouth.half * 2) / 5.2));
    const [closed] = town.systems.desk.closed;
    if (!closed) throw new Error("not closed");
    /** Metres past the middle of the closed spot, and to its side. */
    const at = (o: { x: number; y: number }) => {
      const [x, y] = [o.x - closed.x, o.y - closed.y];
      return [x * closed.dx + y * closed.dy, y * closed.dx - x * closed.dy] as const;
    };
    const sides = posts.map((u) => at(u.car as Loose)[1]).sort((a, b) => a - b);
    // Nowhere is there room for a car in between.
    for (let k = 1; k < sides.length; k++) {
      expect((sides[k] as number) - (sides[k - 1] as number)).toBeLessThan(4.9 + 1.7);
    }
    expect(Math.abs(sides[0] as number)).toBeGreaterThan(closed.half - 4.5);
    const [lies] = town.systems.desk.strips;
    if (!lies) throw new Error("no spikes");
    // First the spikes, then the cars, and the officers behind those.
    expect(at(lies)[0]).toBeLessThan(-3);
    expect(at(me.hero)[0]).toBeLessThan(at(lies)[0]);
    // Cars out of nowhere, with the looks of the police, and nothing before that.
    const vehicle = vehicleOf("patrol");
    const looks = { vehicle, colour: colourOf(vehicle, 0.5), dice: 0.5, from: "" };
    for (const u of posts) {
      expect(u.onStreet).toHaveLength(1);
      expect(u.manned).toBe(true);
      expect(u.car).toMatchObject(looks);
    }
  });

  test("when somebody is through, two of them come after them and the others leave", () => {
    const { own, mouth } = onTheWay(180);
    const { me, hero, police, town, run } = own;
    police.accuse(me, WAR);
    run(3);
    const posts = police.units.filter((u) => u.post);
    expect(posts.length).toBeGreaterThan(2);
    vi.spyOn(police as unknown as { sends: () => void }, "sends").mockImplementation(() => {});
    [hero.x, hero.y] = [mouth.x + mouth.dx * 60, mouth.y + mouth.dy * 60];
    // They saw it.
    police.accuse(me, WAR);
    run(0.3);
    expect(town.systems.desk.closed).toHaveLength(0);
    expect(posts.map((u) => u.post)).toEqual(posts.map(() => null));
    expect(posts.filter((u) => u.file?.who === me)).toHaveLength(2);
  });

  test("officers get out on a long bridge too, so somebody can be arrested there", () => {
    const { mouth } = onTheWay(0);
    const own = start({ x: mouth.x + mouth.dx * 200, y: mouth.y + mouth.dy * 200 });
    const unit = own.patrol(-10);
    unit.leaveCar();
    expect(unit.onStreet).toHaveLength(2);
  });
});

describe("trams and stations", () => {
  test("they take everybody, also with heat 3 or more (row 564)", () => {
    const { me } = start();
    const travels = { now: null as object | null, choices: () => [{ label: "Get on", act() {} }] };
    Object.assign(me, { travels });
    for (const heat of [0, 2, WAR, 5]) {
      Object.assign(me.law, { heat });
      expect(me.choices(), `heat ${heat}`).toHaveLength(1);
      expect(me.unwanted).toBeNull();
    }
  });
});
