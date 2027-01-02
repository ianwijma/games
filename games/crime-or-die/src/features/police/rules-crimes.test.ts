/**
 * What the police want somebody for, one moment at a time: what counts as seen, and what makes it worse. Who calls them about it and how long
 * that takes, and who comes out of a station after somebody: `rules-crimes-calls.test.ts`. How it looks from the street is in `rules.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { hash, unit } from "../../map/num";
import { ALL_OUT, ARMY, CRIMES, type Crime, FORCES, ONCE, WAR, WORSE } from "../../play/law";
import type { Looks, Player } from "../../play/testlooks";
import type { Walker } from "../../traffic/walker";
import { beforeTheirEyes, SHOP, WEST } from "./testcrimes";

vi.setConfig({ testTimeout: 60_000 });

const { HERE, start, ALL } = beforeTheirEyes();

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
      ...{ heat: 0, more: 0, angry: 0, lasts: 0, seen: false, hidden: 0, slips: 0 },
      ...{ circle: null, grip: 0 },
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
