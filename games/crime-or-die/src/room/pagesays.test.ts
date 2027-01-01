/**
 * The other end of `told.test.ts`: what a page makes of the messages it gets, also when the same one comes twice, and which numbers it
 * sends for what somebody does.
 */
import { describe, expect, test } from "vitest";
import { DOES } from "../features/jobs/types";
import { RACE_ASKS } from "../features/races/types";
import { withQuays } from "../map/quays";
import { DEALS } from "../play/garage";
import { ENDS } from "../play/lives";
import { UPS } from "../play/upgrades";
import { HASTES } from "../shops/comings";
import { car, carLook, HERE, near, pierCity, quiet } from "./testnear";
import { Page } from "./testroom";
import { type Near, type NearOil, type NearRaft, packNear, type Report } from "./wire";

const city = withQuays(pierCity(HERE.x + 20, HERE.y));

/** A page of somebody out at sea, and what it hears. */
function open(first: Partial<Near> = {}) {
  const page = new Page("ann", city);
  let moment = 100;
  const hears = (more: Partial<Near>) => {
    moment += 1 / 15;
    page.hears(moment, moment, packNear(quiet(more)).text, "", []);
  };
  hears(first);
  const says = () => page.mirror.controls([60, 40]);
  return { page, mirror: page.mirror, hears, says };
}

describe("a page that hears the same twice", () => {
  const PIECES = ["pier:0:0:0:0", "pier:0:0:1:0"];
  const floats: NearRaft = {
    ...{ id: 5, ...near(23, 1.5), dir: 0, vx: 0, vy: 0, spin: 0 },
    look: { stamp: 9, keys: PIECES },
  };
  const slick: NearOil = { id: 6, ...near(-9, 9), wide: 5, old: 1, lit: -1, burns: 50 };
  const thrumm = car(7, { look: carLook() });
  const all = { cars: [thrumm], rafts: [floats], oil: [slick] };

  test("has everything once", () => {
    const { mirror, hears } = open(all);
    const things = () => {
      const { loose, systems } = mirror;
      const planks = systems.rafts.all.map((r) => [r.id, r.stamp, [...r.planks.keys()]]);
      return { loose: loose.map((c) => c.vehicle.name), planks, oil: systems.oil.all.length };
    };
    const once = { loose: ["goliard"], planks: [[5, 9, PIECES]], oil: 1 };
    expect(things()).toEqual(once);
    hears(all);
    hears(all);
    expect(things()).toEqual(once);
    // Without the looks it is still the same car, and without a word about rafts and oil they are still there.
    hears({ cars: [{ ...thrumm, look: null }], rafts: null, oil: [] });
    expect(things()).toEqual(once);
    hears({ cars: [{ ...thrumm, look: null }], rafts: [{ ...floats, look: null }], oil: [] });
    expect(things()).toEqual(once);
    // But a list without that raft says that it is gone.
    hears({ cars: [{ ...thrumm, look: null }], rafts: [], oil: [] });
    expect(things()).toEqual({ ...once, planks: [] });
  });

  test("shows no car as long as its looks did not come", () => {
    const { mirror, hears } = open({ cars: [{ ...thrumm, look: null }] });
    expect(mirror.loose).toEqual([]);
    hears({ cars: [thrumm] });
    expect(mirror.loose).toHaveLength(1);
  });

  test("says everything until the town says that it knows", () => {
    const { mirror, hears, says } = open();
    mirror.pay(10);
    mirror.pay(20);
    expect(says()).toMatchObject({
      n: 1,
      r: [
        ["pay", 10],
        ["pay", 20],
      ],
    });
    expect(says()).toMatchObject({
      n: 1,
      r: [
        ["pay", 10],
        ["pay", 20],
      ],
    });
    hears({ ack: 1 });
    hears({ ack: 1 });
    expect(says()).toMatchObject({ n: 2, r: [["pay", 20]] });
    hears({ ack: 2 });
    mirror.pay(30);
    expect(says()).toMatchObject({ n: 3, r: [["pay", 30]] });
  });
});

describe("a page that is new", () => {
  test("says nothing about their guns and what they did, before the town said what they had", () => {
    const page = new Page("ann", city);
    const { mirror } = page;
    const hear = mirror.hear.bind(mirror);
    const says = () => mirror.controls([60, 40]);
    let first: ReturnType<typeof says> | undefined;
    // From here on they are in the city, and nothing of the message is taken in yet.
    mirror.hear = (...given) => {
      mirror.pay(10);
      first = says();
      hear(...given);
    };
    const pistol = [0, 24];
    page.hears(100, 100, packNear(quiet({ gear: pistol })).text, "", []);
    expect(first?.p).not.toBeNull();
    expect(first).toMatchObject({ g: null, r: [] });
    expect(says().g?.slice(0, 2)).toEqual(pistol);
    expect(says().r).toEqual([["pay", 10]]);
  });

  test("takes no old news for new: how often they were helped up, and brought to a station", () => {
    const before = { health: 0, helped: 3, jails: 2 };
    const { page, hears } = open(before);
    expect(page.me).toMatchObject({ arrested: false, vitals: { condition: "down" } });
    hears(before);
    expect(page.me).toMatchObject({ arrested: false, vitals: { condition: "down" } });
    hears({ ...before, helped: 4 });
    expect(page.me.vitals.condition).toBe("up");
    hears({ ...before, helped: 4, jails: 3 });
    expect(page.me.arrested).toBe(true);
  });
});

describe("what somebody does goes as a number", () => {
  /** The number that is sent for each of a list, at this place in the report. */
  function numbers<T>(
    list: readonly T[],
    at: number,
    does: (o: ReturnType<typeof open>, one: T) => void,
  ) {
    return list.map((one) => {
      const own = open();
      does(own, one);
      const [report, ...more] = own.says().r as Report[];
      expect(more).toEqual([]);
      return report?.[at];
    });
  }
  const placed = (list: readonly unknown[]) => list.map((_, i) => i);

  test("the place in the list that the town reads it from", () => {
    expect(numbers(UPS, 1, ({ mirror }, id) => mirror.betters(id, 1))).toEqual(placed(UPS));
    expect(numbers(ENDS, 1, ({ mirror }, how) => mirror.ends(how))).toEqual(placed(ENDS));
    const deals = numbers(DEALS, 2, ({ mirror }, what) => mirror.deals(1, { what, stock: 4 }));
    expect(deals).toEqual(placed(DEALS));
    const does = numbers(DOES, 1, ({ mirror, page }, what) =>
      mirror.systems.jobs.does(page.me, what),
    );
    expect(does).toEqual(placed(DOES));
    const asks = numbers(RACE_ASKS, 1, ({ page }, what) => page.me.asksRace(what));
    expect(asks).toEqual(placed(RACE_ASKS));
    const hastes = numbers(HASTES, 5, ({ mirror, page }, haste) => {
      const who = { door: 1, who: 2, trip: 3, haste };
      mirror.systems.callers.sees(page.me, { id: 9 } as never, who);
    });
    expect(hastes).toEqual(placed(HASTES));
  });

  test("who leaves a shop before anybody knew which visit that was, as visit 0", () => {
    const { mirror, page, says } = open();
    for (const trip of [Number.NaN, 7]) {
      const who = { door: 1, who: 2, trip, haste: "walks" } as const;
      mirror.systems.callers.sees(page.me, { id: 9 } as never, who);
    }
    expect(says().r).toEqual([
      ["leaves", 9, 1, 2, 0, 0],
      ["leaves", 9, 1, 2, 7, 0],
    ]);
  });

  test("a shop by the hash of its name, a car by its number", () => {
    const { mirror, page, says } = open({ cars: [car(7, { look: carLook() })] });
    const [lorry] = mirror.loose;
    if (!lorry) throw new Error("no car");
    const shop = { key: "0:12" } as never;
    mirror.systems.warehouses.liftGate(page.me, shop);
    mirror.systems.holdups.holdsUp(page.me, shop, 3);
    mirror.systems.holdups.letsTillGo(page.me, 0.456);
    mirror.systems.burglaries.opens(page.me, shop, 412, true);
    mirror.systems.burglaries.searches(page.me, shop, 412);
    mirror.mend(lorry);
    mirror.deals(2, { what: "buy", stock: 5 });
    expect(says().r).toEqual([
      ["gate", 4175962616],
      ["holdup", 4175962616, 3],
      ["till", 46],
      ["door", 4175962616, 412, true],
      ["search", 4175962616, 412],
      ["mend", "c:7"],
      ["garage", 2, 0, 5],
    ]);
  });
});
