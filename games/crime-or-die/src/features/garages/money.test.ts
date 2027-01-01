/**
 * A deal in the garage is paid once or not at all: two who want the same place, two places and money for one, whoever leaves the game right
 * after they asked, a deal of the night that the morning overtakes, and a save in between. What somebody wants comes out of a message, as
 * from their page. Everything else is the game itself, over a tiny city of which one door leads to a safehouse that is only there on paper.
 */
import { describe, expect, test } from "vitest";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { badgeOf, DEALS, type Deal, type Garage, type Owned, STOCK } from "../../play/garage";
import { game } from "../../room/game";
import { about, TestDay } from "../../room/testday";
import type { Visitor } from "../../room/visitor";
import { NEUTRAL, type Report } from "../../room/wire";

const numberOf = (name: string) => STOCK.findIndex((s) => s.name === name);
const [BIKE, VAN, BOAT] = [numberOf("gravelgrin"), numberOf("packhorse"), numberOf("splashback")];
const GREY: Rgb = [9, 9, 9];
const own = (name: string, stands: Owned["stands"], more: Partial<Owned> = {}): Owned => ({
  ...{ name, colour: GREY, stands },
  ...more,
});
/** The number of the safehouse that both are in. */
const DEN = 77;

/** Ann and Bo in a safehouse, with so much in the wallet of the team, and seven dollars each of their own. */
function start(wallet: number, mode: "quota" | "roam" = "quota") {
  const day = new TestDay({ mode });
  const { live } = day;
  if (mode === "quota") day.begins();
  else {
    day.arrives();
    day.goes();
  }
  live.denOf = (v: Visitor) =>
    v.shop === DEN ? ({ x: 0, y: 0, ux: 1, uy: 0, mall: { den: {} } } as never) : null;
  for (const [n, id] of day.seats.entries()) day.stands(id, n * 2, 0, { shop: DEN });
  day.goes();
  for (const id of day.seats) day.guest(id).money = 7;
  if (day.head.run) day.head.run.wallet = wallet;
  let nr = 1;
  /** What their page says in the next tick: which place, what, and which one. */
  const wants = (id: string, ...deals: [place: number, what: Deal["what"], stock?: number][]) => {
    const r = deals.map(
      ([place, what, stock = 0]): Report => ["garage", place, DEALS.indexOf(what), stock],
    );
    const old = day.says.get(id) ?? NEUTRAL;
    day.says.set(id, { ...old, n: nr, r });
    nr += r.length;
  };
  const money = () => day.seats.map((id) => day.guest(id).money);
  /** What is at each of the places, in a word or two. */
  const places = (garage: Garage = day.head.garage) =>
    garage.map((o) => (o ? `${o.name} ${o.stands}` : "-"));
  const outside = () =>
    day.live.town.loose.filter((c) => c.from.startsWith("own:")).map((c) => c.from);
  return { day, live, wants, money, places, outside };
}

describe("two of them in the same tick", () => {
  test("want the same place: the first one gets what they asked for, and it is paid once", () => {
    const { day, wants, places, money, outside } = start(20_000);
    wants("ann", [1, "buy", VAN]);
    wants("bo", [1, "buy", BOAT]);
    day.goes();
    expect([places(), day.run.wallet]).toEqual([["-", "packhorse out", "-"], 17_000]);
    day.goes(20);
    expect([places(), day.run.wallet]).toEqual([["-", "packhorse out", "-"], 17_000]);
    expect([money(), outside()]).toEqual([[7, 7], ["own:1"]]);
  });

  test("want two places, and the pot is enough for one: the first one gets it, and both threw for a colour", () => {
    const { day, wants, places, outside } = start(4500);
    day.throws = (n) => n - 1;
    wants("ann", [2, "buy", BOAT]);
    wants("bo", [0, "buy", VAN]);
    day.goes();
    const colours = (k: number) => vehicleOf(STOCK[k]?.name ?? "").colours;
    expect(day.sides.slice(0, 2)).toEqual([colours(BOAT).length, colours(VAN).length]);
    expect([places(), day.run.wallet]).toEqual([["-", "-", "splashback out"], 500]);
    expect(day.head.garage[2]?.colour).toEqual(colours(BOAT).at(-1)?.[0]);
    expect(outside()).toEqual(["own:2"]);
  });

  test("the first one cannot pay for what they want, and the second one can", () => {
    const { day, wants, places } = start(3500);
    wants("ann", [0, "buy", BOAT]);
    wants("bo", [1, "buy", VAN]);
    day.goes();
    expect([places(), day.run.wallet]).toEqual([["-", "packhorse out", "-"], 500]);
  });

  test("give one car nitro and another one tyres, each of its own step", () => {
    const { day, wants } = start(20_000);
    const tune = { nitro: 0, tyres: 2 };
    day.head.garage = [own("thrumm", "in"), null, own("packhorse", "in", { tune })];
    day.goes();
    wants("ann", [2, "tyres", 3]);
    wants("bo", [0, "nitro", 1]);
    day.goes();
    expect(day.head.garage.map((o) => o?.tune)).toEqual([
      ...[{ nitro: 1, tyres: 0 }, undefined, { nitro: 0, tyres: 3 }],
    ]);
    expect(day.run.wallet).toBe(20_000 - 8000 - 1500);
  });

  test("without days each pays for their own, and it is never the other one's money", () => {
    const { day, wants, places, money } = start(0, "roam");
    day.guest("ann").money = 1500;
    day.guest("bo").money = 5000;
    wants("ann", [0, "buy", VAN]);
    wants("bo", [1, "buy", BOAT]);
    day.goes();
    expect([places(), money()]).toEqual([
      ["-", "splashback out", "-"],
      [1500, 1000],
    ]);
    wants("ann", [0, "buy", BIKE]);
    day.goes();
    expect([places(), money()]).toEqual([
      ["gravelgrin out", "splashback out", "-"],
      [300, 1000],
    ]);
  });
});

test("whoever says it twice, in one message or in two, pays once", () => {
  const { day, wants, places } = start(20_000);
  wants("bo", [0, "buy", VAN], [0, "buy", VAN]);
  day.goes(3);
  wants("bo", [0, "buy", VAN]);
  day.goes(3);
  expect([places(), day.run.wallet]).toEqual([["packhorse out", "-", "-"], 17_000]);
});

test("whoever is not in a safehouse gets nothing, and the other one in there does", () => {
  const { day, wants, places } = start(20_000);
  day.stands("ann", 0, 0, { shop: 0 });
  day.goes();
  wants("ann", [0, "buy", BOAT]);
  wants("bo", [1, "buy", VAN]);
  day.goes();
  expect([places(), day.run.wallet]).toEqual([["-", "packhorse out", "-"], 17_000]);
});

describe("somebody leaves the game right after they asked", () => {
  test.each([
    ["ann", "bo"],
    ["bo", "ann"],
  ])("%s: nobody pays for that one, and %s still gets theirs", (gone, stays) => {
    const { day, live, places } = start(20_000);
    live.deals.push(
      { by: gone, place: 0, deal: { what: "buy", stock: BOAT } },
      { by: stays, place: 2, deal: { what: "buy", stock: VAN } },
    );
    live.leave(gone);
    day.away.add(gone);
    // The round asks for everybody who has a seat, so that one is taken away too.
    day.seats = [stays];
    day.goes();
    expect([places(), day.run.wallet]).toEqual([["-", "-", "packhorse out"], 17_000]);
    expect([live.deals, live.save().kept[gone]?.money]).toEqual([[], 7]);
  });
});

describe("the night", () => {
  test("the money comes back once, when both of them give the same one back", () => {
    const { day, wants, places } = start(0);
    day.ends();
    day.run.wallet = 20_000;
    wants("ann", [0, "buy", VAN], [0, "tyres", 1]);
    wants("bo", [2, "buy", BOAT]);
    day.goes();
    expect([places(), day.run.wallet]).toEqual([["packhorse in", "-", "splashback in"], 12_000]);
    wants("ann", [0, "back"]);
    wants("bo", [0, "back"]);
    day.goes();
    expect([places(), day.run.wallet]).toEqual([["-", "-", "splashback in"], 16_000]);
  });

  test("the morning overtakes who wants to give one back: it is theirs, and nobody pays them", () => {
    const { day, live, places, outside } = start(0);
    day.ends();
    day.run.wallet = 20_000;
    live.deals.push({ by: "ann", place: 1, deal: { what: "buy", stock: VAN } });
    day.goes();
    expect([places(), day.run.wallet]).toEqual([["-", "packhorse in", "-"], 17_000]);
    day.wakes();
    const { wallet } = day.run;
    live.deals.push({ by: "ann", place: 1, deal: { what: "back", stock: 0 } });
    day.goes();
    expect([places(), day.run.wallet]).toEqual([["-", "packhorse out", "-"], wallet]);
    expect(outside()).toEqual(["own:1"]);
  });
});

test("a save has the money or the car, and never both or neither", () => {
  const { day, wants } = start(20_000);
  const saved = () => {
    const back = game.world?.fromSave(day.saved() as never, {} as never);
    if (!back) throw new Error("no save");
    return [back.head.run?.wallet, back.head.garage.map((o) => o?.name ?? null)];
  };
  wants("ann", [0, "buy", VAN]);
  wants("bo", [2, "buy", BOAT]);
  expect(saved()).toEqual([20_000, [null, null, null]]);
  day.goes();
  expect(saved()).toEqual([13_000, ["packhorse", null, "splashback"]]);
});

describe("one car is one thing", () => {
  /** A van at the first place and a boat at the last, both somewhere in the city. */
  const both = () => {
    const all = start(20_000);
    const { day, live } = all;
    day.head.garage = [own("packhorse", "out"), null, own("splashback", "out")];
    const put = (name: string, place: number, x: number) => {
      const car = live.town.free(vehicleOf(name), GREY, 0.4, x, 5, 0, badgeOf(place));
      return Object.assign(car, { driven: false });
    };
    // The one of the last place is the first in the list of cars.
    const [boat, van] = [put("splashback", 2, 60), put("packhorse", 0, 40)];
    day.goes();
    return { ...all, boat, van };
  };

  test("each place knows its own, where it is and when it is lost, in the same tick", () => {
    const { day, live, places, boat, van } = both();
    expect([live.ownCar(0), live.ownCar(1), live.ownCar(2)]).toEqual([van, null, boat]);
    expect(day.head.garage.map((o) => o?.at?.[0])).toEqual([40, undefined, 60]);
    boat.damage = 100;
    const events = day.goes();
    expect(places()).toEqual(["packhorse out", "-", "splashback wreck"]);
    expect(about(events, "garage").map((e) => places(e.garage as Garage))).toEqual([places()]);
    live.town.remove(van);
    day.goes();
    expect(places()).toEqual(["packhorse wreck", "-", "splashback wreck"]);
  });

  test("in the morning each of them waits outside, a car and a boat, and the wreck between them does not", () => {
    const { day, live, places, outside } = start(0);
    day.head.garage = [own("gravelgrin", "in"), own("packhorse", "wreck"), own("splashback", "in")];
    day.ends();
    expect(outside()).toEqual([]);
    day.wakes();
    expect(places()).toEqual(["gravelgrin out", "packhorse wreck", "splashback out"]);
    expect(outside()).toEqual(["own:0", "own:2"]);
    expect([0, 1, 2].map((k) => live.ownCar(k)?.vehicle.name)).toEqual([
      ...["gravelgrin", undefined, "splashback"],
    ]);
  });

  test("the old one is gone when a repaired one goes out, and the one of another place stays", () => {
    const { day, live, wants, places, outside, boat, van } = both();
    van.damage = 100;
    day.goes();
    wants("bo", [0, "mend"]);
    day.goes();
    expect([places(), day.run.wallet]).toEqual([
      ["packhorse out", "-", "splashback out"],
      20_000 - 600,
    ]);
    expect(outside().sort()).toEqual(["own:0", "own:2"]);
    expect(live.town.loose).toContain(boat);
    expect(live.town.loose).not.toContain(van);
    expect(live.ownCar(0)?.damage).toBe(0);
  });
});
