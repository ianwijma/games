/**
 * What the police want somebody for, one moment at a time: what counts as seen, what makes it worse, who calls them about it and how long that
 * takes, and who comes out of a station after somebody. How it looks from the street is in `police.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { hash, unit } from "../../map/num";
import { defaults } from "../../map/settings";
import { CREW, lookOf } from "../../people/folk";
import type { Hero } from "../../play/guest";
import { ALL_OUT, ARMY, CRIMES, type Crime, FORCES, ONCE, WAR, WORSE } from "../../play/law";
import { TICK } from "../../play/patroltick";
import { type Looks, type Player, policeLooks } from "../../play/testlooks";
import { PLAIN, testSpot } from "../../play/testspot";
import type { Walker } from "../../traffic/walker";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const start = policeLooks(city, HERE);
const WEST = { dx: -1 };
const SHOP = 5_000_000;
const ALL = Object.keys(CRIMES) as Crime[];

/** Somebody who does this in front of an officer, and how much they are wanted for it. */
function wanted(
  what: Crime,
  puts: (own: Looks) => void = ({ officer }) => void officer(20, 0, WEST),
  is: Partial<Player> = {},
  at = 0,
  victim: Walker | null = null,
) {
  const own = start();
  const who = own.player(0, 0, is);
  puts(own);
  own.police.crime(who, what, HERE.x + at, HERE.y, victim);
  return own.police.fileOf(who).heat;
}

describe("what somebody does before their eyes", () => {
  test("every thing has its own heat, and what is loud they also see behind them", () => {
    const behind = (own: Looks) => void own.officer(20, 0);
    for (const what of ALL) {
      expect(wanted(what)).toBe(CRIMES[what].heat);
      expect(wanted(what, behind)).toBe(CRIMES[what].loud ? CRIMES[what].heat : 0);
      expect(wanted(what, () => {})).toBe(0);
    }
  });
  test("it is enough when they see who did it, or where", () => {
    // Fifteen metres behind the one who looks, or four hundred away from it.
    expect(wanted("blow", ({ officer }) => void officer(15, 0), {}, 40)).toBe(1);
    expect(wanted("blow", undefined, {}, 400)).toBe(1);
    expect(wanted("blow", ({ officer }) => void officer(15, 0), {}, 400)).toBe(0);
    const at = (x: number) => wanted("blow", ({ officer }) => void officer(15, 0), {}, 15 + x);
    expect([at(31.9), at(32.1)]).toEqual([1, 0]);
  });
  test("one of them who sees it is enough, whoever that is", () => {
    const both = (own: Looks) => [own.officer(20), own.officer(21, 0, WEST)];
    expect(wanted("blow", (own) => void both(own))).toBe(1);
  });
  test("not in a world without police, nor of who is one of them or sits in their car, and of nobody they want nobody", () => {
    expect(wanted("shots", undefined, { police: true })).toBe(0);
    expect(
      wanted("shots", (own) => {
        own.officer(20, 0, WEST);
        const [who] = own.town.guests;
        if (who?.law) who.law.cuffs = true;
      }),
    ).toBe(0);
    const off = (own: Looks) => {
      own.officer(20, 0, WEST);
      own.police.strength = "off";
    };
    expect(wanted("shots", off)).toBe(0);
    const own = start();
    own.officer(20, 0, WEST);
    own.police.crime(null, "shots", HERE.x, HERE.y);
    expect(own.police.files.size).toBe(0);
  });
  test("what happens in a shop stays there, but for who shoots out of it or hits somebody on the street", () => {
    const inside = { shop: SHOP, away: true };
    const victim = (indoors: object | null) => ({ indoors }) as unknown as Walker;
    expect(wanted("shots", undefined, inside)).toBe(0);
    expect(wanted("blow", undefined, inside, 0, victim({ id: SHOP }))).toBe(0);
    expect(wanted("blow", undefined, inside, 0, victim(null))).toBe(1);
    const shoots = (ago: number) => (own: Looks) => {
      own.shop(SHOP);
      own.officer(20, 0, WEST);
      const [who] = own.town.guests;
      if (who) own.police.bares(who);
      own.town.now += ago;
    };
    expect(wanted("shots", shoots(5.9), inside)).toBe(2);
    expect(wanted("shots", shoots(6.1), inside)).toBe(0);
  });
});

describe("one thing, or more", () => {
  /** Somebody who does one thing after the other, so many seconds after the last one. */
  const does = (...all: readonly (readonly [Crime, number])[]) => {
    const own = start();
    const who = own.player();
    own.officer(20, 0, WEST);
    const file = own.police.fileOf(who);
    for (const [what, after] of all) {
      own.town.now += after;
      own.police.crime(who, what, HERE.x, HERE.y);
    }
    return [file.heat, file.more];
  };
  test("a whole burst is one thing, however long it goes on", () => {
    expect(does(["shots", 0])).toEqual([2, 0]);
    expect(does(["shots", 0], ["shots", ONCE - 0.01])).toEqual([2, 0]);
    expect(does(["shots", 0], ["shots", ONCE + 0.01])).toEqual([2, 1]);
    expect(does(["shots", 0], ["shots", 2], ["shots", 2], ["shots", 2])).toEqual([2, 0]);
    expect(does(["blow", 0], ["jacking", 0.1])).toEqual([1, 1]);
  });
  test("three more that are as bad make it worse, but nothing that is less bad", () => {
    const four = [0, 3, 3, 3].map((after) => ["blow", after] as const);
    expect(does(...four.slice(1))).toEqual([1, 2]);
    expect(does(...four)).toEqual([2, 0]);
    expect(does(["shots", 0], ["blow", 3], ["wreck", 3], ["jacking", 3])).toEqual([2, 0]);
  });
  test("what nobody saw does not make the next one the same burst", () => {
    const own = start();
    const who = own.player();
    own.police.accuse(who, 2);
    own.police.crime(who, "shots", HERE.x, HERE.y);
    own.officer(20, 0, WEST);
    own.town.now += 1;
    own.police.crime(who, "shots", HERE.x, HERE.y);
    expect(own.police.fileOf(who).more).toBe(1);
  });
  test("when they forgave it in between it counts again at once", () => {
    const own = start();
    const who = own.player();
    own.officer(20, 0, WEST);
    own.police.crime(who, "shots", HERE.x, HERE.y);
    own.police.forgives(who);
    own.police.crime(who, "shots", HERE.x, HERE.y);
    expect(own.police.fileOf(who).heat).toBe(2);
  });
});

describe("how badly they want somebody", () => {
  const at = (heat: number) => {
    const own = start();
    const who = own.player();
    if (heat > 0) own.police.accuse(who, heat);
    return { ...own, who, file: own.police.fileOf(who) };
  };
  test("of somebody who did nothing they know nothing, but where that one is", () => {
    const own = start();
    const who = own.player(0, 0, { shop: SHOP }, { h: 0.5 });
    const file = own.police.fileOf(who);
    expect(own.police.fileOf(who) === file).toBe(true);
    const { who: whose, ...rest } = file;
    expect(whose === who).toBe(true);
    expect(rest).toEqual({
      ...{ heat: 0, more: 0, angry: 0, lasts: 0, seen: false, hidden: 0, circle: null, grip: 0 },
      last: { x: HERE.x, y: HERE.y, h: 0.5, vx: 0, vy: 0 },
      ...{ shop: SHOP, inside: null, went: false, bare: Number.NEGATIVE_INFINITY, bin: "out" },
      ...{ crumbs: [], made: 0, car: null, looks: false },
      ...{ next: 0, tanks: 0, tank: 0, strip: 0, ram: 0, rammer: null, guns: new Map() },
      ...{ did: new Map(), quiet: 0 },
    });
  });
  test("never less than before, and at most six", () => {
    const own = at(4);
    own.police.accuse(own.who, 2);
    expect([own.file.heat, own.file.more]).toEqual([4, 0]);
    own.police.accuse(own.who, 9);
    expect(own.file.heat).toBe(6);
  });
  test("the first time the next car waits a moment, and an old trail is of no use", () => {
    const own = at(0);
    Object.assign(own.file, { crumbs: [{ x: 0, y: 0, n: 1 }], more: 2, next: 0 });
    own.police.accuse(own.who, 1);
    expect(own.file.next).toBeCloseTo(own.town.now + FORCES.normal.wait, 9);
    expect([own.file.more, own.file.crumbs.length]).toEqual([0, 1]);
    expect(own.file.crumbs[0]).toMatchObject({ x: HERE.x, y: HERE.y });
    own.town.now += 1;
    const { next } = own.file;
    own.police.accuse(own.who, 3);
    expect(own.file.next).toBe(next);
  });
  test("in the crowd downtown two more are enough, and the first car comes sooner", () => {
    const own = at(0);
    Object.assign(own.police, { beat: () => ({ calls: 1, wait: 0.5, again: 2 }) });
    for (const more of [0, 1, 2]) {
      own.police.accuse(own.who, 1);
      expect(own.file.heat).toBe(more < 2 ? 1 : 2);
    }
    expect(own.file.next).toBeCloseTo(own.town.now + FORCES.normal.wait / 2, 9);
  });
  test("the part of the city is that of where they are, and for a call that of where it happened", () => {
    const own = start();
    Reflect.deleteProperty(own.police, "beat");
    const asked = vi.spyOn(own.flow.finder, "zoneAt").mockReturnValue("suburbs");
    const who = own.player();
    own.police.fileOf(who).last.x += 500;
    own.police.accuse(who, 1);
    own.police.crime(who, "blow", HERE.x + 300, HERE.y);
    expect(asked.mock.calls).toEqual([
      [HERE.x, HERE.y],
      [HERE.x + 300, HERE.y],
    ]);
  });
  test("at heat 3 and more the same thing once more does not make it worse", () => {
    const own = at(WAR);
    for (let k = 0; k < 9; k++) own.police.accuse(own.who, WAR);
    expect([own.file.heat, own.file.more]).toEqual([WAR, 0]);
  });
  test("what it cost them starts again with every heat, and not in between", () => {
    const own = at(4);
    Object.assign(own.file, { more: 1, angry: 2, lasts: 5 });
    own.police.accuse(own.who, 4);
    expect(own.file).toMatchObject({ angry: 2, lasts: 5, more: 1 });
    own.police.accuse(own.who, 5);
    expect(own.file).toMatchObject({ angry: 0, lasts: 0, more: 0 });
  });
  test("spikes come eight seconds after heat 3 begins, and the army begins with heat 6: each once", () => {
    const own = at(2);
    const begins = vi.spyOn(own.police.army, "begins");
    expect(own.file.strip).toBe(0);
    own.police.accuse(own.who, WAR);
    expect(own.file.strip).toBeCloseTo(own.town.now + 8, 9);
    own.file.strip = 1;
    own.police.accuse(own.who, ALL_OUT);
    expect([own.file.strip, begins.mock.calls.length]).toEqual([1, 0]);
    own.police.accuse(own.who, ARMY);
    own.police.accuse(own.who, ARMY);
    expect(begins.mock.calls.map(([file, wait]) => [file === own.file, wait])).toEqual([
      [true, FORCES.normal.wait],
    ]);
  });
  test("not of who is one of them, or sits in the back of their car", () => {
    for (const does of ["accuse", "provoked", "enraged"] as const) {
      const own = start();
      const officer = own.player(0, 0, { police: true });
      const caught = own.player();
      caught.law.cuffs = true;
      for (const who of [officer, caught]) own.police[does](who, 2 as never);
      expect([own.police.files.has(officer), own.police.fileOf(caught).heat]).toEqual([false, 0]);
    }
    const own = start();
    own.police.provoked(null);
    own.police.enraged(null);
    expect(own.police.files.size).toBe(0);
  });

  test("who hits one of them gets heat 2 at least, and the car that was hit knows who it was", () => {
    const own = at(0);
    const [near, other] = [own.patrol(-30), own.patrol(-50)];
    own.police.provoked(own.who, near.car);
    expect([own.file.heat, near.foe === own.who, other.foe]).toEqual([2, true, null]);
    // Who lost their car has nothing to do with somebody who is hit on foot.
    other.car = null;
    for (let k = 0; k < 9; k++) own.police.provoked(own.who);
    expect([own.file.heat, own.file.more, other.foe]).toEqual([2, 0, null]);
    const second = at(1);
    second.police.provoked(second.who, second.car("merrow", 5));
    expect(second.file.heat).toBe(2);
  });
  test("who costs them a car or an officer gets one more: at once below heat 3, and then only after a few", () => {
    const costs = (heat: number) => {
      const own = at(heat);
      let many = 0;
      do own.police.enraged(own.who);
      while (++many < 20 && own.file.heat === heat);
      return [own.file.heat, many];
    };
    expect([0, 1, 2].map(costs)).toEqual([
      [2, 1],
      [2, 1],
      [3, 1],
    ]);
    expect([3, 4, 5].map(costs)).toEqual([3, 4, 5].map((heat) => [heat + 1, WORSE[heat]]));
    expect(costs(6)).toEqual([6, 20]);
  });
  test("who picks up the bag of somebody they want gets one more, but never the army for it", () => {
    const gets = (heat: number) => {
      const own = at(heat);
      own.police.handed(own.who);
      return own.file.heat;
    };
    expect([0, 1, 4, 5, 6].map(gets)).toEqual([1, 2, 5, 5, 6]);
  });
  test("another colour or other clothes help, unless one of them looks at it right now", () => {
    const own = at(1);
    const [car, other] = [own.car("merrow", 0), own.car("merrow", 9)];
    for (const one of [car, other]) own.police["known"].set(one, 1e9);
    own.police["faces"].set(own.who, 1e9);
    const seen = (is: boolean) => Object.assign(own.file, { car, looks: true, seen: is });
    seen(true);
    own.police.forgets(car);
    own.police.forgetsLooks(own.who);
    expect([own.file.car === car, own.file.looks]).toEqual([true, true]);
    expect([...own.police["known"].keys()].map((c) => c === other)).toEqual([true]);
    expect(own.police["faces"].size).toBe(0);
    seen(false);
    own.police.forgets(other);
    expect(own.file.car === car).toBe(true);
    own.police.forgets(car);
    own.police.forgetsLooks(own.who);
    expect([own.file.car, own.file.looks]).toEqual([null, false]);
  });
  test("another colour counts for everybody who sat in it", () => {
    const own = start();
    const car = own.car("merrow", 0);
    const files = [own.player(), own.player(1)].map((who) => own.police.fileOf(who));
    for (const file of files) file.car = car;
    own.police.forgets(car);
    expect(files.map((file) => file.car)).toEqual([null, null]);
  });
});

describe("who calls them", () => {
  /** What somebody did where nobody of the police saw it, and people on the street who did. `dice`: what the police throw. */
  const saw = (
    puts: (own: Looks) => readonly Walker[],
    {
      what = "blow" as Crime,
      dice = [0, 0] as readonly number[],
      is = {} as Partial<Player>,
      before = (_: Looks, _who: Player) => {},
      at = 0,
    } = {},
  ) => {
    const own = start();
    const who = own.player(0, 0, is);
    const all = puts(own);
    const throws = vi.spyOn(own.police, "dice");
    for (const much of dice) throws.mockReturnValueOnce(much);
    before(own, who);
    own.police.crime(who, what, HERE.x + at, HERE.y, all.find((w) => w.hangs) ?? null);
    const call = own.police["calls"].find((c) => c.about === who);
    return { ...own, who, all, call, by: call ? all.indexOf(call.w) : -1, throws };
  };
  const passers = (...at: readonly number[]) =>
    ((own) => at.map((x) => own.someone(x, 0, { state: "stand" }, "driver"))) as (
      own: Looks,
    ) => Walker[];

  test("half of the time somebody does, one of the four who stood closest", () => {
    expect(saw(passers(9), { dice: [0.49, 0] }).by).toBe(0);
    expect(saw(passers(9), { dice: [0.5, 0] }).by).toBe(-1);
    const five = [20, 5, -12, 8, -16];
    expect([0, 0.26, 0.51, 0.99].map((d) => saw(passers(...five), { dice: [0, d] }).by)).toEqual([
      ...[1, 3, 2, 4],
    ]);
    expect(saw(passers()).police["calls"]).toEqual([]);
  });
  test("but not about one of the police, or who sits in the back of their car", () => {
    expect(saw(passers(9), { is: { police: true } }).by).toBe(-1);
    const caught = (_: Looks, who: Player) => {
      who.law.cuffs = true;
    };
    expect(saw(passers(9), { before: caught }).by).toBe(-1);
  });
  test("for what nobody calls about nothing is thrown, and the next thing still counts", () => {
    const { throws, police, who } = saw(passers(9), { what: "theft" });
    expect([throws.mock.calls.length, police.fileOf(who).quiet]).toEqual([0, 0]);
  });
  test("more often in the crowd, and always about who walks around with too much cash, in less time", () => {
    const crowd = (calls: number) => (own: Looks) =>
      void Object.assign(own.police, { beat: () => ({ calls, wait: 1, again: 3 }) });
    expect(saw(passers(9), { dice: [0.74, 0], before: crowd(1.5) }).by).toBe(0);
    expect(saw(passers(9), { dice: [0.76, 0], before: crowd(1.5) }).by).toBe(-1);
    const rich = saw(passers(9), { dice: [0.99, 0], is: { flashy: true } });
    expect([rich.by, rich.call?.long]).toEqual([0, 2]);
    expect(saw(passers(9)).call).toMatchObject({ long: 3, t: 0, heavy: false, x: HERE.x });
    expect(saw(passers(9), { what: "shots" }).call?.heavy).toBe(true);
  });
  test("from as far as what it was: a shot further than a blow, and nobody for a parked car", () => {
    for (const what of ALL) {
      const { call } = CRIMES[what];
      if (call > 0) expect(saw(passers(call - 0.5), { what }).by).toBe(0);
      expect(saw(passers(call + 0.5), { what }).by).toBe(-1);
      // From where it happened, and not from who did it.
      if (call > 0) expect(saw(passers(call + 10), { what, at: 11 }).by).toBe(0);
    }
  });
  test("not whom it happened to, an officer, who is hurt or busy with something else, or who sees nothing", () => {
    const one = (is: Partial<Walker>, kind: Parameters<Looks["someone"]>[3] = "driver") =>
      saw((own) => [own.someone(9, 0, { state: "stand", ...is }, kind)]).by;
    expect(one({})).toBe(0);
    // `hangs` marks the victim for this test alone.
    expect(one({ hangs: true })).toBe(-1);
    expect([one({ duty: true }), one({ hurt: true }), one({ foe: {} as never })]).toEqual([
      ...[-1, -1, -1],
    ]);
    for (const state of ["fly", "lie", "work", "fight", "call"] as const) {
      expect(one({ state })).toBe(-1);
    }
    for (const state of ["walk", "flee", "dodge", "wait", "cross", "back"] as const) {
      expect(one({ state })).toBe(0);
    }
    const blind = (own: Looks) => {
      const w = own.someone(9, 0, { state: "stand" }, "driver");
      for (const name of ["cane", "statue"]) {
        Object.assign(w, { look: { ...w.look, kind: { ...w.look.kind, name } } });
        own.police.crime(own.town.guests[0] ?? null, "blow", HERE.x, HERE.y);
        own.police.fileOf(own.town.guests[0] as Player).quiet = 0;
      }
      return [w];
    };
    expect(saw(blind).by).toBe(-1);
    const behindWall = (own: Looks) => void vi.spyOn(own.police, "clear").mockReturnValue(false);
    expect(saw(passers(9), { before: behindWall }).by).toBe(-1);
  });
  test("not again within six seconds, whether somebody called then or not", () => {
    const again = (seconds: number) => {
      const own = saw(passers(9), { dice: [0.9] });
      own.town.now += seconds;
      own.throws.mockReturnValueOnce(0).mockReturnValueOnce(0);
      own.police.crime(own.who, "blow", HERE.x, HERE.y);
      return own.police["calls"].length;
    };
    expect([again(5.9), again(6.1)]).toEqual([0, 1]);
  });
  test("not when somebody calls about them already, or the police are on their way there", () => {
    const calls = (own: Looks, who: Player) => {
      own.police.ranOut(who, own.someone(-20, 0, {}, "driver"), HERE.x, HERE.y);
      own.police.fileOf(who).quiet = 0;
    };
    const again = saw(passers(9), { before: calls });
    expect(again.police["calls"]).toHaveLength(1);
    // Whether somebody does is thrown for all the same.
    expect(again.throws).toHaveBeenCalledTimes(1);
    const other = (own: Looks) => {
      own.police.ranOut(own.player(90), own.someone(-20, 0, {}, "driver"), HERE.x, HERE.y);
    };
    expect(saw(passers(9), { before: other }).by).toBe(0);
    const told = (x: number) => (own: Looks) =>
      own.police.reported({ x: HERE.x + x, y: HERE.y }, false);
    expect([69, 71].map((x) => saw(passers(9), { before: told(x) }).by)).toEqual([-1, 0]);
    const comes = (x: number) => (own: Looks) =>
      own.patrol(-400).look({ x: HERE.x + x, y: HERE.y });
    expect([69, 71].map((x) => saw(passers(9), { before: comes(x) }).by)).toEqual([-1, 0]);
  });
  test("when it was loud, two officers on their round who hear it go and look", () => {
    const hears = (x: number, what: Crime, is: object = { foot: true }, clear = true) => {
      const own = start();
      const who = own.player();
      const unit = own.unit(own.someone(x, 0));
      Object.assign(unit, is);
      vi.spyOn(own.police, "clear").mockReturnValue(clear);
      // Too far for an eye, but not for an ear.
      own.police.crime(who, what, HERE.x, HERE.y);
      expect(own.police.fileOf(who).heat).toBe(0);
      return unit.place !== null;
    };
    expect([hears(57.9, "shots"), hears(58.1, "shots"), hears(40, "blow")]).toEqual([
      ...[true, false, false],
    ]);
    expect(hears(40, "shots", { foot: false })).toBe(false);
    expect(hears(40, "shots", { foot: true, gone: true })).toBe(false);
    expect(hears(40, "shots", { foot: true, place: null, file: {} })).toBe(false);
    expect(hears(40, "shots", undefined, false)).toBe(false);
    const own = start();
    // Whatever stands in this city.
    vi.spyOn(own.town.stands, "wallsOf").mockReturnValue([]);
    const units = [-50, 40].map((x) => own.unit(own.someone(x, 0, { dx: Math.sign(x) })));
    for (const u of units) u.foot = true;
    own.police.crime(own.player(), "shots", HERE.x, HERE.y);
    expect(units.map((u) => u.place)).toEqual([{ x: HERE.x, y: HERE.y }, null]);
  });
});

describe("on the phone", () => {
  /** Somebody who ran out of a shop because of them, or only saw it, and how that call goes. */
  const calls = (state: Walker["state"], ran = true) => {
    const own = start();
    own.town.now += 50;
    const who = own.player();
    const w = own.someone(9, 0, { state: ran ? state : "stand" }, "driver");
    if (ran) expect(own.police.ranOut(who, w, HERE.x + 3, HERE.y)).toBe(true);
    else {
      vi.spyOn(own.police, "dice").mockReturnValue(0);
      own.police.crime(who, "blow", HERE.x + 3, HERE.y);
      w.state = state;
    }
    const told = vi.spyOn(own.police, "reported");
    return { ...own, who, w, told, open: () => own.police["calls"].length };
  };
  const PLACE = { x: HERE.x + 3, y: HERE.y };

  test("they stand still for three seconds, and then the police know where", () => {
    const own = calls("stand");
    own.look();
    expect(own.w.state).toBe("call");
    own.look(29);
    expect([own.told.mock.calls.length, own.w.state]).toEqual([0, "call"]);
    own.look(2);
    expect(own.told.mock.calls).toEqual([[expect.objectContaining(PLACE), true]]);
    expect([own.open(), own.w.state === "call"]).toEqual([0, false]);
  });
  test("two calls that are done in the same look are both heard in it", () => {
    const own = start();
    const told = vi.spyOn(own.police, "reported");
    for (const x of [0, 5]) {
      const w = own.someone(9 + x, 0, { state: "stand" }, "driver");
      own.police.ranOut(own.player(x), w, HERE.x + x, HERE.y);
    }
    for (let k = 0; k < 40 && told.mock.calls.length === 0; k++) own.look();
    expect(told).toHaveBeenCalledTimes(2);
  });
  test("they begin as soon as they are calm: who ran out of a shop also before they are on the pavement", () => {
    const begins = (state: Walker["state"], ran: boolean, is: Partial<Walker> = {}) => {
      const own = calls(state, ran);
      Object.assign(own.w, is);
      own.look();
      return own.w.state === "call";
    };
    for (const ran of [true, false]) {
      expect([begins("walk", ran), begins("stand", ran), begins("back", ran)]).toEqual([
        ...[true, true, ran],
      ]);
      expect([begins("flee", ran), begins("stand", ran, { dazed: true })]).toEqual([false, false]);
    }
  });
  test("who stands and stares halfway across a road can call too, and keeps no lane closed with that", () => {
    const own = calls("stand");
    const crossing = { junction: { id: -1 }, granted: true };
    Object.assign(own.w, { crossing });
    own.look();
    expect([own.w.state, own.w.crossing, crossing.granted]).toEqual(["call", null, false]);
  });
  test("whoever is scared in between begins again", () => {
    const own = calls("stand");
    own.look(20);
    own.w.state = "dodge";
    own.look(3);
    own.w.state = "stand";
    own.look(30);
    expect(own.told).not.toHaveBeenCalled();
    own.look(2);
    expect(own.told).toHaveBeenCalledTimes(1);
  });
  test("whoever is hit, or goes, or has no quiet moment for fourteen seconds, does not call", () => {
    for (const is of [
      ...[{ hurt: true }, { state: "fly" }, { state: "lie" }, { state: "fight" }],
    ] as Partial<Walker>[]) {
      const own = calls("stand");
      own.look(5);
      Object.assign(own.w, is);
      own.look();
      expect([own.open(), own.told.mock.calls.length]).toEqual([0, 0]);
      // Who flies or lies there goes on with that.
      if (is.state) expect(own.w.state).toBe(is.state);
      else expect(own.w.state).not.toBe("call");
    }
    const gone = calls("stand");
    gone.flow.people.leave(gone.w);
    gone.look();
    expect(gone.open()).toBe(0);
    const late = calls("flee");
    late.look(139);
    expect(late.open()).toBe(1);
    late.look(2);
    expect(late.open()).toBe(0);
  });
  test("who runs out of a shop calls once: not about who is called about, nor when somebody is on the way there", () => {
    const own = calls("stand");
    const other = own.someone(12, 0, { state: "stand" }, "driver");
    expect(own.police.ranOut(own.who, other, HERE.x, HERE.y)).toBe(false);
    expect(own.police.fileOf(own.who).quiet).toBeCloseTo(own.town.now + 6, 9);
    const friend = own.player(3);
    expect(own.police.ranOut(friend, other, HERE.x, HERE.y)).toBe(true);
    const officer = own.player(3, 0, { police: true });
    expect(own.police.ranOut(officer, other, HERE.x, HERE.y)).toBe(false);
    const tells = (puts: (o: Looks) => void, x = 0) => {
      const o = start();
      puts(o);
      const w = o.someone(9, 0, {}, "driver");
      return o.police.ranOut(o.player(), w, HERE.x + x, HERE.y);
    };
    const told = (o: Looks) => o.police.reported(HERE, false);
    const comes = (o: Looks) => o.patrol(-400).look(HERE);
    for (const puts of [told, comes])
      expect([tells(puts, 69), tells(puts, 71)]).toEqual([false, true]);
    // One that only drives around is not on its way to anything.
    expect(tells((o) => void o.patrol(-400))).toBe(true);
    expect(tells((o) => void Object.assign(o.police, { strength: "off" }))).toBe(false);
  });
  test("without police nobody comes, whoever calls and whatever is heard", () => {
    const own = start();
    const unit = own.unit(own.someone(40));
    unit.foot = true;
    own.police.strength = "off";
    own.police.reported(PLACE, true);
    own.police.crime(own.player(), "shots", HERE.x, HERE.y);
    expect([own.police["jobs"], unit.place]).toEqual([[], null]);
  });
  test("which part of the city it is in is asked every time, there where it happened", () => {
    const own = start();
    Reflect.deleteProperty(own.police, "beat");
    const zones = ["downtown", "suburbs", "downtown"] as const;
    const asked = vi.spyOn(own.flow.finder, "zoneAt");
    for (const [k, zone] of zones.entries()) {
      asked.mockReturnValue(zone);
      own.police.reported({ x: HERE.x + k, y: HERE.y }, false);
    }
    const waits = own.police["jobs"].map(({ next }) => next - own.town.now);
    expect(waits).toEqual([1.5, 3, 1.5].map((n) => expect.closeTo(n, 9)));
    expect(asked.mock.calls).toEqual([0, 1, 2].map((k) => [HERE.x + k, HERE.y]));
  });
  test("a call sends one car, one more when it was bad, and later where the police have more time", () => {
    const sends = (heavy: boolean, strength: "normal" | "high", wait = 1) => {
      const own = start();
      own.police.strength = strength;
      Object.assign(own.police, { beat: () => ({ calls: 1, wait, again: 3 }) });
      own.police.reported(PLACE, heavy);
      const [job] = own.police["jobs"];
      if (!job) throw new Error("no job");
      expect(job.place).toEqual(PLACE);
      return [job.left, Math.round((job.next - own.town.now) * 1e6) / 1e6];
    };
    expect([sends(false, "normal"), sends(true, "normal")]).toEqual([
      [1, 3],
      [2, 3],
    ]);
    expect([sends(false, "high"), sends(true, "high", 0.5)]).toEqual([
      [2, 1.5],
      [3, 0.75],
    ]);
  });
});

describe("after a hold-up", () => {
  /** So many looks after somebody pointed a gun at who works in a shop. An officer sees them all the time. */
  const held = (looks: number, x = 0, is: Partial<Player> = {}, body: Partial<Hero> = {}) => {
    const own = start();
    const who = own.player(0, 0, is, body);
    own.officer(20, 0, WEST);
    const told = vi.spyOn(own.police, "reported");
    own.police.heldUp(who, HERE.x + x, HERE.y);
    own.look(looks);
    return { ...own, who, told, heat: own.police.fileOf(who).heat };
  };
  test("who works there calls after three seconds, once, and then whoever is still around is wanted for it", () => {
    expect([held(29).heat, held(31).heat]).toEqual([0, 2]);
    expect(held(29).told).not.toHaveBeenCalled();
    const { told, police } = held(60);
    expect(told.mock.calls).toEqual([[expect.objectContaining({ x: HERE.x, y: HERE.y }), true]]);
    expect(police["sought"].size).toBe(0);
  });
  test("around is within ninety metres, for a minute, and not in a shop, a train or an ambulance", () => {
    expect([held(31, 89).heat, held(31, 91).heat]).toEqual([2, 0]);
    for (const is of [{ away: true }, { gone: true }]) {
      const { heat, police } = held(31, 0, is);
      expect([heat, police["sought"].size]).toEqual([0, 1]);
    }
    const late = (looks: number) => {
      const own = held(31, 91);
      own.look(looks);
      expect(own.told).toHaveBeenCalledTimes(1);
      own.who.hero.x += 5;
      own.look();
      return own.police.fileOf(own.who).heat;
    };
    expect([late(595), late(602)]).toEqual([2, 0]);
  });
  test("the second one does not wait for the first, whose turn is later", () => {
    const own = start();
    const [first, second] = [own.player(), own.player(1)];
    for (const who of [first, second]) own.police.heldUp(who, HERE.x, HERE.y);
    own.town.now += 2;
    own.police.heldUp(first, HERE.x, HERE.y);
    own.town.now += 1.1;
    own.officer(20, 0, WEST);
    own.look();
    expect([first, second].map((who) => own.police.fileOf(who).heat)).toEqual([0, 2]);
  });
  test("and only when one of them sees that one", () => {
    const own = start();
    const who = own.player();
    own.police.heldUp(who, HERE.x, HERE.y);
    own.look(40);
    expect(own.police.fileOf(who).heat).toBe(0);
    own.officer(20, 0, WEST);
    own.look();
    expect(own.police.fileOf(who).heat).toBe(2);
  });
  test("whoever left the game is not looked for, nor an officer, nor anybody without police", () => {
    const own = held(31, 91);
    own.town.guests.length = 0;
    own.look();
    expect(own.police["sought"].size).toBe(0);
    expect(held(1, 0, { police: true }).police["sought"].size).toBe(0);
    const off = start();
    off.police.strength = "off";
    off.police.heldUp(off.player(), HERE.x, HERE.y);
    expect(off.police["sought"].size).toBe(0);
  });
});

describe("out of a station", () => {
  test("two officers come after them by the same door, a bit more than a second later", () => {
    const own = start();
    const who = own.player(0, 0, { shop: SHOP, away: true });
    own.police.raided(who, 2);
    expect(own.police.fileOf(who).heat).toBe(2);
    own.look(3);
    Object.assign(who, { shop: 0, away: false });
    own.look();
    who.hero.x += 100;
    own.look(11);
    expect(own.police.units).toHaveLength(0);
    // So far away that none of those who are close by is sent after them.
    own.police.fileOf(who).last.x += 200;
    own.look(2);
    const [unit, ...more] = own.police.units;
    expect([unit?.file?.who === who, unit?.car, more]).toEqual([true, null, []]);
    const all = unit?.onStreet ?? [];
    expect(all.map((w) => w.look)).toEqual(
      [0, 1].map((k) => lookOf(CREW.officer, hash(k, k, 3, 77))),
    );
    expect(
      all.map((w) => [Math.round((w.x - HERE.x) * 1e3), Math.round((w.y - HERE.y) * 1e3)]),
    ).toEqual([
      [-600, 0],
      [600, 0],
    ]);
    expect(all.map((w) => [w.state, w.duty, w.kind.name])).toEqual([
      ["work", true, "officer"],
      ["work", true, "officer"],
    ]);
    own.look(20);
    expect(own.police.units).toHaveLength(1);
  });
  test("two who leave a station together each get their own officers, in the same look", () => {
    const own = start();
    const both = [0, 4].map((x) => own.player(x, 0, { shop: SHOP, away: true }));
    for (const who of both) own.police.raided(who, 2);
    for (const who of both) Object.assign(who, { shop: 0, away: false });
    for (let k = 0; k < 30 && own.police.units.length === 0; k++) own.look();
    const after = own.police.units.map((u) => both.findIndex((who) => who === u.file?.who));
    expect(after).toEqual([0, 1]);
  });
  test("nobody after who is arrested in that same look: first the arrest, and then who comes out", () => {
    const own = start();
    const who = own.player();
    own.police.accuse(who, 1);
    own.officer(1, 0, WEST);
    own.police.raids.set(who, { door: HERE, at: own.town.now });
    own.police.fileOf(who).grip = 1;
    own.look();
    expect(who.jailed).toHaveBeenCalledTimes(1);
    expect([own.police.units.length, own.police.raids.size]).toEqual([1, 0]);
  });
  test("nobody, when what they did was seen on the street, or when there is no pavement there", () => {
    const own = start();
    const who = own.player();
    own.police.raided(who, 2);
    own.look(20);
    expect(own.police.units).toHaveLength(0);
    const full = start();
    const other = full.player(0, 0, { shop: SHOP, away: true });
    full.police.raided(other, 2);
    vi.spyOn(full.flow.people, "join").mockReturnValue(null);
    Object.assign(other, { shop: 0, away: false });
    full.look(20);
    expect(full.police.units).toHaveLength(0);
  });
  test("nor when nobody wanted them any more in between, whatever they do after that", () => {
    const own = start();
    const who = own.player(0, 0, { shop: SHOP, away: true });
    own.police.raided(who, 2);
    own.police.forgives(who);
    own.look();
    own.police.accuse(who, 2);
    Object.assign(who, { shop: 0, away: false });
    own.look(20);
    expect(own.police.units).toHaveLength(0);
  });
});

/** So somebody can put something else in the place of such a line, and then all of the police ask that. */
describe("what others can ask of the police, the police ask by that same line", () => {
  test("how badly they want somebody, whatever it is for", () => {
    const wants: Record<string, (own: Looks, who: Player) => void> = {
      "something they saw": ({ police }, who) => police.crime(who, "blow", HERE.x, HERE.y),
      "a blow for one of them": ({ police }, who) => police.provoked(who),
      "one of their cars": ({ police }, who) => police.enraged(who),
      "one more at heat 3": ({ police }, who) => {
        police.fileOf(who).heat = WAR;
        police.enraged(who);
      },
      "what somebody else had": ({ police }, who) => police.handed(who),
      "driving off with their car": ({ police, car }, who) =>
        void police.stolen(car("patrol", 5), who),
      "something in a station": ({ police }, who) => police.raided(who, 2),
      "getting away from them": ({ police }, who) => police.frees(who),
      "a hold-up": ({ police, town, look }, who) => {
        police.heldUp(who, HERE.x, HERE.y);
        town.now += 3.1;
        look();
      },
      "a face they know": ({ police, town, look }, who) => {
        police.faces.set(who, town.now + 9);
        look();
      },
    };
    const asked = Object.entries(wants).map(([what, does]) => {
      const own = start();
      const who = own.player();
      own.officer(9, 0, WEST);
      const accuse = vi.spyOn(own.police, "accuse").mockImplementation(() => {});
      does(own, who);
      return [what, accuse.mock.calls.map(([by]) => by === who)];
    });
    expect(asked).toEqual(Object.keys(wants).map((what) => [what, [true]]));
  });
  test("what one of them sees: of who did it, and of where", () => {
    const own = start();
    const who = own.player();
    own.officer(9, 0, WEST);
    const sees = vi.spyOn(own.police, "sees").mockReturnValue(false);
    own.police.crime(who, "shots", HERE.x + 4, HERE.y);
    expect(sees.mock.calls.map(([, at, , loud]) => [at.x - HERE.x, loud])).toEqual([
      [0, true],
      [4, true],
    ]);
    expect(own.police.fileOf(who).heat).toBe(0);
  });
  test("who is sent, for somebody they want and for a call", () => {
    const own = start();
    const who = own.player();
    const sent = vi.spyOn(own.police, "dispatch").mockReturnValue(null);
    own.police.accuse(who, 1);
    own.police.reported({ x: HERE.x + 4, y: HERE.y }, false);
    own.police.fileOf(who).next = 0;
    for (const job of own.police.jobs) job.next = 0;
    own.look();
    expect(sent.mock.calls.map(([to, name]) => [to.x - HERE.x, name])).toEqual([
      [0, "patrol"],
      [4, undefined],
    ]);
  });
});

test("nobody sees it when everybody who plays is further away, and always when nobody plays", () => {
  const own = start();
  expect(own.police.alone(HERE, 1e6)).toBe(true);
  own.player(30);
  own.player(-50);
  expect([29.9, 30.1].map((far) => own.police.alone(HERE, far))).toEqual([true, false]);
});

test("their dice are a row of their own, the same on every device", () => {
  const { police } = start();
  const row = [0, 1, 2, 3].map((n) => unit(hash(n, 41, 7, 503)));
  expect([police.dice(), police.dice(), police.dice(), police.dice()]).toEqual(row);
});
