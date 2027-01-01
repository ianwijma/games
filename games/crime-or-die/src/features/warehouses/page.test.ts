/** A warehouse and a yard on the page of a player: what it sends, what is gone there at once, and what it waits for. */
import { expect, test, vi } from "vitest";
import { open, SHOP, thing, unit } from "../../room/testreports";

/** A page with what it sent, and whether the thing was gone by then. */
function begin() {
  const { mirror, me, car } = open();
  const sent: unknown[][] = [];
  vi.spyOn(mirror, "send").mockImplementation((r) => {
    sent.push([...r, mirror.stands.taken.has(String(r[1]))]);
    return sent.length;
  });
  const { warehouses } = mirror.systems;
  const loads = (key: string, n = 4) => warehouses.loadsUp(me, thing(key), car(n));
  const lifts = () => warehouses.liftGate(me, unit);
  return { mirror, me, car, sent, loads, lifts };
}

test("a thing is gone from the yard at once, and how much is on the truck only the owner's device says", () => {
  const { mirror, car, sent, loads } = begin();
  const [before, paid] = [car(4).load, mirror.paid];
  const take = vi.spyOn(mirror.stands, "take");
  expect(loads("spot:0:7")).toBe(true);
  expect(sent).toEqual([["stock", "spot:0:7", "c:4", true]]);
  const { x, y } = thing("spot:0:7");
  expect(take.mock.calls).toEqual([["spot:0:7", x, y]]);
  expect([car(4).load, mirror.paid]).toEqual([before, paid]);
});

test("the same thing goes up once in two seconds, whatever the truck. Another one goes up at once", () => {
  const { mirror, sent, loads } = begin();
  expect([loads("spot:0:7"), loads("spot:0:7"), loads("spot:0:7", 1)]).toEqual([
    ...[true, false, false],
  ]);
  // With the same number on another island.
  expect([loads("spot:1:7"), loads("spot:0:8")]).toEqual([true, true]);
  mirror.now += 1.9;
  expect(loads("spot:0:7")).toBe(false);
  expect(sent.map(([, key, by]) => [key, by])).toEqual([
    ...[
      ["spot:0:7", "c:4"],
      ["spot:1:7", "c:4"],
      ["spot:0:8", "c:4"],
    ],
  ]);
  mirror.now += 0.2;
  expect([loads("spot:0:7", 1), sent.at(-1)]).toEqual([true, ["stock", "spot:0:7", "c:1", true]]);
});

test("the big door stays shut there until the owner's device says that it is open, and every pull goes up", () => {
  const { mirror, sent, lifts } = begin();
  const before = [...mirror.stands.taken];
  lifts();
  lifts();
  expect(sent).toEqual([
    ["gate", SHOP, false],
    ["gate", SHOP, false],
  ]);
  expect([...mirror.stands.taken]).toEqual(before);
});
