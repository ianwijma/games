/**
 * What a page does by itself in a step, and in which order. The scenes hardly see that order: two lines that change places mostly come out
 * the same, or a sixtieth of a second later. And they do not see all that a page may not do, because the rules are for the owner's device.
 *
 * It looks at what a step changes, and not at who does it. So it stays as it is when that code moves.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { withQuays } from "../map/quays";
import { numberOfArm } from "../people/arms";
import { FOLK } from "../people/folk";
import type { Kind } from "../people/look";
import type { Loose } from "../play/loose";
import { car, carLook, folkLook, HERE, near, pierCity, quiet, walker } from "./testnear";
import { Page } from "./testroom";
import { type Near, type NearRaft, packNear } from "./wire";

const city = withQuays(pierCity(HERE.x + 20, HERE.y));

afterEach(() => {
  vi.restoreAllMocks();
});

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
/** What a page knows of the loose cars. Private there. */
interface Inner {
  cars: Map<Loose, { held: boolean }>;
}

/** A page of somebody out at sea that heard this, with a picture at that moment. */
function open(more: Partial<Near>) {
  const page = new Page("ann", city);
  page.hears(100, 100, packNear(quiet(more)).text, "", []);
  page.flow.advance(100, { x0: HERE.x, y0: HERE.y, x1: HERE.x, y1: HERE.y });
  const { mirror, me } = page;
  return { page, mirror, me, numbered: (id: number) => must(mirror.numbered(id)) };
}

test("the step of a page: first what they let go of, then what moves by itself, and the blood last", () => {
  const cars = [7, 8, 9, 10].map((id) => car(id, { look: carLook({ was: id, aboard: 0 }) }));
  const raft: NearRaft = {
    ...{ id: 5, ...near(23, 1.5), dir: 0, vx: 1, vy: 0, spin: 0 },
    look: { stamp: 9, keys: ["pier:0:0:0:0", "pier:0:0:1:0"] },
  };
  const oil = { id: 6, ...near(-9, 9), wide: 5, old: 1, lit: -1, burns: 50 };
  const walkers = [walker(3, { look: { look: folkLook(FOLK[0] as Kind), hangs: false } })];
  const { mirror, me, numbered } = open({ cars, rafts: [raft], oil: [oil], walkers });
  const { hero, machines } = me;
  // Somebody the decks could take along.
  expect(mirror.flow.people.walkers.length).toBe(1);

  const said: string[] = [];
  /** Says it instead of doing it. */
  const says = <T extends object>(o: T, name: keyof T, word: (...given: never[]) => string) =>
    Object.assign(o, { [name]: (...given: never[]) => void said.push(word(...given)) });
  /** Says it when this changes, and lets it. */
  const changes = <T extends object>(o: T, name: keyof T, word: string) => {
    let own = o[name];
    Object.defineProperty(o, name, {
      get: () => own,
      set(v) {
        said.push(word);
        own = v;
      },
    });
  };

  // No session has all three at the same time. Here every one of them has to show.
  Object.assign(hero, { car: numbered(7), rides: numbered(8) });
  machines.holds = numbered(9);
  mirror.step();
  Object.assign(hero, { car: null, rides: null });
  machines.holds = null;

  const { systems, effects } = mirror;
  const { shells } = systems;
  // Away from the cars, so nothing stops it.
  shells.launch(me, numberOfArm("rocket"), { ...HERE, h: 0, dir: -Math.PI / 2 }, 30, me.near, 0);
  numbered(10).sunk = 0.1;
  // It was over long ago.
  const bang = { kind: "glass" as const, ...HERE, h: 0, size: 1, since: 0 };
  Object.defineProperty(bang, "since", {
    get() {
      said.push("an effect is over");
      return mirror.now - 99;
    },
  });
  effects.push(bang);

  says(systems.dealers, "follows", () => "the buyers");
  says(mirror, "send", (r: readonly string[]) => `sends ${r[0]}`);
  changes(must((mirror as unknown as Inner).cars.get(numbered(9))), "held", "lets go of 9");
  says(mirror, "roll", (c: Loose) => `${[7, 8, 9, 10].find((id) => numbered(id) === c)} rolls`);
  changes(must(shells.all[0]), "gone", "a rocket flies");
  changes(must(mirror.systems.rafts.all[0]), "x", "a raft floats");
  changes(must(systems.oil.all[0]), "old", "the oil gets wider");
  changes(numbered(10), "sunk", "10 goes down");
  says(systems.ships, "drags", (people: [], bags: []) => {
    return `decks, with ${people.length} people and ${bags === mirror.systems.finds.marks ? "the" : "other"} bags`;
  });
  says(mirror, "dirty", () => "the blood");

  mirror.step();
  expect(said).toEqual([
    ...["the buyers", "sends out", "sends off", "lets go of 9", "7 rolls", "9 rolls"],
    ...["a rocket flies", "a raft floats", "the oil gets wider", "10 goes down"],
    ...["decks, with 0 people and the bags", "the blood", "an effect is over"],
  ]);
  expect(effects).toEqual([]);
});

test("out of a car they say how it is at that moment, and here it rolls on with nobody in it", () => {
  const { mirror, me, numbered } = open({ cars: [car(7, { look: carLook({ aboard: 0 }) })] });
  const own = numbered(7);
  me.hero.car = own;
  mirror.step();
  // It went round more often than fits in the report, and it can take no more than 100.
  const moves = { x: 1, y: 2, dir: 700, vx: 3, vy: 4, spin: 5, h: 6 };
  Object.assign(own, { ...moves, damage: 130, wild: true });
  const roll = vi.spyOn(mirror, "roll").mockImplementation(() => {});
  me.hero.car = null;
  mirror.step();
  mirror.step();
  // 700 less a hundred times round.
  expect(mirror.controls([60, 40]).r).toEqual([["out", 1, 2, 71.681, 3, 4, 5, 6, 100, true]]);
  expect(own.wild).toBe(false);
  expect(roll.mock.calls).toEqual([[own], [own]]);
});

describe("a page only shows it", () => {
  test("a bottle that comes down leaves no fire, and a fire there does not go out by itself", () => {
    const pool = { ...near(5, 5), h: 0, left: 3, wide: 2.6, mine: false };
    const { mirror, me } = open({ pools: [pool] });
    const { shells } = mirror.systems;
    const left = shells.pools[0]?.left;
    shells.launch(null, numberOfArm("molotov"), { ...HERE, h: 0, dir: 0 }, 1, me.near, 0);
    let lay = 0;
    for (let k = 0; k < 120 && shells.all.length > 0; k++) {
      mirror.step();
      if ((shells.all[0]?.rests ?? 0) > 0) lay++;
    }
    // It lies there for a moment, for when the news of the bang is late.
    expect(lay).toBeGreaterThan(10);
    expect(shells.all).toEqual([]);
    expect(shells.pools.map((p) => p.left)).toEqual([left]);
    expect(mirror.effects).toEqual([]);
  });

  test("oil that burns there does not light the oil beside it", () => {
    const burning = { id: 6, ...near(-9, 9), wide: 5, old: 20, lit: 5, burns: 50 };
    const beside = { ...burning, id: 7, ...near(-3, 9), lit: -1 };
    const { mirror } = open({ oil: [burning, beside] });
    const { all } = mirror.systems.oil;
    const [first, next] = [must(all[0]), must(all[1])];
    const lit = first.lit;
    for (let k = 0; k < 60; k++) mirror.step();
    expect(first.lit).toBeCloseTo(lit + 1, 5);
    expect(next.lit).toBeLessThan(0);
  });
});

test("what they send off in a shop flies in there, and out of its window on the street", () => {
  const { mirror, me } = open({});
  Object.defineProperty(me, "shop", { value: 77 });
  const from = { ...HERE, h: 1, dir: 0.5 };
  const arm = numberOfArm("rocket");
  // It flies here first, and then the report goes up.
  const flying: number[] = [];
  const { send } = mirror;
  vi.spyOn(mirror, "send").mockImplementation((r) => {
    flying.push(mirror.systems.shells.all.length);
    return send.call(mirror, r);
  });
  mirror.systems.shells.shoots(me, arm, from, 9);
  mirror.systems.shells.shoots(me, arm, from, 9, true);
  expect(flying).toEqual([1, 2]);
  expect(mirror.systems.shells.all.map((s) => s.shop)).toEqual([77, 0]);
  // The town knows where they are, so the report does not say it.
  const report = ["launch", arm, from.x, from.y, 1, 0.5, 9];
  expect(mirror.controls([60, 40]).r).toEqual([report, report]);
});

test("a rocket of somebody else only flies: nobody sends it again", () => {
  const { page, mirror, numbered } = open({ cars: [car(7, { look: carLook() })] });
  const from = { ...HERE, h: 1, dir: 0.5 };
  const arm = numberOfArm("rocket");
  // In the shop where they are, and past the car that they are in.
  mirror.happened({ k: "shell", by: "bo", arm, ...from, far: 9, shop: 77, car: 7 }, page.id);
  // Of the army, of themselves, and that one they saw already.
  mirror.happened({ k: "shell", by: "", arm, ...from, far: 9, shop: 0, car: 0 }, page.id);
  mirror.happened({ k: "shell", by: page.id, arm, ...from, far: 9, shop: 0, car: 0 }, page.id);
  const { all } = mirror.systems.shells;
  expect(all.map((s) => s.by?.police ?? null)).toEqual([null, true]);
  expect(all.map((s) => s.shop)).toEqual([77, 0]);
  expect(all.map((s) => s.out)).toEqual([numbered(7), null]);
  expect(mirror.controls([60, 40]).r).toEqual([]);
});
