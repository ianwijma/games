/**
 * The cars of the team in a round (rows 400 and 401): who can do something with one and when, who pays, what everybody hears of it, and
 * where they are in the evening and in the morning. What a deal is, without a round: `play/garage.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { badgeOf, type Deal, type Garage, noGarage, type Owned, STOCK } from "../../play/garage";
import { travelled } from "../../room/roundparts";
import { about, kindsOf, TestDay } from "../../room/testday";

const VAN = STOCK.findIndex((s) => s.name === "packhorse");
const GREY: Rgb = [9, 9, 9];
const van = (stands: Owned["stands"], more: Partial<Owned> = {}): Owned => ({
  ...{ name: "packhorse", colour: GREY, stands },
  ...more,
});
const wants = (day: TestDay, by: string, place: number, what: Deal["what"], stock = 0) =>
  day.live.deals.push({ by, place, deal: { what, stock } });
/** A day that began, with so much in the wallet of the team. */
function begun(wallet = 0) {
  const day = new TestDay({ mode: "quota" });
  day.begins();
  day.run.wallet = wallet;
  const sent = vi.spyOn(day.live, "sendsOut");
  return { day, sent };
}
/** The one of a place, where it stands somewhere in the city. */
function out(day: TestDay, place: number, x: number, y: number) {
  const car = day.live.town.free(vehicleOf("packhorse"), GREY, 0.4, x, y, 0, badgeOf(place));
  return Object.assign(car, { driven: false });
}

describe("a deal", () => {
  test("by day the team pays, and the car stands outside at once", () => {
    const { day, sent } = begun(4000);
    const { colours } = vehicleOf("packhorse");
    expect(colours.length).toBeGreaterThan(1);
    // The last of its colours.
    day.throws = (n) => n - 1;
    wants(day, "bo", 1, "buy", VAN);
    const events = day.goes();
    const [, own] = day.head.garage;
    expect(own).toMatchObject({ name: "packhorse", stands: "out", colour: colours.at(-1)?.[0] });
    expect(day.sides[0]).toBe(colours.length);
    expect(day.run.wallet).toBe(1000);
    expect(sent.mock.calls).toEqual([[1, van("out", { colour: own?.colour }), "bo"]]);
    // First what is left of the money, and then the car.
    expect(kindsOf(about(events, "run", "garage"))).toEqual(["run", "garage"]);
    expect(about(events, "garage")[0]?.garage).toBe(day.head.garage);
    expect(about(events, "run")[0]?.run).toBe(day.head.run);
    // It is about that once.
    expect(day.live.deals).toEqual([]);
    expect(about(day.goes(), "run", "garage")).toEqual([]);
  });

  test("at night it stays inside, and they can give it back", () => {
    const { day, sent } = begun();
    day.ends();
    day.run.wallet = 4000;
    wants(day, "bo", 0, "buy", VAN);
    day.goes();
    expect(day.head.garage[0]).toMatchObject({ stands: "in", paid: 3000 });
    expect(day.run.wallet).toBe(1000);
    wants(day, "ann", 0, "back");
    const events = day.goes();
    expect([day.head.garage[0], day.run.wallet]).toEqual([null, 4000]);
    expect(kindsOf(about(events, "run", "garage"))).toEqual(["run", "garage"]);
    expect(sent).not.toHaveBeenCalled();
  });

  test("while they say where the day begins it is not day either", () => {
    const { day } = begun();
    Object.assign(day.run, { phase: "wait", wallet: 4000, since: day.live.time, until: 0 });
    // Nobody is there yet, so it goes on waiting.
    day.says.clear();
    for (const id of day.seats) day.guest(id).pose = null;
    wants(day, "bo", 0, "buy", VAN);
    day.goes();
    expect(day.run.phase).toBe("wait");
    expect(day.head.garage[0]).toMatchObject({ stands: "in", paid: 3000 });
  });

  test("who roams free pays it alone, and it is always day", () => {
    const day = new TestDay();
    day.arrives();
    day.goes();
    const [ann, bo] = [day.guest("ann"), day.guest("bo")];
    [ann.money, bo.money] = [9000, 3500];
    wants(day, "bo", 2, "buy", VAN);
    const events = day.goes();
    expect([ann.money, bo.money]).toEqual([9000, 500]);
    expect(day.head.garage[2]?.stands).toBe("out");
    // There are no days, so nobody hears of those.
    expect(kindsOf(about(events, "run", "garage"))).toEqual(["garage"]);
  });

  test("one that costs nothing says nothing about the money", () => {
    const { day, sent } = begun(100);
    day.head.garage = [null, null, van("in")];
    wants(day, "ann", 2, "out");
    const events = day.goes();
    expect(day.head.garage[2]?.stands).toBe("out");
    expect(sent.mock.calls.map(([place, , by]) => [place, by])).toEqual([[2, "ann"]]);
    expect(day.run.wallet).toBe(100);
    expect(kindsOf(about(events, "run", "garage"))).toEqual(["garage"]);
  });

  test("a part goes into one that is out where it stands, and nobody sends that one out again", () => {
    const { day, sent } = begun(9000);
    day.head.garage = [van("out"), null, null];
    const car = out(day, 0, 40, 5);
    day.goes();
    wants(day, "bo", 0, "tyres", 1);
    day.goes();
    expect(day.head.garage[0]).toMatchObject({ stands: "out", tune: { tyres: 1, nitro: 0 } });
    expect(day.run.wallet).toBeLessThan(9000);
    expect(sent).not.toHaveBeenCalled();
    expect(day.live.ownCar(0)).toBe(car);
  });

  test("a wreck that somebody pays for stands outside again, by day", () => {
    const { day, sent } = begun(700);
    day.head.garage = [van("wreck"), null, null];
    wants(day, "bo", 0, "mend");
    day.goes();
    expect(day.head.garage[0]?.stands).toBe("out");
    expect(day.run.wallet).toBe(100);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  test("nothing happens when it cannot be: who left, not enough, or twice the same", () => {
    const { day, sent } = begun(3000);
    const before = day.head.garage;
    wants(day, "somebody else", 0, "buy", VAN);
    // What costs more than they have.
    wants(day, "bo", 0, "buy", VAN + 1);
    // And an empty place has nothing to take out.
    wants(day, "bo", 0, "out");
    const events = day.goes();
    expect(day.head.garage).toBe(before);
    expect([day.run.wallet, day.live.deals]).toEqual([3000, []]);
    expect(about(events, "run", "garage")).toEqual([]);
    // Both tapped it. The first one gets it, and what comes after a deal that cannot be still counts.
    wants(day, "ghost", 1, "buy", VAN);
    wants(day, "ann", 1, "buy", VAN);
    wants(day, "bo", 1, "buy", VAN);
    day.goes();
    expect([day.run.wallet, sent.mock.calls.length]).toEqual([0, 1]);
  });

  test("one that cannot be costs nothing, also when there is enough for it", () => {
    const { day, sent } = begun(9000);
    day.head.garage = [van("in"), null, null];
    // Something stands there already.
    wants(day, "bo", 0, "buy", VAN);
    expect(about(day.goes(), "run", "garage")).toEqual([]);
    expect([day.run.wallet, sent.mock.calls.length]).toEqual([9000, 0]);
    // Both tapped the same empty place, and there is money for two.
    wants(day, "ann", 1, "buy", VAN);
    wants(day, "bo", 1, "buy", VAN);
    day.goes();
    expect([day.run.wallet, sent.mock.calls.length]).toEqual([6000, 1]);
  });

  test("of two in one tick, the second begins with what the first one left", () => {
    const { day } = begun(9000);
    wants(day, "ann", 0, "buy", VAN);
    wants(day, "bo", 1, "buy", VAN);
    day.goes();
    expect(day.head.garage.map((own) => own?.name)).toEqual(["packhorse", "packhorse", undefined]);
    expect(day.run.wallet).toBe(3000);
    // Its price too: at night one of them buys it, the other gives it back, and all of the money is there again.
    const { day: night } = begun();
    night.ends();
    night.run.wallet = 4000;
    wants(night, "ann", 0, "buy", VAN);
    wants(night, "bo", 0, "back");
    night.goes();
    expect([night.head.garage[0], night.run.wallet]).toEqual([null, 4000]);
  });

  test("every one of them throws for a colour, also that of somebody who left and one that cannot be", () => {
    const { day } = begun(9000);
    day.head.garage = [van("in"), null, null];
    const { colours } = vehicleOf("packhorse");
    // The first two throw the first colour, and the third one the last.
    day.throws = (n) => (day.sides.length < 3 ? 0 : n - 1);
    wants(day, "ghost", 1, "buy", VAN);
    wants(day, "ann", 0, "buy", VAN);
    wants(day, "bo", 1, "buy", VAN);
    day.goes();
    expect(day.sides.slice(0, 3)).toEqual([colours.length, colours.length, colours.length]);
    expect(day.head.garage[1]?.colour).toEqual(colours.at(-1)?.[0]);
  });

  test("who buys nothing throws for a colour too, and by the number in what they asked, not by the car that stands there", () => {
    const { day } = begun(20_000);
    const cars = ["thrumm", "fulmine", "packhorse"] as const;
    const [first, second, third] = cars;
    day.head.garage = [
      { name: first, colour: GREY, stands: "in" },
      { name: second, colour: GREY, stands: "wreck" },
      { name: third, colour: GREY, stands: "out" },
    ];
    out(day, 2, 40, 5);
    wants(day, "ann", 0, "out");
    wants(day, "bo", 1, "mend");
    wants(day, "ann", 2, "tyres", 1);
    day.goes();
    const sidesOf = (name = "") => vehicleOf(name).colours.length;
    const thrown = [STOCK[0], STOCK[0], STOCK[1]].map((s) => sidesOf(s?.name));
    expect(day.sides.slice(0, 3)).toEqual(thrown);
    // Or this says nothing: with the colours of those cars it would be another throw.
    expect(thrown).not.toEqual(cars.map(sidesOf));
    // All three went through, each in its own colour.
    expect(day.head.garage.map((o) => [o?.stands, o?.colour])).toEqual(
      cars.map(() => ["out", GREY]),
    );
    expect(day.head.garage[2]?.tune).toEqual({ nitro: 0, tyres: 1 });
  });

  test("comes before a look at the wrecks: what they paid for in that tick is in it", () => {
    const { day } = begun(9000);
    // It is out, and it is not in the city any more.
    day.head.garage = [van("out"), null, null];
    wants(day, "bo", 0, "tyres", 1);
    day.goes();
    expect(day.head.garage[0]).toEqual(van("wreck", { tune: { nitro: 0, tyres: 1 } }));
    expect(day.run.wallet).toBeLessThan(9000);
  });
});

describe("one that is out in the city", () => {
  test("is a wreck when it is gone or burnt, and the others are left alone", () => {
    const { day } = begun();
    day.head.garage = [van("in"), van("out"), van("out")];
    const [gone, burnt] = [out(day, 1, 40, 5), out(day, 2, 60, 5)];
    day.goes();
    expect(day.head.garage.map((o) => o?.stands)).toEqual(["in", "out", "out"]);
    burnt.damage = 99.9;
    day.goes();
    expect(day.head.garage[2]?.stands).toBe("out");
    burnt.damage = 100;
    day.live.town.remove(gone);
    const events = day.goes();
    expect(day.head.garage.map((o) => o?.stands)).toEqual(["in", "wreck", "wreck"]);
    expect(kindsOf(about(events, "garage"))).toEqual(["garage"]);
  });

  test("is on the map where somebody left it, once it stands still four metres further", () => {
    const { day } = begun();
    day.head.garage = [null, van("out"), null];
    const car = out(day, 1, 40.4, 5.6);
    const at = () => day.head.garage[1]?.at;
    expect(about(day.goes(), "garage")).toHaveLength(1);
    expect(at()).toEqual([40, 6]);
    // A bit further is still the same spot. It is measured from the whole metres on the map.
    Object.assign(car, { x: 43.9, y: 6 });
    expect(about(day.goes(), "garage")).toEqual([]);
    expect(at()).toEqual([40, 6]);
    // Half a metre in a second is still driving, in whatever direction.
    Object.assign(car, { x: 44, y: 6, vx: 0.3, vy: 0.4 });
    day.live.town.step = () => {};
    expect(about(day.goes(), "garage")).toEqual([]);
    Object.assign(car, { vx: 0.3, vy: 0.39 });
    expect(about(day.goes(), "garage")).toHaveLength(1);
    expect(at()).toEqual([44, 6]);
    // The other way too, up the map.
    Object.assign(car, { x: 44, y: 1 });
    day.goes();
    expect(at()).toEqual([44, 1]);
  });

  test("somebody who sits in it did not leave it there", () => {
    const { day } = begun();
    day.head.garage = [van("out"), null, null];
    const car = out(day, 0, 40, 5);
    vi.spyOn(day.live.town, "driverOf").mockReturnValue(day.guest("bo"));
    expect(about(day.goes(), "garage")).toEqual([]);
    expect(day.head.garage[0]?.at).toBeUndefined();
    expect(day.live.ownCar(0)).toBe(car);
  });
});

describe("the evening and the morning", () => {
  test("in the evening they come in, and in the morning they wait outside. A wreck stays inside", () => {
    const { day, sent } = begun();
    const tune = { nitro: 1, tyres: 0 };
    day.head.garage = [van("out", { tune }), van("wreck"), null];
    out(day, 0, 40, 5);
    day.goes();
    expect(day.head.garage[0]?.at).toEqual([40, 5]);
    const evening = day.ends();
    // Where somebody left it does not matter any more. What is built into it does.
    const inside: Garage = [van("in", { tune }), van("wreck"), null];
    expect(day.head.garage).toEqual(inside);
    expect(about(evening, "garage").map((e) => e.garage)).toEqual([inside]);
    expect(sent).not.toHaveBeenCalled();

    const old = day.live.town;
    const morning = day.wakes();
    expect(day.live.town).not.toBe(old);
    expect(sent.mock.calls).toEqual([[0, van("out", { tune })]]);
    expect(about(morning, "garage")[0]?.garage).toEqual([van("out", { tune }), van("wreck"), null]);
    expect(day.live.ownCar(0)).not.toBeNull();
    // Where the day begins everybody hears first, then of the cars and the run. The last one is where that car stands now.
    expect(kindsOf(about(morning, "city", "garage", "run")).slice(-4)).toEqual([
      ...["city", "garage", "run", "garage"],
    ]);
  });

  test("the city does its part first, and then everybody hears of the cars", () => {
    const { day } = begun();
    day.head.garage = [van("out"), null, null];
    out(day, 0, 40, 5);
    day.goes();
    const saw: unknown[] = [];
    const looks = (what: string) => {
      saw.push([what, day.head.garage[0]?.stands, about(day.heard, "garage").length]);
    };
    day.live.rests = () => looks("rests");
    day.ends();
    day.live.sendsOut = () => looks("sends out");
    day.wakes();
    expect(saw).toEqual([
      ["rests", "out", 0],
      ["sends out", "out", 0],
    ]);
  });

  test("to another city they all come along inside, wherever they were. A wreck comes along as a wreck", () => {
    const { day } = begun();
    const tune = { nitro: 0, tyres: 2 };
    day.head.garage = [van("out", { at: [40, 5], tune }), van("wreck"), van("in", { paid: 3000 })];
    expect(travelled(day.head).garage).toStrictEqual([
      ...[van("in", { tune }), van("wreck"), van("in")],
    ]);
  });

  test("what was bought at night cannot go back any more in the morning", () => {
    const { day } = begun();
    day.ends();
    day.head.garage = [van("in", { paid: 3000 }), null, null];
    day.wakes();
    expect(day.head.garage[0]).not.toHaveProperty("paid");
    expect(day.head.garage[0]?.stands).toBe("out");
  });
});

describe("what the town knows of it", () => {
  test("the places, and whether it is day", () => {
    const { day } = begun();
    const garage = [van("in"), null, null];
    day.head.garage = garage;
    day.goes();
    expect(day.live.town.garage).toEqual({ places: garage, day: true });
    day.ends();
    // The evening began at the end of that tick, so the town hears of it in the next one.
    expect(day.live.town.garage?.day).toBe(true);
    day.goes();
    expect(day.live.town.garage).toEqual({ places: day.head.garage, day: false });
    const free = new TestDay();
    free.goes();
    expect(free.live.town.garage).toEqual({ places: noGarage(), day: true });
  });

  test("before its step, so whoever buys something in it sees what is there now", () => {
    const { day } = begun();
    const { town } = day.live;
    const heard: unknown[] = [];
    day.during(() => heard.push(town.garage));
    day.head.garage = [van("in"), null, null];
    day.goes();
    expect(heard).toEqual([{ places: day.head.garage, day: true }]);
  });
});
