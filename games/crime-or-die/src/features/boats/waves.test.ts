/** What the town tells the sea at the beginning of every step: which boats there are, who sails one, and what of it somebody can see. */
import { expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import type { Loose } from "../../play/loose";
import { SYSTEM_CLASSES } from "../../play/systems";
import { at, guest, start } from "../../play/town/testsea";

vi.setConfig({ testTimeout: 60_000 });

/** A sea that only writes down what it is told. Two play here, 800 metres from each other. */
function open() {
  const sea = start();
  const { town, me, flow } = sea;
  const [here, there] = [at(50, 0), at(850, 0)];
  const other = guest({ focus: () => there });
  vi.spyOn(me, "focus").mockReturnValue({ ...here, vx: 0, vy: 0 });
  town.guests.push(other);
  const step = vi.spyOn(town.sea, "step").mockImplementation(() => {});
  const ferries = vi.spyOn(flow.ferries, "all").mockReturnValue([]);
  const ships = vi.spyOn(town.systems.ships, "begin").mockImplementation(() => {});
  /** What it is told now. */
  const tells = () => {
    town.begin();
    const [time, boats, near, rounds, steered, sailing] = step.mock.lastCall ?? [];
    if (!near || !rounds || !steered || !boats) throw new Error("the sea heard nothing");
    return { time, boats, near, rounds, steered, sailing };
  };
  return { ...sea, here, there, step, ferries, ships, tells };
}

test("all loose boats, and nothing that drives", () => {
  const { flow, boat, tells } = open();
  const [first, , second, ship] = [
    ...[
      boat(20, 5),
      boat(22, 5, {}, "merrow"),
      boat(30, 5, { damage: 100 }),
      boat(90, 5, {}, "debtor"),
    ],
  ];
  const { time, boats } = tells();
  expect(time).toBe(flow.time);
  expect(boats).toHaveLength(3);
  expect(boats.every((b, k) => b === [first, second, ship][k])).toBe(true);
});

test("who went over the water since the last step, and of the step before nobody any more", () => {
  const { town, boat, step, tells } = open();
  const [one, two] = [boat(60, 5), boat(90, 5)] as [Loose, Loose];
  // While the sea has its step they are still there. It asks for each of them then.
  const says: boolean[][] = [];
  step.mockImplementation((_time, boats, _near, _rounds, steered) => {
    says.push(boats.map((b) => steered(b)));
  });
  town.systems.boats.sails(two, HANDS_OFF);
  for (let k = 0; k < 2; k++) tells();
  town.systems.boats.sails(one, { ...HANDS_OFF, gas: 1 });
  tells();
  // One that only lies there and goes with the wind is not one of them.
  town.systems.boats.drifts(one);
  tells();
  expect(says).toEqual([
    [false, true],
    [false, false],
    [true, false],
    [false, false],
  ]);
});

test("every town has its own boats: who sailed and who tied one up in the one is nothing in the other", () => {
  const { town, me, boat } = open();
  const { boats } = town.systems;
  const other = new SYSTEM_CLASSES.boats(town);
  const own = boat(60, 5) as Loose;
  boats.sails(own, HANDS_OFF);
  town.moors(me, own, { x: 1, y: 2, rope: 0 });
  expect([boats.sailed.size, boats.moored.size]).toEqual([1, 1]);
  expect([other.sailed.size, other.moored.size]).toEqual([0, 0]);
});

test("what is close to anybody who plays", () => {
  const { town, here, there, tells } = open();
  const { near } = tells();
  for (const { x, y } of [here, there]) {
    expect([near(x + 30, y - 40, 50.1), near(x + 30, y - 40, 49.9)]).toEqual([true, false]);
  }
  town.guests.length = 0;
  expect(near(here.x, here.y, 50)).toBe(false);
});

test("the boats on their round within 150 metres of each of them, and only when it asks", () => {
  const { flow, here, there, roundsAt, tells } = open();
  const [tug, yacht] = [{ id: "tug" }, { id: "yacht" }] as never[];
  roundsAt.mockImplementation((_time, x0) => (x0 < here.x ? [tug] : [yacht]) as never);
  const { rounds } = tells();
  expect(roundsAt).not.toHaveBeenCalled();
  expect(rounds()).toEqual([tug, yacht]);
  const box = ({ x, y }: { x: number; y: number }) => [x - 150, y - 150, x + 150, y + 150];
  expect(roundsAt.mock.calls).toEqual([
    [flow.time, ...box(here)],
    [flow.time, ...box(there)],
  ]);
});

test("the ferries at the moment of the ships, or of the traffic when those have none", () => {
  const { town, flow, ferries, tells } = open();
  const { ships } = town.systems;
  const was = ships.clock;
  const all = [{ n: 3 }] as never;
  ferries.mockReturnValue(all);
  ships.clock = null;
  expect(tells().sailing).toBe(all);
  ships.clock = 0;
  tells();
  ships.clock = 77;
  tells();
  ships.clock = was;
  expect(ferries.mock.calls).toEqual([[flow.time], [0], [77]]);
});

test("the clock of the town goes first, then the sea, and then the ships", () => {
  const { town, step, ships } = open();
  const { now } = town;
  const log: unknown[] = [];
  step.mockImplementation(() => void log.push(["sea", town.now - now]));
  ships.mockImplementation(() => void log.push("ships"));
  town.begin();
  expect(log).toEqual([["sea", expect.closeTo(STEP, 9)], "ships"]);
});
