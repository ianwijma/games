/**
 * What somebody has on a table of a casino when they leave the room, when their page does not know any more that they sit there, when the
 * game is saved and when a night comes: every dollar is paid once. The owner's device and the casino are those of the game. Only the room
 * with the tables is of paper: see `play/testcasino.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { FIELD, GO } from "../../casino/board";
import { NUMBERS } from "../../casino/boards";
import type { GameName } from "../../casino/games";
import { BUY } from "../../casino/slots";
import { TICK } from "../../room/clock";
import { TestDay } from "../../room/testday";
import { PaperHouse } from "./testcasino";

/** Ann and Bo stand in a casino with a roulette and a slot machine, with $1000 each. */
function start() {
  const day = new TestDay({ mode: "roam" });
  const hall = new PaperHouse("casino", ["roulette", "bandit"]);
  /** The town of today has that room in it, behind its door. */
  const opens = () => {
    const { stands } = day.live.town;
    const { roomIn, unitOf } = stands;
    vi.spyOn(stands, "roomIn").mockImplementation((unit) =>
      unit === hall.unit ? (hall.town.stands.roomIn(unit) as never) : roomIn.call(stands, unit),
    );
    vi.spyOn(stands, "unitOf").mockImplementation((door, x, y) =>
      door === hall.door ? hall.unit : unitOf.call(stands, door, x, y),
    );
  };
  opens();
  /** Before this stool, and what their page says of it. */
  const stands = (id: string, game: GameName, stool: number, state: "walk" | "plays") => {
    const { a, b } = hall.placeOf(game).stools[stool] as { a: number; b: number };
    day.stands(id, a, b, { shop: hall.door, state });
  };
  for (const [n, id] of day.seats.entries()) {
    stands(id, "roulette", n, "walk");
    day.goes();
    // Nobody believes a jump, so they were always there.
    const { a, b } = hall.placeOf("roulette").stools[n] as { a: number; b: number };
    Object.assign(day.guest(id), { money: 1000 });
    Object.assign(day.guest(id).hero, { x: a, y: b });
  }
  day.goes();
  const { casinos } = day.live.town.systems;
  const sits = (id: string, game: GameName = "roulette") => {
    // A slot machine has only one.
    const n = game === "slots" ? 0 : day.seats.indexOf(id);
    const { a, b } = hall.placeOf(game).stools[n] as { a: number; b: number };
    Object.assign(day.guest(id).hero, { x: a, y: b });
    const { town } = day.live;
    expect(town.systems.casinos.sit(day.guest(id), hall.unit, hall.placeOf(game).n, n)).toBe(true);
    stands(id, game, n, "plays");
    day.goes();
  };
  const asks = (id: string, what: number, much = 0) =>
    day.live.town.systems.casinos.ask(day.guest(id), what, much);
  const plays = (id: string) => day.live.town.systems.casinos.view(day.guest(id)) !== null;
  const money = (id: string) => day.guest(id).money;
  return { day, live: day.live, hall, casinos, opens, stands, sits, asks, plays, money };
}

describe("whoever leaves the room", () => {
  test("takes along what lies on the table, once, and comes back with it", () => {
    const { day, live, casinos, sits, asks, money } = start();
    sits("ann");
    sits("bo");
    asks("ann", FIELD, 25);
    // Red: on a single number that is too much.
    asks("bo", FIELD + NUMBERS, 50);
    expect([money("ann"), money("bo")]).toEqual([975, 950]);
    const ann = day.guest("ann");
    live.leave("ann");
    expect(ann.money).toBe(1000);
    live.leave("ann");
    expect(ann.money).toBe(1000);
    expect(casinos.view(ann)).toBeNull();
    expect(live.save().kept.ann?.money).toBe(1000);
    // That says nothing of who sits beside them.
    expect([money("bo"), casinos.owed(day.guest("bo"))]).toEqual([950, 50]);
    const again = live.join("ann");
    expect(again.money).toBe(1000);
    expect(casinos.owed(again)).toBe(0);
    live.leave("ann");
    expect(live.save().kept.ann?.money).toBe(1000);
  });
  test("finds their card in the slot machine again, so that is not paid back as well", () => {
    const { live, sits, asks, money, casinos, day } = start();
    sits("ann", "slots");
    asks("ann", BUY, 100);
    expect(money("ann")).toBe(900);
    // In a save of who still sits there it is money: after a reload the machine is new.
    expect(live.save().kept.ann?.money).toBe(1000);
    expect(money("ann")).toBe(900);
    live.leave("ann");
    expect(live.save().kept.ann?.money).toBe(900);
    live.join("ann");
    expect(money("ann")).toBe(900);
    sits("ann", "slots");
    expect(casinos.view(day.guest("ann"))).toMatchObject({ bought: { price: 100 } });
    expect(money("ann")).toBe(900);
  });
  test("has what the ball brings, also when it did not lie still yet", () => {
    const { live, hall, sits, asks, money, casinos, day } = start();
    sits("ann");
    const numbers = hall.placeOf("roulette");
    expect(numbers.game).toBe("roulette");
    // Red and black, odd and even: something always comes back, but for the zero.
    for (let f = 0; f < 37; f++) asks("ann", FIELD + f, 25);
    asks("ann", GO);
    const before = money("ann");
    const owed = casinos.owed(day.guest("ann"));
    live.leave("ann");
    expect(live.save().kept.ann?.money).toBe(before + owed);
    day.goes(200);
    expect(live.save().kept.ann?.money).toBe(before + owed);
  });
});

describe("whose page does not know any more that they sit there", () => {
  test("gets up after three seconds, and what lay there comes back once", () => {
    const { day, sits, asks, plays, money, stands } = start();
    sits("ann");
    asks("ann", FIELD, 25);
    day.goes(Math.round(5 / TICK));
    expect([plays("ann"), money("ann")]).toEqual([true, 975]);
    stands("ann", "roulette", 0, "walk");
    day.goes(Math.round(2.9 / TICK));
    expect([plays("ann"), money("ann")]).toEqual([true, 975]);
    // It counts from the last time that they did.
    stands("ann", "roulette", 0, "plays");
    day.goes();
    stands("ann", "roulette", 0, "walk");
    day.goes(Math.round(2.9 / TICK));
    expect([plays("ann"), money("ann")]).toEqual([true, 975]);
    day.goes(Math.round(0.3 / TICK));
    expect([plays("ann"), money("ann")]).toEqual([false, 1000]);
    day.goes(Math.round(4 / TICK));
    expect(money("ann")).toBe(1000);
  });
  test("has it once when they leave right after that, or just before", () => {
    for (const seconds of [2.9, 3.2]) {
      const { day, live, sits, asks, stands } = start();
      sits("ann");
      asks("ann", FIELD, 25);
      stands("ann", "roulette", 0, "walk");
      day.goes(Math.round(seconds / TICK));
      live.leave("ann");
      expect(live.save().kept.ann?.money, `${seconds}`).toBe(1000);
      expect(live.join("ann").money, `${seconds}`).toBe(1000);
    }
  });
});

describe("a save", () => {
  test("has what lies there as theirs, and takes it from nobody who plays on", () => {
    const { live, sits, asks, money, plays } = start();
    sits("ann");
    asks("ann", FIELD, 25);
    for (let k = 0; k < 2; k++) expect(live.save().kept.ann?.money).toBe(1000);
    expect([money("ann"), plays("ann")]).toEqual([975, true]);
    live.town.systems.casinos.stand(live.guests.get("ann") as never);
    expect(money("ann")).toBe(1000);
    expect(live.save().kept.ann?.money).toBe(1000);
  });
});

describe("a night", () => {
  test("takes what lies there, as all that they have on them, and nobody sits there in the morning", () => {
    const { day, live, hall, opens, sits, asks, money, plays } = start();
    sits("ann");
    asks("ann", FIELD, 25);
    sits("bo", "slots");
    asks("bo", BUY, 100);
    live.leave("bo");
    live.dawn();
    opens();
    expect([money("ann"), plays("ann")]).toEqual([0, false]);
    expect(live.save().kept.bo?.money).toBe(0);
    // Their page hears of it a moment later, and says till then that they sit.
    day.goes(200);
    expect(money("ann")).toBe(0);
    expect(live.join("bo").money).toBe(0);
    // The machines are new too: nobody has a card in there any more.
    sits("bo", "slots");
    expect(live.town.systems.casinos.view(day.guest("bo"))).toMatchObject({ bought: null, sum: 0 });
    expect(live.town.systems.casinos.houseOf(hall.shop, 2).won).toBe(0);
  });
});
