/**
 * What the army does in one look of the police: whom its medic helps, who takes a rocket launcher, how its tank drives, where no ambulance
 * comes, and how a war begins. One look at a time, in a real street with only who the test puts there, so everybody stands exactly where it
 * just counts. Whole fights are in `squads.test.ts` and `tanks.test.ts`, which car comes when in `play/policelists.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF } from "../../drive/car";
import { FLEET, type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { CREW, lookOf } from "../../people/folk";
import { TANK } from "../../play/army";
import { policeOf } from "../../play/branches";
import type { Guest } from "../../play/guest";
import { ALL_OUT, ARMY, FORCES, QUIET_BEAT } from "../../play/law";
import type { Loose } from "../../play/loose";
import { Patrol } from "../../play/patrol";
import { TICK } from "../../play/patroltick";
import { ofArmy } from "../../play/policecars";
import type { File } from "../../play/policefile";
import type { Premises } from "../../play/premises";
import { PLAIN, testSpot } from "../../play/testspot";
import { asked, sameStreet } from "../../play/teststreet";
import type { Walker } from "../../traffic/walker";
import { isOurs } from "./rules";
import { CARRIER, MENDS, SQUAD } from "./rules-numbers";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const GREEN: Rgb = [94, 104, 62];
const street = sameStreet(city, HERE);
type Kind = keyof typeof CREW;

/** The same street every time. The army is after who plays, and did not see them for so long that nobody of them runs or shoots. */
function start() {
  const own = street();
  const { me, hero, town, flow } = own;
  const police = policeOf(town);
  Object.assign(police, { strength: "normal", beat: () => QUIET_BEAT });
  Object.assign(town, { police });
  Object.assign(hero, { x: HERE.x, y: HERE.y });
  police.accuse(me, ARMY);
  const file = police.fileOf(me);
  Object.assign(file, { seen: false, hidden: 1000 });
  let made = 0;
  /** Somebody at work on the street, so many metres from who plays. */
  const someone = (kind: Kind, x: number, y = 0, is: Partial<Walker> = {}): Walker => {
    const w = flow.people.join(HERE.x + x, HERE.y + y, lookOf(CREW[kind], ++made), undefined, 900);
    if (!w) throw new Error("no street");
    return Object.assign(w, { state: "work", duty: true }, is);
  };
  const lies = (kind: Kind, x: number, y = 0, is: Partial<Walker> = {}) =>
    someone(kind, x, y, { state: "lie", hurt: true, duty: false, ...is });
  const car = (name: string, x: number, y = 0, dir = 0): Loose =>
    Object.assign(town.free(vehicleOf(name), GREEN, 0.4, HERE.x + x, HERE.y + y, dir), {
      driven: false,
    });
  /** A squad that is out of its carrier, which stands so many metres away. */
  const squad = (all: readonly Walker[], x = 200): Patrol => {
    const unit = new Patrol(police);
    Object.assign(unit, { army: true, car: car(CARRIER, x) });
    for (const w of all) unit.enlist(w.look, w);
    unit.chase(file);
    police.units.push(unit);
    return unit;
  };
  /** The same while everybody still sits in it. */
  const aboard = (name: string, kinds: readonly Kind[], x: number, y = 0, dir = 0): Patrol => {
    const own = car(name, x, y, dir);
    own.aboard = kinds.map((kind) => lookOf(CREW[kind], ++made));
    const unit = new Patrol(police);
    unit.adopt(own);
    unit.chase(file);
    police.units.push(unit);
    return unit;
  };
  const look = (...units: readonly Patrol[]) => {
    town.now += TICK;
    for (const unit of units) unit.tick();
  };
  return { ...own, police, file, someone, lies, car, squad, aboard, look };
}
type Own = ReturnType<typeof start>;
const officerOf = (unit: Patrol, k = 0) => {
  const o = unit.officers[k];
  if (!o) throw new Error(`no number ${k}`);
  return o;
};
/** A shop that somebody is in, with its door on the spot where they are. */
const shopAt = ({ x, y }: Walker) =>
  ({
    id: 7,
    door: () => ({ in: { x, y }, out: { x, y } }),
    holds: () => false,
  }) as unknown as Premises;

describe("whom the medic helps", () => {
  /** Which of those who lie there she goes to, by their number. -1: nobody. */
  const picks = (puts: (own: Own) => Walker[]) => {
    const own = start();
    const all = puts(own);
    const unit = own.squad([own.someone("warmedic", 0)]);
    own.look(unit);
    const { task } = officerOf(unit);
    return task ? all.indexOf(task) : -1;
  };

  test("the closest soldier who lies there, up to fifty metres away", () => {
    expect(picks(({ lies }) => [lies("soldier", 49)])).toBe(0);
    expect(picks(({ lies }) => [lies("soldier", 51)])).toBe(-1);
    const all = [30, -20, 40];
    expect(picks(({ lies }) => all.map((x) => lies("soldier", x)))).toBe(1);
    expect(picks(({ lies }) => [...all].reverse().map((x) => lies("sharpshooter", x)))).toBe(1);
    expect(picks(({ lies }) => [lies("soldier", 20), lies("warmedic", 0, 10)])).toBe(1);
  });

  test("nobody who is no soldier, is not hurt, still flies, or lies in a shop", () => {
    const far = 30;
    /** 0: this one, who lies closer by. 1: the soldier behind them. */
    const closer = (kind: Kind, is: Partial<Walker> = {}) =>
      picks(({ lies }) => [lies(kind, 10, 0, is), lies("soldier", far)]);
    expect(closer("soldier")).toBe(0);
    expect(closer("officer")).toBe(1);
    expect(closer("driver")).toBe(1);
    expect(closer("soldier", { hurt: false })).toBe(1);
    expect(closer("soldier", { state: "fly" })).toBe(1);
    expect(closer("soldier", { indoors: { id: 7 } as never })).toBe(1);
  });

  test("not whom another medic is busy with, also one of another squad", () => {
    const own = start();
    const [near, far] = [own.lies("soldier", 10), own.lies("soldier", 30)];
    const units = [0, 1, 2].map((y) => own.squad([own.someone("warmedic", 0, y)]));
    own.look(...units);
    const tasks = units.map((u) => officerOf(u).task);
    expect(tasks.map((w) => [near, far].indexOf(w as Walker))).toEqual([0, 1, -1]);
  });

  test("who waits for a medic that was thrown down waits for that one, and for nobody else", () => {
    const own = start();
    const down = own.lies("soldier", 20);
    const [first, second] = [0, 2].map((y) => own.squad([own.someone("warmedic", 0, y)]));
    if (!first || !second) throw new Error("no squads");
    own.look(first);
    Object.assign(officerOf(first).w as Walker, { state: "fly" });
    own.look(first, second);
    expect(officerOf(first).task === down).toBe(true);
    expect(officerOf(second).task).toBeNull();
  });

  test("she stays with who she went to, until that one stands again or is gone", () => {
    const begins = () => {
      const own = start();
      const first = own.lies("soldier", 20);
      const unit = own.squad([own.someone("warmedic", 0)]);
      own.look(unit);
      const second = own.lies("soldier", -5);
      own.look(unit);
      expect(officerOf(unit).task === first).toBe(true);
      return { ...own, unit, first, second };
    };
    const up = begins();
    up.first.hurt = false;
    up.look(up.unit);
    expect(officerOf(up.unit).task === up.second).toBe(true);
    const gone = begins();
    gone.flow.people.leave(gone.first);
    gone.look(gone.unit);
    expect(officerOf(gone.unit).task === gone.second).toBe(true);
  });

  test("only a medic does, and not while she is in a shop", () => {
    const own = start();
    own.lies("soldier", 10);
    const unit = own.squad([own.someone("soldier", 0), own.someone("sharpshooter", 0, 2)]);
    own.look(unit);
    expect(unit.officers.map((o) => o.task)).toEqual([null, null]);
    const medic = own.someone("warmedic", 0);
    const other = own.squad([medic]);
    officerOf(other).floor = shopAt(medic);
    own.look(other);
    expect(officerOf(other).task).toBeNull();
    // That look she came out of it.
    own.look(other);
    expect(officerOf(other).task).not.toBeNull();
  });
});

describe("how the medic helps", () => {
  /** A medic, and a soldier who lies so many metres to the left of her. Their carrier is far away to the right. */
  function helps(far: number) {
    const own = start();
    const down = own.lies("soldier", -far, 0, { bruises: 60 });
    const medic = own.someone("warmedic", 0);
    const unit = own.squad([medic]);
    const kneels = () => own.flow.rescue.kneels(medic);
    return { ...own, down, medic, unit, kneels, o: officerOf(unit) };
  }

  test("she sprints there, and does nothing else meanwhile", () => {
    const { look, unit, medic, o, kneels } = helps(20);
    const { puff } = o;
    look(unit);
    expect([medic.dx < -0.99, kneels()]).toEqual([true, false]);
    expect(medic.v).toBeCloseTo(7.6, 6);
    expect(o.puff).toBeCloseTo(puff - TICK, 9);
  });

  test("with nobody to help she goes back to the car", () => {
    const { look, unit, medic, flow, down, kneels } = helps(20);
    flow.people.leave(down);
    look(unit);
    expect([medic.dx > 0.99, medic.v > 1, kneels()]).toEqual([true, true, false]);
  });

  test("she kneels within reach of an arm", () => {
    const near = (far: number) => {
      const { look, unit, kneels } = helps(far);
      look(unit);
      return kneels();
    };
    expect([1.05, 1.15].map(near)).toEqual([true, false]);
  });

  test("and from further away when something stops her, but not before she tried", () => {
    /** In her second look, when she came no further or nearly not in the first one. */
    const stuck = (far: number, v: number) => {
      const { look, unit, medic, kneels } = helps(far);
      const { x, y } = medic;
      look(unit);
      expect(kneels()).toBe(false);
      Object.assign(medic, { x, y, v });
      look(unit);
      return kneels();
    };
    expect([stuck(3.15, 0), stuck(3.25, 0)]).toEqual([true, false]);
    expect([stuck(3.15, 0.45), stuck(3.15, 0.55)]).toEqual([true, false]);
  });

  test("four seconds, with her face to who lies there, and she gets her breath back", () => {
    const { look, unit, medic, down, o, kneels } = helps(1);
    Object.assign(o, { puff: 0.5 });
    Object.assign(medic, { v: 3 });
    const { x, y } = medic;
    let looks = 0;
    while (down.hurt && looks < 100) {
      look(unit);
      looks++;
      expect([medic.x, medic.y, medic.v]).toEqual([x, y, 0]);
      expect([medic.dx, medic.dy]).toEqual([-1, 0]);
      expect(kneels()).toBe(down.hurt);
      if (looks === 2) expect(o.puff).toBeCloseTo(0.5 + 2 * 0.45 * TICK, 9);
    }
    expect(looks * TICK).toBeGreaterThan(MENDS - TICK / 2);
    expect(looks * TICK).toBeLessThan(MENDS + TICK * 1.5);
  });

  test("then that one is of her squad, with nothing left of it, and her hands are free", () => {
    const { look, unit, down, o, flow } = helps(1);
    const revive = vi.spyOn(flow.people, "revive");
    for (let k = 0; down.hurt && k < 100; k++) {
      expect(unit.officers).toHaveLength(1);
      look(unit);
    }
    expect(revive.mock.calls.map(([w]) => w === down)).toEqual([true]);
    expect([down.hurt, down.duty, down.bruises, o.task]).toEqual([false, true, 0, null]);
    expect(unit.officers.map(({ w, look }) => w === down && look === down.look)).toEqual([
      false,
      true,
    ]);
  });

  test("the next one takes her as long as the first", () => {
    const { look, unit, medic, down, lies } = helps(1);
    const second = lies("soldier", 0, 1);
    const long = (w: Walker) => {
      let looks = 0;
      for (; w.hurt && looks < 200; looks++) {
        look(unit);
        // The first one goes on with the war, and she stays where she is.
        if (!down.hurt) Object.assign(down, { x: HERE.x - 300 });
      }
      return looks;
    };
    const first = long(down);
    Object.assign(medic, { x: HERE.x, y: HERE.y });
    expect(long(second)).toBe(first);
  });

  test("who is thrown down herself helps nobody until she is up again", () => {
    const { look, unit, medic, o, kneels } = helps(1);
    Object.assign(medic, { state: "fly" });
    look(unit);
    expect([o.task, kneels()]).toEqual([null, false]);
    Object.assign(medic, { state: "work" });
    look(unit);
    const { mends } = o;
    expect(kneels()).toBe(true);
    expect(mends).toBeCloseTo(MENDS - TICK, 9);
    Object.assign(medic, { state: "fly" });
    look(unit);
    expect(o.mends).toBe(mends);
  });

  test("she stands up when who lies there is somewhere else", () => {
    const { look, unit, down, kneels } = helps(1);
    look(unit);
    expect(kneels()).toBe(true);
    Object.assign(down, { x: HERE.x - 20 });
    look(unit);
    expect(kneels()).toBe(false);
  });
});

describe("a rocket launcher", () => {
  const kindsOf = (unit: Patrol) => unit.officers.map((o) => o.look.kind.name);
  const ROCKETS = "rocketeer";

  test("one rifle of a squad takes it for who sits in a tank, by the dice, and sits there with it", () => {
    const own = start();
    own.seat(TANK);
    const unit = own.aboard(CARRIER, SQUAD, -60);
    Object.assign(officerOf(unit), { aims: 1, warned: true });
    const throws = policeOf(own.town).dice();
    own.look(unit);
    expect(kindsOf(unit)).toEqual([ROCKETS, ...SQUAD.slice(1)]);
    const { look, aims, warned } = officerOf(unit);
    expect(look).toEqual(lookOf(CREW.rocketeer, Math.floor(throws * 1e6)));
    expect([aims, warned]).toEqual([0, false]);
    expect(unit.car?.aboard).toEqual(unit.officers.map((o) => o.look));
    // That is enough.
    own.look(unit);
    expect(kindsOf(unit)).toEqual([ROCKETS, ...SQUAD.slice(1)]);
  });

  test("also for who rides along in one", () => {
    const own = start();
    const tank = own.seat(TANK);
    Object.assign(own.hero, { car: null, rides: tank });
    const unit = own.aboard(CARRIER, SQUAD, -60);
    own.look(unit);
    expect(kindsOf(unit)).toContain(ROCKETS);
  });

  test("nobody does for another car, on foot, for nobody, in a tank of their own, or of the police", () => {
    const takes = (sits: string | null, does: (unit: Patrol) => void = () => {}) => {
      const own = start();
      if (sits) own.seat(sits);
      const unit = own.aboard(CARRIER, SQUAD, -60);
      does(unit);
      own.look(unit);
      return kindsOf(unit).includes(ROCKETS);
    };
    expect(takes(TANK)).toBe(true);
    expect([takes("merrow"), takes(CARRIER), takes(null)]).toEqual([false, false, false]);
    expect(takes(TANK, (unit) => unit.done())).toBe(false);
    expect(takes(TANK, (unit) => Object.assign(unit, { tank: true }))).toBe(false);
    expect(takes(TANK, (unit) => Object.assign(unit, { army: false }))).toBe(false);
  });

  /** Somebody of a squad who stands guard on their own spot, so nothing else moves them in that look. */
  const onStreet = (own: Own, all: readonly Walker[]) => {
    const unit = own.squad(all);
    const [{ x, y }] = all as [Walker];
    unit.post = { x, y, dir: 0 };
    return unit;
  };

  test("on the street it is somebody new on the same spot, as tired and as hurt as before", () => {
    const own = start();
    own.seat(TANK);
    const w = own.someone("soldier", -30, 3, { bruises: 12, steps: 40, low: 0.25 });
    const { x, y } = w;
    const unit = onStreet(own, [w]);
    const join = vi.spyOn(own.flow.people, "join");
    own.look(unit);
    const next = officerOf(unit).w;
    if (!next) throw new Error("nobody there");
    expect(next === w).toBe(false);
    expect(own.flow.people.walkers.map((o) => o === next)).toEqual([true]);
    expect(next.kind.name).toBe(ROCKETS);
    expect(next.look).toBe(officerOf(unit).look);
    expect(next).toMatchObject({ x, y, bruises: 12, steps: 40, low: 0.25, duty: true });
    // On a long bridge the pavement is far away.
    expect(join.mock.calls.map(([, , , id, far]) => [id, far])).toEqual([[undefined, 900]]);
  });

  test("when there is no pavement at all they stay who they are, and try again", () => {
    const own = start();
    own.seat(TANK);
    const w = own.someone("soldier", -30);
    const unit = onStreet(own, [w]);
    const { look } = officerOf(unit);
    const join = vi.spyOn(own.flow.people, "join").mockReturnValue(null);
    own.look(unit);
    expect([officerOf(unit).w === w, officerOf(unit).look === look]).toEqual([true, true]);
    expect(own.flow.people.walkers.includes(w)).toBe(true);
    join.mockRestore();
    own.look(unit);
    expect(officerOf(unit).look.kind.name).toBe(ROCKETS);
  });

  test("not who has another weapon, is thrown down, or is in a shop: the first rifle after those", () => {
    const own = start();
    own.seat(TANK);
    const all = [
      own.someone("sharpshooter", -30),
      own.someone("soldier", -30, 2, { state: "fly" }),
      own.someone("soldier", -30, 4, { dazed: true }),
      own.someone("soldier", -30, 6),
      own.someone("soldier", -30, 8),
      own.someone("soldier", -30, 10),
    ];
    const unit = onStreet(own, all);
    const inside = all[3] as Walker;
    officerOf(unit, 3).floor = shopAt(inside);
    own.look(unit);
    expect(kindsOf(unit)).toEqual([
      ...["sharpshooter", "soldier", "soldier", "soldier", ROCKETS, "soldier"],
    ]);
  });

  test("nobody at all when none of them can, and who still sits in the car can", () => {
    const own = start();
    own.seat(TANK);
    const unit = onStreet(own, [own.someone("warmedic", -30), own.someone("sharpshooter", -30, 2)]);
    own.look(unit);
    expect(kindsOf(unit)).toEqual(["warmedic", "sharpshooter"]);
    const look = lookOf(CREW.soldier, 77);
    unit.enlist(look, null as never);
    own.look(unit);
    expect(kindsOf(unit)).toEqual(["warmedic", "sharpshooter", ROCKETS]);
    expect(unit.car?.aboard).toEqual([officerOf(unit, 2).look]);
  });

  test("not while they have to come to their senses, and then they do", () => {
    const own = start();
    own.seat(TANK);
    const unit = own.aboard(CARRIER, SQUAD, -60);
    Object.assign(unit, { dazed: own.town.now + TICK * 1.5 });
    own.look(unit);
    expect(kindsOf(unit)).not.toContain(ROCKETS);
    own.look(unit);
    expect(kindsOf(unit)).toContain(ROCKETS);
  });

  test("nobody throws the dice for it when nobody can take one", () => {
    const own = start();
    own.seat(TANK);
    const unit = onStreet(own, [own.someone("warmedic", -30), own.someone("sharpshooter", -30, 2)]);
    const dice = vi.spyOn(own.police, "dice");
    own.look(unit);
    expect(dice).not.toHaveBeenCalled();
    unit.enlist(lookOf(CREW.soldier, 77), null as never);
    own.look(unit);
    expect(dice).toHaveBeenCalledTimes(1);
  });

  test("also in the look in which nobody wants that one any more", () => {
    const own = start();
    own.seat(TANK);
    const unit = own.aboard(CARRIER, SQUAD, -60);
    Object.assign(own.file, { heat: 0 });
    own.look(unit);
    expect(unit.file).toBeNull();
    expect(kindsOf(unit)).toContain(ROCKETS);
  });
});

describe("how a tank drives", () => {
  /** A tank so many metres to the left of who plays, that drives `v` metres a second to the right. They are seen. */
  function tankAt(far: number, v = 0) {
    const own = start();
    const unit = own.aboard(TANK, ["soldier", "soldier"], -far);
    const car = unit.car as Loose;
    Object.assign(car, { vx: v });
    Object.assign(own.file, { seen: true, hidden: 0 });
    // An empty road: what they go round is another thing.
    vi.spyOn(own.town, "around").mockReturnValue(null);
    const clear = vi.spyOn(own.police, "clear").mockReturnValue(true);
    const gun = vi.spyOn(unit["turret"], "tick").mockImplementation(() => {});
    return { ...own, unit, car, clear, gun };
  }
  /**
   * How fast it wants to go: with a bit more than that it brakes, and how much says it exactly. `theirs`: in a car that drives so fast.
   */
  const wants = (far: number, v: number, theirs?: number) => {
    const own = tankAt(far, v);
    if (theirs !== undefined) Object.assign(own.seat("merrow"), { vx: theirs });
    own.look(own.unit);
    return v - own.unit.wish.brake * 5;
  };

  test("it comes as close as 27 metres, slower and slower", () => {
    expect(wants(30, 9)).toBeCloseTo(Math.sqrt(14 * 3), 6);
    expect(wants(28, 6)).toBeCloseTo(Math.sqrt(14), 6);
    expect(wants(100, 15)).toBeCloseTo(13, 6);
    // Closer than that it stops: all of the brake, and none when it stands.
    for (const far of [26.9, 20, 10]) {
      const { unit, look } = tankAt(far, 3);
      look(unit);
      expect(unit.wish).toEqual({ ...HANDS_OFF, brake: 1 });
    }
    const { unit, look } = tankAt(20);
    look(unit);
    expect(unit.wish).toEqual(HANDS_OFF);
  });

  test("it follows who drives away as fast as they go, until it is right behind them", () => {
    expect(wants(20, 10, 8)).toBeCloseTo(8, 6);
    expect(wants(14, 10, 8)).toBeCloseTo(8, 6);
    expect(wants(20, 6, 3.5)).toBeCloseTo(3.5, 6);
    expect(wants(20, 15, 30)).toBeCloseTo(13, 6);
    for (const [far, theirs] of [
      [13, 8],
      [20, 2.5],
    ] as const) {
      const own = tankAt(far, 3);
      Object.assign(own.seat("merrow"), { vx: theirs });
      own.look(own.unit);
      expect(own.unit.wish, `${far} metres`).toEqual({ ...HANDS_OFF, brake: 1 });
    }
  });

  test("it steers to where they are", () => {
    const turns = (y: number) => {
      const own = tankAt(60, 5);
      Object.assign(own.hero, { y: HERE.y + y });
      own.look(own.unit);
      return Math.sign(own.unit.wish.turn);
    };
    expect([turns(20), turns(-20)]).toEqual([1, -1]);
  });

  test("when it does not get any further it backs away for a moment, and turns the other way", () => {
    for (const side of [20, -20]) {
      const { unit, look, hero } = tankAt(60);
      Object.assign(hero, { y: HERE.y + side });
      const goesOn = () => unit.wish.brake === 0;
      let looks = 0;
      do {
        look(unit);
        looks++;
      } while (goesOn() && looks < 50);
      // Nine tenths of a second of gas, and then it gives up.
      expect(looks * TICK).toBeGreaterThan(0.9);
      expect(looks * TICK).toBeLessThan(1.3);
      expect(unit.wish).toEqual({ ...HANDS_OFF, brake: 1, turn: -Math.sign(side) });
      for (looks = 0; !goesOn() && looks < 50; looks++) look(unit);
      expect(looks).toBeGreaterThan(10);
      expect(unit.wish.gas).toBe(1);
    }
  });

  test("its gun hears whom it sees, or only where they were", () => {
    const hears = (does: (own: ReturnType<typeof tankAt>) => void) => {
      const own = tankAt(30);
      does(own);
      own.look(own.unit);
      const { car, me, hero, file, gun } = own;
      const theirs = hero.car ? { theirs: hero.car } : {};
      return asked(gun, { car, me, ...theirs, hero, last: file.last });
    };
    expect(hears(() => {})).toEqual([["car", "me", "hero", "last"]]);
    expect(hears(({ seat }) => void seat("merrow"))).toEqual([["car", "me", "theirs", "last"]]);
    const nobody = [["car", null, null, "last"]];
    expect(hears(({ file }) => Object.assign(file, { seen: false }))).toEqual(nobody);
    const rides = ({ me }: Pick<Own, "me">) =>
      void vi.spyOn(me, "away", "get").mockReturnValue(true);
    expect(hears(rides)).toEqual(nobody);
    expect(hears(({ clear }) => clear.mockReturnValue(false))).toEqual(nobody);
  });

  test("out of sight it drives on to where it saw them last, and waits there from where it can see that spot", () => {
    const does = (far: number, v: number, isClear = true) => {
      const own = tankAt(far, v);
      Object.assign(own.file, { seen: false });
      own.clear.mockReturnValue(isClear);
      own.look(own.unit);
      return own.unit.wish;
    };
    expect(does(13, 3)).toEqual({ ...HANDS_OFF, brake: 1 });
    expect(does(13, 0.8)).toEqual({ ...HANDS_OFF, brake: 1 });
    expect(does(13, 0.6)).toEqual(HANDS_OFF);
    expect(does(14, 0).gas).toBe(1);
    expect(does(13, 0, false).gas).toBe(1);
  });

  test("who it sees again it goes straight at, and not along the road it took", () => {
    const own = tankAt(60);
    Object.assign(own.file, { seen: false });
    own.look(own.unit);
    own.town.now += 2;
    own.look(own.unit);
    expect(own.unit["way"] === null).toBe(false);
    Object.assign(own.file, { seen: true });
    own.look(own.unit);
    expect(own.unit["way"] === null).toBe(true);
  });

  test("with nothing to do any more its gun goes back to the front", () => {
    const own = tankAt(30);
    own.unit.done();
    own.look(own.unit);
    expect(asked(own.gun, { car: own.car })).toEqual([["car", null, null]]);
  });

  test("its crew stays in it, also before the door of a shop that they saw somebody go into", () => {
    const own = tankAt(30);
    const { x, y } = own.car;
    const door = { in: { x: x + 6, y }, out: { x: x + 4, y } };
    Object.assign(own.file, { inside: { id: 7, door: () => door } as unknown as Premises });
    const room = vi.spyOn(own.police, "hasRoom").mockReturnValue(true);
    own.look(own.unit);
    expect(own.unit.officers.map(({ w }) => w)).toEqual([null, null]);
    expect(own.gun).toHaveBeenCalledTimes(1);
    // A squad gets out there and goes in.
    const carrier = own.aboard(CARRIER, SQUAD, -30);
    own.look(carrier);
    expect(room).toHaveBeenCalled();
    expect(carrier.onStreet).toHaveLength(SQUAD.length);
  });

  test("no other car of theirs moves a gun, whatever it does", () => {
    const own = start();
    const unit = own.aboard(CARRIER, SQUAD, -60);
    const gun = vi.spyOn(unit["turret"], "tick");
    own.look(unit);
    unit.done();
    own.look(unit);
    expect(gun).not.toHaveBeenCalled();
  });
});

describe("a war", () => {
  const WAIT = FORCES.normal.wait;

  test("begins with a carrier after a moment and a tank after 25 seconds, also on a beat where the police come later", () => {
    const own = start();
    const { me, police } = own;
    Object.assign(police, { beat: () => ({ ...QUIET_BEAT, wait: 3 }) });
    const begins = (before: number) => {
      police.forgives(me);
      if (before > 0) police.accuse(me, before);
      Object.assign(police.fileOf(me), { tanks: 2, tank: 0, next: 0 });
      police.accuse(me, ARMY);
      const { tanks, tank, next } = police.fileOf(me);
      return [tanks, tank - police.now, next - police.now];
    };
    for (const before of [0, ALL_OUT]) {
      const [tanks, tank, next] = begins(before);
      expect(tanks).toBe(0);
      expect(tank).toBeCloseTo(25, 9);
      expect(next).toBeCloseTo(WAIT, 9);
    }
  });

  test("does not begin again with whatever else they do in it, and at heat 5 there is none", () => {
    const own = start();
    const { me, police } = own;
    const mine = { tanks: 2, tank: 7, next: 8 };
    Object.assign(police.fileOf(me), mine);
    police.accuse(me, ARMY);
    expect(police.fileOf(me)).toMatchObject(mine);
    police.forgives(me);
    police.accuse(me, 4);
    Object.assign(police.fileOf(me), mine);
    police.accuse(me, ALL_OUT);
    expect(police.fileOf(me)).toMatchObject(mine);
  });

  test("is over when who it was about leaves the game", () => {
    const { hero, police, flow, town, file } = start();
    const here = () => flow.rescue.avoids({ x: hero.x, y: hero.y } as Walker);
    Object.assign(file, { hidden: 0 });
    police.tick();
    expect(here()).toBe(true);
    town.guests.length = 0;
    police.tick();
    expect(here()).toBe(false);
  });

  test("is where no ambulance goes: 120 metres round everybody at heat 6, and nowhere else", () => {
    const own = start();
    const { me, hero, police, flow, town } = own;
    const at = (x: number) => flow.rescue.avoids({ x: hero.x + x, y: hero.y } as Walker);
    expect([0, 119, -119, 121].map(at)).toEqual([true, true, true, false]);
    const other = { hero: { ...hero, x: hero.x + 1000 }, gone: false } as unknown as Guest;
    town.guests.push(other);
    police.accuse(other, ALL_OUT);
    expect(at(1000)).toBe(false);
    police.accuse(other, ARMY);
    expect([0, 1000, 500].map(at)).toEqual([true, true, false]);
    police.forgives(me);
    expect([0, 1000].map(at)).toEqual([false, true]);
    const nobody: File[] = [];
    for (const who of [me, other]) {
      police.forgives(who);
      nobody.push(police.fileOf(who));
    }
    expect(nobody.map(({ heat }) => heat)).toEqual([0, 0]);
    expect([0, 1000].map(at)).toEqual([false, false]);
  });
});

test("the army knows its own cars without the list of them, and that one says the same of everything that drives", () => {
  const ours = FLEET.map(({ name }) => name).filter(isOurs);
  expect(ours.sort()).toEqual([CARRIER, TANK]);
  for (const name of [...FLEET.map((v) => v.name), undefined, "", "constructor"]) {
    expect(isOurs(name), name).toBe(ofArmy(name));
  }
});
