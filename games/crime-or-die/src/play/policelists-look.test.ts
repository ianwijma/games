/**
 * One look of the police: who of them has their turn first, what they forget and when, who has somebody and who sees them, and whose car it
 * is. See `policelists.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { Cutter } from "../features/police/rules-cutters";
import { CREW, lookOf } from "../people/folk";
import { KNOWN } from "../shops/lawconsts";
import { policeOf } from "./branches";
import type { Guest } from "./guest";
import type { Loose } from "./loose";
import { Patrol } from "./patrol";
import { TICK } from "./patroltick";
import type { Premises } from "./premises";
import type { World } from "./world";
import { RED, policeStreet } from "./testlists";


vi.setConfig({ testTimeout: 60_000 });

const { HERE, start, friend, sending } = policeStreet();
type Own = ReturnType<typeof start>;

describe("a look of the police", () => {
  /** Writes down who has their turn, instead of what they do. */
  function turns() {
    const own = sending("normal");
    const { police } = own;
    const all: string[] = [];
    const names = new Map<Patrol, string>();
    for (const [name, of] of Object.entries({
      ...{ blocks: police.blocks, beats: police.beats },
      ...{ chopper: police.chopper, cutters: police.cutters },
    })) {
      for (const what of ["tick", "fly", "rest"]) {
        if (!(what in of)) continue;
        vi.spyOn(of as unknown as Record<string, () => void>, what).mockImplementation(() => {
          all.push(what === "rest" ? `${name} rest` : name);
        });
      }
    }
    vi.mocked(Patrol.prototype.tick).mockImplementation(function (this: Patrol) {
      all.push(names.get(this) ?? "a new one");
    });
    return { ...own, all, names };
  }

  test("first who is sent, then bridges, who walks a beat, every car, and the boats last", () => {
    const { me, police, all, names, came, look, patrol } = turns();
    names.set(patrol(-400), "one").set(patrol(-440), "two");
    for (const u of police.units) u.look({ x: 1e6, y: 0 });
    police.accuse(me, 1);
    look(2.5);
    expect(new Set(all)).toEqual(new Set(["blocks", "beats", "one", "two", "cutters"]));
    let sent: string[] = [];
    look(1.5, () => {
      if (came.length > 0 && sent.length === 0) sent = [...all];
      all.length = 0;
    });
    // Who was sent in this look has a turn in it already.
    expect(sent).toEqual(["blocks", "beats", "one", "two", "a new one", "cutters"]);
  });

  test("who comes out of a station goes before who is sent, and that before the bridges", () => {
    const own = turns();
    const { me, police, flow, all, look } = own;
    const other = friend(own, 5);
    const shop = (id: number) => Object.assign(other, { shop: id });
    shop(7);
    police.raided(other, 2);
    look(TICK);
    shop(0);
    police.accuse(me, 1);
    const [joins, sends] = [flow.people.join.bind(flow.people), vi.mocked(flow.dispatch)];
    const sent = sends.getMockImplementation() as typeof flow.dispatch;
    sends.mockImplementation((...given) => {
      all.push("sent");
      return sent(...given);
    });
    vi.spyOn(flow.people, "join").mockImplementation((...given) => {
      all.push("out");
      return joins(...given);
    });
    let both: string[] = [];
    look(2, () => {
      if (all.includes("out")) both = [...new Set(all)];
      // In every look somebody has to be sent.
      police.units.length = 0;
      for (const who of [me, other]) police.fileOf(who).next = 0;
      all.length = 0;
    });
    expect(both).toEqual(["out", "sent", "blocks", "beats", "a new one", "cutters"]);
  });

  test("a hold-up is known before a call that ends in the same look", () => {
    const { me, police, look, somebody, hero } = turns();
    const told = vi.spyOn(police, "reported");
    const w = somebody(9);
    expect(police.ranOut(me, w, hero.x, hero.y)).toBe(true);
    // Three seconds on the phone, from the look after the one in which they take it.
    look(TICK);
    police.heldUp(me, hero.x + 500, hero.y);
    const inOneLook: number[][] = [];
    look(5, () => {
      if (told.mock.calls.length > 0) inOneLook.push(told.mock.calls.map(([at]) => at.x - hero.x));
      told.mockClear();
    });
    expect(inOneLook).toEqual([[500, 0]]);
  });

  test("who goes in the middle of it costs nobody their turn, and who comes in it waits for the next one", () => {
    const { police, all, names, look, patrol } = turns();
    const units = [patrol(-400), patrol(-420), patrol(-440)];
    for (const [k, u] of units.entries()) names.set(u, `${k}`);
    for (const u of units) u.look({ x: 1e6, y: 0 });
    const write = vi.mocked(Patrol.prototype.tick).getMockImplementation();
    vi.mocked(Patrol.prototype.tick).mockImplementation(function (this: Patrol) {
      write?.call(this);
      if (names.get(this) === "0" && police.units.length === 3)
        police.units.push(new Patrol(police));
      if (names.get(this) === "1") this.gone = true;
    });
    look(TICK);
    expect(all).toEqual(["blocks", "beats", "0", "1", "2", "cutters"]);
    expect(police.units).not.toContain(units[1]);
    all.length = 0;
    look(TICK);
    expect(all).toEqual(["blocks", "beats", "0", "2", "a new one", "cutters"]);
  });

  test("the bridges, the boats and the helicopter hear of everybody who plays, also of who did nothing", () => {
    const own = turns();
    const { me, police, look } = own;
    const other = friend(own, 5);
    look(TICK);
    police.accuse(other, 3);
    for (const of of [police.blocks, police.cutters]) vi.mocked(of.tick).mockClear();
    look(TICK);
    police.fly(0.25);
    const files = [police.fileOf(me), police.fileOf(other)];
    expect(files.map(({ heat }) => heat)).toEqual([0, 3]);
    const whose = (given: unknown) => (given as typeof files).map(({ who }) => who === me);
    expect(whose(vi.mocked(police.blocks.tick).mock.calls[0]?.[0])).toEqual([true, false]);
    expect(whose(vi.mocked(police.cutters.tick).mock.calls[0]?.[0])).toEqual([true, false]);
    const [asked, dt] = vi.mocked(police.chopper.fly).mock.calls[0] ?? [];
    expect([whose(asked), dt]).toEqual([[true, false], 0.25]);
  });

  test("the helicopter flies in its own step, and not in a world without police", () => {
    const { police, all, look } = turns();
    look(1);
    expect(all).not.toContain("chopper");
    all.length = 0;
    police.fly(1 / 60);
    expect(all).toEqual(["chopper"]);
    police.strength = "off";
    police.fly(1 / 60);
    expect(all).toEqual(["chopper"]);
  });

  test("when the police go off everybody goes home once, and nobody is held or wanted any more", () => {
    const { me, police, all, look, patrol, town } = turns();
    police.accuse(me, 2);
    look(TICK);
    const units = [patrol(-30), patrol(-40)];
    const cars = units.map((u) => u.car as Loose);
    const freed = vi.fn();
    Object.assign(me, { freed });
    units[1]?.prisoners.push(me);
    for (const [k, u] of units.entries()) {
      for (const what of ["leaveCar", "dismiss"] as const) {
        const does = u[what].bind(u);
        vi.spyOn(u, what).mockImplementation(() => {
          all.push(`${what} ${k}`);
          does();
        });
      }
    }
    freed.mockImplementation(() => all.push("freed"));
    all.length = 0;
    police.strength = "off";
    police.tick();
    // Each of them only touches what is its own, so nobody sees which of these three is first, or whether the cars go before them.
    const isRest = (what: string) => what.endsWith(" rest");
    expect(all.filter(isRest).sort()).toEqual(["blocks rest", "chopper rest", "cutters rest"]);
    // One car after the other, and who sits in the back is free before the officers get out.
    expect(all.filter((what) => !isRest(what))).toEqual([
      ...["leaveCar 0", "dismiss 0", "freed", "leaveCar 1", "dismiss 1"],
    ]);
    expect(police.units).toEqual([]);
    expect(cars.map((car) => [car.by, town.loose.includes(car)])).toEqual([
      [null, true],
      [null, true],
    ]);
    expect(me.law).toMatchObject({ heat: 0, seen: false, cuffs: false });
    all.length = 0;
    police.tick();
    expect(all).toEqual([]);
    // Also when there is only a car left, and nobody that they know something about.
    police.units.push(new Patrol(police));
    police.tick();
    expect(all.filter(isRest)).toHaveLength(3);
    expect(police.units).toEqual([]);
  });
});

describe("what they forget", () => {
  /** The same street, without anybody who keeps seeing them. */
  function alone() {
    const own = sending("normal");
    const { town, police } = own;
    const tick = (seconds: number) => {
      for (let k = Math.round(seconds / TICK); k > 0; k--) {
        town.now += TICK;
        police.tick();
      }
    };
    const offAndOn = () => {
      police.strength = "off";
      tick(TICK);
      police.strength = "normal";
    };
    /** They leave the game, and are back a moment later. */
    const leaves = (who: Guest) => {
      town.guests.splice(town.guests.indexOf(who), 1);
      tick(TICK);
      town.guests.push(who);
    };
    /** How many officers came out of a door on foot. */
    const out = () => police.units.map((u) => u.officers.length).filter((n) => n > 0);
    return { ...own, tick, offAndOn, leaves, out };
  }

  test("who leaves the game: what they did, and that they sat in the back of a car. Not who still sits there", () => {
    const own = alone();
    const { me, police, tick, leaves } = own;
    const other = friend(own, 5);
    police.accuse(other, 3);
    const unit = new Patrol(police);
    unit.prisoners.push(me, other);
    police.units.push(unit);
    tick(TICK);
    expect(unit.prisoners).toEqual([me, other]);
    leaves(other);
    expect(unit.prisoners.map((who) => who === me)).toEqual([true]);
    expect(police.fileOf(other).heat).toBe(0);
  });

  test("two officers come out of a station after somebody, unless that one was gone, or nobody wants them any more", () => {
    const comes = (between: (own: ReturnType<typeof alone>, who: World) => void) => {
      const own = alone();
      const { police, tick, out } = own;
      const other = friend(own, 5);
      const at = (shop: number) => Object.assign(other, { shop });
      at(7);
      police.raided(other, 2);
      tick(0.5);
      between(own, other);
      at(0);
      tick(1);
      const soon = out();
      tick(0.5);
      const then = out();
      vi.restoreAllMocks();
      return [soon, then];
    };
    expect(comes(() => {})).toEqual([[], [2]]);
    expect(comes(({ police }, who) => police.forgives(who))).toEqual([[], []]);
    const again = ({ police }: Own, who: World) => police.accuse(who, 2);
    const left = comes((own, who) => {
      own.leaves(who);
      again(own, who);
    });
    expect(left).toEqual([[], []]);
    const off = comes((own, who) => {
      own.offAndOn();
      again(own, who);
    });
    expect(off).toEqual([[], []]);
  });

  test("their dice go on: two throws for who comes out, two for who saw it, and not from the start when they go off", () => {
    const own = alone();
    const { police, town, flow, tick, offAndOn, me } = own;
    /** What the first throws of any police are. */
    const other = policeOf(town);
    const row = Array.from({ length: 12 }, () => other.dice());
    const joins = vi.spyOn(flow.people, "join");
    const who = friend(own, 5);
    for (const _ of [1, 2]) {
      Object.assign(who, { shop: 7 });
      police.raided(who, 2);
      tick(TICK);
      Object.assign(who, { shop: 0 });
      tick(1.5);
    }
    // Four people, and not twice the same two.
    const looks = joins.mock.calls.map(([, , look]) => look.dice);
    expect(looks).toHaveLength(4);
    expect(new Set(looks).size).toBe(4);
    expect(police.dice()).toBe(row[4]);
    // With a bag that is too full somebody always wants to call, and then there is nobody.
    for (const u of police.units) for (const { w } of u.officers) if (w) flow.people.leave(w);
    police.units.length = 0;
    const flashy = Object.assign(friend(own, 9), { flashy: true });
    police.crime(flashy, "shots", me.hero.x, me.hero.y);
    expect(police.dice()).toBe(row[7]);
    offAndOn();
    tick(TICK);
    expect(police.dice()).toBe(row[8]);
  });

  test("when they go off and on again: a call that somebody makes, one that was made, and a hold-up", () => {
    const comes = (does: (own: ReturnType<typeof alone>) => void, off: boolean) => {
      const own = alone();
      own.tick(TICK);
      does(own);
      own.tick(0.5);
      if (off) own.offAndOn();
      own.tick(20);
      vi.restoreAllMocks();
      return own.came.length;
    };
    const calls = ({ me, police, somebody, hero }: Own) =>
      expect(police.ranOut(me, somebody(9), hero.x, hero.y)).toBe(true);
    const called = ({ police, hero }: Own) => police.reported(hero, false);
    const heldUp = ({ me, police, hero }: Own) => police.heldUp(me, hero.x, hero.y);
    expect([calls, called, heldUp].map((does) => comes(does, false))).toEqual([2, 1, 2]);
    expect([calls, called, heldUp].map((does) => comes(does, true))).toEqual([0, 0, 0]);
  });

  test("whoever is on the phone then hangs up, and who was not yet does not", () => {
    const own = alone();
    const { me, police, somebody, flow, hero, tick, offAndOn } = own;
    const other = friend(own, 5);
    tick(TICK);
    const [calls, waits] = [somebody(9), somebody(12)];
    Object.assign(waits, { state: "back" });
    police.ranOut(me, calls, hero.x, hero.y);
    tick(TICK);
    expect(calls.state).toBe("call");
    police.ranOut(other, waits, hero.x + 500, hero.y);
    waits.state = "wait";
    const hangUp = vi.spyOn(flow.people, "hangUp");
    offAndOn();
    expect(hangUp.mock.calls.map(([w]) => w === calls)).toEqual([true]);
    expect(calls.state).not.toBe("call");
  });

  /** The police lost them a moment ago: in a car, or on foot. */
  function lost(name?: string) {
    const own = alone();
    const { me, police, tick, seat } = own;
    const car = name ? seat(name) : null;
    police.accuse(me, 1);
    tick(TICK);
    police.fileOf(me).circle = { x: HERE.x + 500, y: HERE.y, r: 10 };
    tick(2);
    expect(me.law).toMatchObject({ heat: 0, circle: null });
    return { ...own, car: car as Loose };
  }

  test("the car they know: after three minutes, when it is gone, and when they go off", () => {
    const knows = (does: (own: ReturnType<typeof lost>) => void) => {
      const own = lost("merrow");
      expect(own.me.law.known).toBeGreaterThan(KNOWN - 5);
      does(own);
      const { me, patrol, police, tick } = own;
      patrol(-30);
      tick(TICK);
      vi.restoreAllMocks();
      return police.fileOf(me).heat;
    };
    expect(knows(() => {})).toBe(1);
    expect(knows(({ offAndOn }) => offAndOn())).toBe(0);
    expect(
      knows(({ town, tick }) => {
        town.now += KNOWN + 1;
        tick(TICK);
      }),
    ).toBe(0);
    expect(
      knows(({ town, car, tick }) => {
        town.loose.splice(town.loose.indexOf(car), 1);
        tick(TICK);
        town.loose.push(car);
      }),
    ).toBe(0);
  });

  test("the face they know: when that one leaves the game, and when they go off", () => {
    const own = lost();
    const { me, tick } = own;
    expect(me.law.looks).toBeGreaterThan(KNOWN - 5);
    own.leaves(me);
    tick(TICK);
    expect(me.law.looks).toBe(0);
    vi.restoreAllMocks();
    const second = lost();
    expect(second.me.law.looks).toBeGreaterThan(0);
    second.offAndOn();
    second.tick(TICK);
    expect(second.me.law.looks).toBe(0);
  });
});

describe("who has them, and who sees them", () => {
  /** Somebody at heat 2 with a patrol car close by, a friend, and a boat of the police that can hold on to them. */
  function held(heat = 2) {
    const own = sending("normal");
    const { me, police, town, patrol, look } = own;
    friend(own, 5);
    const boats = [60, 80].map((x) => {
      const car = town.free(vehicleOf("patrol-boat"), RED, 0.5, HERE.x + x, HERE.y, 0);
      return new Cutter(police, car, null);
    });
    police.cutters.all.push(...boats);
    vi.spyOn(police.cutters, "tick").mockImplementation(() => {});
    const holds = vi.spyOn(boats[1] as Cutter, "holds").mockReturnValue(true);
    vi.spyOn(boats[0] as Cutter, "holds").mockReturnValue(false);
    const [jailed, cuffed] = [vi.fn(), vi.fn()];
    Object.assign(me, { jailed, cuffed });
    const near = patrol(-20);
    police.accuse(me, heat);
    look(TICK);
    return { ...own, holds, jailed, cuffed, near };
  }

  test("a boat holds on to somebody until they are in its hands, and brings them straight to a cell", () => {
    const { me, police, look, jailed, cuffed, near } = held();
    expect(police.fileOf(me).grip).toBeCloseTo(TICK / 2.4, 9);
    expect(me.law.grip).toBeCloseTo(TICK / 2.4, 9);
    look(2);
    expect(jailed).not.toHaveBeenCalled();
    look(0.5);
    expect(jailed).toHaveBeenCalledTimes(1);
    expect([cuffed.mock.calls, near.prisoners]).toEqual([[], []]);
    expect(police.fileOf(me).heat).toBe(0);
  });

  test("it lets them go bit by bit, and from heat 3 on nobody is held", () => {
    const { me, police, look, holds } = held();
    look(1);
    const { grip } = police.fileOf(me);
    holds.mockReturnValue(false);
    look(TICK);
    expect(police.fileOf(me).grip).toBeCloseTo(grip - TICK / 0.7, 9);
    look(2);
    expect(police.fileOf(me).grip).toBe(0);
    const war = held(3);
    war.look(3);
    expect(war.police.fileOf(war.me).grip).toBe(0);
    expect(war.jailed).not.toHaveBeenCalled();
  });

  test("on land an officer does it, and with a friend they go in the back of the car", () => {
    const { me, police, look, holds, jailed, cuffed, near, hero } = held();
    holds.mockReturnValue(false);
    police.fileOf(me).grip = 0;
    near.leaveCar();
    const w = near.officers[0]?.w;
    if (!w) throw new Error("nobody got out");
    Object.assign(w, { x: hero.x + 1.2, y: hero.y, low: hero.h });
    look(TICK);
    expect(police.fileOf(me).grip).toBeCloseTo(TICK / 1.5, 9);
    look(1.6);
    expect(near.prisoners).toEqual([me]);
    expect([cuffed.mock.calls.length, jailed.mock.calls.length]).toEqual([1, 0]);
  });

  test("two fit in the back: with one in there they still go along, and a third one goes straight to a cell", () => {
    const goes = (before: number) => {
      const own = held();
      const { me, police, look, holds, jailed, near, hero } = own;
      holds.mockReturnValue(false);
      const friends = Array.from({ length: before }, (_, k) => friend(own, 10 + k));
      near.prisoners.push(...friends);
      near.leaveCar();
      Object.assign(near.officers[0]?.w as object, { x: hero.x + 1.2, y: hero.y, low: hero.h });
      police.fileOf(me).grip = 0.99;
      look(TICK);
      return [near.prisoners.includes(me), near.prisoners.length, jailed.mock.calls.length];
    };
    expect(goes(1)).toEqual([true, 2, 0]);
    expect(goes(2)).toEqual([false, 2, 1]);
  });

  test("the crew of a tank looks where its turret points, and a car without anybody in it sees nothing", () => {
    /** Before their eyes when the car or its turret points that way. */
    const sees = (name: string, x: number, is: Partial<Loose>, leaves = false, y = 0) => {
      const { me, hero, police, town } = sending("normal");
      vi.spyOn(police, "clear").mockReturnValue(true);
      const car = town.free(vehicleOf(name), RED, 0.5, hero.x + x, hero.y + y, 0);
      Object.assign(car, { aboard: [1, 2].map((k) => lookOf(CREW.officer, k)) }, is);
      const unit = new Patrol(police);
      unit.adopt(car);
      police.units.push(unit);
      if (leaves) {
        unit.leaveCar();
        // They are in a shop somewhere, so on the street nobody of them looks.
        for (const o of unit.officers) o.floor = { id: 7 } as Premises;
      }
      police.crime(me, "theft", hero.x, hero.y);
      return police.fileOf(me).heat > 0;
    };
    expect([sees("army-tank", 40, { arm: Math.PI }), sees("army-tank", 40, { arm: 0 })]).toEqual([
      ...[true, false],
    ]);
    expect(sees("army-tank", -40, { arm: Math.PI })).toBe(false);
    // A quarter turn, to the side where they are and to the other one.
    const aside = (arm: number) => sees("army-tank", 0, { arm }, false, -40);
    expect([aside(Math.PI / 2), aside(-Math.PI / 2)]).toEqual([true, false]);
    expect([sees("patrol", -30, {}), sees("patrol", -30, {}, true)]).toEqual([true, false]);
  });

  test("who is in the light of the helicopter is seen, and nobody else has to be there", () => {
    const { me, hero, police, town } = sending("normal");
    police.accuse(me, 4);
    const sees = vi.spyOn(police.chopper, "sees").mockReturnValue(false);
    const file = police.fileOf(me);
    const look = () => {
      town.now += TICK;
      police.tick();
      return file.seen;
    };
    expect(look()).toBe(false);
    expect(file.hidden).toBeCloseTo(TICK, 9);
    sees.mockReturnValue(true);
    Object.assign(hero, { x: hero.x + 3 });
    expect(look()).toBe(true);
    expect([file.hidden, file.last.x]).toEqual([0, hero.x]);
    expect(sees.mock.calls.every(([who]) => who === me)).toBe(true);
  });

  test("the crew of a boat sees as far as seventy-five metres, also when nobody is on the street", () => {
    const sees = (x: number) => {
      const { me, hero, police, town } = sending("normal");
      const car = town.free(vehicleOf("patrol-boat"), RED, 0.5, hero.x + x, hero.y, Math.PI);
      vi.spyOn(police, "clear").mockReturnValue(true);
      police.cutters.all.push(new Cutter(police, car, null));
      police.crime(me, "theft", hero.x, hero.y);
      return police.fileOf(me).heat;
    };
    expect([sees(74), sees(76)]).toEqual([1, 0]);
  });
});

describe("whose car it is", () => {
  /** Two patrol cars, a boat of theirs, and the car of somebody else. */
  function parked() {
    const own = start();
    const { town, police, patrol } = own;
    const units = [patrol(-30), patrol(-40)] as const;
    const car = (name: string, x: number) =>
      Object.assign(town.free(vehicleOf(name), RED, 0.5, HERE.x + x, HERE.y, 0), { driven: false });
    const boat = new Cutter(police, car("patrol-boat", 60), null);
    police.cutters.all.push(new Cutter(police, car("patrol-boat", 80), null), boat);
    return { ...own, units, boat, other: car("merrow", 20) };
  }

  test("a car is theirs also while they are out of it, and somebody is in it only until then", () => {
    const { police, units, other } = parked();
    const [first, second] = units;
    const car = second.car as Loose;
    const asks = (of: Loose) => [police.has(of), police.owns(of), police.unitOf(of)];
    expect(asks(car)).toEqual([true, true, second]);
    expect(asks(first.car as Loose)).toEqual([true, true, first]);
    second.leaveCar(1);
    expect(asks(car)[0]).toBe(true);
    second.leaveCar();
    expect(asks(car)).toEqual([false, true, second]);
    expect(asks(other)).toEqual([false, false, null]);
  });

  test("a boat is theirs for as long as it is there", () => {
    const { police, boat } = parked();
    const { car } = boat;
    expect([police.has(car), police.owns(car)]).toEqual([true, true]);
    expect(police.unitOf(car)).toBe(boat);
    police.cutters.all.length = 0;
    expect([police.has(car), police.owns(car), police.unitOf(car)]).toEqual([false, false, null]);
  });

  test("whoever is at the wheel steers it: of a car, of a boat, and of nothing else", () => {
    const { police, units, boat, other } = parked();
    const [first, second] = units;
    first.wish = { ...HANDS_OFF, gas: 0.1 };
    second.wish = { ...HANDS_OFF, gas: 0.2 };
    boat.wish = { ...HANDS_OFF, gas: 0.3 };
    const gas = [first.car as Loose, second.car as Loose, boat.car].map(
      (c) => police.wishOf(c).gas,
    );
    expect(gas).toEqual([0.1, 0.2, 0.3]);
    expect(police.wishOf(other)).toEqual(HANDS_OFF);
  });
});
